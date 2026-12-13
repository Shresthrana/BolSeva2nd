// Language understanding for Devanagari Hindi, Roman Hindi (Hinglish), English and regional pronunciations.
// Pipeline: clean (script-folding) -> tokenise -> collapse repeated Latin letters -> dictionary / fuzzy -> canonical tokens -> intent scoring.

// Edit this dictionary to add accents. canonical word: 'variant|variant|multi word variant'
export const DICT = {
  pm: 'pm|pee em|pi em|p m|पीएम|पी एम|प्रधानमंत्री|pradhan mantri|prime minister',
  kisan: 'kisan|kishan|kissan|kisaan|किसान|कृषक|krishak|farmer|kheti|खेती',
  pension: 'pension|painsan|pensan|penshan|paisan|painshan|पेंशन|पेन्शन|पैंशन|पेनसन|budhapa|बुढ़ापा|vridha|वृद्धावस्था|वृद्ध',
  certificate: 'certificate|certificat|sartifikat|sarthifikat|sertifikat|certifikat|sartificate|praman patra|pramaan patra|pramanpatra|प्रमाणपत्र|प्रमाण पत्र|सर्टिफिकेट|सर्टिफ़िकेट|सार्टिफिकेट|सरटिफिकेट|सर्टीफिकेट',
  income: 'income|inkam|aamdani|amdani|aay|आय|आमदनी|इनकम|इन्कम',
  residence: 'residence|residency|niwas|nivas|निवास|निवासी|domicile|रेजिडेंस|रेज़िडेंस|rehne ka|रहने का',
  status: 'status|stetas|statas|stetus|स्टेटस|स्थिति|sthiti|halat|हालत|kya hua|क्या हुआ|kahan tak|कहां तक|कहाँ तक|pahuncha|पहुंचा|progress',
  check: 'check|chek|चेक|jaanch|janch|जांच|track|ट्रैक|dekho|देखो|dekhna|देखना',
  application: 'application|aplikeshan|एप्लीकेशन|एप्लिकेशन|अप्लीकेशन',
  payment: 'payment|paisa|paise|kist|kisht|kiste|installment|instalment|bhugtan|भुगतान|किस्त|पैसा|पैसे|पेमेंट|पेमेन्ट|rupaye|रुपये|amount',
  when: 'when|kab aayegi|kab ayega|kab aayega|kab milega|kab milegi|kab aaega|kab tak|kab|कब आएगी|कब आयेगी|कब आएगा|कब आयेगा|कब मिलेगा|कब मिलेगी|कब तक|कब|how long|kitne din|कितने दिन',
  apply: 'apply|banwana|banwani|banwa|banvana|banvani|banwane|banvane|banana|banani|banane|बनवाना|बनवानी|बनवाने|बनवा|बनाना|बनानी|aavedan|avedan|आवेदन|bharna|भरना',
  complaint: 'complaint|complain|shikayat|shikayt|shikaayat|शिकायत|samasya|समस्या|problem|dikkat|दिक्कत|issue|report|रिपोर्ट',
  broken: 'broken|kharab|kharaab|खराब|band|बंद|toot|tuta|tooti|टूट|टूटा|टूटी|not working|nahi chal|नहीं चल',
  scheme: 'scheme|schemes|yojana|yojna|yojanayein|योजना|योजनाएं|योजनाओं|labh|लाभ|subsidy',
  awas: 'awas|aawas|आवास|ghar|घर|house|makan|मकान',
  sukanya: 'sukanya|सुकन्या',
  senior: 'senior|buzurg|बुजुर्ग|budhe|बूढ़े|elderly',
  woman: 'woman|women|mahila|महिला|beti|बेटी|girl|ladki|लड़की',
  register: 'register|registration|enroll|enrol|enrolment|rajistar|rajistration|रजिस्टर|रजिस्ट्रेशन|panjikaran|पंजीकरण|kaise karein|कैसे करें|kaise milega|कैसे मिलेगा|how to apply|kaise apply|process|prakriya|प्रक्रिया',
  discover: 'eligible|eligibility|patra|पात्र|पात्रता|which schemes|kaun si yojana|कौन सी योजना|kaun sa scheme|कौन सा स्कीम|mere liye yojana|मेरे लिए योजना|kisme labh|find schemes|schemes for me',
  yes: 'yes|haan|han|haa|ha|हाँ|हां|हा|जी हां|जी हाँ|ji|जी|yep|yeah|sahi|theek|thik|ठीक|सही|correct|confirm|ok|okay|bilkul|बिल्कुल|right',
  no: 'no|nahi|nahin|nhi|नहीं|नही|galat|गलत|wrong|nope|mat|मत',
  none: 'none|koi nahi|कोई नहीं|कोई नही|kuch nahi|कुछ नहीं|nothing|no landmark|koi landmark nahi',
  cancel: 'cancel|ruko|ruk jao|band karo|rehne do|chhodo|chodo|रद्द|रद|कैंसिल|रुको|रुक जाओ|बंद करो|रहने दो|छोड़ो|छोडो|stop',
  restart: 'restart|start again|start over|begin again|shuru se|phir se shuru|dobara shuru|naye sire se|naya shuru|फिर से शुरू|दोबारा शुरू|शुरू से|नए सिरे से|reset',
  help: 'help|madad|sahayata|sahayta|मदद|सहायता',
  resume: 'resume|continue|jaari|जारी|aage badho|आगे बढ़ो',
  greet: 'hello|hi|hey|helo|hallo|namaste|namaskar|pranam|नमस्ते|नमस्कार|प्रणाम|हेलो|हैलो|हलो|हाय|good morning|suprabhat|सुप्रभात|ram ram|राम राम|sat sri akal|सत श्री अकाल',
  voice: 'awaaz|aawaz|avaaz|awaz|आवाज|आवाज़|voice|sound|mic|माइक',
  hear: 'hear|hearing|sun|suna|sunai|sunayi|sunta|sunte|सुन|सुनाई|सुनो|सुनते|सुनता',
  coming: 'aa rahi|aa raha|aa rhi|aa rha|आ रही|आ रहा',
  capab: 'what can you do|what do you do|how can you help|kya kar sakte|kya kar sakta|aap kya kar|aap kya kya|आप क्या कर|क्या कर सकते|क्या कर सकता|क्या क्या कर|who are you|aap kaun|आप कौन|tum kaun',
  repeat: 'repeat|dohrao|dohraiye|doharao|दोहराओ|दोहराइए|दोहराइये|phir se bolo|dobara bolo|fir se bolo|फिर से बोलो|दोबारा बोलो|फिर से बताओ|दोबारा बताओ|say again|say that again|kya kaha|क्या कहा',
  back: 'back|go back|peeche|piche|wapas|vapas|वापस|पीछे|pichla|पिछला|previous|undo',
  thanks: 'thanks|thank you|thankyou|dhanyavad|dhanyawad|shukriya|धन्यवाद|शुक्रिया|thx',
  bye: 'bye|goodbye|alvida|अलविदा|tata',
};

