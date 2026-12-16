// Entrelíneas · servidor propio (Node 22, sin dependencias externas)
// API REST + SSE en tiempo real + SQLite (node:sqlite) + PDFs en disco.
import http from 'node:http';
import fs from 'node:fs';
import path from 'node:path';
import crypto from 'node:crypto';
import { DatabaseSync } from 'node:sqlite';
import { fileURLToPath } from 'node:url';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const PORT = Number(process.env.PORT || 8787);
const DATA = path.resolve(process.env.DATA_DIR || path.join(__dirname, '..', 'data'));
const DIST = path.resolve(process.env.DIST_DIR || path.join(__dirname, '..', 'dist'));
const MAX_PDF = 120 * 1024 * 1024;

for (const d of ['files', 'covers', 'tmp']) fs.mkdirSync(path.join(DATA, d), { recursive: true });

// ───────────────────────── secreto + base de datos ─────────────────────────
const secretPath = path.join(DATA, '.secret');
if (!fs.existsSync(secretPath)) fs.writeFileSync(secretPath, crypto.randomBytes(48).toString('hex'), { mode: 0o600 });
const SECRET = process.env.JWT_SECRET || fs.readFileSync(secretPath, 'utf8');

const db = new DatabaseSync(path.join(DATA, 'entrelineas.db'));
db.exec(`
PRAGMA journal_mode = WAL;
PRAGMA foreign_keys = ON;
PRAGMA synchronous = NORMAL;
CREATE TABLE IF NOT EXISTS users(
  id TEXT PRIMARY KEY, email TEXT UNIQUE NOT NULL, handle TEXT UNIQUE NOT NULL, name TEXT NOT NULL,
  pass TEXT NOT NULL, avatar TEXT NOT NULL DEFAULT 'gato', color TEXT NOT NULL DEFAULT 'rosa',
  goal_pages INTEGER NOT NULL DEFAULT 10, created_at INTEGER NOT NULL
);
CREATE TABLE IF NOT EXISTS books(
  id TEXT PRIMARY KEY, owner_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  title TEXT NOT NULL, author TEXT NOT NULL DEFAULT '', pages INTEGER NOT NULL DEFAULT 0,
  file_id TEXT NOT NULL, has_cover INTEGER NOT NULL DEFAULT 0, color TEXT NOT NULL DEFAULT 'rosa',
  size INTEGER NOT NULL DEFAULT 0, origin TEXT NOT NULL DEFAULT 'upload', from_user TEXT, created_at INTEGER NOT NULL
);
CREATE INDEX IF NOT EXISTS books_owner ON books(owner_id);
CREATE TABLE IF NOT EXISTS loans(
  id TEXT PRIMARY KEY, book_id TEXT NOT NULL REFERENCES books(id) ON DELETE CASCADE,
  lender_id TEXT NOT NULL, borrower_id TEXT NOT NULL, due_at INTEGER NOT NULL, created_at INTEGER NOT NULL,
  returned_at INTEGER, notified INTEGER NOT NULL DEFAULT 0
);
CREATE INDEX IF NOT EXISTS loans_book ON loans(book_id);
CREATE INDEX IF NOT EXISTS loans_borrower ON loans(borrower_id);
CREATE TABLE IF NOT EXISTS rooms(
  id TEXT PRIMARY KEY, code TEXT UNIQUE NOT NULL, name TEXT NOT NULL, host_id TEXT NOT NULL,
  book_id TEXT, page INTEGER NOT NULL DEFAULT 1, status TEXT NOT NULL DEFAULT 'lobby',
  created_at INTEGER NOT NULL, started_at INTEGER, last_turn_at INTEGER
);
CREATE TABLE IF NOT EXISTS room_members(
  room_id TEXT NOT NULL REFERENCES rooms(id) ON DELETE CASCADE, user_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  joined_at INTEGER NOT NULL, vote TEXT, PRIMARY KEY(room_id, user_id)
);
CREATE TABLE IF NOT EXISTS progress(
  user_id TEXT NOT NULL, book_id TEXT NOT NULL REFERENCES books(id) ON DELETE CASCADE,
  page INTEGER NOT NULL DEFAULT 1, finished INTEGER NOT NULL DEFAULT 0, updated_at INTEGER NOT NULL,
  PRIMARY KEY(user_id, book_id)
);
CREATE TABLE IF NOT EXISTS sessions(
  id INTEGER PRIMARY KEY AUTOINCREMENT, user_id TEXT NOT NULL, book_id TEXT, room_id TEXT,
  pages INTEGER NOT NULL DEFAULT 0, seconds INTEGER NOT NULL DEFAULT 0, day TEXT NOT NULL, hour INTEGER NOT NULL DEFAULT 12,
  created_at INTEGER NOT NULL
);
CREATE INDEX IF NOT EXISTS sessions_user_day ON sessions(user_id, day);
CREATE INDEX IF NOT EXISTS sessions_room ON sessions(room_id);
CREATE TABLE IF NOT EXISTS achievements(
  user_id TEXT NOT NULL, key TEXT NOT NULL, unlocked_at INTEGER NOT NULL, PRIMARY KEY(user_id, key)
);
CREATE TABLE IF NOT EXISTS inbox(
  id TEXT PRIMARY KEY, user_id TEXT NOT NULL, kind TEXT NOT NULL, title TEXT NOT NULL, body TEXT NOT NULL DEFAULT '',
  data TEXT, read INTEGER NOT NULL DEFAULT 0, created_at INTEGER NOT NULL
);
CREATE INDEX IF NOT EXISTS inbox_user ON inbox(user_id, created_at);
CREATE TABLE IF NOT EXISTS friendships(
  user_id TEXT NOT NULL, friend_id TEXT NOT NULL, status TEXT NOT NULL, pinned INTEGER NOT NULL DEFAULT 0, created_at INTEGER NOT NULL,
  PRIMARY KEY(user_id, friend_id)
);
CREATE TABLE IF NOT EXISTS room_sessions(
  id TEXT PRIMARY KEY, room_id TEXT NOT NULL, room_name TEXT, book_id TEXT, book_title TEXT, started_at INTEGER NOT NULL,
  ended_at INTEGER, start_page INTEGER, end_page INTEGER, summary TEXT
);
CREATE TABLE IF NOT EXISTS room_session_members(
  session_id TEXT NOT NULL, user_id TEXT NOT NULL, pages INTEGER NOT NULL DEFAULT 0, seconds INTEGER NOT NULL DEFAULT 0,
  PRIMARY KEY(session_id, user_id)
);
CREATE TABLE IF NOT EXISTS room_turns(
  id INTEGER PRIMARY KEY AUTOINCREMENT, session_id TEXT NOT NULL, page INTEGER NOT NULL, elapsed INTEGER NOT NULL, votes TEXT NOT NULL, created_at INTEGER NOT NULL
);
CREATE INDEX IF NOT EXISTS room_turns_session ON room_turns(session_id);
`);
// migraciones ligeras (ignoran "columna duplicada")
for (const sql of [
  'ALTER TABLE users ADD COLUMN share_activity INTEGER NOT NULL DEFAULT 1',
  'ALTER TABLE users ADD COLUMN act_title TEXT', 'ALTER TABLE users ADD COLUMN act_page INTEGER', 'ALTER TABLE users ADD COLUMN act_pages INTEGER',
  'ALTER TABLE users ADD COLUMN act_at INTEGER', 'ALTER TABLE users ADD COLUMN act_room INTEGER NOT NULL DEFAULT 0',
  'ALTER TABLE rooms ADD COLUMN call_book TEXT', 'ALTER TABLE rooms ADD COLUMN call_page INTEGER', 'ALTER TABLE rooms ADD COLUMN call_at INTEGER',
  'ALTER TABLE rooms ADD COLUMN session_id TEXT',
  'ALTER TABLE room_members ADD COLUMN vote_at INTEGER', 'ALTER TABLE room_members ADD COLUMN ready INTEGER NOT NULL DEFAULT 0',
]) { try { db.exec(sql); } catch { /* ya existe */ } }
const MAX_ROOM = 10;

const q = (sql) => db.prepare(sql);
const tx = (fn) => {
  db.exec('BEGIN');
  try { const r = fn(); db.exec('COMMIT'); return r; } catch (e) { db.exec('ROLLBACK'); throw e; }
};
const now = () => Date.now();
const uid = () => crypto.randomUUID();

// ───────────────────────── utilidades ─────────────────────────
class HttpError extends Error { constructor(status, msg) { super(msg); this.status = status; } }
const bad = (m, s = 400) => { throw new HttpError(s, m); };

const b64 = (b) => Buffer.from(b).toString('base64url');
function signToken(userId) {
  const body = b64(JSON.stringify({ u: userId, e: now() + 1000 * 60 * 60 * 24 * 90 }));
  const sig = crypto.createHmac('sha256', SECRET).update(body).digest('base64url');
  return `${body}.${sig}`;
}
function verifyToken(tok) {
  if (!tok || typeof tok !== 'string') return null;
  const [body, sig] = tok.split('.');
  if (!body || !sig) return null;
  const good = crypto.createHmac('sha256', SECRET).update(body).digest('base64url');
  const a = Buffer.from(sig), b = Buffer.from(good);
  if (a.length !== b.length || !crypto.timingSafeEqual(a, b)) return null;
  try {
    const p = JSON.parse(Buffer.from(body, 'base64url').toString());
    return p.e > now() ? p.u : null;
  } catch { return null; }
}
function hashPass(pw) {
  const salt = crypto.randomBytes(16);
  return `${salt.toString('hex')}:${crypto.scryptSync(pw, salt, 64).toString('hex')}`;
}
function checkPass(pw, stored) {
  const [s, h] = stored.split(':');
  const test = crypto.scryptSync(pw, Buffer.from(s, 'hex'), 64);
  const real = Buffer.from(h, 'hex');
  return test.length === real.length && crypto.timingSafeEqual(test, real);
}

