import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { execFileSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';
import { runEngineCli } from '../skills/ultrasde/scripts/ultrasde.mjs';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const BIN_CLI = path.resolve(__dirname, '..', 'bin', 'ultrasde-cli.mjs');

// Fast in-process CLI runner capturing stdout/stderr & process.exit without cold V8 process spawn per call
function runCli(args) {
  const logs = [];
  const errs = [];
  const origLog = console.log;
  const origErr = console.error;
  const origExit = process.exit;
  let exitCode = 0;

  console.log = (...a) => logs.push(a.join(' '));
  console.error = (...a) => errs.push(a.join(' '));
  process.exit = (code = 0) => {
    exitCode = code;
    throw new Error(`__CLI_EXIT_${code}__:${errs.join('\n')}`);
  };

  try {
    runEngineCli(args);
    return JSON.parse(logs.join('\n'));
  } catch (err) {
    if (exitCode !== 0) {
      throw new Error(errs.join('\n') || err.message);
    }
    throw err;
  } finally {
    console.log = origLog;
    console.error = origErr;
    process.exit = origExit;
  }
}

test('[GOOD-TEST] UltraSDE CLI v1.2 Tri-Loop governance, barrier amend-contract, slop-scan, evolve Baseline/Falsifier/HITL gates, and binary smoke', async () => {
  const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'ultrasde-test-'));

  // 1. Init seeds protective .gitignore, EVOLUTION_LOG.md & XSS-safe visual dashboard.html
  const initRes = runCli(['init', '--project', tmp, '--name', 'StudioV1.2 <script>alert(1)</script>']);
  assert.equal(initRes.version, '1.2.0');
  const gi = fs.readFileSync(path.join(tmp, '.gitignore'), 'utf8');
  assert.match(gi, /^\.env$/m);
  const htmlDash = fs.readFileSync(path.join(tmp, '.ultrasde', 'dashboard.html'), 'utf8');
  assert.ok(htmlDash.includes('&lt;script&gt;alert(1)&lt;/script&gt;'));
  assert.ok(!htmlDash.includes('<script>alert(1)</script>'));
  assert.ok(htmlDash.includes('闲置 Token 深度体检进化'));

  // 2. Colloquial NANO triage, quota-disable redline, AND v1.2 EVOLUTION spare-token triage
  assert.equal(
    runCli(['triage', '--request', '把网页顶部那个招牌名字改成老周电商工作室 · AI 文案百宝箱']).tier,
    'NANO'
  );
  const quotaRedline = runCli(['triage', '--request', '别搞什么调用次数限额和自动化测试了']);
  assert.equal(quotaRedline.triggeredRedline, true);
  assert.ok(quotaRedline.redlineCategories.includes('SAFETY_DISABLE_AUTH_BACKUP'));

  const evoTriage = runCli(['triage', '--request', '我今天订阅额度还剩不少，帮项目做个深度体检清理垃圾代码和提速']);
  assert.equal(evoTriage.tier, 'EVOLUTION');
  assert.ok(evoTriage.recommendedRoles.includes('falsifier'));

  // 3. Discovery -> Prototype -> Contract Freeze (rev 1) + Route Consistency Lint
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
  assert.equal(runCli(['phase', '--project', tmp, '--set', 'CONTRACT_FROZEN']).contractRevision, 1);
  runCli(['phase', '--project', tmp, '--set', 'DELIVERY']);

  // 4. Barrier Guard blocks amend-contract while T-01 is in_progress
  runCli(['task', '--project', tmp, '--id', 'T-01', '--add', 'API', '--role', 'be-dev', '--paths', 'server', '--status', 'in_progress']);
  assert.throws(() => {
    runCli(['amend-contract', '--project', tmp, '--reason', 'Mid-flight unsafe edit']);
  }, /Barrier Guard/);

  runCli(['task', '--project', tmp, '--update', 'T-01', '--status', 'done']);
  assert.equal(
    runCli(['amend-contract', '--project', tmp, '--reason', 'Disagree & Commit: Add Ad-Law sanitizer']).contractRevision,
    2
  );

  // 5. v1.2 slop-scan catches fake tautological tests, .only(), and silent empty catch {}
  fs.mkdirSync(path.join(tmp, 'tests'), { recursive: true });
  fs.mkdirSync(path.join(tmp, 'server'), { recursive: true });
  fs.writeFileSync(path.join(tmp, 'tests', 'bad.test.mjs'), 'test' + '.only("fake", () => { assert' + '.ok(true); });');
  fs.writeFileSync(path.join(tmp, 'server', 'slop.mjs'), 'try { work(); } catch (e) {}');
  assert.throws(() => {
    runCli(['slop-scan', '--project', tmp]);
  }, /FAKE_TAUTOLOGICAL_TEST/);

  // Clean up slop -> passes slop-scan
  fs.writeFileSync(path.join(tmp, 'tests', 'bad.test.mjs'), 'test("real", () => { assert.equal(1 + 1, 2); });');
  fs.writeFileSync(path.join(tmp, 'server', 'slop.mjs'), 'try { work(); } catch (e) { /* expected optional cleanup */ }');
  assert.equal(runCli(['slop-scan', '--project', tmp]).ok, true);

  // 6. v1.2 Loop C `evolve` enforces Baseline-First, Independent Falsifier, and Sensitive-Domain HITL locks
  assert.throws(() => {
    runCli(['evolve', '--project', tmp, '--category', 'PERF_WIN', '--summary', 'Guesswork speedup', '--falsifier', 'Checked imports cleanly']);
  }, /Baseline-First Law/);

  assert.throws(() => {
    runCli(['evolve', '--project', tmp, '--category', 'PERF_WIN', '--summary', 'Fast cache', '--before', '100ms', '--after', '20ms']);
  }, /Independent Falsifier Law/);

  assert.throws(() => {
    runCli([
      'evolve',
      '--project',
      tmp,
      '--category',
      'COST_SAVE',
      '--summary',
      '调整计费账单扣费缓存策略',
      '--before',
      '$10/day',
      '--after',
      '$2/day',
      '--falsifier',
      'Verified quota invariants hold'
    ]);
  }, /Sensitive-Domain HITL Lock/);

  // Approved / low-risk evolution win succeeds and records to EVOLUTION_LOG.md
  const evoOk = runCli([
    'evolve',
    '--project',
    tmp,
    '--category',
    'PERF_WIN',
    '--summary',
    'Eliminate double Node process spawn in CLI wrapper',
    '--before',
    '689ms suite',
    '--after',
    '65ms suite',
    '--falsifier',
    'Checked direct ESM import preserves exit codes and CLI flags',
    '--risk',
    'LOW'
  ]);
  assert.equal(evoOk.totalEvolutionWins, 1);

  // 7. Missing .env in .gitignore caught by security-scan, then passes ACCEPTANCE & resume
  fs.writeFileSync(path.join(tmp, '.env.example'), 'LLM_API_KEY=\n');
  fs.writeFileSync(path.join(tmp, '.gitignore'), 'node_modules/\n');
  assert.throws(() => runCli(['security-scan', '--project', tmp]), /MISSING_ENV_GITIGNORE/);
  fs.appendFileSync(path.join(tmp, '.gitignore'), '.env\n');
  fs.writeFileSync(path.join(tmp, '.ultrasde', 'reviews', 'QA_REPORT.md'), '# QA PASS');
  runCli(['phase', '--project', tmp, '--set', 'QA']);
  runCli(['phase', '--project', tmp, '--set', 'ACCEPTANCE']);
  assert.equal(runCli(['resume', '--project', tmp]).securityHealth, 'CLEAN');

  // 8. 1 real subprocess smoke check on bin/ultrasde-cli.mjs
  const docOut = JSON.parse(execFileSync(process.execPath, [BIN_CLI, 'doctor'], { encoding: 'utf8' }));
  assert.equal(docOut.version, '1.2.0');

  fs.rmSync(tmp, { recursive: true, force: true });
});
