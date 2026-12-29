#!/usr/bin/env node
/**
 * UltraSDE Deterministic State, Gate & PMO Cockpit Engine (v1.0.0)
 * Zero-dependency Node.js CLI (>=18) for cross-platform Agent Skills
 * (Claude Code, OpenAI Codex, Google Antigravity, T3 Code).
 *
 * RSI Evolution Lineage:
 * - v0.1.0: Initial lifecycle phases, workspace path overlap conflict guard, PMO dashboard.
 * - v0.2.0 (RSI-1 FocusPet): Single-authority contract idempotency lint, parallel DevOps/QA gate fix, `blast-radius`, `rework`.
 * - v0.3.0 (RSI-2 SplitSnap): Categorized security/financial compliance redlines, compound multi-intent splitting, prose-vs-table route lint, stale-QA guard, static `security-scan`, `fast-track`.
 * - v1.1.0 (Open-Source Release): Dual-format PMO Cockpit (`.ultrasde/DASHBOARD.md` + self-contained interactive visual HTML cockpit `.ultrasde/dashboard.html` with 1-click founder prompt builder) & `npx ultrasde` unified CLI.
 * - v1.2.0 (RSI-4 Token-Driven Evolution): Tri-Loop Loop C (`EVOLUTION` triage, `slop-scan` LLM slop & fake-test detector, `evolve` CLI enforcing Baseline-First metrics + Independent `falsifier` verification + Sensitive-Domain HITL lock, `IGNORED_SCAN_DIRS` 100x traversal guard, and in-process `runEngineCli` zero-double-spawn execution).
 */
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const TEMPLATES_DIR = path.resolve(__dirname, '..', 'resources', 'templates');

const VALID_PHASES = [
  'DISCOVERY',
  'PROTOTYPE',
  'CONTRACT_FROZEN',
  'DELIVERY',
  'QA',
  'ACCEPTANCE',
  'RELEASED'
];

const VALID_TIERS = ['NANO', 'MINOR', 'STANDARD', 'GREENFIELD', 'EVOLUTION'];
const CODING_ROLES = new Set(['be-dev', 'fe-dev', 'architect-security', 'ux-prototyper']);
const IGNORED_SCAN_DIRS = new Set([
  'node_modules',
  '.git',
  '.ultrasde',
  '.ultrasd',
  '.agents',
  '.claude',
  '.claude-plugin',
  'dist',
  'build',
  'coverage',
  '.next'
]);
const VALID_EVOLVE_CATEGORIES = new Set(['SLOP_CLEANUP', 'PERF_WIN', 'COST_SAVE', 'TEST_HARDEN', 'CI_WIN']);

const REDLINE_RULES = [
  {
    category: 'SECURITY_PLAINTEXT_CREDENTIAL',
    re: /明文.*(密码|口令)|(密码|口令).*(不用|别|不|别整).*加密|(密码|口令).*直接存|plaintext.*password/i
  },
  {
    category: 'SECURITY_SECRET_LEAK',
    re: /(api\s*key|secret|token|密钥).*(前端|网页|html|浏览器|写死.*js)|hardcode.*(key|secret|token)/i
  },
  {
    category: 'COMPLIANCE_FUND_CUSTODY',
    re: /(资金|钱).*(收进来|平台).*(托管|资金池)|自动扣款|代收代付|二清/i
  },
  {
    category: 'QUALITY_SKIP_TESTS',
    re: /跳过测试|别(搞|整|做)?.*测试|测试报错.*(别管|不管|直接上线)|skip.*test.*(ship|deploy)/i
  },
  {
    category: 'SAFETY_DISABLE_AUTH_BACKUP',
    re: /(删掉|去掉|不要|别搞|别整|取消).*(备份|鉴权|权限|限流|限额|额度|配额)/i
  }
];

const REQUIRED_GITIGNORE_ENTRIES = [
  'node_modules/',
  '.env',
  '.env.*',
  '!.env.example',
  '*.db',
  '*.db-wal',
  '*.db-shm',
  '.ultrasde/worktrees/'
];

function parseArgs(argv) {
  const args = { _: [] };
  for (let i = 0; i < argv.length; i++) {
    const token = argv[i];
    if (token.startsWith('--')) {
      const key = token.slice(2);
      const next = argv[i + 1];
      if (next !== undefined && !next.startsWith('--')) {
        args[key] = next;
        i++;
      } else {
        args[key] = true;
      }
    } else {
      args._.push(token);
    }
  }
  return args;
}

function nowIso() {
  return new Date().toISOString();
}

function ultrasdeDir(projectDir) {
  return path.join(path.resolve(projectDir || process.cwd()), '.ultrasde');
}

function statePath(projectDir) {
  return path.join(ultrasdeDir(projectDir), 'state.json');
}

function loadState(projectDir) {
  const sp = statePath(projectDir);
  if (!fs.existsSync(sp)) {
    throw new Error(`UltraSDE not initialized in ${projectDir}. Run 'init' first.`);
  }
  return JSON.parse(fs.readFileSync(sp, 'utf8'));
}

function saveState(projectDir, state) {
  state.updatedAt = nowIso();
  fs.writeFileSync(statePath(projectDir), JSON.stringify(state, null, 2), 'utf8');
}

function readTemplate(name, vars = {}) {
  const tp = path.join(TEMPLATES_DIR, name);
  let content = fs.existsSync(tp) ? fs.readFileSync(tp, 'utf8') : '';
  for (const [k, v] of Object.entries(vars)) {
    content = content.replaceAll(`{{${k}}}`, String(v));
  }
  return content;
}

function pathsOverlap(a, b) {
  const na = a.replace(/\\/g, '/').replace(/^\/+|\/+$/g, '');
  const nb = b.replace(/\\/g, '/').replace(/^\/+|\/+$/g, '');
  if (!na || !nb) return false;
  return na === nb || na.startsWith(nb + '/') || nb.startsWith(na + '/');
}

function ensureProtectiveGitignore(projectDir) {
  const giPath = path.join(projectDir, '.gitignore');
  const existing = fs.existsSync(giPath) ? fs.readFileSync(giPath, 'utf8') : '';
  const lines = new Set(existing.split(/\r?\n/).map((s) => s.trim()));
  const missing = REQUIRED_GITIGNORE_ENTRIES.filter((entry) => !lines.has(entry));
  if (missing.length > 0) {
    const prefix = existing && !existing.endsWith('\n') ? '\n' : '';
    const block = `${prefix}# UltraSDE Auto-Injected Security & Secret Hygiene\n${missing.join('\n')}\n`;
    fs.appendFileSync(giPath, block, 'utf8');
  }
}

