/**
 * Custom text file loader & client-side multilingual translator.
 * Uses the built-in 110+ language phrasebook first for instant, authentic native-script hits,
 * then falls back to MyMemory API with strict spam/junk filtering, Unicode script validation,
 * caching, and cancellation.
 */
import {
  MAX_TEXT_LENGTH,
  MAX_TXT_FILE_BYTES,
  LANGUAGE_MAP,
  detectLanguageCode,
  sanitizeUserText
} from './phrases.js';
import { lookupPhrasebook } from './phrasebook.js';

const CACHE_KEY = 'tp_translations_v2'; // bumped to drop any stale/bad cached TM entries
const memoryCache = new Map();

const JUNK_REGEX = /^(test\s*value|test|testing|asdf+|qwerty|lorem(\s+ipsum)?|undefined|null|nan|n\/a|none|error|invalid|sample|example|placeholder|foo|bar|baz|todo|tbd|xxx+|dummy|temp|unknown|no\s+translation|warning|quota|mymemory)$/i;

const NON_LATIN_SCRIPTS = new Set([
  'devanagari', 'gujarati', 'bengali', 'gurmukhi', 'oriya',
  'tamil', 'telugu', 'kannada', 'malayalam', 'sinhala',
  'arabic', 'hebrew', 'thai', 'lao', 'khmer', 'myanmar',
  'georgian', 'armenian', 'ethiopic', 'cyrillic', 'greek',
  'jp', 'kr', 'sc', 'tc'
]);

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
  if (/https?:\/\/|<[^>]+>|\{[^}]+\}|\[[^\]]{1,20}\]/i.test(candidate)) return false;

  const srcNorm = sourceText.toLowerCase().replace(/[.!?,;:'"“”‘’]/g, '').trim();
  const candNorm = candidate.toLowerCase().replace(/[.!?,;:'"“”‘’।۔。]/g, '').trim();
  if (!candNorm) return false;

  // Block common crowdsourced TM spam (like "testvalue"!)
  if (JUNK_REGEX.test(candNorm) && !JUNK_REGEX.test(srcNorm)) return false;
  if (/testvalue|mymemory\s*warning|query\s*length|limit\s*exceeded/i.test(candNorm)) return false;

  if (sourceLang !== targetLang && candNorm === srcNorm) return false;

  const lang = LANGUAGE_MAP[targetLang];
  if (!lang) return false;

  if (NON_LATIN_SCRIPTS.has(lang.script)) {
    if (!lang.scriptRegex.test(candidate)) return false;
    const latinRuns = candidate.match(/[A-Za-z]{4,}/g);
    if (latinRuns && latinRuns.length > 0) return false;
  }

  const ratio = candidate.length / Math.max(1, sourceText.length);
  if (sourceText.length >= 4 && (ratio < 0.16 || ratio > 4.4)) return false;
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
  const srcApi = (srcLang && srcLang.apiCode) || srcCode;
  const tgtApi = (tgtLang && tgtLang.apiCode) || targetCode;
  const pair = addedPeriod && srcLang && tgtLang
    ? `${srcLang.bcp47}|${tgtLang.bcp47}`
    : `${srcApi}|${tgtApi}`;
  const url = `https://api.mymemory.translated.net/get?q=${encodeURIComponent(queryText)}&langpair=${encodeURIComponent(pair)}&mt=1`;

  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), 7000);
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

export function getInstantTranslations(sourceText, sourceLang) {
  const clean = sanitizeUserText(sourceText, MAX_TEXT_LENGTH).text;
  const src = sourceLang || detectLanguageCode(clean);
  const pack = lookupPhrasebook(clean);
  const out = {};
  if (pack) {
    for (const [k, v] of Object.entries(pack)) {
      if (k !== src && v && LANGUAGE_MAP[k]) out[k] = v;
    }
  }
  const cacheKey = `${src}\u0000${clean.toLowerCase()}`;
  const cached = memoryCache.get(cacheKey);
  if (cached) {
    for (const [k, v] of Object.entries(cached)) {
      if (k !== src && v && isValidTranslation(v, clean, src, k)) {
        out[k] = v;
      }
    }
  }
  return out;
}

export async function translateOne(text, srcCode, targetCode, signal) {
  if (srcCode === targetCode) return text;
  const pack = lookupPhrasebook(text);
  if (pack && pack[targetCode]) return pack[targetCode];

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
  const skipNetworkIfPack = opts.skipNetworkIfPack !== false;

  const clean = sanitizeUserText(sourceText, MAX_TEXT_LENGTH).text;
  const src = sourceLang || detectLanguageCode(clean);
  const cacheKey = `${src}\u0000${clean.toLowerCase()}`;
  const cached = Object.assign({}, memoryCache.get(cacheKey) || {});
  const instant = getInstantTranslations(clean, src);
  const pack = lookupPhrasebook(clean);
  const results = Object.assign({}, cached, instant);
  results[src] = clean;

  const queue = targetCodes.filter((code) => {
    if (code === src) return false;
    if (pack && pack[code] && !force) return false;
    if (pack && skipNetworkIfPack && !force) return false;
    return force || !results[code];
  });

  for (const code of targetCodes) {
    if (code === src) onUpdate(code, clean, 'original');
    else if (results[code] && (!force || (pack && pack[code]))) onUpdate(code, results[code], pack && pack[code] ? 'ok' : 'cached');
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
  for (let i = 0; i < Math.min(4, queue.length); i++) workers.push(runWorker());
  await Promise.all(workers);

  if (!(signal && signal.aborted) && Object.keys(cached).length > 0) {
    memoryCache.set(cacheKey, cached);
    savePersistentCache();
  }

  return { sourceLang: src, translations: results };
}

export function getCachedTranslations(sourceText, sourceLang) {
  return getInstantTranslations(sourceText, sourceLang);
}
