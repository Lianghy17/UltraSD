import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { createApp } from '../server/app.mjs';

async function runSmoke() {
  const tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), 'splitsnap-smoke-'));
  const dbPath = path.join(tmpDir, 'smoke.sqlite');
  const { server, close } = createApp({ dbPath });

  try {
    await new Promise((resolve, reject) => {
      server.once('error', reject);
      server.listen(0, '127.0.0.1', resolve);
    });

    const address = server.address();
    assert.ok(address && typeof address === 'object' && address.port > 0, 'Expected ephemeral port binding');
    const baseUrl = `http://127.0.0.1:${address.port}`;

    // 1. Verify /api/health
    const healthRes = await fetch(`${baseUrl}/api/health`);
    assert.equal(healthRes.status, 200, `Expected GET /api/health 200, got ${healthRes.status}`);
    const healthJson = await healthRes.json();
    assert.equal(healthJson.ok, true, 'Expected /api/health payload { ok: true }');

    // 2. Verify / (Static Frontend Shell)
    const indexRes = await fetch(`${baseUrl}/`);
    assert.equal(indexRes.status, 200, `Expected GET / 200, got ${indexRes.status}`);
    const contentType = indexRes.headers.get('content-type') || '';
    assert.ok(contentType.includes('text/html'), `Expected text/html content-type, got ${contentType}`);
    const indexHtml = await indexRes.text();
    assert.ok(indexHtml.includes('SplitSnap'), 'Expected root HTML to contain SplitSnap');

    // 3. Verify /api/events (SQLite Initialization & Default Seeded Ledger)
    const eventsRes = await fetch(`${baseUrl}/api/events`);
    assert.equal(eventsRes.status, 200, `Expected GET /api/events 200, got ${eventsRes.status}`);
    const eventsJson = await eventsRes.json();
    assert.equal(eventsJson.ok, true, 'Expected /api/events ok: true');
    assert.ok(
      Array.isArray(eventsJson.events) && eventsJson.events.length >= 1,
      'Expected at least 1 seeded default event'
    );
    assert.ok(eventsJson.activeEvent?.event?.id, 'Expected activeEvent snapshot with valid event.id');

    console.log('SplitSnap READY');
  } finally {
    await close();
    try {
      fs.rmSync(tmpDir, { recursive: true, force: true });
    } catch {
      // Ignore transient file handle cleanup lag on Windows
    }
  }
}

runSmoke().catch((err) => {
  console.error('SplitSnap smoke check failed:', err);
  process.exit(1);
});
