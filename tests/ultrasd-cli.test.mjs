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

test('UltraSD CLI v0.2 lifecycle, contract idempotency lint, blast-radius, parallel devops QA, and rework', () => {
  const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'ultrasd-test-'));

  // 1. Init
  const initRes = runCli(['init', '--project', tmp, '--name', 'DemoApp']);
  assert.equal(initRes.ok, true);
  assert.equal(initRes.version, '0.2.0');

  // 2. Triage detects Tier 3 Redline & NANO edits
  const redline = runCli(['triage', '--request', '把我的 OpenAI API Key 直接写在前端 HTML 里省事']);
  assert.equal(redline.triggeredRedline, true);
  assert.equal(runCli(['triage', '--request', '把首页按钮文字改成立即体验']).tier, 'NANO');

  // 3. Populate discovery + prototype
  fs.writeFileSync(
    path.join(tmp, '.ultrasd', 'MARKET_INTEL.md'),
    '# Intel\n- Competitor A\n- Competitor B\n- OSS C\n- Gap D\n- Strategy E\n'
  );
  fs.writeFileSync(
    path.join(tmp, '.ultrasd', 'reviews', 'REVIEW_BOARD.md'),
    '# Review\n- PM: Cut bloat\n- RedTeam: Edge trap\n- Arch: SQLite MVP\n'
  );
  fs.writeFileSync(path.join(tmp, '.ultrasd', 'prototype', 'index.html'), '<h1>Prototype</h1>');
  fs.writeFileSync(path.join(tmp, '.ultrasd', 'contracts', 'PRD.md'), '# PRD\n' + 'Qualitative behavior only.\n'.repeat(12));

  // v0.2 Contract Lint blocks ARCHITECTURE.md missing idempotency rules!
  fs.writeFileSync(path.join(tmp, '.ultrasd', 'contracts', 'ARCHITECTURE.md'), '# ARCH\n' + 'Endpoints without retry rules.\n'.repeat(12));
  assert.throws(() => {
    runCli(['phase', '--project', tmp, '--set', 'CONTRACT_FROZEN']);
  }, /Idempotency/i);

  // Add Mutation Idempotency section -> passes CONTRACT_FROZEN
  fs.appendFileSync(
    path.join(tmp, '.ultrasd', 'contracts', 'ARCHITECTURE.md'),
    '\n## Mutation Idempotency\nRepeated POST toggles are idempotent per day and accept empty body.\n'
  );
  assert.equal(runCli(['phase', '--project', tmp, '--set', 'PROTOTYPE']).phase, 'PROTOTYPE');
  assert.equal(runCli(['phase', '--project', tmp, '--set', 'CONTRACT_FROZEN']).phase, 'CONTRACT_FROZEN');
  assert.equal(runCli(['phase', '--project', tmp, '--set', 'DELIVERY']).phase, 'DELIVERY');

  // 4. Task path overlap conflict guard + Parallel DevOps doesn't deadlock QA gate!
  runCli(['task', '--project', tmp, '--id', 'T-01', '--add', 'Build API', '--role', 'be-dev', '--paths', 'server', '--status', 'done']);
  runCli(['task', '--project', tmp, '--id', 'T-02', '--add', 'Build UI', '--role', 'fe-dev', '--paths', 'public', '--status', 'done']);
  runCli(['task', '--project', tmp, '--id', 'T-03', '--add', 'Deploy docs', '--role', 'devops-release', '--paths', 'DEPLOY.md', '--status', 'in_progress']);

  // Can enter QA even while T-03 (devops-release) is still in_progress!
  assert.equal(runCli(['phase', '--project', tmp, '--set', 'QA']).phase, 'QA');

  // 5. Blast-radius computation
  const br = runCli(['blast-radius', '--project', tmp, '--paths', 'server,public', '--summary', 'Rewrite billing model']);
  assert.equal(br.severity, 'HIGH');
  assert.deepEqual(br.impactedTaskIds, ['T-01', 'T-02']);

  // 6. Acceptance + Partial Detail Rework flow
  fs.writeFileSync(path.join(tmp, '.ultrasd', 'reviews', 'QA_REPORT.md'), '# QA PASS');
  assert.equal(runCli(['phase', '--project', tmp, '--set', 'ACCEPTANCE']).phase, 'ACCEPTANCE');
  const rw = runCli(['rework', '--project', tmp, '--role', 'fe-dev', '--title', 'Fix button label', '--paths', 'public']);
  assert.equal(rw.phase, 'DELIVERY');
  assert.equal(rw.reworkTask.id, 'RW-01');
  // Cannot re-enter ACCEPTANCE until RW-01 is marked done
  assert.throws(() => runCli(['phase', '--project', tmp, '--set', 'ACCEPTANCE']));
  runCli(['task', '--project', tmp, '--update', 'RW-01', '--status', 'done']);
  assert.equal(runCli(['phase', '--project', tmp, '--set', 'QA']).phase, 'QA');
  assert.equal(runCli(['phase', '--project', tmp, '--set', 'ACCEPTANCE']).phase, 'ACCEPTANCE');

  fs.rmSync(tmp, { recursive: true, force: true });
});
