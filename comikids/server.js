'use strict';
// Comikids — servidor sin dependencias (solo módulos nativos de Node).
const http = require('http');
const fs = require('fs');
const path = require('path');
const crypto = require('crypto');
const zlib = require('zlib');
const { buildSeed } = require('./lib/seed');

const PORT = +process.env.PORT || 3000;
const PUBLIC = path.join(__dirname, 'public');
const DATA = process.env.DATA_DIR ? path.resolve(process.env.DATA_DIR) : path.join(__dirname, 'data');
const UPLOADS = path.join(DATA, 'uploads');
const DB_FILE = path.join(DATA, 'db.json');
const AUTH_FILE = path.join(DATA, 'auth.json');
const DEFAULT_PASSWORD = 'comikids2025';

fs.mkdirSync(UPLOADS, { recursive: true });

/* ───────────────────────── Base de datos (JSON) ───────────────────────── */
let db;
try { db = JSON.parse(fs.readFileSync(DB_FILE, 'utf8')); } catch { db = buildSeed(UPLOADS); saveDb(); }

function saveDb() {
  db.rev = (db.rev || 0) + 1;
  const tmp = DB_FILE + '.tmp';
  fs.writeFileSync(tmp, JSON.stringify(db, null, 1));
  fs.renameSync(tmp, DB_FILE);
  indexCache = null;
}

/* ───────────────────────── Autenticación ───────────────────────── */
let auth;
try { auth = JSON.parse(fs.readFileSync(AUTH_FILE, 'utf8')); } catch {
  auth = { secret: crypto.randomBytes(32).toString('hex'), salt: null, hash: null };
  saveAuth();
}
function saveAuth() { fs.writeFileSync(AUTH_FILE, JSON.stringify(auth)); }
const scrypt = (pw, salt) => crypto.scryptSync(pw, salt, 32);
function checkPassword(pw) {
  pw = String(pw || '');
  if (process.env.ADMIN_PASSWORD) return safeEq(Buffer.from(pw), Buffer.from(process.env.ADMIN_PASSWORD));
  if (!auth.hash) return safeEq(Buffer.from(pw), Buffer.from(DEFAULT_PASSWORD));
  return safeEq(scrypt(pw, auth.salt), Buffer.from(auth.hash, 'hex'));
}
function safeEq(a, b) {
  const h = (x) => crypto.createHash('sha256').update(x).digest();
  return crypto.timingSafeEqual(h(a), h(b));
}
const isDefaultPassword = () => !process.env.ADMIN_PASSWORD && !auth.hash;
function makeToken() {
  const exp = Date.now() + 14 * 864e5;
  return exp + '.' + crypto.createHmac('sha256', auth.secret).update(String(exp)).digest('hex');
}
function validToken(tok) {
  const [exp, sig] = String(tok || '').split('.');
  if (!exp || !sig || +exp < Date.now()) return false;
  const good = crypto.createHmac('sha256', auth.secret).update(exp).digest('hex');
  return sig.length === good.length && crypto.timingSafeEqual(Buffer.from(sig), Buffer.from(good));
}
const cookieOf = (req, name) => (req.headers.cookie || '').split(/;\s*/).map((c) => c.split('=')).find((c) => c[0] === name)?.[1];
const isAdmin = (req) => validToken(cookieOf(req, 'ck_admin'));

const attempts = new Map();
function tooManyAttempts(ip) {
  const now = Date.now(), a = attempts.get(ip);
  if (!a || a.reset < now) { attempts.set(ip, { n: 1, reset: now + 60e3 }); return false; }
  return ++a.n > 6;
}

/* ───────────────────────── Normalización ───────────────────────── */
const str = (v, max) => String(v ?? '').trim().slice(0, max);
const int = (v, min, max) => Math.min(max, Math.max(min, Math.round(+v || 0)));
const money = (v) => { const n = +v; return Number.isFinite(n) && n >= 0 ? Math.round(Math.min(n, 99999) * 100) / 100 : 0; };
const rid = (p) => p + crypto.randomBytes(5).toString('hex');
const okImg = (u) => (typeof u === 'string' && /^\/uploads\/[\w.-]{1,80}$/.test(u) ? u : '');

