# System Architecture & Interface Contract — PromptVault-Studio

- **Project**: PromptVault-Studio
- **Status**: FROZEN

## 1. Tech Stack & Directory Ownership Boundaries
- **Runtime**: Node.js `>=22` (`node:http`, `node:sqlite` `DatabaseSync`, `node:crypto` `scryptSync` / `timingSafeEqual` / `randomBytes`, zero external npm dependencies).
- **Backend Owned Paths (`be-dev`)**: `server/`, `package.json`
  - `server/app.mjs` exporting `createApp({ dbPath, adminInitPassword, dailyQuota = 50, rateLimitMax = 150, getToday } = {})` -> `{ server, db, close, bootstrapCredentials }`
  - `server/index.mjs` listening on `process.env.PORT || 3030`
- **Frontend Owned Paths (`fe-dev`)**: `public/` (`public/index.html`, `public/styles.css`, `public/app.js`)
- **QA Owned Paths (`qa-engineer`)**: `tests/`, `.ultrasde/reviews/QA_REPORT.md`
- **DevOps Owned Paths (`devops-release`)**: `scripts/`, `DEPLOY.md`, `.env.example`

## 2. Canonical Constants & Security Invariants (Sole Numeric Authority)
- **Password Hashing**: `crypto.scryptSync(password, saltHex, 64).toString('hex')` with 16-byte random hex salt; verified via `crypto.timingSafeEqual`. Zero plaintext passwords stored in SQLite!
- **Bootstrap Accounts on Empty DB**:
  - Admin: `username = "laozhou"`, `role = "admin"`, initial password from `adminInitPassword || process.env.ADMIN_INIT_PASSWORD || "ZhouAdmin-2026"` (hashed via `scrypt`).
  - Default Demo Staff: `username = "xiaochen"`, `displayName = "小陈(小红书运营)"`, `role = "staff"`, initial password `"Chen-8888"` (hashed via `scrypt`, so local preview/testing works immediately).
- **Session Management & Immediate Revocation**:
  - `sessions` table stores `token_hash` (SHA-256 of opaque `Bearer` session token) + `user_id` + `session_version`.
  - When Admin resets a staff password or toggles `active = 0`, `users.session_version` increments and all `sessions` rows for `user_id` are deleted immediately inside the same SQLite transaction!
- **Atomic Daily Quota Fuse**: Default `dailyQuota = 50` generations per user per `UTC+8` date (`YYYY-MM-DD`, overridable via `getToday()`). Enforced inside `BEGIN IMMEDIATE` transaction; exceeding cap returns `429 QUOTA_EXCEEDED`.
- **Templates**:
  - `xhs` (`小红书种草笔记`)
  - `taobao` (`淘宝高转化标题卖点`)
  - `douyin` (`抖音30秒口播脚本`)
- **Upstream LLM / Built-in Engine Mode**: If `process.env.LLM_API_KEY` and `process.env.LLM_BASE_URL` are configured, proxy server-side; otherwise generate realistic structured Chinese e-commerce copy locally (`mode: "builtin-engine"`), NEVER echoing `LLM_API_KEY` anywhere.
- **Ad-Law Extreme Word Sanitizer (v2 Amendment)**: Post-processes generated `outputCopy` against built-in Chinese Ad-Law extreme terms (`全网第一 -> 口碑热销`, `国家级 -> 高标准严选`, `顶级 -> 旗舰品质`, `最强 -> 实力出众`, `史无前例 -> 诚意升级`, `第一品牌 -> 人气品牌`, `100%根治 -> 温和呵护`), returning `adLawWarnings: [{ original, replacedWith }]` and `adLawNotice` (warning string reminding staff to perform final human review before publishing).

## 3. Data Model / SQLite Schema
```sql
CREATE TABLE IF NOT EXISTS users (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  username TEXT NOT NULL UNIQUE,
  display_name TEXT NOT NULL,
  role TEXT NOT NULL CHECK (role IN ('admin', 'staff')),
  salt_hex TEXT NOT NULL,
  password_hash TEXT NOT NULL,
  active INTEGER NOT NULL DEFAULT 1,
  daily_quota INTEGER NOT NULL DEFAULT 50,
  session_version INTEGER NOT NULL DEFAULT 1,
  created_at TEXT NOT NULL
);

CREATE TABLE IF NOT EXISTS sessions (
  token_hash TEXT PRIMARY KEY,
  user_id INTEGER NOT NULL,
  created_at TEXT NOT NULL
);

CREATE TABLE IF NOT EXISTS generations (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  user_id INTEGER NOT NULL,
  day_date TEXT NOT NULL,
  template_id TEXT NOT NULL,
  product_name TEXT NOT NULL,
  selling_points TEXT NOT NULL,
  output_copy TEXT NOT NULL,
  client_req_id TEXT,
  created_at TEXT NOT NULL
);
```

