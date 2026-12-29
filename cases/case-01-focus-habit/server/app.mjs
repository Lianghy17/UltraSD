import http from 'node:http';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { DatabaseSync } from 'node:sqlite';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const PUBLIC_DIR = path.resolve(__dirname, '..', 'public');
const DEFAULT_DB_PATH = path.resolve(__dirname, '..', 'data', 'focuspet.db');

const MAX_ACTIVE_HABITS = 3;
const MAX_BODY_BYTES = 16 * 1024; // 16KB body cap
const HARD_DESTROY_BYTES = 512 * 1024;

const DAILY_QUOTES = [
  '慢慢来也没关系，今天只要完成一件小事就已经很棒啦！',
  '不用追求完美，哪怕只专注五分钟，团子也会为你开心。',
  '休息不是偷懒，攒够了力气我们再一起轻轻出发。',
  '你点亮的每一天都不会归零，每一步微小的努力都算数。',
  '今天也辛苦啦，选一件最轻松的小事开始就好。',
  '允许自己偶尔慢下来，温柔地对待自己才走得更远。',
  '只要你回来，团子一直都在这里安静陪着你。',
  '把大目标拆成一口温水、几页书，今天就已经闪闪发光。'
];

const MIME_TYPES = {
  '.html': 'text/html; charset=utf-8',
  '.css': 'text/css; charset=utf-8',
  '.js': 'application/javascript; charset=utf-8',
  '.mjs': 'application/javascript; charset=utf-8',
  '.json': 'application/json; charset=utf-8',
  '.svg': 'image/svg+xml',
  '.png': 'image/png',
  '.jpg': 'image/jpeg',
  '.jpeg': 'image/jpeg',
  '.gif': 'image/gif',
  '.webp': 'image/webp',
  '.ico': 'image/x-icon',
  '.txt': 'text/plain; charset=utf-8',
  '.woff': 'font/woff',
  '.woff2': 'font/woff2'
};

function formatLocalDate(date = new Date()) {
  const yyyy = date.getFullYear();
  const mm = String(date.getMonth() + 1).padStart(2, '0');
  const dd = String(date.getDate()).padStart(2, '0');
  return `${yyyy}-${mm}-${dd}`;
}

export function selectDailyQuote(dateStr) {
  let hash = 2166136261;
  for (let i = 0; i < dateStr.length; i += 1) {
    hash ^= dateStr.charCodeAt(i);
    hash = Math.imul(hash, 16777619);
  }
  const index = (hash >>> 0) % DAILY_QUOTES.length;
  return DAILY_QUOTES[index];
}

function setSecurityHeaders(res) {
  res.setHeader('X-Content-Type-Options', 'nosniff');
  res.setHeader('X-Frame-Options', 'DENY');
  res.setHeader('Referrer-Policy', 'strict-origin-when-cross-origin');
}

function sendJson(res, statusCode, payload, extraHeaders = {}) {
  setSecurityHeaders(res);
  const body = JSON.stringify(payload);
  res.writeHead(statusCode, {
    'Content-Type': 'application/json; charset=utf-8',
    'Content-Length': Buffer.byteLength(body),
    'Cache-Control': 'no-store',
    ...extraHeaders
  });
  res.end(body);
}

class PayloadTooLargeError extends Error {
  constructor() {
    super('请求体超过 16KB 限制');
    this.name = 'PayloadTooLargeError';
  }
}

class InvalidJsonError extends Error {
  constructor() {
    super('请求 JSON 格式无效');
    this.name = 'InvalidJsonError';
  }
}

