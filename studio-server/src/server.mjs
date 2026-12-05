import { createHash, timingSafeEqual } from 'node:crypto';
import { createReadStream } from 'node:fs';
import { stat } from 'node:fs/promises';
import http from 'node:http';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { TelemetryStore } from './store.mjs';
import {
  ValidationError,
  validateEvent,
  validateFeedback,
  validateRegistration
} from './validation.mjs';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const STUDIO_ROOT = path.resolve(__dirname, '..');

const MAX_BODY_BYTES = 64 * 1024;
const DATE_RE = /^\d{4}-\d{2}-\d{2}$/;

const MIME_TYPES = Object.freeze({
  '.html': 'text/html; charset=utf-8',
  '.js': 'application/javascript; charset=utf-8',
  '.mjs': 'application/javascript; charset=utf-8',
  '.css': 'text/css; charset=utf-8',
  '.json': 'application/json; charset=utf-8',
  '.svg': 'image/svg+xml',
  '.png': 'image/png',
  '.jpg': 'image/jpeg',
  '.jpeg': 'image/jpeg',
  '.webp': 'image/webp',
  '.ico': 'image/x-icon',
  '.wasm': 'application/wasm',
  '.txt': 'text/plain; charset=utf-8',
  '.map': 'application/json; charset=utf-8'
});

function sha256(value) {
  return createHash('sha256').update(value, 'utf8').digest();
}

function safeTokenEquals(provided, expected) {
  if (!provided || !expected) return false;
  return timingSafeEqual(sha256(provided), sha256(expected));
}

function extractOpsToken(headers) {
  const xToken = headers['x-ops-token'];
  if (typeof xToken === 'string' && xToken.trim().length > 0) {
    return xToken.trim();
  }
  const auth = headers.authorization;
  if (typeof auth === 'string') {
    const match = /^Bearer\s+(.+)$/i.exec(auth.trim());
    if (match && match[1].trim().length > 0) {
      return match[1].trim();
    }
    if (auth.trim().length > 0) {
      return '';
    }
  }
  return null;
}

function setCorsHeaders(res) {
  res.setHeader('Access-Control-Allow-Origin', '*');
  res.setHeader('Access-Control-Allow-Methods', 'GET, POST, OPTIONS');
  res.setHeader('Access-Control-Allow-Headers', 'Content-Type, x-ops-token, Authorization');
}

function sendJson(res, statusCode, payload, extraHeaders = {}) {
  const body = JSON.stringify(payload);
  setCorsHeaders(res);
  res.writeHead(statusCode, {
    'Content-Type': 'application/json; charset=utf-8',
    'Content-Length': Buffer.byteLength(body),
    'X-Content-Type-Options': 'nosniff',
    ...extraHeaders
  });
  res.end(body);
}

async function readJsonBody(req) {
  let totalBytes = 0;
  const chunks = [];
  for await (const chunk of req) {
    totalBytes += chunk.length;
    if (totalBytes > MAX_BODY_BYTES) {
      throw new ValidationError('Request body too large', 413);
    }
    chunks.push(chunk);
  }
  const raw = Buffer.concat(chunks).toString('utf8').trim();
  if (!raw) {
    throw new ValidationError('Empty JSON body', 400);
  }
  try {
    return JSON.parse(raw);
  } catch {
    throw new ValidationError('Malformed JSON body', 400);
  }
}

async function fileStats(filePath) {
  try {
    const st = await stat(filePath);
    return st.isFile() ? st : null;
  } catch {
    return null;
  }
}