const hits = new Map();
function rateLimit(ip, key, max, windowMs) {
  const k = `${key}:${ip}`;
  const t = now();
  const arr = (hits.get(k) || []).filter((x) => t - x < windowMs);
  arr.push(t);
  hits.set(k, arr);
  if (arr.length > max) bad('Demasiados intentos, espera un momento 💤', 429);
}
setInterval(() => { const t = now(); for (const [k, v] of hits) if (!v.some((x) => t - x < 600000)) hits.delete(k); }, 300000).unref();

const CORS = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Headers': 'Authorization, Content-Type, X-Title, X-Author, X-Pages, X-Color',
  'Access-Control-Allow-Methods': 'GET,POST,PUT,PATCH,DELETE,OPTIONS',
  'Access-Control-Max-Age': '86400',
  'Access-Control-Expose-Headers': 'Content-Range, Accept-Ranges, Content-Length',
};
function send(res, status, body, headers = {}) {
  const data = typeof body === 'string' || Buffer.isBuffer(body) ? body : JSON.stringify(body);
  res.writeHead(status, { 'Content-Type': 'application/json; charset=utf-8', ...CORS, ...headers });
  res.end(data);
}
function readJson(req, limit = 200_000) {
  return new Promise((resolve, reject) => {
    let size = 0; const chunks = [];
    req.on('data', (c) => { size += c.length; if (size > limit) { reject(new HttpError(413, 'Demasiado grande')); req.destroy(); } else chunks.push(c); });
    req.on('end', () => {
      if (!chunks.length) return resolve({});
      try { resolve(JSON.parse(Buffer.concat(chunks).toString())); } catch { reject(new HttpError(400, 'JSON inválido')); }
    });
    req.on('error', reject);
  });
}
function readToFile(req, dest, limit) {
  return new Promise((resolve, reject) => {
    const out = fs.createWriteStream(dest);
    let size = 0, head = null, failed = false;
    const fail = (e) => { if (failed) return; failed = true; out.destroy(); fs.rm(dest, () => {}); reject(e); };
    req.on('data', (c) => {
      size += c.length;
      if (!head) head = c.subarray(0, 5).toString('latin1');
      if (size > limit) { fail(new HttpError(413, 'El PDF es demasiado grande (máx. 120 MB)')); req.destroy(); }
    });
    req.on('error', fail);
    req.pipe(out);
    out.on('finish', () => {
      if (failed) return;
      if (head !== '%PDF-') { fs.rm(dest, () => {}); return reject(new HttpError(415, 'Solo se aceptan archivos PDF')); }
      resolve(size);
    });
    out.on('error', fail);
  });
}

// ───────────────────────── tiempo real (SSE) ─────────────────────────
const streams = new Map(); // userId -> Set(res)
function emit(userIds, payload) {
  const line = `data: ${JSON.stringify(payload)}\n\n`;
  for (const id of new Set(userIds)) for (const r of streams.get(id) || []) { try { r.write(line); } catch {} }
}
setInterval(() => { for (const set of streams.values()) for (const r of set) { try { r.write(': 💗\n\n'); } catch {} } }, 20000).unref();

// presencia en sala: roomId -> Map(userId -> lastSeen)
const presence = new Map();
const PRESENCE_TTL = 26000;
function present(roomId, readerOnly = false) {
  const m = presence.get(roomId); const t = now(); const out = new Set();
  if (m) for (const [u, p] of m) if (t - p.ts < PRESENCE_TTL && (!readerOnly || p.mode === 'reader')) out.add(u);
  return out;
}
function setPresence(roomId, userId, here, mode = 'lobby') {
  let m = presence.get(roomId);
  if (!m) presence.set(roomId, (m = new Map()));
  const prev = m.get(userId);
  const was = !!prev && now() - prev.ts < PRESENCE_TTL;
  if (here) m.set(userId, { ts: now(), mode }); else m.delete(userId);
  return was !== here || (was && here && prev.mode !== mode);
}

// ───────────────────────── logros ─────────────────────────
const ACHIEVEMENTS = {
  first_book: 'Primer libro subido', first_page: 'Primera página', first_room: 'Primera sala',
  first_together: 'Primera página juntos', streak_3: '3 días seguidos', streak_7: 'Una semana entera',
  streak_14: 'Dos semanas', streak_30: 'Un mes de lectura', streak_100: 'Cien días', pages_100: '100 páginas',
  pages_500: '500 páginas', pages_1000: '1000 páginas', finish_book: 'Libro terminado', finish_3: 'Tres libros terminados',
  night_owl: 'Búho nocturno', early_bird: 'Madrugador', together_hour: 'Una hora juntos', gift_given: 'Regalo con cariño',
  lend_given: 'Prestador generoso', copy_given: 'Doble ración', library_10: 'Biblioteca de 10',
};
function unlock(userId, key) {
  if (!ACHIEVEMENTS[key]) return false;
  const r = q('INSERT OR IGNORE INTO achievements(user_id,key,unlocked_at) VALUES(?,?,?)').run(userId, key, now());
  if (!r.changes) return false;
  pushInbox(userId, 'achievement', '¡Trofeo desbloqueado!', ACHIEVEMENTS[key], { key });
  emit([userId], { t: 'achievement', key, title: ACHIEVEMENTS[key] });
  return true;
}
function pushInbox(userId, kind, title, body = '', data = null) {
  const item = { id: uid(), user_id: userId, kind, title, body, data: data ? JSON.stringify(data) : null, read: 0, created_at: now() };
  q('INSERT INTO inbox(id,user_id,kind,title,body,data,read,created_at) VALUES(?,?,?,?,?,?,0,?)').run(item.id, userId, kind, title, body, item.data, item.created_at);
  emit([userId], { t: 'inbox', item: { ...item, data } });
}

function daysSet(userId) {
  return q('SELECT day, SUM(pages) p, SUM(seconds) s FROM sessions WHERE user_id=? GROUP BY day HAVING p>0 OR s>=60').all(userId);
}
const dayStr = (d) => `${d.getUTCFullYear()}-${String(d.getUTCMonth() + 1).padStart(2, '0')}-${String(d.getUTCDate()).padStart(2, '0')}`;
function addDays(day, n) { const d = new Date(day + 'T00:00:00Z'); d.setUTCDate(d.getUTCDate() + n); return dayStr(d); }
function streakOf(days, today) {
  const set = new Set(days);
  let cur = 0, cursor = set.has(today) ? today : addDays(today, -1);
  while (set.has(cursor)) { cur++; cursor = addDays(cursor, -1); }
  const sorted = [...set].sort(); let best = 0, run = 0, prev = null;
  for (const d of sorted) { run = prev && addDays(prev, 1) === d ? run + 1 : 1; best = Math.max(best, run); prev = d; }
  return { current: cur, best: Math.max(best, cur), todayDone: set.has(today) };
}
function checkAchievements(userId, today, hour) {
  const tot = q('SELECT COALESCE(SUM(pages),0) p FROM sessions WHERE user_id=?').get(userId).p;
  if (tot >= 1) unlock(userId, 'first_page');
  if (tot >= 100) unlock(userId, 'pages_100');
  if (tot >= 500) unlock(userId, 'pages_500');
  if (tot >= 1000) unlock(userId, 'pages_1000');
  const st = streakOf(daysSet(userId).map((d) => d.day), today);
  for (const n of [3, 7, 14, 30, 100]) if (st.best >= n) unlock(userId, `streak_${n}`);
  const fin = q('SELECT COUNT(*) c FROM progress WHERE user_id=? AND finished=1').get(userId).c;
  if (fin >= 1) unlock(userId, 'finish_book');
  if (fin >= 3) unlock(userId, 'finish_3');
  const tog = q('SELECT COALESCE(SUM(seconds),0) s, COALESCE(SUM(pages),0) p FROM sessions WHERE user_id=? AND room_id IS NOT NULL').get(userId);
  if (tog.p >= 1) unlock(userId, 'first_together');
  if (tog.s >= 3600) unlock(userId, 'together_hour');
  if (hour >= 23 || hour < 4) { if (q('SELECT 1 FROM sessions WHERE user_id=? AND pages>0 AND (hour>=23 OR hour<4) LIMIT 1').get(userId)) unlock(userId, 'night_owl'); }
  if (hour >= 4 && hour < 7) unlock(userId, 'early_bird');
}

// ───────────────────────── modelos ─────────────────────────
const pubUser = (u) => u && ({ id: u.id, name: u.name, handle: u.handle, avatar: u.avatar, color: u.color });
const meUser = (u) => ({ ...pubUser(u), email: u.email, goal_pages: u.goal_pages, share_activity: !!u.share_activity });
const bookRow = (b, extra = {}) => ({
  id: b.id, owner_id: b.owner_id, title: b.title, author: b.author, pages: b.pages, has_cover: !!b.has_cover,
  color: b.color, origin: b.origin, from_user: b.from_user, created_at: b.created_at, ...extra,
});
function activeLoan(bookId) {
  return q('SELECT * FROM loans WHERE book_id=? AND returned_at IS NULL AND due_at>?').get(bookId, now());
}
function isMember(roomId, userId) {
  return !!q('SELECT 1 FROM room_members WHERE room_id=? AND user_id=?').get(roomId, userId);
}
function shareRoom(a, b) {
  return !!q('SELECT 1 FROM room_members x JOIN room_members y ON x.room_id=y.room_id WHERE x.user_id=? AND y.user_id=?').get(a, b);
}
function canReadFile(userId, book) {
  if (book.owner_id === userId) return !activeLoan(book.id);
  const loan = activeLoan(book.id);
  if (loan && loan.borrower_id === userId) return true;
  if (loan) return false;
  return !!q(`SELECT 1 FROM rooms r JOIN room_members m ON m.room_id=r.id WHERE r.book_id=? AND m.user_id=?`).get(book.id, userId);
}
function canSeeBook(userId, book) {
  return book.owner_id === userId || shareRoom(userId, book.owner_id) || !!q('SELECT 1 FROM loans WHERE book_id=? AND borrower_id=?').get(book.id, userId);
}

