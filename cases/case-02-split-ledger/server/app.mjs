import http from 'node:http';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { DatabaseSync } from 'node:sqlite';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const PUBLIC_DIR = path.resolve(__dirname, '..', 'public');
const DEFAULT_DB_PATH = path.resolve(__dirname, '..', 'data', 'splitsnap.sqlite');

export const MAX_BODY_BYTES = 16 * 1024;
export const MIN_AMOUNT_CENTS = 1;
export const MAX_AMOUNT_CENTS = 10_000_000;
export const MAX_MEMBERS_PER_EVENT = 30;
export const MAX_EVENT_TITLE_LEN = 50;
export const MAX_MEMBER_NAME_LEN = 24;
export const MAX_EXPENSE_TITLE_LEN = 100;
export const DEFAULT_EVENT_TITLE = '周末露营拼局';

const AMOUNT_YUAN_REGEX = /^\d+(\.\d{1,2})?$/;
const POS_INT_STR_REGEX = /^[1-9]\d*$/;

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
};

export function formatYuan(cents) {
  const sign = cents < 0 ? '-' : '';
  const abs = Math.abs(Math.trunc(cents));
  const whole = Math.floor(abs / 100);
  const frac = String(abs % 100).padStart(2, '0');
  return `${sign}${whole}.${frac}`;
}

export function parsePositiveId(value) {
  if (typeof value === 'number') {
    return Number.isSafeInteger(value) && value >= 1 ? value : null;
  }
  if (typeof value === 'string') {
    const trimmed = value.trim();
    if (!POS_INT_STR_REGEX.test(trimmed)) return null;
    const num = Number(trimmed);
    return Number.isSafeInteger(num) && num >= 1 ? num : null;
  }
  return null;
}

export function parseAmountCents(payload = {}) {
  const hasCents =
    payload.amountCents !== undefined &&
    payload.amountCents !== null &&
    payload.amountCents !== '';

  if (hasCents) {
    let cents = null;
    if (typeof payload.amountCents === 'number') {
      if (Number.isSafeInteger(payload.amountCents)) {
        cents = payload.amountCents;
      }
    } else if (typeof payload.amountCents === 'string') {
      const trimmed = payload.amountCents.trim();
      if (/^\d+$/.test(trimmed)) {
        const parsed = Number(trimmed);
        if (Number.isSafeInteger(parsed)) cents = parsed;
      }
    }
    if (cents === null || cents < MIN_AMOUNT_CENTS || cents > MAX_AMOUNT_CENTS) {
      return null;
    }
    return cents;
  }

  const yuanInput = payload.amountYuan !== undefined ? payload.amountYuan : payload.amount;
  if (yuanInput === undefined || yuanInput === null) return null;

  let raw;
  if (typeof yuanInput === 'number') {
    if (!Number.isFinite(yuanInput)) return null;
    raw = String(yuanInput);
  } else if (typeof yuanInput === 'string') {
    raw = yuanInput.trim();
  } else {
    return null;
  }

  if (!AMOUNT_YUAN_REGEX.test(raw)) return null;

  const [wholeStr, fracStr = ''] = raw.split('.');
  const paddedFrac = `${fracStr}00`.slice(0, 2);
  const centsBig = BigInt(wholeStr) * 100n + BigInt(paddedFrac);
  if (centsBig < BigInt(MIN_AMOUNT_CENTS) || centsBig > BigInt(MAX_AMOUNT_CENTS)) {
    return null;
  }
  return Number(centsBig);
}

export function allocateExpenseShares(amountCents, sortedParticipants) {
  const k = sortedParticipants.length;
  if (k <= 0) {
    throw new Error('Participants cannot be empty');
  }
  const q = Math.floor(amountCents / k);
  const r = amountCents % k;
  return sortedParticipants.map((member, index) => ({
    memberId: member.id,
    name: member.name,
    shareCents: q + (index < r ? 1 : 0),
  }));
}