function normModels(list) {
  return (Array.isArray(list) ? list : []).slice(0, 40).map((m) => ({
    id: /^[\w-]{1,30}$/.test(m.id) ? m.id : rid('m'),
    name: str(m.name, 30) || 'Modelo',
    emoji: str(m.emoji, 8) || '🧸',
    subs: (Array.isArray(m.subs) ? m.subs : []).slice(0, 40).map((s) => ({
      id: /^[\w-]{1,30}$/.test(s.id) ? s.id : rid('s'), name: str(s.name, 30) || 'Sub-modelo',
    })),
  }));
}

function normProduct(p, old) {
  const sizes = [...new Set((Array.isArray(p.sizes) ? p.sizes : []).map((s) => str(s, 6)).filter(Boolean))].slice(0, 14);
  const model = db.models.find((m) => m.id === p.modelId);
  const price = money(p.price), oldPrice = money(p.oldPrice);
  const colors = (Array.isArray(p.colors) ? p.colors : []).slice(0, 14).map((c) => {
    const stock = {};
    for (const s of sizes) stock[s] = int(c.stock?.[s], 0, 9999);
    return {
      id: /^[\w-]{1,30}$/.test(c.id) ? c.id : rid('c'),
      name: str(c.name, 30) || 'Color',
      hex: /^#[0-9a-f]{6}$/i.test(c.hex) ? c.hex.toLowerCase() : '#cccccc',
      front: okImg(c.front), frontThumb: okImg(c.frontThumb) || okImg(c.front), back: okImg(c.back), stock,
    };
  });
  return {
    id: old?.id || (/^[\w-]{1,30}$/.test(p.id) ? p.id : rid('p')),
    name: str(p.name, 70) || 'Prenda nueva',
    desc: str(p.desc, 700),
    price,
    oldPrice: oldPrice > price ? oldPrice : null,
    audience: ['girl', 'boy', 'unisex'].includes(p.audience) ? p.audience : 'girl',
    modelId: model ? model.id : '',
    subId: model?.subs.some((s) => s.id === p.subId) ? p.subId : '',
    sizes, colors,
    isNew: !!p.isNew, featured: !!p.featured, visible: p.visible !== false,
    createdAt: old?.createdAt || Date.now(), updatedAt: Date.now(),
  };
}

function normSettings(s) {
  const wa = String(s.whatsapp || '').replace(/\D/g, '');
  return {
    storeName: str(s.storeName, 40) || 'Comikids',
    whatsapp: wa.length >= 8 && wa.length <= 15 ? wa : db.settings.whatsapp,
    tagline: str(s.tagline, 100),
    announcement: str(s.announcement, 200),
    greeting: str(s.greeting, 100) || '¡Hola!',
    currency: str(s.currency, 5) || 'S/',
  };
}

/* ───────────────────────── Utilidades HTTP ───────────────────────── */
const TYPES = {
  '.html': 'text/html; charset=utf-8', '.css': 'text/css; charset=utf-8', '.js': 'text/javascript; charset=utf-8',
  '.json': 'application/json; charset=utf-8', '.svg': 'image/svg+xml', '.png': 'image/png', '.webp': 'image/webp',
  '.jpg': 'image/jpeg', '.jpeg': 'image/jpeg', '.woff2': 'font/woff2', '.ico': 'image/x-icon', '.txt': 'text/plain; charset=utf-8',
  '.webmanifest': 'application/manifest+json',
};
const COMPRESSIBLE = /^(text\/|application\/json|image\/svg)/;
const zcache = new Map();

