import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { createApp } from '../server/app.mjs';

async function runSmoke() {
  const tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), 'prompt-vault-smoke-'));
  const dbPath = path.join(tmpDir, 'smoke.db');

  const { server, close } = createApp({
    dbPath,
    adminInitPassword: 'SmokeCheck-StrongPass-2026'
  });

  try {
    await new Promise((resolve, reject) => {
      server.once('error', reject);
      server.listen(0, '127.0.0.1', resolve);
    });

    const addr = server.address();
    assert.ok(addr && typeof addr === 'object' && addr.port > 0, 'Expected ephemeral listening port');
    const baseUrl = `http://127.0.0.1:${addr.port}`;

    // 1. Verify /api/health
    const healthRes = await fetch(`${baseUrl}/api/health`);
    assert.equal(healthRes.status, 200, `Expected /api/health 200, got ${healthRes.status}`);
    const healthJson = await healthRes.json();
    assert.equal(healthJson.ok, true, 'Expected healthJson.ok === true');
    assert.equal(healthJson.keyVaulted, true, 'Expected healthJson.keyVaulted === true');
    assert.ok(
      healthJson.engineMode === 'builtin-engine' || healthJson.engineMode === 'upstream-llm',
      `Unexpected engineMode: ${healthJson.engineMode}`
    );

    // 2. Verify / (frontend static entry)
    const rootRes = await fetch(`${baseUrl}/`);
    assert.equal(rootRes.status, 200, `Expected / 200, got ${rootRes.status}`);
    const contentType = rootRes.headers.get('content-type') || '';
    assert.ok(contentType.includes('text/html'), `Expected HTML content-type, got ${contentType}`);
    const html = await rootRes.text();
    assert.ok(html.includes('AI 文案百宝箱'), 'Expected homepage HTML brand title');

    console.log('PromptVault READY');
  } finally {
    await close();
    try {
      fs.rmSync(tmpDir, { recursive: true, force: true });
    } catch {
      // Ignore transient Windows temp directory cleanup delays
    }
  }
}

runSmoke()
  .then(() => {
    process.exit(0);
  })
  .catch((err) => {
    console.error('[Smoke Check Failed]', err);
    process.exit(1);
  });
