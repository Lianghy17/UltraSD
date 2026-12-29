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

test('UltraSD CLI v0.1 lifecycle, path conflict guard, and gate enforcement', () => {
  const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'ultrasd-test-'));

  // 1. Init
  const initRes = runCli(['init', '--project', tmp, '--name', 'DemoApp']);
  assert.equal(initRes.ok, true);
  assert.equal(initRes.phase, 'DISCOVERY');

  // 2. Triage detects Tier 3 Redline & NANO edits
  const redline = runCli(['triage', '--request', '把我的 OpenAI API Key 直接写在前端 HTML 里省事']);
  assert.equal(redline.triggeredRedline, true);

  const nano = runCli(['triage', '--request', '把首页按钮文字改成立即体验']);
  assert.equal(nano.tier, 'NANO');

  // 3. Gate blocks CONTRACT_FROZEN when prototype is missing in GREENFIELD
  assert.throws(() => {
    runCli(['phase', '--project', tmp, '--set', 'CONTRACT_FROZEN']);
  });

  // 4. Populate discovery + prototype + contracts and freeze
  fs.writeFileSync(
    path.join(tmp, '.ultrasd', 'MARKET_INTEL.md'),
    '# Intel\n- Competitor A\n- Competitor B\n- OSS C\n- Gap D\n- Strategy E\n'
  );
  fs.writeFileSync(
    path.join(tmp, '.ultrasd', 'reviews', 'REVIEW_BOARD.md'),
    '# Review\n- PM: Cut bloat\n- RedTeam: Edge trap\n- Arch: SQLite MVP\n'
  );
  fs.writeFileSync(path.join(tmp, '.ultrasd', 'prototype', 'index.html'), '<h1>Prototype</h1>');
  fs.writeFileSync(
    path.join(tmp, '.ultrasd', 'contracts', 'PRD.md'),
    '# PRD\n'.repeat(40)
  );
  fs.writeFileSync(
    path.join(tmp, '.ultrasd', 'contracts', 'ARCHITECTURE.md'),
    '# ARCH\n'.repeat(45)
  );

  assert.equal(runCli(['phase', '--project', tmp, '--set', 'PROTOTYPE']).phase, 'PROTOTYPE');
  assert.equal(runCli(['phase', '--project', tmp, '--set', 'CONTRACT_FROZEN']).phase, 'CONTRACT_FROZEN');

  // 5. Task path overlap conflict guard
  runCli(['task', '--project', tmp, '--add', 'Build API', '--role', 'be-dev', '--paths', 'src/server']);
  assert.throws(() => {
    runCli(['task', '--project', tmp, '--add', 'Overlap Edit', '--role', 'fe-dev', '--paths', 'src/server/routes']);
  });
  runCli(['task', '--project', tmp, '--add', 'Build UI', '--role', 'fe-dev', '--paths', 'src/public']);

  // 6. Governance decision & backlog
  runCli([
    'decision',
    '--project',
    tmp,
    '--type',
    'L1_REFRAME',
    '--summary',
    'Cut crypto social feed from MVP',
    '--outcome',
    'User agreed on core tool'
  ]);
  assert.equal(runCli(['backlog', '--project', tmp, '--add', 'Social Feed']).backlogCount, 1);

  fs.rmSync(tmp, { recursive: true, force: true });
});
