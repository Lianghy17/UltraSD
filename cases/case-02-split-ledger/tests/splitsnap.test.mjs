import { describe, it, before, after } from 'node:test';
import assert from 'node:assert/strict';
import http from 'node:http';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { createApp } from '../server/app.mjs';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const PROJECT_ROOT = path.resolve(__dirname, '..');

async function startTestServer(options = {}) {
  const app = createApp({ dbPath: ':memory:', rateLimitMax: 500, ...options });
  await new Promise((resolve) => app.server.listen(0, '127.0.0.1', resolve));
  const { port } = app.server.address();
  const baseUrl = `http://127.0.0.1:${port}`;

  async function request(method, route, body) {
    const headers = {};
    let payload;
    if (body !== undefined) {
      headers['Content-Type'] = 'application/json';
      payload = typeof body === 'string' ? body : JSON.stringify(body);
    }
    const res = await fetch(`${baseUrl}${route}`, { method, headers, body: payload });
    const text = await res.text();
    let json = null;
    try {
      json = JSON.parse(text);
    } catch {
      // non-JSON static response
    }
    return { status: res.status, headers: res.headers, text, json };
  }

  function rawGet(rawPath) {
    return new Promise((resolve, reject) => {
      const req = http.request(
        { hostname: '127.0.0.1', port, method: 'GET', path: rawPath },
        (res) => {
          const chunks = [];
          res.on('data', (c) => chunks.push(c));
          res.on('end', () => {
            const text = Buffer.concat(chunks).toString('utf8');
            let json = null;
            try {
              json = JSON.parse(text);
            } catch {
              // ignore
            }
            resolve({ status: res.statusCode, headers: res.headers, text, json });
          });
        }
      );
      req.on('error', reject);
      req.end();
    });
  }

  return { app, port, baseUrl, request, rawGet };
}