function roomState(roomId) {
  const r = q('SELECT * FROM rooms WHERE id=?').get(roomId);
  if (!r) return null;
  const pres = present(roomId); const readers = present(roomId, true);
  const members = q(`SELECT u.*, m.vote, m.ready, m.joined_at FROM room_members m JOIN users u ON u.id=m.user_id WHERE m.room_id=? ORDER BY m.joined_at`).all(roomId)
    .map((u) => ({ ...pubUser(u), vote: u.vote, ready: u.ready, present: pres.has(u.id), reading: readers.has(u.id), host: u.id === r.host_id }));
  const callBook = r.call_book ? q('SELECT * FROM books WHERE id=?').get(r.call_book) : null;
  const book = r.book_id ? q('SELECT * FROM books WHERE id=?').get(r.book_id) : null;
  return {
    id: r.id, code: r.code, name: r.name, host_id: r.host_id, status: r.status, page: r.page,
    book: book ? bookRow(book) : null, members, started_at: r.started_at, created_at: r.created_at, max: MAX_ROOM,
    call: callBook ? { book: bookRow(callBook), page: r.call_page || 1, at: r.call_at } : null,
  };
}
function broadcastRoom(roomId, extra = {}) {
  const st = roomState(roomId);
  if (!st) return;
  emit(st.members.map((m) => m.id), { t: 'room', id: roomId, state: st, ...extra });
}

const roomCodeAlphabet = 'ABCDEFGHJKMNPQRSTUVWXYZ23456789';
function newRoomCode() {
  for (let i = 0; i < 20; i++) {
    let c = ''; for (let j = 0; j < 6; j++) c += roomCodeAlphabet[crypto.randomInt(roomCodeAlphabet.length)];
    if (!q('SELECT 1 FROM rooms WHERE code=?').get(c)) return c;
  }
  return uid().slice(0, 8).toUpperCase();
}

// ───────────────────────── actividad de amistades ─────────────────────────
function touchActivity(userId, book, page, inRoom) {
  if (!book) return;
  q('UPDATE users SET act_title=?, act_page=?, act_pages=?, act_at=?, act_room=? WHERE id=?').run(book.title, page, book.pages || 0, now(), inRoom ? 1 : 0, userId);
  const fr = q("SELECT user_id FROM friendships WHERE friend_id=? AND status='accepted'").all(userId).map((x) => x.user_id);
  if (fr.length) emit(fr, { t: 'friends' });
}

// ───────────────────────── fin de sesión + resumen ─────────────────────────
function endSession(roomId, auto = false) {
  const r = q('SELECT * FROM rooms WHERE id=?').get(roomId);
  if (!r || r.status !== 'reading') return null;
  const s = r.session_id ? q('SELECT * FROM room_sessions WHERE id=?').get(r.session_id) : null;
  q("UPDATE rooms SET status='lobby', session_id=NULL, call_book=NULL, call_page=NULL, call_at=NULL WHERE id=?").run(r.id);
  q('UPDATE room_members SET vote=NULL, vote_at=NULL, ready=0 WHERE room_id=?').run(r.id);
  let summary = null;
  if (s && !s.ended_at) {
    const t = now();
    const turns = q('SELECT * FROM room_turns WHERE session_id=? ORDER BY id').all(s.id);
    const mem = q('SELECT user_id, pages, seconds FROM room_session_members WHERE session_id=?').all(s.id);
    const per = {};
    for (const m of mem) per[m.user_id] = { pages: m.pages, seconds: m.seconds, firsts: 0, ms: [] };
    let fastest = null, slowest = null, active = 0;
    for (const tr of turns) {
      active += tr.elapsed;
      const entries = Object.entries(JSON.parse(tr.votes)).sort((a, b) => a[1] - b[1]);
      entries.forEach(([u, ms], i) => { per[u] ||= { pages: 0, seconds: 0, firsts: 0, ms: [] }; per[u].ms.push(ms); if (i === 0 && entries.length > 1) per[u].firsts++; });
      if (!fastest || tr.elapsed < fastest.seconds) fastest = { page: tr.page, seconds: tr.elapsed };
      if (!slowest || tr.elapsed > slowest.seconds) slowest = { page: tr.page, seconds: tr.elapsed };
    }
    const people = Object.entries(per).map(([id, p]) => {
      const u = q('SELECT * FROM users WHERE id=?').get(id);
      return { ...pubUser(u), pages: p.pages, seconds: p.seconds, firsts: p.firsts, avg_ms: p.ms.length ? Math.round(p.ms.reduce((a, b) => a + b, 0) / p.ms.length) : null };
    });
    const withMs = people.filter((p) => p.avg_ms !== null);
    const speedster = withMs.length > 1 ? [...withMs].sort((a, b) => a.avg_ms - b.avg_ms)[0].id : null;
    const mostFirsts = people.length > 1 ? [...people].sort((a, b) => b.firsts - a.firsts)[0] : null;
    const book = r.book_id ? q('SELECT pages FROM books WHERE id=?').get(r.book_id) : null;
    summary = {
      id: s.id, room_id: r.id, room_name: r.name, book: { id: s.book_id, title: s.book_title }, started_at: s.started_at, ended_at: t,
      duration: Math.round((t - s.started_at) / 1000), reading_seconds: active, pages: turns.length, start_page: s.start_page, end_page: r.page,
      total_pages: book?.pages || 0, finished: !!(book?.pages && r.page >= book.pages), avg_page_seconds: turns.length ? Math.round(active / turns.length) : 0,
      fastest, slowest, people, speedster, first_most: mostFirsts && mostFirsts.firsts > 0 ? mostFirsts.id : null, auto,
    };
    q('UPDATE room_sessions SET ended_at=?, end_page=?, summary=? WHERE id=?').run(t, r.page, JSON.stringify(summary), s.id);
    if (!turns.length && summary.duration < 20) summary = null;
  }
  broadcastRoom(r.id, { stopped: true, summary });
  return summary;
}
function beginReading(r, b, page, host) {
  const t = now();
  const sid = uid();
  q('UPDATE room_members SET vote=NULL, vote_at=NULL WHERE room_id=?').run(r.id);
  q("UPDATE rooms SET book_id=?, page=?, status='reading', started_at=?, last_turn_at=?, session_id=?, call_book=NULL, call_page=NULL, call_at=NULL WHERE id=?").run(b.id, page, t, t, sid, r.id);
  q('INSERT INTO room_sessions(id,room_id,room_name,book_id,book_title,started_at,start_page) VALUES(?,?,?,?,?,?,?)').run(sid, r.id, r.name, b.id, b.title, t, page);
  for (const m of q('SELECT user_id, ready FROM room_members WHERE room_id=? AND user_id<>?').all(r.id, host.id)) {
    if (m.ready !== 1) pushInbox(m.user_id, 'room_start', `${host.name} empezó a leer`, `«${b.title}» · página ${page}. ¡Únete!`, { room_id: r.id });
  }
  q('UPDATE room_members SET ready=0 WHERE room_id=?').run(r.id);
  touchActivity(host.id, b, page, true);
  broadcastRoom(r.id, { started: true });
}

// ───────────────────────── páginas compartidas ─────────────────────────
// Cada lector presente debe votar la misma dirección; entonces la página avanza.
function evaluateRoom(roomId, hour = 12, day = null) {
  const r = q('SELECT * FROM rooms WHERE id=?').get(roomId);
  if (!r || r.status !== 'reading' || !r.book_id) return false;
  const book = q('SELECT * FROM books WHERE id=?').get(r.book_id);
  const pres = present(roomId, true);
  const voters = q('SELECT user_id, vote, vote_at FROM room_members WHERE room_id=?').all(roomId);
  const required = voters.filter((v) => pres.has(v.user_id));
  if (!required.length) return false;
  const dir = required[0].vote;
  if (!dir || !required.every((v) => v.vote === dir)) return false;
  const total = Math.max(book?.pages || 1, 1);
  const next = Math.min(total, Math.max(1, r.page + (dir === 'next' ? 1 : -1)));
  const t = now();
  const elapsed = Math.min(300, Math.max(3, Math.round((t - (r.last_turn_at || r.started_at || t)) / 1000)));
  const pageStart = r.last_turn_at || r.started_at || t;
  tx(() => {
    q('UPDATE rooms SET page=?, last_turn_at=? WHERE id=?').run(next, t, roomId);
    q('UPDATE room_members SET vote=NULL, vote_at=NULL WHERE room_id=?').run(roomId);
    if (r.session_id && dir === 'next' && next !== r.page) {
      const votes = {}; for (const v of required) votes[v.user_id] = Math.max(0, (v.vote_at || t) - pageStart);
      q('INSERT INTO room_turns(session_id,page,elapsed,votes,created_at) VALUES(?,?,?,?,?)').run(r.session_id, r.page, elapsed, JSON.stringify(votes), t);
      for (const v of required) q(`INSERT INTO room_session_members(session_id,user_id,pages,seconds) VALUES(?,?,1,?)
        ON CONFLICT(session_id,user_id) DO UPDATE SET pages=pages+1, seconds=seconds+excluded.seconds`).run(r.session_id, v.user_id, elapsed);
    }
    for (const v of required) {
      if (next !== r.page && dir === 'next') {
        const dd = day || dayStr(new Date());
        q('INSERT INTO sessions(user_id,book_id,room_id,pages,seconds,day,hour,created_at) VALUES(?,?,?,?,?,?,?,?)')
          .run(v.user_id, r.book_id, roomId, 1, elapsed, dd, hour, t);
      }
      const fin = next >= total ? 1 : 0;
      q(`INSERT INTO progress(user_id,book_id,page,finished,updated_at) VALUES(?,?,?,?,?)
         ON CONFLICT(user_id,book_id) DO UPDATE SET page=excluded.page, finished=MAX(finished, excluded.finished), updated_at=excluded.updated_at`)
        .run(v.user_id, r.book_id, next, fin, t);
    }
  });
  for (const v of required) { checkAchievements(v.user_id, day || dayStr(new Date()), hour); touchActivity(v.user_id, book, next, true); }
  broadcastRoom(roomId, { turn: { dir, from: r.page, to: next } });
  if (next >= total && dir === 'next') {
    for (const v of required) pushInbox(v.user_id, 'finished', '¡Terminaron el libro juntos!', book.title, { book_id: book.id });
    setTimeout(() => endSession(roomId, true), 1800);
  }
  return true;
}
setInterval(() => { // si un lector se desconecta, los demás no se quedan esperando
  for (const r of q("SELECT id FROM rooms WHERE status='reading'").all()) {
    if (present(r.id, true).size) evaluateRoom(r.id);
  }
  // préstamos vencidos
  for (const l of q('SELECT l.*, b.title FROM loans l JOIN books b ON b.id=l.book_id WHERE l.returned_at IS NULL AND l.due_at<=? AND l.notified=0').all(now())) {
    q('UPDATE loans SET notified=1, returned_at=? WHERE id=?').run(now(), l.id);
    pushInbox(l.lender_id, 'loan', 'Tu libro volvió a casa', `«${l.title}» ya está otra vez en tu biblioteca`, { book_id: l.book_id });
    pushInbox(l.borrower_id, 'loan', 'Se acabó el préstamo', `Devolviste «${l.title}»`, { book_id: l.book_id });
    emit([l.lender_id, l.borrower_id], { t: 'library' });
  }
}, 5000).unref();

