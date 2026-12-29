import http from 'node:http';
import fs from 'node:fs';
import path from 'node:path';
import os from 'node:os';
import { fileURLToPath } from 'node:url';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

const HOST = '0.0.0.0';
const PORT = Number(process.env.PORT) || 8088;
const DIST_DIR = path.join(__dirname, 'dist');
const PUBLIC_DIR = path.join(__dirname, 'public');
const MEDIA_DIR = path.join(__dirname, 'media');
const LOCAL_CONFIG_FILE = path.join(__dirname, 'config.local.json');
const LOG_DIR = path.join(__dirname, 'logs');
const LOG_FILE = path.join(LOG_DIR, 'probe-events.jsonl');

// In-memory single-use LAN pairing sessions (5-min TTL, never written to disk)
const PAIR_TTL_MS = 5 * 60 * 1000;
const pairSessions = new Map();
// Live SSE remote listeners keyed by 4-6 digit code
const remoteClients = new Map();
const ALLOWED_REMOTE_TABS = new Set(['home', 'movies', 'shows', 'mylist', 'search', 'settings']);
const ALLOWED_SETTING_KEYS = new Set([
  'tmdbKey', 'jellyfinUrl', 'jellyfinApiKey', 'jellyfinUserId',
  'localBaseUrl', 'catalogMode', 'preferredBackend',
  'includeTestMatrix', 'autoplayNext', 'telemetry'
]);

function prunePairSessions() {
  const now = Date.now();
  for (const [code, entry] of pairSessions.entries()) {
    if (now > entry.expiresAt) pairSessions.delete(code);
  }
}

function sanitizeSettings(raw) {
  const out = {};
  if (!raw || typeof raw !== 'object') return out;
  for (const key of ALLOWED_SETTING_KEYS) {
    if (raw[key] !== undefined && raw[key] !== null) {
      if (key === 'includeTestMatrix' || key === 'autoplayNext' || key === 'telemetry') {
        out[key] = !!raw[key];
      } else {
        out[key] = String(raw[key]).trim();
      }
    }
  }
  return out;
}

fs.mkdirSync(LOG_DIR, { recursive: true });
fs.mkdirSync(MEDIA_DIR, { recursive: true });

const MIME_TYPES = {
  '.html': 'text/html; charset=utf-8',
  '.htm': 'text/html; charset=utf-8',
  '.js': 'application/javascript; charset=utf-8',
  '.mjs': 'application/javascript; charset=utf-8',
  '.css': 'text/css; charset=utf-8',
  '.json': 'application/json; charset=utf-8',
  '.png': 'image/png',
  '.jpg': 'image/jpeg',
  '.jpeg': 'image/jpeg',
  '.gif': 'image/gif',
  '.svg': 'image/svg+xml',
  '.ico': 'image/x-icon',
  '.txt': 'text/plain; charset=utf-8',
  '.mp4': 'video/mp4',
  '.webm': 'video/webm',
  '.mkv': 'video/x-matroska',
  '.mov': 'video/quicktime',
  '.m3u8': 'application/vnd.apple.mpegurl',
  '.ts': 'video/mp2t'
};

const MEDIA_EXTS = new Set(['.mp4', '.webm', '.mkv', '.mov', '.m3u8']);

function setNoCacheHeaders(res) {
  res.setHeader('Cache-Control', 'no-store, no-cache, must-revalidate');
  res.setHeader('Pragma', 'no-cache');
  res.setHeader('Expires', '0');
}

function getLanIpv4Addresses() {
  const interfaces = os.networkInterfaces();
  const addresses = [];
  for (const name of Object.keys(interfaces)) {
    const entries = interfaces[name] || [];
    for (const entry of entries) {
      if (entry.family === 'IPv4' && !entry.internal) {
        addresses.push({ name, address: entry.address });
      }
    }
  }
  return addresses;
}

function getClientIp(req) {
  return (req.socket && req.socket.remoteAddress) || 'unknown';
}