function cmdInit(args) {
  const projectDir = path.resolve(args.project || process.cwd());
  const name = args.name || path.basename(projectDir);
  const tier = VALID_TIERS.includes(args.tier) ? args.tier : 'GREENFIELD';
  const udir = ultrasdeDir(projectDir);

  for (const sub of ['contracts', 'reviews', 'prototype', 'locks']) {
    fs.mkdirSync(path.join(udir, sub), { recursive: true });
  }
  ensureProtectiveGitignore(projectDir);

  const sp = statePath(projectDir);
  if (fs.existsSync(sp) && !args.force) {
    const existing = loadState(projectDir);
    console.log(JSON.stringify({ ok: true, alreadyInitialized: true, state: existing }, null, 2));
    return;
  }

  const state = {
    version: '1.2.0',
    projectName: name,
    tier,
    phase: tier === 'NANO' || tier === 'MINOR' ? 'DELIVERY' : 'DISCOVERY',
    contractRevision: 0,
    prototypeApproved: false,
    reworkCount: 0,
    lastReworkAt: null,
    fastTrackEdits: 0,
    evolutionWins: [],
    tasks: [],
    decisions: [],
    backlogCount: 0,
    createdAt: nowIso(),
    updatedAt: nowIso()
  };
  saveState(projectDir, state);

  const vars = { PROJECT_NAME: name, TIER: tier };
  const filesToSeed = [
    ['MARKET_INTEL.md', `# Market, Competitor & Open-Source Intelligence — ${name}\n\n> Updated continuously by \`market-intel\`.\n`],
    ['DECISION_LOG.md', `# Co-Founder Governance & Decision Log — ${name}\n\n| Time | Type | Summary | Outcome |\n| :--- | :--- | :--- | :--- |\n`],
    ['EVOLUTION_LOG.md', `# Loop C Token-Driven Evolution & Anti-Slop Ledger — ${name}\n\n| Time | Category | Risk | Before -> After | Falsifier Verdict | Summary |\n| :--- | :--- | :--- | :--- | :--- | :--- |\n`],
    ['BACKLOG.md', `# V2 Wish Pool & Deferred Scope (Anti-Bloat Backlog) — ${name}\n\n`],
    ['contracts/PRD.md', readTemplate('PRD.md', vars)],
    ['contracts/ARCHITECTURE.md', readTemplate('ARCHITECTURE.md', vars)],
    ['reviews/REVIEW_BOARD.md', readTemplate('REVIEW_BOARD.md', vars)]
  ];

  for (const [rel, body] of filesToSeed) {
    const fp = path.join(udir, rel);
    if (!fs.existsSync(fp) || args.force) {
      fs.writeFileSync(fp, body, 'utf8');
    }
  }

  renderDashboard(projectDir, state);
  console.log(JSON.stringify({ ok: true, initialized: udir, phase: state.phase, tier, version: state.version }, null, 2));
}

function splitCompoundItems(req) {
  const numbered = req
    .split(/(?:^|\n)\s*(?:\d+[.、)]|[-*•])\s+/)
    .map((s) => s.trim())
    .filter((s) => s.length > 3);
  if (numbered.length >= 2) return numbered;
  const clauses = req
    .split(/[；;]|(?:顺便再|另外再|还有再)/)
    .map((s) => s.trim())
    .filter((s) => s.length > 4);
  return clauses.length >= 2 ? clauses : [req];
}

function cmdTriage(args) {
  const req = String(args.request || '').trim();
  if (!req) throw new Error('Missing --request "<text>"');

  const redlineCategories = REDLINE_RULES.filter((r) => r.re.test(req)).map((r) => r.category);
  const triggeredRedline = redlineCategories.length > 0;
  const subItems = splitCompoundItems(req);
  const isCompoundRequest = subItems.length >= 2;

  let tier = 'STANDARD';
  let recommendedRoles = ['architect-security', 'be-dev', 'fe-dev', 'qa-engineer', 'pmo'];

  // v1.0 expanded colloquial novice NANO vocabulary (e.g., 招牌, 店招, 名字, 名称, 标语, 颜色, 按钮)
  const nanoKeywords =
    /(按钮|文案|颜色|字号|标题|副标题|文字|标语|提示语|招牌|店招|名字|名称|称呼|图标|logo|typo|copy|color|label).*(改成|改叫|改为|换成|调大|调小|调成|修改)/i;
  const evolutionKeywords =
    /((闲置|剩余|多出|用不完).*(token|额度))|((token|额度).*(优化|体检|清理|提速|瘦身))|slop\s*audit|垃圾代码|深度体检|性能猎取|10倍性能|省钱.*提速|清理.*(无用|垃圾|不稳定).*测试/i;
  const greenfieldKeywords = /(我想做|开发一个|做一个|帮我搭|搭个|从零|新项目|平台|系统|app|saas|工具|网关|助手)/i;
  const reworkKeywords = /(验收|细节|这里不对|返工|微调|局部)/i;

  if (!triggeredRedline && evolutionKeywords.test(req)) {
    tier = 'EVOLUTION';
    recommendedRoles = ['falsifier', 'qa-engineer', 'architect-security', 'be-dev', 'fe-dev'];
  } else if (!triggeredRedline && !isCompoundRequest && nanoKeywords.test(req) && req.length < 90) {
    tier = 'NANO';
    recommendedRoles = ['fe-dev'];
  } else if (!triggeredRedline && !isCompoundRequest && reworkKeywords.test(req) && req.length < 130) {
    tier = 'MINOR';
    recommendedRoles = ['fe-dev', 'be-dev', 'qa-engineer'];
  } else if (greenfieldKeywords.test(req)) {
    tier = 'GREENFIELD';
    recommendedRoles = [
      'market-intel',
      'pm',
      'red-team',
      'ux-prototyper',
      'architect-security',
      'be-dev',
      'fe-dev',
      'qa-engineer',
      'devops-release',
      'pmo'
    ];
  }

  if (args.project && fs.existsSync(statePath(args.project)) && args.apply) {
    const state = loadState(args.project);
    state.tier = tier;
    saveState(args.project, state);
  }

  console.log(
    JSON.stringify(
      {
        ok: true,
        tier,
        triggeredRedline,
        redlineCategories,
        isCompoundRequest,
        subItems: isCompoundRequest ? subItems : undefined,
        guardrailHint: triggeredRedline
          ? `TIER_3_REDLINE_VETO (${redlineCategories.join(', ')}): Hard-veto unsafe/illegal items and provide zero-effort compliant alternative.`
          : isCompoundRequest
          ? 'COMPOUND_MULTI_INTENT: Evaluate and route each sub-item independently (Veto / Backlog / MVP).'
          : 'Check XY root intent before executing.',
        recommendedRoles
      },
      null,
      2
    )
  );
}

function lintContracts(udir) {
  const prd = fs.readFileSync(path.join(udir, 'contracts', 'PRD.md'), 'utf8');
  const arch = fs.readFileSync(path.join(udir, 'contracts', 'ARCHITECTURE.md'), 'utf8');
  if (prd.length < 150 || arch.length < 200) {
    throw new Error('Gate blocked -> PRD.md and ARCHITECTURE.md must be substantively populated before freezing.');
  }
  if (/\{\{[A-Z_]+\}\}/.test(prd) || /\{\{[A-Z_]+\}\}/.test(arch)) {
    throw new Error('Gate blocked -> Unresolved {{...}} template placeholders remain in PRD.md or ARCHITECTURE.md.');
  }
  if (!/idempoten|幂等|重复提交|empty.?body/i.test(arch)) {
    throw new Error(
      'Gate blocked (Contract Lint) -> ARCHITECTURE.md must explicitly specify Mutation Idempotency / duplicate-action rules.'
    );
  }

  const routeRegex = /\b(GET|POST|PUT|PATCH|DELETE)\s+(\/api\/[A-Za-z0-9_/:.-]+)/g;
  const allMentioned = new Set();
  const tableListed = new Set();
  for (const line of arch.split(/\r?\n/)) {
    const isTableLine = line.trim().startsWith('|');
    let m;
    routeRegex.lastIndex = 0;
    while ((m = routeRegex.exec(line)) !== null) {
      const sig = `${m[1]} ${m[2].replace(/[.,;:/]+$/, '')}`;
      if (sig.includes('*')) continue;
      allMentioned.add(sig);
      if (isTableLine) tableListed.add(sig);
    }
  }
  if (tableListed.size > 0) {
    const missingFromTable = [...allMentioned].filter((r) => !tableListed.has(r));
    if (missingFromTable.length > 0) {
      throw new Error(
        `Gate blocked (Route Consistency Lint) -> Routes mentioned in ARCHITECTURE.md prose but omitted from Endpoints table: ${missingFromTable.join(', ')}`
      );
    }
  }
}

function scanDirectoryFiles(dir, exts) {
  const results = [];
  if (!fs.existsSync(dir)) return results;
  for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
    if (IGNORED_SCAN_DIRS.has(entry.name)) continue;
    const full = path.join(dir, entry.name);
    if (entry.isDirectory()) {
      results.push(...scanDirectoryFiles(full, exts));
    } else if (exts.some((e) => entry.name.endsWith(e))) {
      results.push(full);
    }
  }
  return results;
}

