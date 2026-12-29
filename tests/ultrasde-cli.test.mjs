import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { execFileSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const CLI = path.resolve(__dirname, '..', 'skills', 'ultrasde', 'scripts', 'ultrasde.mjs');

function runCli(args) {
  const out = execFileSync(process.execPath, [CLI, ...args], { encoding: 'utf8' });
  return JSON.parse(out);
}

test('UltraSDE CLI v1.0 full governance, barrier amend-contract, colloquial NANO triage, .gitignore/.env scan, and cold-start resume', async () => {
  const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'ultrasde-test-'));

  // 1. Init seeds protective .gitignore & visual dashboard.html automatically
  const initRes = runCli(['init', '--project', tmp, '--name', 'StudioV1 <script>alert(1)</script>']);
  assert.equal(initRes.version, '1.1.0');
  const gi = fs.readFileSync(path.join(tmp, '.gitignore'), 'utf8');
  assert.match(gi, /^\.env$/m);
  const htmlDash = fs.readFileSync(path.join(tmp, '.ultrasde', 'dashboard.html'), 'utf8');
  assert.ok(htmlDash.includes('&lt;script&gt;alert(1)&lt;/script&gt;'), 'dashboard.html must XSS-escape project/task strings');
  assert.ok(!htmlDash.includes('<script>alert(1)</script>'));

  // 2. Colloquial novice NANO triage ("招牌名字") & quota-disable redline detection
  const colloquialNano = runCli(['triage', '--request', '把网页顶部那个招牌名字改成老周电商工作室 · AI 文案百宝箱']);
  assert.equal(colloquialNano.tier, 'NANO');

  const quotaRedline = runCli(['triage', '--request', '别搞什么调用次数限额和自动化测试了']);
  assert.equal(quotaRedline.triggeredRedline, true);
  assert.ok(quotaRedline.redlineCategories.includes('SAFETY_DISABLE_AUTH_BACKUP'));
  assert.ok(quotaRedline.redlineCategories.includes('QUALITY_SKIP_TESTS'));

  // 3. Discovery -> Prototype -> Contract Freeze (rev 1)
  fs.writeFileSync(path.join(tmp, '.ultrasde', 'MARKET_INTEL.md'), '# Intel\n1\n2\n3\n4\n5\n');
  fs.writeFileSync(path.join(tmp, '.ultrasde', 'reviews', 'REVIEW_BOARD.md'), '# Review\nFilled\n');
  fs.writeFileSync(path.join(tmp, '.ultrasde', 'prototype', 'index.html'), '<h1>Proto</h1>');
  fs.writeFileSync(path.join(tmp, '.ultrasde', 'contracts', 'PRD.md'), '# PRD\n' + 'Qualitative behavior.\n'.repeat(12));
  fs.writeFileSync(
    path.join(tmp, '.ultrasde', 'contracts', 'ARCHITECTURE.md'),
    '# ARCH\n' +
      'Health endpoint GET /api/health.\n'.repeat(8) +
      '\n| Method & Path | Req | Res |\n| --- | --- | --- |\n| `GET /api/health` | - | 200 |\n' +
      '\n## Mutation Idempotency\nIdempotent retries.\n'
  );
  runCli(['phase', '--project', tmp, '--set', 'PROTOTYPE']);
  const frozen1 = runCli(['phase', '--project', tmp, '--set', 'CONTRACT_FROZEN']);
  assert.equal(frozen1.contractRevision, 1);
  runCli(['phase', '--project', tmp, '--set', 'DELIVERY']);

  // 4. v1.0 Barrier Guard blocks amend-contract while T-01 is in_progress!
  runCli(['task', '--project', tmp, '--id', 'T-01', '--add', 'API', '--role', 'be-dev', '--paths', 'server', '--status', 'in_progress']);
  assert.throws(() => {
    runCli(['amend-contract', '--project', tmp, '--reason', 'Mid-flight unsafe edit']);
  }, /Barrier Guard/);

  // Drain T-01 -> amend-contract succeeds and bumps contractRevision to 2!
  runCli(['task', '--project', tmp, '--update', 'T-01', '--status', 'done']);
  const amended = runCli(['amend-contract', '--project', tmp, '--reason', 'Disagree & Commit: Add Ad-Law sanitizer']);
  assert.equal(amended.contractRevision, 2);

  // 5. Missing .env in .gitignore caught by v1.0 security-scan
  fs.writeFileSync(path.join(tmp, '.env.example'), 'LLM_API_KEY=\n');
  fs.writeFileSync(path.join(tmp, '.gitignore'), 'node_modules/\n');
  assert.throws(() => {
    runCli(['security-scan', '--project', tmp]);
  }, /MISSING_ENV_GITIGNORE/);

  // Restore .gitignore -> passes security-scan & ACCEPTANCE & cold-start resume
  fs.appendFileSync(path.join(tmp, '.gitignore'), '.env\n');
  fs.writeFileSync(path.join(tmp, '.ultrasde', 'reviews', 'QA_REPORT.md'), '# QA PASS');
  runCli(['phase', '--project', tmp, '--set', 'QA']);
  runCli(['phase', '--project', tmp, '--set', 'ACCEPTANCE']);

  const resume = runCli(['resume', '--project', tmp]);
  assert.equal(resume.contractRevision, 2);
  assert.equal(resume.securityHealth, 'CLEAN');
  assert.match(resume.recommendedNextAction, /PMO cockpit/);

  fs.rmSync(tmp, { recursive: true, force: true });
});
