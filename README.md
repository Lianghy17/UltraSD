# UltraSD — Principled AI Co-Founder & Full-Lifecycle Product Studio Skill (`v1.0.0`)

> **外简内严 (Simple Outside, Rigorous Inside)**：一个跨智能体宿主（**Claude Code / OpenAI Codex / Google Antigravity**）通用的单入口研发编排 Skill。让认知或精力有限的个人用户**全程只需在一个主会话中对话**，由底层具备**抗瞎指挥与主动启发能力**的 AI 联合创始人动态调度 10 大专业研发角色，依托契约驱动（SSoT）与确定性门禁引擎交付商业级软件产品。

---

## 一、 核心架构（单入口 + 双闭环 + 三级抗瞎指挥护栏）

1. **交互控制面：单入口认知收敛 + 对外去黑话降维翻译**
   - 用户全程只与**唯一主控会话**沟通，无需手动创建/切换多会话或充当“人肉路由器”。
   - 内部智能体以严密工程契约交锋；面向用户一律转译为**大白话利弊对比 + 带 `(推荐)` 项的选择题**。
2. **治理灵魂：有原则的 AI 联合创始人（Anti-Sycophancy Co-Founder）**
   - **XY 问题意图穿透**：识破用户因背景有限提出的笨办法，主动提供高 ROI 平替方案。
   - **Tier 1（启发式重构与 MVP 裁剪）**：用真实竞品差评与开源方案拦住“全能大杂烩”幻想，将非核心功能收入 `.ultrasd/BACKLOG.md`。
   - **Tier 2（变更冲击波账单与屏障同步 `Disagree & Commit`）**：开发途中拍脑袋插单时，通过 `blast-radius` 自动核算受冲击的已完成/进行中任务；若用户知情后仍坚持，通过 `amend-contract` 屏障同步机制安全升级契约版本（防并发脑裂）并记录风险备忘录。
   - **Tier 3（安全、金融合规与工程底线一票否决）**：无条件拦截“密钥写死前端”、“密码明文落盘”、“无证资金池托管（二清）”、“跳过测试带病上线”等自杀式指令，自动提供零额外操作成本的安全平替，并由 `security-scan` 静态门禁兜底。
3. **双闭环生命周期引擎（[ultrasd.mjs](./skills/ultrasd/scripts/ultrasd.mjs)）**
   - **左环（Discovery — 做正确的事）**：`market-intel` 竞品/开源雷达 → `pm` + `red-team` 红蓝军评审 → `ux-prototyper` 可交互 HTML 原型前置确认 → 单一数值权威契约冻结。
   - **右环（Delivery — 把事做正确）**：冲突路径锁隔离 → `be-dev` / `fe-dev` 并发实现 → `qa-engineer` 独立测试与安全扫描 → `pmo` 标准化态势看盘与双粒度人工验收（全局验收 + `rework` 局部细节打回返工 + `NANO` 极速微改直通车）。

---

## 二、 快速安装（跨平台一键部署）

环境要求：`Node.js >= 18`（零第三方 npm 依赖）。

```bash
# 1. 安装到指定工作区（同时生成 .agents/skills/ultrasd 与 .claude/skills/ultrasd）
node skills/ultrasd/scripts/install.mjs --target /path/to/your-project

# 2. 或全局安装到本机 Claude Code (~/.claude/skills)、Codex (~/.codex/skills) 与 Antigravity (~/.gemini/config/skills)
node skills/ultrasd/scripts/install.mjs --global --host all
```

---

## 三、 核心目录结构

- [skills/ultrasd/SKILL.md](./skills/ultrasd/SKILL.md) — 主控会话（AI 联合创始人）核心激活与编排宪章
- [skills/ultrasd/scripts/ultrasd.mjs](./skills/ultrasd/scripts/ultrasd.mjs) — 零依赖状态机、契约静态检查、冲击波核算、安全红线扫描与 PMO 看板 CLI
- [skills/ultrasd/scripts/install.mjs](./skills/ultrasd/scripts/install.mjs) — Claude Code / Codex / Antigravity 跨平台安装器
- [skills/ultrasd/references/cofounder-governance.md](./skills/ultrasd/references/cofounder-governance.md) — XY 解构、三级抗瞎指挥护栏与去黑话翻译表
- [skills/ultrasd/references/roles-and-sdlc.md](./skills/ultrasd/references/roles-and-sdlc.md) — 10 大动态角色职责边界、NFR 安全自动兜底与 DoR/DoD 门禁
- [skills/ultrasd/references/host-adapters.md](./skills/ultrasd/references/host-adapters.md) — 跨宿主子代理派发与工作区物理隔离适配指南
- [docs/RSI_EVOLUTION_REPORT.md](./docs/RSI_EVOLUTION_REPORT.md) — 3 轮真实软件开发案例（配合无联网 `Gemini Hydrogen (Low)` 模拟用户）的 RSI 递归自我改进全记录
- [tests/ultrasd-cli.test.mjs](./tests/ultrasd-cli.test.mjs) — 状态机与门禁引擎自动化回归测试套件

---

## 四、 3 个真实 RSI 实战交付案例（均可独立启动运行与测试）

| 案例目录 | 模拟用户特征 (`Gemini Hydrogen Low`, 0 联网) | 核心博弈与测试场景 | 自动化测试状态 |
| :--- | :--- | :--- | :--- |
| [cases/case-01-focus-habit](./cases/case-01-focus-habit) (`暖星专注宠`) | 拖延症创业小白“阿强”，妄想把习惯打卡、饿死宠物、商城、区块链发币全塞进 V1 | **Tier 1 MVP 裁剪** + 防弃坑心理学重构（断签打瞌睡不饿死、累计点亮不归零）+ 原型前置门禁 | `12 / 12 PASS` |
| [cases/case-02-split-ledger](./cases/case-02-split-ledger) (`秒算拼局 AA`) | 露营主理人“小琳”，开发到一半拍脑袋要求插单“平台收款托管自动扣款 + 二手装备闲置商城”，验收时挑剔群收款细节 | **Tier 3 金融二清红线否决** + **Tier 2 冲击波账单拦截** + **`RW-01` 局部细节打回返工与增量 QA** | `6 / 6 PASS` |
| [cases/case-03-team-prompt-vault](./cases/case-03-team-prompt-vault) (`老周电商 AI 文案百宝箱`) | 急躁小老板“老周”，要求把付费 API Key 写死前端网页、员工密码明文存表、跳过限额与测试，中途强硬要求加新广告法违禁词清洗，最后顺手改店招名 | **Tier 3 密钥/明文密码红线拦截** + **老板一键重置口令 XY 平替** + **屏障同步 `Disagree & Commit` 契约 v2** + **`NANO` 极速微改** | `5 / 5 PASS` |