function summarizePayload(entry) {
  const data = entry.payload || {};
  const type = data.type || 'event';
  const ts = entry.receivedAt;
  const ip = entry.clientIp;
  const build = data.build ? ` [${data.build}]` : '';

  if (type === 'probe') {
    const env = data.env || {};
    const screen = env.screen || {};
    const vp = env.viewport || {};
    const hisense = data.hisenseCalls || {};
    const model = hisense.Hisense_GetModelName && hisense.Hisense_GetModelName.value;
    const fw = hisense.Hisense_GetFirmWareVersion && hisense.Hisense_GetFirmWareVersion.value;
    const chip = hisense.Hisense_GetChipSetName && hisense.Hisense_GetChipSetName.value;
    console.log(
      `[${ts}] PROBE${build} from ${ip} | UA: ${env.userAgent || 'n/a'} | ` +
      `Screen: ${screen.width}x${screen.height} VP: ${vp.width}x${vp.height} DPR: ${env.devicePixelRatio} | ` +
      `Model: ${model ?? 'n/a'} FW: ${fw ?? 'n/a'} Chip: ${chip ?? 'n/a'}`
    );
    return;
  }

  if (type === 'keydown') {
    const k = data.event || {};
    console.log(
      `[${ts}] KEY${build} from ${ip} | key=${JSON.stringify(k.key)} ` +
      `code=${JSON.stringify(k.code)} keyCode=${k.keyCode} which=${k.which} ts=${k.timestamp}`
    );
    return;
  }

  if (type === 'error') {
    console.log(`[${ts}] ERROR${build} from ${ip} | ${data.message || 'unknown error'} (${data.source || ''}:${data.lineno || ''})`);
    return;
  }

  console.log(`[${ts}] ${String(type).toUpperCase()}${build} from ${ip} | ${JSON.stringify(data).slice(0, 240)}`);
}

function appendLogEntry(entry) {
  fs.appendFile(LOG_FILE, JSON.stringify(entry) + '\n', (err) => {
    if (err) console.error('Failed to append log entry:', err.message);
  });
}

function handleLog(req, res) {
  setNoCacheHeaders(res);
  res.setHeader('Content-Type', 'application/json; charset=utf-8');
  res.setHeader('Access-Control-Allow-Origin', '*');

  const chunks = [];
  let totalBytes = 0;
  const MAX_BYTES = 1024 * 1024;

  req.on('data', (chunk) => {
    totalBytes += chunk.length;
    if (totalBytes <= MAX_BYTES) chunks.push(chunk);
  });

  req.on('end', () => {
    if (totalBytes > MAX_BYTES) {
      res.writeHead(413);
      res.end(JSON.stringify({ ok: false, error: 'Payload too large' }));
      return;
    }

    const rawBody = Buffer.concat(chunks).toString('utf8');
    let payload;
    try {
      payload = rawBody ? JSON.parse(rawBody) : {};
    } catch {
      payload = { type: 'raw', raw: rawBody };
    }

    const entry = {
      receivedAt: new Date().toISOString(),
      clientIp: getClientIp(req),
      userAgentHeader: req.headers['user-agent'] || null,
      contentType: req.headers['content-type'] || null,
      payload
    };

    appendLogEntry(entry);
    summarizePayload(entry);

    res.writeHead(200);
    res.end(JSON.stringify({ ok: true }));
  });

  req.on('error', (err) => {
    res.writeHead(500);
    res.end(JSON.stringify({ ok: false, error: err.message }));
  });
}

function handlePairPost(req, res) {
  setNoCacheHeaders(res);
  res.setHeader('Content-Type', 'application/json; charset=utf-8');
  res.setHeader('Access-Control-Allow-Origin', '*');
  prunePairSessions();

  const chunks = [];
  let total = 0;
  req.on('data', (c) => { total += c.length; if (total <= 16384) chunks.push(c); });
  req.on('end', () => {
    try {
      const body = JSON.parse(Buffer.concat(chunks).toString('utf8') || '{}');
      const code = String(body.code || '').trim();
      if (!/^[0-9]{4,6}$/.test(code)) {
        res.writeHead(400);
        res.end(JSON.stringify({ ok: false, error: 'Invalid code' }));
        return;
      }
      const settings = sanitizeSettings(body.settings);
      pairSessions.set(code, { settings, expiresAt: Date.now() + PAIR_TTL_MS });
      console.log(`[${new Date().toISOString()}] PAIR stored for code ${code} (${Object.keys(settings).join(', ')})`);
      res.writeHead(200);
      res.end(JSON.stringify({ ok: true }));
    } catch {
      res.writeHead(400);
      res.end(JSON.stringify({ ok: false, error: 'Invalid JSON' }));
    }
  });
}

