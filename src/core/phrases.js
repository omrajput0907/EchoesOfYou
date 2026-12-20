/**
 * Multilingual language registry, script metadata, text sanitization,
 * and dynamic tokenization for user-supplied custom text.
 */

export const MAX_TEXT_LENGTH = 60;
export const MAX_TXT_FILE_BYTES = 64 * 1024; // 64 KB safety limit for .txt uploads

export const LANGUAGES = [
  {
    code: 'en',
    name: 'English',
    nativeName: 'English',
    bcp47: 'en-US',
    fontStack: "'Inter', 'Helvetica Neue', Arial, sans-serif",
    rtl: false,
    complexScript: false,
    charLevel: true,
    scriptRegex: /[A-Za-z]/
  },
  {
    code: 'hi',
    name: 'Hindi',
    nativeName: 'हिन्दी',
    bcp47: 'hi-IN',
    fontStack: "'Noto Sans Devanagari', 'Nirmala UI', 'Kohinoor Devanagari', sans-serif",
    rtl: false,
    complexScript: true,
    charLevel: false,
    scriptRegex: /[\u0900-\u097F]/
  },
  {
    code: 'gu',
    name: 'Gujarati',
    nativeName: 'ગુજરાતી',
    bcp47: 'gu-IN',
    fontStack: "'Noto Sans Gujarati', 'Nirmala UI', 'Shruti', sans-serif",
    rtl: false,
    complexScript: true,
    charLevel: false,
    scriptRegex: /[\u0A80-\u0AFF]/
  },
  {
    code: 'fr',
    name: 'French',
    nativeName: 'Français',
    bcp47: 'fr-FR',
    fontStack: "'Inter', 'Helvetica Neue', Arial, sans-serif",
    rtl: false,
    complexScript: false,
    charLevel: true,
    scriptRegex: /[A-Za-zÀ-ÿ]/
  },
  {
    code: 'es',
    name: 'Spanish',
    nativeName: 'Español',
    bcp47: 'es-ES',
    fontStack: "'Inter', 'Helvetica Neue', Arial, sans-serif",
    rtl: false,
    complexScript: false,
    charLevel: true,
    scriptRegex: /[A-Za-zÁÉÍÓÚÜÑáéíóúüñ]/
  },
  {
    code: 'ja',
    name: 'Japanese',
    nativeName: '日本語',
    bcp47: 'ja-JP',
    fontStack: "'Noto Sans JP', 'Yu Gothic UI', 'Hiragino Sans', 'Meiryo', sans-serif",
    rtl: false,
    complexScript: false,
    charLevel: true,
    scriptRegex: /[\u3040-\u30FF\u4E00-\u9FFF]/
  },
  {
    code: 'ko',
    name: 'Korean',
    nativeName: '한국어',
    bcp47: 'ko-KR',
    fontStack: "'Noto Sans KR', 'Malgun Gothic', 'Apple SD Gothic Neo', sans-serif",
    rtl: false,
    complexScript: false,
    charLevel: true,
    scriptRegex: /[\uAC00-\uD7AF\u1100-\u11FF]/
  },
  {
    code: 'it',
    name: 'Italian',
    nativeName: 'Italiano',
    bcp47: 'it-IT',
    fontStack: "'Inter', 'Helvetica Neue', Arial, sans-serif",
    rtl: false,
    complexScript: false,
    charLevel: true,
    scriptRegex: /[A-Za-zÀ-ÿ]/
  },
  {
    code: 'de',
    name: 'German',
    nativeName: 'Deutsch',
    bcp47: 'de-DE',
    fontStack: "'Inter', 'Helvetica Neue', Arial, sans-serif",
    rtl: false,
    complexScript: false,
    charLevel: true,
    scriptRegex: /[A-Za-zÄÖÜäöüß]/
  },
  {
    code: 'ar',
    name: 'Arabic',
    nativeName: 'العربية',
    bcp47: 'ar-SA',
    fontStack: "'Noto Sans Arabic', 'Segoe UI', 'Tahoma', 'Geeza Pro', sans-serif",
    rtl: true,
    complexScript: true,
    charLevel: false,
    scriptRegex: /[\u0600-\u06FF]/
  }
];

