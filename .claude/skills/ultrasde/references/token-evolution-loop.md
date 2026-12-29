# Loop C: Token-Driven Evolution & Anti-Slop Hygiene Playbook (v1.2)

> Distilled and adapted for **Single-Entry Product Managers & One-Person Companies (OPCs)** from high-token-burn post-delivery engineering workflows.

Once a product reaches `RELEASED` (or between feature milestones when the user has spare subscription tokens before quota reset), UltraSDE activates **Loop C** to convert idle compute/tokens into **compounding code quality, speed, and cost savings**—without drowning a non-technical founder in 30 fragmented pull requests.

---

## 1. Why Raw Geek Prompts Must Be Adapted for PMs & OPCs

| Raw Geek Maintenance Pattern | Why It Fails PMs / Solo Founders | UltraSDE v1.2 Co-Founder Adaptation |
| :--- | :--- | :--- |
| "Open 25 separate PRs for every micro-win" | Non-technical founders cannot review 25 code diffs -> approval paralysis. | **1 Verified Low-Risk Batch + Plain-Language Evolution Bill**; high-risk items queued as simple A/B choices. |
| "Trick the agent that a 10x win exists; keep pushing forever" | Hallucinates fragile caching layers & over-engineered rewrites on small MVPs. | **Baseline-First Law + 2-Round Diminishing-Returns Circuit Breaker** (auto-stops after 2 rounds without low-risk measured wins). |
| "Manually paste 10 prompts & babysit threads every hour" | Breaks Single-Entry Cognitive Convergence. | Triggered by **1 plain sentence** (*"用剩余额度帮项目体检瘦身提速"*) or 1 click in `.ultrasde/dashboard.html`. |

---

## 2. The Four Evolution Tracks

When `triage` classifies a request as `EVOLUTION`, orchestrate parallel read-only **Finder** scans across these 4 tracks:

### Track 1: LLM Slop & Dead-Code Audit (`SLOP_CLEANUP`)
1. Run deterministic static scan first:
   ```bash
   node <SKILL_DIR>/scripts/ultrasde.mjs slop-scan --project <PROJECT_DIR>
   ```
2. Hunt for semantic AI slop across source files (no sampling—read full files):
   - Pass-through wrapper functions/classes doing zero real transformation;
   - Copy-pasted logic blocks duplicated 3+ times;
   - Impossible branches, dead legacy shims nobody calls, and comments merely restating the next line;
   - Swallowed empty `catch {}` blocks hiding real failures.

### Track 2: Baseline-First Performance & Cost Hunt (`PERF_WIN` / `COST_SAVE`)
- **Mandatory Baseline Rule**: Measure current latency, payload size, DB round-trips, or token/API spend *before* proposing any code change. **No data, no guessing (`evolve` CLI blocks metrics without `--before` and `--after`).**
- Target high-ROI bottlenecks that both cost money and make users wait:
  - N+1 or duplicate SQLite/DB queries & over-fetched huge payloads;
  - Uncached expensive computations or redundant external paid API calls;
  - Runaway background timers/polling loops or noisy logs.
- Test under **hostile edge conditions**: 10x dataset volume, slow network, interrupted requests.

### Track 3: Test Suite Hardening & Failure-to-Eval Flywheel (`TEST_HARDEN`)
- Run the full test suite **5–10 times consecutively** to expose intermittent **flaky tests** and establish total runtime baseline.
- Protect **`[GOOD-TEST]` Regression Locks**: Every bug caught during `rework` or real user failures must be codified into an automated test tagged `[GOOD-TEST]`—never delete `[GOOD-TEST]` cases during test trimming!
- Eliminate **Slop Tests**:
  - Tautological assertions (`assert.ok(true)`) that can never fail;
  - Tests asserting third-party framework internals rather than product contracts;
  - Leftover `.only` / `.skip` modifiers or artificial `setTimeout` sleeps where deterministic hooks work.

### Track 4: CI & Tool-Call Acceleration (`CI_WIN`)
- Audit `.github/workflows/*.yml` and local verification scripts for serial bottlenecks that can run in parallel, redundant cold process spawns, or uncached dependencies.

---

## 3. Mandatory Finder → Independent Falsifier (`falsifier`) Gate

**Never let the same subagent that "discovered" a deletion or optimization apply it unchecked.**

1. **Step 1 (Finder Agent)**: Produces candidate findings with exact file/line references and measured baseline numbers (zero file edits).
2. **Step 2 (Independent `falsifier` Subagent)**: Receives the candidate list with an adversarial mandate:
   - *"Try to DISPROVE each candidate. Check entrypoints, CLI bins, dynamic imports, `.env`/config hooks, external plugin installers (`plugin.json`, `marketplace.json`), and edge-case inputs to prove this code IS still needed or that this optimization introduces subtle bugs/regressions."*
3. **Step 3 (Filter & Execute)**:
   - Discard any candidate refuted by `falsifier`.
   - Apply surviving `LOW`-risk changes in isolated paths/worktrees, measure post-change metrics, run full regression tests + `security-scan` + `slop-scan`, and log each verified win:
     ```bash
     node <SKILL_DIR>/scripts/ultrasde.mjs evolve --project <PROJECT_DIR> \
       --category PERF_WIN \
       --summary "Eliminate double Node process spawn in CLI wrapper" \
       --before "76ms cold CLI call" \
       --after "38ms cold CLI call (-50%)" \
       --falsifier "Verified direct ESM import preserves exit codes and argv forwarding" \
       --risk LOW
     ```

---

## 4. Sensitive-Domain HITL Lock & Auto-Stop Circuit Breaker

1. **Sensitive-Domain HITL Lock**: Any optimization touching **billing/quotas, authentication/permissions, database schema migrations, or deleting user data** MUST be flagged `--sensitive` (or `--risk HIGH`). Do NOT auto-apply—present a plain-language Co-Founder choice card and execute only after passing `--user-approved`.
2. **Two-Round Circuit Breaker**: If two consecutive Finder-Falsifier passes yield zero worthwhile low-risk improvements, **stop immediately** and tell the user their codebase is already lean—never invent risky churn just to burn tokens.