export function buildWechatCopy({ eventTitle, members, expenses, totalCents, rawPairCount, transfers }) {
  const totalYuan = formatYuan(totalCents);
  const memberCount = members.length;

  const detailLines =
    expenses.length === 0
      ? ['📋 账单明细：暂无消费记录']
      : [
          '📋 账单明细：',
          ...expenses.map((exp, idx) => {
            const allJoined = memberCount > 0 && exp.shares.length === memberCount;
            const scopeText = allJoined
              ? `全员 ${exp.shares.length} 人分摊`
              : `仅 ${exp.shares.map((s) => s.name).join('、')} 参与`;
            const hasRemainder = exp.amountCents % exp.shares.length !== 0;
            const remNote = hasRemainder ? '，含1分钱精确补差' : '';
            return `${idx + 1}. ${exp.title} ¥${formatYuan(exp.amountCents)}（${exp.payerName}垫付｜${scopeText}${remNote}）`;
          }),
        ];

  const standardTransferLines =
    transfers.length === 0
      ? ['🎉 清账结果：当前全员收支已平账，无需转账！']
      : [
          `⚡ 智能净额抵消后最优转账（原 ${rawPairCount} 笔互转压缩至 ${transfers.length} 笔）：`,
          ...transfers.map(
            (t) =>
              `👉 @${t.fromName} 转给 @${t.toName}：¥${formatYuan(t.amountCents)}${t.settled ? '（✅已结清）' : '（待转）'}`
          ),
        ];

  const transferRemarkTip = '💡 温馨提示：微信转账时麻烦备注一下你的名字呀，方便群主核对不漏账~';

  const standard = [
    `【${eventTitle} · AA清账单】`,
    `💰 总支出：¥${totalYuan}（共 ${expenses.length} 笔，${memberCount} 人）`,
    ...detailLines,
    ...standardTransferLines,
    '（注：交叉垫付已自动净额抵消，分币精确不差1分钱，请直接在微信群/私聊转账即可~）',
    transferRemarkTip,
  ].join('\n');

  let playful;
  if (expenses.length === 0) {
    playful = [
      `🏕️ 叮~ ${eventTitle}账本已就位！本局当前共花费 ¥0.00，大家放心快乐开玩，记账算AA交给我（小本本记好不尴尬✨）~`,
      transferRemarkTip,
    ].join('\n');
  } else if (transfers.length === 0) {
    playful = [
      `🏕️ 叮~ ${eventTitle}快乐收官！本局共花费 ¥${totalYuan}（共 ${expenses.length} 笔），大家来回垫付刚好完美抵消，全员平账不用转一分钱啦（小本本记好不尴尬✨）🎉`,
      transferRemarkTip,
    ].join('\n');
  } else {
    const allSettled = transfers.every((t) => t.settled);
    const playfulLines = transfers.map((t) =>
      t.settled
        ? `✅ @${t.fromName} ➔ @${t.toName}：¥${formatYuan(t.amountCents)}（已结清，神速点赞👍）`
        : `🧧 @${t.fromName} 麻烦给 @${t.toName} 发个 ¥${formatYuan(t.amountCents)} 小红包/转账哟~`
    );
    const footer = allSettled
      ? '🎉 全员已火速结清！神仙局友太给力啦，期待咱们下次再约🥳！'
      : `🤖 本清单由「秒算拼局AA」自动净额抵消（原 ${rawPairCount} 笔繁琐来回账已压缩至 ${transfers.length} 笔，精确到分不差一分钱），纯算账免开口，转完群里吱一声就好啦🥳！`;

    playful = [
      `🏕️ 叮~ ${eventTitle}快乐收官！本局共花费 ¥${totalYuan}，智能抵消后只需转这几笔就清账啦（小本本记好不尴尬✨）：`,
      ...playfulLines,
      footer,
      transferRemarkTip,
    ].join('\n');
  }

  return { standard, playful };
}

