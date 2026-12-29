import { createApp } from './app.mjs';

const port = Number(process.env.PORT) || 3020;
const dbPath = process.env.DB_PATH || undefined;

const { server, close } = createApp({ dbPath });

server.listen(port, () => {
  console.log(`SplitSnap-AA server listening on http://localhost:${port}`);
});

async function shutdown() {
  await close();
  process.exit(0);
}

process.on('SIGINT', shutdown);
process.on('SIGTERM', shutdown);
