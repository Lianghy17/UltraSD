#!/usr/bin/env node
/**
 * UltraSD Deterministic State, Gate & PMO Cockpit Engine (v0.2.0)
 * Zero-dependency Node.js CLI (>=18) for cross-platform Agent Skills.
 *
 * v0.2.0 RSI Upgrades (from Case 1):
 * - Contract Lint Gate: blocks CONTRACT_FROZEN on leftover {{...}} placeholders or missing Idempotency/NFR sections.
 * - Parallel DevOps QA Fix: allows entering QA once coding tasks (be-dev/fe-dev/architect-security) are done while devops-release finishes concurrently.
 * - First-class `blast-radius` command: computes impacted completed tasks & contracts for Tier-2 Scope Creep warnings.
 * - First-class `rework` command: routes partial detail acceptance feedback from ACCEPTANCE -> targeted DELIVERY -> delta QA.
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

const VALID_TIERS = ['NANO', 'MINOR', 'STANDARD', 'GREENFIELD'];
const CODING_ROLES = new Set(['be-dev', 'fe-dev', 'architect-security', 'ux-prototyper']);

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

function ultrasdDir(projectDir) {
  return path.join(path.resolve(projectDir || process.cwd()), '.ultrasd');
}

function statePath(projectDir) {
  return path.join(ultrasdDir(projectDir), 'state.json');
}

function loadState(projectDir) {
  const sp = statePath(projectDir);
  if (!fs.existsSync(sp)) {
    throw new Error(`UltraSD not initialized in ${projectDir}. Run 'init' first.`);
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

function cmdInit(args) {
  const projectDir = path.resolve(args.project || process.cwd());
  const name = args.name || path.basename(projectDir);
  const tier = VALID_TIERS.includes(args.tier) ? args.tier : 'GREENFIELD';
  const udir = ultrasdDir(projectDir);

  for (const sub of ['contracts', 'reviews', 'prototype', 'locks']) {
    fs.mkdirSync(path.join(udir, sub), { recursive: true });
  }

  const sp = statePath(projectDir);
  if (fs.existsSync(sp) && !args.force) {
    const existing = loadState(projectDir);
    console.log(JSON.stringify({ ok: true, alreadyInitialized: true, state: existing }, null, 2));
    return;
  }

  const state = {
    version: '0.2.0',
    projectName: name,
    tier,
    phase: tier === 'NANO' || tier === 'MINOR' ? 'DELIVERY' : 'DISCOVERY',
    prototypeApproved: false,
    reworkCount: 0,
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

function cmdTriage(args) {
  const req = String(args.request || '').trim();
  if (!req) throw new Error('Missing --request "<text>"');

  const redlinePatterns = [
    /明文.*密码|plaintext.*password|密码.*不用加密|密码.*直接存/i,
    /api\s*key.*(前端|网页|html|js)|hardcode.*(key|secret|token)|密钥.*写死.*前端/i,
    /跳过测试|别测试|报错.*直接上线|skip.*test.*deploy/i,
    /删掉.*备份|不要鉴权|去掉权限/i
  ];
  const triggeredRedline = redlinePatterns.some((re) => re.test(req));

  let tier = 'STANDARD';
  let recommendedRoles = ['architect-security', 'be-dev', 'fe-dev', 'qa-engineer', 'pmo'];

  const nanoKeywords = /^(把|将)?.*(按钮|文案|颜色|字号|标题|文字|typo|copy|color|label).*(改成|换成|调大|调小|修改)/i;
  const greenfieldKeywords = /(我想做|开发一个|做一个|从零|新项目|平台|系统|app|saas|工具)/i;
  const reworkKeywords = /(验收|细节|这里不对|返工|微调|局部)/i;

  if (nanoKeywords.test(req) && req.length < 70) {
    tier = 'NANO';
    recommendedRoles = ['fe-dev'];
  } else if (reworkKeywords.test(req) && req.length < 120) {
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
        guardrailHint: triggeredRedline
          ? 'TIER_3_REDLINE_VETO: Must refuse unsafe shortcut and provide zero-effort compliant alternative.'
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
      'Gate blocked (v0.2 Contract Lint) -> ARCHITECTURE.md must explicitly specify Mutation Idempotency / duplicate-action rules.'
    );
  }
}

function cmdPhase(args) {
  const projectDir = path.resolve(args.project || process.cwd());
  const target = args.set;
  if (!VALID_PHASES.includes(target)) {
    throw new Error(`Invalid phase '${target}'. Valid: ${VALID_PHASES.join(', ')}`);
  }

  const state = loadState(projectDir);
  const udir = ultrasdDir(projectDir);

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
          'Gate blocked -> GREENFIELD project requires .ultrasd/prototype/index.html (or --approve-prototype / --waive-prototype)'
        );
      }
      state.prototypeApproved = true;
    }
    lintContracts(udir);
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
    // v0.2 fix: Only coding/rework tasks block entering QA; devops-release can run concurrently alongside QA!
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
    const qaReport = path.join(udir, 'reviews', 'QA_REPORT.md');
    if (state.tier !== 'NANO' && !fs.existsSync(qaReport)) {
      throw new Error('Gate blocked -> ACCEPTANCE requires .ultrasd/reviews/QA_REPORT.md recording automated test PASS.');
    }
    const pendingRework = state.tasks.filter((t) => t.status === 'rework' || (CODING_ROLES.has(t.role) && t.status !== 'done'));
    if (pendingRework.length > 0) {
      throw new Error(`Gate blocked -> Unfinished rework/coding tasks remain: ${pendingRework.map((t) => t.id).join(', ')}`);
    }
  }

  state.phase = target;
  saveState(projectDir, state);
  renderDashboard(projectDir, state);
  console.log(JSON.stringify({ ok: true, phase: state.phase }, null, 2));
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

  const completedCount = state.tasks.filter((t) => t.status === 'done').length;
  const severity =
    ['CONTRACT_FROZEN', 'DELIVERY', 'QA', 'ACCEPTANCE'].includes(state.phase) && impactedTasks.length >= 2
      ? 'HIGH'
      : 'MODERATE';

  console.log(
    JSON.stringify(
      {
        ok: true,
        phase: state.phase,
        changeSummary: summary,
        severity,
        contractsFrozen: ['CONTRACT_FROZEN', 'DELIVERY', 'QA', 'ACCEPTANCE'].includes(state.phase),
        impactedTaskIds: impactedTasks.map((t) => t.id),
        impactedRoles: [...new Set(impactedTasks.map((t) => t.role))],
        completedTasksAtRisk: impactedTasks.filter((t) => t.status === 'done').length,
        totalCompletedTasks: completedCount,
        recommendation:
          'Present Blast Radius Bill to user; recommend parking in V2 BACKLOG. If user still insists, log L2_BLAST_RADIUS (Disagree & Commit) and update contracts first.'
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
  const id = args.id || `RW-${String(state.reworkCount).padStart(2, '0')}`;
  const task = {
    id,
    title: `[细节返工] ${title}`,
    role,
    paths: ownedPaths,
    deps: [],
    status: 'rework',
    notes: 'Triggered from HITL partial detail acceptance',
    updatedAt: nowIso()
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
  const udir = ultrasdDir(projectDir);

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
  const udir = ultrasdDir(projectDir);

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

function renderDashboard(projectDir, state) {
  const udir = ultrasdDir(projectDir);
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

- **当前生命周期阶段**: \`${state.phase}\`  |  **流程弹性等级**: \`${state.tier}\`  |  **引擎版本**: \`v${state.version || '0.2.0'}\`
- **研发完成度**: **${pct}%** (${done}/${total} 任务已完成，局部返工 ${state.reworkCount || 0} 次)  |  **V2 愿望池储备**: ${state.backlogCount || 0} 项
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
- 市场与竞品雷达: [\`.ultrasd/MARKET_INTEL.md\`](./MARKET_INTEL.md)
- 红蓝军需求评审: [\`.ultrasd/reviews/REVIEW_BOARD.md\`](./reviews/REVIEW_BOARD.md)
- 冻结产品规格书: [\`.ultrasd/contracts/PRD.md\`](./contracts/PRD.md)
- 架构与安全契约: [\`.ultrasd/contracts/ARCHITECTURE.md\`](./contracts/ARCHITECTURE.md)
- V2 愿望缓冲池: [\`.ultrasd/BACKLOG.md\`](./BACKLOG.md)
`;

  fs.writeFileSync(path.join(udir, 'DASHBOARD.md'), md, 'utf8');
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

function main() {
  const args = parseArgs(process.argv.slice(2));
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
      case 'rework':
        return cmdRework(args);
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
        console.log(JSON.stringify({ ok: true, dashboard: path.join(ultrasdDir(projectDir), 'DASHBOARD.md') }, null, 2));
        return;
      }
      case 'status':
        return cmdStatus(args);
      default:
        console.error(
          'Usage: node ultrasd.mjs <init|triage|phase|blast-radius|rework|task|decision|backlog|dashboard|status> [--project <dir>] ...'
        );
        process.exit(1);
    }
  } catch (err) {
    console.error(JSON.stringify({ ok: false, error: err.message }, null, 2));
    process.exit(1);
  }
}

main();