export function computeEventSettlement({ event, members, expenseRows, settledKeySet = new Set() }) {
  const sortedMembers = [...members].sort((a, b) => a.id - b.id);
  const memberById = new Map(sortedMembers.map((m) => [m.id, m]));
  const paidMap = new Map(sortedMembers.map((m) => [m.id, 0]));
  const owedMap = new Map(sortedMembers.map((m) => [m.id, 0]));

  let totalCents = 0;
  let rawPairCount = 0;

  const expenses = expenseRows.map((row) => {
    const rawParticipantIds = JSON.parse(row.participant_ids_json);
    const participantMembers = [...new Set(rawParticipantIds)]
      .map((pid) => memberById.get(pid))
      .filter(Boolean)
      .sort((a, b) => a.id - b.id);

    const participantIds = participantMembers.map((m) => m.id);
    const shares = allocateExpenseShares(row.amount_cents, participantMembers);

    totalCents += row.amount_cents;
    paidMap.set(row.payer_id, (paidMap.get(row.payer_id) || 0) + row.amount_cents);

    for (const share of shares) {
      owedMap.set(share.memberId, (owedMap.get(share.memberId) || 0) + share.shareCents);
      if (share.memberId !== row.payer_id && share.shareCents > 0) {
        rawPairCount += 1;
      }
    }

    const payer = memberById.get(row.payer_id);
    return {
      id: row.id,
      title: row.title,
      amountCents: row.amount_cents,
      payerId: row.payer_id,
      payerName: payer ? payer.name : `#${row.payer_id}`,
      participantIds,
      shares,
    };
  });

  const enrichedMembers = [];
  const debtors = [];
  const creditors = [];
  let netSum = 0;

  for (const m of sortedMembers) {
    const paidCents = paidMap.get(m.id) || 0;
    const owedCents = owedMap.get(m.id) || 0;
    const netCents = paidCents - owedCents;
    netSum += netCents;

    enrichedMembers.push({
      id: m.id,
      name: m.name,
      paidCents,
      owedCents,
      netCents,
    });

    if (netCents < 0) {
      debtors.push({ memberId: m.id, name: m.name, net: netCents });
    } else if (netCents > 0) {
      creditors.push({ memberId: m.id, name: m.name, net: netCents });
    }
  }

  if (netSum !== 0) {
    throw new Error(`Settlement invariant violated: sum(netCents) === ${netSum} (expected 0)`);
  }

  const transfers = [];
  while (debtors.length > 0 && creditors.length > 0) {
    debtors.sort((a, b) => a.net - b.net || a.memberId - b.memberId);
    creditors.sort((a, b) => b.net - a.net || a.memberId - b.memberId);

    const debtor = debtors[0];
    const creditor = creditors[0];
    const amountCents = Math.min(-debtor.net, creditor.net);
    const key = `${debtor.memberId}->${creditor.memberId}`;

    transfers.push({
      key,
      fromId: debtor.memberId,
      fromName: debtor.name,
      toId: creditor.memberId,
      toName: creditor.name,
      amountCents,
      settled: settledKeySet.has(key),
    });

    debtor.net += amountCents;
    creditor.net -= amountCents;

    if (debtor.net === 0) debtors.shift();
    if (creditor.net === 0) creditors.shift();
  }

  const wechatCopy = buildWechatCopy({
    eventTitle: event.title,
    members: enrichedMembers,
    expenses,
    totalCents,
    rawPairCount,
    transfers,
  });

  return {
    ok: true,
    event: { id: event.id, title: event.title },
    members: enrichedMembers,
    expenses,
    summary: {
      totalCents,
      rawPairCount,
      transfers,
      wechatCopy,
    },
  };
}

function initDatabase(dbPath) {
  const resolved = dbPath || process.env.DB_PATH || DEFAULT_DB_PATH;
  if (resolved !== ':memory:') {
    fs.mkdirSync(path.dirname(path.resolve(resolved)), { recursive: true });
  }
  const db = new DatabaseSync(resolved);

  db.exec(`
    CREATE TABLE IF NOT EXISTS events (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      title TEXT NOT NULL,
      created_at TEXT NOT NULL
    );

    CREATE TABLE IF NOT EXISTS members (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      event_id INTEGER NOT NULL,
      name TEXT NOT NULL,
      created_at TEXT NOT NULL
    );

    CREATE TABLE IF NOT EXISTS expenses (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      event_id INTEGER NOT NULL,
      title TEXT NOT NULL,
      amount_cents INTEGER NOT NULL,
      payer_id INTEGER NOT NULL,
      participant_ids_json TEXT NOT NULL,
      client_req_id TEXT,
      created_at TEXT NOT NULL
    );

    CREATE TABLE IF NOT EXISTS settled_transfers (
      event_id INTEGER NOT NULL,
      transfer_key TEXT NOT NULL,
      settled INTEGER NOT NULL DEFAULT 1,
      PRIMARY KEY (event_id, transfer_key)
    );

    CREATE INDEX IF NOT EXISTS idx_members_event_id ON members(event_id);
    CREATE INDEX IF NOT EXISTS idx_expenses_event_id ON expenses(event_id);
    CREATE UNIQUE INDEX IF NOT EXISTS idx_expenses_event_req
      ON expenses(event_id, client_req_id)
      WHERE client_req_id IS NOT NULL;
  `);

  const countRow = db.prepare('SELECT COUNT(*) AS cnt FROM events').get();
  if (!countRow || Number(countRow.cnt) === 0) {
    db.prepare('INSERT INTO events (title, created_at) VALUES (?, ?)').run(
      DEFAULT_EVENT_TITLE,
      new Date().toISOString()
    );
  }

  return db;
}

function withTransaction(db, fn) {
  db.exec('BEGIN IMMEDIATE');
  try {
    const result = fn();
    db.exec('COMMIT');
    return result;
  } catch (err) {
    try {
      db.exec('ROLLBACK');
    } catch {
      // ignore rollback failure if already rolled back
    }
    throw err;
  }
}

class HttpError extends Error {
  constructor(status, code, message) {
    super(message);
    this.status = status;
    this.code = code;
  }
}