function send(req, res, status, body, type, headers = {}, cacheKey) {
  const buf = Buffer.isBuffer(body) ? body : Buffer.from(body);
  const h = { 'Content-Type': type, 'X-Content-Type-Options': 'nosniff', 'Referrer-Policy': 'same-origin', ...headers };
  const ae = req.headers['accept-encoding'] || '';
  if (buf.length > 800 && COMPRESSIBLE.test(type)) {
    const enc = /\bbr\b/.test(ae) ? 'br' : /\bgzip\b/.test(ae) ? 'gzip' : '';
    if (enc) {
      const k = cacheKey && cacheKey + '|' + enc;
      let z = k && zcache.get(k);
      if (!z) {
        z = enc === 'br'
          ? zlib.brotliCompressSync(buf, { params: { [zlib.constants.BROTLI_PARAM_QUALITY]: 5 } })
          : zlib.gzipSync(buf, { level: 8 });
        if (k) { if (zcache.size > 300) zcache.clear(); zcache.set(k, z); }
      }
      h['Content-Encoding'] = enc; h.Vary = 'Accept-Encoding';
      h['Content-Length'] = z.length;
      res.writeHead(status, h);
      return res.end(req.method === 'HEAD' ? undefined : z);
    }
  }
  h['Content-Length'] = buf.length;
  res.writeHead(status, h);
  res.end(req.method === 'HEAD' ? undefined : buf);
}
const json = (req, res, status, obj, headers) => send(req, res, status, JSON.stringify(obj), TYPES['.json'], { 'Cache-Control': 'no-store', ...headers });

function readBody(req, limit) {
  return new Promise((resolve, reject) => {
    const chunks = []; let size = 0;
    req.on('data', (c) => { size += c.length; if (size > limit) { reject(Object.assign(new Error('Archivo demasiado grande'), { status: 413 })); req.destroy(); } else chunks.push(c); });
    req.on('end', () => resolve(Buffer.concat(chunks)));
    req.on('error', reject);
  });
}
const readJson = async (req) => { try { return JSON.parse((await readBody(req, 2e6)).toString('utf8') || '{}'); } catch (e) { throw e.status ? e : Object.assign(new Error('JSON inválido'), { status: 400 }); } };

const CSP = "default-src 'self'; img-src 'self' data: blob:; style-src 'self' 'unsafe-inline'; script-src 'self' 'unsafe-inline'; connect-src 'self'; font-src 'self'; frame-ancestors 'none'; base-uri 'self'";

function serveFile(req, res, file, { immutable = false, html = false } = {}) {
  let st;
  try { st = fs.statSync(file); } catch { return false; }
  if (!st.isFile()) return false;
  const ext = path.extname(file).toLowerCase();
  const type = TYPES[ext] || 'application/octet-stream';
  const etag = `"${st.size.toString(16)}-${Math.round(st.mtimeMs).toString(16)}"`;
  const headers = { ETag: etag, 'Cache-Control': immutable ? 'public, max-age=31536000, immutable' : 'no-cache' };
  if (html) headers['Content-Security-Policy'] = CSP;
  if (req.headers['if-none-match'] === etag) { res.writeHead(304, headers); res.end(); return true; }
  send(req, res, 200, fs.readFileSync(file), type, headers, file + etag);
  return true;
}

/* index.html con el catálogo incrustado (primer pintado sin esperar a la red) */
let indexCache = null;
function serveIndex(req, res) {
  const file = path.join(PUBLIC, 'index.html');
  const mt = fs.statSync(file).mtimeMs;
  if (!indexCache || indexCache.mt !== mt) {
    const data = JSON.stringify(publicCatalog()).replace(/</g, '\\u003c').replace(/ /g, '\\u2028').replace(/ /g, '\\u2029');
    const html = fs.readFileSync(file, 'utf8').replace('<!--CATALOG-->', `<script>window.__CK=${data}</script>`);
    indexCache = { mt, html, etag: `"i${db.rev}-${Math.round(mt)}"` };
  }
  const headers = { ETag: indexCache.etag, 'Cache-Control': 'no-cache', 'Content-Security-Policy': CSP };
  if (req.headers['if-none-match'] === indexCache.etag) { res.writeHead(304, headers); return res.end(); }
  send(req, res, 200, indexCache.html, TYPES['.html'], headers, 'index' + indexCache.etag);
}