function handlePairGet(req, res, url) {
  setNoCacheHeaders(res);
  res.setHeader('Content-Type', 'application/json; charset=utf-8');
  res.setHeader('Access-Control-Allow-Origin', '*');
  prunePairSessions();

  const code = String(url.searchParams.get('code') || '').trim();
  if (!/^[0-9]{4,6}$/.test(code)) {
    res.writeHead(400);
    res.end(JSON.stringify({ ok: false, error: 'Invalid code' }));
    return;
  }
  const entry = pairSessions.get(code);
  if (!entry) {
    res.writeHead(200);
    res.end(JSON.stringify({ ok: true, pending: true }));
    return;
  }
  // Single-use: wipe immediately after TV reads it
  pairSessions.delete(code);
  console.log(`[${new Date().toISOString()}] PAIR consumed by TV for code ${code}`);
  res.writeHead(200);
  res.end(JSON.stringify({ ok: true, pending: false, settings: entry.settings }));
}

function handleLocalConfig(req, res) {
  setNoCacheHeaders(res);
  res.setHeader('Content-Type', 'application/json; charset=utf-8');
  res.setHeader('Access-Control-Allow-Origin', '*');
  if (!fs.existsSync(LOCAL_CONFIG_FILE)) {
    res.writeHead(404);
    res.end(JSON.stringify({ ok: false, error: 'config.local.json not found' }));
    return;
  }
  try {
    const raw = JSON.parse(fs.readFileSync(LOCAL_CONFIG_FILE, 'utf8'));
    const settings = sanitizeSettings(raw);
    console.log(`[${new Date().toISOString()}] LOCAL_CONFIG imported (${Object.keys(settings).join(', ')})`);
    res.writeHead(200);
    res.end(JSON.stringify({ ok: true, settings }));
  } catch (err) {
    res.writeHead(500);
    res.end(JSON.stringify({ ok: false, error: err.message }));
  }
}

function handleRemoteStream(req, res, url) {
  const code = String(url.searchParams.get('code') || '').trim();
  if (!/^[0-9]{4,6}$/.test(code)) {
    res.writeHead(400, { 'Content-Type': 'application/json; charset=utf-8' });
    res.end(JSON.stringify({ ok: false, error: 'Invalid code' }));
    return;
  }

  res.writeHead(200, {
    'Content-Type': 'text/event-stream; charset=utf-8',
    'Cache-Control': 'no-cache, no-store',
    Connection: 'keep-alive',
    'X-Accel-Buffering': 'no',
    'Access-Control-Allow-Origin': '*'
  });
  res.write(': connected\n\n');

  let set = remoteClients.get(code);
  if (!set) {
    set = new Set();
    remoteClients.set(code, set);
  }
  set.add(res);
  console.log(`[${new Date().toISOString()}] REMOTE TV connected code=${code} (listeners=${set.size})`);

  const ping = setInterval(() => {
    try { res.write(': ping\n\n'); } catch {}
  }, 20000);

  req.on('close', () => {
    clearInterval(ping);
    const cur = remoteClients.get(code);
    if (cur) {
      cur.delete(res);
      if (cur.size === 0) remoteClients.delete(code);
    }
  });
}

function handleRemoteSend(req, res) {
  setNoCacheHeaders(res);
  res.setHeader('Content-Type', 'application/json; charset=utf-8');
  res.setHeader('Access-Control-Allow-Origin', '*');

  const chunks = [];
  let total = 0;
  req.on('data', (c) => { total += c.length; if (total <= 16384) chunks.push(c); });
  req.on('end', () => {
    try {
      const body = JSON.parse(Buffer.concat(chunks).toString('utf8') || '{}');
      const code = String(body.code || '').trim();
      if (!/^[0-9]{4,6}$/.test(code)) {
        res.writeHead(400);
        res.end(JSON.stringify({ ok: false, error: 'Invalid code' }));
        return;
      }

      let msg = null;
      if (body.action === 'key' && Number(body.keyCode) > 0) {
        msg = { action: 'key', keyCode: Number(body.keyCode) };
      } else if (body.action === 'text') {
        msg = { action: 'text', value: String(body.value || ''), mode: body.mode === 'append' ? 'append' : 'replace' };
      } else if (body.action === 'tab' && ALLOWED_REMOTE_TABS.has(String(body.tab || ''))) {
        msg = { action: 'tab', tab: String(body.tab) };
      } else if (body.action === 'settings' && body.settings) {
        msg = { action: 'settings', settings: sanitizeSettings(body.settings) };
      }

      if (!msg) {
        res.writeHead(400);
        res.end(JSON.stringify({ ok: false, error: 'Unsupported action' }));
        return;
      }

      const listeners = remoteClients.get(code);
      let count = 0;
      if (listeners) {
        const line = `data: ${JSON.stringify(msg)}\n\n`;
        for (const client of listeners) {
          try { client.write(line); count += 1; } catch {}
        }
      }
      res.writeHead(200);
      res.end(JSON.stringify({ ok: true, listeners: count }));
    } catch {
      res.writeHead(400);
      res.end(JSON.stringify({ ok: false, error: 'Invalid JSON' }));
    }
  });
}

