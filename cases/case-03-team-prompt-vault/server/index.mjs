import { createApp } from './app.mjs';

const port = Number(process.env.PORT) || 3030;
const host = process.env.HOST || '0.0.0.0';
const dailyQuota = Number(process.env.DAILY_QUOTA) || 50;
const rateLimitMax = Number(process.env.RATE_LIMIT_MAX) || 150;

const { server, close } = createApp({
  dailyQuota,
  rateLimitMax
});

server.listen(port, host, () => {
  const mode =
    process.env.LLM_API_KEY && process.env.LLM_BASE_URL ? 'upstream-llm' : 'builtin-engine';
  console.log(
    `[PromptVault-Studio] 团队电商 AI 文案工作台已启动 -> http://127.0.0.1:${port} (engine=${mode}, dailyQuota=${dailyQuota})`
  );
});

async function shutdown() {
  await close();
  process.exit(0);
}

process.on('SIGINT', shutdown);
process.on('SIGTERM', shutdown);
