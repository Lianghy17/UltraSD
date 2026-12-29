# Product Requirements Document (PRD Contract) — PromptVault-Studio (电商AI文案百宝箱)

- **Project**: PromptVault-Studio
- **Status**: FROZEN
- **Complexity Tier**: GREENFIELD

> **Single-Authority Rule (v0.3)**: Qualitative user journeys and plain-language acceptance criteria live here. All exact cryptographic parameters, quota constants, HTTP status codes, and JSON field schemas reside exclusively in `ARCHITECTURE.md`.

## 1. Real Problem & Target Persona (XY Root Goal)
- **Target User**: Small e-commerce agency owner ("老周") and his 6 copywriting staff generating Taobao, Xiaohongshu, and Douyin marketing copy.
- **Core Pain Point (X)**: Staff need standardized, high-converting prompt templates backed by a shared paid LLM account without leaking the owner's master API key, exposing plaintext passwords, or risking runaway token bills.

## 2. MVP Core Value Loop (In-Scope V1)
1. **Server-Vaulted API Key Proxy & Built-in E-Commerce Copy Engine**: Master `LLM_API_KEY` stays strictly in server environment memory (never sent to browser); includes an instant built-in smart e-commerce template generator when running offline without an external key.
2. **Salted-Hash Staff Login & Boss 1-Click Password Reset**: Passwords are stored exclusively as salted `scrypt` hashes. Admin ("老周") can create staff accounts, view daily usage, freeze/unfreeze departing staff, and click **一键重置临时口令** (which immediately invalidates old sessions for that user and issues a fresh copyable temporary credential).
3. **3 High-Converting E-Commerce Templates & Copy History**: Staff log in, pick a template (`小红书种草笔记`, `淘宝高转化标题卖点`, `抖音30秒口播脚本`), enter product name & selling points, generate ready-to-copy marketing copy, and view their recent generation history.
4. **Per-Staff Daily Quota Circuit Breaker**: Automatically enforces a daily generation limit per staff member so accidental loops or shared accounts cannot drain the studio's API balance.

## 3. Explicitly Cut / Deferred to V2 Backlog (Anti-Bloat)
- Frontend hardcoded API keys, plaintext password tables, unthrottled public access (Hard Vetoed under Tier-3 Security Redlines).
- Multi-department RBAC hierarchy & external billing webhook sync (`BACKLOG.md`).

## 4. User-Visible Acceptance Criteria (Plain Language)
- [x] AC-1: Master API key never appears anywhere in client HTML/JS or API responses (`security-scan` 100% clean).
- [x] AC-2: Passwords are stored only as salted `scrypt` hashes in SQLite (zero plaintext passwords on disk); admin 1-click reset issues a working new temporary password and immediately invalidates old sessions of that staff member.
- [x] AC-3: Staff can generate copy across all 3 e-commerce templates with duplicate-click idempotency protection, and hitting the daily quota fuse cleanly blocks further calls with a clear Chinese message.
- [x] AC-4: Admin dashboard shows all staff daily usage counters, allows freezing/unfreezing an account (immediately blocking access), and supports JSON audit/history export.
- [x] AC-5 (Disagree & Commit v2 Amendment): Generating copy automatically detects and replaces common Ad-Law extreme words (e.g., `全网第一`, `国家级`, `顶级`, `最强`, `史无前例`, `绝对第一`) with compliant expressions and surfaces a prominent yellow warning banner reminding staff that machine replacement does not replace final human compliance review.
