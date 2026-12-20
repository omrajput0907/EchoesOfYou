/**
 * Custom text file loader & client-side multilingual translator (MyMemory API).
 * Includes Unicode script validation, neural MT preference, caching, and cancellation.
 */
import {
  MAX_TEXT_LENGTH,
  MAX_TXT_FILE_BYTES,
  LANGUAGE_MAP,
  detectLanguageCode,
  sanitizeUserText
} from './phrases.js';

const CACHE_KEY = 'tp_translations_v1';
const memoryCache = new Map();

function loadPersistentCache() {
  try {
    const raw = localStorage.getItem(CACHE_KEY);
    if (!raw) return;
    const parsed = JSON.parse(raw);
    if (parsed && typeof parsed === 'object') {
      for (const [k, v] of Object.entries(parsed)) {
        if (v && typeof v === 'object') memoryCache.set(k, v);
      }
    }
  } catch (_err) {
    // Ignore storage quota or private browsing errors
  }
}

function savePersistentCache() {
  try {
    const obj = Object.create(null);
    let count = 0;
    for (const [k, v] of memoryCache.entries()) {
      if (count++ > 40) break;
      obj[k] = v;
    }
    localStorage.setItem(CACHE_KEY, JSON.stringify(obj));
  } catch (_err) {
    // Ignore storage errors
  }
}

loadPersistentCache();

export function readTextFile(file) {
  return new Promise((resolve, reject) => {
    if (!file) {
      reject(new Error('No text file selected.'));
      return;
    }
    const ext = (file.name.split('.').pop() || '').toLowerCase();
    const mimeOk = file.type ? file.type.startsWith('text/plain') : false;
    if (ext !== 'txt' && !mimeOk) {
      reject(new Error('Please upload a plain .txt file.'));
      return;
    }
    if (file.size === 0) {
      reject(new Error('The uploaded .txt file is empty.'));
      return;
    }
    if (file.size > MAX_TXT_FILE_BYTES) {
      reject(new Error(`Text file exceeds 64 KB. Please upload a short phrase (max ${MAX_TEXT_LENGTH} characters).`));
      return;
    }
    const reader = new FileReader();
    reader.onload = () => {
      const result = sanitizeUserText(reader.result, MAX_TEXT_LENGTH);
      if (!result.text) {
        reject(new Error('No readable text found inside the .txt file.'));
        return;
      }
      resolve(result);
    };
    reader.onerror = () => reject(new Error('Could not read the uploaded text file.'));
    reader.readAsText(file, 'utf-8');
  });
}

function cleanCandidate(str, addedPeriod) {
  let s = String(str || '')
    .replace(/[\r\n\t]+/g, ' ')
    .replace(/^\s*[-–—•·]+\s*/, '')
    .replace(/\s+/g, ' ')
    .trim();
  if (addedPeriod && s.endsWith('.') && s.length > 1) {
    s = s.slice(0, -1).trim();
  }
  return s;
}