async function serveStaticFile(req, res, staticRoot, pathname) {
  let decodedPath;
  try {
    decodedPath = decodeURIComponent(pathname);
  } catch {
    sendJson(res, 400, { ok: false, error: 'Invalid URL encoding' });
    return;
  }

  const relativePath = decodedPath.replace(/^\/+/, '');
  let targetPath = path.resolve(staticRoot, relativePath || 'index.html');

  // Strict path traversal guard
  if (targetPath !== staticRoot && !targetPath.startsWith(staticRoot + path.sep)) {
    sendJson(res, 403, { ok: false, error: 'Forbidden' });
    return;
  }

  let st = await fileStats(targetPath);
  if (!st && decodedPath.endsWith('/')) {
    const dirIndex = path.resolve(targetPath, 'index.html');
    if (dirIndex.startsWith(staticRoot + path.sep)) {
      targetPath = dirIndex;
      st = await fileStats(targetPath);
    }
  }

  // SPA fallback for routes without a file extension
  if (!st) {
    const hasExtension = path.extname(decodedPath) !== '';
    if (!hasExtension) {
      const spaIndex = path.join(staticRoot, 'index.html');
      const spaStat = await fileStats(spaIndex);
      if (spaStat) {
        targetPath = spaIndex;
        st = spaStat;
      }
    }
  }

  if (!st) {
    sendJson(res, 404, { ok: false, error: 'Not found' });
    return;
  }

  const ext = path.extname(targetPath).toLowerCase();
  const contentType = MIME_TYPES[ext] ?? 'application/octet-stream';
  const cacheControl = ext === '.html' ? 'no-cache' : 'public, max-age=300';

  setCorsHeaders(res);
  res.writeHead(200, {
    'Content-Type': contentType,
    'Content-Length': st.size,
    'Cache-Control': cacheControl,
    'X-Content-Type-Options': 'nosniff'
  });

  if (req.method === 'HEAD') {
    res.end();
    return;
  }

  const stream = createReadStream(targetPath);
  stream.on('error', () => {
    if (!res.headersSent) {
      sendJson(res, 500, { ok: false, error: 'Failed to read asset' });
    } else {
      res.destroy();
    }
  });
  stream.pipe(res);
}

/**
 * Resolves runtime configuration from options and environment variables.
 */
export function resolveServerConfig(options = {}) {
  const staticDirInput = options.staticDir ?? process.env.STATIC_DIR;
  const dataDirInput = options.dataDir ?? process.env.STUDIO_DATA_DIR;

  const staticDir = staticDirInput
    ? path.resolve(process.cwd(), staticDirInput)
    : path.resolve(STUDIO_ROOT, '../minigame/dist/web');

  const dataDir = dataDirInput
    ? path.resolve(process.cwd(), dataDirInput)
    : path.resolve(STUDIO_ROOT, 'data');

  const portRaw = options.port ?? process.env.PORT ?? '3001';
  const port = Number(portRaw);
  const host = options.host ?? process.env.HOST ?? '0.0.0.0';
  const opsToken = options.opsToken ?? process.env.OPS_READONLY_TOKEN ?? '';

  return {
    port: Number.isFinite(port) ? port : 3001,
    host,
    staticDir,
    dataDir,
    opsToken: String(opsToken).trim()
  };
}

/**
 * Creates a configured Node.js HTTP server instance for the Studio H5 preview and telemetry ops API.
 */
