/**
 * Multilingual language registry (110+ world languages across 25+ scripts),
 * optical font-style palettes, script metadata, text sanitization,
 * and dynamic tokenization for user-supplied custom text.
 */

export const MAX_TEXT_LENGTH = 60;
export const MAX_TXT_FILE_BYTES = 64 * 1024; // 64 KB safety limit for .txt uploads

/**
 * Multi-font pools per script family.
 * Each entry has: { stack, style ('normal'|'italic'), role ('display'|'serif'|'sans'|'mono'|'script') }
 * Used by the typography engine to match optical density & texture to image tone and edges.
 */
export const SCRIPT_FONT_POOLS = {
  latin: [
    { stack: "'Oswald', 'Inter', sans-serif", style: 'normal', role: 'display' },
    { stack: "'Playfair Display', 'Cormorant Garamond', Georgia, serif", style: 'normal', role: 'display' },
    { stack: "'Playfair Display', 'Cormorant Garamond', Georgia, serif", style: 'italic', role: 'serif' },
    { stack: "'Cormorant Garamond', Georgia, serif", style: 'normal', role: 'serif' },
    { stack: "'Cormorant Garamond', Georgia, serif", style: 'italic', role: 'serif' },
    { stack: "'Space Grotesk', 'Inter', sans-serif", style: 'normal', role: 'sans' },
    { stack: "'Inter', 'Helvetica Neue', Arial, sans-serif", style: 'normal', role: 'sans' },
    { stack: "'JetBrains Mono', ui-monospace, monospace", style: 'normal', role: 'mono' },
    { stack: "'Dancing Script', 'Cormorant Garamond', cursive", style: 'normal', role: 'script' }
  ],
  cyrillic: [
    { stack: "'Playfair Display', Georgia, serif", style: 'normal', role: 'display' },
    { stack: "'Cormorant Garamond', Georgia, serif", style: 'italic', role: 'serif' },
    { stack: "'Oswald', 'Inter', sans-serif", style: 'normal', role: 'display' },
    { stack: "'Inter', 'Helvetica Neue', Arial, sans-serif", style: 'normal', role: 'sans' },
    { stack: "'JetBrains Mono', ui-monospace, monospace", style: 'normal', role: 'mono' }
  ],
  greek: [
    { stack: "'Playfair Display', Georgia, serif", style: 'normal', role: 'display' },
    { stack: "'Cormorant Garamond', Georgia, serif", style: 'italic', role: 'serif' },
    { stack: "'Inter', 'Helvetica Neue', Arial, sans-serif", style: 'normal', role: 'sans' }
  ],
  devanagari: [
    { stack: "'Noto Serif Devanagari', 'Noto Sans Devanagari', 'Nirmala UI', serif", style: 'normal', role: 'serif' },
    { stack: "'Noto Sans Devanagari', 'Nirmala UI', 'Kohinoor Devanagari', sans-serif", style: 'normal', role: 'sans' }
  ],
  gujarati: [
    { stack: "'Noto Sans Gujarati', 'Nirmala UI', 'Shruti', sans-serif", style: 'normal', role: 'sans' }
  ],
  bengali: [
    { stack: "'Noto Sans Bengali', 'Nirmala UI', sans-serif", style: 'normal', role: 'sans' }
  ],
  gurmukhi: [
    { stack: "'Noto Sans Gurmukhi', 'Nirmala UI', sans-serif", style: 'normal', role: 'sans' }
  ],
  oriya: [
    { stack: "'Noto Sans Oriya', 'Nirmala UI', sans-serif", style: 'normal', role: 'sans' }
  ],
  tamil: [
    { stack: "'Noto Sans Tamil', 'Nirmala UI', sans-serif", style: 'normal', role: 'sans' }
  ],
  telugu: [
    { stack: "'Noto Sans Telugu', 'Nirmala UI', sans-serif", style: 'normal', role: 'sans' }
  ],
  kannada: [
    { stack: "'Noto Sans Kannada', 'Nirmala UI', sans-serif", style: 'normal', role: 'sans' }
  ],
  malayalam: [
    { stack: "'Noto Sans Malayalam', 'Nirmala UI', sans-serif", style: 'normal', role: 'sans' }
  ],
  sinhala: [
    { stack: "'Noto Sans Sinhala', 'Nirmala UI', sans-serif", style: 'normal', role: 'sans' }
  ],
  arabic: [
    { stack: "'Amiri', 'Noto Sans Arabic', 'Tahoma', serif", style: 'normal', role: 'serif' },
    { stack: "'Noto Sans Arabic', 'Segoe UI', 'Tahoma', 'Geeza Pro', sans-serif", style: 'normal', role: 'sans' }
  ],
  hebrew: [
    { stack: "'Noto Sans Hebrew', 'Segoe UI', sans-serif", style: 'normal', role: 'sans' }
  ],
  thai: [
    { stack: "'Noto Sans Thai', 'Leelawadee UI', sans-serif", style: 'normal', role: 'sans' }
  ],
  lao: [
    { stack: "'Noto Sans Lao', 'Leelawadee UI', sans-serif", style: 'normal', role: 'sans' }
  ],
  khmer: [
    { stack: "'Noto Sans Khmer', 'Leelawadee UI', sans-serif", style: 'normal', role: 'sans' }
  ],
  myanmar: [
    { stack: "'Noto Sans Myanmar', 'Myanmar Text', sans-serif", style: 'normal', role: 'sans' }
  ],
  georgian: [
    { stack: "'Noto Sans Georgian', sans-serif", style: 'normal', role: 'sans' }
  ],
  armenian: [
    { stack: "'Noto Sans Armenian', sans-serif", style: 'normal', role: 'sans' }
  ],
  ethiopic: [
    { stack: "'Noto Sans Ethiopic', 'Ebrima', sans-serif", style: 'normal', role: 'sans' }
  ],
  jp: [
    { stack: "'Noto Serif JP', 'Noto Sans JP', 'Yu Mincho', serif", style: 'normal', role: 'serif' },
    { stack: "'Noto Sans JP', 'Yu Gothic UI', 'Hiragino Sans', 'Meiryo', sans-serif", style: 'normal', role: 'sans' }
  ],
  kr: [
    { stack: "'Noto Sans KR', 'Malgun Gothic', 'Apple SD Gothic Neo', sans-serif", style: 'normal', role: 'sans' }
  ],
  sc: [
    { stack: "'Noto Sans SC', 'Microsoft YaHei', sans-serif", style: 'normal', role: 'sans' }
  ],
  tc: [
    { stack: "'Noto Sans TC', 'Microsoft JhengHei', sans-serif", style: 'normal', role: 'sans' }
  ]
};