// ───────────────────────── rutas ─────────────────────────
const routes = [];
const route = (method, pattern, handler, opts = {}) => {
  const keys = []; const re = new RegExp('^' + pattern.replace(/:(\w+)/g, (_, k) => { keys.push(k); return '([^/]+)'; }) + '/?$');
  routes.push({ method, re, keys, handler, ...opts });
};

const cleanStr = (s, max) => String(s ?? '').replace(/[\u0000-\u001f]/g, ' ').trim().slice(0, max);
const HANDLE_RE = /^[a-z0-9_]{3,20}$/;
const AVATARS = ['gato', 'conejo', 'oso', 'rana', 'panda', 'zorro', 'pollito', 'koala'];
const COLORS = ['rosa', 'cielo', 'menta', 'mantequilla', 'lila', 'durazno'];

route('POST', '/api/auth/register', async ({ req, body, ip }) => {
  rateLimit(ip, 'auth', 12, 60000);
  const email = cleanStr(body.email, 120).toLowerCase();
  const name = cleanStr(body.name, 30);
  const handle = cleanStr(body.handle, 20).toLowerCase().replace(/^@/, '');
  const password = String(body.password || '');
  if (!/^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(email)) bad('Ese correo no parece correcto');
  if (name.length < 1) bad('Dinos tu nombre 💗');
  if (!HANDLE_RE.test(handle)) bad('Tu usuario: 3 a 20 letras minúsculas, números o _');
  if (password.length < 6) bad('La contraseña necesita al menos 6 caracteres');
  if (q('SELECT 1 FROM users WHERE email=?').get(email)) bad('Ese correo ya tiene cuenta', 409);
  if (q('SELECT 1 FROM users WHERE handle=?').get(handle)) bad('Ese usuario ya existe, prueba otro', 409);
  const avatar = AVATARS.includes(body.avatar) ? body.avatar : AVATARS[crypto.randomInt(AVATARS.length)];
  const color = COLORS.includes(body.color) ? body.color : COLORS[crypto.randomInt(COLORS.length)];
  const id = uid();
  q('INSERT INTO users(id,email,handle,name,pass,avatar,color,created_at) VALUES(?,?,?,?,?,?,?,?)').run(id, email, handle, name, hashPass(password), avatar, color, now());
  return { token: signToken(id), user: meUser(q('SELECT * FROM users WHERE id=?').get(id)) };
}, { public: true });

route('POST', '/api/auth/login', async ({ body, ip }) => {
  rateLimit(ip, 'auth', 12, 60000);
  const id = cleanStr(body.email, 120).toLowerCase().replace(/^@/, '');
  const u = q('SELECT * FROM users WHERE email=? OR handle=?').get(id, id);
  if (!u || !checkPass(String(body.password || ''), u.pass)) bad('Correo o contraseña incorrectos', 401);
  return { token: signToken(u.id), user: meUser(u) };
}, { public: true });

route('GET', '/api/me', ({ user }) => ({ user: meUser(user) }));
route('PATCH', '/api/me', ({ user, body }) => {
  const name = body.name !== undefined ? cleanStr(body.name, 30) : user.name;
  if (!name) bad('El nombre no puede estar vacío');
  const avatar = AVATARS.includes(body.avatar) ? body.avatar : user.avatar;
  const color = COLORS.includes(body.color) ? body.color : user.color;
  const goal = body.goal_pages !== undefined ? Math.min(200, Math.max(1, Number(body.goal_pages) | 0)) : user.goal_pages;
  const share = body.share_activity !== undefined ? (body.share_activity ? 1 : 0) : user.share_activity;
  q('UPDATE users SET name=?, avatar=?, color=?, goal_pages=?, share_activity=? WHERE id=?').run(name, avatar, color, goal, share, user.id);
  const u = q('SELECT * FROM users WHERE id=?').get(user.id);
  for (const r of q('SELECT room_id FROM room_members WHERE user_id=?').all(user.id)) broadcastRoom(r.room_id);
  return { user: meUser(u) };
});
route('GET', '/api/users/lookup', ({ query }) => {
  const h = cleanStr(query.get('handle'), 20).toLowerCase().replace(/^@/, '');
  const u = q('SELECT * FROM users WHERE handle=?').get(h);
  if (!u) bad('No encontramos a nadie con ese usuario', 404);
  return { user: pubUser(u) };
});

// ── libros
route('GET', '/api/books', ({ user }) => {
  const owned = q('SELECT * FROM books WHERE owner_id=? ORDER BY created_at DESC').all(user.id).map((b) => {
    const loan = activeLoan(b.id);
    const lent = loan ? pubUser(q('SELECT * FROM users WHERE id=?').get(loan.borrower_id)) : null;
    const prog = q('SELECT page, finished FROM progress WHERE user_id=? AND book_id=?').get(user.id, b.id);
    return bookRow(b, { lent_to: lent, loan_id: loan?.id, due_at: loan?.due_at, page: prog?.page || 1, finished: !!prog?.finished,
      from: b.from_user ? pubUser(q('SELECT * FROM users WHERE id=?').get(b.from_user)) : null });
  });
  const borrowed = q('SELECT l.*, b.* , l.id AS loan_id2 FROM loans l JOIN books b ON b.id=l.book_id WHERE l.borrower_id=? AND l.returned_at IS NULL AND l.due_at>?').all(user.id, now()).map((b) => {
    const prog = q('SELECT page, finished FROM progress WHERE user_id=? AND book_id=?').get(user.id, b.id);
    return bookRow(b, { borrowed_from: pubUser(q('SELECT * FROM users WHERE id=?').get(b.lender_id)), loan_id: b.loan_id2, due_at: b.due_at, page: prog?.page || 1, finished: !!prog?.finished });
  });
  return { owned, borrowed };
});

route('POST', '/api/books', async ({ req, user, query }) => {
  const title = cleanStr(decodeURIComponent(req.headers['x-title'] || query.get('title') || ''), 140) || 'Libro sin título';
  const author = cleanStr(decodeURIComponent(req.headers['x-author'] || query.get('author') || ''), 100);
  const pages = Math.min(20000, Math.max(0, Number(req.headers['x-pages'] || query.get('pages')) | 0));
  const color = COLORS.includes(req.headers['x-color']) ? req.headers['x-color'] : COLORS[crypto.randomInt(COLORS.length)];
  const fileId = uid();
  const tmp = path.join(DATA, 'tmp', fileId);
  const size = await readToFile(req, tmp, MAX_PDF);
  fs.renameSync(tmp, path.join(DATA, 'files', `${fileId}.pdf`));
  const id = uid();
  q('INSERT INTO books(id,owner_id,title,author,pages,file_id,color,size,created_at) VALUES(?,?,?,?,?,?,?,?,?)').run(id, user.id, title, author, pages, fileId, color, size, now());
  unlock(user.id, 'first_book');
  if (q('SELECT COUNT(*) c FROM books WHERE owner_id=?').get(user.id).c >= 10) unlock(user.id, 'library_10');
  for (const r of q('SELECT room_id FROM room_members WHERE user_id=?').all(user.id)) emit(q('SELECT user_id FROM room_members WHERE room_id=?').all(r.room_id).map((x) => x.user_id), { t: 'library', room: r.room_id });
  return { book: bookRow(q('SELECT * FROM books WHERE id=?').get(id)) };
}, { raw: true });

route('PUT', '/api/books/:id/cover', async ({ req, user, params }) => {
  const b = q('SELECT * FROM books WHERE id=?').get(params.id);
  if (!b || b.owner_id !== user.id) bad('No encontrado', 404);
  const buf = await new Promise((resolve, reject) => {
    const chunks = []; let n = 0;
    req.on('data', (c) => { n += c.length; if (n > 3_000_000) { reject(new HttpError(413, 'Portada demasiado grande')); req.destroy(); } else chunks.push(c); });
    req.on('end', () => resolve(Buffer.concat(chunks))); req.on('error', reject);
  });
  if (buf.length < 100) bad('Portada vacía');
  fs.writeFileSync(path.join(DATA, 'covers', `${b.file_id}.jpg`), buf);
  q('UPDATE books SET has_cover=1 WHERE file_id=?').run(b.file_id);
  return { ok: true };
}, { raw: true });