function publicCatalog() {
  const { storeName, whatsapp, tagline, announcement, greeting, currency } = db.settings;
  return {
    rev: db.rev,
    settings: { storeName, whatsapp, tagline, announcement, greeting, currency },
    models: db.models,
    products: db.products.filter((p) => p.visible).sort((a, b) => (b.featured - a.featured) || (b.createdAt - a.createdAt)),
  };
}

/* ───────────────────────── Imágenes subidas ───────────────────────── */
function sniff(buf) {
  if (buf.length > 12 && buf.toString('ascii', 0, 4) === 'RIFF' && buf.toString('ascii', 8, 12) === 'WEBP') return '.webp';
  if (buf.length > 8 && buf[0] === 0x89 && buf.toString('ascii', 1, 4) === 'PNG') return '.png';
  if (buf.length > 3 && buf[0] === 0xff && buf[1] === 0xd8) return '.jpg';
  return '';
}
function gcUploads() {
  const used = new Set();
  for (const p of db.products) for (const c of p.colors) for (const u of [c.front, c.frontThumb, c.back]) if (u) used.add(path.basename(u));
  for (const f of fs.readdirSync(UPLOADS)) {
    if (used.has(f)) continue;
    try { const fp = path.join(UPLOADS, f); if (Date.now() - fs.statSync(fp).mtimeMs > 36e5) fs.unlinkSync(fp); } catch { /* nada */ }
  }
}

/* ───────────────────────── API ───────────────────────── */
async function api(req, res, url, p) {
  const m = req.method;
  if (p === '/api/catalog' && m === 'GET') {
    const etag = `"c${db.rev}"`;
    if (req.headers['if-none-match'] === etag) { res.writeHead(304, { ETag: etag }); return res.end(); }
    return send(req, res, 200, JSON.stringify(publicCatalog()), TYPES['.json'], { ETag: etag, 'Cache-Control': 'no-cache' }, 'cat' + etag);
  }
  if (p === '/api/login' && m === 'POST') {
    const ip = req.socket.remoteAddress;
    if (tooManyAttempts(ip)) return json(req, res, 429, { error: 'Demasiados intentos, espera un minuto.' });
    const body = await readJson(req);
    if (!checkPassword(body.password)) return json(req, res, 401, { error: 'Contraseña incorrecta' });
    const secure = req.headers['x-forwarded-proto'] === 'https' ? '; Secure' : '';
    return json(req, res, 200, { ok: true }, { 'Set-Cookie': `ck_admin=${makeToken()}; HttpOnly; SameSite=Strict; Path=/; Max-Age=${14 * 86400}${secure}` });
  }
  if (p === '/api/logout' && m === 'POST') return json(req, res, 200, { ok: true }, { 'Set-Cookie': 'ck_admin=; HttpOnly; SameSite=Strict; Path=/; Max-Age=0' });

  if (!p.startsWith('/api/admin/')) return json(req, res, 404, { error: 'No encontrado' });
  if (!isAdmin(req)) return json(req, res, 401, { error: 'Sesión expirada' });
  if (m !== 'GET' && !req.headers['x-requested-with']) return json(req, res, 400, { error: 'Solicitud inválida' });

  if (p === '/api/admin/db' && m === 'GET') return json(req, res, 200, { ...db, isDefaultPassword: isDefaultPassword() });

  if (p === '/api/admin/product' && m === 'PUT') {
    const body = await readJson(req);
    const i = db.products.findIndex((x) => x.id === body.id);
    const prod = normProduct(body, i >= 0 ? db.products[i] : null);
    if (i >= 0) db.products[i] = prod; else db.products.unshift(prod);
    saveDb(); gcUploads();
    return json(req, res, 200, prod);
  }
  const del = p.match(/^\/api\/admin\/product\/([\w-]+)$/);
  if (del && m === 'DELETE') {
    db.products = db.products.filter((x) => x.id !== del[1]);
    saveDb(); gcUploads();
    return json(req, res, 200, { ok: true });
  }
  if (p === '/api/admin/models' && m === 'PUT') {
    db.models = normModels((await readJson(req)).models);
    for (const pr of db.products) {
      const mod = db.models.find((x) => x.id === pr.modelId);
      if (!mod) { pr.modelId = ''; pr.subId = ''; } else if (!mod.subs.some((s) => s.id === pr.subId)) pr.subId = '';
    }
    saveDb();
    return json(req, res, 200, { models: db.models, products: db.products });
  }
  if (p === '/api/admin/settings' && m === 'PUT') {
    db.settings = normSettings(await readJson(req));
    saveDb();
    return json(req, res, 200, db.settings);
  }
  if (p === '/api/admin/password' && m === 'POST') {
    const body = await readJson(req);
    if (process.env.ADMIN_PASSWORD) return json(req, res, 400, { error: 'La contraseña se controla con la variable ADMIN_PASSWORD.' });
    if (!checkPassword(body.current)) return json(req, res, 401, { error: 'Contraseña actual incorrecta' });
    const next = String(body.next || '');
    if (next.length < 8) return json(req, res, 400, { error: 'Usa al menos 8 caracteres' });
    auth.salt = crypto.randomBytes(16).toString('hex');
    auth.hash = scrypt(next, auth.salt).toString('hex');
    auth.secret = crypto.randomBytes(32).toString('hex'); // cierra otras sesiones
    saveAuth();
    return json(req, res, 200, { ok: true }, { 'Set-Cookie': `ck_admin=${makeToken()}; HttpOnly; SameSite=Strict; Path=/; Max-Age=${14 * 86400}` });
  }
  if (p === '/api/admin/upload' && m === 'POST') {
    const buf = await readBody(req, 8e6);
    const ext = sniff(buf);
    if (!ext) return json(req, res, 415, { error: 'Solo se permiten imágenes WebP, PNG o JPG' });
    const name = crypto.randomBytes(8).toString('hex') + ext;
    fs.writeFileSync(path.join(UPLOADS, name), buf);
    return json(req, res, 200, { url: '/uploads/' + name });
  }
  return json(req, res, 404, { error: 'No encontrado' });
}

