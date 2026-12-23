/**
 * Shared Supabase REST & Storage helpers for Vercel Serverless Functions.
 * Uses built-in Node `fetch` — zero extra npm dependencies.
 * Reads server-only env vars: `SUPABASE_URL`, `SUPABASE_SERVICE_ROLE_KEY`,
 * and optional `SUPABASE_STORAGE_BUCKET` (defaults to `share-images`).
 */

export const ID_REGEX = /^[A-Za-z0-9_-]{6,24}$/;
export const MAX_BODY_BYTES = 4 * 1024 * 1024; // 4 MB ceiling (stays under Vercel's 4.5 MB limit)
export const MAX_IMAGE_BYTES = 3 * 1024 * 1024; // 3 MB image upload ceiling
const LANG_CODE_REGEX = /^[a-z]{2,3}(-[A-Za-z]{2})?$/;
const ALLOWED_ENCODINGS = new Set(['raw', 'deflate-delta', 'raw-rgb', 'deflate-delta-rgb']);

export function getSupabaseConfig() {
  const url = (process.env.SUPABASE_URL || '').replace(/\/+$/, '');
  const serviceKey = process.env.SUPABASE_SERVICE_ROLE_KEY || '';
  const bucket = process.env.SUPABASE_STORAGE_BUCKET || 'share-images';
  return {
    configured: Boolean(url && serviceKey),
    url,
    serviceKey,
    bucket
  };
}

export function sendJson(res, status, obj, cacheControl = 'no-store') {
  res.statusCode = status;
  res.setHeader('Content-Type', 'application/json; charset=utf-8');
  res.setHeader('Cache-Control', cacheControl);
  res.end(JSON.stringify(obj));
}

export function validateSharePayload(data) {
  if (!data || typeof data !== 'object') return 'Invalid share payload.';
  if (typeof data.phrase !== 'string' || !data.phrase.trim() || data.phrase.length > 120) {
    return 'Missing or invalid phrase.';
  }
  if (!data.grid || typeof data.grid !== 'object') return 'Missing intensity/color map.';
  const w = Number(data.grid.w);
  const h = Number(data.grid.h);
  if (!Number.isInteger(w) || !Number.isInteger(h) || w < 16 || h < 16 || w > 180 || h > 180) {
    return 'Invalid map dimensions.';
  }
  if (typeof data.grid.data !== 'string' || data.grid.data.length === 0 || data.grid.data.length > 260000) {
    return 'Invalid map data.';
  }
  return null;
}

export function sanitizeShareRow(id, raw, imagePath = null) {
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
    id,
    phrase: clip(raw.phrase, 60),
    source_lang: LANG_CODE_REGEX.test(raw.sourceLang) ? raw.sourceLang : 'en',
    translations,
    enabled_languages: enabledLanguages,
    to_name: clip(raw.meta?.to, 40),
    from_name: clip(raw.meta?.from, 40),
    note: clip(raw.meta?.note, 140),
    allow_download: Boolean(raw.meta?.allowDownload),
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
    },
    image_path: imagePath
  };
}

export function rowToSharePayload(row) {
  return {
    v: 1,
    createdAt: row.created_at,
    phrase: row.phrase,
    sourceLang: row.source_lang || 'en',
    translations: row.translations || {},
    enabledLanguages: Array.isArray(row.enabled_languages) ? row.enabled_languages : [],
    meta: {
      to: row.to_name || '',
      from: row.from_name || '',
      note: row.note || '',
      allowDownload: Boolean(row.allow_download)
    },
    settings: row.settings || {},
    grid: row.grid
  };
}

export async function readJsonBody(req) {
  if (req.body && typeof req.body === 'object') return req.body;
  if (typeof req.body === 'string') return JSON.parse(req.body);

  return new Promise((resolve, reject) => {
    let bytes = 0;
    const chunks = [];
    req.on('data', (chunk) => {
      bytes += chunk.length;
      if (bytes > MAX_BODY_BYTES) {
        reject(Object.assign(new Error('Share payload exceeds maximum size (4 MB).'), { status: 413 }));
        req.destroy();
        return;
      }
      chunks.push(chunk);
    });
    req.on('end', () => {
      try {
        resolve(JSON.parse(Buffer.concat(chunks).toString('utf-8')));
      } catch (_err) {
        reject(Object.assign(new Error('Malformed JSON payload.'), { status: 400 }));
      }
    });
    req.on('error', reject);
  });
}

function parseImageDataUrl(dataUrl) {
  if (typeof dataUrl !== 'string') return null;
  const match = dataUrl.match(/^data:(image\/(?:jpeg|png|webp));base64,([A-Za-z0-9+/=]+)$/);
  if (!match) return null;
  const mime = match[1];
  const buffer = Buffer.from(match[2], 'base64');
  if (buffer.length === 0 || buffer.length > MAX_IMAGE_BYTES) return null;
  const ext = mime === 'image/png' ? 'png' : (mime === 'image/webp' ? 'webp' : 'jpg');
  return { mime, ext, buffer };
}

export async function uploadShareImage(id, dataUrl) {
  const cfg = getSupabaseConfig();
  if (!cfg.configured) return null;
  const parsed = parseImageDataUrl(dataUrl);
  if (!parsed) return null;

  const objectPath = `${id}.${parsed.ext}`;
  const endpoint = `${cfg.url}/storage/v1/object/${encodeURIComponent(cfg.bucket)}/${encodeURIComponent(objectPath)}`;
  const resp = await fetch(endpoint, {
    method: 'POST',
    headers: {
      Authorization: `Bearer ${cfg.serviceKey}`,
      apikey: cfg.serviceKey,
      'Content-Type': parsed.mime,
      'x-upsert': 'true'
    },
    body: parsed.buffer
  });

  if (!resp.ok) {
    const errText = await resp.text().catch(() => '');
    throw new Error(`Storage upload failed (${resp.status}): ${errText.slice(0, 200)}`);
  }
  return objectPath;
}
