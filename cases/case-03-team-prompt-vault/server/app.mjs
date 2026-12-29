import http from 'node:http';
import crypto from 'node:crypto';
import { DatabaseSync } from 'node:sqlite';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const PUBLIC_DIR = path.resolve(__dirname, '..', 'public');
const DEFAULT_DB_PATH = path.resolve(__dirname, '..', 'data', 'prompt-vault.db');

const MAX_BODY_BYTES = 16 * 1024; // 16KB strict cap
const RATE_LIMIT_WINDOW_MS = 60_000;
const DUMMY_SALT_HEX = '0123456789abcdef0123456789abcdef';
const DUMMY_HASH_HEX = crypto.scryptSync('dummy-timing-guard', DUMMY_SALT_HEX, 64).toString('hex');

export const TEMPLATES = [
  {
    id: 'xhs',
    name: '小红书种草笔记',
    label: '小红书种草笔记',
    platform: '小红书',
    description: '痛点共鸣钩子 + 核心卖点清单 + 真实体验场景 + 热门话题标签'
  },
  {
    id: 'taobao',
    name: '淘宝高转化标题卖点',
    label: '淘宝高转化标题卖点',
    platform: '淘宝/天猫',
    description: '30字高权重搜索标题 + 首屏3秒转化短句 + 详情页结构化卖点提炼'
  },
  {
    id: 'douyin',
    name: '抖音30秒口播脚本',
    label: '抖音30秒口播脚本',
    platform: '抖音短视频',
    description: '黄金前3秒视觉痛点钩子 + 核心卖点节奏推进 + 小黄车逼单促转话术'
  }
];

const TEMPLATE_MAP = new Map(TEMPLATES.map((t) => [t.id, t]));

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
  '.ico': 'image/x-icon',
  '.txt': 'text/plain; charset=utf-8',
  '.woff2': 'font/woff2'
};

export function defaultGetToday() {
  return new Date(Date.now() + 8 * 3600 * 1000).toISOString().slice(0, 10);
}

export function hashPassword(password, saltHex = crypto.randomBytes(16).toString('hex')) {
  const passwordHash = crypto.scryptSync(String(password), saltHex, 64).toString('hex');
  return { saltHex, passwordHash };
}

export function verifyPassword(password, saltHex, expectedHashHex) {
  if (typeof password !== 'string' || !saltHex || !expectedHashHex) return false;
  const derivedBuf = crypto.scryptSync(password, saltHex, 64);
  const expectedBuf = Buffer.from(expectedHashHex, 'hex');
  if (derivedBuf.length !== expectedBuf.length) return false;
  return crypto.timingSafeEqual(derivedBuf, expectedBuf);
}

function hashSessionToken(rawToken) {
  return crypto.createHash('sha256').update(String(rawToken)).digest('hex');
}

function generateTempPassword() {
  const alphabet = 'ABCDEFGHJKLMNPQRSTUVWXYZabcdefghijkmnopqrstuvwxyz23456789';
  const bytes = crypto.randomBytes(6);
  let suffix = '';
  for (let i = 0; i < 6; i += 1) {
    suffix += alphabet[bytes[i] % alphabet.length];
  }
  return `Zhou-${suffix}`;
}

function scrubSecrets(text) {
  const out = String(text ?? '');
  const apiKey = process.env.LLM_API_KEY;
  if (apiKey && apiKey.trim().length > 0) {
    return out.split(apiKey.trim()).join('[VAULTED_KEY]');
  }
  return out;
}

function hasUpstreamLlm() {
  return Boolean(
    process.env.LLM_API_KEY &&
      process.env.LLM_API_KEY.trim() &&
      process.env.LLM_BASE_URL &&
      process.env.LLM_BASE_URL.trim()
  );
}

export const AD_LAW_NOTICE_TEXT =
  '⚠️ 已自动拦截并替换新广告法极限违禁词，平台规则动态变化，发布前仍需运营人工终审！';

export const AD_LAW_RULES = [
  { original: '全网第一', replacedWith: '口碑热销' },
  { original: '国家级', replacedWith: '高标准严选' },
  { original: '顶级', replacedWith: '旗舰品质' },
  { original: '最强', replacedWith: '实力出众' },
  { original: '史无前例', replacedWith: '诚意升级' },
  { original: '第一品牌', replacedWith: '人气品牌' },
  { original: '100%根治', replacedWith: '温和呵护' },
  { original: '绝对第一', replacedWith: '口碑优选' }
];

export function sanitizeAdLawCopy(rawText) {
  let sanitizedCopy = String(rawText ?? '');
  const adLawWarnings = [];
  for (const { original, replacedWith } of AD_LAW_RULES) {
    if (sanitizedCopy.includes(original)) {
      sanitizedCopy = sanitizedCopy.split(original).join(replacedWith);
      adLawWarnings.push({ original, replacedWith });
    }
  }
  const adLawNotice = adLawWarnings.length > 0 ? AD_LAW_NOTICE_TEXT : null;
  return { sanitizedCopy, adLawWarnings, adLawNotice };
}

function parseSellingPoints(raw) {
  const parts = String(raw)
    .split(/[\r\n,，、;；|]+/)
    .map((s) => s.trim())
    .filter(Boolean);
  if (parts.length === 1 && parts[0].includes(' ')) {
    const spaceParts = parts[0].split(/\s+/).map((s) => s.trim()).filter(Boolean);
    if (spaceParts.length >= 2) return spaceParts;
  }
  return parts.length > 0 ? parts : [String(raw).trim()];
}

