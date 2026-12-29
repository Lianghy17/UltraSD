import test from 'node:test';
import assert from 'node:assert/strict';
import http from 'node:http';
import fs from 'node:fs';
import path from 'node:path';
import os from 'node:os';
import crypto from 'node:crypto';
import { fileURLToPath } from 'node:url';

import { createApp } from '../server/app.mjs';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const PROJECT_ROOT = path.resolve(__dirname, '..');
const PUBLIC_DIR = path.join(PROJECT_ROOT, 'public');
const SERVER_DIR = path.join(PROJECT_ROOT, 'server');

async function startTestServer(options = {}) {
  const app = createApp({
    dbPath: ':memory:',
    dailyQuota: 50,
    rateLimitMax: 300,
    ...options
  });
  await new Promise((resolve) => app.server.listen(0, '127.0.0.1', resolve));
  const { port } = app.server.address();
  const baseUrl = `http://127.0.0.1:${port}`;
  return { ...app, port, baseUrl };
}

async function jsonReq(baseUrl, routePath, { method = 'GET', token, body, headers = {} } = {}) {
  const reqHeaders = { ...headers };
  if (token) reqHeaders.Authorization = `Bearer ${token}`;
  let payload;
  if (body !== undefined) {
    if (typeof body === 'string') {
      payload = body;
    } else {
      reqHeaders['Content-Type'] = 'application/json';
      payload = JSON.stringify(body);
    }
  }
  const res = await fetch(`${baseUrl}${routePath}`, {
    method,
    headers: reqHeaders,
    body: payload
  });
  const text = await res.text();
  let data = null;
  try {
    data = text ? JSON.parse(text) : null;
  } catch {
    data = null;
  }
  return { status: res.status, headers: res.headers, text, data };
}

function rawHttpRequest({ port, method = 'GET', rawPath = '/', headers = {}, chunks = [] }) {
  return new Promise((resolve, reject) => {
    const req = http.request(
      {
        host: '127.0.0.1',
        port,
        method,
        path: rawPath,
        headers
      },
      (res) => {
        const bufParts = [];
        res.on('data', (c) => bufParts.push(c));
        res.on('end', () => {
          const text = Buffer.concat(bufParts).toString('utf8');
          let data = null;
          try {
            data = JSON.parse(text);
          } catch {
            data = null;
          }
          resolve({ status: res.statusCode, headers: res.headers, text, data });
        });
      }
    );
    req.on('error', reject);
    for (const chunk of chunks) {
      req.write(chunk);
    }
    req.end();
  });
}

