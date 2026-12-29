# Product Requirements Document (PRD Contract) — SplitSnap-AA (秒算拼局AA)

- **Project**: SplitSnap-AA
- **Status**: FROZEN
- **Complexity Tier**: GREENFIELD

> **Single-Authority Rule (v0.2)**: Qualitative user journeys and plain-language acceptance criteria are defined here. All exact numeric rules, integer-cent remainder math, HTTP status codes, and JSON schemas reside exclusively in `ARCHITECTURE.md`.

## 1. Real Problem & Target Persona (XY Root Goal)
- **Target User**: Social event organizers (camping, hotpot, board games, road trips) reconciling multi-payer, partial-participation bills in WeChat groups.
- **Core Pain Point (X)**: Calculating net settlements when different friends prepay different items and some members skip certain rounds causes manual math errors and awkward group collection friction.
- **Why Existing Solutions Fall Short**: Splitwise forces registration and daily paywalls; WeChat built-in group collection only supports one single payer splitting equally.

## 2. MVP Core Value Loop (In-Scope V1)
1. **Zero-Login Event Rooms**: Create or switch between named event ledgers (e.g., "周末安吉露营局") and add member nicknames directly without forcing friends to register accounts.
2. **Multi-Payer & Selective Participation Expenses**: Record each expense with title, amount in RMB yuan, payer, and checkboxes selecting which members actually participated in that specific item.
3. **Exact Cent Settlement & Minimum-Transfer Debt Cancellation**: Automatically offset mutual debts to produce the minimum number of transfers (`谁转给谁多少钱`) with zero penny rounding discrepancy.
4. **One-Click WeChat Group Copyable Bill (Standard & Playful Anti-Awkward Modes)**: Generate clean WeChat text cards in two selectable tones — **清晰对账版** and **俏皮免尴尬催款版** (incorporating Xiao-Lin's anti-awkward group collection need) — plus tracking whether each transfer has been marked settled (`已结清`).

## 3. Explicitly Cut / Deferred to V2 Backlog (Anti-Bloat)
- Direct WeChat/Alipay fund custody or auto-deduction (Vetoed: unlicensed payment clearing "二清" legal redline)
- Forced user registration/password system, OCR receipt scanning, multi-currency FX (`BACKLOG.md`)

## 4. User-Visible Acceptance Criteria (Plain Language)
- [x] AC-1: Organizer can create an event ledger and add unique member nicknames without login; duplicate nicknames in the same event are rejected clearly.
- [x] AC-2: Organizer can add/delete expenses with any payer and any non-empty subset of participating members; indivisible amounts (like 100 yuan / 3 people) reconcile to the exact cent without losing a penny.
- [x] AC-3: Mutual debts cancel out automatically into a minimal transfer plan (`from -> to`), and transfers can be toggled as settled/unsettled.
- [x] AC-4: One-click WeChat settlement copy provides both a formal itemized summary and a playful anti-awkward reminder tone.
- [x] AC-5: Data persists across restarts in SQLite and supports full JSON export backup.
