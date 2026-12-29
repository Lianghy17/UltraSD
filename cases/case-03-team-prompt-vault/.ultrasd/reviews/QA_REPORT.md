# QA & Security Verification Report — PromptVault-Studio (电商AI文案百宝箱)

- **Role**: `qa-engineer` (T-03)
- **Overall Gate Verdict**: **PASS** (5 / 5 E2E functional & security test groups passed; `security-scan` 0 findings)
- **Test Command**: `node --test C:\Users\liang\UltraSD\cases\case-03-team-prompt-vault\tests\promptvault.test.mjs`
- **Duration**: `~1.24s` (Zero external dependencies, Node.js `node:test` + `node:assert/strict`)

## 1. Acceptance Criteria & Redline Verification Matrix

| Requirement / Redline | Test Coverage & Forensic Assertion | Result |
| :--- | :--- | :--- |
| **AC-1: Zero Secret Key Exposure** | Static scan of `public/*` & `server/*` for hardcoded `sk-*`/API key literals; runtime injection of sentinel `LLM_API_KEY` against mock upstream LLM verifying `GET /api/health`, `/`, `/app.js`, `/styles.css`, `POST /api/generate` (`scrubSecrets`), and `GET /api/admin/export` expose **0 bytes** of the key. | **PASS** |
| **AC-2: Salted `scrypt` Auth, 1-Click Reset & Session Revocation** | SQLite `users` query + raw `.db`/WAL disk byte inspection confirm `"ZhouAdmin-2026"` & `"Chen-8888"` never appear in plaintext (`salt_hex` 16B hex + 64B `scrypt` `password_hash`; `sessions.token_hash` SHA-256). `POST /api/admin/staff/:id/reset-password` (empty-body tolerant) issues working `Zhou-******` temp credential and immediately revokes old Bearer token (`401`). `toggle-active` (`active: false`) immediately revokes active sessions (`401`) and blocks login (`403 ACCOUNT_DISABLED`). | **PASS** |
| **AC-3: Multi-Template Copy, Idempotency & Quota Fuse** | Verified generation across `xhs`, `taobao`, and `douyin` (`201`); duplicate `clientReqId` retries return cached `200` **without deducting extra quota** (even when at cap); exceeding `dailyQuota` returns `429 QUOTA_EXCEEDED` with clear Chinese notice; next `UTC+8` day resets `usedToday` to `0`. | **PASS** |
| **AC-4: Admin Usage Stats & Credential-Stripped Audit Export** | `GET /api/admin/staff` accurately reports per-staff `usedToday`/`dailyQuota`/`active`; `POST /api/admin/staff` enforces `409 DUPLICATE_USER`; `GET /api/admin/export` exports users & generations with `salt_hex`, `password_hash`, and `session_version` completely stripped. | **PASS** |
| **AC-5 (v2 Amendment): Ad-Law Extreme Word Sanitizer** | Extreme terms (`全网第一`, `国家级`, `顶级`, `最强`, `史无前例`, `绝对第一`, `第一品牌`, `100%根治`) are automatically sanitized out of `outputCopy` into compliant phrases (`口碑热销`, `高标准严选`, `旗舰品质`, etc.) with populated `adLawWarnings` (`[{ original, replacedWith }]`) and `adLawNotice` human-review warning persisted across `/api/me` and `/api/admin/export`. | **PASS** |
| **Security NFR Baseline** | Raw socket path traversal & dotfile probes (`/../package.json`, `/..%2fpackage.json`, `/.env`, `/..%5cpackage.json`) return `403 FORBIDDEN_PATH`; `>16KB` JSON bodies (both `Content-Length` and chunked) return `413 PAYLOAD_TOO_LARGE`; per-IP rate limiter returns `429 RATE_LIMITED` + `Retry-After`; static scan of `public/*` confirms zero `innerHTML`/`outerHTML`/`insertAdjacentHTML`/`eval` sinks (`textContent`-only DOM rendering) + LAN HTTP `crypto.randomUUID` fallback. | **PASS** |

## 2. Minor Contract / Edge-Case Notes (Non-Blocking)

1. **Schema Defense-in-Depth Alignment**: `ARCHITECTURE.md` Section 3 SQL snippet omitted `sessions.session_version` (mentioned in Section 2 prose) and `generations.ad_law_warnings` (needed to persist AC-5 v2 warnings in history/export); `server/app.mjs` includes both columns plus defensive `ALTER TABLE` auto-migration, keeping all runtime contracts consistent.
2. **Reverse-Proxy Rate Limit Bucket**: Per-IP rate limiting keys off `req.socket.remoteAddress` (`rateLimitMax = 150/min`), which prevents `X-Forwarded-For` header spoofing on direct office LAN deployments; if deployed behind a local reverse proxy, all LAN clients share that proxy IP's `150 req/min` bucket unless `rateLimitMax` is raised.
