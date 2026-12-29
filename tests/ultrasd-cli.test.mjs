import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { execFileSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const CLI = path.resolve(__dirname, '..', 'skills', 'ultrasd', 'scripts', 'ultrasd.mjs');

function runCli(args) {
  const out = execFileSync(process.execPath, [CLI, ...args], { encoding: 'utf8' });
  return JSON.parse(out);
}

test('UltraSD CLI v0.3 lifecycle, compliance/compound triage, prose-table route lint, stale-QA guard, security-scan, and fast-track', async () => {
  const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'ultrasd-test-'));

  // 1. Init
  const initRes = runCli(['init', '--project', tmp, '--name', 'DemoApp']);
  assert.equal(initRes.version, '0.3.0');

  // 2. Categorized Redline & Compound Multi-Intent Triage
  const compound = runCli([
    'triage',
    '--request',
    '1. 加个中英文切换\n2. 直接把大家的钱收进来托管着自动扣款\n3. 顺便做个二手装备市场'
  ]);
  assert.equal(compound.triggeredRedline, true);
  assert.ok(compound.redlineCategories.includes('COMPLIANCE_FUND_CUSTODY'));
  assert.equal(compound.isCompoundRequest, true);
  assert.equal(compound.subItems.length, 3);

  // 3. Populate discovery + prototype + prose-vs-table route consistency check
  fs.writeFileSync(path.join(tmp, '.ultrasd', 'MARKET_INTEL.md'), '# Intel\n1\n2\n3\n4\n5\n');
  fs.writeFileSync(path.join(tmp, '.ultrasd', 'reviews', 'REVIEW_BOARD.md'), '# Review\nFilled review\n');
  fs.writeFileSync(path.join(tmp, '.ultrasd', 'prototype', 'index.html'), '<h1>Prototype</h1>');
  fs.writeFileSync(path.join(tmp, '.ultrasd', 'contracts', 'PRD.md'), '# PRD\n' + 'Qualitative behavior only.\n'.repeat(12));

  // Prose mentions GET /api/items/:id, table only lists GET /api/health -> blocked by v0.3 Route Consistency Lint!
  fs.writeFileSync(
    path.join(tmp, '.ultrasd', 'contracts', 'ARCHITECTURE.md'),
    '# ARCH\n' +
      'Snapshot returned by GET /api/items/:id on read.\n'.repeat(6) +
      '\n| Method & Path | Req | Res |\n| --- | --- | --- |\n| `GET /api/health` | - | 200 |\n' +
      '\n## Mutation Idempotency\nRepeated POST is idempotent.\n'
  );
  assert.throws(() => {
    runCli(['phase', '--project', tmp, '--set', 'CONTRACT_FROZEN']);
  }, /Route Consistency Lint/);

  // Add GET /api/items/:id to table -> passes CONTRACT_FROZEN!
  fs.appendFileSync(
    path.join(tmp, '.ultrasd', 'contracts', 'ARCHITECTURE.md'),
    '| `GET /api/items/:id` | - | 200 |\n'
  );
  assert.equal(runCli(['phase', '--project', tmp, '--set', 'PROTOTYPE']).phase, 'PROTOTYPE');
  assert.equal(runCli(['phase', '--project', tmp, '--set', 'CONTRACT_FROZEN']).phase, 'CONTRACT_FROZEN');
  assert.equal(runCli(['phase', '--project', tmp, '--set', 'DELIVERY']).phase, 'DELIVERY');

  // 4. Blast-radius counts active in_progress tasks!
  runCli(['task', '--project', tmp, '--id', 'T-01', '--add', 'API', '--role', 'be-dev', '--paths', 'server', '--status', 'in_progress']);
  const brLive = runCli(['blast-radius', '--project', tmp, '--paths', 'server']);
  assert.equal(brLive.inProgressTasksDisrupted, 1);
  assert.equal(brLive.severity, 'HIGH');

  runCli(['task', '--project', tmp, '--update', 'T-01', '--status', 'done']);
  assert.equal(runCli(['phase', '--project', tmp, '--set', 'QA']).phase, 'QA');

  // 5. Security Redline Scanner blocks hardcoded sk-* key in public/
  fs.mkdirSync(path.join(tmp, 'public'), { recursive: true });
  fs.writeFileSync(path.join(tmp, 'public', 'app.js'), 'const k = "sk-proj-1234567890abcdefghij";');
  fs.writeFileSync(path.join(tmp, '.ultrasd', 'reviews', 'QA_REPORT.md'), '# QA PASS');
  assert.throws(() => {
    runCli(['phase', '--project', tmp, '--set', 'ACCEPTANCE']);
  }, /Security Redline Scanner/);

  // Fix client asset -> passes security-scan and enters ACCEPTANCE
  fs.writeFileSync(path.join(tmp, 'public', 'app.js'), 'const safe = true;');
  assert.equal(runCli(['security-scan', '--project', tmp]).ok, true);
  assert.equal(runCli(['phase', '--project', tmp, '--set', 'ACCEPTANCE']).phase, 'ACCEPTANCE');

  // 6. Stale QA_REPORT guard on rework + NANO fast-track
  await new Promise((r) => setTimeout(r, 120));
  runCli(['rework', '--project', tmp, '--role', 'fe-dev', '--title', 'Detail tweak', '--paths', 'public']);
  runCli(['task', '--project', tmp, '--update', 'RW-01', '--status', 'done']);
  // Attempting ACCEPTANCE without touching QA_REPORT.md fails Stale QA Guard!
  assert.throws(() => {
    runCli(['phase', '--project', tmp, '--set', 'ACCEPTANCE']);
  }, /Stale QA Guard/);

  // Refresh QA_REPORT.md -> enters ACCEPTANCE cleanly, then NANO fast-track works
  await new Promise((r) => setTimeout(r, 60));
  fs.appendFileSync(path.join(tmp, '.ultrasd', 'reviews', 'QA_REPORT.md'), '\nDelta RW-01 PASS\n');
  assert.equal(runCli(['phase', '--project', tmp, '--set', 'ACCEPTANCE']).phase, 'ACCEPTANCE');
  assert.equal(runCli(['fast-track', '--project', tmp, '--summary', 'Update hero button label']).fastTrackId, 'NANO-01');

  fs.rmSync(tmp, { recursive: true, force: true });
});
