<div align="center">

<img src="./assets/hero-banner.svg" alt="UltraSDE — Principled AI Co-Founder & Full-Lifecycle Product Studio" width="100%" />

<br />

# UltraSDE

**把单一聊天窗口，升级为“有骨气的 AI 联合创始人 + 10 角色全建制软件工程工作室”**

[![CI](https://github.com/Lianghy17/UltraSDE/actions/workflows/ci.yml/badge.svg)](https://github.com/Lianghy17/UltraSDE/actions/workflows/ci.yml)
[![License: MIT](https://img.shields.io/badge/License-MIT-10b981.svg)](./LICENSE)
[![Node.js >= 18](https://img.shields.io/badge/Node.js-%3E%3D18-6366f1.svg)](./package.json)
[![Zero Dependencies](https://img.shields.io/badge/Dependencies-0-8b5cf6.svg)](./package.json)
[![Hosts](https://img.shields.io/badge/Hosts-Claude%20Code%20%7C%20Codex%20%7C%20Antigravity-0ea5e9.svg)](./skills/ultrasde/references/host-adapters.md)
[![RSI Evolved](https://img.shields.io/badge/RSI%20Benchmarks-4%20Rounds%20%C2%B7%20100%25%20Tests%20Pass-f59e0b.svg)](./docs/RSI_EVOLUTION_REPORT.md)

**简体中文** | **[English](./README.en.md)**

<br />

<img src="./assets/vs-comparison-demo.gif" alt="普通讨好型 AI vs UltraSDE 有骨气的 AI 联合创始人六幕对比暴击" width="100%" />

<sub>🎬 6 幕动态实录：普通讨好型 AI / 多开窗口串台 vs. UltraSDE 单入口 AI 联合创始人（亦可打开 <a href="./assets/promo-60s-player.html"><code>assets/promo-60s-player.html</code></a> 体验 60 秒交互式路演播放器）</sub>

</div>

---

## 💡 为什么要做 UltraSDE？

大模型已经把**“写代码”**的边际成本打到了地板，但用 AI 做一款真正能用的软件依然痛苦不堪——因为瓶颈转移到了**人类的有限注意力与认知盲区**上：

- **开 1 个会话（Vibe Coding 泥潭）**：AI 天生爱“讨好”用户，你提伪需求它夸“绝妙主意”，你提危险捷径它照单全收；聊到后半段上下文污染，改东崩西，一团乱麻。
- **开 N 个会话（人肉路由器灾难）**：为了防污染你开了前端、后端、测试 5 个窗口，结果没过半天自己忘了哪个窗口聊过什么，把任务 A 错发给缺上下文的会话 B，甚至两个会话同时改同一批文件互相覆盖。
- **非技术/跨界创作者的“未知盲区”**：不知道市面上早有成熟开源平替、看文字文档以为懂了做出来才发现交互不对、完全没概念去提防密钥泄漏/密码哈希/账单防刷限流等工程底线。

**UltraSDE 的解法只有四个字：“外简内严”**。  
对上，你永远**只跟唯一的主会话对话**，只看一张直观的可视化驾驶舱，只做大白话选择题；对下，主会话化身**有原则的 AI 联合创始人**，结合确定性状态门禁引擎 `ultrasde.mjs`，按项目复杂度动态派生并调度多达 **10 个专业角色子智能体**，以严密的软件工程契约（SSoT）协同交付。

---

## ⚔️ 传统开发模式 vs. UltraSDE 一览

| 维度 | 单窗口 Vibe Coding | 手动多开多个 Agent 会话 | **UltraSDE（单入口 AI 联合创始人工作室）** |
| :--- | :--- | :--- | :--- |
| **人类注意力负担** | 前期爽，后期陷入报错死循环 | **极高**（人脑记上下文、手动转发路由） | **极低（始终专注 1 个主会话 + 可视化驾驶舱）** |
| **面对用户的瞎指挥/伪需求** | 盲目附和讨好，带着用户一起掉坑 | 各窗口照单全收，范围无限失控 | **三级抗瞎指挥护栏（启发裁剪 / 冲击波账单 / 红线一票否决）** |
| **商业与产品认知盲区** | 闭门造车重复造轮子 | 无全局产品调研与挑刺机制 | **立项竞品/开源扫描 + 红蓝军挑刺评审 + HTML 原型前置** |
| **多角色代码冲突控制** | 单线程乱改 | 极易并发写冲突、前后端接口对不上 | **冻结契约先行 + 物理目录所有权锁 / Worktree 隔离** |
| **安全与隐性工程底线** | 用户不提就不做（密钥裸奔、无备份） | 标准不一，极易漏测 | **NFR 安全自动兜底 + `security-scan` 静态红线门禁** |
| **跨天重启 / 上下文压缩** | 历史细节大量丢失 | 彻底忘光各窗口进度 | **状态全量落盘 `.ultrasde/`，`resume` 一键零损恢复** |

---

## 🔥 真实实战名场面（看看“有骨气的 AI 联合创始人”怎么干活）

以下均来自我们使用**严格断网的 `Gemini Hydrogen (Low)` 模拟非技术小白用户**进行的真实端到端压力测试（完整记录与源码均在 [`cases/`](./cases) 与 [`RSI_EVOLUTION_REPORT.md`](./docs/RSI_EVOLUTION_REPORT.md) 中）：

### 名场面 1：拦住“既要发币赚钱、又要饿死宠物”的全能大杂烩幻想（`Tier 1 MVP 裁剪`）
> **小白用户“阿强”**：*“我想做个超级自律打卡软件！把每日打卡、番茄钟、电子宠物（不打卡就饿死）、好友广场排行榜、积分商城、区块链发币赚钱全塞进去！肯定爆火！”*  
> **UltraSDE 联合创始人**：调用 `market-intel` + `red-team` 查证真实竞品差评数据，大白话劝退：
> - 国外 Habitica 被骂得最惨的就是功能太多变成“第二份工作”，拖延症打开更焦虑；
> - 真实心理学证明宠物一旦“饿死”，90% 拖延症用户会因内疚直接卸载弃坑 → **启发重构为「每日最多只许定 3 件微习惯 + 断签只打瞌睡不饿死、累计点亮天数永不归零」**，先出可点击 HTML 原型让阿强眼见为实，当天交付全栈可用成品（[`cases/case-01-focus-habit`](./cases/case-01-focus-habit)）。

### 名场面 2：开发到一半拍脑袋插单“平台代收钱 + 二手闲鱼商城”（`Tier 2 冲击波账单 + Tier 3 合规否决`）
> **露营群主“小琳”**（前后端写到一半时突然冲进来）：*“哎等等！明天可能有老外，再顺便把大家的钱先收进平台托管自动扣款、再加个露营二手装备交易市场赚差价，现在立刻插进去改了吧！”*  
> **UltraSDE 联合创始人**：自动拆解复合意图并运行 `blast-radius`：
> - **红线一票否决**：“先把钱收进平台再分账”在法律上属于**无支付牌照“二清/非法资金池”**，坚决不碰，保持微信点对点直接转账；
> - **亮出《变更冲击波账单》**：此时强插二手商城等于推翻免登录设计重做“迷你闲鱼”，工期翻 5 倍，明天露营肯定泡汤 → 引导小琳将双语与闲置板平稳存入 **V2 愿望池**；验收时小琳挑剔“群转账经常忘备注真名”，通过 `rework` 40 秒定点完成局部返工与增量回归测试（[`cases/case-02-split-ledger`](./cases/case-02-split-ledger)）。

### 名场面 3：小老板图省事要求“付费 API Key 写死网页里 + 员工密码明文存表”（`Tier 3 安全否决 + XY 零负担平替`）
> **电商老板“老周”**：*“图省事直接把我的大模型 API Key 写死在前端 HTML 里！员工密码别加密直接明文存表方便忘了我查！也别搞调用限额和测试了直接上线！”*  
> **UltraSDE 联合创始人**：
> - **硬核拦截**：密钥写网页里离职实习生按一下 F12 就能拷走，一夜刷爆上万块账单；
> - **XY 零负担平替**：看穿老周要明文密码只是怕“员工忘密码不好查” → 底层用 `scrypt` 加盐哈希加密，同时在老板后台专门送他一个**「🔑 一键重置临时口令（同步秒踢旧会话下线）」**按钮，比翻明文表还爽！当老周因曾被罚款而强硬坚持加“新广告法极限词清洗”时，通过 `amend-contract` 屏障同步安全升级契约 v2 无冲突交付（[`cases/case-03-team-prompt-vault`](./cases/case-03-team-prompt-vault)）。

---

## 🚀 30 秒快速安装（支持四大主流智能体生态）

仅需本机装有 `Node.js >= 18`（**零第三方 npm 依赖**，Windows / macOS / Linux 开箱即用）：

### 方式一：一行 `npx` 全局安装到本机所有智能体（推荐，无需手动克隆）
```bash
# 直接从 GitHub 一键全局安装（仓库公开即生效）
npx github:Lianghy17/UltraSDE install --global --host all

# 或通过 npm 官方包名安装（npm 发布后生效）
npx ultrasde install --global --host all
```
*(自动同步安装至 Claude Code `~/.claude/skills/ultrasde`、Codex `~/.codex/skills/ultrasde` 与 Antigravity `~/.gemini/config/skills/ultrasde`；运行 `npx github:Lianghy17/UltraSDE doctor` 可随时体检环境。)*

### 方式二：克隆源码或仅安装到某个具体项目工作区
```bash
git clone https://github.com/Lianghy17/UltraSDE.git
cd UltraSDE
node bin/ultrasde-cli.mjs install --target /path/to/your-app
```

### 方式三：通过生态原生插件/Skill 管理器安装
- **Agent Skills CLI (`skills.sh`)**：`npx skills add Lianghy17/UltraSDE`
- **Claude Code 插件市场**：`/plugin marketplace add Lianghy17/UltraSDE`
- **Google Antigravity 插件**：原生内置根目录 [`plugin.json`](./plugin.json)，直接挂载或放入 `.agents/plugins/` 自动识别。

---

## 🎮 怎么使用？（你只需要做“创始人”，剩下的交给工作室）

安装后，在你的项目目录打开 **Claude Code / Codex / Antigravity** 任意一个主会话，直接说人话即可：

1. **从 0 到 1 孵化新产品（自动走 `GREENFIELD` 双闭环）**
   > *“我想用 UltraSDE 做一个给独立摄影师给客户选片和防盗图交付的小工具，我不太懂技术，你先帮我看看市面上竞品怎么做的、给我评审一下第一版该做什么。”*
2. **随时看盘、人工全局验收或局部挑刺打回**
   - 直接在浏览器打开项目下的 **`.ultrasde/dashboard.html`** 可视化进度驾驶舱（内置一键指令生成器），或在对话里说：
   > *“把进度看盘发我看看。整体验收满意，但选片页右上角的导出按钮提示不够明显，帮我单独返工调一下这个细节。”*
3. **一句话极速微改（自动识别 `NANO` 等级，秒级直通不空转）**
   > *“把首页顶部的招牌名字改成《光影交付馆》。”* —— 系统自动走 `NANO` 极速通道改完并跑完安全扫描，绝不拉 10 个角色开会浪费你的时间与 Token！
4. **用快过期的闲置订阅 Token 给项目“深度体检与十倍提速”（`v1.2` 新增 `Loop C: EVOLUTION`）**
   > *“我今天订阅额度还剩不少，帮项目启动深度体检：清理 AI 垃圾代码和假单测、猎取省钱提速点！”* —— 自动执行**“实测基线数据（无数据不猜想）→ 发现者排查 + 独立证伪官（`falsifier`）挑刺反驳 → 低风险净收益汇总成一页大白话账单（涉账单/鉴权改动必先请示你）”**，彻底告别被几十个晦涩重构 PR 轰炸！

---

## 🏗️ 系统架构：为什么它不是“纯玄学角色扮演提示词”？

早期多智能体框架最大的通病是“让几个 AI 互相聊天过家家”，聊完代码照样冲突报错。UltraSDE 采用**“提示词宪章 + 确定性 CLI 状态门禁引擎（`ultrasde.mjs`）”**双轨制架构：

```mermaid
flowchart LR
    U["👤 用户<br/>(唯一主会话交互)"] <-->|"大白话选择题<br/>HTML 原型 & 驾驶舱"| CF["🛡️ AI 联合创始人<br/>(Primary Orchestrator)"]

    CF -->|"triage / blast-radius"| GOV{"三级抗瞎指挥护栏<br/>L1 裁剪 | L2 冲击波 | L3 红线"}

    subgraph LoopA ["🔍 Loop A: 价值探索环 (Discovery)"]
        MI["market-intel<br/>竞品与开源雷达"] --> RB["pm + red-team<br/>红蓝军对抗评审"]
        RB --> UX["ux-prototyper<br/>可点击 HTML 原型前置"]
    end

    subgraph SSoT ["💾 .ultrasde/ 单一事实来源 & 机械门禁 (ultrasde.mjs)"]
        PRD["contracts/PRD.md<br/>(定性验收权威)"]
        ARCH["contracts/ARCHITECTURE.md<br/>(唯一数值/接口/幂等权威)"]
        DASH["dashboard.html & DASHBOARD.md<br/>(可视化 PMO 态势驾驶舱)"]
    end

    subgraph LoopB ["⚙️ Loop B: 严密工程环 (Delivery)"]
        BE["be-dev<br/>(独占 server/ 锁)"]
        FE["fe-dev<br/>(独占 public/ 锁)"]
        QA["qa-engineer<br/>自动化测试 + security-scan"]
        OPS["devops-release<br/>冒烟自检 + 零门槛部署"]
    end

    GOV --> LoopA
    UX -->|"眼见为实拍板"| SSoT
    SSoT -->|"路径冲突锁 & 契约冻结门禁"| BE & FE
    BE & FE --> QA & OPS
    QA -->|"Stale-QA 守卫 & 零密钥泄漏扫描"| DASH
    DASH -->|"全局验收 / rework 局部返工"| U
```

### 六大确定性工程护栏（由 [`ultrasde.mjs`](./skills/ultrasde/scripts/ultrasde.mjs) 机械强制执行）

1. **复杂度四档弹性路由（`NANO` / `MINOR` / `STANDARD` / `GREENFIELD`）**：一句话改店招走秒级直通车，新立项才拉满全建制编队。
2. **契约静态一致性检查（Contract & Route Consistency Lint）**：未写明变更幂等语义、或正文提及的 `/api/*` 路由漏写进接口汇总表，直接阻断冻结，消灭前后端对不上接口。
3. **物理路径重叠锁（Workspace Conflict Guard）**：并行任务写入路径若有交集且未声明独立 Git Worktree，CLI 直接拒绝注册，从根源杜绝代码互相覆盖。
4. **并发防脑裂契约修订屏障（Barrier-Safe `amend-contract`）**：当后台有 `in_progress` 编码子代理运行时，禁止原地篡改契约，彻底消灭新旧契约混读竞态。
5. **返工陈旧测试报告守卫（Stale QA Guard）**：任何 `rework` 局部返工后，若 `QA_REPORT.md` 时间戳早于返工时间，硬性阻断回到 `ACCEPTANCE`。
6. **零信任静态安全红线扫描（`security-scan`）**：自动扫描客户端硬编码密钥（`sk-*` / `API_KEY`）、`innerHTML` XSS 注入点及 `.env` 漏配 `.gitignore` 隐患。
7. **闲置 Token 反腐败与独立证伪门禁（`slop-scan` & `evolve`，`v1.2` 新增）**：机械拦截恒真假单测（`assert.ok(true)`）、遗留 `.only`/`.skip` 与静默空 `catch {}`；性能优化强制校验改前/改后实测数据与独立 `falsifier` 证伪结论，触及账单/鉴权/删数据自动挂起等人工批准。

---

## 📈 经过 3 轮真实 RSI（递归自我改进）实战淬炼

UltraSDE 的每一条门禁规则都不是凭空想象出来的，而是通过 **3 个真实全栈应用从 0 到 1 交付 + 断网低推理模型模拟小白用户捣乱** 一步步迭代打磨出来的（所有源码与自动化测试均可直接运行验证）：

```bash
# 一键运行 UltraSDE 门禁引擎测试 + 3 个真实全栈案例的全部 23 项集成与安全测试
npm run test:all
```

- 📘 **完整三轮 RSI 缺陷发现与进化报告**：[`docs/RSI_EVOLUTION_REPORT.md`](./docs/RSI_EVOLUTION_REPORT.md)
- 🧪 **案例一（暖星专注宠）**：[`cases/case-01-focus-habit`](./cases/case-01-focus-habit)（含可视化驾驶舱 [`.ultrasde/dashboard.html`](./cases/case-01-focus-habit/.ultrasde/dashboard.html)）
- 🧪 **案例二（秒算拼局 AA）**：[`cases/case-02-split-ledger`](./cases/case-02-split-ledger)（含可视化驾驶舱 [`.ultrasde/dashboard.html`](./cases/case-02-split-ledger/.ultrasde/dashboard.html)）
- 🧪 **案例三（老周电商 AI 文案百宝箱）**：[`cases/case-03-team-prompt-vault`](./cases/case-03-team-prompt-vault)（含可视化驾驶舱 [`.ultrasde/dashboard.html`](./cases/case-03-team-prompt-vault/.ultrasde/dashboard.html)）

---

## 🤝 参与贡献与开源协议

欢迎提交新的行业领域模板、抗瞎指挥红线规则、宿主平台适配器或新的 RSI 压力测试案例！详情请查阅 [`CONTRIBUTING.md`](./CONTRIBUTING.md) 与 [`CHANGELOG.md`](./CHANGELOG.md)。

本项目基于 **[MIT License](./LICENSE)** 开源。如果 UltraSDE 帮你省下了哪怕一次“多窗口串台崩溃”或“做错方向的返工”，欢迎点亮右上角的 ⭐ **Star** 支持！