test('AC-1: Zero secret key exposure across client assets, health, export, and upstream LLM proxy', async (t) => {
  // 1. Static source scan of public/* and server/*
  const publicFiles = fs.readdirSync(PUBLIC_DIR).filter((f) => /\.(html|js|css|mjs)$/.test(f));
  assert.ok(publicFiles.length >= 3, 'Expected public/ static assets to exist');
  for (const file of publicFiles) {
    const content = fs.readFileSync(path.join(PUBLIC_DIR, file), 'utf8');
    assert.equal(/\bsk-[A-Za-z0-9_-]{16,}\b/.test(content), false, `Secret sk-* leaked in public/${file}`);
    assert.equal(
      /(?:OPENAI_API_KEY|ANTHROPIC_API_KEY|LLM_API_KEY|MASTER_API_KEY)\s*[:=]\s*['"][^'"]+['"]/i.test(content),
      false,
      `Hardcoded API key assignment found in public/${file}`
    );
  }

  const serverFiles = fs.readdirSync(SERVER_DIR).filter((f) => /\.(js|mjs)$/.test(f));
  for (const file of serverFiles) {
    const content = fs.readFileSync(path.join(SERVER_DIR, file), 'utf8');
    assert.equal(/\bsk-[A-Za-z0-9_-]{20,}\b/.test(content), false, `Hardcoded live sk-* key in server/${file}`);
  }

  // 2. Runtime secret vaulting test with mock upstream LLM & injected master LLM_API_KEY
  const SENTINEL_SECRET = 'sk-live-ZhouMasterVaultSecretKey9988776655';
  const prevApiKey = process.env.LLM_API_KEY;
  const prevBaseUrl = process.env.LLM_BASE_URL;

  let capturedUpstreamAuth = '';
  const mockUpstream = http.createServer((req, res) => {
    capturedUpstreamAuth = req.headers.authorization || '';
    res.writeHead(200, { 'Content-Type': 'application/json; charset=utf-8' });
    // Intentionally echo the secret key + banned Ad-Law term to test defense-in-depth scrubbing
    res.end(
      JSON.stringify({
        choices: [
          {
            message: {
              content: `【爆款种草】这款冷萃咖啡液全网第一好喝！内部调试痕迹:${SENTINEL_SECRET}`
            }
          }
        ]
      })
    );
  });
  await new Promise((resolve) => mockUpstream.listen(0, '127.0.0.1', resolve));
  const upstreamPort = mockUpstream.address().port;

  process.env.LLM_API_KEY = SENTINEL_SECRET;
  process.env.LLM_BASE_URL = `http://127.0.0.1:${upstreamPort}/v1`;

  const ctx = await startTestServer();
  t.after(async () => {
    if (prevApiKey === undefined) delete process.env.LLM_API_KEY;
    else process.env.LLM_API_KEY = prevApiKey;
    if (prevBaseUrl === undefined) delete process.env.LLM_BASE_URL;
    else process.env.LLM_BASE_URL = prevBaseUrl;
    await ctx.close();
    await new Promise((resolve) => mockUpstream.close(resolve));
  });

  // Check /api/health
  const health = await jsonReq(ctx.baseUrl, '/api/health');
  assert.equal(health.status, 200);
  assert.equal(health.data.ok, true);
  assert.equal(health.data.keyVaulted, true);
  assert.equal(health.data.engineMode, 'upstream-llm');
  assert.equal(health.text.includes(SENTINEL_SECRET), false, '/api/health must never leak LLM_API_KEY');

  // Check /, /app.js, /styles.css over HTTP
  for (const assetPath of ['/', '/index.html', '/app.js', '/styles.css']) {
    const res = await fetch(`${ctx.baseUrl}${assetPath}`);
    const bodyText = await res.text();
    assert.equal(res.status, 200, `Expected 200 for ${assetPath}`);
    assert.equal(bodyText.includes(SENTINEL_SECRET), false, `${assetPath} must never contain LLM_API_KEY`);
    assert.equal(res.headers.get('x-content-type-options'), 'nosniff');
  }

  // Generate via upstream proxy and ensure server sent Bearer key to upstream while scrubbing response
  const staffLogin = await jsonReq(ctx.baseUrl, '/api/auth/login', {
    method: 'POST',
    body: { username: 'xiaochen', password: 'Chen-8888' }
  });
  assert.equal(staffLogin.status, 200);

  const genRes = await jsonReq(ctx.baseUrl, '/api/generate', {
    method: 'POST',
    token: staffLogin.data.token,
    body: {
      templateId: 'xhs',
      productName: '冷萃黑咖啡液',
      sellingPoints: '0糖0脂 3秒即溶'
    }
  });
  assert.equal(genRes.status, 201);
  assert.equal(capturedUpstreamAuth, `Bearer ${SENTINEL_SECRET}`);
  assert.equal(genRes.text.includes(SENTINEL_SECRET), false, 'scrubSecrets must strip echoed LLM_API_KEY');
  assert.equal(genRes.data.generation.outputCopy.includes('全网第一'), false, 'Ad-Law sanitizer also applies to upstream output');

  // Check /api/admin/export has zero trace of SENTINEL_SECRET
  const adminLogin = await jsonReq(ctx.baseUrl, '/api/auth/login', {
    method: 'POST',
    body: { username: 'laozhou', password: 'ZhouAdmin-2026' }
  });
  assert.equal(adminLogin.status, 200);
  const exp = await jsonReq(ctx.baseUrl, '/api/admin/export', { token: adminLogin.data.token });
  assert.equal(exp.status, 200);
  assert.equal(exp.text.includes(SENTINEL_SECRET), false, '/api/admin/export must never expose LLM_API_KEY');
});

