/**
 * Privacy-Safe Share Link Codec & History
 *
 * Encodes a processed grayscale intensity grid (NEVER the original photograph)
 * plus the phrase, translations, recipient dedication, and view-only flags into:
 *   1. Short link (`/?v=<id>`) via `/api/shares` when running with Vite / `server.mjs`.
 *   2. Portable self-contained link (`/#view=<payload>`) compressed with `deflate-raw`
 *      that works on any static host with zero backend.
 */
import { downsampleLuminanceGrid, downsampleColorGrid } from './imageProcessor.js';

const HISTORY_KEY = 'tp_sent_portraits_v1';

function bytesToBase64Url(bytes) {
  let binary = '';
  const chunk = 0x8000;
  for (let i = 0; i < bytes.length; i += chunk) {
    binary += String.fromCharCode(...bytes.subarray(i, i + chunk));
  }
  return btoa(binary).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/g, '');
}

function base64UrlToBytes(str) {
  const norm = str.replace(/-/g, '+').replace(/_/g, '/');
  const padded = norm + '='.repeat((4 - (norm.length % 4)) % 4);
  const binary = atob(padded);
  const out = new Uint8Array(binary.length);
  for (let i = 0; i < binary.length; i++) out[i] = binary.charCodeAt(i);
  return out;
}

function deltaEncode(bytes) {
  const out = new Uint8Array(bytes.length);
  let prev = 0;
  for (let i = 0; i < bytes.length; i++) {
    out[i] = (bytes[i] - prev) & 0xFF;
    prev = bytes[i];
  }
  return out;
}

function deltaDecode(bytes) {
  const out = new Uint8Array(bytes.length);
  let prev = 0;
  for (let i = 0; i < bytes.length; i++) {
    const val = (prev + bytes[i]) & 0xFF;
    out[i] = val;
    prev = val;
  }
  return out;
}

async function deflateBytes(input) {
  if (typeof CompressionStream === 'undefined') return null;
  const cs = new CompressionStream('deflate-raw');
  const writer = cs.writable.getWriter();
  writer.write(input);
  writer.close();
  const buf = await new Response(cs.readable).arrayBuffer();
  return new Uint8Array(buf);
}

async function inflateBytes(input) {
  if (typeof DecompressionStream === 'undefined') {
    throw new Error('Your browser does not support opening compressed share links.');
  }
  const ds = new DecompressionStream('deflate-raw');
  const writer = ds.writable.getWriter();
  writer.write(input);
  writer.close();
  const buf = await new Response(ds.readable).arrayBuffer();
  return new Uint8Array(buf);
}

/**
 * Quantize luminance gently to 64 levels (shifted to 0..255) before delta+deflate.
 * Smooth portraits preserve crisp likeness while compressing ~40-60% smaller.
 */
function quantizeGrid(bytes, levels = 64) {
  const step = 255 / (levels - 1);
  const out = new Uint8Array(bytes.length);
  for (let i = 0; i < bytes.length; i++) {
    const q = Math.round((bytes[i] / 255) * (levels - 1));
    out[i] = Math.round(q * step);
  }
  return out;
}

export async function buildSharePayload({ analysis, phrase, sourceLang, translations, enabledLanguages, settings, meta }) {
  const wantColor = (settings?.colorMode || 'color') !== 'mono' && Boolean(analysis?.rgb && analysis?.sampleColor);
  let grid;
  if (wantColor) {
    const { w, h, bytes } = downsampleColorGrid(analysis, 80);
    // Gentle 32-level quantization keeps rich color while compressing planar RGB ~55% smaller
    const quantized = quantizeGrid(bytes, 32);
    const delta = deltaEncode(quantized);
    const compressed = await deflateBytes(delta);
    grid = compressed
      ? { w, h, enc: 'deflate-delta-rgb', data: bytesToBase64Url(compressed) }
      : { w, h, enc: 'raw-rgb', data: bytesToBase64Url(bytes) };
  } else {
    const { w, h, bytes } = downsampleLuminanceGrid(analysis, 88);
    const quantized = quantizeGrid(bytes, 64);
    const delta = deltaEncode(quantized);
    const compressed = await deflateBytes(delta);
    grid = compressed
      ? { w, h, enc: 'deflate-delta', data: bytesToBase64Url(compressed) }
      : { w, h, enc: 'raw', data: bytesToBase64Url(bytes) };
  }

  const allowedSet = Array.isArray(enabledLanguages) && enabledLanguages.length > 0
    ? new Set(enabledLanguages)
    : null;
  const cleanTranslations = {};
  for (const [k, v] of Object.entries(translations || {})) {
    if (allowedSet && k !== sourceLang && !allowedSet.has(k)) continue;
    if (typeof v === 'string' && v.trim()) cleanTranslations[k] = v.trim();
  }

  return {
    v: 1,
    phrase: String(phrase || '').trim().slice(0, 60),
    sourceLang: sourceLang || 'en',
    translations: cleanTranslations,
    enabledLanguages: Array.isArray(enabledLanguages) ? enabledLanguages.slice() : [],
    meta: {
      to: String(meta?.to || '').trim().slice(0, 40),
      from: String(meta?.from || '').trim().slice(0, 40),
      note: String(meta?.note || '').trim().slice(0, 140),
      allowDownload: Boolean(meta?.allowDownload)
    },
    settings: {
      mode: settings.mode || 'chiaroscuro',
      colorMode: wantColor ? 'color' : 'mono',
      targetPhrases: Math.max(5000, Math.min(26000, Math.round(settings.targetPhrases || 11000))),
      density: Number(settings.density) || 1.25,
      fontSizeScale: Number(settings.fontSizeScale) || 1.0,
      multilingual: settings.multilingual !== false,
      originalShare: settings.originalShare ?? 0.12,
      seed: Number(settings.seed) || 2026
    },
    grid
  };
}

