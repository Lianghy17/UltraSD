import { createApp } from './app.mjs';

const rawPort = process.env.PORT;
const port = rawPort !== undefined && rawPort !== '' ? Number(rawPort) : 3010;
const dbPath = process.env.DB_PATH || undefined;

const { server, close } = createApp({ dbPath });

server.listen(port, () => {
  const addr = server.address();
  const actualPort = typeof addr === 'object' && addr ? addr.port : port;
  console.log(`[FocusPet-MVP] 暖星专注宠服务已启动: http://localhost:${actualPort}`);
});

async function shutdown() {
  await close();
  process.exit(0);
}

process.on('SIGINT', shutdown);
process.on('SIGTERM', shutdown);
