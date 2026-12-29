import { describe, it, before, after } from 'node:test';
import assert from 'node:assert/strict';
import http from 'node:http';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

import { createApp, selectDailyQuote } from '../server/app.mjs';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const PROJECT_ROOT = path.resolve(__dirname, '..');
const PUBLIC_DIR = path.join(PROJECT_ROOT, 'public');
const SERVER_DIR = path.join(PROJECT_ROOT, 'server');

/**
 * Helper to start an isolated FocusPet server instance on an ephemeral port (port 0).
 */
async function startTestServer(options = {}) {
  const app = createApp({
    dbPath: ':memory:',
    ...options
  });

  await new Promise((resolve, reject) => {
    app.server.once('error', reject);
    app.server.listen(0, '127.0.0.1', () => resolve());
  });

  const addr = app.server.address();
  const port = typeof addr === 'object' && addr ? addr.port : 0;
  const baseUrl = `http://127.0.0.1:${port}`;

  return {
    ...app,
    port,
    baseUrl
  };
}

/**
 * Low-level HTTP client using node:http so exact raw request paths (including unnormalized
 * "../" segments or oversized/malformed bodies) are transmitted verbatim without client URL normalization.
 */
function rawHttpRequest({ port, method = 'GET', rawPath = '/', headers = {}, body = undefined }) {
  return new Promise((resolve, reject) => {
    const payload =
      body === undefined
        ? null
        : Buffer.isBuffer(body)
          ? body
          : Buffer.from(String(body), 'utf8');

    const reqHeaders = { ...headers };
    if (payload !== null && reqHeaders['Content-Length'] === undefined && reqHeaders['content-length'] === undefined) {
      reqHeaders['Content-Length'] = payload.length;
    }

    const req = http.request(
      {
        host: '127.0.0.1',
        port,
        method,
        path: rawPath,
        headers: reqHeaders
      },
      (res) => {
        const chunks = [];
        res.on('data', (c) => chunks.push(c));
        res.on('end', () => {
          const text = Buffer.concat(chunks).toString('utf8');
          let json = null;
          try {
            json = JSON.parse(text);
          } catch {
            json = null;
          }
          resolve({
            status: res.statusCode,
            headers: res.headers,
            text,
            json
          });
        });
      }
    );

    req.on('error', reject);
    if (payload !== null) {
      req.write(payload);
    }
    req.end();
  });
}

async function apiJson(port, method, rawPath, bodyObj) {
  const hasBody = bodyObj !== undefined;
  return rawHttpRequest({
    port,
    method,
    rawPath,
    headers: hasBody ? { 'Content-Type': 'application/json; charset=utf-8' } : {},
    body: hasBody ? JSON.stringify(bodyObj) : undefined
  });
}

