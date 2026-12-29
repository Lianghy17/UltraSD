import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { createApp } from '../server/app.mjs';

const TIMEOUT_MS = 10_000;

async function runSmokeCheck() {
  const timer = setTimeout(() => {
    console.error(`[SMOKE FAIL] Timed out after ${TIMEOUT_MS}ms`);
    process.exit(1);
  }, TIMEOUT_MS);
  timer.unref();

  const tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), 'focuspet-smoke-'));
  const tmpDbPath = path.join(tmpDir, 'smoke.db');

  let app;
  try {
    app = createApp({ dbPath: tmpDbPath });

    const port = await new Promise((resolve, reject) => {
      app.server.once('error', reject);
      app.server.listen(0, '127.0.0.1', () => {
        const addr = app.server.address();
        if (!addr || typeof addr !== 'object') {
          reject(new Error('Failed to bind ephemeral port'));
          return;
        }
        resolve(addr.port);
      });
    });

    const baseUrl = `http://127.0.0.1:${port}`;

    // 1. Verify /api/health
    const healthRes = await fetch(`${baseUrl}/api/health`);
    assert.equal(healthRes.status, 200, `Expected /api/health status 200, got ${healthRes.status}`);
    const healthContentType = healthRes.headers.get('content-type') || '';
    assert.ok(
      healthContentType.includes('application/json'),
      `Expected /api/health JSON content-type, got "${healthContentType}"`
    );
    const healthJson = await healthRes.json();
    assert.equal(healthJson?.ok, true, 'Expected /api/health payload { ok: true }');

    // 2. Verify / (Static Frontend Entry)
    const rootRes = await fetch(`${baseUrl}/`);
    assert.equal(rootRes.status, 200, `Expected / status 200, got ${rootRes.status}`);
    const rootContentType = rootRes.headers.get('content-type') || '';
    assert.ok(
      rootContentType.includes('text/html'),
      `Expected / HTML content-type, got "${rootContentType}"`
    );
    const rootHtml = await rootRes.text();
    assert.ok(
      rootHtml.includes('FocusPet') && rootHtml.includes('暖星专注宠'),
      'Expected / HTML body to contain FocusPet brand title'
    );

    // 3. Verify /api/state (SQLite schema & seed readiness)
    const stateRes = await fetch(`${baseUrl}/api/state`);
    assert.equal(stateRes.status, 200, `Expected /api/state status 200, got ${stateRes.status}`);
    const stateJson = await stateRes.json();
    assert.equal(stateJson?.ok, true, 'Expected /api/state payload ok=true');
    assert.equal(stateJson?.pet?.name, '团子', 'Expected seeded companion pet "团子"');

    console.log('FocusPet READY');
  } finally {
    clearTimeout(timer);
    if (app) {
      await app.close();
    }
    try {
      fs.rmSync(tmpDir, { recursive: true, force: true });
    } catch {
      // Ignore transient cleanup lock on Windows
    }
  }
}

runSmokeCheck()
  .then(() => {
    process.exit(0);
  })
  .catch((err) => {
    console.error('[SMOKE FAIL]', err?.stack || err?.message || err);
    process.exit(1);
  });
