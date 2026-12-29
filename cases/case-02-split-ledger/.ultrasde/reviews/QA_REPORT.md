# QA & Security Audit Report — SplitSnap-AA (秒算拼局AA)

- **Project**: SplitSnap-AA (`case-02-split-ledger`)
- **QA Role**: `qa-engineer` (Task `T-03`)
- **Overall Gate Verdict**: **PASS** (6/6 E2E & NFR test cases passing, 0 failures)
- **Verification Command**: `node --test tests/splitsnap.test.mjs`

---

## 1. Acceptance Criteria Traceability Matrix (`PRD.md` & `ARCHITECTURE.md`)

| Criterion | Contract Requirement | Test Verification & Evidence | Status |
| :--- | :--- | :--- | :--- |
| **Bootstrap** | `GET /api/health` (`200`) & fresh DB seeds default event `"周末露营拼局"` (`GET /api/events`) | Verified health check `{ ok: true }` and immediate availability of active default ledger | **PASS** |
| **AC-1** | Zero-login event creation (`POST /api/events`), unique member nicknames (`409 DUPLICATE_MEMBER` case-insensitively), in-use deletion guard (`409 MEMBER_IN_USE`) | Verified whitespace-trimmed & case-insensitive duplicate blocking (`"Alex"` vs `"  aLeX  "`), `409 MEMBER_IN_USE` for active payers/participants, and `200` removal once unreferenced | **PASS** |
| **AC-2** | Exact integer-cent remainder allocation (`100.00 / 3 = 3334 + 3333 + 3333` sorted by `memberId` asc), `sum(netCents) === 0`, selective participation, and `clientReqId` duplicate-submission idempotency | Verified `[3334, 3333, 3333]` share distribution (even when `participantIds` submitted unsorted), skipped member `owedCents === 0`, `sum(netCents) === 0`, and duplicate `clientReqId` returning `200` without double-charging | **PASS** |
| **AC-3** | Greedy minimum-transfer debt cancellation & settled toggle (`POST /api/events/:id/transfers/toggle`) + stale settled-mark pruning on balance change | Verified Xiao-Lin camping scenario (`300 + 180 + 80 = ¥560.00`) compressed from `rawPairCount = 5` to `2` transfers (`可可 -> 小琳: 10000`, `可可 -> 阿杰: 6000`), idempotent `settled` toggle, and automatic pruning when new expense alters balances | **PASS** |
| **AC-4** | Dual-tone WeChat copyable settlement bill (`wechatCopy.standard` & `wechatCopy.playful`) | Verified both formal itemized copy and playful anti-awkward copy (`小本本记好不尴尬`) reflect exact amounts and `已结清` status updates | **PASS** |
| **AC-5** | SQLite durability across restarts & `GET /api/events/:id/export` full JSON backup | Verified on-disk SQLite file closed and reopened in a fresh server instance retains events, members, expenses, net balances, and settled transfer flags; verified `/export` snapshot (`200`) and missing-event `404` | **PASS** |

---

## 2. Mandatory Auto-Injected Security & NFR Audit

- **SQL Injection & Transaction Safety**: **PASS** — `server/app.mjs` uses parameterized `db.prepare(...)` statements exclusively and wraps multi-step mutations in `BEGIN IMMEDIATE ... COMMIT/ROLLBACK` transactions.
- **Frontend XSS & Secret Hygiene**: **PASS** — Static scan across `public/index.html`, `public/app.js`, and `public/styles.css` confirmed zero occurrences of `innerHTML`, `outerHTML`, `insertAdjacentHTML`, `document.write`, `eval`, inline `on*=` attributes, or hardcoded credentials. User nicknames/titles render exclusively via `textContent` / `createTextNode`, reinforced by `Content-Security-Policy: ... script-src 'self'`.
- **Static Asset Path Traversal Guard**: **PASS** — Verified `GET /` serves HTML (`200`) with `X-Content-Type-Options: nosniff` and `X-Frame-Options: DENY`, while both URL-encoded (`/%2e%2e/package.json`) and raw wire-level (`/../package.json`, `/../../server/app.mjs`) traversal attempts return `403 FORBIDDEN`.
- **Payload Cap & Abuse Rate Limiting**: **PASS** — Verified `>16KB` JSON request body returns `413 PAYLOAD_TOO_LARGE` and per-IP rate limiting returns `429 RATE_LIMITED` with `Retry-After` header once threshold is exceeded.

---

## 3. Contract Discrepancies & Edge-Case Notes

- **Zero Blocking Discrepancies**: Backend (`server/app.mjs`) and Frontend (`public/`) strictly conform to frozen `PRD.md` and `ARCHITECTURE.md`.
- **Minor Non-Blocking Observation**: `public/index.html` sets `maxlength="60"` on `#expenseTitleInput`, while `server/app.mjs` accepts up to `MAX_EXPENSE_TITLE_LEN = 100` (`ARCHITECTURE.md` leaves expense title max length to server validation). UI constraint (`60 <= 100`) is a safe subset and causes zero runtime rejection.

---

## 4. Delta QA Verification — Rework `RW-01`

- **Rework Item**: `RW-01` — Include WeChat transfer name-remark reminder (`"备注"`) in both `wechatCopy.standard` and `wechatCopy.playful` (`server/app.mjs`).
- **Regression Assertion Added**: Updated `tests/splitsnap.test.mjs` to assert both `wechatCopy.standard.includes('备注')` and `wechatCopy.playful.includes('备注')` across empty and populated settlement snapshots.
- **Delta Verification Result**: **PASS** (`node --test tests/splitsnap.test.mjs` — `6/6` passed, `0` failures).