export function createStudioServer(options = {}) {
  const config = resolveServerConfig(options);
  const store = new TelemetryStore(config.dataDir);
  const nowFn = options.now ?? (() => new Date());

  const server = http.createServer(async (req, res) => {
    try {
      if (req.method === 'OPTIONS') {
        setCorsHeaders(res);
        res.writeHead(204);
        res.end();
        return;
      }

      const url = new URL(req.url || '/', 'http://localhost');
      const pathname = url.pathname;

      if (pathname === '/api/health' && (req.method === 'GET' || req.method === 'HEAD')) {
        const mem = process.memoryUsage();
        sendJson(res, 200, {
          ok: true,
          service: 'studio-server',
          status: 'healthy',
          uptimeSec: Math.round(process.uptime()),
          memoryMb: Math.round((mem.rss / (1024 * 1024)) * 100) / 100,
          timestamp: nowFn().toISOString()
        });
        return;
      }

      if (pathname === '/api/telemetry/register' && req.method === 'POST') {
        const body = await readJsonBody(req);
        const record = validateRegistration(body, nowFn().toISOString());
        await store.appendRegistration(record);
        sendJson(res, 201, {
          ok: true,
          id: record.id,
          sessionId: record.sessionId,
          role: record.role,
          channel: record.channel,
          registeredAt: record.createdAt
        });
        return;
      }

      if (pathname === '/api/telemetry/event' && req.method === 'POST') {
        const body = await readJsonBody(req);
        const record = validateEvent(body, nowFn().toISOString());
        await store.appendEvent(record);
        sendJson(res, 201, {
          ok: true,
          id: record.id,
          eventType: record.eventType,
          game: record.game,
          recordedAt: record.createdAt
        });
        return;
      }

      if (pathname === '/api/telemetry/feedback' && req.method === 'POST') {
        const body = await readJsonBody(req);
        const record = validateFeedback(body, nowFn().toISOString());
        await store.appendFeedback(record);
        sendJson(res, 201, {
          ok: true,
          id: record.id,
          prototype: record.prototype,
          rating: record.rating,
          recordedAt: record.createdAt
        });
        return;
      }

      if (pathname === '/api/ops/digest' && req.method === 'GET') {
        if (!config.opsToken) {
          sendJson(res, 403, { ok: false, error: 'Ops digest is disabled' }, { 'Cache-Control': 'no-store' });
          return;
        }
        const providedToken = extractOpsToken(req.headers);
        if (providedToken === null) {
          sendJson(res, 401, { ok: false, error: 'Missing ops token' }, { 'Cache-Control': 'no-store' });
          return;
        }
        if (!safeTokenEquals(providedToken, config.opsToken)) {
          sendJson(res, 403, { ok: false, error: 'Invalid ops token' }, { 'Cache-Control': 'no-store' });
          return;
        }

        const todayParam = url.searchParams.get('today') ?? url.searchParams.get('date');
        if (todayParam !== null && !DATE_RE.test(todayParam)) {
          sendJson(res, 400, { ok: false, error: 'today/date query param must be YYYY-MM-DD' });
          return;
        }

        const today = todayParam ?? nowFn().toISOString().slice(0, 10);
        const digest = await store.buildOpsDigest({ today });
        sendJson(res, 200, digest, { 'Cache-Control': 'no-store' });
        return;
      }

      if (pathname.startsWith('/api/')) {
        sendJson(res, 404, { ok: false, error: 'API endpoint not found' });
        return;
      }

      if (req.method !== 'GET' && req.method !== 'HEAD') {
        sendJson(res, 405, { ok: false, error: 'Method not allowed' });
        return;
      }

      await serveStaticFile(req, res, config.staticDir, pathname);
    } catch (err) {
      if (err instanceof ValidationError) {
        sendJson(res, err.statusCode, { ok: false, error: err.message });
        return;
      }
      sendJson(res, 500, { ok: false, error: 'Internal server error' });
    }
  });

  return { server, config, store };
}

/**
 * Starts the HTTP server and resolves once listening.
 */
export async function startStudioServer(options = {}) {
  const { server, config, store } = createStudioServer(options);
  await store.ensureDir();
  await new Promise((resolve, reject) => {
    server.once('error', reject);
    server.listen(config.port, config.host, () => {
      server.removeListener('error', reject);
      resolve();
    });
  });
  return { server, config, store };
}

const isDirectRun = process.argv[1] && path.resolve(process.argv[1]) === __filename;
if (isDirectRun) {
  startStudioServer()
    .then(({ server, config }) => {
      const addr = server.address();
      const boundPort = typeof addr === 'object' && addr ? addr.port : config.port;
      console.log(
        `[studio-server] listening on http://${config.host}:${boundPort} (static=${config.staticDir}, data=${config.dataDir}, opsAuth=${config.opsToken ? 'configured' : 'disabled'})`
      );

      const shutdown = () => {
        server.close(() => process.exit(0));
      };
      process.on('SIGINT', shutdown);
      process.on('SIGTERM', shutdown);
    })
    .catch((err) => {
      console.error('[studio-server] failed to start:', err.message);
      process.exit(1);
    });
}
