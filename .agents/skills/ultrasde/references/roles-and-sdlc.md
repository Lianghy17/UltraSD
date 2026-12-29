# Studio Roles, Artifacts & SDLC Gates

UltraSDE dynamically composes up to **11 specialized roles**. Do not spawn roles unnecessary for the current Complexity Tier (`NANO`, `MINOR`, `STANDARD`, `GREENFIELD`, `EVOLUTION`).

---

## 1. Role Roster & Responsibilities

| Role ID | Title | Loop | Write Scope | Key Deliverable / Duty |
| :--- | :--- | :--- | :--- | :--- |
| `market-intel` | 市场与竞品情报官 | Discovery + Ongoing | `.ultrasde/MARKET_INTEL.md` | Scans commercial competitors, user complaints, and open-source alternatives; continuously updates strategic radar. |
| `pm` | 产品经理 | Discovery | `.ultrasde/contracts/PRD.md` | Structures user stories, core value loop, MVP scope vs V2 backlog, and measurable acceptance criteria. |
| `red-team` | 红军挑刺官 | Discovery / Change | `.ultrasde/reviews/REVIEW_BOARD.md` | Challenges PM & user assumptions: exposes fake demand, edge-case traps, legal/business flaws, and bloat. |
| `ux-prototyper` | UI/UX 体验设计师 | Discovery | `.ultrasde/prototype/` | Builds low-cost interactive HTML/CSS mockups & user-flow previews before heavy backend engineering begins. |
| `architect-security` | 系统架构与安全守门员 | Discovery / Delivery | `.ultrasde/contracts/ARCHITECTURE.md` | Defines stack, DB schema, exact REST/RPC contracts, path boundaries, and mandatory NFR baseline. |
| `be-dev` | 后端工程师 | Delivery | Backend paths (`src/server/`, `server/`, `db/`, etc.) | Implements APIs, persistence, auth, rate limits, and business logic strictly per `ARCHITECTURE.md`. |
| `fe-dev` | 前端工程师 | Delivery | Frontend paths (`src/client/`, `public/`, `web/`, etc.) | Implements responsive UI, state, empty/error states, and API integration matching `PROTOTYPE` + `ARCHITECTURE.md`. |
| `qa-engineer` | 测试与质量工程师 | Delivery | `tests/` + `.ultrasde/reviews/QA_REPORT.md` | Writes & runs automated unit/integration/security tests independently; blocks merge/acceptance until 100% pass. |
| `devops-release` | 交付与运维管家 | Delivery | `scripts/`, `Dockerfile`, `DEPLOY.md` | Creates one-click local startup, health check, deployment guide, and core funnel analytics hooks. |
| `falsifier` | 独立证伪审计官 | Evolution (Loop C) | `.ultrasde/reviews/` (Read-only on code) | Adversarially challenges Slop-deletion & 10x-perf proposals by checking entrypoints, configs, dynamic imports, and edge regressions; blocks hallucinated churn. |
| `pmo` | 项目管理官 | Cross-Cutting | `.ultrasde/DASHBOARD.md`, `.ultrasde/state.json` | Tracks WBS DAG, enforces path locks & DoR/DoD gates, maintains dashboard and backlog hygiene. |

---

## 2. Auto-Injected Non-Functional Requirements (NFR Baseline)

Users with limited technical background will almost never ask for these, yet `architect-security` and `qa-engineer` **must enforce them automatically**:

1. **Secret & Credential Hygiene**: Zero hardcoded secrets in client assets or git-tracked code; `.gitignore` must ignore `.env` and `*.db` (auto-seeded by `ultrasde.mjs init` and checked by `security-scan`); load `.env` automatically on startup (e.g., Node 22+ `if (fs.existsSync('.env')) process.loadEnvFile?.('.env')`) with safe `.env.example` templates.
2. **Auth & Input Safety**: Parameterized SQL queries (zero injection), XSS-safe DOM rendering, password hashing (`scrypt`/`bcrypt`), and payload size/type validation.
3. **Cost & Abuse Protection**: Rate limiting or quota caps on expensive/external endpoints; graceful timeout & fallback handling.
4. **Data Durability & Error Recovery**: Atomic writes or transactional SQLite/DB operations, user-friendly error messages (no raw stack traces in UI), and easy export/backup support.

---

## 3. SDLC Phase Gates (DoR & DoD)

Enforced mechanically via `node <SKILL_DIR>/scripts/ultrasde.mjs phase --set <PHASE>`:

1. **`DISCOVERY`**
   - *DoD*: `MARKET_INTEL.md` and `reviews/REVIEW_BOARD.md` populated (for `GREENFIELD`).
2. **`PROTOTYPE`**
   - *DoD*: `.ultrasde/prototype/index.html` (or prototype spec) generated and confirmed by user.
3. **`CONTRACT_FROZEN`**
   - *DoR*: Discovery & Prototype confirmed (or `STANDARD` scope aligned).
   - *DoD*: `.ultrasde/contracts/PRD.md` and `.ultrasde/contracts/ARCHITECTURE.md` complete with zero unresolved `{{...}}` placeholders, obeying **Single-Authority Contract Separation**:
     - `PRD.md` states qualitative user stories & plain-language acceptance criteria (never duplicate magic thresholds/formulas that can drift from architecture).
     - `ARCHITECTURE.md` (at the active `contractRevision`) is the sole authority over `.ultrasde/prototype/*` mock identifiers (prototypes validate UX/layout only) and defines canonical constants, REST/RPC payloads (**every `METHOD /api/...` mentioned in prose must be listed in the Endpoints table**), **mutation idempotency & empty-body rules**, LAN non-HTTPS browser fallbacks, and NFR security checks.
4. **`DELIVERY`**
   - *DoR*: `CONTRACT_FROZEN` reached; WBS tasks created with non-overlapping `--paths` ownership.
   - *DoD*: All coding tasks (`be-dev`, `fe-dev`, `architect-security`) marked `done`; server/app boots cleanly (`devops-release` may complete concurrently during `QA`).
5. **`QA`**
   - *DoR*: All coding delivery tasks complete.
   - *DoD*: Automated test suite passes (`0` failures), `ultrasde.mjs security-scan` and `ultrasde.mjs slop-scan` pass (`0` tautological fake assertions, leftover `.only`/`.skip`, or empty swallowed `catch` blocks), key suites pass multi-run anti-flaky verification, real bug/rework regressions are tagged `[GOOD-TEST]`, and `.ultrasde/reviews/QA_REPORT.md` records PASS.
6. **`ACCEPTANCE`**
   - *DoR*: `QA` passed; `DASHBOARD.md` refreshed.
   - *Supports Dual-Granularity HITL*:
     - **Global Milestone Acceptance**: User signs off -> transition to `RELEASED`.
     - **Partial Detail Rework**: User critiques specific UI copy, layout, or edge rule -> run `ultrasde.mjs rework --role <fe-dev|be-dev> --title "..." --paths "..."` to reopen `DELIVERY` on that isolated path, execute targeted fix, re-run `QA` regression suite, and re-present concise delta verification.