describe('FocusPet-MVP End-to-End Integration & Security Suite', () => {
  describe('1. Health, Initial Dashboard Snapshot & AC-3 Daily Warm Quote', () => {
    let ctx;

    before(async () => {
      ctx = await startTestServer({
        getToday: () => '2026-12-29'
      });
    });

    after(async () => {
      await ctx?.close();
    });

    it('GET /api/health returns 200 ok with hardened security headers', async () => {
      const res = await apiJson(ctx.port, 'GET', '/api/health');
      assert.equal(res.status, 200);
      assert.deepEqual(res.json, { ok: true });
      assert.equal(res.headers['x-content-type-options'], 'nosniff');
      assert.equal(res.headers['x-frame-options'], 'DENY');
      assert.equal(res.headers['referrer-policy'], 'strict-origin-when-cross-origin');
    });

    it('AC-3: GET /api/state returns seeded pet "团子", deterministic dailyQuote, and 0 cumulativeLitDays', async () => {
      const res = await apiJson(ctx.port, 'GET', '/api/state');
      assert.equal(res.status, 200);
      assert.equal(res.json.ok, true);
      assert.equal(res.json.today, '2026-12-29');
      assert.equal(typeof res.json.dailyQuote, 'string');
      assert.ok(res.json.dailyQuote.length >= 10, 'dailyQuote should be a warm Chinese cheer phrase');
      assert.equal(res.json.dailyQuote, selectDailyQuote('2026-12-29'));
      assert.equal(res.json.cumulativeLitDays, 0);
      assert.equal(res.json.maxActiveHabits, 3);
      assert.deepEqual(res.json.habits, []);
      assert.deepEqual(res.json.pet, {
        name: '团子',
        energy: 60,
        mood: 75,
        status: 'happy',
        sleeping: false,
        totalFocusMinutes: 0
      });
    });
  });

  describe('2. AC-1: Rule-of-3 Micro-Habits Guardrail & Slot Archiving', () => {
    let ctx;

    before(async () => {
      ctx = await startTestServer({
        getToday: () => '2026-12-29'
      });
    });

    after(async () => {
      await ctx?.close();
    });

    it('rejects invalid habit titles (empty, whitespace-only, non-string, or >60 chars) with 400', async () => {
      const emptyRes = await apiJson(ctx.port, 'POST', '/api/habits', { title: '   ' });
      assert.equal(emptyRes.status, 400);
      assert.equal(emptyRes.json.ok, false);

      const nonStrRes = await apiJson(ctx.port, 'POST', '/api/habits', { title: 12345 });
      assert.equal(nonStrRes.status, 400);
      assert.equal(nonStrRes.json.ok, false);

      const tooLongRes = await apiJson(ctx.port, 'POST', '/api/habits', { title: '哈'.repeat(61) });
      assert.equal(tooLongRes.status, 400);
      assert.equal(tooLongRes.json.ok, false);
    });

    it('AC-1: allows adding 3 active habits (201), blocks 4th with 409 MAX_HABITS_REACHED, and frees slot on DELETE', async () => {
      const titles = ['  喝一杯温水  ', '阅读 10 分钟', '伸展呼吸 2 分钟'];
      const createdIds = [];

      for (let i = 0; i < titles.length; i += 1) {
        const res = await apiJson(ctx.port, 'POST', '/api/habits', { title: titles[i] });
        assert.equal(res.status, 201);
        assert.equal(res.json.ok, true);
        assert.equal(res.json.habit.title, titles[i].trim());
        assert.equal(res.json.habit.completedToday, false);
        assert.equal(res.json.state.habits.length, i + 1);
        createdIds.push(res.json.habit.id);
      }

      // 4th active habit must be gently blocked with 409 MAX_HABITS_REACHED
      const fourthRes = await apiJson(ctx.port, 'POST', '/api/habits', { title: '写 5 行日记' });
      assert.equal(fourthRes.status, 409);
      assert.equal(fourthRes.json.ok, false);
      assert.equal(fourthRes.json.code, 'MAX_HABITS_REACHED');
      assert.match(fourthRes.json.error, /3/);

      // Verify state still holds only 3 active habits
      const stateBeforeDelete = await apiJson(ctx.port, 'GET', '/api/state');
      assert.equal(stateBeforeDelete.json.habits.length, 3);

      // Deleting non-existent habit returns 404
      const missingDel = await apiJson(ctx.port, 'DELETE', '/api/habits/9999');
      assert.equal(missingDel.status, 404);

      // Deleting 1 active habit archives it and frees a slot
      const delRes = await apiJson(ctx.port, 'DELETE', `/api/habits/${createdIds[1]}`);
      assert.equal(delRes.status, 200);
      assert.equal(delRes.json.ok, true);
      assert.equal(delRes.json.state.habits.length, 2);

      // Deleting an already-archived habit returns 404
      const doubleDel = await apiJson(ctx.port, 'DELETE', `/api/habits/${createdIds[1]}`);
      assert.equal(doubleDel.status, 404);

      // Adding a new habit now succeeds in the freed 3rd slot
      const replacementRes = await apiJson(ctx.port, 'POST', '/api/habits', { title: '写 5 行感恩日记' });
      assert.equal(replacementRes.status, 201);
      assert.equal(replacementRes.json.ok, true);
      assert.equal(replacementRes.json.state.habits.length, 3);
    });
  });

  describe('3. AC-2 & AC-3: Habit Toggle, Focus Cabin Feeding, Day Rollover & Non-Resetting Lit Days', () => {
    let ctx;
    let currentToday = '2026-12-29';

    before(async () => {
      ctx = await startTestServer({
        getToday: () => currentToday
      });
    });

    after(async () => {
      await ctx?.close();
    });

    it('AC-2 & AC-3: checking habit & completing focus feeds "团子", increments totalFocusMinutes & cumulativeLitDays without resetting across missed days', async () => {
      // Create a habit on Day 1
      const addRes = await apiJson(ctx.port, 'POST', '/api/habits', { title: '专注写代码 25 分钟' });
      assert.equal(addRes.status, 201);
      const habitId = addRes.json.habit.id;

      // Toggle habit false -> true: +15 energy (60->75), +10 mood (75->85), cumulativeLitDays (0->1)
      const checkRes = await apiJson(ctx.port, 'POST', `/api/habits/${habitId}/toggle`, {});
      assert.equal(checkRes.status, 200);
      assert.equal(checkRes.json.ok, true);
      assert.equal(checkRes.json.state.habits[0].completedToday, true);
      assert.equal(checkRes.json.state.pet.name, '团子');
      assert.equal(checkRes.json.state.pet.energy, 75);
      assert.equal(checkRes.json.state.pet.mood, 85);
      assert.equal(checkRes.json.state.pet.status, 'happy');
      assert.equal(checkRes.json.state.cumulativeLitDays, 1);
      assert.equal(checkRes.json.state.dailyQuote, selectDailyQuote('2026-12-29'));

      // Complete 25-minute focus session linked to habit: +25 energy (75->100), +15 mood (85->100), totalFocusMinutes (0->25)
      const focusRes = await apiJson(ctx.port, 'POST', '/api/focus/complete', {
        minutes: 25,
        habitId
      });
      assert.equal(focusRes.status, 200);
      assert.equal(focusRes.json.ok, true);
      assert.equal(focusRes.json.state.pet.energy, 100);
      assert.equal(focusRes.json.state.pet.mood, 100);
      assert.equal(focusRes.json.state.pet.totalFocusMinutes, 25);
      // Same calendar day -> cumulativeLitDays remains 1
      assert.equal(focusRes.json.state.cumulativeLitDays, 1);

      // Additional 5-minute unlinked focus session verifies 100 cap on energy/mood and additive totalFocusMinutes (25->30)
      const extraFocusRes = await apiJson(ctx.port, 'POST', '/api/focus/complete', {
        minutes: 5,
        habitId: null
      });
      assert.equal(extraFocusRes.status, 200);
      assert.equal(extraFocusRes.json.state.pet.energy, 100);
      assert.equal(extraFocusRes.json.state.pet.mood, 100);
      assert.equal(extraFocusRes.json.state.pet.totalFocusMinutes, 30);

      // Invalid focus durations (0, 181, negative) must return 400
      for (const badMinutes of [0, -10, 181, 'abc']) {
        const badFocus = await apiJson(ctx.port, 'POST', '/api/focus/complete', { minutes: badMinutes });
        assert.equal(badFocus.status, 400);
      }

      // Simulate skipping 6 missed days -> advance date to 2027-01-05
      currentToday = '2027-01-05';
      const rolloverState = await apiJson(ctx.port, 'GET', '/api/state');
      assert.equal(rolloverState.status, 200);
      assert.equal(rolloverState.json.today, '2027-01-05');
      assert.equal(rolloverState.json.dailyQuote, selectDailyQuote('2027-01-05'));
      // Habit completedToday rolls over cleanly to false for the new day
      assert.equal(rolloverState.json.habits[0].completedToday, false);
      // CRITICAL AC-2: Missing 6 days NEVER resets cumulativeLitDays to 0!
      assert.equal(rolloverState.json.cumulativeLitDays, 1);

      // Completing a 1-minute quick focus session on the new day increments cumulativeLitDays 1 -> 2
      const day2Focus = await apiJson(ctx.port, 'POST', '/api/focus/complete', { minutes: 1 });
      assert.equal(day2Focus.status, 200);
      assert.equal(day2Focus.json.state.cumulativeLitDays, 2);
      assert.equal(day2Focus.json.state.pet.totalFocusMinutes, 31);
    });
  });

  describe('4. AC-4: Zero-Penalty Sleep Simulation & Gentle 1-Click Wake', () => {
    let ctx;

    before(async () => {
      ctx = await startTestServer({
        getToday: () => '2026-12-30'
      });
    });

    after(async () => {
      await ctx?.close();
    });

    it('AC-4: sleep-sim never kills pet or resets cumulativeLitDays; wake restores pet gently; feeding also wakes pet', async () => {
      // Seed 1 lit day and 20 focus minutes first
      const habitRes = await apiJson(ctx.port, 'POST', '/api/habits', { title: '整理桌面 3 分钟' });
      const habitId = habitRes.json.habit.id;
      await apiJson(ctx.port, 'POST', '/api/focus/complete', { minutes: 20, habitId });

      const beforeSleep = await apiJson(ctx.port, 'GET', '/api/state');
      assert.equal(beforeSleep.json.cumulativeLitDays, 1);
      assert.equal(beforeSleep.json.pet.totalFocusMinutes, 20);

      // Trigger sleep-sim (simulating missed days)
      const sleepRes = await apiJson(ctx.port, 'POST', '/api/pet/sleep-sim', {});
      assert.equal(sleepRes.status, 200);
      assert.equal(sleepRes.json.ok, true);
      assert.equal(sleepRes.json.state.pet.sleeping, true);
      assert.equal(sleepRes.json.state.pet.status, 'sleeping');
      assert.notEqual(sleepRes.json.state.pet.status, 'dead');
      assert.equal(sleepRes.json.state.pet.energy, 25);
      assert.ok(sleepRes.json.state.pet.energy > 0, 'Pet energy must never drop to 0');
      // Cumulative lit days and total focus minutes remain intact!
      assert.equal(sleepRes.json.state.cumulativeLitDays, 1);
      assert.equal(sleepRes.json.state.pet.totalFocusMinutes, 20);

      // 1-click gentle wake restores pet from sleeping to calm (energy >= 40, mood >= 65) with zero penalty
      const wakeRes = await apiJson(ctx.port, 'POST', '/api/pet/wake', {});
      assert.equal(wakeRes.status, 200);
      assert.equal(wakeRes.json.ok, true);
      assert.equal(wakeRes.json.state.pet.sleeping, false);
      assert.equal(wakeRes.json.state.pet.status, 'calm');
      assert.ok(wakeRes.json.state.pet.energy >= 40);
      assert.ok(wakeRes.json.state.pet.mood >= 65);
      assert.equal(wakeRes.json.state.cumulativeLitDays, 1);

      // Put pet back to sleep and verify checking a habit also wakes pet immediately
      await apiJson(ctx.port, 'POST', '/api/pet/sleep-sim', {});
      const toggleWake = await apiJson(ctx.port, 'POST', `/api/habits/${habitId}/toggle`, {});
      assert.equal(toggleWake.status, 200);
      assert.equal(toggleWake.json.state.pet.sleeping, false);
      assert.equal(toggleWake.json.state.pet.energy, 40); // 25 + 15
      assert.equal(toggleWake.json.state.pet.status, 'calm');

      // Feed focus (+25 energy -> 65 -> happy) and verify wake is idempotent (never lowers higher stats)
      await apiJson(ctx.port, 'POST', '/api/focus/complete', { minutes: 10 });
      const idempotentWake = await apiJson(ctx.port, 'POST', '/api/pet/wake', {});
      assert.equal(idempotentWake.status, 200);
      assert.equal(idempotentWake.json.state.pet.energy, 65);
      assert.equal(idempotentWake.json.state.pet.status, 'happy');
    });
  });

  describe('5. AC-5: SQLite Persistence Across Server Restart & /api/export JSON Backup', () => {
    let tmpDir;
    let dbPath;

    before(() => {
      tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), 'focuspet-qa-'));
      dbPath = path.join(tmpDir, 'focuspet-e2e.sqlite');
    });

    after(() => {
      if (tmpDir && fs.existsSync(tmpDir)) {
        fs.rmSync(tmpDir, { recursive: true, force: true });
      }
    });

    it('AC-5: persists habits, lit days, and pet state across createApp close & reopen and exports full JSON backup', async () => {
      // Boot 1st instance on temp SQLite file
      const app1 = await startTestServer({
        dbPath,
        getToday: () => '2026-12-29'
      });

      let h1Id;
      let h2Id;
      try {
        const h1 = await apiJson(app1.port, 'POST', '/api/habits', { title: '早起喝温水' });
        const h2 = await apiJson(app1.port, 'POST', '/api/habits', { title: '睡前冥想 5 分钟' });
        h1Id = h1.json.habit.id;
        h2Id = h2.json.habit.id;

        await apiJson(app1.port, 'POST', `/api/habits/${h1Id}/toggle`, {});
        await apiJson(app1.port, 'POST', '/api/focus/complete', { minutes: 25, habitId: h1Id });
        // Archive habit 2 to verify both active and archived records persist cleanly
        await apiJson(app1.port, 'DELETE', `/api/habits/${h2Id}`);
      } finally {
        await app1.close();
      }

      assert.ok(fs.existsSync(dbPath), 'SQLite database file must exist on disk');

      // Reopen 2nd instance pointing to the exact same SQLite file
      const app2 = await startTestServer({
        dbPath,
        getToday: () => '2026-12-29'
      });

      try {
        const stateRes = await apiJson(app2.port, 'GET', '/api/state');
        assert.equal(stateRes.status, 200);
        assert.equal(stateRes.json.cumulativeLitDays, 1);
        assert.equal(stateRes.json.pet.energy, 100); // 60 + 15 + 25
        assert.equal(stateRes.json.pet.mood, 100); // 75 + 10 + 15
        assert.equal(stateRes.json.pet.totalFocusMinutes, 25);
        assert.equal(stateRes.json.habits.length, 1);
        assert.equal(stateRes.json.habits[0].id, h1Id);
        assert.equal(stateRes.json.habits[0].title, '早起喝温水');
        assert.equal(stateRes.json.habits[0].completedToday, true);

        // Verify GET /api/export JSON backup bundle
        const exportRes = await apiJson(app2.port, 'GET', '/api/export');
        assert.equal(exportRes.status, 200);
        assert.match(String(exportRes.headers['content-disposition']), /attachment;\s*filename="focuspet-backup\.json"/);
        assert.equal(exportRes.json.ok, true);
        assert.ok(Date.parse(exportRes.json.exportedAt) > 0, 'exportedAt should be valid ISO date');
        assert.equal(exportRes.json.data.petState.name, '团子');
        assert.equal(exportRes.json.data.petState.totalFocusMinutes, 25);
        assert.equal(exportRes.json.data.habits.length, 2); // 1 active + 1 archived
        assert.deepEqual(exportRes.json.data.litDays, ['2026-12-29']);
        assert.equal(exportRes.json.data.focusLogs.length, 1);
        assert.equal(exportRes.json.data.focusLogs[0].minutes, 25);
        assert.equal(exportRes.json.data.focusLogs[0].habitId, h1Id);
      } finally {
        await app2.close();
      }
    });
  });

  describe('6. Static Asset Serving, Path Traversal Defense, SQLi/Body Guards, Rate Limiting & XSS Audit', () => {
    let ctx;

    before(async () => {
      ctx = await startTestServer({
        getToday: () => '2026-12-29'
      });
    });

    after(async () => {
      await ctx?.close();
    });

    it('serves public/index.html on GET /, plus styles.css and app.js with UTF-8 MIME types', async () => {
      const htmlRes = await rawHttpRequest({ port: ctx.port, method: 'GET', rawPath: '/' });
      assert.equal(htmlRes.status, 200);
      assert.match(String(htmlRes.headers['content-type']), /text\/html;\s*charset=utf-8/i);
      assert.match(htmlRes.text, /暖星专注宠\s*FocusPet/);
      assert.match(htmlRes.text, /累计点亮/);
      assert.match(htmlRes.text, /每日暖心打气语/);
      assert.match(htmlRes.text, /团子/);

      const cssRes = await rawHttpRequest({ port: ctx.port, method: 'GET', rawPath: '/styles.css' });
      assert.equal(cssRes.status, 200);
      assert.match(String(cssRes.headers['content-type']), /text\/css/i);

      const jsRes = await rawHttpRequest({ port: ctx.port, method: 'GET', rawPath: '/app.js' });
      assert.equal(jsRes.status, 200);
      assert.match(String(jsRes.headers['content-type']), /application\/javascript/i);

      const methodNotAllowed = await rawHttpRequest({ port: ctx.port, method: 'POST', rawPath: '/index.html' });
      assert.equal(methodNotAllowed.status, 405);
    });

    it('blocks raw, URL-encoded, backslash, colon, and null-byte path traversal attempts with 403/400', async () => {
      const traversalVectors = [
        '/../../package.json',
        '/../server/app.mjs',
        '/..%2Fpackage.json',
        '/%2e%2e%2fserver%2fapp.mjs',
        '/..%5cpackage.json',
        '/index.html%00.txt',
        '/C:%5CWindows%5Cwin.ini'
      ];

      for (const vector of traversalVectors) {
        const res = await rawHttpRequest({ port: ctx.port, method: 'GET', rawPath: vector });
        assert.equal(res.status, 403, `Expected 403 for traversal vector ${vector}, got ${res.status}`);
        assert.equal(res.json?.ok, false);
        // Ensure sensitive source/package contents are never leaked
        assert.doesNotMatch(res.text, /"focuspet-mvp"|DatabaseSync/);
      }

      const malformedUri = await rawHttpRequest({ port: ctx.port, method: 'GET', rawPath: '/%E0%A4%A' });
      assert.equal(malformedUri.status, 400);
    });

    it('neutralizes SQL injection & XSS strings via parameterized statements and enforces 16KB body cap', async () => {
      const maliciousTitle = `喝水'); DROP TABLE habits; -- <img src=x onerror=alert(1)>`;
      const createRes = await apiJson(ctx.port, 'POST', '/api/habits', { title: maliciousTitle });
      assert.equal(createRes.status, 201);
      assert.equal(createRes.json.habit.title, maliciousTitle);

      const stateRes = await apiJson(ctx.port, 'GET', '/api/state');
      assert.equal(stateRes.status, 200);
      assert.equal(stateRes.json.habits.length, 1);
      assert.equal(stateRes.json.habits[0].title, maliciousTitle);

      // Malformed JSON returns 400
      const badJsonRes = await rawHttpRequest({
        port: ctx.port,
        method: 'POST',
        rawPath: '/api/habits',
        headers: { 'Content-Type': 'application/json' },
        body: '{ invalid json'
      });
      assert.equal(badJsonRes.status, 400);

      // >16KB request payload returns 413 Payload Too Large
      const oversizedPayload = JSON.stringify({ title: 'A', padding: 'X'.repeat(18 * 1024) });
      const tooLargeRes = await rawHttpRequest({
        port: ctx.port,
        method: 'POST',
        rawPath: '/api/habits',
        headers: { 'Content-Type': 'application/json' },
        body: oversizedPayload
      });
      assert.equal(tooLargeRes.status, 413);
      assert.equal(tooLargeRes.json?.ok, false);
    });

    it('enforces per-IP rate limiting with HTTP 429 RATE_LIMITED and Retry-After header', async () => {
      const limited = await startTestServer({
        rateLimitMax: 5,
        rateLimitWindowMs: 60_000
      });

      try {
        for (let i = 1; i <= 5; i += 1) {
          const okRes = await apiJson(limited.port, 'GET', '/api/health');
          assert.equal(okRes.status, 200, `Request #${i} within rate limit should return 200`);
        }

        const blockedRes = await apiJson(limited.port, 'GET', '/api/health');
        assert.equal(blockedRes.status, 429);
        assert.equal(blockedRes.json.ok, false);
        assert.equal(blockedRes.json.code, 'RATE_LIMITED');
        assert.ok(Number(blockedRes.headers['retry-after']) >= 1, '429 response must include Retry-After header');
      } finally {
        await limited.close();
      }
    });

    it('passes static frontend XSS scan (zero innerHTML/outerHTML/eval) and backend SQL parameterization audit', () => {
      const indexHtml = fs.readFileSync(path.join(PUBLIC_DIR, 'index.html'), 'utf8');
      const appJs = fs.readFileSync(path.join(PUBLIC_DIR, 'app.js'), 'utf8');
      const stylesCss = fs.readFileSync(path.join(PUBLIC_DIR, 'styles.css'), 'utf8');

      // Strip comments in app.js before checking dangerous DOM XSS sinks
      const appJsCodeOnly = appJs
        .replace(/\/\*[\s\S]*?\*\//g, '')
        .replace(/^\s*\/\/.*$/gm, '');

      const dangerousJsSinks = [
        /\.\s*innerHTML\b/,
        /\.\s*outerHTML\b/,
        /\.\s*insertAdjacentHTML\b/,
        /\bdocument\.write\s*\(/,
        /\beval\s*\(/,
        /\bnew\s+Function\s*\(/
      ];

      for (const pattern of dangerousJsSinks) {
        assert.equal(
          pattern.test(appJsCodeOnly),
          false,
          `Frontend public/app.js must not use dangerous XSS sink matching ${pattern}`
        );
      }

      // Confirm safe DOM APIs are used instead
      assert.match(appJsCodeOnly, /\.textContent\s*=/);
      assert.match(appJsCodeOnly, /document\.createElement\s*\(/);

      // Ensure no inline event handlers or javascript: URLs in public/index.html or styles.css
      assert.equal(/\bon[a-z]+\s*=/i.test(indexHtml), false, 'public/index.html must not contain inline on*= event attributes');
      assert.equal(/javascript\s*:/i.test(indexHtml), false, 'public/index.html must not contain javascript: URLs');
      assert.equal(/javascript\s*:/i.test(stylesCss), false, 'public/styles.css must not contain javascript: URLs');

      // Audit server/app.mjs for parameterized prepared statements and zero interpolated SQL queries
      const serverApp = fs.readFileSync(path.join(SERVER_DIR, 'app.mjs'), 'utf8');
      assert.match(serverApp, /db\.prepare\s*\(/);
      assert.equal(/db\.(prepare|exec)\s*\(\s*`[^`]*\$\{/.test(serverApp), false, 'SQL statements must not use template string interpolation');
    });
  });
});