route('PATCH', '/api/books/:id', ({ user, params, body }) => {
  const b = q('SELECT * FROM books WHERE id=?').get(params.id);
  if (!b || b.owner_id !== user.id) bad('No encontrado', 404);
  const title = body.title !== undefined ? cleanStr(body.title, 140) || b.title : b.title;
  const author = body.author !== undefined ? cleanStr(body.author, 100) : b.author;
  const color = COLORS.includes(body.color) ? body.color : b.color;
  const pages = body.pages ? Math.min(20000, Math.max(1, Number(body.pages) | 0)) : b.pages;
  q('UPDATE books SET title=?, author=?, color=?, pages=? WHERE id=?').run(title, author, color, pages, b.id);
  return { book: bookRow(q('SELECT * FROM books WHERE id=?').get(b.id)) };
});

route('DELETE', '/api/books/:id', ({ user, params }) => {
  const b = q('SELECT * FROM books WHERE id=?').get(params.id);
  if (!b || b.owner_id !== user.id) bad('No encontrado', 404);
  if (activeLoan(b.id)) bad('Este libro está prestado, pídelo de vuelta primero');
  q("UPDATE rooms SET book_id=NULL, status='lobby' WHERE book_id=?").run(b.id);
  q('DELETE FROM books WHERE id=?').run(b.id);
  if (!q('SELECT 1 FROM books WHERE file_id=?').get(b.file_id)) {
    fs.rm(path.join(DATA, 'files', `${b.file_id}.pdf`), () => {});
    fs.rm(path.join(DATA, 'covers', `${b.file_id}.jpg`), () => {});
  }
  return { ok: true };
});

function streamFile(req, res, file, type, cache = 'private, max-age=3600') {
  fs.stat(file, (err, st) => {
    if (err) return send(res, 404, { error: 'Archivo no encontrado' });
    const range = req.headers.range;
    const base = { 'Content-Type': type, 'Accept-Ranges': 'bytes', 'Cache-Control': cache, ...CORS };
    if (range) {
      const m = /bytes=(\d*)-(\d*)/.exec(range);
      let start = m && m[1] ? parseInt(m[1], 10) : 0;
      let end = m && m[2] ? parseInt(m[2], 10) : st.size - 1;
      if (m && !m[1] && m[2]) { start = Math.max(0, st.size - parseInt(m[2], 10)); end = st.size - 1; }
      if (start > end || start >= st.size) { res.writeHead(416, { 'Content-Range': `bytes */${st.size}`, ...CORS }); return res.end(); }
      end = Math.min(end, st.size - 1);
      res.writeHead(206, { ...base, 'Content-Range': `bytes ${start}-${end}/${st.size}`, 'Content-Length': end - start + 1 });
      fs.createReadStream(file, { start, end }).pipe(res);
    } else {
      res.writeHead(200, { ...base, 'Content-Length': st.size });
      fs.createReadStream(file).pipe(res);
    }
  });
}
route('GET', '/api/books/:id/file', ({ req, res, user, params }) => {
  const b = q('SELECT * FROM books WHERE id=?').get(params.id);
  if (!b || !canReadFile(user.id, b)) bad('No tienes acceso a este libro', 403);
  streamFile(req, res, path.join(DATA, 'files', `${b.file_id}.pdf`), 'application/pdf');
  return null;
}, { raw: true });
route('GET', '/api/books/:id/cover', ({ req, res, user, params }) => {
  const b = q('SELECT * FROM books WHERE id=?').get(params.id);
  if (!b || !canSeeBook(user.id, b) || !b.has_cover) bad('Sin portada', 404);
  streamFile(req, res, path.join(DATA, 'covers', `${b.file_id}.jpg`), 'image/jpeg', 'private, max-age=86400');
  return null;
}, { raw: true });

// ── compartir: prestar / duplicar / regalar
route('POST', '/api/books/:id/share', ({ user, params, body }) => {
  const b = q('SELECT * FROM books WHERE id=?').get(params.id);
  if (!b || b.owner_id !== user.id) bad('Solo puedes compartir tus propios libros', 403);
  const handle = cleanStr(body.to, 20).toLowerCase().replace(/^@/, '');
  const to = q('SELECT * FROM users WHERE handle=?').get(handle);
  if (!to) bad('No encontramos a esa persona', 404);
  if (to.id === user.id) bad('Ese eres tú 😄');
  const mode = body.mode;
  if (activeLoan(b.id)) bad('Este libro está prestado ahora mismo');
  const note = cleanStr(body.note, 140);
  if (mode === 'lend') {
    const days = Math.min(90, Math.max(1, Number(body.days) | 0 || 14));
    const id = uid();
    q('INSERT INTO loans(id,book_id,lender_id,borrower_id,due_at,created_at) VALUES(?,?,?,?,?,?)').run(id, b.id, user.id, to.id, now() + days * 86400000, now());
    pushInbox(to.id, 'loan', `${user.name} te prestó un libro`, `«${b.title}» por ${days} días${note ? ` · "${note}"` : ''}`, { book_id: b.id, from: user.id });
    unlock(user.id, 'lend_given');
  } else if (mode === 'copy') {
    const id = uid();
    q('INSERT INTO books(id,owner_id,title,author,pages,file_id,has_cover,color,size,origin,from_user,created_at) VALUES(?,?,?,?,?,?,?,?,?,?,?,?)')
      .run(id, to.id, b.title, b.author, b.pages, b.file_id, b.has_cover, b.color, b.size, 'copy', user.id, now());
    pushInbox(to.id, 'copy', `${user.name} te compartió una copia`, `«${b.title}» ya está en tu biblioteca${note ? ` · "${note}"` : ''}`, { book_id: id, from: user.id });
    unlock(user.id, 'copy_given');
  } else if (mode === 'gift') {
    q('UPDATE books SET owner_id=?, origin=?, from_user=? WHERE id=?').run(to.id, 'gift', user.id, b.id);
    q('DELETE FROM progress WHERE book_id=? AND user_id=?').run(b.id, user.id);
    q("UPDATE rooms SET book_id=NULL, status='lobby' WHERE book_id=? AND host_id=?").run(b.id, user.id);
    pushInbox(to.id, 'gift', `🎁 ${user.name} te regaló un libro`, `«${b.title}»${note ? ` · "${note}"` : ''}`, { book_id: b.id, from: user.id });
    unlock(user.id, 'gift_given');
    if (q('SELECT COUNT(*) c FROM books WHERE owner_id=?').get(to.id).c >= 10) unlock(to.id, 'library_10');
  } else bad('Elige prestar, duplicar o regalar');
  emit([user.id, to.id], { t: 'library' });
  return { ok: true, to: pubUser(to) };
});
route('POST', '/api/books/:id/recall', ({ user, params }) => {
  const b = q('SELECT * FROM books WHERE id=?').get(params.id);
  if (!b || b.owner_id !== user.id) bad('No encontrado', 404);
  const l = q('SELECT * FROM loans WHERE book_id=? AND returned_at IS NULL').get(b.id);
  if (!l) bad('Ese libro no está prestado');
  q('UPDATE loans SET returned_at=?, notified=1 WHERE id=?').run(now(), l.id);
  pushInbox(l.borrower_id, 'loan', `${user.name} pidió su libro de vuelta`, `«${b.title}»`, { book_id: b.id });
  emit([user.id, l.borrower_id], { t: 'library' });
  return { ok: true };
});
route('POST', '/api/loans/:id/return', ({ user, params }) => {
  const l = q('SELECT * FROM loans WHERE id=?').get(params.id);
  if (!l || l.borrower_id !== user.id) bad('No encontrado', 404);
  const b = q('SELECT * FROM books WHERE id=?').get(l.book_id);
  q('UPDATE loans SET returned_at=?, notified=1 WHERE id=?').run(now(), l.id);
  pushInbox(l.lender_id, 'loan', `${user.name} te devolvió el libro`, `«${b?.title}»`, { book_id: l.book_id });
  emit([l.lender_id, user.id], { t: 'library' });
  return { ok: true };
});

route('GET', '/api/progress/:bookId', ({ user, params }) => {
  const p = q('SELECT page, finished FROM progress WHERE user_id=? AND book_id=?').get(user.id, params.bookId);
  return { page: p?.page || 1, finished: !!p?.finished };
});
route('PUT', '/api/progress/:bookId', ({ user, params, body }) => {
  const b = q('SELECT * FROM books WHERE id=?').get(params.bookId);
  if (!b || !canReadFile(user.id, b)) bad('Sin acceso', 403);
  const page = Math.max(1, Math.min(b.pages || 99999, Number(body.page) | 0 || 1));
  const fin = b.pages && page >= b.pages ? 1 : 0;
  q(`INSERT INTO progress(user_id,book_id,page,finished,updated_at) VALUES(?,?,?,?,?)
     ON CONFLICT(user_id,book_id) DO UPDATE SET page=excluded.page, finished=MAX(finished, excluded.finished), updated_at=excluded.updated_at`).run(user.id, b.id, page, fin, now());
  touchActivity(user.id, b, page, false);
  return { ok: true };
});

