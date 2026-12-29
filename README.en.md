<div align="center">

<img src="./assets/hero-banner.svg" alt="UltraSDE — Principled AI Co-Founder & Full-Lifecycle Product Studio" width="100%" />

<br />

# UltraSDE

**Turn a Single AI Coding Chat into a Principled AI Co-Founder & 10-Role Autonomous Software Engineering Studio**

[![CI](https://github.com/Lianghy17/UltraSDE/actions/workflows/ci.yml/badge.svg)](https://github.com/Lianghy17/UltraSDE/actions/workflows/ci.yml)
[![License: MIT](https://img.shields.io/badge/License-MIT-10b981.svg)](./LICENSE)
[![Node.js >= 18](https://img.shields.io/badge/Node.js-%3E%3D18-6366f1.svg)](./package.json)
[![Zero Dependencies](https://img.shields.io/badge/Dependencies-0-8b5cf6.svg)](./package.json)
[![Hosts](https://img.shields.io/badge/Hosts-Claude%20Code%20%7C%20Codex%20%7C%20Antigravity-0ea5e9.svg)](./skills/ultrasde/references/host-adapters.md)
[![RSI Evolved](https://img.shields.io/badge/RSI%20Benchmarks-4%20Rounds%20%C2%B7%20100%25%20Tests%20Pass-f59e0b.svg)](./docs/RSI_EVOLUTION_REPORT.md)

**[简体中文](./README.md)** | **English**

<br />

<img src="./assets/vs-comparison-demo.en.gif" alt="Sycophantic AI vs UltraSDE Principled AI Co-Founder 6-Scene Split-Screen Demo" width="100%" />

<sub>🎬 6-Scene Split-Screen Reel: Sycophantic AI / 5-Tab Chaos vs. UltraSDE Single-Entry AI Co-Founder (also playable interactively at <a href="./assets/promo-60s-player.html"><code>assets/promo-60s-player.html?lang=en</code></a>)</sub>

</div>

---

## 💡 The Problem UltraSDE Solves

LLMs have driven the marginal cost of *generating code* near zero—yet building real, maintainable software remains painful because the bottleneck shifted to **human attention, multi-session coordination, and domain blind spots**:

1. **Single-Window Vibe Coding Collapse**: Default AI assistants are sycophantic—they praise bloated or self-contradictory ideas, obey dangerous security shortcuts, and degrade into a regression spiral once context fills up.
2. **Multi-Session Routing Exhaustion**: Opening 5 separate agent tabs forces the human to act as a manual message router and state memory, inevitably sending Task A to Session B (which lacks Context A) or triggering concurrent file overwrites.
3. **Unknown Unknowns for Solo Founders & PMs**: Non-specialists don't know which open-source base already solves 70% of their problem, struggle to judge abstract text PRDs before seeing a real UI, and rarely think to specify password hashing, API key vaulting, quota circuit breakers, or backups.

**UltraSDE's philosophy is *"Simple Outside, Rigorous Inside"***:
- **Facing You**: **One human, one chat session, one visual HTML PMO cockpit**, and plain-language multiple-choice trade-offs (zero engineering jargon dumps).
- **Under the Hood**: A **Principled AI Co-Founder** backed by a deterministic zero-dependency state & gate engine ([`ultrasde.mjs`](./skills/ultrasde/scripts/ultrasde.mjs)) that dynamically orchestrates up to **10 specialized roles** across an artifact-driven Discovery + Delivery dual loop.

---

## ✨ Key Capabilities

- 🛡️ **3-Tier Anti-Sycophancy & Anti-Blind-Intervention Guardrail**
  - **Tier 1 (XY Deconstruction & MVP Cut)**: Uses live competitor complaints and open-source intelligence to prune 50–70% of unvalidated bloat into a safe `.ultrasde/BACKLOG.md` V2 wish pool.
  - **Tier 2 (Blast Radius Bill & Barrier-Safe `Disagree & Commit`)**: Quantifies disrupted `done`/`in_progress` work when users inject mid-sprint scope creep; if the user knowingly insists, drains active writers via `amend-contract` before bumping `contractRevision` (eliminating concurrent split-brain reads).
  - **Tier 3 (Hard Security & Legal Redline Veto)**: Unconditionally blocks frontend hardcoded API keys, plaintext passwords, unlicensed fund custody, and skipping failing tests—automatically supplying zero-effort compliant alternatives.
- 🔍 **Discovery Loop ("Build the Right Thing")**: `market-intel` live research → `pm` + `red-team` adversarial review → `ux-prototyper` clickable HTML mockup confirmation *before* heavy backend work begins.
- ⚙️ **Delivery Loop ("Build It Right")**: Single-authority frozen contracts (`PRD.md` + `ARCHITECTURE.md`) → conflict-locked parallel `be-dev` & `fe-dev` implementation → independent `qa-engineer` E2E tests + static `security-scan` → `devops-release` smoke check & deployment guide.
- 🧭 **Interactive Visual HTML Cockpit (`.ultrasde/dashboard.html`)**: Self-contained browser dashboard with a 7-stage lifecycle stepper, WBS lock board, Governance Timeline, and a **1-Click Founder Prompt Builder** for global milestone sign-off or targeted detail rework (`rework`).
- ⚡ **Elastic Complexity Triage (`NANO` | `MINOR` | `STANDARD` | `GREENFIELD` | `EVOLUTION`)**: A 1-line brand title tweak takes the `NANO` fast-track in seconds instead of spawning 10 agents.
- 🔥 **Loop C: Spare-Token Evolution & Anti-Slop Hygiene (`v1.2`)**: Convert unused subscription tokens into verified codebase compounding via `slop-scan` (catches fake tautological tests & silent `catch {}`), **Finder + Independent `falsifier` adversarial verification**, **Baseline-First metrics (`evolve`)**, and Sensitive-Domain HITL locks—delivered as a single plain-language bill instead of 25 noisy PRs.
- 💾 **Zero-Loss Cold-Start Recovery**: `npx ultrasde resume` reconstructs full project state from `.ultrasde/` across session restarts or context compaction.

---

## 🚀 Quick Install (Zero Dependencies, Node.js >= 18)

### Option 1: One-Line Global Install Across Claude Code, Codex & Antigravity
```bash
# Direct one-liner from GitHub (works immediately once repo is public)
npx github:Lianghy17/UltraSDE install --global --host all

# Or via npm registry
npx ultrasde install --global --host all
npx ultrasde doctor
```

### Option 2: Clone or Install into a Single Project Workspace
```bash
git clone https://github.com/Lianghy17/UltraSDE.git
cd UltraSDE
node bin/ultrasde-cli.mjs install --target /path/to/your-project
```

### Option 3: Native Ecosystem Installers
- **Universal Agent Skills CLI (`skills.sh`)**: `npx skills add Lianghy17/UltraSDE`
- **Claude Code Plugin Marketplace**: `/plugin marketplace add Lianghy17/UltraSDE`
- **Google Antigravity Plugin**: Ships with root [`plugin.json`](./plugin.json) for direct discovery under `.agents/plugins/`.

---

## 🧪 Empirically Hardened via 3 Rounds of Real RSI (Recursive Self-Improvement)

UltraSDE was iteratively evolved (`v0.1.0 → v0.2.0 → v0.3.0 → v1.0.0 → v1.1.0`) by building **3 real, zero-dependency full-stack Node.js + SQLite web applications** driven by an isolated, non-web-searching `Gemini Hydrogen (Low)` simulated novice founder (`0` web searches verified across all transcripts):

1. **[`cases/case-01-focus-habit`](./cases/case-01-focus-habit) (FocusPet)** — Pruned a bloated "crypto + starving-pet + mall + leaderboard" pitch down to a warm anti-anxiety Rule-of-3 habit & Pomodoro app (`12/12` E2E tests passing).
2. **[`cases/case-02-split-ledger`](./cases/case-02-split-ledger) (SplitSnap-AA)** — Intercepted mid-sprint unlicensed fund-escrow & marketplace scope creep, and executed targeted detail rework `RW-01` (`6/6` cent-exact settlement & security tests passing).
3. **[`cases/case-03-team-prompt-vault`](./cases/case-03-team-prompt-vault) (PromptVault Studio)** — Hard-vetoed frontend API key hardcoding & plaintext password tables, executed barrier-synchronized `Disagree & Commit` Contract v2 Ad-Law sanitization, and verified `NANO` fast-track (`5/5` security & disk binary hash audit suites passing).

Run the entire verification suite locally:
```bash
npm run test:all
```

Read the full engineering breakdown in [`docs/RSI_EVOLUTION_REPORT.md`](./docs/RSI_EVOLUTION_REPORT.md).

---

## 🤝 Contributing & License

Contributions are welcome! See [`CONTRIBUTING.md`](./CONTRIBUTING.md) and [`CHANGELOG.md`](./CHANGELOG.md).  
Released under the **[MIT License](./LICENSE)**.
