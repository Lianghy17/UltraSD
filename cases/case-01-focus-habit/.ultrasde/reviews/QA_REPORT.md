# Automated Quality & Security Verification Report (QA_REPORT) — FocusPet-MVP (暖星专注宠)

- **Project**: FocusPet-MVP (`case-01-focus-habit`)
- **QA Role**: `qa-engineer` (测试与质量工程师)
- **SSoT References**: `.ultrasde/contracts/PRD.md` (FROZEN), `.ultrasde/contracts/ARCHITECTURE.md` (FROZEN)
- **Test Suite**: `tests/focuspet.test.mjs` (`node:test` + `node:assert/strict`, zero external dependencies)
- **Runtime Environment**: Windows / Node.js `v26.15.1` (`>= 22.0.0`)
- **Overall Gate Verdict**: **PASS (12 / 12 Tests Passed, 0 Failed)**

---

## 1. Execution Summary

- **Verification Command**:
  ```powershell
  node --test C:\Users\liang\UltraSD\cases\case-01-focus-habit\tests\focuspet.test.mjs
  ```
- **Result Metrics**:
  - **Suites**: `7`
  - **Total Tests**: `12`
  - **Passed**: `12`
  - **Failed**: `0`
  - **Skipped / Cancelled**: `0`
  - **Duration**: `~209 ms`

---

## 2. Acceptance Criteria & NFR Traceability Matrix

| Requirement / NFR | Contract Target | Automated Test Coverage (`tests/focuspet.test.mjs`) | Status |
| :--- | :--- | :--- | :--- |
| **Health & Headers** | `GET /api/health` (`200`), `nosniff`, `X-Frame-Options: DENY`, `Referrer-Policy` | Suite 1 — `GET /api/health returns 200 ok with hardened security headers` | **PASS** |
| **AC-1 (Rule-of-3 Guardrail)** | Add up to 3 active habits (`201`); 4th active habit blocked with `409 MAX_HABITS_REACHED` & Chinese prompt; `DELETE /api/habits/:id` archives & frees slot; invalid titles (`400`) | Suite 2 — Title validation (`400`) + 3 habits (`201`) -> 4th blocked (`409 MAX_HABITS_REACHED`) -> delete frees slot -> replacement (`201`) | **PASS** |
| **AC-2 (Habit & Focus Feeding + Non-Resetting Lit Days)** | Habit toggle (`+15` energy, `+10` mood, max 100) & Focus complete (`+25` energy, `+15` mood, `+minutes` to `totalFocusMinutes`); `cumulativeLitDays` increments per unique active day and **never resets to 0** across missed days; daily habit completion rolls over cleanly on new day | Suite 3 — Habit check-in + 25m & 5m focus sessions + invalid minutes (`400`) + 6-day missed-day clock jump (`2026-12-29` -> `2027-01-05`) preserving `cumulativeLitDays` and rolling over `completedToday` | **PASS** |
| **AC-3 (Daily Warm Cheer Quote & Badge)** | `GET /api/state` & `public/index.html` expose deterministic `dailyQuote` (`每日暖心打气语`) and `cumulativeLitDays` (`累计点亮天数`) | Suite 1, Suite 3, Suite 6 — Verified API `dailyQuote === selectDailyQuote(today)` across dates and verified `public/index.html` header DOM markers | **PASS** |
| **AC-4 (Zero-Penalty Sleep & 1-Click Gentle Wake)** | `POST /api/pet/sleep-sim` sets `sleeping=true, status="sleeping", energy=25` (never `0` or `"dead"`), leaving `cumulativeLitDays` untouched; `POST /api/pet/wake` restores `sleeping=false, status="calm", energy>=40, mood>=65` idempotently; habit/focus feeding also wakes pet | Suite 4 — `sleep-sim` non-punitive check, `wake` restoration (`calm`), habit-toggle wake, and high-energy idempotent `wake` | **PASS** |
| **AC-5 (SQLite Restart Durability & JSON Backup)** | Data persists across `createApp` close & reopen on real SQLite file; `GET /api/export` downloads full JSON bundle (`state`, `petState`, `habits`, `litDays`, `focusLogs`) | Suite 5 — Temp-file SQLite write -> `close()` -> reopen new `createApp({ dbPath })` -> state & `/api/export` verification | **PASS** |
| **Static Frontend Delivery** | `GET /` serves `public/index.html`, `/styles.css`, `/app.js` with UTF-8 MIME types; non-GET/HEAD returns `405` | Suite 6 — `serves public/index.html on GET /, plus styles.css and app.js with UTF-8 MIME types` | **PASS** |
| **Security: Path Traversal Guard** | Block `../`, encoded `%2e%2e%2f`, backslash `..%5c`, null-byte `%00`, and Windows drive `:` escapes on static file server | Suite 6 — Raw `http.request` unnormalized & encoded traversal vectors all blocked with `403` (malformed URI `400`), zero file leakage | **PASS** |
| **Security: SQLi & 16KB Body Cap** | Parameterized `db.prepare` statements exclusively; malformed JSON (`400`); body `>16KB` rejected (`413`) | Suite 6 — SQLi/XSS habit payload round-trip integrity + malformed JSON (`400`) + 18KB payload (`413`) + static SQL interpolation audit | **PASS** |
| **Security: Per-IP Rate Limiting** | Returns HTTP `429` JSON `{ ok: false, code: "RATE_LIMITED" }` with `Retry-After` header when exceeding window limit | Suite 6 — 5 allowed requests (`200`) followed by 6th request returning `429 RATE_LIMITED` | **PASS** |
| **Security: Frontend XSS Audit** | Safe DOM APIs (`textContent`, `createElement`) exclusively; zero `innerHTML` / `outerHTML` / `insertAdjacentHTML` / `eval` / inline `on*=` handlers | Suite 6 — Static AST/regex audit across `public/index.html`, `public/app.js`, and `public/styles.css` | **PASS** |