function handleServerInfo(req, res) {
  setNoCacheHeaders(res);
  res.setHeader('Content-Type', 'application/json; charset=utf-8');
  res.setHeader('Access-Control-Allow-Origin', '*');
  res.writeHead(200);
  res.end(JSON.stringify({
    ok: true,
    port: PORT,
    lanIps: getLanIpv4Addresses().map((x) => x.address),
    hasLocalConfig: fs.existsSync(LOCAL_CONFIG_FILE)
  }));
}

function handleMediaList(req, res) {
  setNoCacheHeaders(res);
  res.setHeader('Content-Type', 'application/json; charset=utf-8');
  res.setHeader('Access-Control-Allow-Origin', '*');

  try {
    const entries = fs.readdirSync(MEDIA_DIR, { withFileTypes: true });
    const items = [];
    for (const ent of entries) {
      if (!ent.isFile()) continue;
      const ext = path.extname(ent.name).toLowerCase();
      if (!MEDIA_EXTS.has(ext)) continue;
      const stat = fs.statSync(path.join(MEDIA_DIR, ent.name));
      const baseName = path.basename(ent.name, ext);
      items.push({
        id: baseName.toLowerCase().replace(/[^a-z0-9]+/g, '-'),
        file: ent.name,
        matchTitle: baseName.replace(/[._-]+/g, ' ').trim(),
        ext: ext.replace('.', '').toUpperCase(),
        sizeBytes: stat.size
      });
    }
    res.writeHead(200);
    res.end(JSON.stringify({ ok: true, mediaDir: 'media/', items }));
  } catch (err) {
    res.writeHead(500);
    res.end(JSON.stringify({ ok: false, error: err.message }));
  }
}

function handleMediaStream(req, res, pathname) {
  res.setHeader('Access-Control-Allow-Origin', '*');
  let rawName = pathname.slice('/media/'.length);
  try {
    rawName = decodeURIComponent(rawName);
  } catch {
    res.writeHead(400);
    res.end('Bad Request');
    return;
  }

  const safeBase = path.basename(rawName);
  const fullPath = path.join(MEDIA_DIR, safeBase);
  if (!fullPath.startsWith(MEDIA_DIR) || !fs.existsSync(fullPath)) {
    res.writeHead(404);
    res.end('Media Not Found');
    return;
  }

  const stat = fs.statSync(fullPath);
  if (!stat.isFile()) {
    res.writeHead(404);
    res.end('Not Found');
    return;
  }

  const ext = path.extname(fullPath).toLowerCase();
  const contentType = MIME_TYPES[ext] || 'application/octet-stream';
  const total = stat.size;
  const range = req.headers.range;

  res.setHeader('Accept-Ranges', 'bytes');
  res.setHeader('Content-Type', contentType);

  if (range) {
    const match = /bytes=(\d*)-(\d*)/.exec(range);
    if (!match) {
      res.writeHead(416, { 'Content-Range': `bytes */${total}` });
      res.end();
      return;
    }
    const start = match[1] ? Number(match[1]) : 0;
    const end = match[2] ? Math.min(total - 1, Number(match[2])) : total - 1;
    if (isNaN(start) || isNaN(end) || start > end || start >= total) {
      res.writeHead(416, { 'Content-Range': `bytes */${total}` });
      res.end();
      return;
    }
    res.writeHead(206, {
      'Content-Range': `bytes ${start}-${end}/${total}`,
      'Content-Length': end - start + 1
    });
    fs.createReadStream(fullPath, { start, end }).pipe(res);
    return;
  }

  res.writeHead(200, { 'Content-Length': total });
  fs.createReadStream(fullPath).pipe(res);
}