const DEV = /[\u0900-\u097F]/;
export function clean(s = '', preserveDecimal = false) {
  return s.normalize('NFC').toLowerCase()
    .replace(/[०-९]/g, (d) => '०१२३४५६७८९'.indexOf(d))
    .replace(/\u093C/g, '').replace(/\u0901/g, '\u0902')               // nukta, chandrabindu
    .replace(/\u0945/g, '\u0947').replace(/\u0949/g, '\u094B')          // candra e / o
    .replace(/\u0940/g, '\u093F').replace(/\u0942/g, '\u0941')          // long ii, uu -> short
    .replace(/\u0908/g, '\u0907').replace(/\u090A/g, '\u0909')
    .replace(preserveDecimal === true ? /[!?।"'()\-:;,]|(?<!\d)\.|\.(?!\d)/g : /[.,!?।"'()\-:;]/g, ' ').replace(/\s+/g, ' ').trim();
}
const collapse = (w) => (/^[a-z]+$/.test(w) ? w.replace(/(.)\1+/g, '$1') : w);   // paanch -> panch, kharaab -> kharab
export const prep = (s) => clean(s).split(' ').filter(Boolean).map(collapse).join(' ');

const esc = (x) => x.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
const MULTI = []; const TOK = new Map();
for (const [canon, v] of Object.entries(DICT)) {
  TOK.set(collapse(canon), canon);
  for (const w of v.split('|')) { const k = prep(w); if (k.includes(' ')) MULTI.push([new RegExp(`(?<=^|\\s)${esc(k)}(?=\\s|$)`, 'g'), canon, k.length]); else if (!TOK.has(k)) TOK.set(k, canon); }
}
MULTI.sort((a, b) => b[2] - a[2]);
const FUZZY = [...TOK.keys()].filter((k) => /^[a-z]{6,}$/.test(k) && !['apply', 'register'].includes(TOK.get(k)));
function lev1(a, b) { // true when edit distance <= 1
  if (Math.abs(a.length - b.length) > 1) return false;
  let i = 0; while (i < a.length && i < b.length && a[i] === b[i]) i++;
  if (a.length === b.length) return a.slice(i + 1) === b.slice(i + 1) || (a[i] === b[i + 1] && a[i + 1] === b[i] && a.slice(i + 2) === b.slice(i + 2));
  return a.length > b.length ? a.slice(i + 1) === b.slice(i) : b.slice(i + 1) === a.slice(i);
}
function mapToken(t) {
  if (TOK.has(t)) return TOK.get(t);
  if (/^[a-z]{6,}$/.test(t)) { const f = FUZZY.find((k) => lev1(t, k)); if (f) return TOK.get(f); }
  return t;
}
export function norm(text = '') {
  let s = ' ' + prep(text) + ' ';
  for (const [re, c] of MULTI) s = s.replace(re, c);
  return s.split(' ').filter(Boolean).map(mapToken).join(' ');
}
export const tokens = (n) => new Set(n.split(' ').filter(Boolean));

const STRENGTH = {
  status: ['status', 'when', 'check', 'payment', 'pm', 'kisan', 'pension', 'application', 'certificate'],
  complaint: ['complaint', 'broken'],
  apply: ['apply', 'certificate', 'income', 'residence', 'application'],
  register: ['register', 'pm', 'kisan', 'pension', 'scheme', 'awas', 'sukanya'],
  discover: ['discover', 'scheme', 'senior', 'woman'],
  schemes: ['scheme', 'pension', 'kisan', 'awas', 'sukanya', 'pm'],
};
// Returns { intent, strength } where strength = number of distinct supporting words (>=2 means a confident request).
export function detectIntent(n) {
  const t = tokens(n), h = (k) => t.has(k);
  let intent = null;
  if (h('status') || h('when') || (h('payment') && !h('apply')) || ((h('pension') || h('kisan') || h('pm')) && h('no') && !h('apply')) || (h('check') && (h('payment') || h('application') || h('kisan') || h('pension') || h('pm')))) intent = 'status';
  else if (h('discover')) intent = 'discover';
  else if ((h('register') || h('apply')) && !h('certificate') && (h('kisan') || h('pension') || h('awas') || h('sukanya'))) intent = 'register';
  else if (h('complaint') || (h('broken') && !h('apply')) || (h('water') && (h('no') || h('broken')))) intent = 'complaint';
  else if (h('apply') || h('certificate')) intent = 'apply';
  else if (h('scheme') || h('pension') || h('kisan') || h('awas') || h('sukanya')) intent = 'schemes';
  if (!intent) return null;
  return { intent, strength: STRENGTH[intent].filter(h).length };
}
export function smalltalk(n) {
  const t = tokens(n), c = (k) => t.has(k), len = n.split(' ').length;
  if (c('capab')) return 'capab';
  if ((c('voice') && (c('hear') || c('coming'))) || (c('hear') && len <= 6) || (c('voice') && len <= 3)) return 'hearme';
  if (c('greet') && len <= 4) return 'greet';
  if (c('help')) return 'help';
  if (c('thanks')) return 'thanks';
  if (c('bye') && len <= 3) return 'bye';
  return null;
}
export function parseYesNo(n) {
  const t = tokens(n);
  if (t.has('no') || t.has('cancel')) return 'no';
  return t.has('yes') ? 'yes' : null;
}
export function matchScheme(n) {
  const t = tokens(n);
  if (t.has('kisan')) return 'pmkisan';
  return ['pension', 'awas', 'sukanya'].find((k) => t.has(k)) || null;
}
export function pickGroup(n) {
  const t = tokens(n);
  return t.has('kisan') ? 'farmer' : t.has('senior') || t.has('pension') ? 'senior' : t.has('woman') || t.has('sukanya') ? 'woman' : t.has('awas') ? 'house' : null;
}
export const pickService = (n) => (tokens(n).has('income') ? 'INC' : tokens(n).has('residence') ? 'RES' : null);
export const pickCategory = () => null;

// ---- Reference numbers: "PM12345", "P M one two three four five", "पी एम एक दो तीन चार पांच", "double one" ----
const mk = (o) => Object.fromEntries(Object.entries(o).map(([k, v]) => [prep(k), v]));
const DIGITS = mk({ zero: 0, shunya: 0, jero: 0, शून्य: 0, जीरो: 0, ek: 1, one: 1, एक: 1, do: 2, two: 2, दो: 2, teen: 3, three: 3, तीन: 3, char: 4, four: 4, चार: 4, panch: 5, paanch: 5, paach: 5, five: 5, पांच: 5, पाच: 5, chhe: 6, che: 6, chah: 6, chhah: 6, six: 6, छह: 6, छः: 6, छे: 6, छ: 6, saat: 7, seven: 7, सात: 7, aath: 8, eight: 8, आठ: 8, nau: 9, nine: 9, नौ: 9, नो: 9 });
const LETTERS = mk({ pee: 'p', pi: 'p', पी: 'p', em: 'm', एम: 'm', ai: 'i', आई: 'i', en: 'n', एन: 'n', see: 'c', si: 'c', cee: 'c', सी: 'c', ee: 'e', ई: 'e', ar: 'r', आर: 'r', पीएम: 'pm', pm: 'pm' });
const REPEAT = mk({ double: 2, dabal: 2, डबल: 2, दबल: 2, triple: 3, ट्रिपल: 3 });
const FILLER = new Set(['mera', 'meri', 'mere', 'number', 'nambar', 'नंबर', 'मेरा', 'मेरी', 'है', 'हैं', 'hai', 'hain', 'reference', 'ref', 'रेफरेंस', 'application', 'ka', 'ki', 'my', 'is', 'the', 'its', 'it', 'sahi', 'haan', 'yes', 'no', 'please', 'ji', 'का', 'की', 'एप्लिकेशन'].map(prep));
export function extractRef(alts, strict = false) {
  for (const raw of alts) {
    const words = prep(raw).split(' ');
    const thousand = words.findIndex((w) => ['thousand','hazaar','hazar','हजार','हज़ार'].includes(w));
    if (!strict && thousand > 0 && Object.hasOwn(DIGITS, words[thousand - 1])) {
      const remainder = words.slice(thousand + 1).find((word, i) => i < 2 && Object.hasOwn(DIGITS, word));
      return String(DIGITS[words[thousand - 1]] * 1000 + (DIGITS[remainder] || 0));
    }
    const toks = words.filter((w) => w && !FILLER.has(w));
    let out = '', rep = 1;
    for (const w of toks) {
      if (w in REPEAT) { rep = REPEAT[w]; continue; }
      const piece = w in DIGITS ? String(DIGITS[w]) : w in LETTERS ? LETTERS[w] : w;
      out += piece.repeat(rep); rep = 1;
    }
    const b = out.match(/bol(doc|job|svc|sch|cmp)(\d{3,6})/);
    if (b) return `BOL-${b[1].toUpperCase()}-${b[2]}`;
    const m = out.match(/(pm|pen|inc|res|cmp)(\d{3,6})/);
    if (m) return (m[1] + m[2]).toUpperCase();
    if (!strict) { const d = out.match(/(\d{3,6})/); if (d) return d[1]; }
  }
  return null;
}

// ---- Free-text fields ----
const fillerSet = (w) => new Set(w.split(' ').map((x) => clean(x)));
const NAME_FILL = fillerSet('mera meri mere naam name my is main mai mein hoon hun hu hai hain i am ji mujhe kehte kahte log bulate मेरा मेरी मेरे नाम मैं मै हूं हूँ है जी मुझे कहते बुलाते लोग');
const PLACE_FILL = fillerSet('mera meri hamara hamare main hum mein me se hoon hun hu rehta rehti rehte hai city shahar gaon village locality mohalla state district zila jila my is in from near paas ke ka ki area ilaka ilake मेरा मेरी हमारा हमारे मैं हम में से हूं हूँ रहता रहती रहते है शहर गांव गाँव मोहल्ला इलाका राज्य स्टेट जिला ज़िला पास के का की सिटी जिले');
const titleCase = (s) => s.split(' ').map((w) => (/[a-z]/.test(w) ? w[0].toUpperCase() + w.slice(1) : w)).join(' ');
const onlyYesNo = (raw) => { const t = norm(raw).split(' '); return t.every((x) => ['yes', 'no', 'resume', 'cancel', 'help', 'back', 'repeat', 'greet'].includes(x)); };
const strip = (raw, set) => clean(raw).split(' ').filter((w) => w && !set.has(w)).join(' ');
export function parseName(raw) {
  if (onlyYesNo(raw)) return null;
  const answer = raw.trim().replace(/^(?:i['’]m|this is|call me|people call me)\s+/iu, '');
  if (/\b(?:calls? me|known as|go by|turned|earn|works? as|live in|years? old|looking for)\b/iu.test(answer)) return null;
  const s = answer.replace(/[,.।!?]+$/u, '').split(/\s+/).filter((word) => !NAME_FILL.has(clean(word))).join(' ');
  return s.length >= 2 && /\p{L}/u.test(s) && !/\p{Nd}/u.test(s) ? s : null;
}
export function parsePlace(raw, n = norm(raw), allowNone = false) {
  if (allowNone && (tokens(n).has('none') || tokens(n).has('no'))) return 'Koi landmark nahi';
  if (onlyYesNo(raw)) return null;
  const s = strip(raw, PLACE_FILL);
  return s.length >= 2 ? titleCase(s) : null;
}
const mkRaw = (o) => Object.fromEntries(Object.entries(o).map(([k, v]) => [clean(k), v]));   // number words keep exact spelling (teen=3 vs tees=30 vs teis=23)
const WORDNUM = mkRaw({ ek: 1, one: 1, एक: 1, do: 2, two: 2, दो: 2, teen: 3, three: 3, तीन: 3, char: 4, four: 4, चार: 4, panch: 5, paanch: 5, five: 5, पांच: 5, chhe: 6, six: 6, छह: 6, saat: 7, seven: 7, सात: 7, aath: 8, eight: 8, आठ: 8, nau: 9, nine: 9, नौ: 9, das: 10, ten: 10, दस: 10, bees: 20, twenty: 20, thirty: 30, forty: 40, fifty: 50, sixty: 60, seventy: 70, eighty: 80, ninety: 90, बीस: 20, tees: 30, तीस: 30, ikkis: 21, इक्कीस: 21, baais: 22, बाईस: 22, teis: 23, तेईस: 23, chaubis: 24, चौबीस: 24, pachchis: 25, पच्चीस: 25, chhabbis: 26, sattais: 27, atthais: 28, pachis: 25, pachees: 25, chhabis: 26, unatis: 29, chalis: 40, चालीस: 40, pachas: 50, पचास: 50, saath: 60, साठ: 60, sattar: 70, सत्तर: 70, assi: 80, अस्सी: 80, nabbe: 90, नब्बे: 90, dedh: 1.5, डेढ: 1.5, dhai: 2.5, ढाई: 2.5 });
const LAKH = new Set(['lakh', 'lac', 'lak', 'laakh', 'लाख'].map(clean)), THOU = new Set(['hazaar', 'hazar', 'hajar', 'thousand', 'हजार', 'k'].map(clean));
export function parseIncome(raw) {
  if (/(?:^|\s)[-−]\s*[0-9०-९]/u.test(raw)) return null;
  const w = clean(raw.replace(/(\d),(?=\d)/g, '$1').replace(/[₹]|rs\.?|rupees?|rupaye|रुपये/gi, ' '), true).split(' ').filter(Boolean);
  const i = w.findIndex((x) => /^\d+(\.\d+)?$/.test(x) || x in WORDNUM);
  if (i < 0) return null;
  let v = /^\d/.test(w[i]) ? parseFloat(w[i]) : WORDNUM[w[i]];
  const next = WORDNUM[w[i + 1]];
  const hasUnits = v >= 20 && v <= 90 && v % 10 === 0 && next >= 1 && next <= 9;
  if (hasUnits) v += next;
  const u = w[i + (hasUnits ? 2 : 1)] || '';
  if (LAKH.has(u)) v *= 100000; else if (THOU.has(u)) v *= 1000;
  return v > 0 ? Math.round(v) : null;
}

// Reply language: 'hi' = Devanagari Hindi, 'hl' = Roman Hindi (Hinglish), 'en' = English. Short answers keep the previous language.
const ROMAN_HI = /\b(hai|hain|mera|meri|mujhe|karo|kab|aayegi|banwana|kharab|batayein|batao|haan|nahi|hamare|karna|kya|aap|main|hum|ka|ki|ko|ke|mein|se|chahiye|bataiye|boliye)\b/i;
const EN_WORDS = /\b(the|my|me|is|to|can|you|what|check|i|need|want|when|will|please|how|help|tell|about|do|does|where|apply|for|of|and)\b/i;
export function detectLang(raw, prev = 'hl') {
  if (DEV.test(raw)) return 'hi';
  if (ROMAN_HI.test(raw)) return 'hl';
  const words = raw.trim().split(/\s+/);
  return words.length >= 3 && /^[\x00-\x7F]+$/.test(raw) && EN_WORDS.test(raw) ? 'en' : prev;
}