test('AC-2: Salted scrypt password hashing (zero plaintext on disk), 1-click reset & active toggle immediate session revocation', async (t) => {
  const tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), 'pv-qa-ac2-'));
  const dbPath = path.join(tmpDir, 'vault-test.db');
  const ctx = await startTestServer({ dbPath });

  t.after(async () => {
    await ctx.close();
    fs.rmSync(tmpDir, { recursive: true, force: true });
  });

  // 1. Inspect SQLite users table directly: verify scrypt parameters & zero plaintext passwords
  const usersInDb = ctx.db.prepare('SELECT * FROM users ORDER BY id ASC').all();
  assert.equal(usersInDb.length, 2);
  const serializedUsers = JSON.stringify(usersInDb);
  assert.equal(serializedUsers.includes('ZhouAdmin-2026'), false, 'Admin plaintext password must NEVER appear in users table');
  assert.equal(serializedUsers.includes('Chen-8888'), false, 'Staff plaintext password must NEVER appear in users table');

  for (const row of usersInDb) {
    assert.match(row.salt_hex, /^[0-9a-f]{32}$/, 'salt_hex must be 16-byte (32 hex char) random salt');
    assert.match(row.password_hash, /^[0-9a-f]{128}$/, 'password_hash must be 64-byte (128 hex char) scrypt output');
    const expectedPassword = row.username === 'laozhou' ? 'ZhouAdmin-2026' : 'Chen-8888';
    const derived = crypto.scryptSync(expectedPassword, row.salt_hex, 64).toString('hex');
    assert.equal(row.password_hash, derived, `scrypt derivation mismatch for ${row.username}`);
  }

  // Flush WAL and inspect raw SQLite file bytes on disk
  ctx.db.exec('PRAGMA wal_checkpoint(FULL);');
  for (const f of fs.readdirSync(tmpDir)) {
    const rawBytes = fs.readFileSync(path.join(tmpDir, f)).toString('utf8');
    assert.equal(rawBytes.includes('ZhouAdmin-2026'), false, `Plaintext admin password found on disk in ${f}`);
    assert.equal(rawBytes.includes('Chen-8888'), false, `Plaintext staff password found on disk in ${f}`);
  }

  // 2. Login as staff (xiaochen) and admin (laozhou), verify session token is SHA-256 hashed in DB
  const badLogin = await jsonReq(ctx.baseUrl, '/api/auth/login', {
    method: 'POST',
    body: { username: 'xiaochen', password: 'WrongPassword' }
  });
  assert.equal(badLogin.status, 401);

  const staffLogin1 = await jsonReq(ctx.baseUrl, '/api/auth/login', {
    method: 'POST',
    body: { username: 'xiaochen', password: 'Chen-8888' }
  });
  assert.equal(staffLogin1.status, 200);
  const oldStaffToken = staffLogin1.data.token;
  const staffId = staffLogin1.data.user.id;
  assert.ok(oldStaffToken && oldStaffToken.length >= 32);

  const sessionRows = ctx.db.prepare('SELECT * FROM sessions WHERE user_id = ?').all(staffId);
  assert.equal(sessionRows.length, 1);
  assert.notEqual(sessionRows[0].token_hash, oldStaffToken, 'Raw Bearer token must never be stored in sessions table');
  assert.equal(
    sessionRows[0].token_hash,
    crypto.createHash('sha256').update(oldStaffToken).digest('hex'),
    'sessions.token_hash must equal SHA-256(token)'
  );

  // Non-admin staff must get 403 on admin endpoints
  const staffTryAdmin = await jsonReq(ctx.baseUrl, '/api/admin/staff', { token: oldStaffToken });
  assert.equal(staffTryAdmin.status, 403);

  const adminLogin = await jsonReq(ctx.baseUrl, '/api/auth/login', {
    method: 'POST',
    body: { username: 'laozhou', password: 'ZhouAdmin-2026' }
  });
  assert.equal(adminLogin.status, 200);
  const adminToken = adminLogin.data.token;
  const adminId = adminLogin.data.user.id;

  // Verify oldStaffToken works before reset
  const meBeforeReset = await jsonReq(ctx.baseUrl, '/api/me', { token: oldStaffToken });
  assert.equal(meBeforeReset.status, 200);

  // 3. Admin 1-Click Password Reset (with empty body Content-Length: 0 to verify Section 5 Empty Body Tolerance)
  const resetRes = await rawHttpRequest({
    port: ctx.port,
    method: 'POST',
    rawPath: `/api/admin/staff/${staffId}/reset-password`,
    headers: {
      Authorization: `Bearer ${adminToken}`,
      'Content-Length': '0'
    }
  });
  assert.equal(resetRes.status, 200);
  assert.equal(resetRes.data.ok, true);
  assert.equal(resetRes.data.revokedSessions, true);
  const newTempPassword = resetRes.data.tempPassword;
  assert.match(newTempPassword, /^Zhou-[A-Za-z0-9]{6}$/);

  // Verify new tempPassword is NOT stored in plaintext in SQLite
  const updatedStaffRow = ctx.db.prepare('SELECT * FROM users WHERE id = ?').get(staffId);
  assert.equal(JSON.stringify(updatedStaffRow).includes(newTempPassword), false);

  // Verify old Bearer token is IMMEDIATELY revoked (401 on /api/me and /api/generate)
  const meAfterReset = await jsonReq(ctx.baseUrl, '/api/me', { token: oldStaffToken });
  assert.equal(meAfterReset.status, 401, 'Old Bearer token must be immediately revoked upon password reset');
  const genWithRevokedToken = await jsonReq(ctx.baseUrl, '/api/generate', {
    method: 'POST',
    token: oldStaffToken,
    body: { templateId: 'xhs', productName: '防晒衣', sellingPoints: '凉感透气' }
  });
  assert.equal(genWithRevokedToken.status, 401);

  // Old password no longer works; new tempPassword logs in cleanly
  const oldPwdLogin = await jsonReq(ctx.baseUrl, '/api/auth/login', {
    method: 'POST',
    body: { username: 'xiaochen', password: 'Chen-8888' }
  });
  assert.equal(oldPwdLogin.status, 401);

  const newPwdLogin = await jsonReq(ctx.baseUrl, '/api/auth/login', {
    method: 'POST',
    body: { username: 'xiaochen', password: newTempPassword }
  });
  assert.equal(newPwdLogin.status, 200);
  const activeStaffToken = newPwdLogin.data.token;

  // 4. toggle-active (active: false) immediately revokes active sessions (401) and blocks login (403 ACCOUNT_DISABLED)
  const selfFreeze = await jsonReq(ctx.baseUrl, `/api/admin/staff/${adminId}/toggle-active`, {
    method: 'POST',
    token: adminToken,
    body: { active: false }
  });
  assert.equal(selfFreeze.status, 400, 'Admin must not be able to disable own admin account');

  const freezeRes = await jsonReq(ctx.baseUrl, `/api/admin/staff/${staffId}/toggle-active`, {
    method: 'POST',
    token: adminToken,
    body: { active: false }
  });
  assert.equal(freezeRes.status, 200);
  assert.equal(freezeRes.data.active, false);
  assert.equal(freezeRes.data.revokedSessions, true);

  // Active session immediately revoked (401)
  const meAfterFreeze = await jsonReq(ctx.baseUrl, '/api/me', { token: activeStaffToken });
  assert.equal(meAfterFreeze.status, 401, 'Frozen staff active session must be immediately revoked (401)');

  // Frozen staff login blocked with 403 ACCOUNT_DISABLED
  const frozenLogin = await jsonReq(ctx.baseUrl, '/api/auth/login', {
    method: 'POST',
    body: { username: 'xiaochen', password: newTempPassword }
  });
  assert.equal(frozenLogin.status, 403);
  assert.equal(frozenLogin.data.code, 'ACCOUNT_DISABLED');

  // Unfreeze restores login capability, and logout invalidates token
  const unfreezeRes = await jsonReq(ctx.baseUrl, `/api/admin/staff/${staffId}/toggle-active`, {
    method: 'POST',
    token: adminToken,
    body: { active: true }
  });
  assert.equal(unfreezeRes.status, 200);
  assert.equal(unfreezeRes.data.active, true);

  const restoredLogin = await jsonReq(ctx.baseUrl, '/api/auth/login', {
    method: 'POST',
    body: { username: 'xiaochen', password: newTempPassword }
  });
  assert.equal(restoredLogin.status, 200);

  const logoutRes = await rawHttpRequest({
    port: ctx.port,
    method: 'POST',
    rawPath: '/api/auth/logout',
    headers: {
      Authorization: `Bearer ${restoredLogin.data.token}`,
      'Content-Length': '0'
    }
  });
  assert.equal(logoutRes.status, 200);
  const meAfterLogout = await jsonReq(ctx.baseUrl, '/api/me', { token: restoredLogin.data.token });
  assert.equal(meAfterLogout.status, 401);
});

