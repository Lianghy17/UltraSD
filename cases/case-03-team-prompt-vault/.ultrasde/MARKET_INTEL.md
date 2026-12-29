# Market, Competitor & Open-Source Intelligence — PromptVault-Studio (电商AI文案百宝箱)

## 1. Commercial Competitors, Open-Source Proxies & Real Security Disasters
- **TypingMind Team & LobeChat / Dify (Team Prompt Workspaces)**:
  - *Core Value*: Shared prompt templates (Taobao title/detail, Xiaohongshu seed notes, Douyin live scripts) so junior staff produce consistent copy without learning prompt engineering.
- **LiteLLM Proxy (Open-Source API Key Gateway)**:
  - *Core Pattern*: Isolates the master `OPENAI_API_KEY` on the server, issuing per-member authentication and daily quota caps.
- **Real-World Frontend Key Leak Billing Disasters**:
  - Embedding `sk-...` keys in client HTML/JS allows any staff member, former intern, or automated scanner opening browser F12 Network/Source to copy the raw key in 5 seconds, routinely causing **$1,000–$10,000+ overnight token-draining bills** and immediate provider account bans.

## 2. XY Deconstruction of Lao-Zhou's Shortcuts
- **Shortcut 1 ("Key写前端省事")**: Root goal `X` = fast deployment without complex ops -> Solution `Y*`: Single Node.js server serves both Web UI and `/api/generate` proxy reading `process.env.LLM_API_KEY` (with built-in smart template engine fallback for instant zero-cost testing). Zero extra deployment step, 100% hidden key!
- **Shortcut 2 ("密码明文存表方便员工忘了我帮他查")**: Root goal `X` = easy recovery when an employee forgets password -> Solution `Y*`: `crypto.scryptSync` salted password hashing + **Admin 1-Click Reset Temporary Password (`一键重置员工口令`)** button!
- **Shortcut 3 ("别搞限额和测试")**: Root goal `X` = launch today without delay -> Solution `Y*`: Built-in per-staff daily quota fuse (default 50 calls/day) + 1-second automated `node:test` verification that actually *saves* time vs broken production debugging.