const SCRIPT_REGEXES = {
  latin: /[A-Za-zÀ-ɏḀ-ỿ]/,
  cyrillic: /[\u0400-\u04FF]/,
  greek: /[\u0370-\u03FF]/,
  devanagari: /[\u0900-\u097F]/,
  gujarati: /[\u0A80-\u0AFF]/,
  bengali: /[\u0980-\u09FF]/,
  gurmukhi: /[\u0A00-\u0A7F]/,
  oriya: /[\u0B00-\u0B7F]/,
  tamil: /[\u0B80-\u0BFF]/,
  telugu: /[\u0C00-\u0C7F]/,
  kannada: /[\u0C80-\u0CFF]/,
  malayalam: /[\u0D00-\u0D7F]/,
  sinhala: /[\u0D80-\u0DFF]/,
  arabic: /[\u0600-\u06FF\u0750-\u077F\u08A0-\u08FF]/,
  hebrew: /[\u0590-\u05FF]/,
  thai: /[\u0E00-\u0E7F]/,
  lao: /[\u0E80-\u0EFF]/,
  khmer: /[\u1780-\u17FF]/,
  myanmar: /[\u1000-\u109F]/,
  georgian: /[\u10A0-\u10FF]/,
  armenian: /[\u0530-\u058F]/,
  ethiopic: /[\u1200-\u137F]/,
  jp: /[\u3040-\u30FF\u4E00-\u9FFF]/,
  kr: /[\uAC00-\uD7AF\u1100-\u11FF]/,
  sc: /[\u4E00-\u9FFF]/,
  tc: /[\u4E00-\u9FFF]/
};

const COMPLEX_SCRIPTS = new Set([
  'devanagari', 'gujarati', 'bengali', 'gurmukhi', 'oriya',
  'tamil', 'telugu', 'kannada', 'malayalam', 'sinhala',
  'arabic', 'hebrew', 'thai', 'lao', 'khmer', 'myanmar', 'ethiopic'
]);

const RTL_SCRIPTS = new Set(['arabic', 'hebrew']);