function sendJson(res, status, payload, extraHeaders = {}) {
  const body = Buffer.from(JSON.stringify(payload), 'utf8');
  res.writeHead(status, {
    'Content-Type': 'application/json; charset=utf-8',
    'Content-Length': body.length,
    'Cache-Control': 'no-store',
    'X-Content-Type-Options': 'nosniff',
    'X-Frame-Options': 'DENY',
    'Referrer-Policy': 'no-referrer',
    ...extraHeaders,
  });
  res.end(body);
}

function readJsonBody(req) {
  return new Promise((resolve, reject) => {
    const HARD_DESTROY_BYTES = 512 * 1024;
    const contentLengthHeader = req.headers['content-length'];
    const declaredLength =
      contentLengthHeader !== undefined ? Number(contentLengthHeader) : NaN;

    let tooLarge = Number.isFinite(declaredLength) && declaredLength > MAX_BODY_BYTES;
    const chunks = [];
    let totalBytes = 0;
    let settled = false;

    req.on('data', (chunk) => {
      if (settled) return;
      totalBytes += chunk.length;
      if (totalBytes > MAX_BODY_BYTES) {
        tooLarge = true;
        chunks.length = 0;
      }
      if (totalBytes > HARD_DESTROY_BYTES) {
        settled = true;
        reject(new HttpError(413, 'PAYLOAD_TOO_LARGE', '请求体大小超过 16KB 限制'));
        req.resume();
        setImmediate(() => req.destroy());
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
        reject(new HttpError(413, 'PAYLOAD_TOO_LARGE', '请求体大小超过 16KB 限制'));
        return;
      }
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
          reject(new HttpError(400, 'INVALID_JSON', '请求体必须是合法的 JSON 对象'));
          return;
        }
        resolve(parsed);
      } catch {
        reject(new HttpError(400, 'INVALID_JSON', 'JSON 格式解析失败'));
      }
    });

    req.on('error', () => {
      if (settled) return;
      settled = true;
      reject(new HttpError(400, 'BAD_REQUEST', '读取请求流失败'));
    });
  });
}

function serveStaticFile(req, res, rawUrl) {
  const rawPathname = rawUrl.split('?')[0] || '/';
  if (rawPathname.includes('\0')) {
    sendJson(res, 400, { ok: false, code: 'BAD_PATH', error: '非法路径字符' });
    return;
  }

  let decodedPathname;
  try {
    decodedPathname = decodeURIComponent(rawPathname);
  } catch {
    sendJson(res, 400, { ok: false, code: 'BAD_PATH', error: 'URL 编码非法' });
    return;
  }

  if (decodedPathname.includes('\0')) {
    sendJson(res, 400, { ok: false, code: 'BAD_PATH', error: '非法路径字符' });
    return;
  }

  const rawSegments = rawPathname.split(/[\\/]+/);
  const decodedSegments = decodedPathname.split(/[\\/]+/);
  if (rawSegments.includes('..') || decodedSegments.includes('..')) {
    sendJson(res, 403, { ok: false, code: 'FORBIDDEN', error: '禁止越界访问目录' });
    return;
  }

  const relativeTarget = decodedPathname === '/' ? 'index.html' : decodedPathname.replace(/^[/\\]+/, '');
  const resolvedPath = path.resolve(PUBLIC_DIR, relativeTarget);
  const rel = path.relative(PUBLIC_DIR, resolvedPath);

  if (rel.startsWith('..') || path.isAbsolute(rel)) {
    sendJson(res, 403, { ok: false, code: 'FORBIDDEN', error: '禁止越界访问目录' });
    return;
  }

  let stat;
  try {
    stat = fs.statSync(resolvedPath);
  } catch {
    sendJson(res, 404, { ok: false, code: 'NOT_FOUND', error: '请求的静态资源不存在' });
    return;
  }

  if (stat.isDirectory()) {
    const indexInDir = path.resolve(resolvedPath, 'index.html');
    const indexRel = path.relative(PUBLIC_DIR, indexInDir);
    if (indexRel.startsWith('..') || path.isAbsolute(indexRel) || !fs.existsSync(indexInDir)) {
      sendJson(res, 404, { ok: false, code: 'NOT_FOUND', error: '请求的静态资源不存在' });
      return;
    }
    return serveResolvedFile(req, res, indexInDir);
  }

  if (!stat.isFile()) {
    sendJson(res, 404, { ok: false, code: 'NOT_FOUND', error: '请求的静态资源不存在' });
    return;
  }

  return serveResolvedFile(req, res, resolvedPath);
}