/* ───────────────────────── Servidor ───────────────────────── */
const server = http.createServer(async (req, res) => {
  try {
    if (req.method !== 'GET' && req.method !== 'HEAD' && !req.url.startsWith('/api/')) { res.writeHead(405); return res.end(); }
    const url = new URL(req.url, 'http://localhost');
    let p;
    try { p = decodeURIComponent(url.pathname); } catch { res.writeHead(400); return res.end(); }
    if (p.includes('\0')) { res.writeHead(400); return res.end(); }

    if (p.startsWith('/api/')) return await api(req, res, url, p);
    if (p === '/' || p === '/index.html') return serveIndex(req, res);
    if (p === '/admin' || p === '/admin/') return serveFile(req, res, path.join(PUBLIC, 'admin.html'), { html: true });
    if (p === '/healthz') return json(req, res, 200, { ok: true });

    const isUpload = p.startsWith('/uploads/');
    const base = isUpload ? UPLOADS : PUBLIC;
    const rel = isUpload ? p.slice('/uploads/'.length) : p;
    const file = path.join(base, rel);
    if (file !== base && !file.startsWith(base + path.sep)) { res.writeHead(403); return res.end(); }
    const immutable = isUpload || p.startsWith('/fonts/');
    if (serveFile(req, res, file, { immutable })) return;
    send(req, res, 404, 'No encontrado', TYPES['.txt'], { 'Cache-Control': 'no-store' });
  } catch (e) {
    if (!res.headersSent) json(req, res, e.status || 500, { error: e.status ? e.message : 'Error del servidor' });
    if (!e.status) console.error(e);
  }
});

server.keepAliveTimeout = 65e3;
server.listen(PORT, () => {
  console.log(`\n  🌈 Comikids listo en  http://localhost:${PORT}`);
  console.log(`  🔐 Panel de administración  http://localhost:${PORT}/admin`);
  if (isDefaultPassword()) console.log(`  ⚠️  Contraseña inicial: ${DEFAULT_PASSWORD}  (cámbiala dentro del panel)\n`);
});