export const LANGUAGE_MAP = Object.create(null);
for (const lang of LANGUAGES) {
  LANGUAGE_MAP[lang.code] = lang;
}

const RTL_REGEX = /[\u0591-\u07FF\uFB1D-\uFDFD\uFE70-\uFEFC]/;
const CJK_REGEX = /[\u3040-\u30FF\u4E00-\u9FFF]/;

export function detectLanguageCode(text) {
  if (!text) return 'en';
  if (/[\u0900-\u097F]/.test(text)) return 'hi';
  if (/[\u0A80-\u0AFF]/.test(text)) return 'gu';
  if (/[\u0600-\u06FF]/.test(text)) return 'ar';
  if (/[\uAC00-\uD7AF\u1100-\u11FF]/.test(text)) return 'ko';
  if (/[\u3040-\u30FF\u4E00-\u9FFF]/.test(text)) return 'ja';
  return 'en';
}

export function isRtlText(text, langCode) {
  if (langCode === 'ar') return true;
  return RTL_REGEX.test(text || '');
}

export function sanitizeUserText(raw, maxLen = MAX_TEXT_LENGTH) {
  const cleaned = String(raw || '')
    .replace(/[\u0000-\u001F\u007F]+/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();

  if (cleaned.length <= maxLen) {
    return { text: cleaned, truncated: false, originalLength: cleaned.length };
  }

  let sliced = cleaned.slice(0, maxLen);
  const lastSpace = sliced.lastIndexOf(' ');
  if (lastSpace >= Math.floor(maxLen * 0.6)) {
    sliced = sliced.slice(0, lastSpace);
  }
  return {
    text: sliced.trim(),
    truncated: true,
    originalLength: cleaned.length
  };
}

export function tokenizeText(text, langCode) {
  const clean = String(text || '').replace(/\s+/g, ' ').trim();
  if (!clean) return { words: [], hasSpaces: true };

  if (clean.includes(' ')) {
    return { words: clean.split(' '), hasSpaces: true };
  }

  if ((langCode === 'ja' || CJK_REGEX.test(clean)) && clean.length > 4) {
    const chunks = [];
    for (let i = 0; i < clean.length; i += 3) {
      chunks.push(clean.slice(i, i + 3));
    }
    return { words: chunks, hasSpaces: false };
  }

  return { words: [clean], hasSpaces: false };
}

export function buildPhraseEntry(langCode, rawText, isOriginal) {
  const text = String(rawText || '').replace(/\s+/g, ' ').trim();
  if (!text) return null;
  const base = LANGUAGE_MAP[langCode] || LANGUAGE_MAP.en;
  const { words, hasSpaces } = tokenizeText(text, langCode);
  if (words.length === 0) return null;

  const detected = detectLanguageCode(text);
  const scriptLang = LANGUAGE_MAP[detected] || base;
  const rtl = isRtlText(text, langCode);
  const complexScript = base.complexScript || detected === 'hi' || detected === 'gu' || detected === 'ar';

  return {
    code: langCode,
    name: isOriginal ? `${base.name} (Original)` : base.name,
    text,
    words,
    hasSpaces,
    fontStack: scriptLang.fontStack || base.fontStack,
    rtl,
    complexScript,
    charLevel: !complexScript,
    isOriginal: !!isOriginal
  };
}

export function buildFont(weight, sizePx, langCode, fontStackOverride) {
  const lang = LANGUAGE_MAP[langCode] || LANGUAGE_MAP.en;
  const stack = fontStackOverride || lang.fontStack;
  return `${weight} ${sizePx}px ${stack}`;
}

export function slugify(text) {
  const ascii = String(text || '')
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '')
    .slice(0, 32);
  return ascii || 'typographic';
}
