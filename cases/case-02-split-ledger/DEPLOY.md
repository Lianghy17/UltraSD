# SplitSnap-AA（秒算拼局 AA）部署与运维指南

**SplitSnap-AA** 基于 **Node.js 22+ 原生模块**（`node:http` + `node:sqlite`）构建，**零第三方 npm 依赖**，开箱即用、重启不丢账。

---

## 1. 本地一键启动（默认端口 `3020`）

### 环境要求
- **Node.js `>= 22.0.0`**（无需安装任何外部数据库，无需执行 `npm install`）

### 启动与自检
```bash
# 1. 上线前冒烟自检（自动使用临时库验证 /api/health、首页与 /api/events，输出 "SplitSnap READY"）
node scripts/smoke.mjs

# 2. 启动服务（默认监听 3020 端口，SQLite 自动落盘至 ./data/splitsnap.sqlite）
npm start
```

浏览器打开 **http://localhost:3020** 即可开始创建拼局记账。

### 可选环境变量
| 变量名 | 默认值 | 说明 |
| :--- | :--- | :--- |
| `PORT` | `3020` | HTTP 监听端口 |
| `DB_PATH` | `./data/splitsnap.sqlite` | SQLite 账本数据库文件路径 |

---

## 2. 露营/聚会现场：手机局域网免流量共享小贴士 🏕️

在户外营地、火锅店或桌游房现场，**无需购买云服务器**，只需用随身笔记本就能让露营群好友直接用手机打开共同记账：

1. **连入同一网络**：让运行 SplitSnap-AA 的电脑与大家的手机连接**同一个 Wi-Fi**（户外营地无路由器时，直接连**同一个人的手机个人热点**即可）。
2. **查看电脑局域网 IP**：
   - **Windows (PowerShell)**：运行 `ipconfig`，找到当前无线网卡的 `IPv4 地址`（如 `192.168.1.25` 或手机热点 `172.20.10.3`）。
   - **macOS / Linux**：运行 `ipconfig getifaddr en0` 或 `hostname -I`。
3. **发到微信露营群**：将地址 `http://<你的电脑局域网IP>:3020`（例如 `http://172.20.10.3:3020`）发进微信群，朋友们点开即可免登录添加消费、实时查看最优转账方案，并支持局域网下**一键复制微信清账文案**。
4. **连不上时的小排查**：
   - Windows 首次启动 Node.js 弹出防火墙提示时，请勾选允许访问（或在系统防火墙放行 `TCP 3020` 入站端口）。
   - 公共商场/酒店 Wi-Fi 可能开启「AP 隔离」阻止设备互访，此时改连**手机个人热点**即可秒通。

---

## 3. 账本持久化与 JSON 备份导出 📥

- **网页端一键备份**：点击页面右上角 **「📥 导出账本备份」** 按钮，浏览器会自动下载 `splitsnap-event-<ID>.json`，包含该拼局的成员、每一笔分摊明细、净额转账方案与微信文案快照。
- **命令行 / API 定时导出**：
  ```bash
  # macOS / Linux
  curl -fsSL http://localhost:3020/api/events/1/export -o splitsnap-event-1.json
  ```
  ```powershell
  # Windows PowerShell
  Invoke-RestMethod http://localhost:3020/api/events/1/export | ConvertTo-Json -Depth 10 | Out-File -Encoding utf8 splitsnap-event-1.json
  ```
- **全量数据库冷备**：停止服务后直接备份 `./data/splitsnap.sqlite` 文件，即可完整迁移全部历史拼局。

---

## 4. Docker 与云服务器长效部署 ☁️

若希望拥有固定的公网链接（随时在微信群点开记账，无需连接同一热点），推荐部署至任意轻量云服务器（1核1G 绰绰有余）或容器平台（Fly.io / Railway / Render）。

### 最小化 `Dockerfile` 示例
在项目根目录保存以下 `Dockerfile`（也可直接用命令行传入构建）：

```dockerfile
FROM node:22-alpine
WORKDIR /app
COPY package.json ./
COPY server ./server
COPY public ./public
COPY scripts ./scripts
ENV PORT=3020
ENV DB_PATH=/app/data/splitsnap.sqlite
VOLUME ["/app/data"]
EXPOSE 3020
HEALTHCHECK --interval=30s --timeout=3s --start-period=5s \
  CMD wget -qO- http://127.0.0.1:3020/api/health || exit 1
CMD ["node", "server/index.mjs"]
```

### 构建与持久化运行
```bash
# 构建镜像
docker build -t splitsnap-aa .

# 启动容器并挂载命名数据卷 splitsnap-data（升级或重启容器均不丢账）
docker run -d \
  --name splitsnap \
  --restart unless-stopped \
  -p 3020:3020 \
  -v splitsnap-data:/app/data \
  splitsnap-aa

# 容器内执行冒烟健康检查
docker exec splitsnap node scripts/smoke.mjs
```

### 生产环境反向代理建议
- 使用 **Caddy** 或 **Nginx** 绑定域名自动签发 HTTPS 证书并反向代理至 `127.0.0.1:3020`，健康探针指向 `GET /api/health`（返回 `200 {"ok":true}`）。
- 服务内置单 IP 速率限制（`429`）、16KB 请求体上限与严格 CSP 响应头；若面向公网长期开放，建议配合反向代理层 Basic Auth 或复杂路径前缀保护私人账本。
