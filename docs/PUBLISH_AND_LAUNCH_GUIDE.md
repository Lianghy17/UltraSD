# UltraSDE 开源发布、npm 上架与主流索引榜收录操作手册

> 仓库已全部绑定至你的 GitHub 账号 **`https://github.com/Lianghy17/UltraSDE`**，且经实测查询 **npm 顶级无前缀包名 `ultrasde` 当前未被占用**，可抢先注册！

---

## 一、 3 条命令完成 GitHub 公开与 npm 正式发布

### 1. 推送代码并将 GitHub 仓库设为 Public
当前远端 `Lianghy17/UltraSDE` 为 `PRIVATE` 空仓（注：若本机 `gh` 缺少 `workflow` 权限推送 `.github/workflows/*.yml`，先执行第一行刷一下授权即可）：
```bash
gh auth refresh -h github.com -s workflow
git push -u origin main
gh repo edit Lianghy17/UltraSDE --visibility public --accept-visibility-change-consequences
gh repo edit Lianghy17/UltraSDE --description "Principled AI Co-Founder & 10-Role Autonomous Software Engineering Studio Skill for Claude Code, Codex & Antigravity" --add-topic agent-skills,claude-code,codex,antigravity,multi-agent,sdlc,ai-cofounder
```
> **零等待福利**：只要仓库变成 Public，**即使还没发 npm**，全球用户已经能直接通过下面这行命令一键全局安装：
> ```bash
> npx github:Lianghy17/UltraSDE install --global --host all
> ```

### 2. 抢注并发布 npm 官方包 `ultrasde`
在本机终端登录你的 npm 账号并发布（仅首次需浏览器验证登录）：
```bash
npm login
npm publish --access public
```
*(后续发版只需在 GitHub Settings → Secrets → Actions 中配置 `NPM_TOKEN`，创建 GitHub Release 即可由 [`.github/workflows/publish-npm.yml`](../.github/workflows/publish-npm.yml) 自动带 Provenance 签名发布！)*

---

## 二、 主流 Agent Skills 索引榜一键收录清单

仓库转为 `Public` 后，按顺序提交以下 4 个高流量渠道即可获得持续自然安装量：

1. **Vercel `skills.sh` 全球技能索引（自动收录）**
   - 任何人在终端执行一次：
     ```bash
     npx skills add Lianghy17/UltraSDE
     ```
     `skills.sh` 即会自动索引 `Lianghy17/UltraSDE` 下的 `skills/ultrasde/SKILL.md` 并计入安装热榜！
2. **Claude Code 社区插件市场**
   - 仓库已内置标准 [`.claude-plugin/marketplace.json`](../.claude-plugin/marketplace.json)，用户可直接运行：
     ```text
     /plugin marketplace add Lianghy17/UltraSDE
     ```
   - 可向社区索引（如 `hesreallyhim/awesome-claude-code`、`anthropics/skills` 社区讨论区）提交以下一行简介：
     > `- [UltraSDE](https://github.com/Lianghy17/UltraSDE) - Single-entry Principled AI Co-Founder & 10-role autonomous SDLC studio with anti-sycophancy guardrails, deterministic contract/security gates, and an interactive HTML PMO cockpit.`
3. **Google Antigravity & OpenAI Codex 技能生态**
   - 仓库根目录已内置 [`plugin.json`](../plugin.json) 与 `skills/ultrasde/SKILL.md`，天然兼容 Antigravity 插件挂载与 Codex `.agents/skills` 自动发现。

---

## 三、 各平台开箱即用首发推广文案（配 [`assets/vs-comparison-demo.gif`](../assets/vs-comparison-demo.gif) 动图直接发）

### 1. Hacker News (`Show HN`)
- **Title**: `Show HN: UltraSDE – Anti-sycophantic AI Co-Founder and 10-role SDLC skill (Claude/Codex/Antigravity)`
- **Body**:
  > Coding cost dropped near zero, but opening 5 agent tabs makes the human a stressed manual router—while a single chat falls into sycophantic vibe-coding collapse.
  >
  > I built **UltraSDE** (`https://github.com/Lianghy17/UltraSDE`), a zero-dependency Agent Skill + deterministic gate CLI (`ultrasde.mjs`) that keeps you in **one single chat window** while acting as a principled AI Co-Founder (pushing back on feature bloat, scope creep, and hardcoded API keys) and orchestrating 10 isolated roles via frozen SSoT contracts and a visual HTML PMO cockpit.
  >
  > To harden it, I ran 3 rounds of Recursive Self-Improvement (RSI) using an offline, low-reasoning model (`Gemini Hydrogen Low` with zero web access) acting as a chaotic non-technical founder across 3 full-stack apps. All 3 apps + the RSI bug discoveries are in the repo. Feedback welcome!

### 2. V2EX / Linux.do / 知乎
- **标题**：`开源了 UltraSDE：拒绝 AI 无脑讨好！一个对话框驾驭“有骨气的 AI 联合创始人 + 10 角色严密研发工作室”（兼容 Claude Code / Codex / Antigravity）`
- **正文亮点**：直接贴上 [`assets/vs-comparison-demo.gif`](../assets/vs-comparison-demo.gif) 对比暴击动图，重点讲两个故事：① 为什么开多个窗口当“人肉路由器”必崩；② 我们怎么用“断网降智模型模拟奇葩小白老板”连跑 3 个真实全栈项目做 RSI 自我进化，把前端写密钥、明文存密码、中途插单二清资金池全拦下来的。

### 3. 小红书 / X (Twitter) 短视频脚本
- 全屏打开仓库内置的 [`assets/promo-60s-player.html`](../assets/promo-60s-player.html) 60 秒自动分镜播放器，直接录屏配音即可一键出片！
