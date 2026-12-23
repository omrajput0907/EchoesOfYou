/**
 * Lightweight file-backed share store used by Vite dev/preview middleware
 * and the production static server (`server.mjs`).
 *
 * Stores ONLY the privacy-safe luminance-map payload (never the raw photograph),
 * keyed by a cryptographically random URL-safe ID.
 */
import crypto from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';

const ID_REGEX = /^[A-Za-z0-9_-]{6,24}$/;
const MAX_BODY_BYTES = 320 * 1024; // 320 KB ceiling for compact color/luminance + 127-lang payloads
const LANG_CODE_REGEX = /^[a-z]{2,3}(-[A-Za-z]{2})?$/;
const ALLOWED_ENCODINGS = new Set(['raw', 'deflate-delta', 'raw-rgb', 'deflate-delta-rgb']);

function sendJson(res, status, obj) {
  const body = JSON.stringify(obj);
  res.statusCode = status;
  res.setHeader('Content-Type', 'application/json; charset=utf-8');
  res.setHeader('Cache-Control', 'no-store');
  res.end(body);
}

function validatePayload(data) {
  if (!data || typeof data !== 'object') return 'Invalid share payload.';
  if (typeof data.phrase !== 'string' || !data.phrase.trim() || data.phrase.length > 120) {
    return 'Missing or invalid phrase.';
  }
  if (!data.grid || typeof data.grid !== 'object') return 'Missing intensity map.';
  const w = Number(data.grid.w);
  const h = Number(data.grid.h);
  if (!Number.isInteger(w) || !Number.isInteger(h) || w < 16 || h < 16 || w > 180 || h > 180) {
    return 'Invalid intensity map dimensions.';
  }
  if (typeof data.grid.data !== 'string' || data.grid.data.length === 0 || data.grid.data.length > 260000) {
    return 'Invalid intensity map data.';
  }
  return null;
}

function sanitizeShareRecord(raw) {
  const clip = (val, max) => (typeof val === 'string' ? val.replace(/[\u0000-\u001F\u007F]+/g, ' ').trim().slice(0, max) : '');
  const translations = {};
  if (raw.translations && typeof raw.translations === 'object') {
    for (const [k, v] of Object.entries(raw.translations)) {
      if (LANG_CODE_REGEX.test(k) && typeof v === 'string') {
        const cleaned = clip(v, 140);
        if (cleaned) translations[k] = cleaned;
      }
    }
  }
  const enabledLanguages = Array.isArray(raw.enabledLanguages)
    ? raw.enabledLanguages.filter((c) => typeof c === 'string' && LANG_CODE_REGEX.test(c)).slice(0, 140)
    : [];

  return {
    v: 1,
    createdAt: new Date().toISOString(),
    phrase: clip(raw.phrase, 60),
    sourceLang: LANG_CODE_REGEX.test(raw.sourceLang) ? raw.sourceLang : 'en',
    translations,
    enabledLanguages,
    meta: {
      to: clip(raw.meta?.to, 40),
      from: clip(raw.meta?.from, 40),
      note: clip(raw.meta?.note, 140),
      allowDownload: Boolean(raw.meta?.allowDownload)
    },
    settings: {
      mode: ['chiaroscuro', 'relief', 'inverted'].includes(raw.settings?.mode) ? raw.settings.mode : 'chiaroscuro',
      colorMode: raw.settings?.colorMode === 'mono' ? 'mono' : 'color',
      targetPhrases: Math.min(26000, Math.max(5000, Math.round(Number(raw.settings?.targetPhrases) || 11000))),
      density: Math.min(1.75, Math.max(0.65, Number(raw.settings?.density) || 1.25)),
      fontSizeScale: Math.min(1.4, Math.max(0.7, Number(raw.settings?.fontSizeScale) || 1.0)),
      multilingual: raw.settings?.multilingual !== false,
      originalShare: Math.min(1, Math.max(0.04, Number(raw.settings?.originalShare) || 0.12)),
      seed: Math.abs(Math.round(Number(raw.settings?.seed) || 2026)) % 1000000
    },
    grid: {
      w: Number(raw.grid.w),
      h: Number(raw.grid.h),
      enc: ALLOWED_ENCODINGS.has(raw.grid.enc) ? raw.grid.enc : 'deflate-delta',
      data: raw.grid.data
    }
  };
}

export function createShareHandler(sharesDir) {
  const resolvedDir = path.resolve(sharesDir);
  if (!fs.existsSync(resolvedDir)) {
    fs.mkdirSync(resolvedDir, { recursive: true });
  }

  return function handleShareApi(req, res, next) {
    const urlObj = new URL(req.url || '/', 'http://localhost');
    const pathname = urlObj.pathname;

    if (pathname === '/api/shares' && req.method === 'POST') {
      let bytes = 0;
      const chunks = [];
      let aborted = false;

      req.on('data', (chunk) => {
        if (aborted) return;
        bytes += chunk.length;
        if (bytes > MAX_BODY_BYTES) {
          aborted = true;
          sendJson(res, 413, { error: 'Share payload exceeds maximum size.' });
          req.destroy();
          return;
        }
        chunks.push(chunk);
      });

      req.on('end', () => {
        if (aborted) return;
        try {
          const parsed = JSON.parse(Buffer.concat(chunks).toString('utf-8'));
          const errMsg = validatePayload(parsed);
          if (errMsg) {
            sendJson(res, 400, { error: errMsg });
            return;
          }
          const id = crypto.randomBytes(6).toString('base64url'); // 8 URL-safe chars
          const record = sanitizeShareRecord(parsed);
          const filePath = path.join(resolvedDir, `${id}.json`);
          fs.writeFileSync(filePath, JSON.stringify(record), 'utf-8');
          sendJson(res, 201, { id });
        } catch (_err) {
          sendJson(res, 400, { error: 'Malformed JSON payload.' });
        }
      });
      return;
    }

    if (pathname.startsWith('/api/shares/') && req.method === 'GET') {
      const id = pathname.slice('/api/shares/'.length);
      if (!ID_REGEX.test(id)) {
        sendJson(res, 400, { error: 'Invalid share ID.' });
        return;
      }
      const filePath = path.join(resolvedDir, `${id}.json`);
      if (!filePath.startsWith(resolvedDir) || !fs.existsSync(filePath)) {
        sendJson(res, 404, { error: 'Shared portrait not found.' });
        return;
      }
      try {
        const raw = fs.readFileSync(filePath, 'utf-8');
        res.statusCode = 200;
        res.setHeader('Content-Type', 'application/json; charset=utf-8');
        res.setHeader('Cache-Control', 'public, max-age=3600');
        res.end(raw);
      } catch (_err) {
        sendJson(res, 500, { error: 'Could not read shared portrait.' });
      }
      return;
    }

    if (pathname === '/api/health' && req.method === 'GET') {
      sendJson(res, 200, { ok: true, shareApi: true });
      return;
    }

    if (typeof next === 'function') next();
    else sendJson(res, 404, { error: 'Not found.' });
  };
}