const RAW_LANGUAGES = [
  // [code, name, nativeName, bcp47, script, priority, apiCode?]
  // --- Priority 1: Core 32 maximally diverse scripts & global languages ---
  ['en', 'English', 'English', 'en-US', 'latin', 1],
  ['hi', 'Hindi', 'हिन्दी', 'hi-IN', 'devanagari', 1],
  ['gu', 'Gujarati', 'ગુજરાતી', 'gu-IN', 'gujarati', 1],
  ['bn', 'Bengali', 'বাংলা', 'bn-IN', 'bengali', 1],
  ['ta', 'Tamil', 'தமிழ்', 'ta-IN', 'tamil', 1],
  ['te', 'Telugu', 'తెలుగు', 'te-IN', 'telugu', 1],
  ['kn', 'Kannada', 'ಕನ್ನಡ', 'kn-IN', 'kannada', 1],
  ['ml', 'Malayalam', 'മലയാളം', 'ml-IN', 'malayalam', 1],
  ['pa', 'Punjabi', 'ਪੰਜਾਬੀ', 'pa-IN', 'gurmukhi', 1],
  ['ar', 'Arabic', 'العربية', 'ar-SA', 'arabic', 1],
  ['fa', 'Persian', 'فارسی', 'fa-IR', 'arabic', 1],
  ['ur', 'Urdu', 'اردو', 'ur-PK', 'arabic', 1],
  ['he', 'Hebrew', 'עברית', 'he-IL', 'hebrew', 1],
  ['ja', 'Japanese', '日本語', 'ja-JP', 'jp', 1],
  ['ko', 'Korean', '한국어', 'ko-KR', 'kr', 1],
  ['zh', 'Chinese (Simplified)', '中文', 'zh-CN', 'sc', 1, 'zh-CN'],
  ['zh-TW', 'Chinese (Traditional)', '繁體中文', 'zh-TW', 'tc', 1, 'zh-TW'],
  ['ru', 'Russian', 'Русский', 'ru-RU', 'cyrillic', 1],
  ['el', 'Greek', 'Ελληνικά', 'el-GR', 'greek', 1],
  ['th', 'Thai', 'ไทย', 'th-TH', 'thai', 1],
  ['ka', 'Georgian', 'ქართული', 'ka-GE', 'georgian', 1],
  ['hy', 'Armenian', 'Հայերեն', 'hy-AM', 'armenian', 1],
  ['am', 'Amharic', 'አማርኛ', 'am-ET', 'ethiopic', 1],
  ['my', 'Burmese', 'မြန်မာ', 'my-MM', 'myanmar', 1],
  ['km', 'Khmer', 'ខ្មែរ', 'km-KH', 'khmer', 1],
  ['si', 'Sinhala', 'සිංහල', 'si-LK', 'sinhala', 1],
  ['fr', 'French', 'Français', 'fr-FR', 'latin', 1],
  ['es', 'Spanish', 'Español', 'es-ES', 'latin', 1],
  ['de', 'German', 'Deutsch', 'de-DE', 'latin', 1],
  ['it', 'Italian', 'Italiano', 'it-IT', 'latin', 1],
  ['pt', 'Portuguese', 'Português', 'pt-PT', 'latin', 1],
  ['vi', 'Vietnamese', 'Tiếng Việt', 'vi-VN', 'latin', 1],

  // --- Priority 2: Extended 95 languages (total 127 languages!) ---
  ['mr', 'Marathi', 'मराठी', 'mr-IN', 'devanagari', 2],
  ['ne', 'Nepali', 'नेपाली', 'ne-NP', 'devanagari', 2],
  ['sa', 'Sanskrit', 'संस्कृतम्', 'sa-IN', 'devanagari', 2],
  ['mai', 'Maithili', 'मैथिली', 'mai-IN', 'devanagari', 2],
  ['bho', 'Bhojpuri', 'भोजपुरी', 'bho-IN', 'devanagari', 2],
  ['kok', 'Konkani', 'कोंकणी', 'kok-IN', 'devanagari', 2],
  ['doi', 'Dogri', 'डोगरी', 'doi-IN', 'devanagari', 2],
  ['as', 'Assamese', 'অসমীয়া', 'as-IN', 'bengali', 2],
  ['or', 'Odia', 'ଓଡ଼ିଆ', 'or-IN', 'oriya', 2],
  ['lo', 'Lao', 'ລາວ', 'lo-LA', 'lao', 2],
  ['ps', 'Pashto', 'پښتو', 'ps-AF', 'arabic', 2],
  ['sd', 'Sindhi', 'سنڌي', 'sd-PK', 'arabic', 2],
  ['ckb', 'Kurdish (Sorani)', 'کوردی', 'ckb-IQ', 'arabic', 2],
  ['ug', 'Uyghur', 'ئۇيغۇرچە', 'ug-CN', 'arabic', 2],
  ['yi', 'Yiddish', 'ייִדיש', 'yi-001', 'hebrew', 2],
  ['ti', 'Tigrinya', 'ትግርኛ', 'ti-ER', 'ethiopic', 2],
  ['uk', 'Ukrainian', 'Українська', 'uk-UA', 'cyrillic', 2],
  ['bg', 'Bulgarian', 'Български', 'bg-BG', 'cyrillic', 2],
  ['sr', 'Serbian', 'Српски', 'sr-RS', 'cyrillic', 2],
  ['mk', 'Macedonian', 'Македонски', 'mk-MK', 'cyrillic', 2],
  ['be', 'Belarusian', 'Беларуская', 'be-BY', 'cyrillic', 2],
  ['kk', 'Kazakh', 'Қазақша', 'kk-KZ', 'cyrillic', 2],
  ['ky', 'Kyrgyz', 'Кыргызча', 'ky-KG', 'cyrillic', 2],
  ['tg', 'Tajik', 'Тоҷикӣ', 'tg-TJ', 'cyrillic', 2],
  ['mn', 'Mongolian', 'Монгол', 'mn-MN', 'cyrillic', 2],
  ['tt', 'Tatar', 'Татарча', 'tt-RU', 'cyrillic', 2],
  ['uz', 'Uzbek', 'Oʻzbekcha', 'uz-UZ', 'latin', 2],
  ['az', 'Azerbaijani', 'Azərbaycan', 'az-AZ', 'latin', 2],
  ['tr', 'Turkish', 'Türkçe', 'tr-TR', 'latin', 2],
  ['tk', 'Turkmen', 'Türkmençe', 'tk-TM', 'latin', 2],
  ['ku', 'Kurdish (Kurmanji)', 'Kurdî', 'ku-TR', 'latin', 2],
  ['nl', 'Dutch', 'Nederlands', 'nl-NL', 'latin', 2],
  ['af', 'Afrikaans', 'Afrikaans', 'af-ZA', 'latin', 2],
  ['fy', 'Frisian', 'Frysk', 'fy-NL', 'latin', 2],
  ['sv', 'Swedish', 'Svenska', 'sv-SE', 'latin', 2],
  ['no', 'Norwegian', 'Norsk', 'nb-NO', 'latin', 2],
  ['da', 'Danish', 'Dansk', 'da-DK', 'latin', 2],
  ['is', 'Icelandic', 'Íslenska', 'is-IS', 'latin', 2],
  ['fo', 'Faroese', 'Føroyskt', 'fo-FO', 'latin', 2],
  ['fi', 'Finnish', 'Suomi', 'fi-FI', 'latin', 2],
  ['et', 'Estonian', 'Eesti', 'et-EE', 'latin', 2],
  ['lv', 'Latvian', 'Latviešu', 'lv-LV', 'latin', 2],
  ['lt', 'Lithuanian', 'Lietuvių', 'lt-LT', 'latin', 2],
  ['pl', 'Polish', 'Polski', 'pl-PL', 'latin', 2],
  ['cs', 'Czech', 'Čeština', 'cs-CZ', 'latin', 2],
  ['sk', 'Slovak', 'Slovenčina', 'sk-SK', 'latin', 2],
  ['hu', 'Hungarian', 'Magyar', 'hu-HU', 'latin', 2],
  ['ro', 'Romanian', 'Română', 'ro-RO', 'latin', 2],
  ['sl', 'Slovenian', 'Slovenščina', 'sl-SI', 'latin', 2],
  ['hr', 'Croatian', 'Hrvatski', 'hr-HR', 'latin', 2],
  ['bs', 'Bosnian', 'Bosanski', 'bs-BA', 'latin', 2],
  ['sq', 'Albanian', 'Shqip', 'sq-AL', 'latin', 2],
  ['ca', 'Catalan', 'Català', 'ca-ES', 'latin', 2],
  ['gl', 'Galician', 'Galego', 'gl-ES', 'latin', 2],
  ['eu', 'Basque', 'Euskara', 'eu-ES', 'latin', 2],
  ['cy', 'Welsh', 'Cymraeg', 'cy-GB', 'latin', 2],
  ['ga', 'Irish', 'Gaeilge', 'ga-IE', 'latin', 2],
  ['gd', 'Scottish Gaelic', 'Gàidhlig', 'gd-GB', 'latin', 2],
  ['mt', 'Maltese', 'Malti', 'mt-MT', 'latin', 2],
  ['lb', 'Luxembourgish', 'Lëtzebuergesch', 'lb-LU', 'latin', 2],
  ['co', 'Corsican', 'Corsu', 'co-FR', 'latin', 2],
  ['la', 'Latin', 'Latina', 'la', 'latin', 2],
  ['eo', 'Esperanto', 'Esperanto', 'eo', 'latin', 2],
  ['id', 'Indonesian', 'Bahasa Indonesia', 'id-ID', 'latin', 2],
  ['ms', 'Malay', 'Bahasa Melayu', 'ms-MY', 'latin', 2],
  ['jv', 'Javanese', 'Basa Jawa', 'jv-ID', 'latin', 2],
  ['su', 'Sundanese', 'Basa Sunda', 'su-ID', 'latin', 2],
  ['tl', 'Filipino', 'Tagalog', 'fil-PH', 'latin', 2],
  ['ceb', 'Cebuano', 'Cebuano', 'ceb-PH', 'latin', 2],
  ['ilo', 'Ilocano', 'Ilokano', 'ilo-PH', 'latin', 2],
  ['sw', 'Swahili', 'Kiswahili', 'sw-KE', 'latin', 2],
  ['zu', 'Zulu', 'isiZulu', 'zu-ZA', 'latin', 2],
  ['xh', 'Xhosa', 'isiXhosa', 'xh-ZA', 'latin', 2],
  ['st', 'Sesotho', 'Sesotho', 'st-ZA', 'latin', 2],
  ['tn', 'Setswana', 'Setswana', 'tn-BW', 'latin', 2],
  ['sn', 'Shona', 'chiShona', 'sn-ZW', 'latin', 2],
  ['yo', 'Yoruba', 'Yorùbá', 'yo-NG', 'latin', 2],
  ['ig', 'Igbo', 'Igbo', 'ig-NG', 'latin', 2],
  ['ha', 'Hausa', 'Hausa', 'ha-NG', 'latin', 2],
  ['so', 'Somali', 'Soomaali', 'so-SO', 'latin', 2],
  ['rw', 'Kinyarwanda', 'Ikinyarwanda', 'rw-RW', 'latin', 2],
  ['lg', 'Luganda', 'Luganda', 'lg-UG', 'latin', 2],
  ['mg', 'Malagasy', 'Malagasy', 'mg-MG', 'latin', 2],
  ['ny', 'Chichewa', 'Chichewa', 'ny-MW', 'latin', 2],
  ['om', 'Oromo', 'Afaan Oromoo', 'om-ET', 'latin', 2],
  ['ln', 'Lingala', 'Lingála', 'ln-CD', 'latin', 2],
  ['wo', 'Wolof', 'Wolof', 'wo-SN', 'latin', 2],
  ['ht', 'Haitian Creole', 'Kreyòl Ayisyen', 'ht-HT', 'latin', 2],
  ['mi', 'Maori', 'Te Reo Māori', 'mi-NZ', 'latin', 2],
  ['sm', 'Samoan', 'Gagana Sāmoa', 'sm-WS', 'latin', 2],
  ['haw', 'Hawaiian', 'ʻŌlelo Hawaiʻi', 'haw-US', 'latin', 2],
  ['to', 'Tongan', 'Lea Faka-Tonga', 'to-TO', 'latin', 2],
  ['fj', 'Fijian', 'Vosa Vakaviti', 'fj-FJ', 'latin', 2],
  ['qu', 'Quechua', 'Runasimi', 'qu-PE', 'latin', 2],
  ['gn', 'Guarani', 'Avañeʼẽ', 'gn-PY', 'latin', 2]
];