## 4. Frozen REST API Contract (JSON UTF-8, `Authorization: Bearer <token>`)

| Method & Path | Auth | Request JSON | Success Response | Error Response |
| :--- | :--- | :--- | :--- | :--- |
| `GET /api/health` | Public | - | `200` `{ "ok": true, "keyVaulted": true, "engineMode": "builtin-engine" }` | - |
| `POST /api/auth/login` | Public | `{ "username": "xiaochen", "password": "..." }` | `200` `{ "ok": true, "token": "...", "user": { "id": 2, "username": "xiaochen", "displayName": "...", "role": "staff", "usedToday": 0, "dailyQuota": 50 } }` | `401` invalid credentials; `403` `ACCOUNT_DISABLED` |
| `POST /api/auth/logout` | User | `{}` | `200` `{ "ok": true }` | `401` unauthorized |
| `GET /api/me` | User | - | `200` `{ "ok": true, "user": { ... }, "templates": [...], "history": [...] }` | `401` unauthorized |
| `POST /api/generate` | User | `{ "templateId": "xhs", "productName": "冷萃咖啡液", "sellingPoints": "0糖0脂 3秒即溶", "clientReqId": "opt-id" }` | `201` (or `200` on idempotent retry) `{ "ok": true, "generation": { "id": 1, "templateId": "xhs", "productName": "...", "outputCopy": "...", "adLawWarnings": [], "adLawNotice": null }, "usedToday": 1, "dailyQuota": 50 }` | `400` invalid input; `401` unauth; `429` `QUOTA_EXCEEDED` |
| `GET /api/admin/staff` | Admin | - | `200` `{ "ok": true, "staff": [{ "id": 2, "username": "xiaochen", "displayName": "...", "role": "staff", "active": true, "usedToday": 1, "dailyQuota": 50 }] }` | `401`/`403` |
| `POST /api/admin/staff` | Admin | `{ "username": "xiaoai", "displayName": "小艾" }` | `201` `{ "ok": true, "staffMember": { ... }, "tempPassword": "Zhou-..." }` | `400` invalid; `409` `DUPLICATE_USER` |
| `POST /api/admin/staff/:id/reset-password` | Admin | `{}` | `200` `{ "ok": true, "tempPassword": "Zhou-...", "revokedSessions": true }` | `404` not found |
| `POST /api/admin/staff/:id/toggle-active` | Admin | `{ "active": false }` | `200` `{ "ok": true, "active": false, "revokedSessions": true }` | `400`/`404` |
| `GET /api/admin/export` | Admin | - | `200` `{ "ok": true, "exportedAt": "...", "users": [...], "generations": [...] }` (excludes `salt_hex` & `password_hash`!) | `401`/`403` |

## 5. Mutation Idempotency & Edge Semantics
- **Empty Body Tolerance**: `POST` routes without required fields (`logout`, `reset-password`) accept both `{}` and empty body (`Content-Length: 0`).
- **Duplicate Click Quota Protection**: If `POST /api/generate` receives a `clientReqId` already recorded for `(user_id, client_req_id)`, it returns `200` with the cached `generation` **without deducting another quota unit**!
- **LAN Non-HTTPS Browser Safety**: Frontend must use a safe fallback when `crypto.randomUUID` is unavailable on plain HTTP LAN IPs.

## 6. Mandatory Auto-Injected NFR & Security Baseline
- [x] Zero hardcoded secrets in client or server code (`ultrasde.mjs security-scan` enforced).
- [x] Salted `scrypt` password storage + `timingSafeEqual` verification + SHA-256 hashed session tokens in DB + immediate session revocation on password reset or account freeze.
- [x] Parameterized SQLite statements, 16KB body cap (`413`), per-IP rate limiting (`429`), path-traversal-guarded static serving (`403`), and `textContent`-only XSS-safe frontend DOM rendering.