function readJsonBody(req) {
  return new Promise((resolve, reject) => {
    const contentLengthHeader = req.headers['content-length'];
    const declaredLength = contentLengthHeader !== undefined ? Number(contentLengthHeader) : 0;
    const chunks = [];
    let totalBytes = 0;
    let tooLarge = Number.isFinite(declaredLength) && declaredLength > MAX_BODY_BYTES;
    let settled = false;

    req.on('data', (chunk) => {
      totalBytes += chunk.length;
      if (totalBytes > MAX_BODY_BYTES) {
        tooLarge = true;
        chunks.length = 0;
        if (totalBytes > HARD_DESTROY_BYTES && !settled) {
          settled = true;
          reject(new PayloadTooLargeError());
          req.destroy();
        }
        return;
      }
      if (!tooLarge) {
        chunks.push(chunk);
      }
    });

    req.on('end', () => {
      if (settled) return;
      settled = true;
      if (tooLarge) {
        reject(new PayloadTooLargeError());
        return;
      }
      if (chunks.length === 0) {
        resolve({});
        return;
      }
      const raw = Buffer.concat(chunks).toString('utf8').trim();
      if (raw === '') {
        resolve({});
        return;
      }
      try {
        const parsed = JSON.parse(raw);
        if (parsed === null || typeof parsed !== 'object' || Array.isArray(parsed)) {
          reject(new InvalidJsonError());
          return;
        }
        resolve(parsed);
      } catch {
        reject(new InvalidJsonError());
      }
    });

    req.on('error', (err) => {
      if (settled) return;
      settled = true;
      reject(err);
    });
  });
}

function parsePositiveId(segment) {
  if (!/^\d+$/.test(segment)) return null;
  const id = Number(segment);
  if (!Number.isSafeInteger(id) || id <= 0) return null;
  return id;
}

function isWithinDirectory(parentDir, targetPath) {
  const rel = path.relative(parentDir, targetPath);
  return rel === '' || (!rel.startsWith('..') && !path.isAbsolute(rel));
}