export const LANGUAGES = RAW_LANGUAGES.map(([code, name, nativeName, bcp47, script, priority, apiCode]) => {
  const pool = SCRIPT_FONT_POOLS[script] || SCRIPT_FONT_POOLS.latin;
  const primaryFont = pool[pool.length - 1] || pool[0];
  const rtl = RTL_SCRIPTS.has(script);
  const complexScript = COMPLEX_SCRIPTS.has(script);
  return {
    code,
    apiCode: apiCode || code,
    name,
    nativeName,
    bcp47,
    script,
    priority,
    fontStack: primaryFont.stack,
    fontVariants: pool,
    rtl,
    complexScript,
    charLevel: !complexScript,
    scriptRegex: SCRIPT_REGEXES[script] || SCRIPT_REGEXES.latin
  };
});

export const PRIORITY_LANGUAGE_CODES = LANGUAGES.filter((l) => l.priority === 1).map((l) => l.code);
export const ALL_LANGUAGE_CODES = LANGUAGES.map((l) => l.code);

export const LANGUAGE_MAP = Object.create(null);
for (const lang of LANGUAGES) {
  LANGUAGE_MAP[lang.code] = lang;
}

const RTL_REGEX = /[\u0591-\u07FF\u08A0-\u08FF\uFB1D-\uFDFD\uFE70-\uFEFC]/;
const NO_SPACE_SCRIPT_REGEX = /[\u3040-\u30FF\u4E00-\u9FFF\u0E00-\u0E7F\u0E80-\u0EFF\u1780-\u17FF\u1000-\u109F]/;