// lectura en solitario
route('POST', '/api/sessions', ({ user, body }) => {
  const pages = Math.min(50, Math.max(0, Number(body.pages) | 0));
  const seconds = Math.min(3600, Math.max(0, Number(body.seconds) | 0));
  const day = /^\d{4}-\d{2}-\d{2}$/.test(body.day) ? body.day : dayStr(new Date());
  const hour = Math.min(23, Math.max(0, Number(body.hour) | 0));
  const b = body.book_id ? q('SELECT * FROM books WHERE id=?').get(body.book_id) : null;
  if (b && !canReadFile(user.id, b)) bad('Sin acceso', 403);
  if (pages || seconds >= 5) q('INSERT INTO sessions(user_id,book_id,room_id,pages,seconds,day,hour,created_at) VALUES(?,?,NULL,?,?,?,?,?)').run(user.id, b?.id || null, pages, seconds, day, hour, now());
  checkAchievements(user.id, day, hour);
  if (b && pages) touchActivity(user.id, b, q('SELECT page FROM progress WHERE user_id=? AND book_id=?').get(user.id, b.id)?.page || 1, false);
  return { ok: true };
});

// ── estadísticas
route('GET', '/api/stats', ({ user, query }) => {
  const today = /^\d{4}-\d{2}-\d{2}$/.test(query.get('today') || '') ? query.get('today') : dayStr(new Date());
  const days = daysSet(user.id);
  const streak = streakOf(days.map((d) => d.day), today);
  const todayPages = q('SELECT COALESCE(SUM(pages),0) p FROM sessions WHERE user_id=? AND day=?').get(user.id, today).p;
  const from = addDays(today, -89);
  const daily = q(`SELECT day,
      SUM(CASE WHEN room_id IS NULL THEN pages ELSE 0 END) solo_pages, SUM(CASE WHEN room_id IS NOT NULL THEN pages ELSE 0 END) room_pages,
      SUM(CASE WHEN room_id IS NULL THEN seconds ELSE 0 END) solo_secs, SUM(CASE WHEN room_id IS NOT NULL THEN seconds ELSE 0 END) room_secs
    FROM sessions WHERE user_id=? AND day>=? GROUP BY day ORDER BY day`).all(user.id, from);
  const tot = q(`SELECT
      COALESCE(SUM(CASE WHEN room_id IS NULL THEN pages END),0) solo_pages, COALESCE(SUM(CASE WHEN room_id IS NOT NULL THEN pages END),0) room_pages,
      COALESCE(SUM(CASE WHEN room_id IS NULL THEN seconds END),0) solo_secs, COALESCE(SUM(CASE WHEN room_id IS NOT NULL THEN seconds END),0) room_secs
    FROM sessions WHERE user_id=?`).get(user.id);
  const finished = q('SELECT COUNT(*) c FROM progress WHERE user_id=? AND finished=1').get(user.id).c;
  const reading = q('SELECT COUNT(*) c FROM progress WHERE user_id=? AND finished=0').get(user.id).c;
  const rooms = q(`SELECT r.id, r.name,
      (SELECT COALESCE(SUM(pages),0) FROM sessions s WHERE s.room_id=r.id) pages,
      (SELECT COALESCE(SUM(seconds),0) FROM sessions s WHERE s.room_id=r.id) seconds,
      (SELECT COUNT(*) FROM room_members m WHERE m.room_id=r.id) members
    FROM rooms r JOIN room_members me ON me.room_id=r.id WHERE me.user_id=?`).all(user.id);
  const roomDaily = q(`SELECT s.day, SUM(s.pages) pages FROM sessions s WHERE s.room_id IN (SELECT room_id FROM room_members WHERE user_id=?) AND s.day>=? GROUP BY s.day ORDER BY s.day`).all(user.id, from);
  const unlocked = q('SELECT key, unlocked_at FROM achievements WHERE user_id=?').all(user.id);
  const recent = q(`SELECT rs.summary FROM room_sessions rs JOIN room_session_members m ON m.session_id=rs.id
      WHERE m.user_id=? AND rs.summary IS NOT NULL ORDER BY rs.ended_at DESC LIMIT 12`).all(user.id).map((x) => JSON.parse(x.summary)).filter((x) => x.pages > 0);
  const withFriends = q(`SELECT m2.user_id fid, COUNT(*) sessions, SUM(m1.pages) pages, SUM(m1.seconds) seconds
      FROM room_session_members m1 JOIN room_session_members m2 ON m1.session_id=m2.session_id AND m2.user_id<>m1.user_id
      WHERE m1.user_id=? GROUP BY m2.user_id ORDER BY seconds DESC LIMIT 20`).all(user.id)
    .map((x) => ({ user: pubUser(q('SELECT * FROM users WHERE id=?').get(x.fid)), sessions: x.sessions, pages: x.pages, seconds: x.seconds })).filter((x) => x.user);
  return {
    streak: { ...streak, goal: user.goal_pages, todayPages },
    totals: { ...tot, finished, reading, books: q('SELECT COUNT(*) c FROM books WHERE owner_id=?').get(user.id).c },
    daily, rooms, roomDaily, achievements: unlocked, catalog: ACHIEVEMENTS, recent, withFriends,
  };
});

// ── amistades y besties
const friendRow = (u, f) => {
  const act = f.status === 'accepted' && u.share_activity && u.act_title ? {
    title: u.act_title, page: u.act_page, pages: u.act_pages, at: u.act_at, in_room: !!u.act_room, now: now() - u.act_at < 12 * 60000,
  } : null;
  return { ...pubUser(u), status: f.status, pinned: !!f.pinned, since: f.created_at, activity: act, share_activity: !!u.share_activity };
};
const areFriends = (a, b) => !!q("SELECT 1 FROM friendships WHERE user_id=? AND friend_id=? AND status='accepted'").get(a, b);
route('GET', '/api/friends', ({ user }) => ({
  friends: q('SELECT f.*, u.id uid FROM friendships f JOIN users u ON u.id=f.friend_id WHERE f.user_id=? ORDER BY f.pinned DESC, u.name COLLATE NOCASE').all(user.id)
    .map((f) => friendRow(q('SELECT * FROM users WHERE id=?').get(f.friend_id), f)),
}));
route('GET', '/api/users/search', ({ user, query }) => {
  const h = cleanStr(query.get('q'), 20).toLowerCase().replace(/^@/, '').replace(/[%_]/g, '');
  if (h.length < 3) return { users: [] };
  const rows = q("SELECT * FROM users WHERE (handle LIKE ? OR name LIKE ?) AND id<>? LIMIT 8").all(h + '%', h + '%', user.id);
  return { users: rows.map((u) => ({ ...pubUser(u), relation: q('SELECT status FROM friendships WHERE user_id=? AND friend_id=?').get(user.id, u.id)?.status || null })) };
});
route('POST', '/api/friends/request', ({ user, body }) => {
  const h = cleanStr(body.handle, 20).toLowerCase().replace(/^@/, '');
  const to = q('SELECT * FROM users WHERE handle=?').get(h);
  if (!to) bad('No encontramos a nadie con ese usuario', 404);
  if (to.id === user.id) bad('Ese eres tú 😄');
  const mine = q('SELECT * FROM friendships WHERE user_id=? AND friend_id=?').get(user.id, to.id);
  if (mine?.status === 'accepted') bad('Ya son amigos');
  if (mine?.status === 'out') return { status: 'out' };
  const theirs = q('SELECT * FROM friendships WHERE user_id=? AND friend_id=?').get(to.id, user.id);
  if (theirs?.status === 'out') { // ya te habían invitado: se aceptan
    tx(() => {
      q("UPDATE friendships SET status='accepted' WHERE (user_id=? AND friend_id=?) OR (user_id=? AND friend_id=?)").run(user.id, to.id, to.id, user.id);
    });
    pushInbox(to.id, 'friend', `${user.name} y tú ya son amigues`, 'Ahora pueden leer juntes ✨', { friend: user.id });
    emit([user.id, to.id], { t: 'friends' });
    return { status: 'accepted' };
  }
  tx(() => {
    q("INSERT OR REPLACE INTO friendships(user_id,friend_id,status,pinned,created_at) VALUES(?,?,'out',0,?)").run(user.id, to.id, now());
    q("INSERT OR REPLACE INTO friendships(user_id,friend_id,status,pinned,created_at) VALUES(?,?,'in',0,?)").run(to.id, user.id, now());
  });
  pushInbox(to.id, 'friend_request', `${user.name} quiere ser tu amigue`, '@' + user.handle, { friend: user.id });
  emit([user.id, to.id], { t: 'friends' });
  return { status: 'out' };
});
route('POST', '/api/friends/:id/accept', ({ user, params }) => {
  const f = q('SELECT * FROM friendships WHERE user_id=? AND friend_id=?').get(user.id, params.id);
  if (!f || f.status !== 'in') bad('No hay solicitud pendiente', 404);
  q("UPDATE friendships SET status='accepted' WHERE (user_id=? AND friend_id=?) OR (user_id=? AND friend_id=?)").run(user.id, params.id, params.id, user.id);
  pushInbox(params.id, 'friend', `${user.name} aceptó tu solicitud`, 'Ya son amigues ✨', { friend: user.id });
  emit([user.id, params.id], { t: 'friends' });
  return { ok: true };
});
route('DELETE', '/api/friends/:id', ({ user, params }) => {
  q('DELETE FROM friendships WHERE (user_id=? AND friend_id=?) OR (user_id=? AND friend_id=?)').run(user.id, params.id, params.id, user.id);
  emit([user.id, params.id], { t: 'friends' });
  return { ok: true };
});
route('POST', '/api/friends/:id/pin', ({ user, params, body }) => {
  const f = q('SELECT * FROM friendships WHERE user_id=? AND friend_id=?').get(user.id, params.id);
  if (!f || f.status !== 'accepted') bad('No son amigues todavía', 404);
  const pinned = body.pinned === false ? 0 : 1;
  if (pinned && q('SELECT COUNT(*) c FROM friendships WHERE user_id=? AND pinned=1').get(user.id).c >= 8) bad('Puedes fijar hasta 8 besties');
  q('UPDATE friendships SET pinned=? WHERE user_id=? AND friend_id=?').run(pinned, user.id, params.id);
  emit([user.id], { t: 'friends' });
  return { ok: true };
});