export function createApp({
  dbPath,
  rateLimitMax = 120,
  rateLimitWindowMs = 60_000,
  getToday = () => formatLocalDate()
} = {}) {
  const resolvedDbPath = dbPath || process.env.DB_PATH || DEFAULT_DB_PATH;
  if (resolvedDbPath !== ':memory:') {
    fs.mkdirSync(path.dirname(path.resolve(resolvedDbPath)), { recursive: true });
  }

  const db = new DatabaseSync(resolvedDbPath);

  db.exec(`
    CREATE TABLE IF NOT EXISTS habits (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      title TEXT NOT NULL,
      active INTEGER NOT NULL DEFAULT 1,
      completed_today INTEGER NOT NULL DEFAULT 0,
      last_completed_date TEXT,
      created_at TEXT NOT NULL
    );

    CREATE TABLE IF NOT EXISTS pet_state (
      id INTEGER PRIMARY KEY CHECK (id = 1),
      name TEXT NOT NULL DEFAULT '团子',
      energy INTEGER NOT NULL DEFAULT 60,
      mood INTEGER NOT NULL DEFAULT 75,
      sleeping INTEGER NOT NULL DEFAULT 0,
      total_focus_minutes INTEGER NOT NULL DEFAULT 0
    );

    CREATE TABLE IF NOT EXISTS lit_days (
      day_date TEXT PRIMARY KEY
    );

    CREATE TABLE IF NOT EXISTS focus_logs (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      habit_id INTEGER,
      minutes INTEGER NOT NULL,
      completed_at TEXT NOT NULL
    );
  `);

  const stmtSeedPet = db.prepare(`
    INSERT OR IGNORE INTO pet_state (id, name, energy, mood, sleeping, total_focus_minutes)
    VALUES (?, ?, ?, ?, ?, ?)
  `);
  stmtSeedPet.run(1, '团子', 60, 75, 0, 0);

  const stmtRolloverHabits = db.prepare(`
    UPDATE habits
    SET completed_today = 0
    WHERE completed_today = 1
      AND last_completed_date IS NOT NULL
      AND last_completed_date != ?
  `);
  const stmtGetPet = db.prepare(`
    SELECT id, name, energy, mood, sleeping, total_focus_minutes
    FROM pet_state
    WHERE id = ?
  `);
  const stmtGetActiveHabits = db.prepare(`
    SELECT id, title, completed_today
    FROM habits
    WHERE active = ?
    ORDER BY id ASC
  `);
  const stmtCountActiveHabits = db.prepare(`
    SELECT COUNT(*) AS cnt
    FROM habits
    WHERE active = ?
  `);
  const stmtCountLitDays = db.prepare(`
    SELECT COUNT(*) AS cnt
    FROM lit_days
  `);
  const stmtInsertHabit = db.prepare(`
    INSERT INTO habits (title, active, completed_today, last_completed_date, created_at)
    VALUES (?, ?, ?, ?, ?)
  `);
  const stmtGetActiveHabitById = db.prepare(`
    SELECT id, title, active, completed_today, last_completed_date
    FROM habits
    WHERE id = ? AND active = ?
  `);
  const stmtSetHabitCompletion = db.prepare(`
    UPDATE habits
    SET completed_today = ?, last_completed_date = ?
    WHERE id = ?
  `);
  const stmtArchiveHabit = db.prepare(`
    UPDATE habits
    SET active = ?
    WHERE id = ?
  `);
  const stmtRewardPetOnHabit = db.prepare(`
    UPDATE pet_state
    SET energy = MIN(100, energy + ?),
        mood = MIN(100, mood + ?),
        sleeping = ?
    WHERE id = ?
  `);
  const stmtRewardPetOnFocus = db.prepare(`
    UPDATE pet_state
    SET energy = MIN(100, energy + ?),
        mood = MIN(100, mood + ?),
        sleeping = ?,
        total_focus_minutes = total_focus_minutes + ?
    WHERE id = ?
  `);
  const stmtInsertLitDay = db.prepare(`
    INSERT OR IGNORE INTO lit_days (day_date)
    VALUES (?)
  `);
  const stmtInsertFocusLog = db.prepare(`
    INSERT INTO focus_logs (habit_id, minutes, completed_at)
    VALUES (?, ?, ?)
  `);
  const stmtSleepSimPet = db.prepare(`
    UPDATE pet_state
    SET sleeping = ?, energy = ?
    WHERE id = ?
  `);
  const stmtWakePet = db.prepare(`
    UPDATE pet_state
    SET sleeping = ?,
        energy = MAX(energy, ?),
        mood = MAX(mood, ?)
    WHERE id = ?
  `);
  const stmtAllHabits = db.prepare(`
    SELECT id, title, active, completed_today, last_completed_date, created_at
    FROM habits
    ORDER BY id ASC
  `);
  const stmtAllLitDays = db.prepare(`
    SELECT day_date
    FROM lit_days
    ORDER BY day_date ASC
  `);
  const stmtAllFocusLogs = db.prepare(`
    SELECT id, habit_id, minutes, completed_at
    FROM focus_logs
    ORDER BY id ASC
  `);

  function runInTransaction(fn) {
    db.exec('BEGIN IMMEDIATE');
    try {
      const result = fn();
      db.exec('COMMIT');
      return result;
    } catch (err) {
      try {
        db.exec('ROLLBACK');
      } catch {
        // ignore rollback error
      }
      throw err;
    }
  }

  function derivePetStatus(sleeping, energy) {
    if (sleeping) return 'sleeping';
    if (energy >= 60) return 'happy';
    return 'calm';
  }

  function buildDashboardState() {
    const today = getToday();
    stmtRolloverHabits.run(today);

    const petRow = stmtGetPet.get(1);
    const activeHabits = stmtGetActiveHabits.all(1);
    const litRow = stmtCountLitDays.get();

    const sleeping = Boolean(petRow.sleeping);
    const energy = Number(petRow.energy);
    const mood = Number(petRow.mood);

    return {
      ok: true,
      today,
      dailyQuote: selectDailyQuote(today),
      cumulativeLitDays: Number(litRow?.cnt ?? 0),
      maxActiveHabits: MAX_ACTIVE_HABITS,
      pet: {
        name: petRow.name,
        energy,
        mood,
        status: derivePetStatus(sleeping, energy),
        sleeping,
        totalFocusMinutes: Number(petRow.total_focus_minutes)
      },
      habits: activeHabits.map((row) => ({
        id: Number(row.id),
        title: row.title,
        completedToday: Boolean(row.completed_today)
      }))
    };
  }

  // Per-IP in-memory rate limiting
  const rateBuckets = new Map();

  function checkRateLimit(ip) {
    if (rateLimitMax <= 0) {
      return { allowed: true, retryAfterSec: 0 };
    }
    const now = Date.now();
    if (rateBuckets.size > 2048) {
      for (const [key, bucket] of rateBuckets.entries()) {
        if (now >= bucket.resetAt) {
          rateBuckets.delete(key);
        }
      }
    }
    let bucket = rateBuckets.get(ip);
    if (!bucket || now >= bucket.resetAt) {
      bucket = { count: 0, resetAt: now + rateLimitWindowMs };
      rateBuckets.set(ip, bucket);
    }
    bucket.count += 1;
    if (bucket.count > rateLimitMax) {
      const retryAfterSec = Math.max(1, Math.ceil((bucket.resetAt - now) / 1000));
      return { allowed: false, retryAfterSec };
    }
    return { allowed: true, retryAfterSec: 0 };
  }

  function serveStatic(req, res, rawPathname) {
    if (req.method !== 'GET' && req.method !== 'HEAD') {
      sendJson(res, 405, { ok: false, error: '不支持的请求方法' });
      return;
    }

    let decodedPathname;
    try {
      decodedPathname = decodeURIComponent(rawPathname);
    } catch {
      sendJson(res, 400, { ok: false, error: '非法的请求路径编码' });
      return;
    }

    if (decodedPathname.includes('\0')) {
      sendJson(res, 403, { ok: false, error: '禁止越权访问路径' });
      return;
    }

    // Block raw or decoded dot-dot traversal segments and Windows drive/ADS colons
    const normalizedSlashes = decodedPathname.replace(/\\/g, '/');
    const segments = normalizedSlashes.split('/');
    if (segments.includes('..') || normalizedSlashes.includes(':')) {
      sendJson(res, 403, { ok: false, error: '禁止越权访问路径' });
      return;
    }

    const relativeTarget = normalizedSlashes === '/'
      ? 'index.html'
      : normalizedSlashes.replace(/^\/+/, '');
    const candidatePath = path.resolve(PUBLIC_DIR, relativeTarget);

    if (!isWithinDirectory(PUBLIC_DIR, candidatePath)) {
      sendJson(res, 403, { ok: false, error: '禁止越权访问路径' });
      return;
    }

    let stat;
    try {
      stat = fs.statSync(candidatePath);
    } catch {
      sendJson(res, 404, { ok: false, error: '请求的静态资源不存在' });
      return;
    }

    if (!stat.isFile()) {
      sendJson(res, 404, { ok: false, error: '请求的静态资源不存在' });
      return;
    }

    // Symlink escape defense
    try {
      const realPublic = fs.realpathSync(PUBLIC_DIR);
      const realCandidate = fs.realpathSync(candidatePath);
      if (!isWithinDirectory(realPublic, realCandidate)) {
        sendJson(res, 403, { ok: false, error: '禁止越权访问路径' });
        return;
      }
    } catch {
      sendJson(res, 404, { ok: false, error: '请求的静态资源不存在' });
      return;
    }

    const ext = path.extname(candidatePath).toLowerCase();
    const contentType = MIME_TYPES[ext] || 'application/octet-stream';

    setSecurityHeaders(res);
    res.writeHead(200, {
      'Content-Type': contentType,
      'Content-Length': stat.size
    });

    if (req.method === 'HEAD') {
      res.end();
      return;
    }

    const stream = fs.createReadStream(candidatePath);
    stream.on('error', () => {
      if (!res.headersSent) {
        sendJson(res, 500, { ok: false, error: '读取静态资源失败' });
      } else {
        res.destroy();
      }
    });
    stream.pipe(res);
  }

  async function handleApi(req, res, pathname) {
    const method = req.method || 'GET';

    // GET /api/health
    if (method === 'GET' && pathname === '/api/health') {
      sendJson(res, 200, { ok: true });
      return;
    }

    // GET /api/state
    if (method === 'GET' && pathname === '/api/state') {
      const state = buildDashboardState();
      sendJson(res, 200, state);
      return;
    }

    // POST /api/habits
    if (method === 'POST' && pathname === '/api/habits') {
      const body = await readJsonBody(req);
      if (typeof body.title !== 'string') {
        sendJson(res, 400, { ok: false, error: '请输入 1~60 字的微习惯名称' });
        return;
      }
      const title = body.title.trim();
      if (title.length < 1 || title.length > 60) {
        sendJson(res, 400, { ok: false, error: '微习惯名称长度需在 1~60 字之间' });
        return;
      }

      const created = runInTransaction(() => {
        const countRow = stmtCountActiveHabits.get(1);
        const activeCount = Number(countRow?.cnt ?? 0);
        if (activeCount >= MAX_ACTIVE_HABITS) {
          return { blocked: true };
        }
        const nowIso = new Date().toISOString();
        const insertRes = stmtInsertHabit.run(title, 1, 0, null, nowIso);
        const newId = Number(insertRes.lastInsertRowid);
        return {
          blocked: false,
          habit: {
            id: newId,
            title,
            completedToday: false
          }
        };
      });

      if (created.blocked) {
        sendJson(res, 409, {
          ok: false,
          code: 'MAX_HABITS_REACHED',
          error: '今日最多只定 3 件微习惯哦，先完成或归档一件再添加吧！'
        });
        return;
      }

      sendJson(res, 201, {
        ok: true,
        habit: created.habit,
        state: buildDashboardState()
      });
      return;
    }

    // POST /api/habits/:id/toggle
    const toggleMatch = pathname.match(/^\/api\/habits\/([^/]+)\/toggle$/);
    if (method === 'POST' && toggleMatch) {
      await readJsonBody(req);
      const habitId = parsePositiveId(toggleMatch[1]);
      if (habitId === null) {
        sendJson(res, 404, { ok: false, error: '未找到该习惯' });
        return;
      }

      const today = getToday();
      const found = runInTransaction(() => {
        stmtRolloverHabits.run(today);
        const habit = stmtGetActiveHabitById.get(habitId, 1);
        if (!habit) {
          return false;
        }
        const wasCompleted = Boolean(habit.completed_today);
        if (!wasCompleted) {
          stmtSetHabitCompletion.run(1, today, habitId);
          stmtRewardPetOnHabit.run(15, 10, 0, 1);
          stmtInsertLitDay.run(today);
        } else {
          stmtSetHabitCompletion.run(0, null, habitId);
        }
        return true;
      });

      if (!found) {
        sendJson(res, 404, { ok: false, error: '未找到该习惯' });
        return;
      }

      sendJson(res, 200, {
        ok: true,
        state: buildDashboardState()
      });
      return;
    }

    // DELETE /api/habits/:id
    const deleteMatch = pathname.match(/^\/api\/habits\/([^/]+)$/);
    if (method === 'DELETE' && deleteMatch) {
      const habitId = parsePositiveId(deleteMatch[1]);
      if (habitId === null) {
        sendJson(res, 404, { ok: false, error: '未找到该习惯' });
        return;
      }

      const archived = runInTransaction(() => {
        const habit = stmtGetActiveHabitById.get(habitId, 1);
        if (!habit) {
          return false;
        }
        stmtArchiveHabit.run(0, habitId);
        return true;
      });

      if (!archived) {
        sendJson(res, 404, { ok: false, error: '未找到该习惯' });
        return;
      }

      sendJson(res, 200, {
        ok: true,
        state: buildDashboardState()
      });
      return;
    }

    // POST /api/focus/complete
    if (method === 'POST' && pathname === '/api/focus/complete') {
      const body = await readJsonBody(req);

      let minutes = null;
      if (typeof body.minutes === 'number' && Number.isInteger(body.minutes)) {
        minutes = body.minutes;
      } else if (typeof body.minutes === 'string' && /^\d+$/.test(body.minutes.trim())) {
        minutes = Number(body.minutes.trim());
      }

      if (minutes === null || minutes < 1 || minutes > 180) {
        sendJson(res, 400, { ok: false, error: '专注时长需在 1~180 分钟之间' });
        return;
      }

      let habitId = null;
      if (body.habitId !== undefined && body.habitId !== null && body.habitId !== '' && body.habitId !== 0 && body.habitId !== '0') {
        if (typeof body.habitId === 'number' && Number.isInteger(body.habitId) && body.habitId > 0) {
          habitId = body.habitId;
        } else if (typeof body.habitId === 'string' && /^\d+$/.test(body.habitId.trim()) && Number(body.habitId.trim()) > 0) {
          habitId = Number(body.habitId.trim());
        } else {
          sendJson(res, 400, { ok: false, error: '关联习惯 ID 无效' });
          return;
        }
      }

      const today = getToday();
      const nowIso = new Date().toISOString();
      runInTransaction(() => {
        stmtInsertFocusLog.run(habitId, minutes, nowIso);
        stmtRewardPetOnFocus.run(25, 15, 0, minutes, 1);
        stmtInsertLitDay.run(today);
      });

      sendJson(res, 200, {
        ok: true,
        state: buildDashboardState()
      });
      return;
    }

    // POST /api/pet/sleep-sim
    if (method === 'POST' && pathname === '/api/pet/sleep-sim') {
      await readJsonBody(req);
      stmtSleepSimPet.run(1, 25, 1);
      sendJson(res, 200, {
        ok: true,
        state: buildDashboardState()
      });
      return;
    }

    // POST /api/pet/wake
    if (method === 'POST' && pathname === '/api/pet/wake') {
      await readJsonBody(req);
      stmtWakePet.run(0, 40, 65, 1);
      sendJson(res, 200, {
        ok: true,
        state: buildDashboardState()
      });
      return;
    }

    // GET /api/export
    if (method === 'GET' && pathname === '/api/export') {
      const state = buildDashboardState();
      const petRow = stmtGetPet.get(1);
      const habits = stmtAllHabits.all().map((row) => ({
        id: Number(row.id),
        title: row.title,
        active: Boolean(row.active),
        completedToday: Boolean(row.completed_today),
        lastCompletedDate: row.last_completed_date ?? null,
        createdAt: row.created_at
      }));
      const litDays = stmtAllLitDays.all().map((row) => row.day_date);
      const focusLogs = stmtAllFocusLogs.all().map((row) => ({
        id: Number(row.id),
        habitId: row.habit_id !== null ? Number(row.habit_id) : null,
        minutes: Number(row.minutes),
        completedAt: row.completed_at
      }));

      sendJson(
        res,
        200,
        {
          ok: true,
          exportedAt: new Date().toISOString(),
          data: {
            state,
            petState: {
              id: Number(petRow.id),
              name: petRow.name,
              energy: Number(petRow.energy),
              mood: Number(petRow.mood),
              sleeping: Boolean(petRow.sleeping),
              totalFocusMinutes: Number(petRow.total_focus_minutes)
            },
            habits,
            litDays,
            focusLogs
          }
        },
        {
          'Content-Disposition': 'attachment; filename="focuspet-backup.json"'
        }
      );
      return;
    }

    sendJson(res, 404, { ok: false, error: '未找到请求的 API 接口' });
  }

  const server = http.createServer(async (req, res) => {
    try {
      const clientIp = req.socket?.remoteAddress || '127.0.0.1';
      const rate = checkRateLimit(clientIp);
      if (!rate.allowed) {
        sendJson(
          res,
          429,
          {
            ok: false,
            code: 'RATE_LIMITED',
            error: '请求过于频繁，请稍后再试'
          },
          { 'Retry-After': String(rate.retryAfterSec) }
        );
        return;
      }

      const rawUrl = req.url || '/';
      const qIndex = rawUrl.indexOf('?');
      const rawPathname = qIndex === -1 ? rawUrl : rawUrl.slice(0, qIndex);

      if (rawPathname === '/api' || rawPathname.startsWith('/api/')) {
        await handleApi(req, res, rawPathname);
        return;
      }

      serveStatic(req, res, rawPathname);
    } catch (err) {
      if (res.headersSent) {
        res.end();
        return;
      }
      if (err instanceof PayloadTooLargeError) {
        sendJson(
          res,
          413,
          { ok: false, error: err.message },
          { Connection: 'close' }
        );
        return;
      }
      if (err instanceof InvalidJsonError) {
        sendJson(res, 400, { ok: false, error: err.message });
        return;
      }
      sendJson(res, 500, { ok: false, error: '服务器内部错误，请稍后重试' });
    }
  });

  let closed = false;
  async function close() {
    if (closed) return;
    closed = true;
    if (server.listening) {
      server.closeIdleConnections?.();
      await new Promise((resolve) => {
        server.close(() => resolve());
      });
    }
    try {
      db.close();
    } catch {
      // ignore if already closed
    }
  }

  return { server, db, close };
}