test('AC-3: Copy generation across xhs/taobao/douyin, clientReqId duplicate-click idempotency, and dailyQuota 429 fuse', async (t) => {
  let mockToday = '2026-06-18';
  const ctx = await startTestServer({
    dailyQuota: 4,
    getToday: () => mockToday
  });
  t.after(async () => {
    await ctx.close();
  });

  const login = await jsonReq(ctx.baseUrl, '/api/auth/login', {
    method: 'POST',
    body: { username: 'xiaochen', password: 'Chen-8888' }
  });
  assert.equal(login.status, 200);
  const token = login.data.token;
  assert.equal(login.data.user.dailyQuota, 4);
  assert.equal(login.data.user.usedToday, 0);

  // 1. Generate across all 3 templates: xhs, taobao, douyin
  const tplChecks = [
    { id: 'xhs', marker: '小红书' },
    { id: 'taobao', marker: '标题' },
    { id: 'douyin', marker: '小黄车' }
  ];

  for (let i = 0; i < tplChecks.length; i += 1) {
    const { id, marker } = tplChecks[i];
    const res = await jsonReq(ctx.baseUrl, '/api/generate', {
      method: 'POST',
      token,
      body: {
        templateId: id,
        productName: '云感冰丝防晒衣',
        sellingPoints: 'UPF50+防晒、冰感透气、显瘦连帽',
        clientReqId: `req-${id}-001`
      }
    });
    assert.equal(res.status, 201, `Expected 201 for template ${id}`);
    assert.equal(res.data.ok, true);
    assert.equal(res.data.generation.templateId, id);
    assert.ok(res.data.generation.outputCopy.includes('云感冰丝防晒衣'));
    assert.ok(res.data.generation.outputCopy.includes(marker), `Expected ${id} copy to contain ${marker}`);
    assert.equal(res.data.usedToday, i + 1);
    assert.equal(res.data.dailyQuota, 4);
  }

  // 2. Duplicate-click idempotency via clientReqId: returns 200 WITHOUT extra quota deduction
  const dupRes = await jsonReq(ctx.baseUrl, '/api/generate', {
    method: 'POST',
    token,
    body: {
      templateId: 'xhs',
      productName: '云感冰丝防晒衣',
      sellingPoints: 'UPF50+防晒、冰感透气、显瘦连帽',
      clientReqId: 'req-xhs-001'
    }
  });
  assert.equal(dupRes.status, 200, 'Duplicate clientReqId must return 200');
  assert.equal(dupRes.data.usedToday, 3, 'Duplicate clientReqId must NOT deduct another quota unit');

  // 3. Consume final (4th) quota unit -> 201; then 5th distinct call hits 429 QUOTA_EXCEEDED
  const fourthRes = await jsonReq(ctx.baseUrl, '/api/generate', {
    method: 'POST',
    token,
    body: {
      templateId: 'douyin',
      productName: '冷萃黑咖啡液',
      sellingPoints: '0糖0脂 阿拉比卡豆',
      clientReqId: 'req-fourth-004'
    }
  });
  assert.equal(fourthRes.status, 201);
  assert.equal(fourthRes.data.usedToday, 4);

  const fifthRes = await jsonReq(ctx.baseUrl, '/api/generate', {
    method: 'POST',
    token,
    body: {
      templateId: 'taobao',
      productName: '超额测试商品',
      sellingPoints: '测试熔断拦截',
      clientReqId: 'req-fifth-blocked'
    }
  });
  assert.equal(fifthRes.status, 429);
  assert.equal(fifthRes.data.code, 'QUOTA_EXCEEDED');
  assert.match(fifthRes.data.error, /上限|熔断|额度/);

  // Idempotent retry of already-succeeded request STILL returns 200 even after quota is full
  const retryAtCap = await jsonReq(ctx.baseUrl, '/api/generate', {
    method: 'POST',
    token,
    body: {
      templateId: 'douyin',
      productName: '冷萃黑咖啡液',
      sellingPoints: '0糖0脂 阿拉比卡豆',
      clientReqId: 'req-fourth-004'
    }
  });
  assert.equal(retryAtCap.status, 200);
  assert.equal(retryAtCap.data.generation.id, fourthRes.data.generation.id);

  // Verify GET /api/me history has exactly 4 items
  const meRes = await jsonReq(ctx.baseUrl, '/api/me', { token });
  assert.equal(meRes.status, 200);
  assert.equal(meRes.data.user.usedToday, 4);
  assert.equal(meRes.data.templates.length, 3);
  assert.equal(meRes.data.history.length, 4);

  // 4. Next UTC+8 day resets daily quota automatically
  mockToday = '2026-06-19';
  const nextDayRes = await jsonReq(ctx.baseUrl, '/api/generate', {
    method: 'POST',
    token,
    body: {
      templateId: 'xhs',
      productName: '次日额度恢复测试',
      sellingPoints: '清爽控油'
    }
  });
  assert.equal(nextDayRes.status, 201);
  assert.equal(nextDayRes.data.usedToday, 1);
});