export async function decodeGridBytes(grid) {
  const raw = base64UrlToBytes(grid.data);
  if (grid.enc === 'deflate-delta' || grid.enc === 'deflate-delta-rgb') {
    const delta = await inflateBytes(raw);
    return deltaDecode(delta);
  }
  return raw;
}

/**
 * Create a portable self-contained URL hash (`/#view=<base64url>`).
 * Works on any static host without a backend server.
 */
export async function createPortableShareUrl(payload) {
  const jsonBytes = new TextEncoder().encode(JSON.stringify(payload));
  const compressed = await deflateBytes(jsonBytes);
  if (!compressed) {
    throw new Error('This browser cannot compress portable share links. Please use a modern browser or short link mode.');
  }
  const token = bytesToBase64Url(compressed);
  const base = `${window.location.origin}${window.location.pathname}`;
  return { url: `${base}#view=${token}`, mode: 'portable', approxLength: token.length };
}

/**
 * Save payload to `/api/shares` and return a short URL (`/?v=<id>`).
 * Optional `sourceImageDataUrl` is only sent when `consentSavePhoto` is explicitly true.
 */
export async function createShortShareUrl(payload, options = {}) {
  const reqBody = options.consentSavePhoto && options.sourceImageDataUrl
    ? { ...payload, consentSavePhoto: true, sourceImageDataUrl: options.sourceImageDataUrl }
    : payload;

  const resp = await fetch('/api/shares', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(reqBody)
  });
  if (!resp.ok) {
    let msg = 'Short link server unavailable.';
    try {
      const errJson = await resp.json();
      if (errJson.error) msg = errJson.error;
    } catch (_err) { /* ignore */ }
    throw new Error(msg);
  }
  const data = await resp.json();
  if (!data || !data.id) throw new Error('Invalid response from share server.');
  const base = `${window.location.origin}${window.location.pathname}`;
  return { url: `${base}?v=${encodeURIComponent(data.id)}`, mode: 'short', id: data.id };
}

/**
 * Detect whether the current URL opens a shared view-only portrait.
 */
export function detectIncomingShare() {
  const params = new URLSearchParams(window.location.search);
  const shortId = params.get('v');
  if (shortId && /^[A-Za-z0-9_-]{6,24}$/.test(shortId)) {
    return { type: 'short', token: shortId };
  }
  const hash = window.location.hash || '';
  if (hash.startsWith('#view=') && hash.length > 10) {
    return { type: 'portable', token: hash.slice('#view='.length) };
  }
  return null;
}

/**
 * Load and validate a shared portrait payload from `?v=<id>` or `#view=<token>`.
 */
export async function loadSharedPortrait(ref) {
  if (ref.type === 'short') {
    const resp = await fetch(`/api/shares/${encodeURIComponent(ref.token)}`);
    if (resp.status === 404) throw new Error('This shared portrait link was not found or has expired.');
    if (!resp.ok) throw new Error('Unable to load this shared portrait right now.');
    const payload = await resp.json();
    const gridBytes = await decodeGridBytes(payload.grid);
    return { payload, gridBytes };
  }

  // Portable self-contained hash token
  const compressed = base64UrlToBytes(ref.token);
  const jsonBytes = await inflateBytes(compressed);
  const payload = JSON.parse(new TextDecoder().decode(jsonBytes));
  if (!payload || !payload.phrase || !payload.grid || !payload.grid.data) {
    throw new Error('This shared link appears to be incomplete or corrupted.');
  }
  const gridBytes = await decodeGridBytes(payload.grid);
  return { payload, gridBytes };
}

export function loadSentShares() {
  try {
    const raw = localStorage.getItem(HISTORY_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed) ? parsed : [];
  } catch (_err) {
    return [];
  }
}

export function saveSentShare(entry) {
  try {
    const list = loadSentShares();
    const next = [entry, ...list.filter((item) => item.url !== entry.url)].slice(0, 12);
    localStorage.setItem(HISTORY_KEY, JSON.stringify(next));
    return next;
  } catch (_err) {
    return loadSentShares();
  }
}

export function deleteSentShare(url) {
  try {
    const next = loadSentShares().filter((item) => item.url !== url);
    localStorage.setItem(HISTORY_KEY, JSON.stringify(next));
    return next;
  } catch (_err) {
    return [];
  }
}