describe('SplitSnap-AA End-to-End & Contract Verification Suite', () => {
  let ctx;

  before(async () => {
    ctx = await startTestServer();
  });

  after(async () => {
    if (ctx) await ctx.app.close();
  });

  it('Bootstraps health check and default seeded event room', async () => {
    const health = await ctx.request('GET', '/api/health');
    assert.equal(health.status, 200);
    assert.deepEqual(health.json, { ok: true });

    const list = await ctx.request('GET', '/api/events');
    assert.equal(list.status, 200);
    assert.equal(list.json.ok, true);
    assert.ok(list.json.events.length >= 1);
    assert.equal(list.json.activeEvent.event.title, '周末露营拼局');
    assert.ok(list.json.activeEvent.summary.wechatCopy.standard.includes('备注'));
    assert.ok(list.json.activeEvent.summary.wechatCopy.playful.includes('备注'));
  });

  it('AC-1: Creates zero-login event rooms, blocks case-insensitive duplicate nicknames (409 DUPLICATE_MEMBER), and blocks deleting in-use members (409 MEMBER_IN_USE)', async () => {
    const badTitle = await ctx.request('POST', '/api/events', { title: '   ' });
    assert.equal(badTitle.status, 400);

    const created = await ctx.request('POST', '/api/events', { title: '周五重庆火锅局' });
    assert.equal(created.status, 201);
    assert.equal(created.json.event.title, '周五重庆火锅局');
    const eventId = created.json.event.id;

    const m1 = await ctx.request('POST', `/api/events/${eventId}/members`, { name: 'Alex' });
    assert.equal(m1.status, 201);
    const m2 = await ctx.request('POST', `/api/events/${eventId}/members`, { name: '小琳' });
    assert.equal(m2.status, 201);
    const m3 = await ctx.request('POST', `/api/events/${eventId}/members`, { name: '路人甲' });
    assert.equal(m3.status, 201);

    // Case-insensitive & whitespace-trimmed duplicate blocking
    const dupCase = await ctx.request('POST', `/api/events/${eventId}/members`, { name: '  aLeX  ' });
    assert.equal(dupCase.status, 409);
    assert.equal(dupCase.json.code, 'DUPLICATE_MEMBER');

    const dupExact = await ctx.request('POST', `/api/events/${eventId}/members`, { name: '小琳' });
    assert.equal(dupExact.status, 409);
    assert.equal(dupExact.json.code, 'DUPLICATE_MEMBER');

    const [alex, xiaolin, passerby] = m3.json.members;

    // Unused member can be deleted cleanly
    const delUnused = await ctx.request('DELETE', `/api/events/${eventId}/members/${passerby.id}`);
    assert.equal(delUnused.status, 200);
    assert.equal(delUnused.json.members.length, 2);

    // Add an expense referencing Alex (payer) and 小琳 (participant)
    const exp = await ctx.request('POST', `/api/events/${eventId}/expenses`, {
      title: '锅底蘸料',
      amountYuan: '88.00',
      payerId: alex.id,
      participantIds: [alex.id, xiaolin.id],
    });
    assert.equal(exp.status, 201);
    const expenseId = exp.json.expenses[0].id;

    // Both payer and participant cannot be deleted while referenced
    const delPayer = await ctx.request('DELETE', `/api/events/${eventId}/members/${alex.id}`);
    assert.equal(delPayer.status, 409);
    assert.equal(delPayer.json.code, 'MEMBER_IN_USE');

    const delParticipant = await ctx.request('DELETE', `/api/events/${eventId}/members/${xiaolin.id}`);
    assert.equal(delParticipant.status, 409);
    assert.equal(delParticipant.json.code, 'MEMBER_IN_USE');

    // Once referencing expense is deleted, member removal succeeds
    const delExp = await ctx.request('DELETE', `/api/events/${eventId}/expenses/${expenseId}`);
    assert.equal(delExp.status, 200);
    const delAfter = await ctx.request('DELETE', `/api/events/${eventId}/members/${xiaolin.id}`);
    assert.equal(delAfter.status, 200);
    assert.equal(delAfter.json.members.length, 1);
  });

  it('AC-2: Guarantees exact integer-cent remainder math (100.00 / 3 = 3334 + 3333 + 3333, sum(netCents) === 0), selective participation, and clientReqId idempotency', async () => {
    const ev = await ctx.request('POST', '/api/events', { title: '桌游拼车局' });
    const eventId = ev.json.event.id;

    for (const name of ['A君', 'B君', 'C君', 'D君']) {
      const res = await ctx.request('POST', `/api/events/${eventId}/members`, { name });
      assert.equal(res.status, 201);
    }
    const snap0 = await ctx.request('GET', `/api/events/${eventId}`);
    const [mA, mB, mC, mD] = snap0.json.members;

    // Input validation guards
    const badZeroPart = await ctx.request('POST', `/api/events/${eventId}/expenses`, {
      title: '非法账单',
      amountYuan: '10.00',
      payerId: mA.id,
      participantIds: [],
    });
    assert.equal(badZeroPart.status, 400);

    const badAmount = await ctx.request('POST', `/api/events/${eventId}/expenses`, {
      title: '非法小数',
      amountYuan: '10.999',
      payerId: mA.id,
      participantIds: [mA.id],
    });
    assert.equal(badAmount.status, 400);

    // 100.00 split selectively among 3 of 4 members (D君 skipped) with clientReqId
    const reqId = 'idemp-100-div-3-uuid';
    const exp1 = await ctx.request('POST', `/api/events/${eventId}/expenses`, {
      title: '剧本杀包场',
      amountYuan: '100.00',
      payerId: mA.id,
      participantIds: [mC.id, mA.id, mB.id], // intentionally unsorted to test memberId asc determinism
      clientReqId: reqId,
    });
    assert.equal(exp1.status, 201);
    assert.equal(exp1.json.expenses.length, 1);

    const shares = exp1.json.expenses[0].shares;
    assert.deepEqual(
      shares.map((s) => ({ memberId: s.memberId, shareCents: s.shareCents })),
      [
        { memberId: mA.id, shareCents: 3334 },
        { memberId: mB.id, shareCents: 3333 },
        { memberId: mC.id, shareCents: 3333 },
      ]
    );
    assert.equal(
      shares.reduce((acc, s) => acc + s.shareCents, 0),
      10000
    );

    // Selective participation check: D君 owes 0 and has 0 netCents
    const dSummary = exp1.json.members.find((m) => m.id === mD.id);
    assert.equal(dSummary.owedCents, 0);
    assert.equal(dSummary.netCents, 0);

    // Global zero-sum conservation
    const netSum = exp1.json.members.reduce((acc, m) => acc + m.netCents, 0);
    assert.equal(netSum, 0);

    // Duplicate retry with identical clientReqId returns 200 without double charging
    const retry = await ctx.request('POST', `/api/events/${eventId}/expenses`, {
      title: '剧本杀包场',
      amountYuan: '100.00',
      payerId: mA.id,
      participantIds: [mA.id, mB.id, mC.id],
      clientReqId: reqId,
    });
    assert.equal(retry.status, 200);
    assert.equal(retry.json.expenses.length, 1);
    assert.equal(retry.json.summary.totalCents, 10000);
  });

  it('AC-3 & AC-4: Compresses Xiao-Lin camping scenario (300 + 180 + 80) from 5 raw pairs to 2 minimal transfers (10000 & 6000), toggles settled state, and generates both WeChat copy tones', async () => {
    const ev = await ctx.request('POST', '/api/events', { title: '安吉星空露营局' });
    const eventId = ev.json.event.id;

    const r1 = await ctx.request('POST', `/api/events/${eventId}/members`, { name: '小琳' });
    const r2 = await ctx.request('POST', `/api/events/${eventId}/members`, { name: '阿杰' });
    const r3 = await ctx.request('POST', `/api/events/${eventId}/members`, { name: '可可' });
    const [xiaolin, ajie, keke] = r3.json.members;
    assert.ok(r1.status === 201 && r2.status === 201 && r3.status === 201);

    // 1) 小琳 pays 300.00 for all 3 (raw pairs: 阿杰->小琳, 可可->小琳 = 2)
    await ctx.request('POST', `/api/events/${eventId}/expenses`, {
      title: '营地租赁',
      amountYuan: '300.00',
      payerId: xiaolin.id,
      participantIds: [xiaolin.id, ajie.id, keke.id],
    });

    // 2) 阿杰 pays 180.00 for all 3 (raw pairs: 小琳->阿杰, 可可->阿杰 = 2)
    await ctx.request('POST', `/api/events/${eventId}/expenses`, {
      title: '烧烤食材',
      amountYuan: '180.00',
      payerId: ajie.id,
      participantIds: [xiaolin.id, ajie.id, keke.id],
    });

    // 3) 阿杰 pays 80.00 for 小琳 & 阿杰; 可可 left early (raw pair: 小琳->阿杰 = 1)
    const finalSnap = await ctx.request('POST', `/api/events/${eventId}/expenses`, {
      title: '围炉夜宵',
      amountYuan: '80.00',
      payerId: ajie.id,
      participantIds: [xiaolin.id, ajie.id],
    });
    assert.equal(finalSnap.status, 201);

    const { summary, members } = finalSnap.json;
    assert.equal(summary.totalCents, 56000);
    assert.equal(summary.rawPairCount, 5);
    assert.equal(
      members.reduce((s, m) => s + m.netCents, 0),
      0
    );

    assert.equal(summary.transfers.length, 2);
    assert.deepEqual(
      summary.transfers.map((t) => ({
        fromName: t.fromName,
        toName: t.toName,
        amountCents: t.amountCents,
        settled: t.settled,
      })),
      [
        { fromName: '可可', toName: '小琳', amountCents: 10000, settled: false },
        { fromName: '可可', toName: '阿杰', amountCents: 6000, settled: false },
      ]
    );

    // AC-4 & RW-01: Both standard and playful WeChat copy styles are populated accurately with transfer name-remark reminder ("备注")
    assert.ok(summary.wechatCopy.standard.includes('安吉星空露营局'));
    assert.ok(summary.wechatCopy.standard.includes('560.00'));
    assert.ok(summary.wechatCopy.standard.includes('100.00'));
    assert.ok(summary.wechatCopy.standard.includes('60.00'));
    assert.ok(summary.wechatCopy.standard.includes('备注'));
    assert.ok(summary.wechatCopy.playful.includes('560.00'));
    assert.ok(summary.wechatCopy.playful.includes('小本本记好不尴尬'));
    assert.ok(summary.wechatCopy.playful.includes('备注'));

    // Toggle first transfer settled idempotently
    const firstKey = summary.transfers[0].key;
    const toggled = await ctx.request('POST', `/api/events/${eventId}/transfers/toggle`, {
      key: firstKey,
      settled: true,
    });
    assert.equal(toggled.status, 200);
    assert.equal(toggled.json.summary.transfers[0].settled, true);
    assert.ok(toggled.json.summary.wechatCopy.standard.includes('已结清'));
    assert.ok(toggled.json.summary.wechatCopy.playful.includes('已结清'));

    // Idempotent repeat of settled: true
    const toggledRepeat = await ctx.request('POST', `/api/events/${eventId}/transfers/toggle`, {
      key: firstKey,
      settled: true,
    });
    assert.equal(toggledRepeat.status, 200);
    assert.equal(toggledRepeat.json.summary.transfers[0].settled, true);

    // Adding a new expense that alters balances clears stale settled transfer marks
    const afterChange = await ctx.request('POST', `/api/events/${eventId}/expenses`, {
      title: '返程高速费',
      amountCents: 3000,
      payerId: keke.id,
      participantIds: [xiaolin.id, ajie.id, keke.id],
    });
    assert.equal(afterChange.status, 201);
    assert.ok(afterChange.json.summary.transfers.every((t) => t.settled === false));
  });

  it('AC-5: Persists ledger across SQLite reopen and exports full JSON backup', async () => {
    const tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), 'splitsnap-qa-'));
    const dbPath = path.join(tmpDir, 'ledger.sqlite');

    let eventId;
    const s1 = await startTestServer({ dbPath });
    try {
      const ev = await s1.request('POST', '/api/events', { title: '持久化测试局' });
      eventId = ev.json.event.id;
      const m1 = await s1.request('POST', `/api/events/${eventId}/members`, { name: '老王' });
      const m2 = await s1.request('POST', `/api/events/${eventId}/members`, { name: '小李' });
      const [wang, li] = m2.json.members;
      assert.equal(m1.status, 201);

      const exp = await s1.request('POST', `/api/events/${eventId}/expenses`, {
        title: '咖啡下午茶',
        amountYuan: '66.00',
        payerId: wang.id,
        participantIds: [wang.id, li.id],
      });
      assert.equal(exp.status, 201);
      const tKey = exp.json.summary.transfers[0].key;
      await s1.request('POST', `/api/events/${eventId}/transfers/toggle`, {
        key: tKey,
        settled: true,
      });
    } finally {
      await s1.app.close();
    }

    const s2 = await startTestServer({ dbPath });
    try {
      const reopened = await s2.request('GET', `/api/events/${eventId}`);
      assert.equal(reopened.status, 200);
      assert.equal(reopened.json.event.title, '持久化测试局');
      assert.equal(reopened.json.members.length, 2);
      assert.equal(reopened.json.summary.totalCents, 6600);
      assert.equal(reopened.json.summary.transfers[0].amountCents, 3300);
      assert.equal(reopened.json.summary.transfers[0].settled, true);

      const exported = await s2.request('GET', `/api/events/${eventId}/export`);
      assert.equal(exported.status, 200);
      assert.equal(exported.json.ok, true);
      assert.ok(typeof exported.json.exportedAt === 'string');
      assert.equal(exported.json.snapshot.summary.totalCents, 6600);

      const missingExport = await s2.request('GET', '/api/events/99999/export');
      assert.equal(missingExport.status, 404);
    } finally {
      await s2.app.close();
      fs.rmSync(tmpDir, { recursive: true, force: true });
    }
  });

  it('Security NFRs: Serves static GET /, blocks path traversal (403), caps body size (413), enforces rate limit (429), and passes frontend static XSS audit', async () => {
    // 1) Static GET / + security headers
    const home = await ctx.request('GET', '/');
    assert.equal(home.status, 200);
    assert.ok(home.headers.get('content-type')?.includes('text/html'));
    assert.equal(home.headers.get('x-content-type-options'), 'nosniff');
    assert.equal(home.headers.get('x-frame-options'), 'DENY');
    assert.ok(home.headers.get('content-security-policy')?.includes("script-src 'self'"));
    assert.ok(home.text.includes('秒算拼局 AA'));

    // 2) Path traversal defense (encoded & raw wire HTTP paths, bypassing client URL normalization) -> 403 FORBIDDEN
    const encodedTraversal = await ctx.rawGet('/%2e%2e/package.json');
    assert.equal(encodedTraversal.status, 403);
    assert.equal(encodedTraversal.json.code, 'FORBIDDEN');

    const rawTraversal = await ctx.rawGet('/../package.json');
    assert.equal(rawTraversal.status, 403);
    assert.equal(rawTraversal.json.code, 'FORBIDDEN');

    const deepTraversal = await ctx.rawGet('/../../server/app.mjs');
    assert.equal(deepTraversal.status, 403);
    assert.equal(deepTraversal.json.code, 'FORBIDDEN');

    // 3) 16KB JSON payload cap -> 413
    const hugePayload = JSON.stringify({ title: 'X'.repeat(20 * 1024) });
    const tooLarge = await ctx.request('POST', '/api/events', hugePayload);
    assert.equal(tooLarge.status, 413);

    // 4) Per-IP Rate limiting -> 429
    const rlServer = await startTestServer({ rateLimitMax: 4 });
    try {
      for (let i = 0; i < 4; i++) {
        const okRes = await rlServer.request('GET', '/api/health');
        assert.equal(okRes.status, 200);
      }
      const blocked = await rlServer.request('GET', '/api/health');
      assert.equal(blocked.status, 429);
      assert.equal(blocked.json.code, 'RATE_LIMITED');
      assert.ok(Number(blocked.headers.get('retry-after')) >= 1);
    } finally {
      await rlServer.app.close();
    }

    // 5) Static XSS & secret hygiene scan across public/
    const publicDir = path.join(PROJECT_ROOT, 'public');
    const publicFiles = fs.readdirSync(publicDir);
    assert.ok(publicFiles.includes('app.js') && publicFiles.includes('index.html'));

    const dangerousDomSinks = /\b(innerHTML|outerHTML|insertAdjacentHTML|document\.write|eval)\b/;
    const inlineEventHandlers = /\son[a-z]+\s*=/i;
    const secretPatterns = /(sk-[a-zA-Z0-9]{20,}|BEGIN\s+(RSA\s+)?PRIVATE\s+KEY)/;

    for (const file of publicFiles) {
      const content = fs.readFileSync(path.join(publicDir, file), 'utf8');
      assert.equal(
        dangerousDomSinks.test(content),
        false,
        `Unsafe DOM sink found in public/${file}`
      );
      assert.equal(
        secretPatterns.test(content),
        false,
        `Hardcoded secret pattern found in public/${file}`
      );
      if (file.endsWith('.html')) {
        assert.equal(
          inlineEventHandlers.test(content),
          false,
          `Inline event handler found in public/${file}`
        );
      }
    }
  });
});