function isValidTranslation(candidate, sourceText, sourceLang, targetLang) {
  if (!candidate) return false;
  if (candidate.length > MAX_TEXT_LENGTH * 2.4) return false;
  if (/https?:\/\/|<[^>]+>|\{[^}]+\}/i.test(candidate)) return false;

  const srcNorm = sourceText.toLowerCase().replace(/[.!?,;:'"“”‘’]/g, '').trim();
  const candNorm = candidate.toLowerCase().replace(/[.!?,;:'"“”‘’।۔。]/g, '').trim();
  if (!candNorm) return false;
  if (sourceLang !== targetLang && candNorm === srcNorm) return false;

  const lang = LANGUAGE_MAP[targetLang];
  if (!lang) return false;

  if (['hi', 'gu', 'ja', 'ko', 'ar'].includes(targetLang)) {
    if (!lang.scriptRegex.test(candidate)) return false;
    const latinRuns = candidate.match(/[A-Za-z]{4,}/g);
    if (latinRuns && latinRuns.length > 0) return false;
  }

  const ratio = candidate.length / Math.max(1, sourceText.length);
  if (sourceText.length >= 4 && (ratio < 0.18 || ratio > 4.2)) return false;
  return true;
}

function pickBestMyMemoryMatch(data, sourceText, sourceLang, targetLang, addedPeriod) {
  if (!data || typeof data !== 'object' || data.quotaFinished) return null;

  let bestMt = null;
  const fallbacks = [];
  if (Array.isArray(data.matches)) {
    for (const m of data.matches) {
      if (!m || !m.translation) continue;
      const text = cleanCandidate(m.translation, addedPeriod);
      if (!isValidTranslation(text, sourceText, sourceLang, targetLang)) continue;
      const isMt = m['created-by'] === 'MT!' || m.id === 0 || m.id === '0' || m.model === 'neural';
      if (isMt && !bestMt) {
        bestMt = text;
      } else {
        fallbacks.push({ text, score: Number(m.match) || 0 });
      }
    }
  }
  if (bestMt) return bestMt;

  if (data.responseData && data.responseData.translatedText) {
    const mainText = cleanCandidate(data.responseData.translatedText, addedPeriod);
    if (isValidTranslation(mainText, sourceText, sourceLang, targetLang)) {
      return mainText;
    }
  }

  if (fallbacks.length === 0) return null;
  fallbacks.sort((a, b) => b.score - a.score);
  return fallbacks[0].text;
}

async function fetchMyMemory(queryText, srcCode, targetCode, addedPeriod, signal) {
  const srcLang = LANGUAGE_MAP[srcCode];
  const tgtLang = LANGUAGE_MAP[targetCode];
  const pair = addedPeriod && srcLang && tgtLang
    ? `${srcLang.bcp47}|${tgtLang.bcp47}`
    : `${srcCode}|${targetCode}`;
  const url = `https://api.mymemory.translated.net/get?q=${encodeURIComponent(queryText)}&langpair=${encodeURIComponent(pair)}&mt=1`;

  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), 7500);
  const onOuterAbort = () => controller.abort();
  if (signal) signal.addEventListener('abort', onOuterAbort, { once: true });

  try {
    const resp = await fetch(url, { signal: controller.signal });
    if (!resp.ok) return null;
    const data = await resp.json();
    return pickBestMyMemoryMatch(data, addedPeriod ? queryText.slice(0, -1) : queryText, srcCode, targetCode, addedPeriod);
  } catch (_err) {
    return null;
  } finally {
    clearTimeout(timer);
    if (signal) signal.removeEventListener('abort', onOuterAbort);
  }
}

export async function translateOne(text, srcCode, targetCode, signal) {
  if (srcCode === targetCode) return text;
  let res = await fetchMyMemory(text, srcCode, targetCode, false, signal);
  if (!res && !(signal && signal.aborted)) {
    const withPeriod = text.endsWith('.') ? text : text + '.';
    res = await fetchMyMemory(withPeriod, srcCode, targetCode, !text.endsWith('.'), signal);
  }
  return res;
}

export async function translateAll(sourceText, sourceLang, targetCodes, opts = {}) {
  const onUpdate = opts.onUpdate || (() => {});
  const signal = opts.signal || null;
  const force = !!opts.force;

  const clean = sanitizeUserText(sourceText, MAX_TEXT_LENGTH).text;
  const src = sourceLang || detectLanguageCode(clean);
  const cacheKey = `${src}\u0000${clean.toLowerCase()}`;
  const cached = Object.assign({}, memoryCache.get(cacheKey) || {});
  const results = Object.assign({}, cached);
  results[src] = clean;

  const queue = targetCodes.filter((code) => code !== src && (force || !results[code]));
  for (const code of targetCodes) {
    if (code === src) onUpdate(code, clean, 'original');
    else if (results[code] && !force) onUpdate(code, results[code], 'cached');
  }

  const runWorker = async () => {
    while (queue.length > 0) {
      if (signal && signal.aborted) return;
      const code = queue.shift();
      const translated = await translateOne(clean, src, code, signal);
      if (signal && signal.aborted) return;
      if (translated) {
        results[code] = translated;
        cached[code] = translated;
        onUpdate(code, translated, 'ok');
      } else {
        onUpdate(code, null, 'missing');
      }
    }
  };

  const workers = [];
  for (let i = 0; i < Math.min(3, queue.length); i++) workers.push(runWorker());
  await Promise.all(workers);

  if (!(signal && signal.aborted) && Object.keys(cached).length > 0) {
    memoryCache.set(cacheKey, cached);
    savePersistentCache();
  }

  return { sourceLang: src, translations: results };
}

export function getCachedTranslations(sourceText, sourceLang) {
  const clean = sanitizeUserText(sourceText, MAX_TEXT_LENGTH).text;
  const src = sourceLang || detectLanguageCode(clean);
  const cacheKey = `${src}\u0000${clean.toLowerCase()}`;
  return Object.assign({}, memoryCache.get(cacheKey) || {});
}