test('AC-4 & AC-5 (v2 Amendment): Admin staff stats, credential-stripped audit export, and Ad-Law extreme word sanitization', async (t) => {
  const prevApiKey = process.env.LLM_API_KEY;
  const prevBaseUrl = process.env.LLM_BASE_URL;
  delete process.env.LLM_API_KEY;
  delete process.env.LLM_BASE_URL;

  const ctx = await startTestServer();
  t.after(async () => {
    if (prevApiKey !== undefined) process.env.LLM_API_KEY = prevApiKey;
    if (prevBaseUrl !== undefined) process.env.LLM_BASE_URL = prevBaseUrl;
    await ctx.close();
  });

  const adminLogin = await jsonReq(ctx.baseUrl, '/api/auth/login', {
    method: 'POST',
    body: { username: 'laozhou', password: 'ZhouAdmin-2026' }
  });
  assert.equal(adminLogin.status, 200);
  const adminToken = adminLogin.data.token;

  // Create new staff member + verify 409 DUPLICATE_USER protection
  const createStaff = await jsonReq(ctx.baseUrl, '/api/admin/staff', {
    method: 'POST',
    token: adminToken,
    body: { username: 'xiaoai', displayName: '小艾(抖音编导)' }
  });
  assert.equal(createStaff.status, 201);
  assert.match(createStaff.data.tempPassword, /^Zhou-[A-Za-z0-9]{6}$/);

  const dupStaff = await jsonReq(ctx.baseUrl, '/api/admin/staff', {
    method: 'POST',
    token: adminToken,
    body: { username: 'xiaoai', displayName: '重复账号' }
  });
  assert.equal(dupStaff.status, 409);
  assert.equal(dupStaff.data.code, 'DUPLICATE_USER');

  // Login as new staff xiaoai and trigger AC-5 Ad-Law extreme terms
  const xiaoaiLogin = await jsonReq(ctx.baseUrl, '/api/auth/login', {
    method: 'POST',
    body: { username: 'xiaoai', password: createStaff.data.tempPassword }
  });
  assert.equal(xiaoaiLogin.status, 200);
  const xiaoaiToken = xiaoaiLogin.data.token;

  const bannedInputGen = await jsonReq(ctx.baseUrl, '/api/generate', {
    method: 'POST',
    token: xiaoaiToken,
    body: {
      templateId: 'taobao',
      productName: '顶级蚕丝面膜',
      sellingPoints: '全网第一补水黑科技、国家级实验室配方、最强修护力、史无前例折扣、绝对第一口碑、第一品牌直供、100%根治干燥'
    }
  });
  assert.equal(bannedInputGen.status, 201);
  const gen = bannedInputGen.data.generation;

  // Assert ALL Ad-Law extreme terms are sanitized out of outputCopy
  for (const banned of ['全网第一', '国家级', '顶级', '最强', '史无前例', '绝对第一', '第一品牌', '100%根治']) {
    assert.equal(
      gen.outputCopy.includes(banned),
      false,
      `Banned Ad-Law extreme term "${banned}" must be sanitized out of outputCopy`
    );
  }
  // Assert compliant replacements are present
  assert.ok(gen.outputCopy.includes('口碑热销'), 'Expected 全网第一 -> 口碑热销');
  assert.ok(gen.outputCopy.includes('高标准严选'), 'Expected 国家级 -> 高标准严选');
  assert.ok(gen.outputCopy.includes('旗舰品质'), 'Expected 顶级 -> 旗舰品质');

  // Assert adLawWarnings + adLawNotice populated per v2 Amendment
  assert.ok(Array.isArray(gen.adLawWarnings) && gen.adLawWarnings.length >= 3);
  const warningOriginals = gen.adLawWarnings.map((w) => w.original);
  assert.ok(warningOriginals.includes('全网第一'));
  assert.ok(warningOriginals.includes('国家级'));
  assert.ok(warningOriginals.includes('顶级'));
  for (const w of gen.adLawWarnings) {
    assert.ok(typeof w.original === 'string' && w.original.length > 0);
    assert.ok(typeof w.replacedWith === 'string' && w.replacedWith.length > 0);
  }
  assert.equal(typeof gen.adLawNotice, 'string');
  assert.match(gen.adLawNotice, /广告法|极限|人工/, 'adLawNotice must remind staff of final human compliance review');

  // Clean input without extreme words should have empty adLawWarnings and null adLawNotice
  const cleanGen = await jsonReq(ctx.baseUrl, '/api/generate', {
    method: 'POST',
    token: xiaoaiToken,
    body: {
      templateId: 'xhs',
      productName: '原木桌面收纳盒',
      sellingPoints: '胡桃木材质、分区合理、防滑底座'
    }
  });
  assert.equal(cleanGen.status, 201);
  assert.deepEqual(cleanGen.data.generation.adLawWarnings, []);
  assert.equal(cleanGen.data.generation.adLawNotice, null);

  // AC-4: Admin usage stats reflect xiaoai's 2 generations today
  const staffList = await jsonReq(ctx.baseUrl, '/api/admin/staff', { token: adminToken });
  assert.equal(staffList.status, 200);
  const xiaoaiStat = staffList.data.staff.find((s) => s.username === 'xiaoai');
  assert.ok(xiaoaiStat, 'xiaoai must appear in /api/admin/staff');
  assert.equal(xiaoaiStat.usedToday, 2);
  assert.equal(xiaoaiStat.dailyQuota, 50);
  assert.equal(xiaoaiStat.active, true);

  // AC-4: Admin JSON export strips salt_hex & password_hash while preserving generation audit trail
  const exportRes = await jsonReq(ctx.baseUrl, '/api/admin/export', { token: adminToken });
  assert.equal(exportRes.status, 200);
  assert.equal(exportRes.data.ok, true);
  assert.ok(typeof exportRes.data.exportedAt === 'string');
  assert.ok(Array.isArray(exportRes.data.users) && exportRes.data.users.length === 3);
  assert.ok(Array.isArray(exportRes.data.generations) && exportRes.data.generations.length === 2);

  for (const u of exportRes.data.users) {
    assert.equal('salt_hex' in u, false, 'Exported user must strip salt_hex');
    assert.equal('saltHex' in u, false, 'Exported user must strip saltHex');
    assert.equal('password_hash' in u, false, 'Exported user must strip password_hash');
    assert.equal('passwordHash' in u, false, 'Exported user must strip passwordHash');
    assert.equal('session_version' in u, false, 'Exported user must strip session_version');
  }
  assert.equal(exportRes.text.includes('salt_hex'), false);
  assert.equal(exportRes.text.includes('password_hash'), false);

  const exportedFlaggedGen = exportRes.data.generations.find((g) => g.id === gen.id);
  assert.ok(exportedFlaggedGen);
  assert.ok(exportedFlaggedGen.adLawWarnings.length >= 3);
  assert.ok(typeof exportedFlaggedGen.adLawNotice === 'string');
});

