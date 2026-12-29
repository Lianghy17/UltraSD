# System Architecture & Interface Contract — FocusPet-MVP

- **Project**: FocusPet-MVP
- **Status**: FROZEN

## 1. Tech Stack & Directory Ownership Boundaries
- **Runtime**: Node.js `>=22` (built-in `node:http`, `node:sqlite` `DatabaseSync`, `node:fs`, `node:path`, zero external npm dependencies required).
- **Backend Owned Paths (`be-dev`)**: `server/`, `package.json`
  - Entry module: `server/app.mjs` exporting `createApp({ dbPath })` (returns `{ server, db, close }`) AND `server/index.mjs` starting HTTP server on `process.env.PORT || 3010`, serving static files from `public/` + JSON REST `/api/*`.
- **Frontend Owned Paths (`fe-dev`)**: `public/` (`public/index.html`, `public/styles.css`, `public/app.js`)
- **QA Owned Paths (`qa-engineer`)**: `tests/`, `.ultrasde/reviews/QA_REPORT.md`
- **DevOps Owned Paths (`devops-release`)**: `scripts/`, `DEPLOY.md`

## 2. Data Model / SQLite Schema (`node:sqlite`)
```sql
CREATE TABLE IF NOT EXISTS habits (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  title TEXT NOT NULL,
  active INTEGER NOT NULL DEFAULT 1,
  completed_today INTEGER NOT NULL DEFAULT 0,
  last_completed_date TEXT,
  created_at TEXT NOT NULL
);

CREATE TABLE IF NOT EXISTS pet_state (
  id INTEGER PRIMARY KEY CHECK (id = 1),
  name TEXT NOT NULL DEFAULT '团子',
  energy INTEGER NOT NULL DEFAULT 60,
  mood INTEGER NOT NULL DEFAULT 75,
  sleeping INTEGER NOT NULL DEFAULT 0,
  total_focus_minutes INTEGER NOT NULL DEFAULT 0
);

CREATE TABLE IF NOT EXISTS lit_days (
  day_date TEXT PRIMARY KEY
);

CREATE TABLE IF NOT EXISTS focus_logs (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  habit_id INTEGER,
  minutes INTEGER NOT NULL,
  completed_at TEXT NOT NULL
);
```

## 3. Frozen REST API Contract (All JSON UTF-8)

### Shared State Snapshot Object (`DashboardPayload`)
Returned by `GET /api/state` (HTTP `200`):
```json
{
  "ok": true,
  "today": "2026-12-29",
  "dailyQuote": "慢慢来也没关系，今天只要完成一件小事就已经很棒啦！",
  "cumulativeLitDays": 1,
  "maxActiveHabits": 3,
  "pet": {
    "name": "团子",
    "energy": 60,
    "mood": 75,
    "status": "happy",
    "sleeping": false,
    "totalFocusMinutes": 25
  },
  "habits": [
    { "id": 1, "title": "喝一杯温水", "completedToday": false }
  ]
}
```
- `pet.status` derivation: if `sleeping === true` -> `"sleeping"`; else if `energy >= 60` -> `"happy"`; else `"calm"`.

### Endpoints
| Method & Path | Request JSON | Success Response | Error Response |
| :--- | :--- | :--- | :--- |
| `GET /api/health` | - | `200` `{ "ok": true }` | - |
| `GET /api/state` | - | `200` `DashboardPayload` | `500` `{ "ok": false, "error": "..." }` |
| `POST /api/habits` | `{ "title": "阅读10分钟" }` (trimmed, 1..60 chars) | `201` `{ "ok": true, "habit": { "id": 1, "title": "...", "completedToday": false }, "state": DashboardPayload }` | `400` invalid title; `409` `{ "ok": false, "code": "MAX_HABITS_REACHED", "error": "今日最多只定 3 件微习惯哦，先完成或归档一件再添加吧！" }` |
| `POST /api/habits/:id/toggle` | `{}` | `200` `{ "ok": true, "state": DashboardPayload }` (Checking `false -> true` adds +15 energy, +10 mood [max 100], sets `sleeping=0`, records `today` in `lit_days`) | `404` `{ "ok": false, "error": "未找到该习惯" }` |
| `DELETE /api/habits/:id` | - | `200` `{ "ok": true, "state": DashboardPayload }` (archives `active = 0`) | `404` `{ "ok": false, "error": "未找到该习惯" }` |
| `POST /api/focus/complete` | `{ "minutes": 25, "habitId": null }` (`minutes`: integer 1..180) | `200` `{ "ok": true, "state": DashboardPayload }` (+25 energy, +15 mood [max 100], `sleeping=0`, adds `minutes` to `total_focus_minutes`, records `today` in `lit_days`) | `400` `{ "ok": false, "error": "专注时长需在 1~180 分钟之间" }` |
| `POST /api/pet/sleep-sim` | `{}` (simulates 2-day absence for user reassurance preview) | `200` `{ "ok": true, "state": DashboardPayload }` (`sleeping=1`, `energy=25` — NEVER 0 or dead, `cumulativeLitDays` untouched!) | - |
| `POST /api/pet/wake` | `{}` (idempotent zero-penalty wake) | `200` `{ "ok": true, "state": DashboardPayload }` (`sleeping=0`, `energy = Math.max(energy, 40)`, `mood = Math.max(mood, 65)`) | - |
| `GET /api/export` | - | `200` JSON backup bundle `{ "ok": true, "exportedAt": "...", "data": ... }` | - |

## 4. Mandatory Auto-Injected NFR & Security Baseline
- [x] Zero hardcoded secrets; port/DB configurable via env (`PORT`, `DB_PATH`).
- [x] Parameterized SQLite prepared statements exclusively (zero SQL injection); frontend uses `textContent` / safe DOM creation (zero `innerHTML` XSS with user strings); request body capped at 16KB.
- [x] Basic per-IP in-memory rate limiting (e.g., 120 req/min) returning `429` JSON error to prevent local/deployed script abuse.
- [x] Path traversal guard when serving `public/` static files; JSON backup endpoint `/api/export` for data durability.