// ── cuenta
route('POST', '/api/me/password', ({ user, body }) => {
  if (!checkPass(String(body.current || ''), user.pass)) bad('La contraseña actual no coincide', 403);
  const np = String(body.next || '');
  if (np.length < 6) bad('La nueva contraseña necesita al menos 6 caracteres');
  q('UPDATE users SET pass=? WHERE id=?').run(hashPass(np), user.id);
  return { ok: true };
});
route('DELETE', '/api/me', ({ user, body }) => {
  if (!checkPass(String(body.password || ''), user.pass)) bad('La contraseña no coincide', 403);
  const files = q('SELECT DISTINCT file_id FROM books WHERE owner_id=?').all(user.id).map((x) => x.file_id);
  for (const r of q('SELECT room_id FROM room_members WHERE user_id=?').all(user.id)) {
    q('DELETE FROM room_members WHERE room_id=? AND user_id=?').run(r.room_id, user.id);
    const rest = q('SELECT user_id FROM room_members WHERE room_id=? ORDER BY joined_at').all(r.room_id);
    if (!rest.length) q('DELETE FROM rooms WHERE id=?').run(r.room_id);
    else { if (q('SELECT host_id FROM rooms WHERE id=?').get(r.room_id).host_id === user.id) q('UPDATE rooms SET host_id=? WHERE id=?').run(rest[0].user_id, r.room_id); broadcastRoom(r.room_id); }
  }
  q('UPDATE rooms SET book_id=NULL, status=? WHERE book_id IN (SELECT id FROM books WHERE owner_id=?)').run('lobby', user.id);
  const friends = q('SELECT friend_id FROM friendships WHERE user_id=?').all(user.id).map((x) => x.friend_id);
  for (const t of ['friendships']) { q(`DELETE FROM ${t} WHERE user_id=? OR friend_id=?`).run(user.id, user.id); }
  for (const t of ['sessions', 'achievements', 'inbox', 'progress', 'room_session_members']) q(`DELETE FROM ${t} WHERE user_id=?`).run(user.id);
  q('DELETE FROM loans WHERE lender_id=? OR borrower_id=?').run(user.id, user.id);
  q('DELETE FROM users WHERE id=?').run(user.id);
  for (const f of files) if (!q('SELECT 1 FROM books WHERE file_id=?').get(f)) { fs.rm(path.join(DATA, 'files', f + '.pdf'), () => {}); fs.rm(path.join(DATA, 'covers', f + '.jpg'), () => {}); }
  emit(friends, { t: 'friends' });
  return { ok: true };
});

// ── bandeja de avisos
route('GET', '/api/inbox', ({ user }) => ({
  items: q('SELECT * FROM inbox WHERE user_id=? ORDER BY created_at DESC LIMIT 60').all(user.id).map((i) => ({ ...i, data: i.data ? JSON.parse(i.data) : null, read: !!i.read })),
}));
route('POST', '/api/inbox/read', ({ user }) => { q('UPDATE inbox SET read=1 WHERE user_id=?').run(user.id); return { ok: true }; });

// ── salas
route('GET', '/api/rooms', ({ user }) => ({
  rooms: q('SELECT room_id FROM room_members WHERE user_id=? ORDER BY joined_at DESC').all(user.id).map((r) => roomState(r.room_id)).filter(Boolean),
}));
route('POST', '/api/rooms', ({ user, body }) => {
  const name = cleanStr(body.name, 40) || `Sala de ${user.name}`;
  const id = uid(); const code = newRoomCode();
  tx(() => {
    q('INSERT INTO rooms(id,code,name,host_id,created_at) VALUES(?,?,?,?,?)').run(id, code, name, user.id, now());
    q('INSERT INTO room_members(room_id,user_id,joined_at) VALUES(?,?,?)').run(id, user.id, now());
  });
  unlock(user.id, 'first_room');
  return { room: roomState(id) };
});
route('POST', '/api/rooms/join', ({ user, body }) => {
  const code = cleanStr(body.code, 12).toUpperCase().replace(/[^A-Z0-9]/g, '');
  const r = q('SELECT * FROM rooms WHERE code=?').get(code);
  if (!r) bad('No encontramos esa sala. Revisa el código 🔍', 404);
  if (!isMember(r.id, user.id)) {
    if (q('SELECT COUNT(*) c FROM room_members WHERE room_id=?').get(r.id).c >= MAX_ROOM) bad(`Esa sala ya está llena (máx. ${MAX_ROOM})`);
    q('INSERT INTO room_members(room_id,user_id,joined_at) VALUES(?,?,?)').run(r.id, user.id, now());
    unlock(user.id, 'first_room');
    for (const m of q('SELECT user_id FROM room_members WHERE room_id=? AND user_id<>?').all(r.id, user.id)) pushInbox(m.user_id, 'room', `${user.name} entró a ${r.name}`, 'Sus bibliotecas ahora son una sola 📚', { room_id: r.id });
    emit(q('SELECT user_id FROM room_members WHERE room_id=?').all(r.id).map((x) => x.user_id), { t: 'library', room: r.id });
    broadcastRoom(r.id);
  }
  return { room: roomState(r.id) };
});
const needRoom = (user, id) => {
  const r = q('SELECT * FROM rooms WHERE id=?').get(id);
  if (!r || !isMember(id, user.id)) bad('Sala no encontrada', 404);
  return r;
};
route('GET', '/api/rooms/:id', ({ user, params }) => { needRoom(user, params.id); return { room: roomState(params.id) }; });
route('GET', '/api/rooms/:id/books', ({ user, params }) => {
  needRoom(user, params.id);
  const books = q(`SELECT b.*, u.name owner_name, u.avatar owner_avatar, u.color owner_color, u.handle owner_handle FROM books b
    JOIN users u ON u.id=b.owner_id WHERE b.owner_id IN (SELECT user_id FROM room_members WHERE room_id=?) ORDER BY b.created_at DESC`).all(params.id)
    .map((b) => bookRow(b, { owner: { id: b.owner_id, name: b.owner_name, avatar: b.owner_avatar, color: b.owner_color, handle: b.owner_handle }, lent: !!activeLoan(b.id) }));
  return { books };
});
route('POST', '/api/rooms/:id/leave', ({ user, params }) => {
  const r = needRoom(user, params.id);
  q('DELETE FROM room_members WHERE room_id=? AND user_id=?').run(r.id, user.id);
  setPresence(r.id, user.id, false);
  const rest = q('SELECT user_id FROM room_members WHERE room_id=? ORDER BY joined_at').all(r.id);
  if (!rest.length) { q('DELETE FROM rooms WHERE id=?').run(r.id); presence.delete(r.id); }
  else { if (r.host_id === user.id) q('UPDATE rooms SET host_id=? WHERE id=?').run(rest[0].user_id, r.id); broadcastRoom(r.id); }
  emit([user.id], { t: 'room', id: r.id, left: true });
  return { ok: true };
});
route('PATCH', '/api/rooms/:id', ({ user, params, body }) => {
  const r = needRoom(user, params.id);
  if (r.host_id !== user.id) bad('Solo la persona anfitriona puede hacer eso', 403);
  const name = cleanStr(body.name, 40) || r.name;
  q('UPDATE rooms SET name=? WHERE id=?').run(name, r.id);
  broadcastRoom(r.id);
  return { room: roomState(r.id) };
});
route('POST', '/api/rooms/:id/start', ({ user, params, body }) => {
  const r = needRoom(user, params.id);
  if (r.host_id !== user.id) bad('Solo la persona anfitriona puede empezar', 403);
  const b = q('SELECT * FROM books WHERE id=?').get(body.book_id);
  if (!b || !isMember(r.id, b.owner_id)) bad('Ese libro no está en la biblioteca de la sala', 404);
  if (activeLoan(b.id)) bad('Ese libro está prestado ahora mismo');
  if (r.status === 'reading') endSession(r.id, true);
  const page = Math.max(1, Math.min(b.pages || 99999, Number(body.page) | 0 || 1));
  beginReading(q('SELECT * FROM rooms WHERE id=?').get(r.id), b, page, user);
  return { room: roomState(r.id) };
});
// el anfitrión "llama" a leer: a cada persona le llega un aviso emergente para aceptar o no
route('POST', '/api/rooms/:id/call', ({ user, params, body }) => {
  const r = needRoom(user, params.id);
  if (r.host_id !== user.id) bad('Solo la persona anfitriona puede invitar a leer', 403);
  const b = q('SELECT * FROM books WHERE id=?').get(body.book_id);
  if (!b || !isMember(r.id, b.owner_id)) bad('Ese libro no está en la biblioteca de la sala', 404);
  if (activeLoan(b.id)) bad('Ese libro está prestado ahora mismo');
  const page = Math.max(1, Math.min(b.pages || 99999, Number(body.page) | 0 || 1));
  q('UPDATE rooms SET call_book=?, call_page=?, call_at=? WHERE id=?').run(b.id, page, now(), r.id);
  q('UPDATE room_members SET ready=0 WHERE room_id=?').run(r.id);
  q('UPDATE room_members SET ready=1 WHERE room_id=? AND user_id=?').run(r.id, user.id);
  const others = q('SELECT user_id FROM room_members WHERE room_id=? AND user_id<>?').all(r.id, user.id).map((x) => x.user_id);
  for (const o of others) pushInbox(o, 'room_call', `${user.name} te invita a leer`, `«${b.title}» · página ${page} · sala ${r.name}`, { room_id: r.id });
  emit(others, { t: 'call', id: r.id, from: pubUser(user), room_name: r.name, book: bookRow(b), page });
  broadcastRoom(r.id, { called: true });
  maybeAutoStart(r.id);
  return { room: roomState(r.id) };
});
route('POST', '/api/rooms/:id/call/cancel', ({ user, params }) => {
  const r = needRoom(user, params.id);
  if (r.host_id !== user.id) bad('Solo la persona anfitriona puede cancelar', 403);
  q('UPDATE rooms SET call_book=NULL, call_page=NULL, call_at=NULL WHERE id=?').run(r.id);
  q('UPDATE room_members SET ready=0 WHERE room_id=?').run(r.id);
  broadcastRoom(r.id, { callCancelled: true });
  return { room: roomState(r.id) };
});
route('POST', '/api/rooms/:id/ready', ({ user, params, body }) => {
  const r = needRoom(user, params.id);
  if (!r.call_book) bad('Ya no hay una invitación activa');
  q('UPDATE room_members SET ready=? WHERE room_id=? AND user_id=?').run(body.ready === false ? -1 : 1, r.id, user.id);
  broadcastRoom(r.id, { ready: { by: user.id, ready: body.ready !== false } });
  maybeAutoStart(r.id);
  return { room: roomState(r.id) };
});
// cuando todas las demás personas aceptaron, empieza sola
function maybeAutoStart(roomId) {
  const r = q('SELECT * FROM rooms WHERE id=?').get(roomId);
  if (!r || !r.call_book || r.status === 'reading') return;
  const rows = q('SELECT user_id, ready FROM room_members WHERE room_id=? AND user_id<>?').all(roomId, r.host_id);
  if (rows.length && rows.every((m) => m.ready === 1)) {
    const b = q('SELECT * FROM books WHERE id=?').get(r.call_book);
    const host = q('SELECT * FROM users WHERE id=?').get(r.host_id);
    if (b && host) beginReading(r, b, r.call_page || 1, host);
  }
}
// invitar amistades a la sala
route('POST', '/api/rooms/:id/invite', ({ user, params, body }) => {
  const r = needRoom(user, params.id);
  const ids = (Array.isArray(body.user_ids) ? body.user_ids : []).slice(0, MAX_ROOM);
  let sent = 0;
  for (const id of ids) {
    if (isMember(r.id, id)) continue;
    if (!q("SELECT 1 FROM friendships WHERE user_id=? AND friend_id=? AND status='accepted'").get(user.id, id)) continue;
    pushInbox(id, 'room_invite', `${user.name} te invitó a una sala`, `«${r.name}» · toca para unirte`, { room_id: r.id, code: r.code });
    emit([id], { t: 'invite', room: { id: r.id, name: r.name, code: r.code }, from: pubUser(user) });
    sent++;
  }
  return { sent };
});
route('POST', '/api/rooms/:id/stop', ({ user, params }) => {
  const r = needRoom(user, params.id);
  if (r.host_id !== user.id) bad('Solo la persona anfitriona puede terminar la sesión', 403);
  const summary = endSession(r.id);
  if (!summary) broadcastRoom(r.id, { stopped: true, summary: null });
  return { room: roomState(r.id), summary };
});
route('POST', '/api/rooms/:id/goto', ({ user, params, body }) => {
  const r = needRoom(user, params.id);
  if (r.host_id !== user.id) bad('Solo la persona anfitriona puede saltar de página', 403);
  const b = q('SELECT * FROM books WHERE id=?').get(r.book_id);
  const page = Math.max(1, Math.min(b?.pages || 99999, Number(body.page) | 0 || 1));
  q('UPDATE rooms SET page=?, last_turn_at=? WHERE id=?').run(page, now(), r.id);
  q('UPDATE room_members SET vote=NULL, vote_at=NULL WHERE room_id=?').run(r.id);
  broadcastRoom(r.id, { turn: { dir: page >= r.page ? 'next' : 'prev', from: r.page, to: page, jump: true } });
  return { room: roomState(r.id) };
});
route('POST', '/api/rooms/:id/turn', ({ user, params, body }) => {
  const r = needRoom(user, params.id);
  if (r.status !== 'reading') bad('La sesión de lectura no está activa');
  const dir = body.dir === 'prev' ? 'prev' : 'next';
  setPresence(r.id, user.id, true, 'reader');
  const same = q('SELECT vote FROM room_members WHERE room_id=? AND user_id=?').get(r.id, user.id).vote === dir;
  q('UPDATE room_members SET vote=?, vote_at=? WHERE room_id=? AND user_id=?').run(same ? null : dir, same ? null : now(), r.id, user.id); // pulsar otra vez cancela
  const hour = Math.min(23, Math.max(0, Number(body.hour) | 0));
  const day = /^\d{4}-\d{2}-\d{2}$/.test(body.day) ? body.day : null;
  if (!evaluateRoom(r.id, hour, day)) broadcastRoom(r.id, { vote: { by: user.id, dir: same ? null : dir } });
  return { room: roomState(r.id) };
});
route('POST', '/api/rooms/:id/presence', ({ user, params, body }) => {
  const r = needRoom(user, params.id);
  const here = body.here !== false;
  const changed = setPresence(r.id, user.id, here, body.mode === 'reader' ? 'reader' : 'lobby');
  if (changed) {
    broadcastRoom(r.id, { presence: { user: user.id, here } });
    if (!here || r.status === 'reading') evaluateRoom(r.id);
  }
  return { room: roomState(r.id) };
});
route('POST', '/api/rooms/:id/react', ({ user, params, body }) => {
  const r = needRoom(user, params.id);
  const emoji = ['💗','😂','😮','😭','🔥','🥰','👏','✨'].includes(body.emoji) ? body.emoji : '💗';
  emit(q('SELECT user_id FROM room_members WHERE room_id=?').all(r.id).map((x) => x.user_id), { t: 'react', id: r.id, from: user.id, emoji });
  return { ok: true };
});
route('POST', '/api/rooms/:id/nudge', ({ user, params }) => {
  const r = needRoom(user, params.id);
  const others = q('SELECT user_id FROM room_members WHERE room_id=? AND user_id<>?').all(r.id, user.id).map((x) => x.user_id);
  for (const o of others) pushInbox(o, 'nudge', `${user.name} te espera para leer`, `Sala «${r.name}» 💌`, { room_id: r.id });
  emit(others, { t: 'nudge', id: r.id, from: pubUser(user) });
  return { ok: true };
});