test('Security NFRs: Path traversal 403, >16KB payload 413, per-IP rate limit 429, and static XSS scan', async (t) => {
  // 1. Static XSS sink & LAN HTTP fallback scan on public/*
  const htmlSource = fs.readFileSync(path.join(PUBLIC_DIR, 'index.html'), 'utf8');
  const jsSource = fs.readFileSync(path.join(PUBLIC_DIR, 'app.js'), 'utf8');

  for (const [name, src] of [['public/index.html', htmlSource], ['public/app.js', jsSource]]) {
    assert.equal(/\.(?:innerHTML|outerHTML)\s*=/.test(src), false, `Unsafe innerHTML/outerHTML assignment in ${name}`);
    assert.equal(/\binsertAdjacentHTML\s*\(/.test(src), false, `Unsafe insertAdjacentHTML call in ${name}`);
    assert.equal(/\bdocument\.write\s*\(/.test(src), false, `Unsafe document.write call in ${name}`);
    assert.equal(/\beval\s*\(/.test(src), false, `Unsafe eval() call in ${name}`);
  }
  assert.ok(jsSource.includes('textContent'), 'Frontend should render dynamic data safely via textContent');
  assert.ok(jsSource.includes('randomUUID'), 'Frontend should use crypto.randomUUID when available');
  assert.ok(jsSource.includes('getRandomValues') || jsSource.includes('Math.random'), 'Frontend must provide LAN HTTP fallback for randomUUID');
  assert.ok(htmlSource.includes('id="adLawBanner"'), 'Frontend HTML must include #adLawBanner for AC-5 warning');

  const ctx = await startTestServer({ rateLimitMax: 50 });
  t.after(async () => {
    await ctx.close();
  });

  // 2. Path traversal & dotfile access over raw HTTP socket (bypassing client URL normalization) -> 403
  const traversalPaths = [
    '/../package.json',
    '/..%2fpackage.json',
    '/..%2Fserver%2Fapp.mjs',
    '/%2e%2e/package.json',
    '/..%5cpackage.json',
    '/.env',
    '/.ultrasde/state.json'
  ];
  for (const maliciousPath of traversalPaths) {
    const res = await rawHttpRequest({ port: ctx.port, method: 'GET', rawPath: maliciousPath });
    assert.equal(res.status, 403, `Expected 403 FORBIDDEN_PATH for "${maliciousPath}", got ${res.status}`);
  }

  // 3. >16KB body cap -> 413 PAYLOAD_TOO_LARGE (both declared Content-Length and chunked streaming)
  const oversizedPayload = JSON.stringify({
    username: 'xiaochen',
    password: 'x'.repeat(18 * 1024)
  });
  const largeWithLen = await rawHttpRequest({
    port: ctx.port,
    method: 'POST',
    rawPath: '/api/auth/login',
    headers: {
      'Content-Type': 'application/json',
      'Content-Length': String(Buffer.byteLength(oversizedPayload))
    },
    chunks: [oversizedPayload]
  });
  assert.equal(largeWithLen.status, 413);
  assert.equal(largeWithLen.data?.code, 'PAYLOAD_TOO_LARGE');

  const largeChunked = await rawHttpRequest({
    port: ctx.port,
    method: 'POST',
    rawPath: '/api/auth/login',
    headers: {
      'Content-Type': 'application/json',
      'Transfer-Encoding': 'chunked'
    },
    chunks: [oversizedPayload.slice(0, 9000), oversizedPayload.slice(9000)]
  });
  assert.equal(largeChunked.status, 413);
  assert.equal(largeChunked.data?.code, 'PAYLOAD_TOO_LARGE');

  // 4. Per-IP Rate Limiter -> 429 RATE_LIMITED
  const rlCtx = await startTestServer({ rateLimitMax: 5 });
  t.after(async () => {
    await rlCtx.close();
  });

  for (let i = 0; i < 5; i += 1) {
    const okRes = await jsonReq(rlCtx.baseUrl, '/api/health');
    assert.equal(okRes.status, 200);
  }
  const throttled = await jsonReq(rlCtx.baseUrl, '/api/health');
  assert.equal(throttled.status, 429);
  assert.equal(throttled.data.code, 'RATE_LIMITED');
  assert.ok(Number(throttled.headers.get('retry-after')) >= 1);
});