---

## 3. Contract Consistency & Edge-Case Risk Audit (Non-Blocking Observations)

1. **OBS-01 (PRD vs. Architecture Wake Threshold Alignment — Non-Blocking)**:
   - `PRD.md` §2.4 prose describes gentle wake restoring energy to *"at least 30"* (`calm`), while `ARCHITECTURE.md` §3 freezes `POST /api/pet/wake` at `energy = Math.max(energy, 40), mood = Math.max(mood, 65)` and `status` derivation (`sleeping ? 'sleeping' : energy >= 60 ? 'happy' : 'calm'`).
   - **Assessment**: Fully compatible. `40 >= 30` and `40 < 60` (`calm`), so `server/app.mjs` and `public/app.js` satisfy both contracts simultaneously.
2. **OBS-02 (Same-Day Repeated Habit Toggle — Low Risk / Intentional Zero-Penalty Trade-off)**:
   - Unchecking a completed habit (`true -> false`) intentionally avoids subtracting pet energy/mood to uphold zero-penalty UX. Toggling `false -> true -> false -> true` on the same day can feed `+15` energy / `+10` mood again up to `100`.
   - **Assessment**: Benign for V1 MVP — `energy` and `mood` are capped at `100`, `lit_days` uses `PRIMARY KEY (day_date)` with `INSERT OR IGNORE` so `cumulativeLitDays` cannot inflate, and V1 has no monetary/leaderboard exploit surface.
3. **OBS-03 (Unchecked Foreign Key on Optional `focus_logs.habit_id` — Low Risk)**:
   - `POST /api/focus/complete` validates `habitId` as a positive integer per `ARCHITECTURE.md` §2–3 without rejecting archived/unknown habit IDs.
   - **Assessment**: Matches frozen SQLite schema and guarantees a user's completed 25-minute focus session is never discarded if they archived a habit mid-timer.
4. **OBS-04 (Windows PowerShell Script Policy Note for DevOps)**:
   - On Windows hosts where PowerShell `ExecutionPolicy` blocks `npm.ps1`, running `node server/index.mjs`, `node --test tests/focuspet.test.mjs`, or `npm.cmd start` / `npm.cmd test` works without issue. Recommended for `devops-release` startup scripts (`start.bat` / `DEPLOY.md`).