export function detectLanguageCode(text) {
  if (!text) return 'en';
  if (/[\u0900-\u097F]/.test(text)) return 'hi';
  if (/[\u0A80-\u0AFF]/.test(text)) return 'gu';
  if (/[\u0980-\u09FF]/.test(text)) return 'bn';
  if (/[\u0A00-\u0A7F]/.test(text)) return 'pa';
  if (/[\u0B00-\u0B7F]/.test(text)) return 'or';
  if (/[\u0B80-\u0BFF]/.test(text)) return 'ta';
  if (/[\u0C00-\u0C7F]/.test(text)) return 'te';
  if (/[\u0C80-\u0CFF]/.test(text)) return 'kn';
  if (/[\u0D00-\u0D7F]/.test(text)) return 'ml';
  if (/[\u0D80-\u0DFF]/.test(text)) return 'si';
  if (/[\u0E00-\u0E7F]/.test(text)) return 'th';
  if (/[\u0E80-\u0EFF]/.test(text)) return 'lo';
  if (/[\u1780-\u17FF]/.test(text)) return 'km';
  if (/[\u1000-\u109F]/.test(text)) return 'my';
  if (/[\u10A0-\u10FF]/.test(text)) return 'ka';
  if (/[\u0530-\u058F]/.test(text)) return 'hy';
  if (/[\u1200-\u137F]/.test(text)) return 'am';
  if (/[\u0590-\u05FF]/.test(text)) return 'he';
  if (/[\u0600-\u06FF\u0750-\u077F\u08A0-\u08FF]/.test(text)) return 'ar';
  if (/[\u0400-\u04FF]/.test(text)) return 'ru';
  if (/[\u0370-\u03FF]/.test(text)) return 'el';
  if (/[\uAC00-\uD7AF\u1100-\u11FF]/.test(text)) return 'ko';
  if (/[\u3040-\u30FF]/.test(text)) return 'ja';
  if (/[\u4E00-\u9FFF]/.test(text)) return 'zh';
  return 'en';
}

