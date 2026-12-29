# Changelog

All notable changes to **UltraSDE** are documented in this file.

## [1.2.0] - 2026-12-29 — RSI Iteration 4 (Loop C: Spare-Token Evolution & Anti-Slop Hygiene)
### Added
- **Tri-Loop Architecture (`Loop C: Token-Driven Evolution`)**: New [`token-evolution-loop.md`](./skills/ultrasde/references/token-evolution-loop.md) playbook and Role #11 **`falsifier` (Independent Adversarial Verifier)** allowing PMs & OPCs to turn spare subscription tokens into verified post-release quality without 30-PR review fatigue.
- **`slop-scan` CLI Gate**: Deterministically catches fake tautological unit tests (`assert.ok(true)`), test files with zero assertions, leftover `.only`/`.skip` focus traps, and silent error-swallowing `catch {}` blocks while ignoring `node_modules`/`.agents`/`.claude`.
- **`evolve` CLI Gate & Ledger (`.ultrasde/EVOLUTION_LOG.md`)**: Mechanically enforces **Baseline-First metrics** (`--before` / `--after`), **Independent `falsifier` verdicts**, and **Sensitive-Domain HITL locks** (blocking unapproved billing, auth, migration, or data-deletion changes).
- **10x Test & CLI Wrapper Acceleration**: Exported in-process `runEngineCli` eliminating double Node V8 process spawns in `bin/ultrasde-cli.mjs` and cutting `tests/ultrasde-cli.test.mjs` runtime by >8x.

## [1.1.0] - 2026-12-29 — Open-Source Flagship Release
### Added
- **Interactive Visual HTML PMO Cockpit (`.ultrasde/dashboard.html`)**: Automatically generated alongside `DASHBOARD.md`, featuring a 7-stage visual lifecycle stepper, filterable WBS lock board, color-coded Co-Founder Governance timeline, V2 Wish Pool cards, and a **1-Click Founder Prompt Builder** for milestone sign-off and detail rework.
- **Unified Multi-Ecosystem Distribution**: Added `package.json` + `bin/ultrasde-cli.mjs` (`npx ultrasde install | doctor | resume | dashboard`), root `plugin.json` (Antigravity native plugin), and `.claude-plugin/marketplace.json` (Claude Code plugin marketplace).
- **Open-Source Suite**: Bilingual READMEs (`README.md` & `README.en.md`), vector architecture hero (`assets/hero-banner.svg`), cross-OS GitHub Actions CI (`.github/workflows/ci.yml`), `CONTRIBUTING.md`, and `MIT` `LICENSE`.

## [1.0.0] - 2026-12-29 — RSI Iteration 3 (Driven by Case 3 `PromptVault-Studio`)
### Added
- Barrier-safe `amend-contract` command with `contractRevision` tracking to prevent mid-flight parallel split-brain contract reads during `Disagree & Commit` pivots.
- Expanded colloquial novice `NANO` vocabulary ("招牌/店招/名字/改叫") and quota-removal redline detection.
- Automatic protective `.gitignore` seeding (`.env`, `*.db`) and `MISSING_ENV_GITIGNORE` check in `security-scan`.
- `resume` command producing a single-call Cold-Start Studio Recovery Brief.

## [0.3.0] - 2026-12-29 — RSI Iteration 2 (Driven by Case 2 `SplitSnap-AA`)
### Added
- Categorized 5-domain redline engine (including unlicensed fund custody / "二清" financial compliance) + compound multi-intent message splitter in `triage`.
- Prose-vs-Table API Route Consistency Lint in `CONTRACT_FROZEN` gate.
- Active `inProgressTasksDisrupted` tracking in `blast-radius`.
- Stale `QA_REPORT.md` timestamp guard after `rework`.
- Deterministic static `security-scan` (`sk-*` secrets & `innerHTML` XSS sinks) and `fast-track` (`NANO` audit trail).

## [0.2.0] - 2026-12-29 — RSI Iteration 1 (Driven by Case 1 `FocusPet-MVP`)
### Added
- Single-Authority Numeric Rule separating qualitative `PRD.md` from numeric/API `ARCHITECTURE.md`.
- Mutation Idempotency contract lint in `CONTRACT_FROZEN`.
- Parallel `devops-release` + `qa-engineer` phase transition fix.
- `blast-radius` and `rework` CLI commands + Windows PowerShell portability rules.

## [0.1.0] - 2026-12-29 — Initial Bootstrap
### Added
- Core cross-platform `SKILL.md`, 10-role SDLC specs, 3-Tier Co-Founder Governance rubric, host adapters, and deterministic `.ultrasde/` CLI state engine.