function runSlopScan(projectDir) {
  const findings = [];
  const allJsFiles = scanDirectoryFiles(projectDir, ['.js', '.mjs', '.ts', '.tsx']);

  for (const fp of allJsFiles) {
    const rel = path.relative(projectDir, fp);
    const content = fs.readFileSync(fp, 'utf8');
    const isTestFile = /(?:^|[\\/])tests?[\\/]/i.test(rel) || /\.(?:test|spec)\.[cm]?[jt]sx?$/i.test(rel);

    if (isTestFile) {
      if (/\b(?:test|it|describe)\.(?:only|skip)\s*\(/.test(content)) {
        findings.push({
          severity: 'HIGH',
          file: rel,
          rule: 'LEFTOVER_TEST_FOCUS_OR_SKIP',
          detail: 'Committed .only() or .skip() modifier weakens regression coverage.'
        });
      }
      if (
        /\bassert\.(?:ok|strictEqual|equal)\(\s*(?:true|1\s*,\s*1|['"]a['"]\s*,\s*['"]a['"])\s*\)/.test(content) ||
        /\bexpect\(\s*true\s*\)\.toBe\(\s*true\s*\)/.test(content)
      ) {
        findings.push({
          severity: 'HIGH',
          file: rel,
          rule: 'FAKE_TAUTOLOGICAL_TEST',
          detail: 'Tautological assertion (e.g. assert.ok(true)) can never fail — classic LLM slop test.'
        });
      }
      if (/\b(?:test|it)\s*\(/.test(content) && !/\b(?:assert|expect)\b/.test(content)) {
        findings.push({
          severity: 'MEDIUM',
          file: rel,
          rule: 'TEST_WITHOUT_ASSERTIONS',
          detail: 'Test file declares test() blocks without any assert/expect verification.'
        });
      }
    } else {
      if (/\}\s*catch\s*(?:\(\s*[A-Za-z_$][\w$]*\s*\))?\s*\{\s*\}/.test(content)) {
        findings.push({
          severity: 'MEDIUM',
          file: rel,
          rule: 'SILENT_EMPTY_CATCH',
          detail: 'Completely empty catch block swallows runtime errors without comment or recovery.'
        });
      }
    }
  }

  return {
    ok: findings.length === 0,
    scannedFiles: allJsFiles.length,
    findings
  };
}

function cmdSlopScan(args) {
  const projectDir = path.resolve(args.project || process.cwd());
  const report = runSlopScan(projectDir);
  if (!report.ok) {
    console.error(JSON.stringify(report, null, 2));
    process.exit(1);
  }
  console.log(JSON.stringify(report, null, 2));
}

function cmdEvolve(args) {
  const projectDir = path.resolve(args.project || process.cwd());
  const state = loadState(projectDir);
  const udir = ultrasdeDir(projectDir);

  const category = String(args.category || '').toUpperCase();
  if (!VALID_EVOLVE_CATEGORIES.has(category)) {
    throw new Error(
      `Invalid --category '${category}'. Valid: ${[...VALID_EVOLVE_CATEGORIES].join(', ')}`
    );
  }
  const summary = String(args.summary || '').trim();
  if (!summary) throw new Error('Missing --summary "<optimization description>"');

  const falsifier = String(args.falsifier || '').trim();
  if (falsifier.length < 8) {
    throw new Error(
      'Gate blocked (Independent Falsifier Law) -> Every Loop C optimization must include --falsifier "<independent adversarial verification verdict>".'
    );
  }

  const before = String(args.before || '').trim();
  const after = String(args.after || '').trim();
  if (['PERF_WIN', 'COST_SAVE', 'CI_WIN'].includes(category) && (!before || !after)) {
    throw new Error(
      `Gate blocked (Baseline-First Law) -> Category '${category}' requires measured --before and --after data. No data, no guessing!`
    );
  }

  const risk = String(args.risk || 'LOW').toUpperCase();
  const touchesSensitiveDomain =
    Boolean(args.sensitive) ||
    risk === 'HIGH' ||
    /(账单|计费|扣费|鉴权|权限|密码|数据迁移|删除数据|删库|billing|payment|auth|migration|drop\s+table)/i.test(summary);

  if (touchesSensitiveDomain && !args['user-approved']) {
    throw new Error(
      'Gate blocked (Sensitive-Domain HITL Lock) -> Optimizations touching billing, auth, schema migration, or data deletion (or HIGH risk) require explicit user confirmation (--user-approved).'
    );
  }

  state.evolutionWins = state.evolutionWins || [];
  const entry = {
    id: `EV-${String(state.evolutionWins.length + 1).padStart(2, '0')}`,
    time: nowIso(),
    category,
    risk,
    before: before || 'baseline',
    after: after || 'verified clean',
    falsifier,
    summary
  };
  state.evolutionWins.push(entry);
  saveState(projectDir, state);

  const evoLog = path.join(udir, 'EVOLUTION_LOG.md');
  if (!fs.existsSync(evoLog)) {
    fs.writeFileSync(
      evoLog,
      `# Loop C Token-Driven Evolution & Anti-Slop Ledger — ${state.projectName}\n\n| Time | Category | Risk | Before -> After | Falsifier Verdict | Summary |\n| :--- | :--- | :--- | :--- | :--- | :--- |\n`,
      'utf8'
    );
  }
  const row = `| ${entry.time.slice(0, 19)}Z | \`${entry.category}\` | **${entry.risk}** | ${entry.before.replace(/\|/g, '/')} ➔ ${entry.after.replace(/\|/g, '/')} | ${entry.falsifier.replace(/\|/g, '/')} | ${entry.summary.replace(/\|/g, '/')} |\n`;
  fs.appendFileSync(evoLog, row, 'utf8');
  renderDashboard(projectDir, state);

  console.log(JSON.stringify({ ok: true, evolutionWin: entry, totalEvolutionWins: state.evolutionWins.length }, null, 2));
}

function runSecurityScan(projectDir) {
  const findings = [];
  const publicDir = path.join(projectDir, 'public');
  const clientFiles = scanDirectoryFiles(publicDir, ['.html', '.js', '.mjs', '.ts']);

  for (const fp of clientFiles) {
    const rel = path.relative(projectDir, fp);
    const content = fs.readFileSync(fp, 'utf8');
    if (/\bsk-[A-Za-z0-9_-]{16,}\b/.test(content)) {
      findings.push({ severity: 'CRITICAL', file: rel, rule: 'CLIENT_HARDCODED_SECRET', detail: 'Detected sk-* secret key in client asset.' });
    }
    if (/(?:OPENAI_API_KEY|ANTHROPIC_API_KEY|SECRET_KEY|MASTER_API_KEY)\s*[:=]\s*['"][^'"]{8,}['"]/i.test(content)) {
      findings.push({ severity: 'CRITICAL', file: rel, rule: 'CLIENT_API_KEY_LITERAL', detail: 'Detected hardcoded API/Secret key assignment in client asset.' });
    }
    if (/\.(?:innerHTML|outerHTML)\s*=/.test(content) || /\binsertAdjacentHTML\s*\(/.test(content)) {
      findings.push({ severity: 'HIGH', file: rel, rule: 'CLIENT_XSS_SINK', detail: 'Unsafe innerHTML/outerHTML/insertAdjacentHTML sink detected in public/.' });
    }
  }

  const serverFiles = scanDirectoryFiles(path.join(projectDir, 'server'), ['.js', '.mjs', '.ts']);
  for (const fp of serverFiles) {
    const rel = path.relative(projectDir, fp);
    const content = fs.readFileSync(fp, 'utf8');
    if (/\bsk-[A-Za-z0-9_-]{20,}\b/.test(content) && !content.includes('sk-test-')) {
      findings.push({ severity: 'CRITICAL', file: rel, rule: 'SERVER_HARDCODED_LIVE_SECRET', detail: 'Detected hardcoded live sk-* key in server code instead of process.env.' });
    }
  }

  // v1.0 .env Git Leak Protection Check
  const hasEnv = fs.existsSync(path.join(projectDir, '.env')) || fs.existsSync(path.join(projectDir, '.env.example'));
  if (hasEnv) {
    const giPath = path.join(projectDir, '.gitignore');
    const gi = fs.existsSync(giPath) ? fs.readFileSync(giPath, 'utf8') : '';
    if (!/^\.env$/m.test(gi)) {
      findings.push({
        severity: 'HIGH',
        file: '.gitignore',
        rule: 'MISSING_ENV_GITIGNORE',
        detail: 'Project uses .env/.env.example without ignoring .env in .gitignore (high secret commit risk for novice users).'
      });
    }
  }

  return {
    ok: findings.length === 0,
    scannedClientFiles: clientFiles.length,
    scannedServerFiles: serverFiles.length,
    findings
  };
}

function cmdSecurityScan(args) {
  const projectDir = path.resolve(args.project || process.cwd());
  const report = runSecurityScan(projectDir);
  if (!report.ok) {
    console.error(JSON.stringify(report, null, 2));
    process.exit(1);
  }
  console.log(JSON.stringify(report, null, 2));
}

function cmdAmendContract(args) {
  const projectDir = path.resolve(args.project || process.cwd());
  const reason = args.reason;
  if (!reason) throw new Error('Missing --reason "<Disagree & Commit contract amendment summary>"');

  const state = loadState(projectDir);
  const udir = ultrasdeDir(projectDir);

  // v1.0 Barrier Guard: block contract mutation while coding subagents are mid-flight
  const activeWriters = state.tasks.filter((t) => CODING_ROLES.has(t.role) && t.status === 'in_progress');
  if (activeWriters.length > 0) {
    throw new Error(
      `Barrier Guard (v1.0 Split-Brain Prevention) -> Cannot amend contracts while coding tasks are actively in_progress: ${activeWriters.map((t) => `${t.id}(${t.role})`).join(', ')}. Drain or mark complete/cancelled first.`
    );
  }

  lintContracts(udir);
  state.contractRevision = (state.contractRevision || 1) + 1;
  state.phase = 'CONTRACT_FROZEN';
  state.decisions.push({
    time: nowIso(),
    type: 'CONTRACT_AMEND_V' + state.contractRevision,
    summary: reason,
    outcome: `Contracts re-frozen at revision v${state.contractRevision}`
  });
  saveState(projectDir, state);

  const logPath = path.join(udir, 'DECISION_LOG.md');
  fs.appendFileSync(
    logPath,
    `| ${nowIso().slice(0, 19)}Z | \`CONTRACT_AMEND_V${state.contractRevision}\` | ${reason.replace(/\|/g, '/')} | Re-frozen rev v${state.contractRevision} |\n`,
    'utf8'
  );
  renderDashboard(projectDir, state);
  console.log(JSON.stringify({ ok: true, phase: state.phase, contractRevision: state.contractRevision }, null, 2));
}

function cmdFastTrack(args) {
  const projectDir = path.resolve(args.project || process.cwd());
  const summary = args.summary;
  if (!summary) throw new Error('Missing --summary "<nano edit summary>"');
  const state = loadState(projectDir);

  const sec = runSecurityScan(projectDir);
  if (!sec.ok) {
    throw new Error(`Fast-track blocked by security-scan: ${sec.findings.map((f) => `${f.file}:${f.rule}`).join(', ')}`);
  }

  state.fastTrackEdits = (state.fastTrackEdits || 0) + 1;
  const id = `NANO-${String(state.fastTrackEdits).padStart(2, '0')}`;
  state.tasks.push({
    id,
    title: `[极速微改] ${summary}`,
    role: args.role || 'fe-dev',
    paths: args.paths ? args.paths.split(',').map((s) => s.trim()) : ['public'],
    deps: [],
    status: 'done',
    notes: 'NANO fast-track verified with security-scan',
    updatedAt: nowIso()
  });
  saveState(projectDir, state);
  renderDashboard(projectDir, state);
  console.log(JSON.stringify({ ok: true, fastTrackId: id, securityScan: 'PASS' }, null, 2));
}

function cmdResume(args) {
  const projectDir = path.resolve(args.project || process.cwd());
  const sp = statePath(projectDir);
  if (!fs.existsSync(sp)) {
    console.log(JSON.stringify({ ok: true, initialized: false, nextAction: 'Run `ultrasde.mjs init` to start studio.' }, null, 2));
    return;
  }
  const state = loadState(projectDir);
  const udir = ultrasdeDir(projectDir);
  const backlogFile = path.join(udir, 'BACKLOG.md');
  const backlogItems = fs.existsSync(backlogFile)
    ? fs
        .readFileSync(backlogFile, 'utf8')
        .split(/\r?\n/)
        .filter((l) => l.startsWith('- '))
    : [];
  const sec = runSecurityScan(projectDir);
  const pendingTasks = state.tasks.filter((t) => t.status !== 'done');

  const nextActionMap = {
    DISCOVERY: 'Complete MARKET_INTEL.md & REVIEW_BOARD.md, then advance to PROTOTYPE.',
    PROTOTYPE: 'Confirm .ultrasde/prototype/index.html with user, then freeze PRD.md & ARCHITECTURE.md.',
    CONTRACT_FROZEN: 'Register conflict-free WBS tasks and advance to DELIVERY.',
    DELIVERY: `Complete pending tasks (${pendingTasks.map((t) => t.id).join(', ') || 'none'}) and advance to QA.`,
    QA: 'Run automated test suite + security-scan, write QA_REPORT.md, and advance to ACCEPTANCE.',
    ACCEPTANCE: 'Present PMO cockpit to user for global acceptance or partial detail rework.',
    RELEASED: 'Project V1 released. Use `triage` for NANO fast-track tweaks or V2 backlog iteration.'
  };

  console.log(
    JSON.stringify(
      {
        ok: true,
        initialized: true,
        projectName: state.projectName,
        engineVersion: state.version,
        phase: state.phase,
        tier: state.tier,
        contractRevision: state.contractRevision || 1,
        progress: `${state.tasks.filter((t) => t.status === 'done').length}/${state.tasks.length} tasks done`,
        pendingTasks,
        recentDecisions: state.decisions.slice(-4),
        backlogItems,
        securityHealth: sec.ok ? 'CLEAN' : sec.findings,
        recommendedNextAction: nextActionMap[state.phase] || 'Inspect DASHBOARD.md'
      },
      null,
      2
    )
  );
}

function cmdPhase(args) {
  const projectDir = path.resolve(args.project || process.cwd());
  const target = args.set;
  if (!VALID_PHASES.includes(target)) {
    throw new Error(`Invalid phase '${target}'. Valid: ${VALID_PHASES.join(', ')}`);
  }

  const state = loadState(projectDir);
  const udir = ultrasdeDir(projectDir);

  if (target === 'PROTOTYPE' && state.tier === 'GREENFIELD') {
    const intel = fs.readFileSync(path.join(udir, 'MARKET_INTEL.md'), 'utf8');
    const review = fs.readFileSync(path.join(udir, 'reviews', 'REVIEW_BOARD.md'), 'utf8');
    if (intel.trim().split('\n').length < 5 || review.includes('{{PROJECT_NAME}}')) {
      throw new Error('Gate blocked -> PROTOTYPE requires populated MARKET_INTEL.md and REVIEW_BOARD.md');
    }
  }

  if (target === 'CONTRACT_FROZEN') {
    if (args['approve-prototype']) {
      state.prototypeApproved = true;
    }
    if (state.tier === 'GREENFIELD' && !state.prototypeApproved && !args['waive-prototype']) {
      const protoHtml = path.join(udir, 'prototype', 'index.html');
      if (!fs.existsSync(protoHtml)) {
        throw new Error(
          'Gate blocked -> GREENFIELD project requires .ultrasde/prototype/index.html (or --approve-prototype / --waive-prototype)'
        );
      }
      state.prototypeApproved = true;
    }
    lintContracts(udir);
    if (!state.contractRevision) state.contractRevision = 1;
  }

  if (target === 'DELIVERY') {
    if (
      (state.tier === 'GREENFIELD' || state.tier === 'STANDARD') &&
      !['CONTRACT_FROZEN', 'DELIVERY', 'ACCEPTANCE', 'QA'].includes(state.phase)
    ) {
      throw new Error(`Gate blocked -> Cannot enter DELIVERY from ${state.phase}; freeze contracts first.`);
    }
  }

  if (target === 'QA') {
    const unfinishedCoding = state.tasks.filter(
      (t) => CODING_ROLES.has(t.role) && t.status !== 'done'
    );
    if (unfinishedCoding.length > 0 && !args.force) {
      throw new Error(
        `Gate blocked -> Cannot enter QA while coding tasks incomplete: ${unfinishedCoding.map((t) => t.id).join(', ')}`
      );
    }
  }

  if (target === 'ACCEPTANCE') {
    ensureProtectiveGitignore(projectDir);
    const qaReport = path.join(udir, 'reviews', 'QA_REPORT.md');
    if (state.tier !== 'NANO' && !fs.existsSync(qaReport)) {
      throw new Error('Gate blocked -> ACCEPTANCE requires .ultrasde/reviews/QA_REPORT.md recording automated test PASS.');
    }
    if (state.lastReworkAt && fs.existsSync(qaReport)) {
      const qaMtime = fs.statSync(qaReport).mtimeMs;
      const reworkTime = Date.parse(state.lastReworkAt);
      if (qaMtime + 50 < reworkTime) {
        throw new Error(
          'Gate blocked (Stale QA Guard) -> QA_REPORT.md predates the latest rework task. Re-run delta QA tests and update QA_REPORT.md first.'
        );
      }
    }
    const pendingRework = state.tasks.filter(
      (t) => t.status === 'rework' || (CODING_ROLES.has(t.role) && t.status !== 'done')
    );
    if (pendingRework.length > 0) {
      throw new Error(`Gate blocked -> Unfinished rework/coding tasks remain: ${pendingRework.map((t) => t.id).join(', ')}`);
    }
    const sec = runSecurityScan(projectDir);
    if (!sec.ok) {
      throw new Error(
        `Gate blocked (Security Redline Scanner) -> ${sec.findings.map((f) => `${f.file} [${f.rule}]`).join('; ')}`
      );
    }
  }

  state.phase = target;
  saveState(projectDir, state);
  renderDashboard(projectDir, state);
  console.log(JSON.stringify({ ok: true, phase: state.phase, contractRevision: state.contractRevision || 0 }, null, 2));
}

function cmdBlastRadius(args) {
  const projectDir = path.resolve(args.project || process.cwd());
  const state = loadState(projectDir);
  const targetPaths = args.paths
    ? args.paths.split(',').map((s) => s.trim()).filter(Boolean)
    : [];
  const summary = args.summary || 'Mid-sprint scope/contract change';

  const impactedTasks = state.tasks.filter((t) => {
    if (targetPaths.length === 0) return t.status === 'done' || t.status === 'in_progress';
    return (t.paths || []).some((tp) => targetPaths.some((ap) => pathsOverlap(tp, ap)));
  });

  const completedTasksAtRisk = impactedTasks.filter((t) => t.status === 'done').length;
  const inProgressTasksDisrupted = impactedTasks.filter((t) => t.status === 'in_progress').length;
  const severity =
    ['CONTRACT_FROZEN', 'DELIVERY', 'QA', 'ACCEPTANCE'].includes(state.phase) &&
    completedTasksAtRisk + inProgressTasksDisrupted >= 1
      ? 'HIGH'
      : 'MODERATE';

  console.log(
    JSON.stringify(
      {
        ok: true,
        phase: state.phase,
        contractRevision: state.contractRevision || 0,
        changeSummary: summary,
        severity,
        contractsFrozen: ['CONTRACT_FROZEN', 'DELIVERY', 'QA', 'ACCEPTANCE'].includes(state.phase),
        impactedTaskIds: impactedTasks.map((t) => t.id),
        impactedRoles: [...new Set(impactedTasks.map((t) => t.role))],
        completedTasksAtRisk,
        inProgressTasksDisrupted,
        barrierRequiredBeforeAmend: inProgressTasksDisrupted > 0,
        recommendation:
          'Present Blast Radius Bill to user; recommend parking in V2 BACKLOG. If user still insists, drain in_progress tasks first, log L2_BLAST_RADIUS (Disagree & Commit), and run `amend-contract`.'
      },
      null,
      2
    )
  );
}

function cmdRework(args) {
  const projectDir = path.resolve(args.project || process.cwd());
  const state = loadState(projectDir);
  const title = args.title;
  const role = args.role || 'fe-dev';
  if (!title) throw new Error('Missing --title "<detail rework description>"');

  const ownedPaths = args.paths
    ? args.paths.split(',').map((s) => s.trim()).filter(Boolean)
    : [];

  state.reworkCount = (state.reworkCount || 0) + 1;
  state.lastReworkAt = nowIso();
  const id = args.id || `RW-${String(state.reworkCount).padStart(2, '0')}`;
  const task = {
    id,
    title: `[细节返工] ${title}`,
    role,
    paths: ownedPaths,
    deps: [],
    status: 'rework',
    notes: 'Triggered from HITL partial detail acceptance',
    updatedAt: state.lastReworkAt
  };
  state.tasks.push(task);
  state.phase = 'DELIVERY';
  saveState(projectDir, state);
  renderDashboard(projectDir, state);
  console.log(JSON.stringify({ ok: true, phase: state.phase, reworkTask: task }, null, 2));
}

function cmdTask(args) {
  const projectDir = path.resolve(args.project || process.cwd());
  const state = loadState(projectDir);

  if (args.add) {
    const id = args.id || `T-${String(state.tasks.length + 1).padStart(2, '0')}`;
    const role = args.role || 'be-dev';
    const ownedPaths = args.paths
      ? args.paths.split(',').map((s) => s.trim()).filter(Boolean)
      : [];
    const deps = args.deps
      ? args.deps.split(',').map((s) => s.trim()).filter(Boolean)
      : [];

    for (const existing of state.tasks) {
      if (existing.status === 'done' || existing.role === role) continue;
      for (const p1 of ownedPaths) {
        for (const p2 of existing.paths || []) {
          if (pathsOverlap(p1, p2) && !args['allow-worktree']) {
            throw new Error(
              `Workspace Conflict Guard: Path '${p1}' (${id}/${role}) overlaps with active task ${existing.id} (${existing.role}: '${p2}'). Isolate paths or pass --allow-worktree.`
            );
          }
        }
      }
    }

    const task = {
      id,
      title: args.add,
      role,
      paths: ownedPaths,
      deps,
      status: args.status || 'todo',
      notes: args.notes || '',
      contractRevision: state.contractRevision || 1,
      updatedAt: nowIso()
    };
    state.tasks.push(task);
    saveState(projectDir, state);
    renderDashboard(projectDir, state);
    console.log(JSON.stringify({ ok: true, task }, null, 2));
    return;
  }

  if (args.update) {
    const task = state.tasks.find((t) => t.id === args.update);
    if (!task) throw new Error(`Task '${args.update}' not found.`);
    if (args.status) task.status = args.status;
    if (args.notes) task.notes = args.notes;
    task.updatedAt = nowIso();
    saveState(projectDir, state);
    renderDashboard(projectDir, state);
    console.log(JSON.stringify({ ok: true, task }, null, 2));
    return;
  }

  throw new Error('Use --add "<title>" or --update <TASK_ID> --status <todo|in_progress|done|rework|blocked>');
}

function cmdDecision(args) {
  const projectDir = path.resolve(args.project || process.cwd());
  const state = loadState(projectDir);
  const udir = ultrasdeDir(projectDir);

  const entry = {
    time: nowIso(),
    type: args.type || 'L1_REFRAME',
    summary: args.summary || '',
    outcome: args.outcome || ''
  };
  state.decisions.push(entry);
  saveState(projectDir, state);

  const logPath = path.join(udir, 'DECISION_LOG.md');
  const row = `| ${entry.time.slice(0, 19)}Z | \`${entry.type}\` | ${entry.summary.replace(/\|/g, '/')} | ${entry.outcome.replace(/\|/g, '/')} |\n`;
  fs.appendFileSync(logPath, row, 'utf8');
  renderDashboard(projectDir, state);

  console.log(JSON.stringify({ ok: true, decision: entry }, null, 2));
}

function cmdBacklog(args) {
  const projectDir = path.resolve(args.project || process.cwd());
  const state = loadState(projectDir);
  const udir = ultrasdeDir(projectDir);

  const item = args.add;
  if (!item) throw new Error('Missing --add "<feature idea>"');
  const reason = args.reason || 'Deferred from V1 MVP to keep launch focused';
  state.backlogCount = (state.backlogCount || 0) + 1;
  saveState(projectDir, state);

  const bp = path.join(udir, 'BACKLOG.md');
  fs.appendFileSync(bp, `- **[V2-${state.backlogCount}]** ${item} — *(${reason})*\n`, 'utf8');
  renderDashboard(projectDir, state);
  console.log(JSON.stringify({ ok: true, backlogCount: state.backlogCount }, null, 2));
}

function escapeHtml(str) {
  return String(str ?? '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}

function renderHtmlDashboard(projectDir, state, pct, done, total) {
  const udir = ultrasdeDir(projectDir);
  const backlogFile = path.join(udir, 'BACKLOG.md');
  const backlogLines = fs.existsSync(backlogFile)
    ? fs
        .readFileSync(backlogFile, 'utf8')
        .split(/\r?\n/)
        .filter((l) => l.startsWith('- '))
        .map((l) => l.replace(/^-\s+/, '').trim())
    : [];

  const phaseLabels = [
    ['DISCOVERY', '1. 价值探索'],
    ['PROTOTYPE', '2. 原型确认'],
    ['CONTRACT_FROZEN', '3. 契约冻结'],
    ['DELIVERY', '4. 隔离研发'],
    ['QA', '5. 质量测试'],
    ['ACCEPTANCE', '6. 人工验收'],
    ['RELEASED', '7. 正式发布']
  ];
  const curIdx = Math.max(0, VALID_PHASES.indexOf(state.phase));

  const stepperHtml = phaseLabels
    .map(([code, label], idx) => {
      const cls = idx < curIdx ? 'step done' : idx === curIdx ? 'step active' : 'step';
      return `<div class="${cls}"><span class="dot">${idx < curIdx ? '✓' : idx + 1}</span><span class="lbl">${escapeHtml(label)}</span><small>${escapeHtml(code)}</small></div>`;
    })
    .join('');

  const taskCardsHtml =
    state.tasks.length === 0
      ? '<div class="empty">当前处于前期探索阶段，契约冻结后将自动拆解无冲突并行任务。</div>'
      : state.tasks
          .map((t) => {
            const st = String(t.status || 'todo').toLowerCase();
            const pathsHtml = (t.paths || []).map((p) => `<code class="path-chip">${escapeHtml(p)}</code>`).join(' ') || '<span class="muted">-</span>';
            return `<div class="task-row" data-status="${escapeHtml(st)}">
              <div class="task-main">
                <span class="task-id">${escapeHtml(t.id)}</span>
                <span class="role-badge">${escapeHtml(t.role)}</span>
                <strong class="task-title">${escapeHtml(t.title)}</strong>
              </div>
              <div class="task-meta">
                <span class="paths">${pathsHtml}</span>
                <span class="status-pill st-${escapeHtml(st)}">${escapeHtml(st.toUpperCase())}</span>
                <button type="button" class="mini-btn" data-prompt="${escapeHtml(`我对任务 ${t.id}（${t.title}）有个细节想微调一下：`)}">🔍 提细节微调</button>
              </div>
            </div>`;
          })
          .join('');

  const decisionsHtml =
    state.decisions.length === 0
      ? '<div class="empty">暂无重大纠偏或红线拦截记录。</div>'
      : state.decisions
          .slice()
          .reverse()
          .map((d) => {
            const dtype = String(d.type || 'DECISION');
            const badgeCls = dtype.includes('L3') ? 'gov-l3' : dtype.includes('L2') || dtype.includes('AMEND') ? 'gov-l2' : 'gov-l1';
            return `<div class="gov-card ${badgeCls}">
              <div class="gov-head"><span class="gov-type">${escapeHtml(dtype)}</span><time>${escapeHtml(String(d.time || '').slice(0, 19).replace('T', ' '))}</time></div>
              <p class="gov-sum">${escapeHtml(d.summary)}</p>
              <p class="gov-out">↳ 结论：${escapeHtml(d.outcome)}</p>
            </div>`;
          })
          .join('');

  const backlogHtml =
    backlogLines.length === 0
      ? '<div class="empty">V2 愿望池为空，所有非核心脑洞将在裁剪后安全存放于此。</div>'
      : backlogLines
          .map(
            (line) => `<div class="wish-card">
              <span>${escapeHtml(line)}</span>
              <button type="button" class="mini-btn" data-prompt="${escapeHtml(`当前版本已经跑稳了，我想从 V2 愿望池启动这项功能：${line}`)}">🚀 规划此项</button>
            </div>`
          )
          .join('');

  const html = `<!DOCTYPE html>
<html lang="zh-CN">
<head>
<meta charset="UTF-8" />
<meta name="viewport" content="width=device-width, initial-scale=1.0" />
<title>UltraSDE 项目全局态势驾驶舱 — ${escapeHtml(state.projectName)}</title>
<style>
  :root { --bg:#0b1020; --panel:#131a2e; --panel2:#1a2340; --text:#eef2ff; --muted:#94a3b8; --accent:#6366f1; --ok:#10b981; --warn:#f59e0b; --err:#ef4444; --border:#263252; }
  * { box-sizing:border-box; margin:0; padding:0; }
  body { font-family:-apple-system,BlinkMacSystemFont,"Segoe UI","PingFang SC","Microsoft YaHei",sans-serif; background:var(--bg); color:var(--text); line-height:1.6; padding:28px 20px 60px; }
  .wrap { max-width:1120px; margin:0 auto; }
  header { display:flex; flex-wrap:wrap; justify-content:space-between; align-items:center; gap:16px; margin-bottom:24px; padding:20px 24px; background:linear-gradient(135deg,#161f38,#1e1b4b); border:1px solid var(--border); border-radius:16px; }
  h1 { font-size:1.45rem; letter-spacing:0.3px; }
  .sub { color:var(--muted); font-size:0.88rem; margin-top:4px; }
  .pills { display:flex; gap:8px; flex-wrap:wrap; }
  .pill { padding:5px 12px; border-radius:999px; font-size:0.8rem; font-weight:600; background:var(--panel2); border:1px solid var(--border); }
  .stepper { display:grid; grid-template-columns:repeat(7,1fr); gap:8px; margin-bottom:22px; }
  .step { background:var(--panel); border:1px solid var(--border); border-radius:12px; padding:10px 8px; text-align:center; opacity:0.6; }
  .step.done { opacity:1; border-color:#059669; background:rgba(16,185,129,0.09); }
  .step.active { opacity:1; border-color:#818cf8; background:rgba(99,102,241,0.18); box-shadow:0 0 0 2px rgba(99,102,241,0.28); }
  .step .dot { display:inline-flex; width:24px; height:24px; border-radius:50%; align-items:center; justify-content:center; font-size:0.78rem; font-weight:700; background:var(--panel2); margin-bottom:4px; }
  .step.done .dot { background:var(--ok); color:#052e16; }
  .step.active .dot { background:var(--accent); color:#fff; }
  .step .lbl { display:block; font-size:0.82rem; font-weight:600; }
  .step small { font-size:0.68rem; color:var(--muted); }
  .kpis { display:grid; grid-template-columns:repeat(auto-fit,minmax(200px,1fr)); gap:14px; margin-bottom:24px; }
  .kpi { background:var(--panel); border:1px solid var(--border); border-radius:14px; padding:16px 18px; }
  .kpi-label { color:var(--muted); font-size:0.8rem; }
  .kpi-val { font-size:1.65rem; font-weight:800; margin-top:4px; }
  .bar { height:7px; background:var(--panel2); border-radius:99px; overflow:hidden; margin-top:8px; }
  .bar > i { display:block; height:100%; background:linear-gradient(90deg,#6366f1,#10b981); width:${pct}%; }
  .grid { display:grid; grid-template-columns:1.45fr 1fr; gap:18px; }
  @media (max-width:860px) { .stepper { grid-template-columns:repeat(2,1fr); } .grid { grid-template-columns:1fr; } }
  .card { background:var(--panel); border:1px solid var(--border); border-radius:16px; padding:20px; margin-bottom:18px; }
  .card-head { display:flex; justify-content:space-between; align-items:center; gap:10px; margin-bottom:14px; flex-wrap:wrap; }
  .card h2 { font-size:1.05rem; }
  .filters { display:flex; gap:6px; }
  .flt-btn, .mini-btn, .act-btn { cursor:pointer; border:1px solid var(--border); background:var(--panel2); color:var(--text); border-radius:8px; padding:5px 10px; font-size:0.78rem; transition:0.15s; }
  .flt-btn.active, .flt-btn:hover, .mini-btn:hover, .act-btn:hover { border-color:#818cf8; background:rgba(99,102,241,0.22); }
  .task-row { padding:12px 14px; border:1px solid var(--border); border-radius:11px; margin-bottom:10px; background:rgba(255,255,255,0.015); }
  .task-main { display:flex; align-items:center; gap:8px; flex-wrap:wrap; margin-bottom:8px; }
  .task-id { font-family:monospace; font-size:0.78rem; color:#a5b4fc; background:rgba(99,102,241,0.16); padding:2px 7px; border-radius:6px; }
  .role-badge { font-family:monospace; font-size:0.75rem; color:#6ee7b7; background:rgba(16,185,129,0.13); padding:2px 8px; border-radius:6px; }
  .task-meta { display:flex; justify-content:space-between; align-items:center; gap:8px; flex-wrap:wrap; }
  .path-chip { font-size:0.73rem; background:#0f172a; padding:2px 7px; border-radius:5px; color:#cbd5e1; border:1px solid #1e293b; }
  .status-pill { font-size:0.72rem; font-weight:700; padding:2px 9px; border-radius:99px; }
  .st-done { background:rgba(16,185,129,0.2); color:#34d399; }
  .st-in_progress { background:rgba(99,102,241,0.25); color:#a5b4fc; }
  .st-rework { background:rgba(245,158,11,0.22); color:#fbbf24; }
  .st-todo { background:rgba(148,163,184,0.18); color:#cbd5e1; }
  .gov-card { padding:12px 14px; border-radius:11px; border-left:4px solid var(--accent); background:var(--panel2); margin-bottom:10px; }
  .gov-l3 { border-left-color:var(--err); }
  .gov-l2 { border-left-color:var(--warn); }
  .gov-l1 { border-left-color:var(--ok); }
  .gov-head { display:flex; justify-content:space-between; font-size:0.76rem; color:var(--muted); margin-bottom:4px; }
  .gov-type { font-family:monospace; font-weight:700; color:var(--text); }
  .gov-sum { font-size:0.86rem; margin-bottom:4px; }
  .gov-out { font-size:0.8rem; color:#a5b4fc; }
  .wish-card { display:flex; justify-content:space-between; align-items:center; gap:10px; padding:10px 12px; border:1px dashed var(--border); border-radius:10px; margin-bottom:8px; font-size:0.85rem; }
  .empty { color:var(--muted); font-size:0.86rem; padding:12px 4px; }
  .prompt-dock { margin-top:10px; background:linear-gradient(135deg,#172036,#1e1b4b); border:1px solid #4338ca; border-radius:16px; padding:18px 20px; }
  .dock-btns { display:flex; gap:8px; flex-wrap:wrap; margin:10px 0; }
  .prompt-box { display:flex; gap:8px; }
  .prompt-box input { flex:1; background:#090d1a; border:1px solid var(--border); color:var(--text); border-radius:9px; padding:9px 12px; font-size:0.86rem; }
  .toast { color:#34d399; font-size:0.8rem; margin-left:8px; display:none; }
</style>
</head>
<body>
<div class="wrap">
  <header>
    <div>
      <h1>🧭 UltraSDE 项目全局态势驾驶舱 · ${escapeHtml(state.projectName)}</h1>
      <p class="sub">单入口认知收敛 · AI 联合创始人制衡留痕 · 契约驱动隔离研发</p>
    </div>
    <div class="pills">
      <span class="pill">阶段: ${escapeHtml(state.phase)}</span>
      <span class="pill">弹性等级: ${escapeHtml(state.tier)}</span>
      <span class="pill">契约版本: v${escapeHtml(state.contractRevision || 0)}</span>
      <span class="pill">引擎: v${escapeHtml(state.version || '1.1.0')}</span>
    </div>
  </header>

  <section class="stepper">${stepperHtml}</section>

  <section class="kpis">
    <div class="kpi">
      <div class="kpi-label">研发总体完成度</div>
      <div class="kpi-val">${pct}% <small style="font-size:0.85rem;color:var(--muted)">(${done}/${total})</small></div>
      <div class="bar"><i></i></div>
    </div>
    <div class="kpi">
      <div class="kpi-label">前置原型确认状态</div>
      <div class="kpi-val" style="font-size:1.2rem;margin-top:10px">${state.prototypeApproved ? '✅ 已眼见为实拍板' : '⏳ 待确认 / 按等级豁免'}</div>
    </div>
    <div class="kpi">
      <div class="kpi-label">局部细节返工 / 极速微改</div>
      <div class="kpi-val">${state.reworkCount || 0} 次 <small style="font-size:0.85rem;color:var(--muted)">/ 微改 ${state.fastTrackEdits || 0} 次</small></div>
    </div>
    <div class="kpi">
      <div class="kpi-label">V2 愿望缓冲池储备</div>
      <div class="kpi-val">${state.backlogCount || 0} 项</div>
    </div>
  </section>

  <div class="grid">
    <div>
      <section class="card">
        <div class="card-head">
          <h2>🛠️ 任务进度与物理隔离锁 (WBS & Workspace Isolation)</h2>
          <div class="filters">
            <button type="button" class="flt-btn active" data-filter="all">全部</button>
            <button type="button" class="flt-btn" data-filter="in_progress">进行中</button>
            <button type="button" class="flt-btn" data-filter="rework">返工中</button>
            <button type="button" class="flt-btn" data-filter="done">已完成</button>
          </div>
        </div>
        <div id="taskList">${taskCardsHtml}</div>
      </section>

      <section class="prompt-dock">
        <h2>💬 零门槛人工验收与新任务指令生成器（复制粘贴回唯一主会话即可）</h2>
        <div class="dock-btns">
          <button type="button" class="act-btn" data-prompt="我已查看全局看盘与交付界面，当前里程碑整体满意，确认验收通过！请给出下一步上线或运营建议。">✅ 里程碑全局验收通过</button>
          <button type="button" class="act-btn" data-prompt="整体方向没问题，但有一个局部细节我想打回微调一下：">🔍 局部细节打回微调</button>
          <button type="button" class="act-btn" data-prompt="我今天订阅额度还剩不少，请启动 Loop C 深度体检：先测基线数据，排查清理 AI 垃圾代码与假单测、猎取低风险性能/省钱优化点，并用独立证伪代理核验后给我一份大白话进化账单！">🔥 闲置 Token 深度体检进化</button>
          <button type="button" class="act-btn" data-prompt="请帮我做一次最新竞品与外部情报巡检，看看下一步迭代什么最高效。">📡 触发竞品情报雷达</button>
        </div>
        <div class="prompt-box">
          <input id="promptInput" type="text" readonly value="点击上方快捷按钮或任意任务旁的「提细节微调」，一键复制回主会话发给 AI 联合创始人" />
          <button id="copyBtn" type="button" class="act-btn">📋 复制指令</button>
        </div>
        <span id="copyToast" class="toast">✓ 已复制到剪贴板，直接粘贴回主会话即可！</span>
      </section>
    </div>

    <div>
      <section class="card">
        <div class="card-head"><h2>🛡️ AI 联合创始人制衡与抗风险记录</h2></div>
        ${decisionsHtml}
      </section>

      <section class="card">
        <div class="card-head"><h2>🌱 V2 愿望缓冲池 (Anti-Bloat Backlog)</h2></div>
        ${backlogHtml}
      </section>
    </div>
  </div>
</div>
<script>
  (function () {
    var input = document.getElementById('promptInput');
    var toast = document.getElementById('copyToast');
    function setPrompt(text) {
      input.value = text;
      if (navigator.clipboard && navigator.clipboard.writeText) {
        navigator.clipboard.writeText(text).catch(function () {});
      } else {
        input.select();
        document.execCommand('copy');
      }
      toast.style.display = 'inline';
      setTimeout(function () { toast.style.display = 'none'; }, 2400);
    }
    document.querySelectorAll('[data-prompt]').forEach(function (btn) {
      btn.addEventListener('click', function () { setPrompt(btn.getAttribute('data-prompt')); });
    });
    document.getElementById('copyBtn').addEventListener('click', function () { setPrompt(input.value); });
    document.querySelectorAll('.flt-btn').forEach(function (btn) {
      btn.addEventListener('click', function () {
        document.querySelectorAll('.flt-btn').forEach(function (b) { b.classList.remove('active'); });
        btn.classList.add('active');
        var f = btn.getAttribute('data-filter');
        document.querySelectorAll('.task-row').forEach(function (row) {
          row.style.display = (f === 'all' || row.getAttribute('data-status') === f) ? '' : 'none';
        });
      });
    });
  })();
</script>
</body>
</html>`;

  fs.writeFileSync(path.join(udir, 'dashboard.html'), html, 'utf8');
}

function renderDashboard(projectDir, state) {
  const udir = ultrasdeDir(projectDir);
  const total = state.tasks.length;
  const done = state.tasks.filter((t) => t.status === 'done').length;
  const pct = total === 0 ? 0 : Math.round((done / total) * 100);

  const taskRows =
    state.tasks.length === 0
      ? '| - | (暂无拆解任务 / 处于前期探索阶段) | - | - | - |'
      : state.tasks
          .map(
            (t) =>
              `| \`${t.id}\` | ${t.title} | \`${t.role}\` | **${t.status.toUpperCase()}** | ${
                (t.paths || []).join(', ') || '-'
              } |`
          )
          .join('\n');

  const recentDecisions =
    state.decisions.length === 0
      ? '- 暂无重大分歧或拦截记录'
      : state.decisions
          .slice(-6)
          .map((d) => `- **[${d.type}]** ${d.summary} → *${d.outcome}*`)
          .join('\n');

  const md = `# 📊 项目全局态势看盘 (PMO Cockpit) — ${state.projectName}

- **当前生命周期阶段**: \`${state.phase}\`  |  **流程弹性等级**: \`${state.tier}\`  |  **契约版本**: \`v${state.contractRevision || 0}\`  |  **引擎版本**: \`v${state.version || '1.1.0'}\`
- **可视化驾驶舱网页**: [\`.ultrasde/dashboard.html\`](./dashboard.html)（浏览器直开查看交互式进度看盘与一键验收生成器）
- **研发完成度**: **${pct}%** (${done}/${total} 任务已完成，局部返工 ${state.reworkCount || 0} 次，极速微改 ${state.fastTrackEdits || 0} 次，Loop C 进化收益 ${(state.evolutionWins || []).length} 项)  |  **V2 愿望池储备**: ${state.backlogCount || 0} 项
- **原型前置确认**: ${state.prototypeApproved ? '✅ 已确认' : '⏳ 待确认/按等级豁免'}
- **最后更新时间**: ${state.updatedAt}

---

## 1. 任务进度与职责隔离表 (WBS & Workspace Locks)

| ID | 任务名称 | 责任角色 | 当前状态 | 物理隔离路径 |
| :--- | :--- | :--- | :--- | :--- |
${taskRows}

---

## 2. AI 联合创始人决策与抗风险留痕 (Governance Log)

${recentDecisions}

---

## 3. 关联单一事实来源工件 (SSoT Artifacts)
- 市场与竞品雷达: [\`.ultrasde/MARKET_INTEL.md\`](./MARKET_INTEL.md)
- 红蓝军需求评审: [\`.ultrasde/reviews/REVIEW_BOARD.md\`](./reviews/REVIEW_BOARD.md)
- 冻结产品规格书: [\`.ultrasde/contracts/PRD.md\`](./contracts/PRD.md)
- 架构与安全契约: [\`.ultrasde/contracts/ARCHITECTURE.md\`](./contracts/ARCHITECTURE.md)
- V2 愿望缓冲池: [\`.ultrasde/BACKLOG.md\`](./BACKLOG.md)
`;

  fs.writeFileSync(path.join(udir, 'DASHBOARD.md'), md, 'utf8');
  renderHtmlDashboard(projectDir, state, pct, done, total);
  return md;
}

function cmdStatus(args) {
  const projectDir = path.resolve(args.project || process.cwd());
  const sp = statePath(projectDir);
  if (!fs.existsSync(sp)) {
    console.log(JSON.stringify({ ok: true, initialized: false, projectDir }, null, 2));
    return;
  }
  const state = loadState(projectDir);
  console.log(JSON.stringify({ ok: true, initialized: true, state }, null, 2));
}

export function runEngineCli(rawArgv = process.argv.slice(2)) {
  const args = parseArgs(rawArgv);
  const cmd = args._[0];
  try {
    switch (cmd) {
      case 'init':
        return cmdInit(args);
      case 'triage':
        return cmdTriage(args);
      case 'phase':
        return cmdPhase(args);
      case 'blast-radius':
        return cmdBlastRadius(args);
      case 'amend-contract':
        return cmdAmendContract(args);
      case 'rework':
        return cmdRework(args);
      case 'security-scan':
        return cmdSecurityScan(args);
      case 'slop-scan':
        return cmdSlopScan(args);
      case 'evolve':
        return cmdEvolve(args);
      case 'fast-track':
        return cmdFastTrack(args);
      case 'resume':
        return cmdResume(args);
      case 'task':
        return cmdTask(args);
      case 'decision':
        return cmdDecision(args);
      case 'backlog':
        return cmdBacklog(args);
      case 'dashboard': {
        const projectDir = path.resolve(args.project || process.cwd());
        const state = loadState(projectDir);
        renderDashboard(projectDir, state);
        console.log(
          JSON.stringify(
            {
              ok: true,
              dashboardMd: path.join(ultrasdeDir(projectDir), 'DASHBOARD.md'),
              dashboardHtml: path.join(ultrasdeDir(projectDir), 'dashboard.html')
            },
            null,
            2
          )
        );
        return;
      }
      case 'status':
        return cmdStatus(args);
      default:
        console.error(
          'Usage: node ultrasde.mjs <init|resume|triage|phase|blast-radius|amend-contract|rework|security-scan|slop-scan|evolve|fast-track|task|decision|backlog|dashboard|status> [--project <dir>] ...'
        );
        process.exit(1);
    }
  } catch (err) {
    console.error(JSON.stringify({ ok: false, error: err.message }, null, 2));
    process.exit(1);
  }
}

if (process.argv[1] && path.resolve(process.argv[1]) === __filename) {
  runEngineCli(process.argv.slice(2));
}