export function generateBuiltinCopy(templateId, productName, sellingPointsRaw) {
  const name = productName.trim();
  const points = parseSellingPoints(sellingPointsRaw);
  const tagSafeName = name.replace(/[\s#]+/g, '').slice(0, 14) || '爆款好物';

  if (templateId === 'xhs') {
    const bulletLines = points.map((pt) => `✅ ${pt}`).join('\n');
    return [
      `🔥姐妹们听我一句劝！挖到这款【${name}】真的后悔没早点入😭`,
      '',
      `以前踩过不少雷，要么体验拉胯要么性价比太低，直到团队实测了【${name}】，直接被全员按头安利！`,
      '',
      '✨ 核心亮点直接拉满：',
      bulletLines,
      '',
      `不管是日常通勤、办公室备着还是居家自用都超顺手，细节质感完全超出预期，闭眼冲不踩雷！`,
      '',
      `#${tagSafeName} #小红书爆款种草 #平价好物分享 #提升幸福感好物 #闭眼入不踩雷`
    ].join('\n');
  }

  if (templateId === 'taobao') {
    let joinedKeywords = '';
    for (const pt of points) {
      const cleanPt = pt.replace(/\s+/g, '');
      if ((joinedKeywords + cleanPt).length <= 18) {
        joinedKeywords += cleanPt;
      } else if (!joinedKeywords) {
        joinedKeywords = cleanPt.slice(0, 18);
        break;
      } else {
        break;
      }
    }
    const prefix = `${name}${joinedKeywords}`;
    const suffix = '正品热销高口碑优选';
    const title = prefix.length >= 30 ? prefix : `${prefix}${suffix}`.slice(0, 30);
    const numbered = points
      .map((pt, idx) => `${idx + 1}. 【核心卖点${idx + 1}】${pt} —— 实测高品质标准，解决日常选购痛点`)
      .join('\n');
    return [
      '【高转化搜索主标题（30字黄金权重）】',
      title,
      '',
      '【主图首屏3秒高转化短句】',
      `${points.slice(0, 3).join(' · ')} | 品质严选 · 现货速发`,
      '',
      '【详情页核心卖点提炼】',
      `商品名称：${name}`,
      numbered,
      '',
      '【售后转化信任背书】',
      '正品保障 · 闪电发货 · 贴心客服在线答疑，下单即享店铺专属优惠！'
    ].join('\n');
  }

  // douyin
  const rhythmLines = points.map((pt) => `👉 ${pt}！`).join('\n');
  return [
    '🎬【黄金前3秒痛点钩子】',
    `（镜头特写直接展示产品细节对比）“还在花冤枉钱买普通款？花10秒钟看看这款【${name}】是怎么把体验卷到极致的！”`,
    '',
    '🔥【3-20秒痛点拆解 + 核心卖点节奏】',
    `市面上的普通款经常用两次就闲置，但咱们今天带来的【${name}】不一样：`,
    rhythmLines,
    '上手那一刻你就知道什么叫真正的高性价比实力派！',
    '',
    '🛒【20-30秒直播间/小黄车逼单话术】',
    `今天品牌源头直发冲口碑，点击左下角小黄车链接直接领专属福利价，现货库存有限，刷到的朋友赶紧锁单带回家！`
  ].join('\n');
}

async function generateCopyContent(templateId, productName, sellingPoints) {
  if (!hasUpstreamLlm()) {
    return scrubSecrets(generateBuiltinCopy(templateId, productName, sellingPoints));
  }

  const apiKey = process.env.LLM_API_KEY.trim();
  const baseUrl = process.env.LLM_BASE_URL.trim().replace(/\/+$/, '');
  const model = (process.env.LLM_MODEL || 'gpt-4o-mini').trim();
  const tpl = TEMPLATE_MAP.get(templateId);

  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), 8000);
  try {
    const resp = await fetch(`${baseUrl}/chat/completions`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${apiKey}`
      },
      body: JSON.stringify({
        model,
        temperature: 0.7,
        messages: [
          {
            role: 'system',
            content: `你是资深电商爆款文案专家。请按照【${tpl.name}】（${tpl.description}）生成高转化中文营销文案，直接输出成稿。`
          },
          {
            role: 'user',
            content: `商品名称：${productName}\n核心卖点：${sellingPoints}`
          }
        ]
      }),
      signal: controller.signal
    });

    if (!resp.ok) {
      return scrubSecrets(generateBuiltinCopy(templateId, productName, sellingPoints));
    }
    const data = await resp.json();
    const content =
      data?.choices?.[0]?.message?.content ||
      data?.outputCopy ||
      data?.content ||
      '';
    if (typeof content === 'string' && content.trim()) {
      return scrubSecrets(content.trim());
    }
    return scrubSecrets(generateBuiltinCopy(templateId, productName, sellingPoints));
  } catch {
    return scrubSecrets(generateBuiltinCopy(templateId, productName, sellingPoints));
  } finally {
    clearTimeout(timer);
  }
}

function setSecurityHeaders(res, isApi = false) {
  res.setHeader('X-Content-Type-Options', 'nosniff');
  res.setHeader('X-Frame-Options', 'DENY');
  res.setHeader('Referrer-Policy', 'no-referrer');
  if (isApi) {
    res.setHeader('Cache-Control', 'no-store');
  }
}

function sendJson(res, statusCode, payload, extraHeaders = {}) {
  setSecurityHeaders(res, true);
  const body = scrubSecrets(JSON.stringify(payload));
  res.writeHead(statusCode, {
    'Content-Type': 'application/json; charset=utf-8',
    'Content-Length': Buffer.byteLength(body),
    ...extraHeaders
  });
  res.end(body);
}

class HttpError extends Error {
  constructor(statusCode, code, message) {
    super(message);
    this.statusCode = statusCode;
    this.code = code;
  }
}

function readJsonBody(req) {
  return new Promise((resolve, reject) => {
    const declaredLen = Number(req.headers['content-length']);
    if (Number.isFinite(declaredLen) && declaredLen > MAX_BODY_BYTES) {
      let drained = 0;
      req.on('data', (chunk) => {
        drained += chunk.length;
        if (drained > 512 * 1024) req.destroy();
      });
      req.resume();
      reject(new HttpError(413, 'PAYLOAD_TOO_LARGE', '请求体超过 16KB 安全上限'));
      return;
    }

    const chunks = [];
    let totalBytes = 0;
    let exceeded = false;
    let overflowDrained = 0;

    req.on('data', (chunk) => {
      if (exceeded) {
        overflowDrained += chunk.length;
        if (overflowDrained > 512 * 1024) req.destroy();
        return;
      }
      totalBytes += chunk.length;
      if (totalBytes > MAX_BODY_BYTES) {
        exceeded = true;
        chunks.length = 0;
        reject(new HttpError(413, 'PAYLOAD_TOO_LARGE', '请求体超过 16KB 安全上限'));
        return;
      }
      chunks.push(chunk);
    });

    req.on('end', () => {
      if (exceeded) return;
      if (totalBytes === 0) {
        resolve({});
        return;
      }
      const raw = Buffer.concat(chunks).toString('utf8').trim();
      if (!raw) {
        resolve({});
        return;
      }
      try {
        const parsed = JSON.parse(raw);
        if (typeof parsed !== 'object' || parsed === null || Array.isArray(parsed)) {
          reject(new HttpError(400, 'INVALID_JSON_OBJECT', '请求 JSON 必须为对象格式'));
          return;
        }
        resolve(parsed);
      } catch {
        reject(new HttpError(400, 'BAD_JSON', '请求 JSON 格式解析失败'));
      }
    });

    req.on('error', (err) => {
      if (!exceeded) reject(err);
    });
  });
}

export function createApp({
  dbPath,
  adminInitPassword,
  dailyQuota = 50,
  rateLimitMax = 150,
  getToday = defaultGetToday
} = {}) {
  const resolvedDbPath = dbPath || process.env.DB_PATH || DEFAULT_DB_PATH;
  if (resolvedDbPath !== ':memory:') {
    fs.mkdirSync(path.dirname(path.resolve(resolvedDbPath)), { recursive: true });
  }

  const normalizedQuota = Number.isInteger(dailyQuota) && dailyQuota > 0 ? dailyQuota : 50;
  const normalizedRateLimit = Number.isInteger(rateLimitMax) && rateLimitMax > 0 ? rateLimitMax : 150;
  const todayFn = typeof getToday === 'function' ? getToday : defaultGetToday;

  const db = new DatabaseSync(resolvedDbPath);
  db.exec('PRAGMA journal_mode = WAL;');
  db.exec('PRAGMA foreign_keys = ON;');
  db.exec('PRAGMA busy_timeout = 5000;');

  db.exec(`
    CREATE TABLE IF NOT EXISTS users (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      username TEXT NOT NULL UNIQUE,
      display_name TEXT NOT NULL,
      role TEXT NOT NULL CHECK (role IN ('admin', 'staff')),
      salt_hex TEXT NOT NULL,
      password_hash TEXT NOT NULL,
      active INTEGER NOT NULL DEFAULT 1,
      daily_quota INTEGER NOT NULL DEFAULT 50,
      session_version INTEGER NOT NULL DEFAULT 1,
      created_at TEXT NOT NULL
    );

    CREATE TABLE IF NOT EXISTS sessions (
      token_hash TEXT PRIMARY KEY,
      user_id INTEGER NOT NULL,
      session_version INTEGER NOT NULL DEFAULT 1,
      created_at TEXT NOT NULL
    );

    CREATE TABLE IF NOT EXISTS generations (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      user_id INTEGER NOT NULL,
      day_date TEXT NOT NULL,
      template_id TEXT NOT NULL,
      product_name TEXT NOT NULL,
      selling_points TEXT NOT NULL,
      output_copy TEXT NOT NULL,
      ad_law_warnings TEXT NOT NULL DEFAULT '[]',
      client_req_id TEXT,
      created_at TEXT NOT NULL
    );

    CREATE INDEX IF NOT EXISTS idx_sessions_user_id ON sessions(user_id);
    CREATE INDEX IF NOT EXISTS idx_generations_user_day ON generations(user_id, day_date);
    CREATE UNIQUE INDEX IF NOT EXISTS idx_generations_user_req
      ON generations(user_id, client_req_id)
      WHERE client_req_id IS NOT NULL;
  `);

  // Defensive column check if reopening a DB created without sessions.session_version or generations.ad_law_warnings
  const sessionCols = db.prepare('PRAGMA table_info(sessions)').all();
  if (!sessionCols.some((c) => c.name === 'session_version')) {
    db.exec('ALTER TABLE sessions ADD COLUMN session_version INTEGER NOT NULL DEFAULT 1;');
  }
  const genCols = db.prepare('PRAGMA table_info(generations)').all();
  if (!genCols.some((c) => c.name === 'ad_law_warnings')) {
    db.exec("ALTER TABLE generations ADD COLUMN ad_law_warnings TEXT NOT NULL DEFAULT '[]';");
  }

  const resolvedAdminInitPassword =
    adminInitPassword || process.env.ADMIN_INIT_PASSWORD || 'ZhouAdmin-2026';
  const demoStaffInitPassword = 'Chen-8888';

  const userCountRow = db.prepare('SELECT COUNT(*) AS cnt FROM users').get();
  if (Number(userCountRow.cnt) === 0) {
    const nowIso = new Date().toISOString();
    const adminCred = hashPassword(resolvedAdminInitPassword);
    const staffCred = hashPassword(demoStaffInitPassword);
    const insertSeedUser = db.prepare(`
      INSERT INTO users (username, display_name, role, salt_hex, password_hash, active, daily_quota, session_version, created_at)
      VALUES (?, ?, ?, ?, ?, 1, ?, 1, ?)
    `);
    db.exec('BEGIN IMMEDIATE');
    try {
      insertSeedUser.run(
        'laozhou',
        '老周(团队老板)',
        'admin',
        adminCred.saltHex,
        adminCred.passwordHash,
        normalizedQuota,
        nowIso
      );
      insertSeedUser.run(
        'xiaochen',
        '小陈(小红书运营)',
        'staff',
        staffCred.saltHex,
        staffCred.passwordHash,
        normalizedQuota,
        nowIso
      );
      db.exec('COMMIT');
    } catch (err) {
      try {
        db.exec('ROLLBACK');
      } catch {
        // ignore rollback error
      }
      throw err;
    }
  }

  const bootstrapCredentials = {
    admin: { username: 'laozhou', role: 'admin' },
    demoStaff: { username: 'xiaochen', role: 'staff' }
  };

  // Prepared statements (100% parameterized)
  const stmtGetUserByUsername = db.prepare('SELECT * FROM users WHERE username = ?');
  const stmtGetUserById = db.prepare('SELECT * FROM users WHERE id = ?');
  const stmtInsertSession = db.prepare(`
    INSERT INTO sessions (token_hash, user_id, session_version, created_at)
    VALUES (?, ?, ?, ?)
  `);
  const stmtDeleteSessionByHash = db.prepare('DELETE FROM sessions WHERE token_hash = ?');
  const stmtDeleteSessionsByUser = db.prepare('DELETE FROM sessions WHERE user_id = ?');
  const stmtGetSessionUser = db.prepare(`
    SELECT
      s.token_hash,
      s.session_version AS token_session_version,
      u.id,
      u.username,
      u.display_name,
      u.role,
      u.active,
      u.daily_quota,
      u.session_version,
      u.created_at
    FROM sessions s
    JOIN users u ON u.id = s.user_id
    WHERE s.token_hash = ?
  `);
  const stmtCountToday = db.prepare(`
    SELECT COUNT(*) AS cnt FROM generations WHERE user_id = ? AND day_date = ?
  `);
  const stmtCountsAllToday = db.prepare(`
    SELECT user_id, COUNT(*) AS cnt FROM generations WHERE day_date = ? GROUP BY user_id
  `);
  const stmtRecentHistory = db.prepare(`
    SELECT * FROM generations WHERE user_id = ? ORDER BY id DESC LIMIT 50
  `);
  const stmtFindByClientReqId = db.prepare(`
    SELECT * FROM generations WHERE user_id = ? AND client_req_id = ?
  `);
  const stmtInsertGeneration = db.prepare(`
    INSERT INTO generations (user_id, day_date, template_id, product_name, selling_points, output_copy, ad_law_warnings, client_req_id, created_at)
    VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)
  `);
  const stmtGetGenerationById = db.prepare('SELECT * FROM generations WHERE id = ?');
  const stmtListStaff = db.prepare(`
    SELECT id, username, display_name, role, active, daily_quota, created_at
    FROM users
    WHERE role = 'staff'
    ORDER BY id ASC
  `);
  const stmtInsertStaff = db.prepare(`
    INSERT INTO users (username, display_name, role, salt_hex, password_hash, active, daily_quota, session_version, created_at)
    VALUES (?, ?, 'staff', ?, ?, 1, ?, 1, ?)
  `);
  const stmtUpdatePasswordAndBumpSession = db.prepare(`
    UPDATE users
    SET salt_hex = ?, password_hash = ?, session_version = session_version + 1
    WHERE id = ?
  `);
  const stmtDeactivateAndBumpSession = db.prepare(`
    UPDATE users
    SET active = 0, session_version = session_version + 1
    WHERE id = ?
  `);
  const stmtActivateUser = db.prepare('UPDATE users SET active = 1 WHERE id = ?');
  const stmtExportUsersSafe = db.prepare(`
    SELECT id, username, display_name, role, active, daily_quota, created_at
    FROM users
    ORDER BY id ASC
  `);
  const stmtExportGenerations = db.prepare(`
    SELECT g.*, u.username, u.display_name
    FROM generations g
    LEFT JOIN users u ON u.id = g.user_id
    ORDER BY g.id DESC
  `);

  function formatUser(userRow, usedToday) {
    return {
      id: Number(userRow.id),
      username: userRow.username,
      displayName: userRow.display_name,
      role: userRow.role,
      active: Boolean(userRow.active),
      usedToday: Number(usedToday),
      dailyQuota: Number(userRow.daily_quota)
    };
  }

  function formatGeneration(row) {
    let adLawWarnings = [];
    if (typeof row.ad_law_warnings === 'string' && row.ad_law_warnings) {
      try {
        const parsed = JSON.parse(row.ad_law_warnings);
        if (Array.isArray(parsed)) adLawWarnings = parsed;
      } catch {
        adLawWarnings = [];
      }
    }
    const adLawNotice = adLawWarnings.length > 0 ? AD_LAW_NOTICE_TEXT : null;

    const item = {
      id: Number(row.id),
      userId: Number(row.user_id),
      dayDate: row.day_date,
      templateId: row.template_id,
      templateName: TEMPLATE_MAP.get(row.template_id)?.name || row.template_id,
      productName: row.product_name,
      sellingPoints: row.selling_points,
      outputCopy: scrubSecrets(row.output_copy),
      adLawWarnings,
      adLawNotice,
      clientReqId: row.client_req_id ?? null,
      createdAt: row.created_at
    };
    if (row.username !== undefined) item.username = row.username;
    if (row.display_name !== undefined) item.displayName = row.display_name;
    return item;
  }

  function authenticateRequest(req) {
    const authHeader = req.headers.authorization;
    if (typeof authHeader !== 'string' || !authHeader.startsWith('Bearer ')) {
      return null;
    }
    const rawToken = authHeader.slice(7).trim();
    if (!rawToken) return null;
    const tokenHash = hashSessionToken(rawToken);
    const row = stmtGetSessionUser.get(tokenHash);
    if (!row) return null;
    if (!row.active || Number(row.token_session_version) !== Number(row.session_version)) {
      return null;
    }
    return row;
  }

  // Per-IP Rate Limiter
  const ipBuckets = new Map();
  function checkRateLimit(req) {
    const now = Date.now();
    if (ipBuckets.size > 512) {
      for (const [k, v] of ipBuckets) {
        if (now >= v.resetAt) ipBuckets.delete(k);
      }
    }
    const ip = req.socket?.remoteAddress || 'local';
    let bucket = ipBuckets.get(ip);
    if (!bucket || now >= bucket.resetAt) {
      bucket = { count: 0, resetAt: now + RATE_LIMIT_WINDOW_MS };
      ipBuckets.set(ip, bucket);
    }
    bucket.count += 1;
    if (bucket.count > normalizedRateLimit) {
      const retryAfterSec = Math.max(1, Math.ceil((bucket.resetAt - now) / 1000));
      return { allowed: false, retryAfterSec };
    }
    return { allowed: true, retryAfterSec: 0 };
  }

  function serveStatic(req, res, rawPathname) {
    if (req.method !== 'GET' && req.method !== 'HEAD') {
      sendJson(res, 405, { ok: false, code: 'METHOD_NOT_ALLOWED', error: '不支持的请求方法' });
      return;
    }

    let decodedPath;
    try {
      decodedPath = decodeURIComponent(rawPathname);
    } catch {
      sendJson(res, 400, { ok: false, code: 'BAD_PATH', error: '非法的 URL 编码路径' });
      return;
    }

    // Strict Path-Traversal & Dotfile Guard on both raw and decoded paths
    if (
      rawPathname.includes('\0') ||
      decodedPath.includes('\0') ||
      rawPathname.includes('\\') ||
      decodedPath.includes('\\') ||
      /(?:^|\/)\.\.(?:\/|$)/.test(rawPathname) ||
      /(?:^|\/)\.\.(?:\/|$)/.test(decodedPath)
    ) {
      sendJson(res, 403, { ok: false, code: 'FORBIDDEN_PATH', error: '禁止目录穿越访问' });
      return;
    }

    const segments = decodedPath.split('/').filter(Boolean);
    if (segments.some((seg) => seg.startsWith('.'))) {
      sendJson(res, 403, { ok: false, code: 'FORBIDDEN_PATH', error: '禁止访问隐藏文件' });
      return;
    }

    const relativeTarget = decodedPath === '/' ? 'index.html' : segments.join('/');
    const resolvedFile = path.resolve(PUBLIC_DIR, relativeTarget);
    const relFromPublic = path.relative(PUBLIC_DIR, resolvedFile);
    if (relFromPublic.startsWith('..') || path.isAbsolute(relFromPublic)) {
      sendJson(res, 403, { ok: false, code: 'FORBIDDEN_PATH', error: '禁止越界访问静态目录' });
      return;
    }

    let stat;
    try {
      stat = fs.statSync(resolvedFile);
    } catch {
      setSecurityHeaders(res, false);
      res.writeHead(404, { 'Content-Type': 'text/plain; charset=utf-8' });
      res.end('404 Not Found');
      return;
    }

    if (!stat.isFile()) {
      setSecurityHeaders(res, false);
      res.writeHead(404, { 'Content-Type': 'text/plain; charset=utf-8' });
      res.end('404 Not Found');
      return;
    }

    const ext = path.extname(resolvedFile).toLowerCase();
    const contentType = MIME_TYPES[ext] || 'application/octet-stream';
    const content = fs.readFileSync(resolvedFile);
    setSecurityHeaders(res, false);
    res.writeHead(200, {
      'Content-Type': contentType,
      'Content-Length': content.length
    });
    if (req.method === 'HEAD') {
      res.end();
    } else {
      res.end(content);
    }
  }

  const server = http.createServer(async (req, res) => {
    try {
      const rl = checkRateLimit(req);
      if (!rl.allowed) {
        sendJson(
          res,
          429,
          { ok: false, code: 'RATE_LIMITED', error: '请求过于频繁，已触发网关限流保护，请稍后再试' },
          { 'Retry-After': String(rl.retryAfterSec) }
        );
        return;
      }

      const rawUrl = req.url || '/';
      const qIndex = rawUrl.indexOf('?');
      const rawPathname = qIndex === -1 ? rawUrl : rawUrl.slice(0, qIndex);

      if (!rawPathname.startsWith('/api/') && rawPathname !== '/api') {
        serveStatic(req, res, rawPathname);
        return;
      }

      const pathname = rawPathname.replace(/\/+$/, '') || '/';
      const method = req.method || 'GET';

      // 1. GET /api/health
      if (method === 'GET' && pathname === '/api/health') {
        sendJson(res, 200, {
          ok: true,
          keyVaulted: true,
          engineMode: hasUpstreamLlm() ? 'upstream-llm' : 'builtin-engine'
        });
        return;
      }

      // 2. POST /api/auth/login
      if (method === 'POST' && pathname === '/api/auth/login') {
        const body = await readJsonBody(req);
        const username = typeof body.username === 'string' ? body.username.trim() : '';
        const password = typeof body.password === 'string' ? body.password : '';

        if (!username || !password) {
          sendJson(res, 401, { ok: false, code: 'INVALID_CREDENTIALS', error: '请输入账号和密码' });
          return;
        }

        const user = stmtGetUserByUsername.get(username);
        if (!user) {
          verifyPassword(password, DUMMY_SALT_HEX, DUMMY_HASH_HEX);
          sendJson(res, 401, { ok: false, code: 'INVALID_CREDENTIALS', error: '账号或密码错误' });
          return;
        }

        const valid = verifyPassword(password, user.salt_hex, user.password_hash);
        if (!valid) {
          sendJson(res, 401, { ok: false, code: 'INVALID_CREDENTIALS', error: '账号或密码错误' });
          return;
        }

        if (!user.active) {
          sendJson(res, 403, {
            ok: false,
            code: 'ACCOUNT_DISABLED',
            error: '该账号已被停用，请联系管理员老周恢复权限'
          });
          return;
        }

        const rawToken = crypto.randomBytes(32).toString('hex');
        const tokenHash = hashSessionToken(rawToken);
        const nowIso = new Date().toISOString();
        stmtInsertSession.run(tokenHash, user.id, user.session_version, nowIso);

        const today = String(todayFn());
        const { cnt } = stmtCountToday.get(user.id, today);
        sendJson(res, 200, {
          ok: true,
          token: rawToken,
          user: formatUser(user, cnt)
        });
        return;
      }

      // 3. POST /api/auth/logout
      if (method === 'POST' && pathname === '/api/auth/logout') {
        await readJsonBody(req); // Empty body tolerant + enforces 16KB cap
        const sessionUser = authenticateRequest(req);
        if (!sessionUser) {
          sendJson(res, 401, { ok: false, code: 'UNAUTHORIZED', error: '登录会话无效或已过期' });
          return;
        }
        stmtDeleteSessionByHash.run(sessionUser.token_hash);
        sendJson(res, 200, { ok: true });
        return;
      }

      // 4. GET /api/me
      if (method === 'GET' && pathname === '/api/me') {
        const sessionUser = authenticateRequest(req);
        if (!sessionUser) {
          sendJson(res, 401, { ok: false, code: 'UNAUTHORIZED', error: '未登录或会话已失效，请重新登录' });
          return;
        }
        const today = String(todayFn());
        const { cnt } = stmtCountToday.get(sessionUser.id, today);
        const historyRows = stmtRecentHistory.all(sessionUser.id);
        sendJson(res, 200, {
          ok: true,
          user: formatUser(sessionUser, cnt),
          templates: TEMPLATES,
          history: historyRows.map(formatGeneration)
        });
        return;
      }

      // 5. POST /api/generate
      if (method === 'POST' && pathname === '/api/generate') {
        const body = await readJsonBody(req);
        const sessionUser = authenticateRequest(req);
        if (!sessionUser) {
          sendJson(res, 401, { ok: false, code: 'UNAUTHORIZED', error: '未登录或会话已失效，请重新登录' });
          return;
        }

        const templateId = typeof body.templateId === 'string' ? body.templateId.trim() : '';
        const productName = typeof body.productName === 'string' ? body.productName.trim() : '';
        const sellingPoints = typeof body.sellingPoints === 'string' ? body.sellingPoints.trim() : '';
        let clientReqId = null;
        if (body.clientReqId !== undefined && body.clientReqId !== null) {
          if (typeof body.clientReqId !== 'string' || body.clientReqId.trim().length > 128) {
            sendJson(res, 400, { ok: false, code: 'INVALID_INPUT', error: 'clientReqId 参数格式不合法' });
            return;
          }
          const trimmedReqId = body.clientReqId.trim();
          clientReqId = trimmedReqId.length > 0 ? trimmedReqId : null;
        }

        if (
          !TEMPLATE_MAP.has(templateId) ||
          !productName ||
          productName.length > 200 ||
          !sellingPoints ||
          sellingPoints.length > 2000
        ) {
          sendJson(res, 400, {
            ok: false,
            code: 'INVALID_INPUT',
            error: '请选择有效电商模板，并填写商品名称（1-200字）与核心卖点（1-2000字）'
          });
          return;
        }

        const preToday = String(todayFn());
        // Fast pre-check for idempotent retry or already-exhausted quota before generating copy
        if (clientReqId) {
          const cached = stmtFindByClientReqId.get(sessionUser.id, clientReqId);
          if (cached) {
            const { cnt } = stmtCountToday.get(sessionUser.id, preToday);
            sendJson(res, 200, {
              ok: true,
              idempotent: true,
              generation: formatGeneration(cached),
              usedToday: Number(cnt),
              dailyQuota: Number(sessionUser.daily_quota)
            });
            return;
          }
        }

        const preCount = Number(stmtCountToday.get(sessionUser.id, preToday).cnt);
        if (preCount >= Number(sessionUser.daily_quota)) {
          sendJson(res, 429, {
            ok: false,
            code: 'QUOTA_EXCEEDED',
            error: `今日生成额度已达上限（${sessionUser.daily_quota}/${sessionUser.daily_quota} 次），已触发防刷熔断保护，请明日再试或联系老周。`,
            usedToday: preCount,
            dailyQuota: Number(sessionUser.daily_quota)
          });
          return;
        }

        const rawCopy = await generateCopyContent(templateId, productName, sellingPoints);
        const { sanitizedCopy: outputCopy, adLawWarnings } = sanitizeAdLawCopy(rawCopy);
        const adLawWarningsJson = JSON.stringify(adLawWarnings);

        // Atomic BEGIN IMMEDIATE transaction (strictly synchronous, zero awaits inside)
        db.exec('BEGIN IMMEDIATE');
        try {
          const today = String(todayFn());

          if (clientReqId) {
            const existing = stmtFindByClientReqId.get(sessionUser.id, clientReqId);
            if (existing) {
              const { cnt } = stmtCountToday.get(sessionUser.id, today);
              const freshUser = stmtGetUserById.get(sessionUser.id);
              db.exec('COMMIT');
              sendJson(res, 200, {
                ok: true,
                idempotent: true,
                generation: formatGeneration(existing),
                usedToday: Number(cnt),
                dailyQuota: Number(freshUser ? freshUser.daily_quota : sessionUser.daily_quota)
              });
              return;
            }
          }

          const freshSession = stmtGetSessionUser.get(sessionUser.token_hash);
          if (
            !freshSession ||
            !freshSession.active ||
            Number(freshSession.token_session_version) !== Number(freshSession.session_version)
          ) {
            db.exec('ROLLBACK');
            sendJson(res, 401, { ok: false, code: 'UNAUTHORIZED', error: '会话已被撤销，请重新登录' });
            return;
          }

          const currentUsed = Number(stmtCountToday.get(sessionUser.id, today).cnt);
          const quotaLimit = Number(freshSession.daily_quota);
          if (currentUsed >= quotaLimit) {
            db.exec('ROLLBACK');
            sendJson(res, 429, {
              ok: false,
              code: 'QUOTA_EXCEEDED',
              error: `今日生成额度已达上限（${quotaLimit}/${quotaLimit} 次），已触发防刷熔断保护，请明日再试或联系老周。`,
              usedToday: currentUsed,
              dailyQuota: quotaLimit
            });
            return;
          }

          const createdAt = new Date().toISOString();
          const info = stmtInsertGeneration.run(
            sessionUser.id,
            today,
            templateId,
            productName,
            sellingPoints,
            outputCopy,
            adLawWarningsJson,
            clientReqId,
            createdAt
          );
          const inserted = stmtGetGenerationById.get(Number(info.lastInsertRowid));
          db.exec('COMMIT');

          sendJson(res, 201, {
            ok: true,
            generation: formatGeneration(inserted),
            usedToday: currentUsed + 1,
            dailyQuota: quotaLimit
          });
          return;
        } catch (txErr) {
          try {
            db.exec('ROLLBACK');
          } catch {
            // ignore rollback error
          }
          throw txErr;
        }
      }

      // Admin Middleware Guard for all /api/admin/* endpoints
      if (pathname.startsWith('/api/admin/')) {
        const sessionUser = authenticateRequest(req);
        if (!sessionUser) {
          // Drain/validate body size first if POST so oversized bodies still get 413 cleanly
          if (method === 'POST') await readJsonBody(req);
          sendJson(res, 401, { ok: false, code: 'UNAUTHORIZED', error: '未登录或会话已失效' });
          return;
        }
        if (sessionUser.role !== 'admin') {
          if (method === 'POST') await readJsonBody(req);
          sendJson(res, 403, { ok: false, code: 'FORBIDDEN', error: '权限不足：仅管理员老周可执行此操作' });
          return;
        }

        // 6. GET /api/admin/staff
        if (method === 'GET' && pathname === '/api/admin/staff') {
          const today = String(todayFn());
          const counts = new Map(
            stmtCountsAllToday.all(today).map((r) => [Number(r.user_id), Number(r.cnt)])
          );
          const staff = stmtListStaff.all().map((u) => ({
            id: Number(u.id),
            username: u.username,
            displayName: u.display_name,
            role: u.role,
            active: Boolean(u.active),
            usedToday: counts.get(Number(u.id)) || 0,
            dailyQuota: Number(u.daily_quota),
            createdAt: u.created_at
          }));
          sendJson(res, 200, { ok: true, staff });
          return;
        }

        // 7. POST /api/admin/staff
        if (method === 'POST' && pathname === '/api/admin/staff') {
          const body = await readJsonBody(req);
          const username = typeof body.username === 'string' ? body.username.trim() : '';
          const displayName = typeof body.displayName === 'string' ? body.displayName.trim() : '';
          const staffQuota =
            Number.isInteger(body.dailyQuota) && body.dailyQuota > 0
              ? body.dailyQuota
              : normalizedQuota;

          if (
            !username ||
            !/^[a-zA-Z0-9_\u4e00-\u9fa5.-]{2,32}$/.test(username) ||
            !displayName ||
            displayName.length > 64
          ) {
            sendJson(res, 400, {
              ok: false,
              code: 'INVALID_INPUT',
              error: '请填写合法的员工登录账号（2-32位字母/数字/下划线）与员工姓名'
            });
            return;
          }

          if (stmtGetUserByUsername.get(username)) {
            sendJson(res, 409, { ok: false, code: 'DUPLICATE_USER', error: '该员工登录账号已存在' });
            return;
          }

          const tempPassword = generateTempPassword();
          const { saltHex, passwordHash } = hashPassword(tempPassword);
          const createdAt = new Date().toISOString();

          try {
            const info = stmtInsertStaff.run(
              username,
              displayName,
              saltHex,
              passwordHash,
              staffQuota,
              createdAt
            );
            const createdRow = stmtGetUserById.get(Number(info.lastInsertRowid));
            sendJson(res, 201, {
              ok: true,
              staffMember: {
                id: Number(createdRow.id),
                username: createdRow.username,
                displayName: createdRow.display_name,
                role: createdRow.role,
                active: Boolean(createdRow.active),
                usedToday: 0,
                dailyQuota: Number(createdRow.daily_quota),
                createdAt: createdRow.created_at
              },
              tempPassword
            });
            return;
          } catch (err) {
            if (String(err?.message || '').includes('UNIQUE')) {
              sendJson(res, 409, { ok: false, code: 'DUPLICATE_USER', error: '该员工登录账号已存在' });
              return;
            }
            throw err;
          }
        }

        // 8. POST /api/admin/staff/:id/reset-password
        const resetMatch = /^\/api\/admin\/staff\/(\d+)\/reset-password$/.exec(pathname);
        if (method === 'POST' && resetMatch) {
          await readJsonBody(req); // Empty body tolerant
          const targetId = Number(resetMatch[1]);
          const targetUser = stmtGetUserById.get(targetId);
          if (!targetUser) {
            sendJson(res, 404, { ok: false, code: 'NOT_FOUND', error: '未找到该员工账号' });
            return;
          }

          const tempPassword = generateTempPassword();
          const { saltHex, passwordHash } = hashPassword(tempPassword);

          db.exec('BEGIN IMMEDIATE');
          try {
            stmtUpdatePasswordAndBumpSession.run(saltHex, passwordHash, targetId);
            stmtDeleteSessionsByUser.run(targetId);
            db.exec('COMMIT');
          } catch (txErr) {
            try {
              db.exec('ROLLBACK');
            } catch {
              // ignore rollback error
            }
            throw txErr;
          }

          sendJson(res, 200, {
            ok: true,
            userId: targetId,
            username: targetUser.username,
            displayName: targetUser.display_name,
            tempPassword,
            revokedSessions: true
          });
          return;
        }

        // 9. POST /api/admin/staff/:id/toggle-active
        const toggleMatch = /^\/api\/admin\/staff\/(\d+)\/toggle-active$/.exec(pathname);
        if (method === 'POST' && toggleMatch) {
          const body = await readJsonBody(req);
          if (typeof body.active !== 'boolean') {
            sendJson(res, 400, { ok: false, code: 'INVALID_INPUT', error: 'active 字段必须为布尔值' });
            return;
          }

          const targetId = Number(toggleMatch[1]);
          const targetUser = stmtGetUserById.get(targetId);
          if (!targetUser) {
            sendJson(res, 404, { ok: false, code: 'NOT_FOUND', error: '未找到该员工账号' });
            return;
          }

          if (targetUser.role === 'admin' && body.active === false) {
            sendJson(res, 400, { ok: false, code: 'CANNOT_DISABLE_ADMIN', error: '不能停用管理员主账号' });
            return;
          }

          let revokedSessions = false;
          db.exec('BEGIN IMMEDIATE');
          try {
            if (body.active === false) {
              stmtDeactivateAndBumpSession.run(targetId);
              stmtDeleteSessionsByUser.run(targetId);
              revokedSessions = true;
            } else {
              stmtActivateUser.run(targetId);
            }
            db.exec('COMMIT');
          } catch (txErr) {
            try {
              db.exec('ROLLBACK');
            } catch {
              // ignore rollback error
            }
            throw txErr;
          }

          sendJson(res, 200, {
            ok: true,
            userId: targetId,
            active: body.active,
            revokedSessions
          });
          return;
        }

        // 10. GET /api/admin/export
        if (method === 'GET' && pathname === '/api/admin/export') {
          const today = String(todayFn());
          const counts = new Map(
            stmtCountsAllToday.all(today).map((r) => [Number(r.user_id), Number(r.cnt)])
          );
          const users = stmtExportUsersSafe.all().map((u) => ({
            id: Number(u.id),
            username: u.username,
            displayName: u.display_name,
            role: u.role,
            active: Boolean(u.active),
            usedToday: counts.get(Number(u.id)) || 0,
            dailyQuota: Number(u.daily_quota),
            createdAt: u.created_at
          }));
          const generations = stmtExportGenerations.all().map(formatGeneration);
          sendJson(res, 200, {
            ok: true,
            exportedAt: new Date().toISOString(),
            users,
            generations
          });
          return;
        }
      }

      sendJson(res, 404, { ok: false, code: 'NOT_FOUND', error: '请求的 API 路径不存在' });
    } catch (err) {
      if (err instanceof HttpError) {
        const extra = err.statusCode === 413 ? { Connection: 'close' } : {};
        sendJson(res, err.statusCode, { ok: false, code: err.code, error: err.message }, extra);
        return;
      }
      sendJson(res, 500, { ok: false, code: 'INTERNAL_ERROR', error: '服务器内部处理异常' });
    }
  });

  let closed = false;
  async function close() {
    if (closed) return;
    closed = true;
    if (server.listening) {
      server.closeIdleConnections?.();
      server.closeAllConnections?.();
      await new Promise((resolve) => server.close(() => resolve()));
    }
    try {
      db.close();
    } catch {
      // ignore if already closed
    }
  }

  return { server, db, close, bootstrapCredentials };
}
