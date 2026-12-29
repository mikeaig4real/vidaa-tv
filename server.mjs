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
const LOG_DIR = path.join(__dirname, 'logs');
const LOG_FILE = path.join(LOG_DIR, 'probe-events.jsonl');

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
