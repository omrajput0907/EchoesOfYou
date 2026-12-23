/**
 * Built-in curated multilingual phrasebook across 110+ languages.
 * Enables instant, zero-latency, spam-free native-script rendering for popular words/phrases
 * (like "hello", "love", "i love you", "peace", "forever", "thank you", etc.)
 * while custom arbitrary phrases fall back seamlessly to live translation.
 */

const PACKS = {
  hello: {
    en: 'Hello', hi: 'नमस्ते', gu: 'નમસ્તે', bn: 'হ্যালো', ta: 'வணக்கம்', te: 'నమస్కారం',
    kn: 'ನಮಸ್ಕಾರ', ml: 'നമസ്കാരം', pa: 'ਸਤ ਸ੍ਰੀ ਅਕਾਲ', ar: 'مرحباً', fa: 'سلام', ur: 'السلام علیکم',
    he: 'שלום', ja: 'こんにちは', ko: '안녕하세요', zh: '你好', 'zh-TW': '你好', ru: 'Привет',
    el: 'Γεια σου', th: 'สวัสดี', ka: 'გამარჯობა', hy: 'Բարև', am: 'ሰላም', my: 'မင်္ဂလာပါ',
    km: 'សួស្តី', si: 'ආයුබෝවන්', fr: 'Bonjour', es: 'Hola', de: 'Hallo', it: 'Ciao',
    pt: 'Olá', vi: 'Xin chào', mr: 'नमस्कार', ne: 'नमस्ते', sa: 'नमः', mai: 'प्रणाम',
    bho: 'प्रणाम', kok: 'नमस्कार', doi: 'नमस्ते', as: 'নমস্কাৰ', or: 'ନମସ୍କାର', lo: 'ສະບາຍດີ',
    ps: 'سلام', sd: 'سلام', ckb: 'سڵاو', ug: 'ياخشىمۇسىز', yi: 'שלום', ti: 'ሰላም',
    uk: 'Привіт', bg: 'Здравей', sr: 'Здраво', mk: 'Здраво', be: 'Прывітанне', kk: 'Сәлем',
    ky: 'Салам', tg: 'Салом', mn: 'Сайн уу', tt: 'Сәлам', uz: 'Salom', az: 'Salam',
    tr: 'Merhaba', tk: 'Salam', ku: 'Silav', nl: 'Hallo', af: 'Hallo', fy: 'Goeie',
    sv: 'Hej', no: 'Hei', da: 'Hej', is: 'Halló', fo: 'Hey', fi: 'Hei',
    et: 'Tere', lv: 'Sveiki', lt: 'Labas', pl: 'Cześć', cs: 'Ahoj', sk: 'Ahoj',
    hu: 'Szia', ro: 'Salut', sl: 'Živjo', hr: 'Bok', bs: 'Zdravo', sq: 'Përshëndetje',
    ca: 'Hola', gl: 'Ola', eu: 'Kaixo', cy: 'Helo', ga: 'Dia duit', gd: 'Halò',
    mt: 'Bongu', lb: 'Moien', co: 'Salute', la: 'Salve', eo: 'Saluton', id: 'Halo',
    ms: 'Hai', jv: 'Halo', su: 'Halo', tl: 'Kamusta', ceb: 'Kumusta', ilo: 'Kumusta',
    sw: 'Habari', zu: 'Sawubona', xh: 'Molo', st: 'Lumela', tn: 'Dumela', sn: 'Mhoro',
    yo: 'Báwo', ig: 'Nnọọ', ha: 'Sannu', so: 'Salaam', rw: 'Muraho', lg: 'Oli otya',
    mg: 'Salama', ny: 'Moni', om: 'Akkam', ln: 'Mbote', wo: 'Nanga def', ht: 'Bonjou',
    mi: 'Kia ora', sm: 'Talofa', haw: 'Aloha', to: 'Mālō e lelei', fj: 'Bula', qu: 'Allillanchu',
    gn: 'Mbaʼéichapa'
  },
  love: {
    en: 'Love', hi: 'प्रेम', gu: 'પ્રેમ', bn: 'ভালোবাসা', ta: 'அன்பு', te: 'ప్రేమ',
    kn: 'ಪ್ರೀತಿ', ml: 'സ്നേഹം', pa: 'ਪਿਆਰ', ar: 'حب', fa: 'عشق', ur: 'محبت',
    he: 'אהבה', ja: '愛', ko: '사랑', zh: '爱', 'zh-TW': '愛', ru: 'Любовь',
    el: 'Αγάπη', th: 'ความรัก', ka: 'სიყვარული', hy: 'Սեր', am: 'ፍቅር', my: 'အချစ်',
    km: 'ស្នេហា', si: 'ආදරය', fr: 'Amour', es: 'Amor', de: 'Liebe', it: 'Amore',
    pt: 'Amor', vi: 'Tình yêu', mr: 'प्रेम', ne: 'माया', sa: 'प्रेम', mai: 'प्रेम',
    bho: 'प्यार', kok: 'मोग', doi: 'प्यार', as: 'মৰম', or: 'ପ୍ରେମ', lo: 'ຄວາມຮັກ',
    ps: 'مینه', sd: 'پيار', ckb: 'خۆشەویستی', ug: 'مۇھەببەت', yi: 'ליבע', ti: 'ፍቕሪ',
    uk: 'Любов', bg: 'Любов', sr: 'Љубав', mk: 'Љубов', be: 'Каханне', kk: 'Махаббат',
    ky: 'Сүйүү', tg: 'Ишқ', mn: 'Хайр', tt: 'Мәхәббәт', uz: 'Sevgi', az: 'Sevgi',
    tr: 'Aşk', tk: 'Söýgi', ku: 'Evîn', nl: 'Liefde', af: 'Liefde', fy: 'Leafde',
    sv: 'Kärlek', no: 'Kjærlighet', da: 'Kærlighed', is: 'Ást', fo: 'Kærleiki', fi: 'Rakkaus',
    et: 'Armastus', lv: 'Mīlestība', lt: 'Meilė', pl: 'Miłość', cs: 'Láska', sk: 'Láska',
    hu: 'Szerelem', ro: 'Dragoste', sl: 'Ljubezen', hr: 'Ljubav', bs: 'Ljubav', sq: 'Dashuri',
    ca: 'Amor', gl: 'Amor', eu: 'Maitasuna', cy: 'Cariad', ga: 'Grá', gd: 'Gaol',
    mt: 'Imħabba', lb: 'Léift', co: 'Amore', la: 'Amor', eo: 'Amo', id: 'Cinta',
    ms: 'Cinta', jv: 'Tresna', su: 'Cinta', tl: 'Pag-ibig', ceb: 'Gugma', ilo: 'Ayat',
    sw: 'Upendo', zu: 'Uthando', xh: 'Uthando', st: 'Lerato', tn: 'Lorato', sn: 'Rudo',
    yo: 'Ìfẹ́', ig: 'Ịhụnanya', ha: 'Soyayya', so: 'Jacayl', rw: 'Urukundo', lg: 'Okwagala',
    mg: 'Fitiavana', ny: 'Chikondi', om: 'Jaalala', ln: 'Bolingo', wo: 'Mbëggeel', ht: 'Lanmou',
    mi: 'Aroha', sm: 'Alofa', haw: 'Aloha', to: 'ʻOfa', fj: 'Loloma', qu: 'Khuyay',
    gn: 'Mborayhu'
  },
  'i love you': {
    en: 'I love you', hi: 'मैं तुमसे प्यार करता हूँ', gu: 'હું તને પ્રેમ કરું છું', bn: 'আমি তোমাকে ভালোবাসি',
    ta: 'நான் உன்னை காதலிக்கிறேன்', te: 'నేను నిన్ను ప్రేమిస్తున్నాను', kn: 'ನಾನು ನಿನ್ನನ್ನು ಪ್ರೀತಿಸುತ್ತೇನೆ',
    ml: 'ഞാൻ നിന്നെ സ്നേഹിക്കുന്നു', pa: 'ਮੈਂ ਤੁਹਾਨੂੰ ਪਿਆਰ ਕਰਦਾ ਹਾਂ', ar: 'أحبك', fa: 'دوستت دارم',
    ur: 'میں تم سے پیار کرتا ہوں', he: 'אני אוהב אותך', ja: '愛してる', ko: '사랑해',
    zh: '我爱你', 'zh-TW': '我愛你', ru: 'Я тебя люблю', el: 'Σ’ αγαπώ', th: 'ฉันรักคุณ',
    ka: 'მიყვარხარ', hy: 'Ես քեզ սիրում եմ', am: 'እወድሃለሁ', my: 'ချစ်တယ်', km: 'ខ្ញុំស្រឡាញ់អ្នក',
    si: 'මම ඔයාට ආදරෙයි', fr: 'Je t’aime', es: 'Te quiero', de: 'Ich liebe dich', it: 'Ti amo',
    pt: 'Eu te amo', vi: 'Anh yêu em', mr: 'मी तुझ्यावर प्रेम करतो', ne: 'म तिमीलाई माया गर्छु',
    sa: 'त्वयि स्निह्यामि', as: 'মই তোমাক ভাল পাওঁ', or: 'ମୁଁ ତୁମକୁ ଭଲପାଏ', lo: 'ຂ້ອຍຮັກເຈົ້າ',
    ps: 'زه تا سره مینه لرم', sd: 'مان توکي پيار ڪريان ٿو', ckb: 'خۆشم دەوێیت', yi: 'איך האב דיך ליב',
    uk: 'Я тебе кохаю', bg: 'Обичам те', sr: 'Волим те', mk: 'Те сакам', be: 'Я цябе кахаю',
    kk: 'Мен сені сүйемін', ky: 'Мен сени сүйөм', tg: 'Ман туро дӯст медорам', mn: 'Би чамд хайртай',
    tt: 'Мин сине яратам', uz: 'Men seni sevaman', az: 'Səni sevirəm', tr: 'Seni seviyorum',
    tk: 'Men seni söýýärin', ku: 'Ez ji te hez dikim', nl: 'Ik hou van jou', af: 'Ek het jou lief',
    sv: 'Jag älskar dig', no: 'Jeg elsker deg', da: 'Jeg elsker dig', is: 'Ég elska þig',
    fi: 'Minä rakastan sinua', et: 'Ma armastan sind', lv: 'Es tevi mīlu', lt: 'Aš tave myliu',
    pl: 'Kocham cię', cs: 'Miluji tě', sk: 'Ľúbim ťa', hu: 'Szeretlek', ro: 'Te iubesc',
    sl: 'Ljubim te', hr: 'Volim te', bs: 'Volim te', sq: 'Të dua', ca: 'T’estimo',
    gl: 'Ámote', eu: 'Maite zaitut', cy: 'Rwy’n dy garu di', ga: 'Is grá liom thú',
    mt: 'Inħobbok', lb: 'Ech hunn dech gär', la: 'Te amo', eo: 'Mi amas vin',
    id: 'Aku cinta kamu', ms: 'Saya cintakan awak', jv: 'Aku tresna kowe', tl: 'Mahal kita',
    ceb: 'Gihigugma tika', sw: 'Nakupenda', zu: 'Ngiyakuthanda', xh: 'Ndiyakuthanda',
    st: 'Ke a u rata', sn: 'Ndinokuda', yo: 'Mo nífẹ̀ẹ́ rẹ', ig: 'A hụrụ m gị n’anya',
    ha: 'Ina son ka', so: 'Waan ku jeclahay', rw: 'Ndagukunda', mg: 'Tiako ianao',
    ny: 'Ndimakukonda', om: 'Si jaalladha', ln: 'Nalingi yo', ht: 'Mwen renmen ou',
    mi: 'Kei te aroha au ki a koe', sm: 'Ou te alofa ia te oe', haw: 'Aloha au iā ʻoe', qu: 'Kuyayki'
  },
  peace: {
    en: 'Peace', hi: 'शांति', gu: 'શાંતિ', bn: 'শান্তি', ta: 'அமைதி', te: 'శాంతి',
    kn: 'ಶಾಂತಿ', ml: 'സമാധാനം', pa: 'ਸ਼ਾਂਤੀ', ar: 'سلام', fa: 'صلح', ur: 'امن',
    he: 'שלום', ja: '平和', ko: '평화', zh: '和平', 'zh-TW': '和平', ru: 'Мир',
    el: 'Ειρήνη', th: 'สันติภาพ', ka: 'მშვიდობა', hy: 'Խաղաղություն', am: 'ሰላም', my: 'ငြိမ်းချမ်းရေး',
    km: 'សន្តិភាព', si: 'සාමය', fr: 'Paix', es: 'Paz', de: 'Frieden', it: 'Pace',
    pt: 'Paz', vi: 'Hòa bình', mr: 'शांतता', ne: 'शान्ति', sa: 'शान्तिः', as: 'শান্তি',
    or: 'ଶାନ୍ତି', lo: 'ສັນຕິພາບ', ps: 'سوله', uk: 'Мир', bg: 'Мир', sr: 'Мир',
    kk: 'Бейбітшілік', tr: 'Barış', nl: 'Vrede', sv: 'Fred', no: 'Fred', da: 'Fred',
    fi: 'Rauha', pl: 'Pokój', cs: 'Mír', hu: 'Béke', ro: 'Pace', hr: 'Mir',
    sq: 'Paqe', ca: 'Pau', eu: 'Bakea', cy: 'Heddwch', ga: 'Síocháin', la: 'Pax',
    eo: 'Paco', id: 'Damai', ms: 'Aman', tl: 'Kapayapaan', sw: 'Amani', zu: 'Ukuthula',
    yo: 'Àlàáfíà', ig: 'Udo', ha: 'Zaman lafiya', so: 'Nabad', mi: 'Rongomau', sm: 'Filemu',
    haw: 'Maluhia'
  },
  forever: {
    en: 'Forever', hi: 'हमेशा के लिए', gu: 'હંમેશા', bn: 'চিরকাল', ta: 'என்றென்றும்', te: 'ఎప్పటికీ',
    kn: 'ಸದಾಕಾಲ', ml: 'എന്നേക്കും', pa: 'ਹਮੇਸ਼ਾ ਲਈ', ar: 'إلى الأبد', fa: 'تا ابد', ur: 'ہمیشہ کے لیے',
    he: 'לנצח', ja: '永遠に', ko: '영원히', zh: '永远', 'zh-TW': '永遠', ru: 'Навсегда',
    el: 'Για πάντα', th: 'ตลอดไป', ka: 'სამუდამოდ', hy: 'Հավիտյան', am: 'ለዘላለም', my: 'ထာဝရ',
    km: 'ជារៀងរហូត', si: 'සදාකාලිකව', fr: 'Pour toujours', es: 'Para siempre', de: 'Für immer',
    it: 'Per sempre', pt: 'Para sempre', vi: 'Mãi mãi', mr: 'कायमचे', ne: 'सधैंभरि',
    sa: 'सदा', as: 'চিৰদিন', or: 'ଚିରଦିନ', lo: 'ຕະຫຼອດໄປ', uk: 'Назавжди', bg: 'Завинаги',
    sr: 'Заувек', kk: 'Мәңгілік', tr: 'Sonsuza dek', nl: 'Voor altijd', sv: 'För alltid',
    no: 'For alltid', da: 'For altid', fi: 'Ikuisesti', pl: 'Na zawsze', cs: 'Navždy',
    hu: 'Örökké', ro: 'Pentru totdeauna', ca: 'Per sempre', eu: 'Betiko', ga: 'Go deo',
    la: 'In aeternum', eo: 'Por ĉiam', id: 'Selamanya', ms: 'Selamanya', tl: 'Magpakailanman',
    sw: 'Milele', zu: 'Phakade', yo: 'Títí láé', mi: 'Mō ake tonu', haw: 'Mau loa'
  },
  'thank you': {
    en: 'Thank you', hi: 'धन्यवाद', gu: 'આભાર', bn: 'ধন্যবাদ', ta: 'நன்றி', te: 'ధన్యవాదాలు',
    kn: 'ಧನ್ಯವಾದಗಳು', ml: 'നന്ദി', pa: 'ਧੰਨਵਾਦ', ar: 'شكراً', fa: 'ممنون', ur: 'شکریہ',
    he: 'תודה', ja: 'ありがとう', ko: '감사합니다', zh: '谢谢', 'zh-TW': '謝謝', ru: 'Спасибо',
    el: 'Ευχαριστώ', th: 'ขอบคุณ', ka: 'მადლობა', hy: 'Շնորհակալություն', am: 'አመሰግናለሁ',
    my: 'ကျေးဇူးတင်ပါတယ်', km: 'អរគុណ', si: 'ස්තූතියි', fr: 'Merci', es: 'Gracias',
    de: 'Danke', it: 'Grazie', pt: 'Obrigado', vi: 'Cảm ơn', mr: 'धन्यवाद', ne: 'धन्यवाद',
    sa: 'धन्यवादः', as: 'ধন্যবাদ', or: 'ଧନ୍ୟବାଦ', lo: 'ຂອບໃຈ', ps: 'مننه',
    uk: 'Дякую', bg: 'Благодаря', sr: 'Хвала', kk: 'Рақмет', tr: 'Teşekkür ederim',
    nl: 'Dank je', af: 'Dankie', sv: 'Tack', no: 'Takk', da: 'Tak', fi: 'Kiitos',
    pl: 'Dziękuję', cs: 'Děkuji', hu: 'Köszönöm', ro: 'Mulțumesc', ca: 'Gràcies',
    eu: 'Eskerrik asko', cy: 'Diolch', ga: 'Go raibh maith agat', la: 'Gratias',
    eo: 'Dankon', id: 'Terima kasih', ms: 'Terima kasih', tl: 'Salamat', sw: 'Asante',
    zu: 'Ngiyabonga', xh: 'Enkosi', yo: 'Ẹ ṣé', ig: 'Daalụ', ha: 'Na gode',
    so: 'Mahadsanid', rw: 'Murakoze', mi: 'Ngā mihi', sm: 'Faʻafetai', haw: 'Mahalo'
  },
  always: {
    en: 'Always', hi: 'हमेशा', gu: 'હંમેશા', bn: 'সর্বদা', ta: 'எப்போதும்', te: 'ఎల్లప్పుడూ',
    kn: 'ಯಾವಾಗಲೂ', ml: 'എപ്പോഴും', pa: 'ਹਮੇਸ਼ਾ', ar: 'دائماً', fa: 'همیشه', ur: 'ہمیشہ',
    he: 'תמיד', ja: 'いつも', ko: '항상', zh: '总是', 'zh-TW': '總是', ru: 'Всегда',
    el: 'Πάντα', th: 'เสมอ', ka: 'ყოველთვის', hy: 'Միշտ', am: 'ሁልጊዜ', my: 'အမြဲ',
    km: 'ជានិច្ច', si: 'සැමවිටම', fr: 'Toujours', es: 'Siempre', de: 'Immer', it: 'Sempre',
    pt: 'Sempre', vi: 'Luôn luôn', mr: 'नेहमी', ne: 'सधैं', uk: 'Завжди', bg: 'Винаги',
    tr: 'Her zaman', nl: 'Altijd', sv: 'Alltid', no: 'Alltid', da: 'Altid', fi: 'Aina',
    pl: 'Zawsze', cs: 'Vždy', hu: 'Mindig', ro: 'Mereu', ca: 'Sempre', ga: 'I gcónaí',
    la: 'Semper', eo: 'Ĉiam', id: 'Selalu', ms: 'Sentiasa', tl: 'Palagi', sw: 'Daima',
    zu: 'Njalo', yo: 'Nígbà gbogbo'
  },
  hope: {
    en: 'Hope', hi: 'आशा', gu: 'આશા', bn: 'আশা', ta: 'நம்பிக்கை', te: 'ఆశ',
    kn: 'ಭರವಸೆ', ml: 'പ്രതീക്ഷ', pa: 'ਉਮੀਦ', ar: 'أمل', fa: 'امید', ur: 'امید',
    he: 'תקווה', ja: '希望', ko: '희망', zh: '希望', 'zh-TW': '希望', ru: 'Надежда',
    el: 'Ελπίδα', th: 'ความหวัง', ka: 'იმედი', hy: 'Հույս', am: 'ተስፋ', my: 'မျှော်လင့်ချက်',
    km: 'ក្តីសង្ឃឹម', si: 'බලාපොරොත්තුව', fr: 'Espoir', es: 'Esperanza', de: 'Hoffnung',
    it: 'Speranza', pt: 'Esperança', vi: 'Hy vọng', mr: 'आशा', ne: 'आशा', uk: 'Надія',
    bg: 'Надежда', tr: 'Umut', nl: 'Hoop', sv: 'Hopp', no: 'Håp', da: 'Håb',
    fi: 'Toivo', pl: 'Nadzieja', cs: 'Naděje', hu: 'Remény', ro: 'Speranță', la: 'Spes',
    eo: 'Espero', id: 'Harapan', ms: 'Harapan', tl: 'Pag-asa', sw: 'Matumaini', zu: 'Ithemba'
  },
  light: {
    en: 'Light', hi: 'प्रकाश', gu: 'પ્રકાશ', bn: 'আলো', ta: 'ஒளி', te: 'వెలుగు',
    kn: 'ಬೆಳಕು', ml: 'വെളിച്ചം', pa: 'ਰੋਸ਼ਨੀ', ar: 'نور', fa: 'نور', ur: 'روشنی',
    he: 'אור', ja: '光', ko: '빛', zh: '光', 'zh-TW': '光', ru: 'Свет',
    el: 'Φως', th: 'แสงสว่าง', ka: 'სინათლე', hy: 'Լույս', am: 'ብርሃን', my: 'အလင်း',
    km: 'ពន្លឺ', si: 'ආලෝකය', fr: 'Lumière', es: 'Luz', de: 'Licht', it: 'Luce',
    pt: 'Luz', vi: 'Ánh sáng', mr: 'प्रकाश', ne: 'उज्यालो', uk: 'Світло', tr: 'Işık',
    nl: 'Licht', sv: 'Ljus', no: 'Lys', da: 'Lys', fi: 'Valo', pl: 'Światło',
    cs: 'Světlo', hu: 'Fény', ro: 'Lumină', la: 'Lux', eo: 'Lumo', id: 'Cahaya',
    ms: 'Cahaya', tl: 'Liwanag', sw: 'Mwanga', zu: 'Ukukhanya', yo: 'Ìmọ́lẹ̀'
  },
  beautiful: {
    en: 'Beautiful', hi: 'सुंदर', gu: 'સુંદર', bn: 'সুন্দর', ta: 'அழகான', te: 'అందమైన',
    kn: 'ಸುಂದರ', ml: 'മനോഹരം', pa: 'ਸੁੰਦਰ', ar: 'جميل', fa: 'زیبا', ur: 'خوبصورت',
    he: 'יפה', ja: '美しい', ko: '아름다운', zh: '美丽', 'zh-TW': '美麗', ru: 'Красиво',
    el: 'Όμορφο', th: 'สวยงาม', ka: 'ლამაზი', hy: 'Գեղեցիկ', am: 'ቆንጆ', my: 'လှပသော',
    km: 'ស្រស់ស្អាត', si: 'ලස්සනයි', fr: 'Magnifique', es: 'Hermoso', de: 'Wunderschön',
    it: 'Bellissimo', pt: 'Lindo', vi: 'Đẹp', mr: 'सुंदर', ne: 'सुन्दर', uk: 'Прекрасно',
    bg: 'Красиво', tr: 'Güzel', nl: 'Prachtig', sv: 'Vacker', no: 'Vakker', da: 'Smuk',
    fi: 'Kaunis', pl: 'Piękny', cs: 'Krásný', hu: 'Gyönyörű', ro: 'Frumos', la: 'Pulchrum',
    id: 'Indah', ms: 'Cantik', tl: 'Maganda', sw: 'Nzuri', zu: 'Muhle', yo: 'Lẹ́wà'
  },
  dream: {
    en: 'Dream', hi: 'सपना', gu: 'સ્વપ્ન', bn: 'স্বপ্ন', ta: 'கனவு', te: 'కల',
    kn: 'ಕನಸು', ml: 'സ്വപ്നം', pa: 'ਸੁਪਨਾ', ar: 'حلم', fa: 'رؤیا', ur: 'خواب',
    he: 'חלום', ja: '夢', ko: '꿈', zh: '梦想', 'zh-TW': '夢想', ru: 'Мечта',
    el: 'Όνειρο', th: 'ความฝัน', ka: 'ოცნება', hy: 'Երազանք', am: 'ህልም', my: 'အိပ်မက်',
    km: 'ក្តីស្រមៃ', si: 'සිහිනය', fr: 'Rêve', es: 'Sueño', de: 'Traum', it: 'Sogno',
    pt: 'Sonho', vi: 'Giấc mơ', mr: 'स्वप्न', ne: 'सपना', uk: 'Мрія', tr: 'Rüya',
    nl: 'Droom', sv: 'Dröm', no: 'Drøm', da: 'Drøm', fi: 'Unelma', pl: 'Sen',
    cs: 'Sen', hu: 'Álom', ro: 'Vis', la: 'Somnium', id: 'Mimpi', ms: 'Mimpi',
    tl: 'Pangarap', sw: 'Ndoto', zu: 'Iphupho'
  },
  smile: {
    en: 'Smile', hi: 'मुस्कान', gu: 'સ્મિત', bn: 'হাসি', ta: 'புன்னகை', te: 'చిరునవ్వు',
    kn: 'ನಗು', ml: 'പുഞ്ചിരി', pa: 'ਮੁਸਕਾਨ', ar: 'ابتسامة', fa: 'لبخند', ur: 'مسکراہٹ',
    he: 'חיוך', ja: '笑顔', ko: '미소', zh: '微笑', 'zh-TW': '微笑', ru: 'Улыбка',
    el: 'Χαμόγελο', th: 'รอยยิ้ม', ka: 'ღიმილი', hy: 'Ժպիտ', am: 'ፈገግታ', my: 'အပြုံး',
    km: 'ស្នាមញញឹម', si: 'සිනහව', fr: 'Sourire', es: 'Sonrisa', de: 'Lächeln', it: 'Sorriso',
    pt: 'Sorriso', vi: 'Nụ cười', mr: 'हास्य', ne: 'मुस्कान', uk: 'Усмішка', tr: 'Gülümse',
    nl: 'Glimlach', sv: 'Leende', no: 'Smil', da: 'Smil', fi: 'Hymy', pl: 'Uśmiech',
    cs: 'Úsměv', hu: 'Mosoly', ro: 'Zâmbet', id: 'Senyum', ms: 'Senyuman', tl: 'Ngiti',
    sw: 'Tabasamu', zu: 'Ukumamatheka'
  }
};

// Common aliases mapping to the curated packs
const ALIASES = {
  hi: 'hello',
  hey: 'hello',
  namaste: 'hello',
  greetings: 'hello',
  'love you': 'i love you',
  ily: 'i love you',
  thanks: 'thank you',
  'thank u': 'thank you',
  dreams: 'dream',
  smiling: 'smile'
};

export function lookupPhrasebook(rawText) {
  const norm = String(rawText || '')
    .toLowerCase()
    .replace(/[.!?,;:'"“”‘’]+/g, '')
    .replace(/\s+/g, ' ')
    .trim();
  if (!norm) return null;
  const key = PACKS[norm] ? norm : ALIASES[norm];
  if (!key || !PACKS[key]) return null;
  return Object.assign({}, PACKS[key]);
}