function serveResolvedFile(req, res, filePath) {
  const ext = path.extname(filePath).toLowerCase();
  const contentType = MIME_TYPES[ext] || 'application/octet-stream';
  const content = fs.readFileSync(filePath);
  const headers = {
    'Content-Type': contentType,
    'Content-Length': content.length,
    'X-Content-Type-Options': 'nosniff',
    'X-Frame-Options': 'DENY',
    'Referrer-Policy': 'no-referrer',
  };
  if (ext === '.html') {
    headers['Content-Security-Policy'] =
      "default-src 'self'; script-src 'self'; style-src 'self' 'unsafe-inline'; img-src 'self' data:; connect-src 'self'";
  }
  res.writeHead(200, headers);
  if (req.method === 'HEAD') {
    res.end();
  } else {
    res.end(content);
  }
}

export function createApp({ dbPath, rateLimitMax = 150, rateLimitWindowMs = 60_000 } = {}) {
  const db = initDatabase(dbPath);

  const stmts = {
    getEventById: db.prepare('SELECT id, title, created_at FROM events WHERE id = ?'),
    listEventsDesc: db.prepare('SELECT id, title FROM events ORDER BY id DESC'),
    insertEvent: db.prepare('INSERT INTO events (title, created_at) VALUES (?, ?)'),
    listMembersByEvent: db.prepare('SELECT id, event_id, name, created_at FROM members WHERE event_id = ? ORDER BY id ASC'),
    getMemberById: db.prepare('SELECT id, event_id, name FROM members WHERE id = ? AND event_id = ?'),
    insertMember: db.prepare('INSERT INTO members (event_id, name, created_at) VALUES (?, ?, ?)'),
    deleteMember: db.prepare('DELETE FROM members WHERE id = ? AND event_id = ?'),
    listExpensesByEvent: db.prepare(
      'SELECT id, event_id, title, amount_cents, payer_id, participant_ids_json, client_req_id, created_at FROM expenses WHERE event_id = ? ORDER BY id ASC'
    ),
    getExpenseById: db.prepare('SELECT id, event_id FROM expenses WHERE id = ? AND event_id = ?'),
    getExpenseByClientReq: db.prepare(
      'SELECT id FROM expenses WHERE event_id = ? AND client_req_id = ? LIMIT 1'
    ),
    insertExpense: db.prepare(
      'INSERT INTO expenses (event_id, title, amount_cents, payer_id, participant_ids_json, client_req_id, created_at) VALUES (?, ?, ?, ?, ?, ?, ?)'
    ),
    deleteExpense: db.prepare('DELETE FROM expenses WHERE id = ? AND event_id = ?'),
    listSettledByEvent: db.prepare(
      'SELECT transfer_key FROM settled_transfers WHERE event_id = ? AND settled = 1'
    ),
    upsertSettled: db.prepare(
      'INSERT INTO settled_transfers (event_id, transfer_key, settled) VALUES (?, ?, 1) ON CONFLICT(event_id, transfer_key) DO UPDATE SET settled = 1'
    ),
    deleteSettledKey: db.prepare(
      'DELETE FROM settled_transfers WHERE event_id = ? AND transfer_key = ?'
    ),
  };

  function getEventSnapshot(eventId) {
    const event = stmts.getEventById.get(eventId);
    if (!event) return null;
    const members = stmts.listMembersByEvent.all(eventId);
    const expenseRows = stmts.listExpensesByEvent.all(eventId);
    const settledRows = stmts.listSettledByEvent.all(eventId);
    const settledKeySet = new Set(settledRows.map((r) => r.transfer_key));
    return computeEventSettlement({ event, members, expenseRows, settledKeySet });
  }

  function requireEvent(eventId) {
    const event = stmts.getEventById.get(eventId);
    if (!event) {
      throw new HttpError(404, 'NOT_FOUND', '拼局不存在');
    }
    return event;
  }

  function pruneStaleSettledTransfers(eventId, prevSnapshot, nextSnapshot) {
    const settledRows = stmts.listSettledByEvent.all(eventId);
    if (settledRows.length === 0) return;

    const prevNetById = new Map(prevSnapshot.members.map((m) => [m.id, m.netCents]));
    const nextNetById = new Map(nextSnapshot.members.map((m) => [m.id, m.netCents]));
    const prevTransferByKey = new Map(prevSnapshot.summary.transfers.map((t) => [t.key, t]));
    const nextTransferByKey = new Map(nextSnapshot.summary.transfers.map((t) => [t.key, t]));

    for (const row of settledRows) {
      const key = row.transfer_key;
      const prevT = prevTransferByKey.get(key);
      const nextT = nextTransferByKey.get(key);
      const isStale =
        !nextT ||
        !prevT ||
        prevT.amountCents !== nextT.amountCents ||
        prevNetById.get(nextT.fromId) !== nextNetById.get(nextT.fromId) ||
        prevNetById.get(nextT.toId) !== nextNetById.get(nextT.toId);

      if (isStale) {
        stmts.deleteSettledKey.run(eventId, key);
      }
    }
  }

  const rateBuckets = new Map();

  function checkRateLimit(req) {
    if (!(rateLimitMax > 0)) return null;
    const ip = req.socket?.remoteAddress || 'local';
    const now = Date.now();

    if (rateBuckets.size > 2048) {
      for (const [k, bucket] of rateBuckets) {
        if (bucket.resetAt <= now) rateBuckets.delete(k);
      }
    }

    let bucket = rateBuckets.get(ip);
    if (!bucket || bucket.resetAt <= now) {
      bucket = { count: 0, resetAt: now + rateLimitWindowMs };
      rateBuckets.set(ip, bucket);
    }

    bucket.count += 1;
    if (bucket.count > rateLimitMax) {
      return Math.max(1, Math.ceil((bucket.resetAt - now) / 1000));
    }
    return null;
  }

  async function handleApi(req, res, urlObj) {
    const method = req.method || 'GET';
    const pathname = urlObj.pathname.length > 1 ? urlObj.pathname.replace(/\/+$/, '') : urlObj.pathname;

    // GET /api/health
    if (method === 'GET' && pathname === '/api/health') {
      sendJson(res, 200, { ok: true });
      return;
    }

    // GET /api/events
    if (method === 'GET' && pathname === '/api/events') {
      const events = stmts.listEventsDesc.all().map((row) => ({ id: row.id, title: row.title }));
      const requestedId = parsePositiveId(
        urlObj.searchParams.get('activeId') ?? urlObj.searchParams.get('eventId')
      );
      const targetId =
        requestedId && events.some((e) => e.id === requestedId)
          ? requestedId
          : events[0]?.id ?? null;
      const activeEvent = targetId ? getEventSnapshot(targetId) : null;
      sendJson(res, 200, { ok: true, events, activeEvent });
      return;
    }

    // POST /api/events
    if (method === 'POST' && pathname === '/api/events') {
      const body = await readJsonBody(req);
      if (typeof body.title !== 'string') {
        throw new HttpError(400, 'INVALID_TITLE', '请输入拼局名称（1~50个字符）');
      }
      const title = body.title.trim();
      if (title.length < 1 || title.length > MAX_EVENT_TITLE_LEN) {
        throw new HttpError(400, 'INVALID_TITLE', '拼局名称长度需在 1~50 个字符之间');
      }
      const info = stmts.insertEvent.run(title, new Date().toISOString());
      const newEventId = Number(info.lastInsertRowid);
      sendJson(res, 201, getEventSnapshot(newEventId));
      return;
    }

    const segments = pathname.split('/').filter(Boolean); // ['api', 'events', ...]
    if (segments[0] === 'api' && segments[1] === 'events' && segments.length >= 3) {
      const eventId = parsePositiveId(segments[2]);
      if (!eventId) {
        throw new HttpError(404, 'NOT_FOUND', '拼局不存在');
      }

      // GET /api/events/:id
      if (method === 'GET' && segments.length === 3) {
        const snapshot = getEventSnapshot(eventId);
        if (!snapshot) {
          throw new HttpError(404, 'NOT_FOUND', '拼局不存在');
        }
        sendJson(res, 200, snapshot);
        return;
      }

      // GET /api/events/:id/export
      if (method === 'GET' && segments.length === 4 && segments[3] === 'export') {
        const snapshot = getEventSnapshot(eventId);
        if (!snapshot) {
          throw new HttpError(404, 'NOT_FOUND', '拼局不存在');
        }
        sendJson(res, 200, {
          ok: true,
          exportedAt: new Date().toISOString(),
          snapshot,
        });
        return;
      }

      // POST /api/events/:id/members
      if (method === 'POST' && segments.length === 4 && segments[3] === 'members') {
        const body = await readJsonBody(req);
        if (typeof body.name !== 'string') {
          throw new HttpError(400, 'INVALID_MEMBER_NAME', '请输入成员昵称（1~24个字符）');
        }
        const name = body.name.trim();
        if (name.length < 1 || name.length > MAX_MEMBER_NAME_LEN) {
          throw new HttpError(400, 'INVALID_MEMBER_NAME', '成员昵称长度需在 1~24 个字符之间');
        }

        const snapshot = withTransaction(db, () => {
          requireEvent(eventId);
          const existing = stmts.listMembersByEvent.all(eventId);
          const lower = name.toLowerCase();
          if (existing.some((m) => m.name.toLowerCase() === lower)) {
            throw new HttpError(
              409,
              'DUPLICATE_MEMBER',
              '该成员昵称已存在，加个备注区分一下吧'
            );
          }
          if (existing.length >= MAX_MEMBERS_PER_EVENT) {
            throw new HttpError(
              400,
              'MEMBER_LIMIT_EXCEEDED',
              `单个拼局最多支持 ${MAX_MEMBERS_PER_EVENT} 位成员`
            );
          }
          stmts.insertMember.run(eventId, name, new Date().toISOString());
          return getEventSnapshot(eventId);
        });

        sendJson(res, 201, snapshot);
        return;
      }

      // DELETE /api/events/:id/members/:memberId
      if (method === 'DELETE' && segments.length === 5 && segments[3] === 'members') {
        const memberId = parsePositiveId(segments[4]);
        if (!memberId) {
          throw new HttpError(404, 'NOT_FOUND', '成员不存在');
        }

        const snapshot = withTransaction(db, () => {
          requireEvent(eventId);
          const member = stmts.getMemberById.get(memberId, eventId);
          if (!member) {
            throw new HttpError(404, 'NOT_FOUND', '成员不存在');
          }

          const expenseRows = stmts.listExpensesByEvent.all(eventId);
          const inUse = expenseRows.some((exp) => {
            if (exp.payer_id === memberId) return true;
            const pids = JSON.parse(exp.participant_ids_json);
            return Array.isArray(pids) && pids.includes(memberId);
          });

          if (inUse) {
            throw new HttpError(
              409,
              'MEMBER_IN_USE',
              '该成员已关联现存账单（作为垫付人或参与人），请先删除相关账单后再移除'
            );
          }

          stmts.deleteMember.run(memberId, eventId);
          return getEventSnapshot(eventId);
        });

        sendJson(res, 200, snapshot);
        return;
      }

      // POST /api/events/:id/expenses
      if (method === 'POST' && segments.length === 4 && segments[3] === 'expenses') {
        const body = await readJsonBody(req);

        let clientReqId = null;
        if (body.clientReqId !== undefined && body.clientReqId !== null && body.clientReqId !== '') {
          if (typeof body.clientReqId !== 'string' || body.clientReqId.trim().length > 128) {
            throw new HttpError(400, 'INVALID_CLIENT_REQ_ID', 'clientReqId 格式无效');
          }
          clientReqId = body.clientReqId.trim() || null;
        }

        if (typeof body.title !== 'string') {
          throw new HttpError(400, 'INVALID_EXPENSE_TITLE', '请输入消费项目名称');
        }
        const title = body.title.trim();
        if (title.length < 1 || title.length > MAX_EXPENSE_TITLE_LEN) {
          throw new HttpError(
            400,
            'INVALID_EXPENSE_TITLE',
            `消费项目名称长度需在 1~${MAX_EXPENSE_TITLE_LEN} 个字符之间`
          );
        }

        const amountCents = parseAmountCents(body);
        if (amountCents === null) {
          throw new HttpError(
            400,
            'INVALID_AMOUNT',
            '请输入有效金额（¥0.01 ~ ¥100,000.00，最多两位小数）'
          );
        }

        const payerId = parsePositiveId(body.payerId);
        if (!payerId) {
          throw new HttpError(400, 'INVALID_PAYER', '请选择有效的垫付成员');
        }

        if (!Array.isArray(body.participantIds) || body.participantIds.length === 0) {
          throw new HttpError(400, 'INVALID_PARTICIPANTS', '请至少勾选 1 位参与分摊成员');
        }

        const parsedParticipantIds = [];
        for (const rawPid of body.participantIds) {
          const pid = parsePositiveId(rawPid);
          if (!pid) {
            throw new HttpError(400, 'INVALID_PARTICIPANTS', '参与分摊成员标识无效');
          }
          parsedParticipantIds.push(pid);
        }
        const sortedParticipantIds = [...new Set(parsedParticipantIds)].sort((a, b) => a - b);

        const { status, snapshot } = withTransaction(db, () => {
          requireEvent(eventId);

          if (clientReqId) {
            const existingReq = stmts.getExpenseByClientReq.get(eventId, clientReqId);
            if (existingReq) {
              return { status: 200, snapshot: getEventSnapshot(eventId) };
            }
          }

          const members = stmts.listMembersByEvent.all(eventId);
          const validMemberIds = new Set(members.map((m) => m.id));

          if (!validMemberIds.has(payerId)) {
            throw new HttpError(400, 'UNKNOWN_MEMBER', '垫付成员不在当前拼局中');
          }
          for (const pid of sortedParticipantIds) {
            if (!validMemberIds.has(pid)) {
              throw new HttpError(400, 'UNKNOWN_MEMBER', '参与分摊成员不在当前拼局中');
            }
          }

          const prevSnapshot = getEventSnapshot(eventId);

          stmts.insertExpense.run(
            eventId,
            title,
            amountCents,
            payerId,
            JSON.stringify(sortedParticipantIds),
            clientReqId,
            new Date().toISOString()
          );

          const rawNextSnapshot = getEventSnapshot(eventId);
          pruneStaleSettledTransfers(eventId, prevSnapshot, rawNextSnapshot);

          return { status: 201, snapshot: getEventSnapshot(eventId) };
        });

        sendJson(res, status, snapshot);
        return;
      }

      // DELETE /api/events/:id/expenses/:expenseId
      if (method === 'DELETE' && segments.length === 5 && segments[3] === 'expenses') {
        const expenseId = parsePositiveId(segments[4]);
        if (!expenseId) {
          throw new HttpError(404, 'NOT_FOUND', '账单记录不存在');
        }

        const snapshot = withTransaction(db, () => {
          requireEvent(eventId);
          const existingExp = stmts.getExpenseById.get(expenseId, eventId);
          if (!existingExp) {
            throw new HttpError(404, 'NOT_FOUND', '账单记录不存在');
          }

          const prevSnapshot = getEventSnapshot(eventId);
          stmts.deleteExpense.run(expenseId, eventId);
          const rawNextSnapshot = getEventSnapshot(eventId);
          pruneStaleSettledTransfers(eventId, prevSnapshot, rawNextSnapshot);

          return getEventSnapshot(eventId);
        });

        sendJson(res, 200, snapshot);
        return;
      }

      // POST /api/events/:id/transfers/toggle
      if (
        method === 'POST' &&
        segments.length === 5 &&
        segments[3] === 'transfers' &&
        segments[4] === 'toggle'
      ) {
        const body = await readJsonBody(req);
        if (typeof body.key !== 'string' || !/^[1-9]\d*->[1-9]\d*$/.test(body.key.trim())) {
          throw new HttpError(400, 'INVALID_TRANSFER_KEY', '无效的转账标识');
        }
        const key = body.key.trim();

        if (body.settled !== undefined && typeof body.settled !== 'boolean') {
          throw new HttpError(400, 'INVALID_SETTLED_FLAG', 'settled 参数必须为布尔值');
        }

        const snapshot = withTransaction(db, () => {
          requireEvent(eventId);
          const current = getEventSnapshot(eventId);
          const matched = current.summary.transfers.find((t) => t.key === key);
          if (!matched) {
            throw new HttpError(400, 'INVALID_TRANSFER_KEY', '该笔转账不存在或账目已更新');
          }

          const targetSettled =
            typeof body.settled === 'boolean' ? body.settled : !matched.settled;

          if (targetSettled) {
            stmts.upsertSettled.run(eventId, key);
          } else {
            stmts.deleteSettledKey.run(eventId, key);
          }

          return getEventSnapshot(eventId);
        });

        sendJson(res, 200, snapshot);
        return;
      }
    }

    throw new HttpError(404, 'NOT_FOUND', 'API 接口不存在');
  }

  const server = http.createServer(async (req, res) => {
    try {
      const retryAfterSec = checkRateLimit(req);
      if (retryAfterSec !== null) {
        sendJson(
          res,
          429,
          { ok: false, code: 'RATE_LIMITED', error: '请求过于频繁，请稍后再试' },
          { 'Retry-After': String(retryAfterSec) }
        );
        return;
      }

      const rawUrl = req.url || '/';
      const urlObj = new URL(rawUrl, 'http://localhost');

      if (urlObj.pathname === '/api' || urlObj.pathname.startsWith('/api/')) {
        await handleApi(req, res, urlObj);
        return;
      }

      if (req.method === 'GET' || req.method === 'HEAD') {
        serveStaticFile(req, res, rawUrl);
        return;
      }

      sendJson(res, 405, { ok: false, code: 'METHOD_NOT_ALLOWED', error: '不允许的请求方法' });
    } catch (err) {
      if (err instanceof HttpError) {
        const extraHeaders = err.status === 413 ? { Connection: 'close' } : {};
        sendJson(res, err.status, { ok: false, code: err.code, error: err.message }, extraHeaders);
        return;
      }
      sendJson(res, 500, { ok: false, code: 'INTERNAL_ERROR', error: '服务器内部错误' });
    }
  });

  let closed = false;
  function close() {
    if (closed) return Promise.resolve();
    closed = true;

    const closeDb = () => {
      try {
        db.close();
      } catch {
        // ignore if already closed
      }
    };

    if (!server.listening) {
      closeDb();
      return Promise.resolve();
    }

    return new Promise((resolve) => {
      server.closeAllConnections?.();
      server.close(() => {
        closeDb();
        resolve();
      });
    });
  }

  return { server, db, close };
}
