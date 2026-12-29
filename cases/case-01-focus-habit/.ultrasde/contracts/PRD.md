# Product Requirements Document (PRD Contract) — FocusPet-MVP (暖星专注宠)

- **Project**: FocusPet-MVP
- **Status**: FROZEN
- **Complexity Tier**: GREENFIELD

## 1. Real Problem & Target Persona (XY Root Goal)
- **Target User**: Chronic procrastinators / non-technical creators easily overwhelmed by heavy productivity apps.
- **Core Pain Point (X)**: Traditional habit apps trigger cognitive overload (too many tasks/menus) and abandonment guilt (punishing missed days by killing pets or resetting streaks to zero).
- **Why Existing Solutions Fall Short**: Habitica suffers from RPG feature bloat & punishment spirals; Forest lacks daily micro-habit closure.

## 2. MVP Core Value Loop (In-Scope V1)
1. **Rule-of-3 Daily Micro-Habits**: Users can maintain **at most 3 active daily habits** at a time. Adding a 4th active habit returns a gentle anti-overwhelm prompt (users can archive/delete an old habit to make room).
2. **Check-in & Cumulative Warm Days (Non-Resetting Achievement)**:
   - Checking off a habit grants `+15` Pet Energy and `+10` Mood (capped at 100), waking the pet immediately if sleeping.
   - Displays **累计点亮天数 (Cumulative Lit Days)** — unlike fragile streaks, missing a day **never resets progress to 0**, preserving achievement without anxiety, plus a **每日暖心打气语 (Daily Warm Cheer Quote)**.
3. **25-Minute Focus Pomodoro Cabin**:
   - Users can start/complete a focus session (supports custom duration in minutes, default 25, minimum 1 minute for quick testing) linked optionally to an active habit, granting `+25` Pet Energy and `+15` Mood and logging total focused minutes.
4. **Gentle Companion Pet ("团子")**:
   - States: `happy` (energy >= 60), `calm` (energy 20..59), `sleeping` (if simulated missed day / energy < 20). Never `dead`! Includes a 1-click **温柔摸摸唤醒 (Gentle Wake)** action (`POST /api/pet/wake`) restoring pet from `sleeping` to `calm` (energy at least 30) with zero penalty.

## 3. Explicitly Cut / Deferred to V2 Backlog (Anti-Bloat)
- Web3 / Crypto Token rewards (Vetoed: compliance & Ponzi death-spiral risk)
- Physical Points Mall (Vetoed: capital/supply-chain mismatch)
- Friend Social Rooms & Virtual Pet Wardrobe (`BACKLOG.md` V2-1, V2-2)

## 4. User-Visible Acceptance Criteria (Plain Language)
- [x] AC-1: User can add up to 3 active micro-habits; attempting a 4th active habit is gently blocked with a clear Chinese explanation.
- [x] AC-2: Completing a habit or a focus session feeds "团子", updates energy/mood & today's focus stats, and increments/updates cumulative lit days (`累计点亮天数`) without ever resetting to zero on missed days.
- [x] AC-3: Header displays a warm daily encouraging quote (`每日打气语`) and cumulative lit days badge.
- [x] AC-4: Pet never starves to death; even if put into `sleeping` state (missed days), 1-click gentle wake (`温柔唤醒`) brings it right back with zero penalty.
- [x] AC-5: All data persists reliably across server restarts via local SQLite database, with exportable JSON backup (`GET /api/export`).