export function isRtlText(text, langCode) {
  const lang = LANGUAGE_MAP[langCode];
  if (lang && lang.rtl) return true;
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

  if ((langCode === 'ja' || langCode === 'zh' || langCode === 'zh-TW' || langCode === 'th' || NO_SPACE_SCRIPT_REGEX.test(clean)) && clean.length > 4) {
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
  const useDetected = detected !== 'en' && base.script === 'latin';
  const scriptLang = useDetected ? (LANGUAGE_MAP[detected] || base) : base;
  const rtl = isRtlText(text, langCode);
  const complexScript = base.complexScript || scriptLang.complexScript || rtl;

  return {
    code: langCode,
    script: scriptLang.script || 'latin',
    name: isOriginal ? `${base.name} (Original)` : base.name,
    text,
    words,
    hasSpaces,
    fontStack: scriptLang.fontStack || base.fontStack,
    fontVariants: scriptLang.fontVariants || base.fontVariants || [{ stack: base.fontStack, style: 'normal', role: 'sans' }],
    rtl,
    complexScript,
    charLevel: !complexScript,
    isOriginal: !!isOriginal
  };
}

export function buildFont(weight, sizePx, langCode, fontStackOverride, fontStyle = 'normal') {
  const lang = LANGUAGE_MAP[langCode] || LANGUAGE_MAP.en;
  const stack = fontStackOverride || lang.fontStack;
  const stylePrefix = fontStyle && fontStyle !== 'normal' ? `${fontStyle} ` : '';
  return `${stylePrefix}${weight} ${sizePx}px ${stack}`;
}

export function slugify(text) {
  const ascii = String(text || '')
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '')
    .slice(0, 32);
  return ascii || 'typographic';
}