function handleStatic(req, res, pathname) {
  setNoCacheHeaders(res);

  let reqPath = pathname === '/' ? '/index.html' : pathname;
  try {
    reqPath = decodeURIComponent(reqPath);
  } catch {
    res.writeHead(400, { 'Content-Type': 'text/plain; charset=utf-8' });
    res.end('Bad Request');
    return;
  }

  const normalized = path.normalize(reqPath).replace(/^(\.\.[/\\])+/, '');
  const roots = [DIST_DIR, PUBLIC_DIR];
  let resolved = null;
  for (const root of roots) {
    const candidate = path.join(root, normalized);
    if (!candidate.startsWith(root)) continue;
    try {
      if (fs.statSync(candidate).isFile()) {
        resolved = candidate;
        break;
      }
    } catch {}
  }

  if (!resolved) {
    res.writeHead(404, { 'Content-Type': 'text/plain; charset=utf-8' });
    res.end('Not Found');
    return;
  }

  const ext = path.extname(resolved).toLowerCase();
  const contentType = MIME_TYPES[ext] || 'application/octet-stream';
  res.writeHead(200, { 'Content-Type': contentType });
  const stream = fs.createReadStream(resolved);
  stream.on('error', () => {
    if (!res.headersSent) res.writeHead(500, { 'Content-Type': 'text/plain; charset=utf-8' });
    res.end('Internal Server Error');
  });
  stream.pipe(res);
}

const server = http.createServer((req, res) => {
  const url = new URL(req.url || '/', `http://${req.headers.host || 'localhost'}`);
  const pathname = url.pathname;

  if (req.method === 'OPTIONS') {
    setNoCacheHeaders(res);
    res.setHeader('Access-Control-Allow-Origin', '*');
    res.setHeader('Access-Control-Allow-Methods', 'GET, POST, OPTIONS');
    res.setHeader('Access-Control-Allow-Headers', 'Content-Type, Range');
    res.writeHead(204);
    res.end();
    return;
  }

  if (req.method === 'GET' && pathname === '/health') {
    setNoCacheHeaders(res);
    res.setHeader('Content-Type', 'application/json; charset=utf-8');
    res.writeHead(200);
    res.end(JSON.stringify({ ok: true, time: new Date().toISOString() }));
    return;
  }

  if (req.method === 'GET' && pathname === '/api/remote/stream') {
    handleRemoteStream(req, res, url);
    return;
  }

  if (req.method === 'POST' && pathname === '/api/remote/send') {
    handleRemoteSend(req, res);
    return;
  }

  if (req.method === 'GET' && pathname === '/api/info') {
    handleServerInfo(req, res);
    return;
  }

  if (req.method === 'GET' && pathname === '/api/local-config') {
    handleLocalConfig(req, res);
    return;
  }

  if (req.method === 'POST' && pathname === '/api/pair') {
    handlePairPost(req, res);
    return;
  }

  if (req.method === 'GET' && pathname === '/api/pair') {
    handlePairGet(req, res, url);
    return;
  }

  if (req.method === 'GET' && pathname === '/api/media') {
    handleMediaList(req, res);
    return;
  }

  if ((req.method === 'GET' || req.method === 'HEAD') && pathname.startsWith('/media/')) {
    handleMediaStream(req, res, pathname);
    return;
  }

  if (req.method === 'POST' && pathname === '/log') {
    handleLog(req, res);
    return;
  }

  if (req.method === 'GET' || req.method === 'HEAD') {
    console.log(`[${new Date().toISOString()}] ${req.method} ${pathname}${url.search} from ${getClientIp(req)} (${req.headers['user-agent'] || 'no-ua'})`);
    handleStatic(req, res, pathname);
    return;
  }

  setNoCacheHeaders(res);
  res.writeHead(405, { 'Content-Type': 'text/plain; charset=utf-8' });
  res.end('Method Not Allowed');
});

server.listen(PORT, HOST, () => {
  console.log(`VIDAA TV server listening on http://${HOST}:${PORT}`);
  console.log(`Health check: http://127.0.0.1:${PORT}/health`);
  console.log(`Media folder: ${MEDIA_DIR}  (GET /api/media, GET /media/<file>)`);
  console.log(`Log file:     ${LOG_FILE}`);
  console.log('LAN URLs (enter your active Wi-Fi/Ethernet URL in hisense://debug):');
  const lans = getLanIpv4Addresses();
  if (lans.length === 0) {
    console.log('  (No non-internal IPv4 addresses detected)');
  } else {
    for (const lan of lans) {
      console.log(`  [${lan.name}] http://${lan.address}:${PORT}/index.html   (VIDAA TV app)`);
      console.log(`  [${lan.name}] http://${lan.address}:${PORT}/probe.html   (DevProbe diagnostics)`);
    }
  }
});
