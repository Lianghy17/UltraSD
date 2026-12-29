# System Architecture & Interface Contract — SplitSnap-AA

- **Project**: SplitSnap-AA
- **Status**: FROZEN

## 1. Tech Stack & Directory Ownership Boundaries
- **Runtime**: Node.js `>=22` (`node:http`, `node:sqlite` `DatabaseSync`, zero external npm dependencies).
- **Backend Owned Paths (`be-dev`)**: `server/`, `package.json`
  - `server/app.mjs` exporting `createApp({ dbPath, rateLimitMax = 150 } = {})` -> `{ server, db, close }`
  - `server/index.mjs` listening on `process.env.PORT || 3020`
- **Frontend Owned Paths (`fe-dev`)**: `public/` (`public/index.html`, `public/styles.css`, `public/app.js`)
- **QA Owned Paths (`qa-engineer`)**: `tests/`, `.ultrasde/reviews/QA_REPORT.md`
- **DevOps Owned Paths (`devops-release`)**: `scripts/`, `DEPLOY.md`

## 2. Canonical Constants & Business Invariants (Sole Numeric Authority)
- **Currency Representation**: All amounts stored and computed strictly in **integer cents (`amountCents`)**. Input strings/numbers (e.g. `"100"`, `"88.5"`, `100.00`) parsed via strict regex `/^\d+(\.\d{1,2})?$/` into `amountCents` (`1..10_000_000`, i.e., `¥0.01` to `¥100,000.00`).
- **Deterministic Remainder Allocation**: For an expense of `C` cents split among `k` participants sorted ascending by `memberId` (`m_0, m_1, ..., m_{k-1}`):
  - Base share `q = Math.floor(C / k)`, remainder `r = C % k`.
  - First `r` participants (`i < r`) owe `q + 1` cents; remaining `k - r` participants owe `q` cents. Sum of shares ALWAYS equals `C` (`sum(netBalanceCents) === 0`).
- **Greedy Minimum-Transfer Settlement**:
  - For each member: `netCents = paidCents - owedCents`.
  - Partition debtors (`netCents < 0`, sorted ascending by `netCents`, tie-break `memberId` asc) and creditors (`netCents > 0`, sorted descending by `netCents`, tie-break `memberId` asc). Match `transfer = Math.min(-debtor.net, creditor.net)` iteratively, producing at most `N - 1` transfers.
- **Member Limits**: Max `30` members per event; nickname trimmed `1..24` chars, case-insensitively unique within an event. Member cannot be deleted while referenced as payer or participant in active expenses (`409 MEMBER_IN_USE`).

## 3. Data Model / SQLite Schema
```sql
CREATE TABLE IF NOT EXISTS events (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  title TEXT NOT NULL,
  created_at TEXT NOT NULL
);

CREATE TABLE IF NOT EXISTS members (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  event_id INTEGER NOT NULL,
  name TEXT NOT NULL,
  created_at TEXT NOT NULL
);

CREATE TABLE IF NOT EXISTS expenses (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  event_id INTEGER NOT NULL,
  title TEXT NOT NULL,
  amount_cents INTEGER NOT NULL,
  payer_id INTEGER NOT NULL,
  participant_ids_json TEXT NOT NULL,
  client_req_id TEXT,
  created_at TEXT NOT NULL
);

CREATE TABLE IF NOT EXISTS settled_transfers (
  event_id INTEGER NOT NULL,
  transfer_key TEXT NOT NULL,
  settled INTEGER NOT NULL DEFAULT 1,
  PRIMARY KEY (event_id, transfer_key)
);
```
*(Note: On fresh DB initialization, seed 1 default event `"周末露营拼局"` so `GET /api/events` immediately has an active ledger ready to use or clear.)*

## 4. Frozen REST API Contract (JSON UTF-8)

### `EventSnapshot` Object (returned by `GET /api/events/:id` and mutation endpoints)
```json
{
  "ok": true,
  "event": { "id": 1, "title": "周末露营拼局" },
  "members": [{ "id": 1, "name": "小琳", "paidCents": 30000, "owedCents": 20000, "netCents": 10000 }],
  "expenses": [
    {
      "id": 1,
      "title": "营地租赁",
      "amountCents": 30000,
      "payerId": 1,
      "payerName": "小琳",
      "participantIds": [1, 2, 3],
      "shares": [{ "memberId": 1, "name": "小琳", "shareCents": 10000 }]
    }
  ],
  "summary": {
    "totalCents": 56000,
    "rawPairCount": 5,
    "transfers": [
      {
        "key": "3->1",
        "fromId": 3,
        "fromName": "可可",
        "toId": 1,
        "toName": "小琳",
        "amountCents": 10000,
        "settled": false
      }
    ],
    "wechatCopy": {
      "standard": "【周末露营拼局 · AA清账单】...",
      "playful": "🏕️ 叮~ 周末露营拼局快乐收官！本局共花费 ¥560.00，智能抵消后只需转这几笔就清账啦（小本本记好不尴尬✨）：..."
    }
  }
}
```

### Endpoints
| Method & Path | Request JSON | Success Response | Error Response |
| :--- | :--- | :--- | :--- |
| `GET /api/health` | - | `200` `{ "ok": true }` | - |
| `GET /api/events` | - | `200` `{ "ok": true, "events": [{ "id": 1, "title": "..." }], "activeEvent": EventSnapshot }` | - |
| `POST /api/events` | `{ "title": "周五火锅局" }` (`1..50` chars) | `201` `EventSnapshot` | `400` invalid title |
| `POST /api/events/:id/members` | `{ "name": "小琳" }` | `201` `EventSnapshot` | `400` invalid; `409` `{ "ok": false, "code": "DUPLICATE_MEMBER", "error": "该成员昵称已存在，加个备注区分一下吧" }` |
| `DELETE /api/events/:id/members/:memberId` | - | `200` `EventSnapshot` | `409` `MEMBER_IN_USE`; `404` not found |
| `POST /api/events/:id/expenses` | `{ "title": "烧烤食材", "amountYuan": "180.00", "payerId": 2, "participantIds": [1,2,3], "clientReqId": "optional-uuid" }` (also accepts integer `amountCents`) | `201` `EventSnapshot` (clears stale `settled_transfers` for changed balances) | `400` invalid amount / 0 participants / unknown member |
| `DELETE /api/events/:id/expenses/:expenseId` | - | `200` `EventSnapshot` | `404` not found |
| `POST /api/events/:id/transfers/toggle` | `{ "key": "3->1", "settled": true }` | `200` `EventSnapshot` | `400` invalid key |
| `GET /api/events/:id/export` | - | `200` `{ "ok": true, "exportedAt": "...", "snapshot": EventSnapshot }` | `404` not found |

## 5. Mutation Idempotency & Edge Semantics
- **Empty Body Tolerance**: Action routes accept `{}` or empty body where payload is optional.
- **Duplicate Submission Idempotency**: `POST /api/events/:id/expenses` checks optional `clientReqId` within the event; if the same `clientReqId` is retried (double-click / network retry), it returns `200` `EventSnapshot` without inserting a duplicate expense! `POST /api/events/:id/transfers/toggle` sets explicit `settled` boolean (`true`/`false`) idempotently.

## 6. Mandatory Auto-Injected NFR & Security Baseline
- [x] Zero hardcoded secrets; configurable `PORT` and `DB_PATH`.
- [x] Parameterized SQLite queries exclusively; frontend renders nicknames/titles strictly via `textContent` (zero `innerHTML` XSS); 16KB JSON payload cap.
- [x] Per-IP rate limiting (`429`) and path-traversal-guarded static asset serving from `public/`.