// SSE
route('GET', '/api/stream', ({ req, res, user }) => {
  res.writeHead(200, { 'Content-Type': 'text/event-stream', 'Cache-Control': 'no-cache, no-transform', Connection: 'keep-alive', 'X-Accel-Buffering': 'no', ...CORS });
  res.write(`retry: 2500\ndata: ${JSON.stringify({ t: 'hello' })}\n\n`);
  let set = streams.get(user.id);
  if (!set) streams.set(user.id, (set = new Set()));
  set.add(res);
  req.on('close', () => { set.delete(res); if (!set.size) streams.delete(user.id); });
  return null;
}, { raw: true });

// ───────────────────────── servidor ─────────────────────────
const MIME = { '.html': 'text/html; charset=utf-8', '.js': 'text/javascript', '.css': 'text/css', '.svg': 'image/svg+xml', '.png': 'image/png', '.jpg': 'image/jpeg', '.woff2': 'font/woff2', '.json': 'application/json', '.webmanifest': 'application/manifest+json', '.mjs': 'text/javascript', '.ico': 'image/x-icon', '.wasm': 'application/wasm' };
function serveStatic(req, res, pathname) {
  let rel = decodeURIComponent(pathname);
  if (rel.includes('..')) return send(res, 400, 'bad');
  let file = path.join(DIST, rel);
  if (!file.startsWith(DIST)) return send(res, 400, 'bad');
  if (!fs.existsSync(file) || fs.statSync(file).isDirectory()) file = path.join(DIST, 'index.html');
  if (!fs.existsSync(file)) return send(res, 404, 'Compila la app primero: npm run build', { 'Content-Type': 'text/plain' });
  const ext = path.extname(file);
  const immutable = file.includes(`${path.sep}assets${path.sep}`) || ext === '.woff2';
  res.writeHead(200, { 'Content-Type': MIME[ext] || 'application/octet-stream', 'Cache-Control': immutable ? 'public, max-age=31536000, immutable' : 'no-cache', ...CORS });
  fs.createReadStream(file).pipe(res);
}

const server = http.createServer(async (req, res) => {
  const url = new URL(req.url, 'http://x');
  const ip = String(req.headers['x-real-ip'] || req.socket.remoteAddress || '').split(',')[0].trim();
  try {
    if (req.method === 'OPTIONS') { res.writeHead(204, CORS); return res.end(); }
    if (!url.pathname.startsWith('/api/')) return serveStatic(req, res, url.pathname);
    if (url.pathname === '/api/health') return send(res, 200, { ok: true });
    for (const r of routes) {
      if (r.method !== req.method) continue;
      const m = r.re.exec(url.pathname);
      if (!m) continue;
      const params = {}; r.keys.forEach((k, i) => (params[k] = decodeURIComponent(m[i + 1])));
      let user = null;
      if (!r.public) {
        const tok = (req.headers.authorization || '').replace(/^Bearer /, '') || url.searchParams.get('token');
        const id = verifyToken(tok);
        user = id && q('SELECT * FROM users WHERE id=?').get(id);
        if (!user) return send(res, 401, { error: 'Tu sesión expiró, entra de nuevo' });
      }
      const body = !r.raw && req.method !== 'GET' ? await readJson(req) : {};
      const out = await r.handler({ req, res, user, params, body, query: url.searchParams, ip });
      if (out !== null && out !== undefined && !res.headersSent) send(res, 200, out);
      return;
    }
    send(res, 404, { error: 'Ruta no encontrada' });
  } catch (e) {
    if (e instanceof HttpError) { if (!res.headersSent) send(res, e.status, { error: e.message }); }
    else { console.error(e); if (!res.headersSent) send(res, 500, { error: 'Algo salió mal de nuestro lado' }); }
  }
});
server.requestTimeout = 0;
server.listen(PORT, process.env.HOST || '0.0.0.0', () => console.log(`Entrelíneas escuchando en :${PORT} (datos: ${DATA})`));
