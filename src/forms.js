// Schema-driven voice-to-form engine. New services are added by adding an entry to SERVICES (fields + keywords + portal).
import { prep, parseIncome, parseName } from './nlu.js';
import { createRequest, updateRequest, findRequest, listRequests, hasSensitive, stripSensitive } from './apps.js';
import { SCHEMES } from './data.js';
import { JOBS, SCHEME_GUIDANCE, SCHEME_PORTAL, RULES, OCC, searchJobs, jobEligibility, qualLevelOf, GRADUATION_NAMES, GRADUATE_QUALIFICATION, POSTGRADUATE_QUALIFICATION } from './catalog.js';
import { statedNumericAge } from './semantic.js';
const ALL = SCHEMES;

export const PORTALS = { uidai: 'https://uidai.gov.in/', upsc: 'https://upsc.gov.in/', state: 'https://web.umang.gov.in/', licence: 'https://parivahan.gov.in/', emergency: 'https://112.gov.in/' };
const STATE_NAMES = { haryana: 'Haryana', हरियाणा: 'Haryana', punjab: 'Punjab', पंजाब: 'Punjab', delhi: 'Delhi', दिल्ली: 'Delhi', rajasthan: 'Rajasthan', राजस्थान: 'Rajasthan', 'uttar pradesh': 'Uttar Pradesh', 'उत्तर प्रदेश': 'Uttar Pradesh', bihar: 'Bihar', बिहार: 'Bihar', maharashtra: 'Maharashtra', महाराष्ट्र: 'Maharashtra', gujarat: 'Gujarat', गुजरात: 'Gujarat', 'madhya pradesh': 'Madhya Pradesh' };
Object.assign(STATE_NAMES, { karnataka: 'Karnataka', कर्नाटक: 'Karnataka' });
const CITY_STATE = { gurgaon: 'Haryana', gurugram: 'Haryana', hisar: 'Haryana', karnal: 'Haryana', panipat: 'Haryana', ludhiana: 'Punjab', jaipur: 'Rajasthan', lucknow: 'Uttar Pradesh', patna: 'Bihar', pune: 'Maharashtra', bangalore: 'Karnataka', bengaluru: 'Karnataka', बेंगलुरु: 'Karnataka' };
const QUALS = [[/b\.?\s?tech|b\.?\s?e\b|बी\.?\s?टेक/i, 'B.Tech'], [/b\.?\s?sc|bsc/i, 'B.Sc'], [/\bb\.?\s?a\b/i, 'B.A.'], [/b\.?\s?com/i, 'B.Com'], [POSTGRADUATE_QUALIFICATION, 'Post-graduate'], [GRADUATE_QUALIFICATION, 'Graduate'], [/12th|बारहवीं|twelfth/i, '12th pass'], [/10th|दसवीं|tenth/i, '10th pass']];
const STREAMS = [[/computer science|cse|कंप्यूटर साइंस/i, 'Computer Science'], [/mechanical/i, 'Mechanical'], [/civil/i, 'Civil'], [/electrical/i, 'Electrical'], [/commerce/i, 'Commerce'], [/arts/i, 'Arts']];
const stateOf = (t) => { const p = prep(t); for (const [k, v] of Object.entries(STATE_NAMES)) if (hasKw(p, [k])) return v; return null; };

// Speech transcripts can omit punctuation between labeled details.
const PERCENTAGE_FIELDS = {
  class10Percentage: /^(?:(?:class\s+|कक्षा\s+)?(?:10(?:th|वीं|वी)?|१०(?:वीं|वी)?|दसवीं|दसवी|tenth))$/iu,
  class12Percentage: /^(?:(?:class\s+|कक्षा\s+)?(?:12(?:th|वीं|वी)?|१२(?:वीं|वी)?|बारहवीं|बारहवी|twelfth))$/iu,
  graduationPercentage: new RegExp('^(?:' + GRADUATION_NAMES + ')$', 'iu'),
};
const PERCENT_WORD = 'percentage|percent|प्रतिशत|परसेंटेज|पर्सेंटेज|परसेंट|पर्सेंट|फ़ीसदी|फीसदी';
const MARKS_WORD = 'marks?|मार्क्स|मार्क|प्राप्तांक|अंक';
const PERCENTAGE_UNIT = String.raw`(?:${PERCENT_WORD})(?:\s+(?:${MARKS_WORD}))?|(?:${MARKS_WORD})(?:\s+(?:(?:का|की|के)\s+)?(?:${PERCENT_WORD}))?`;
const PERCENTAGE_PREFIX = String.raw`(?:(?:में|mein|me)\s+)?(?:(?:i(?:\s+have)?\s+(?:got|scored|received)|my|मेरे को|मुझे|मेरे|मेरा|मेरी|mere ko|mujhe|mere|mera|meri)\s+)?(?:(?:${PERCENTAGE_UNIT})(?=\s|[:=])\s*[:=]?\s*)?(?:(?:is|are|was|were|हैं|है|थे|hain|hai|the)\s+)?`;
const EDUCATION_LEVELS = Object.values(PERCENTAGE_FIELDS).map((re) => re.source.slice(1, -1)).join('|');
const PERCENTAGE_LABEL = String.raw`(?:${EDUCATION_LEVELS})(?:\s+(?:(?:का|की|के|ka|ki|ke)\s+)?(?:${PERCENTAGE_UNIT})(?=\s|[:=])|(?=\s+${PERCENTAGE_PREFIX}[+-]?\p{Nd}))`;
const PERCENTAGE_LABEL_SUFFIX = new RegExp(String.raw`\s+(?:(?:का|की|के|ka|ki|ke)\s+)?(?:${PERCENTAGE_UNIT})$`, 'iu');
const SPOKEN_PERCENTAGE = new RegExp(
  String.raw`^${PERCENTAGE_PREFIX}(\d+(?:\.\d+)?)\s*%?(?:\s*(?:${PERCENTAGE_UNIT}))?(?:\s+(?:मिले|मिला|मिली|mile|mila|mili|प्राप्त हुए|प्राप्त हुआ)(?:\s+(?:हैं|है|थे|hain|hai|the))?)?$`,
  'iu',
);
const scoreField = (label) => {
  const level = label.replace(PERCENTAGE_LABEL_SUFFIX, '');
  return Object.keys(PERCENTAGE_FIELDS).find((key) => PERCENTAGE_FIELDS[key].test(level));
};
const validPercentage = (value) => value === 'Not applicable' || (typeof value === 'number' && value >= 0 && value <= 100);
function parsePercentage(raw) {
  const text = raw.trim().replace(/[०-९]/g, (digit) => '०१२३४५६७८९'.indexOf(digit))
    .replace(/^[\s:=]+|[\s,.।!?]+$/gu, '');
  if (/^(?:(?:is|hai|है)\s+)?(?:n\/a|na|not applicable|not completed|लागू नहीं|पूरी नहीं की|नहीं किया|नहीं की|nahi kiya)$/iu.test(text)) return 'Not applicable';
  const number = text.match(SPOKEN_PERCENTAGE);
  return number && validPercentage(Number(number[1])) ? Number(number[1]) : undefined;
}
const DETAIL_START = new RegExp(String.raw`(?:^|[\s,।;.!?])(?:(?:मेरा|मेरी|मेरे|mera|meri|mere|my)\s+)?(${PERCENTAGE_LABEL}|new address|naya address|नया पता|नया address|new name|naya naam|नया नाम|name|naam|नाम|occupation|profession|vyavsaay|vyavsay|व्यवसाय|पेशा|रोज़गार|रोजगार|age|umar|उम्र|आयु|qualification|yogyata|योग्यता|address|pata|पता|(?:(?:annual|family|saalana|सालाना|पारिवारिक)\s+)*(?:income|aamdani|आमदनी|आय|कमाई)|state|rajya|राज्य|incident location|ghatna ki jagah|घटना की जगह|घटनास्थल|incident description|ghatna ka vivaran|घटना का विवरण|क्या हुआ|kya hua|what happened|incident date|ghatna ki tareekh|घटना की तारीख़?|evidence|सबूत|persons involved|शामिल लोग|correction|district|zila|jila|ज़िला|जिला|preferred post|preferred service|पसंदीदा पद|witness|गवाह|accused|आरोपी)(?:\s*[:=]\s*|\s+)`, 'giu');
const DETAIL_FIELDS = {
  address: /^(address|pata|पता)$/i,
  newAddress: /^(new address|naya address|नया पता|नया address)$/i,
  qualification: /^(qualification|yogyata|योग्यता)$/i,
  incidentLocation: /^(incident location|ghatna ki jagah|घटना की जगह|घटनास्थल)$/i,
  incidentDescription: /^(incident description|ghatna ka vivaran|घटना का विवरण|क्या हुआ|kya hua|what happened)$/i,
  correction: /^correction$/i,
};
function detailClauses(text) {
  const starts = [...text.matchAll(DETAIL_START)];
  return starts.map((start, index) => {
    const value = text.slice(start.index + start[0].length, starts[index + 1]?.index)
      .replace(/^[\s:=]+|^(?:is|है|hai)\s+/i, '')
      .replace(/[\s,।;.!?]+$/u, '')
      .replace(/\s+(?:और|aur|and)$/i, '')
      .replace(/\s+(?:है|हैं|hai|hoon)$/i, '').trim();
    return [start[1], value];
  });
}

function unlistedOccupation(text, allowBare = false) {
  const stated = detailClauses(text).find(([label]) => /^(?:occupation|profession|vyavsaay|vyavsay|व्यवसाय|पेशा|रोज़?गार)$/i.test(label))?.[1];
  const identity = text.match(/(?:^|[\s,.।])(?:मैं|main|mai)\s+(?:एक\s+|ek\s+)?([^,.।]+?)\s+(?:हूँ|हूं|हू|hoon|hun)(?=\s|[,.।!?]|$)/iu)
    || text.match(/\b(?:i am|i['’]m)\s+(?:an?\s+)?([^,.!?]+?)(?=\s+(?:and|which|what|am i|can i)\b|[,.!?]|$)/i);
  const role = stated || identity?.[1] || (allowBare ? text.trim() : '');
  return /^[\p{L}\p{M}]+(?:[\s-]+[\p{L}\p{M}]+){0,4}$/u.test(role)
    && !hasKw(prep(role), ['किस', 'क्या', 'कौन', 'नहीं पता', 'pata nahi', 'not sure', 'do not know', 'unknown', 'हाँ', 'नहीं', 'yes', 'no', 'पुरुष', 'महिला', 'मर्द', 'male', 'female', 'mard']);
}

const AGE_TOKEN = String.raw`((?:(?:twenty|thirty|forty|fifty|sixty|seventy|eighty|ninety)[ -])?[^\s,]+)`;
const LABELED_AGE = new RegExp(String.raw`(?<![a-z])(?:aged?|umar|उम्र|आयु)(?![a-z])\s*[:=]?\s*(?:(?:is|hai|है)\s+)?${AGE_TOKEN}`, 'iu');
const AGE_IN_YEARS = new RegExp(String.raw`(?:^|\s)${AGE_TOKEN}\s+(?:saal|sal|साल|years?|वर्ष)(?=\s|[.।,;!?]|$)`, 'iu');

function nameClause(raw) {
  const text = raw.replace(/^(?:is|hai|है)(?:\s*[:=]\s*|\s+)/iu, '')
    .split(/[,।;!?\r\n]|\s+(?:is|hai|है|hoon|hun|and|aur|और|main|मैं)(?=\s|[,.।;!?]|$)/iu)[0].trim();
  for (const stop of text.matchAll(/\.(?=\s|$)/gu)) {
    const prefix = text.slice(0, stop.index + 1);
    if (!/(?:^|\s)(?:\p{L}|mr|mrs|ms|dr)\.$/iu.test(prefix)) return prefix.slice(0, -1).trim();
  }
  return text;
}

// Pulls every field it can out of one sentence. Never guesses: a field is only returned if the sentence says it.
export function extract(raw) {
  const text = stripSensitive(raw), f = {};
  const clauses = detailClauses(text);
  const nameIndex = clauses.findIndex(([label]) => /^(?:name|naam|नाम)$/i.test(label));
  const named = nameIndex >= 0 ? nameClause(clauses[nameIndex][1]) : undefined;
  // In a batch, speech recognition can omit the age label between the name and state or income.
  const nextLabel = clauses[nameIndex + 1]?.[0] || '';
  const compact = /^(?:state|rajya|राज्य)$|(?:income|aamdani|आमदनी|आय|कमाई)$/i.test(nextLabel)
    ? named?.match(/^(.+[\p{L}\p{M}.])\s+([0-9०-९]{1,3})$/u) : null;
  const name = compact?.[1] ?? named;
  if (name && !/\b(change|karo|karwana|karna|karwani|badlo|badalna|badal|update|sudhar|correction|correct|banwana|badalwana)\b|बदल|करवाना|करना|सुधार/i.test(name)) { const v = name.trim().replace(/\.$/, ''); if (valid.name(v)) f.name = v; }
  const ag = text.match(LABELED_AGE) || text.match(AGE_IN_YEARS);
  const ageToken = ag?.[1] ?? compact?.[2];
  if (ageToken) {
    const age = parseAge(ageToken);
    if (age != null) f.age = age;
  }
  const income = clauses.filter(([label]) => /(?:income|aamdani|आमदनी|आय|कमाई)$/i.test(label)).map(([, value]) => parseIncome(value)).find((value) => value > 0);
  if (income) f.annualIncome = income;
  const live = text.match(/(?:main|mai|मैं|i live in)\s+(.+?)\s+(?:mein|me|में|rehta|rehti|रहता|रहती)/i) || text.match(/^(?!.*\b(?:naam|name|income|age)\b)(.+?)\s+(?:mein|me|में)\s+(?:rehta|rehti|rehte|रहता|रहती|रहते)/i);
  if (live) { const place = live[1].replace(/,/g, ' ').trim(); const st = stateOf(place); const rest = place.split(/\s+/).filter((w) => !stateOf(w)).join(' '); if (rest) { f.address = rest; f.city = rest.split(/\s+/).pop(); } if (st) f.state = st; }
  const nn = text.match(/(?:naya naam|new name|नया नाम)\s+(.+?)(?:\s+(?:hai|है))?\s*$/i); if (nn) f.newName = nn[1].replace(/[.,।]$/, '').trim();
  const ph = text.match(/(?<!\d)([6-9]\d{9})(?!\d)/); if (ph) f.newMobile = ph[1];
  const dm = text.match(/(?<!\d)(?:\d{4}-\d{2}-\d{2}|\d{1,2}[\/.-]\d{1,2}[\/.-]\d{4})(?!\d)/); if (dm) f.newDob = extractDate(dm[0]);
  { const pp = prep(text); for (const [k, kws] of Object.entries(OCC)) if (hasKw(pp, kws)) { f.occupation = k; break; }
    if (hasKw(pp, ['female', 'mahila', 'woman', 'ladki', 'aurat', 'महिला', 'औरत', 'लड़की'])) f.gender = 'female'; else if (hasKw(pp, ['male', 'purush', 'aadmi', 'ladka', 'mard', 'मर्द', 'पुरुष', 'आदमी', 'लड़का'])) f.gender = 'male';
    if (hasKw(pp, ['zameen nahi', 'khet nahi', 'no land', 'bhumihin', 'जमीन नहीं', 'भूमिहीन'])) f.landOwner = false; else if (hasKw(pp, ['khet hai', 'zameen hai', 'own land', 'जमीन है', 'खेत है', 'land hai'])) f.landOwner = true; }
  const dt = extractDate(text); if (dt) f.incidentDate = dt;
  for (const [label, value] of clauses) {
    const score = scoreField(label);
    if (score) {
      const percentage = parsePercentage(value);
      if (percentage != null) f[score] = percentage;
      continue;
    }
    const field = Object.keys(DETAIL_FIELDS).find((key) => DETAIL_FIELDS[key].test(label));
    if (field && value && !/^(?:change|badal|बदल|karwana|करवाना)\b/i.test(value)) f[field] = value;
  }
  const stated = clauses.find(([label]) => /^(state|rajya|राज्य)$/i.test(label))?.[1];
  const st = (stated && (stateOf(stated) || stated)) || f.state || stateOf(text); if (st) f.state = st;
  if (!f.state && f.address) {
    const city = Object.keys(CITY_STATE).find((name) => hasKw(prep(f.address), [name]));
    if (city) { f.state = CITY_STATE[city]; f.stateInferred = true; }
  }
  if (!f.state && f.city && CITY_STATE[f.city.toLowerCase()]) { f.state = CITY_STATE[f.city.toLowerCase()]; f.stateInferred = true; }
  const education = f.qualification || text.replace(DETAIL_START, (match, label) => scoreField(label) ? ' ' : match);
  for (const [re, label] of STREAMS) if (re.test(education)) { f.stream = label; break; }
  for (const [re, label] of QUALS) if (re.test(education)) { f.qualification = f.stream ? `${label} ${f.stream}` : label; break; }
  const district = clauses.find(([label]) => /^(district|zila|jila|जिला|ज़िला)$/i.test(label));
  if (district?.[1]) f.district = district[1];
  const post = clauses.find(([label]) => /^(preferred post|preferred service|पसंदीदा पद)$/i.test(label));
  const civil = text.match(/\b(IAS|IPS|IFS)\s+(?:officer|banna|role)|(?:आईएएस|आईपीएस|आईएफएस)(?=\s|$)/i);
  const role = text.match(/\b(?:station master|goods guard|track maintainer|probationary officer|junior associate|sub[ -]inspector|constable|agniveer|tradesman)\b/i);
  if (post?.[1] || civil || role) f.preferredPost = post?.[1] || (civil && (civil[1] || civil[0]).toUpperCase()) || role[0];
  const near = text.match(/(?:\bbaje\s+|बजे\s+|\b(?:am|pm)\s+)([^,.।]+?\s+(?:ke paas|के पास|mein|में))(?=\s|[,.।]|$)/i)
    || text.match(/\b(?:near|outside|at)\s+((?!\d)[^,.।]+?)(?=\s+(?:at\s+\d|when|while|yesterday|today|last night|two people|someone)|[,.।]|$)/i)
    || text.match(/(?:^|[\s,.।])(?:आज|कल|परसों|aaj|kal|parso|[0-9०-९]{4}\s+(?:को|ko))\s+(?:(?:सुबह|दोपहर|शाम|रात|subah|dopahar|shaam|raat)\s+)?([^,.।]+?)\s+(?:में|पर|के पास|mein|par|ke paas)(?=\s|[,.।]|$)/i);
  if (!f.incidentLocation && near) f.incidentLocation = near[1].trim();
  return f;
}

export const POLICE = [
  { id: 'theft', title: 'Theft', titleHi: 'चोरी', kw: ['theft', 'थेफ्ट', 'थैफ्ट', 'stolen', 'chori', 'चोरी', 'dacoity', 'dakaiti', 'डकैती'] },
  { id: 'harassment', title: 'Harassment', titleHi: 'उत्पीड़न', kw: ['harassment', 'हैरसमेंट', 'हैरैसमेंट', 'हरासमेंट', 'हैरासमेंट', 'harass', 'harassed', 'harassing', 'pareshan', 'chhed', 'chhedchhad', 'उत्पीड़', 'उत्पीड़न', 'उत्पीड़ित', 'परेशान', 'छेड़छाड़', 'छेड़ छाड़'] },
  { id: 'attack', title: 'Attack', titleHi: 'हमला', high: true, kw: ['attack', 'अटैक', 'अटेक', 'attacked', 'hamla', 'hamle', 'हमला', 'हमले', 'आक्रमण'] },
  { id: 'assault', title: 'Assault', titleHi: 'मारपीट', high: true, kw: ['assault', 'असॉल्ट', 'असाल्ट', 'maarpeet', 'marpit', 'मारपीट', 'मार पीट', 'maara', 'मारा'] },
];
const hasKw = (p, kws) => kws.some((k) => new RegExp('(?<=^|\\s)' + prep(k) + '(?=\\s|$)').test(p));
const complaintMatches = (raw) => POLICE.filter((c) => hasKw(prep(raw), c.kw));
export const classifyPolice = (raw) => complaintMatches(raw)[0] || null;
const complaintNarrative = (raw) => classifyPolice(raw) && /(?:\b(?:stolen|attacked|assaulted|harassed|harassing|ki|kiya|huyi|hui|hua|gaya|gayi)\b|हुआ|हुई|गया|गई|किया|की गई|किया गया|चुरा लिया|छीन लिया|मारा)/i.test(raw) ? stripSensitive(raw).trim() : undefined;
export const isEmergency = (raw) => hasKw(prep(raw), ['bachao', 'बचाओ', 'emergency', 'इमरजेंसी', '112', 'jaan ka khatra', 'जान का खतरा', 'abhi maar rahe']);
const REL = { aaj: 0, today: 0, आज: 0, kal: -1, yesterday: -1, कल: -1, parso: -2, परसों: -2 };
const MONTHS = [
  'january|jan|जनवरी', 'february|feb|फरवरी|फ़रवरी', 'march|mar|मार्च',
  'april|apr|अप्रैल', 'may|मई', 'june|jun|जून', 'july|jul|जुलाई',
  'august|aug|अगस्त', 'september|sep|sept|सितंबर|सितम्बर',
  'october|oct|अक्टूबर', 'november|nov|नवंबर|नवम्बर', 'december|dec|दिसंबर|दिसम्बर',
];
const MONTH_NAME = `(${MONTHS.join('|')})`;
const SPOKEN_DAY = '(\\d{1,2})(?:st|nd|rd|th)?';
const DAY_FIRST_DATE = new RegExp(`(?<!\\d)${SPOKEN_DAY}\\s+(?:of\\s+)?${MONTH_NAME}\\.?,?\\s+(\\d{4})(?!\\d)`, 'iu');
const MONTH_FIRST_DATE = new RegExp(`(?<!\\p{L})${MONTH_NAME}\\.?\\s+${SPOKEN_DAY},?\\s+(\\d{4})(?!\\d)`, 'iu');
function isCalendarDate(value) {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(value)) return false;
  const date = new Date(value);
  return !Number.isNaN(date.getTime()) && date.toISOString().slice(0, 10) === value;
}
export function extractDate(t, now = new Date()) {
  const text = t.normalize('NFC').replace(/[०-९]/g, (digit) => String('०१२३४५६७८९'.indexOf(digit)));
  const isoDate = text.match(/(?<!\d)\d{4}-\d{2}-\d{2}(?!\d)/)?.[0];
  if (isoDate) return isCalendarDate(isoDate) ? isoDate : null;
  const numeric = text.match(/(?<!\d)(\d{1,2})(?:\s*[/.-]\s*|\s+)(\d{1,2})(?:\s*[/.-]\s*|\s+)(\d{4})(?!\d)/);
  const dayFirst = numeric || text.match(DAY_FIRST_DATE);
  const monthFirst = dayFirst ? null : text.match(MONTH_FIRST_DATE);
  if (dayFirst || monthFirst) {
    const [day, month, year] = dayFirst ? dayFirst.slice(1) : [monthFirst[2], monthFirst[1], monthFirst[3]];
    const monthNumber = numeric ? Number(month) : MONTHS.findIndex((names) => names.split('|').includes(month.toLowerCase())) + 1;
    const iso = `${year}-${String(monthNumber).padStart(2, '0')}-${day.padStart(2, '0')}`;
    return isCalendarDate(iso) ? iso : null;
  }
  const p = prep(t);
  for (const [w, d] of Object.entries(REL)) if (hasKw(p, [w])) { const x = new Date(now); x.setDate(x.getDate() + d); return [x.getFullYear(), String(x.getMonth() + 1).padStart(2, '0'), String(x.getDate()).padStart(2, '0')].join('-'); }
  return null;
}
const ACT_TITLE = { renewal: 'Renew driving licence', correction: 'Certificate correction', new: 'Apply for a new one', update_name: 'Update name', update_address: 'Update address', update_mobile: 'Update mobile number', correct_dob: 'Correct date of birth', lost: 'Lost / replacement', docs: 'Required documents', steps: 'Step-by-step procedure', eligibility: 'Eligibility', portal: 'Open official portal', status: 'Check status' };
const CERT = ['new', 'correction', 'docs', 'steps', 'eligibility', 'status', 'portal'];
export const DOCS = {
  aadhaar: { title: 'Aadhaar card', kw: ['aadhaar', 'aadhar', 'adhar', 'आधार'], portal: PORTALS.uidai, actions: ['update_name', 'update_address', 'update_mobile', 'correct_dob', 'lost', 'new', 'docs', 'steps', 'eligibility', 'status', 'portal'], need: 'Proof of identity and proof of address from the list accepted by UIDAI. Mobile number, photo and biometric changes need a visit to an Aadhaar Seva Kendra.', elig: 'Every resident can enrol. Update limits (for example for name and date of birth) apply — check UIDAI.' },
  licence: { title: 'Driving licence', kw: ['driving licence', 'driving license', 'licence', 'license', 'लाइसेंस'], portal: PORTALS.licence, actions: ['new', 'renewal', 'update_address', 'docs', 'steps', 'eligibility', 'status', 'portal'], need: 'Age proof, address proof, passport-size photo, medical certificate where required, and learner licence details.', elig: 'Minimum age depends on the vehicle class (for example 18 for a light motor vehicle).' },
  residence: { title: 'Residence Certificate', kw: ['residence certificate', 'resident certificate', 'domicile certificate', 'niwas praman', 'निवास प्रमाण', 'रेजिडेंस सर्टिफिकेट'], portal: PORTALS.state, actions: CERT, need: 'Identity and address proof, plus evidence of residence as required by your state.', elig: 'Your state determines the residence period and supporting evidence.' },
  income: { title: 'Income Certificate', kw: ['income certificate', 'aay praman', 'आय प्रमाण', 'इनकम सर्टिफिकेट'], portal: PORTALS.state, actions: CERT, need: 'Identity, address and income evidence as required by your state.', elig: 'Check the issuing authority in your state for income and residence evidence.' },
};
const FORM_FIELDS = { renewal: ['name', 'state'], correction: ['name', 'state', 'correction'], new: ['name', 'age', 'address', 'state'], update_name: ['name', 'newName'], update_address: ['name', 'newAddress'], update_mobile: ['name', 'newMobile'], correct_dob: ['name', 'newDob'], lost: ['name', 'state'] };
const hasKw0 = (p, kws) => kws.some((k) => new RegExp('(?<=^|\\s)' + prep(k) + '(?=\\s|$)').test(p));
export function isCreateRequest(raw) {
  const p = prep(raw);
  return hasKw0(p, [
    'create a new', 'create new', 'क्रिएट ए न्यू', 'क्रिएट न्यू', 'क्रियेट ए न्यू', 'क्रियेट न्यू',
    'banwana', 'banwani', 'banwane', 'banvana', 'बनवाना', 'बनवानी', 'बनवाने',
  ]) || (hasKw0(p, ['register', 'registration', 'registry', 'रजिस्टर', 'रजिस्टर्ड', 'रजिस्ट्री', 'रजिस्ट्रेशन', 'पंजीकरण'])
    && !hasKw0(p, ['how', 'kaise', 'कैसे', 'नहीं', 'नही', 'nahi', 'not']));
}
export function docAction(raw) {
  const p = prep(raw), h = (...k) => hasKw0(p, k);
  if (h('lost', 'kho gaya', 'kho gayi', 'khoya', 'duplicate', 'replacement', 'खो गया', 'गुम')) return 'lost';
  if (h('mobile', 'phone', 'मोबाइल')) return 'update_mobile';
  if (h('dob', 'date of birth', 'janm tithi', 'जन्म तिथि', 'janam tithi')) return 'correct_dob';
  if (h('address', 'pata', 'पता')) return 'update_address';
  if (h('naam', 'name', 'नाम')) return 'update_name';
  if (h('status', 'स्टेटस')) return 'status';
  if (h('documents', 'document', 'kagaz', 'कागज', 'दस्तावेज', 'papers')) return 'docs';
  if (h('eligibility', 'eligible', 'patra', 'पात्र')) return 'eligibility';
  if (h('portal', 'website', 'link', 'official')) return 'portal';
  if (h('steps', 'procedure', 'process', 'tareeka', 'kaise', 'कैसे')) return 'steps';
  if (h('new', 'naya', 'nayi', 'नया', 'नई', 'banwana', 'banwani', 'बनवाना', 'apply', 'आवेदन')) return 'new';
  return h('update', 'change', 'correction', 'badal', 'badlo', 'sudhar', 'बदल', 'सुधार', 'अपडेट') ? 'update' : null;
}
export function docOf(raw) { const p = prep(raw); return Object.keys(DOCS).find((d) => hasKw0(p, DOCS[d].kw)) || null; }
const LEGACY = { 'aadhaar:update_address': 'aadhaar_address', 'income:new': 'income_certificate' };
const DOC_OFFICIAL = (d) => ({ aadhaar: 'Check UIDAI’s update instructions. For mobile, date of birth and name updates, visit an Aadhaar enrolment or update centre with the required evidence.', licence: 'Open Sarathi through Parivahan, choose your state and select the appropriate driving-licence service. Follow the state RTO’s instructions for evidence, tests, payment and appointments.' })[d] || 'Open your state e-District portal through UMANG and follow the issuing authority’s instructions for documentation and verification.';
export const docRoute = (raw) => {
  const d = docOf(raw); if (!d) return null;
  const D = DOCS[d], p = prep(raw);
  const h = (...words) => hasKw(p, words);
  const certificate = d === 'income' || d === 'residence';
  const create = (h('apply', 'application form', 'bharna', 'भरना', 'आवेदन') || isCreateRequest(raw)
    || (h('i need a', 'i need an', 'i want a', 'i want an') && !h('do i need', 'if i need')))
    && !h('change', 'update', 'badal', 'badalwana', 'बदलवाना', 'सुधार');
  const a = h('status','स्टेटस','स्थिति') ? 'status' : h('renewal','renew','navinikaran','नवीनीकरण','रिन्यू') ? 'renewal' : certificate && h('correction','correct','update','sudhar','सुधार','बदलना') ? 'correction' : create ? 'new' : docAction(raw);
  if (d === 'income' && a === 'new') return 'income_certificate';
  if (a === 'update' || !a) return `doc:menu:${d}`;
  if (!D.actions.includes(a)) return `doc:na:${d}:${a}`;
  if (FORM_FIELDS[a]) return LEGACY[`${d}:${a}`] || `doc_${d}_${a}`;
  return `doc:info:${d}:${a}`;
};
const L = (l, hl, en, hi) => (l === 'en' ? en : l === 'hi' ? hi || hl : hl);
const DOC_SPEECH_NAMES = { aadhaar: 'आधार कार्ड', licence: 'ड्राइविंग लाइसेंस', residence: 'निवास प्रमाणपत्र', income: 'आय प्रमाणपत्र' };
const JOB_SPEECH_NAMES = { upsc_cse: 'यूपीएससी', rrb_ntpc: 'रेलवे भर्ती', sbi: 'एसबीआई बैंक की नौकरियों', police: 'पुलिस भर्ती', defence: 'रक्षा भर्ती' };
const JOB_FIELDS = ['name', 'age', 'qualification', 'state', ...Object.keys(PERCENTAGE_FIELDS), 'preferredPost'];
const infoCue = (l, title, titleHi) => L(l, `Yeh rahi ${title} se judi jaankari.`, `Here’s the information about ${title}.`, `यह रही ${titleHi} से जुड़ी जानकारी।`);
export const SERVICES = {
  income_certificate: { prefix: 'SVC', title: 'Income Certificate', fields: ['name', 'age', 'address', 'district', 'state', 'annualIncome'], optional: ['age', 'district'], portal: PORTALS.state, official: 'Apply via your state e-District / service portal (find it on UMANG). Identity verification, document upload and any fee happen there.' },
  aadhaar_address: { prefix: 'DOC', title: 'Aadhaar address update', fields: ['name', 'newAddress'], portal: PORTALS.uidai, official: 'Address updates are done on the UIDAI portal (myAadhaar) with OTP login and a supporting document. BolSeva never handles OTPs or your Aadhaar number.' },
  police_complaint: { prefix: 'CMP', title: 'Police complaint (draft)', fields: ['name', 'incidentDescription', 'incidentDate', 'incidentLocation'], portal: PORTALS.emergency, official: 'This is a complaint DRAFT and a local BolSeva ticket. It is NOT an FIR and has not been sent to the police. To register an FIR, visit your nearest police station or your state police citizen portal. In danger, call 112.' },
  upsc_cse: { prefix: 'JOB', title: 'UPSC Civil Services (IAS/IPS/IFS)', fields: JOB_FIELDS, optional: ['preferredPost'], portal: PORTALS.upsc, official: 'Apply only on the official UPSC website when the notification is open. Check dates and fees there; BolSeva has no live vacancy data.' },
};
for (const j of JOBS) if (j.id !== 'upsc_cse') SERVICES['job_' + j.id] = { prefix: 'JOB', title: j.title, fields: JOB_FIELDS, optional: ['preferredPost'], portal: j.portal, job: j, official: `Apply only on the official website (${j.org}) when the notification is open. Check dates, fee and eligibility there; BolSeva has no live vacancy data.` };
SERVICES.upsc_cse.job = JOBS.find((j) => j.id === 'upsc_cse');
for (const [id, sc] of Object.entries(ALL)) SERVICES['scheme_' + id] = { prefix: 'SCH', title: `${sc.name}: application assistance`, fields: ['name', 'age', 'state', 'annualIncome'], portal: SCHEME_PORTAL[id] || sc.portal, official: SCHEME_GUIDANCE[id] };
SERVICES.job_search = { prefix: 'JOB', title: 'Job search', fields: ['qualification', 'age'], results: 'jobs', portal: 'https://www.ncs.gov.in/' };
SERVICES.scheme_screen = { prefix: 'SCH', title: 'Scheme eligibility check', fields: ['occupation', 'age', 'gender', 'landOwner'], when: { landOwner: (f) => f.occupation === 'farmer' }, results: 'schemes', portal: 'https://www.myscheme.gov.in/' };
for (const [d, D] of Object.entries(DOCS)) for (const a of Object.keys(FORM_FIELDS)) if (D.actions.includes(a) && !LEGACY[`${d}:${a}`]) SERVICES[`doc_${d}_${a}`] = { prefix: 'DOC', title: `${D.title}: ${ACT_TITLE[a]}`, fields: FORM_FIELDS[a], portal: D.portal, official: DOC_OFFICIAL(d) };
const LABEL = { district: ['District','Zila','ज़िला'], preferredPost: ['Preferred post','Pasand ka pad','पसंदीदा पद'], occupation: ['Occupation', 'Vyavsaay', 'व्यवसाय'], gender: ['Gender', 'Ling', 'लिंग'], landOwner: ['Own farmland', 'Apni zameen', 'अपनी ज़मीन'], newName: ['New name', 'Naya naam', 'नया नाम'], newMobile: ['New mobile number', 'Naya mobile number', 'नया मोबाइल नंबर'], newDob: ['Correct date of birth', 'Sahi janm tithi', 'सही जन्म तिथि'], incidentDescription: ['What happened (your words)', 'Kya hua (aapke shabd)', 'क्या हुआ (आपके शब्द)'], incidentDate: ['Incident date', 'Ghatna ki tareekh', 'घटना की तारीख'], incidentLocation: ['Incident location', 'Ghatna ki jagah', 'घटना की जगह'], name: ['Name', 'Naam', 'नाम'], address: ['Address', 'Pata', 'पता'], state: ['State', 'State', 'राज्य'], annualIncome: ['Annual income', 'Saalana aamdani', 'सालाना आमदनी'], newAddress: ['New address', 'Naya pata', 'नया पता'], correction: ['What to correct', 'Kya sudhaarna hai', 'क्या सुधारना है'], age: ['Age', 'Umar', 'उम्र'], qualification: ['Qualification', 'Yogyata', 'योग्यता'] };
const ASK = { district: ['Which district?','Kaun sa zila?','कौन सा ज़िला?'], preferredPost: ['Which post do you prefer?','Kaunsa pad chahte hain?','आप कौन सा पद चाहते हैं?'], occupation: ['What do you do? (farmer, student, artisan, worker, business)', 'Aap kya kaam karte hain? (kisan, student, karigar, mazdoor, business)', 'आप क्या काम करते हैं? (किसान, छात्र, कारीगर, मज़दूर, व्यापार)'], gender: ['Are you male or female?', 'Aap purush hain ya mahila?', 'आप पुरुष हैं या महिला?'], landOwner: ['Do you own farmland? (yes or no)', 'Kya aapke naam par kheti ki zameen hai? (haan ya nahi)', 'क्या आपके नाम पर खेती की ज़मीन है? (हाँ या नहीं)'], newName: ['What is the new name, exactly as it should appear?', 'Naya naam kya hona chahiye, jaisa likhna hai?', 'नया नाम क्या होना चाहिए, जैसा लिखना है?'], newMobile: ['Tell me the new mobile number.', 'Naya mobile number batayein.', 'नया मोबाइल नंबर बताइए।'], newDob: ['What is the correct date of birth? (for example 15/03/1998)', 'Sahi janm tithi kya hai? (jaise 15/03/1998)', 'सही जन्म तिथि क्या है? (जैसे 15/03/1998)'], incidentDescription: ['Please describe what happened.', 'Kripya batayein kya hua.', 'कृपया बताइए क्या हुआ।'], incidentDate: ['When did it happen? (for example today, yesterday or 15/03/2026)', 'Yeh kab hua? (jaise aaj, kal ya 15/03/2026)', 'यह कब हुआ? (जैसे आज, कल या 15/03/2026)'], incidentLocation: ['Where did it happen?', 'Yeh kahan hua?', 'यह कहाँ हुआ?'], name: ['What is your name?', 'Aapka naam kya hai?', 'आपका नाम क्या है?'], address: ['Which address do you live at?', 'Aap kis pate par rehte hain?', 'आप किस पते पर रहते हैं?'], state: ['Which state?', 'Kaun sa state?', 'कौन सा राज्य?'], annualIncome: ['What is your annual family income?', 'Aapki saalana family income kitni hai?', 'आपकी सालाना पारिवारिक आमदनी कितनी है?'], newAddress: ['Tell me the new address.', 'Naya address batayein.', 'नया पता बताइए।'], correction: ['What needs to be corrected (name, date of birth, address)?', 'Kya sudhaarna hai (naam, janm tithi, pata)?', 'क्या सुधारना है (नाम, जन्म तिथि, पता)?'], age: ['What is your age?', 'Aapki umar kitni hai?', 'आपकी उम्र कितनी है?'], qualification: ['What is your highest qualification (for example B.Tech)?', 'Aapki sabse badi qualification kya hai (jaise B.Tech)?', 'आपकी सबसे बड़ी योग्यता क्या है (जैसे बी.टेक)?'] };
Object.assign(LABEL, {
  class10Percentage: ['Class 10 percentage', 'Dasvi ka percentage', 'कक्षा 10 का प्रतिशत'],
  class12Percentage: ['Class 12 percentage', 'Barahvi ka percentage', 'कक्षा 12 का प्रतिशत'],
  graduationPercentage: ['Graduation percentage', 'Graduation ka percentage', 'ग्रेजुएशन (स्नातक) का प्रतिशत'],
});
const lab = (k, l) => LABEL[k][l === 'en' ? 0 : l === 'hi' ? 2 : 1];
const percentageGuidance = (l) => L(l, '0 se 100 tak batayein. Agar padhai poori nahi ki hai to “not applicable” boliye.', 'Give a value from 0 to 100, or say “not applicable” if you did not complete that level.', '0 से 100 के बीच बताइए। अगर यह पढ़ाई पूरी नहीं की है, तो “लागू नहीं” बोलिए।');
const ask = (k, l) => k in PERCENTAGE_FIELDS
  ? `${L(l, `Aapka ${lab(k, l)} kya hai?`, `What is your ${lab(k, l).toLowerCase()}?`, `आपका ${lab(k, l)} कितना है?`)} ${percentageGuidance(l)}`
  : ASK[k][l === 'en' ? 0 : l === 'hi' ? 2 : 1];
const KEYS = { incidentLocation: /incident location|ghatna ki jagah|घटना की जगह|जगह|स्थान/i, incidentDate: /incident date|tareekh|तारीख|दिनांक/i, incidentDescription: /incident description|ghatna ka vivaran|घटना का विवरण|विवरण/i, name: /naam|name|नाम/i, address: /address|pata|पता/i, annualIncome: /income|aamdani|आमदनी/i, age: /age|umar|उम्र/i, newAddress: /address|pata|पता/i, state: /state|rajya|राज्य/i, qualification: /qualification|yogyata|योग्यता/i };
const EDIT_WORDS = ['edit', 'update', 'change', 'galat', 'wrong', 'badlo', 'badal', 'sudhar', 'बदलो', 'बदलें', 'बदलना', 'बदलकर', 'गलत', 'सुधारो', 'सुधारें', 'ठीक करो', 'अपडेट', 'एडिट'];
const REVIEW_AGREEMENTS = new Set([
  'यह सही है', 'ये सही है', 'सही है', 'हाँ यह सही है', 'हाँ सही है', 'यह ठीक है', 'ठीक है',
  'yeh sahi hai', 'ye sahi hai', 'sahi hai', 'haan yeh sahi hai', 'haan sahi hai', 'theek hai',
  'this is correct', 'that is correct', "that's correct", 'that’s correct', 'yes that is correct', 'yes this is correct',
  'it is correct', "it's correct", 'it’s correct',
].map(prep));
const isCorrection = (text) => hasKw(prep(text), EDIT_WORDS);
export const isEditTurn = (s, text) => ['chooseEdit', 'editValue', 'complaintCategory', 'safety'].includes(s.stage) || (['collect', 'review'].includes(s.stage) && isCorrection(text));

function editPrompt(s, l, key) {
  const keys = SERVICES[s.id].fields;
  if (key) return { form: { ...s, stage: 'editValue', editKey: key }, msgs: [m(ask(key, l))] };
  const actions = keys.map((value) => ({ label: lab(value, l), cmd: 'editfield', value }));
  return { form: { ...s, stage: 'chooseEdit', editKey: null }, msgs: [m(L(l, 'Kya badalna hai? Field ka naam boliye ya chuniye.', 'Which detail should change? Say or select its name.', 'कौन-सी जानकारी बदलनी है? उसका नाम बोलिए या चुनिए।'), { actions })] };
}

function applyEdit(s, key, raw, l) {
  const e = extract(raw);
  const alternate = key === 'newName' ? e.name : key === 'newAddress' ? e.address : undefined;
  const value = e[key] ?? alternate ?? (!detailClauses(raw).length ? parseAnswer(key, raw) : undefined);
  if (value == null || !validValue(s.id, key, value)) return editPrompt(s, l, key);
  const fields = { ...s.fields, [key]: value };
  if (key === 'state') delete fields.stateInferred;
  if (key === 'address' && s.fields.stateInferred) {
    delete fields.state;
    delete fields.stateInferred;
    const location = extract(`address ${value}`);
    if (location.state) { fields.state = location.state; fields.stateInferred = location.stateInferred; }
  }
  return nextAsk({ ...s, fields, editKey: null, history: [...(s.history || []).filter((k) => k !== key), key] }, l);
}
const fmt = (k, v) => (typeof v === 'boolean' ? (v ? 'Yes' : 'No') : k === 'newMobile' ? 'XXXXXXXX' + String(v).slice(-2) : k === 'annualIncome' ? 'Rs. ' + Number(v).toLocaleString('en-IN') : k in PERCENTAGE_FIELDS && typeof v === 'number' ? `${v}%` : v);
const valid = { gender: (v) => ['male', 'female'].includes(v), occupation: (v) => !!v, newMobile: (v) => /^[6-9]\d{9}$/.test(v), newDob: (v) => /^\d{4}-\d{2}-\d{2}$/.test(v) && new Date(v) < new Date() && !isNaN(new Date(v)), name: (v) => /^[^\d]{2,}$/.test(v), age: (v) => v >= 14 && v <= 100, annualIncome: (v) => v > 0 };
function parseAge(raw) {
  const text = raw.trim().replace(/[०-९]/g, (digit) => '०१२३४५६७८९'.indexOf(digit));
  return /^[+-]?\d+(?:\.\d*)?$/.test(text) ? Number(text) : parseIncome(text);
}
function ageRange(id) {
  if (id.startsWith('scheme_') || id === 'doc_aadhaar_new') return [0, 120];
  if (id === 'job_search' || SERVICES[id]?.job) return [1, 120];
  return [14, 100];
}
function validValue(id, key, value) {
  if (key === 'age') {
    const [min, max] = ageRange(id);
    return Number.isInteger(value) && value >= min && value <= max;
  }
  if (key in PERCENTAGE_FIELDS) return validPercentage(value);
  if (key === 'incidentDate' || key === 'newDob') return isCalendarDate(value) && (!valid[key] || valid[key](value));
  if (key === 'annualIncome') return Number.isFinite(value) && valid[key](value);
  return !valid[key] || valid[key](value);
}

const SCHEME_WORDS = {
  pmkisan: ['pm kisan', 'pmkisan', 'p m kisan', 'पीएम किसान', 'पी एम किसान', 'farmer scheme', 'kisan yojana', 'किसान योजना'],
  pension: ['old age pension', 'senior citizen', 'budhapa pension', 'vridha pension', 'ignoaps', 'ओल्ड एज पेंशन', 'वृद्धावस्था', 'वृद्धा पेंशन', 'बुढ़ापा पेंशन', 'बुढ़ापा पेंशन', 'वरिष्ठ नागरिक पेंशन'],
  awas: ['awas', 'aawas', 'housing scheme', 'pmay', 'पीएमएवाई', 'पी एम ए वाई', 'आवास'],
  sukanya: ['sukanya', 'girl child scheme', 'सुकन्या', 'बालिका योजना'],
};
const schemeAliases = (id) => [ALL[id].name, ALL[id].nameHi, ...SCHEME_WORDS[id]];
const SHORT_PENSION = ['pension', 'पेंशन'].map(prep);
const schemeOf = (p) => SHORT_PENSION.includes(p) ? 'pension' : Object.keys(SCHEME_WORDS).find((id) => hasKw(p, schemeAliases(id)));
const jobOf = (p) => JOBS.find((job) => hasKw(p, job.kw));
const JOB_SEARCH = [
  'naukri', 'naukriyan', 'naukriyon', 'नौकरी', 'नौकरियाँ', 'नौकरियां', 'नौकरियों',
  'job', 'jobs', 'recruitment', 'bharti', 'भर्ती', 'भर्तियाँ', 'भर्तियां', 'भर्तियों',
];
const GOVERNMENT_SERVICES = [
  'सरकारी सेवा', 'सरकारी सेवाएँ', 'सरकारी सेवाओं', 'गवर्नमेंट सेवा', 'गवर्नमेंट सेवाएँ', 'गवर्नमेंट सेवाओं',
  'government सेवा', 'government सेवाएँ', 'government सेवाओं',
  'government service', 'government services', 'govt service', 'govt services', 'sarkari seva', 'sarkari sevayein',
];

export function isNamedLookup(raw, route) {
  const [, kind, id] = route?.split(':') || [];
  const p = prep(raw);
  let aliases;
  if (route?.startsWith('scheme:info:')) aliases = id === 'pension' ? [...schemeAliases(id), ...SHORT_PENSION] : schemeAliases(id);
  if (route?.startsWith('job:info:')) aliases = JOBS.find((job) => job.id === id)?.kw;
  if (route?.startsWith('doc:') && (kind === 'menu' || kind === 'info')) aliases = DOCS[id]?.kw;
  return !!aliases && (aliases.some((alias) => p === prep(alias)) || hasKw(p, ['search', 'find', 'look up', 'about', 'information', 'tell me', 'show me', 'batao', 'baare mein', 'khoj', 'khojna', 'खोज', 'खोजना', 'जानकारी', 'बताओ', 'बताइए', 'दिखाओ', 'के बारे में']));
}

function serviceRoute(raw, has) {
  const p = prep(raw), statusW = has('status', 'स्टेटस');
  const sid = schemeOf(p);
  const applyW = hasKw(p, ['apply', 'bharna', 'आवेदन']) || isCreateRequest(raw);
  if (sid && !statusW) {
    if (has('prepare', 'tayar', 'taiyar', 'तैयार')) return 'scheme_' + sid;
    if (has('eligib', 'patra', 'पात्र')) return 'screen:' + sid;
    const applying = applyW || has('karna hai', 'karni hai', 'karwana', 'करना है', 'करनी है');
    return applying ? 'scheme_' + sid : 'scheme:info:' + sid;
  }
  if (!statusW && applyW && has('scheme', 'yojana', 'योजना')) return 'scheme:menu';
  if (has('scheme', 'yojana', 'योजना') && (extract(raw).occupation || unlistedOccupation(raw))) return 'scheme_screen';
  return null;
}
export function route(raw) {
  const p = prep(raw), has = (...w) => w.some((x) => p.includes(prep(x)));
  if (isEmergency(raw)) return 'emergency';
  if (classifyPolice(raw) || hasKw(p, ['police complaint','police shikayat','पुलिस शिकायत','पुलिस में शिकायत'])) return 'police_complaint';
  { const r = docRoute(raw); if (r) return r; }
  const job = jobOf(p);
  if (job) {
    const apply = hasKw(p, ['apply', 'bharna', 'form', 'आवेदन', 'फॉर्म', 'अप्लाई', 'bharte', 'fill']) || isCreateRequest(raw);
    return apply ? (job.id === 'upsc_cse' ? job.id : 'job_' + job.id) : `job:info:${job.id}`;
  }
  if (has('aadhaar', 'aadhar', 'आधार') && has('address', 'pata', 'पता')) return 'aadhaar_address';
  { const r = serviceRoute(raw, has); if (r) return r; }
  if (hasKw(p, GOVERNMENT_SERVICES)) return 'svc:menu';
  if (hasKw(p, JOB_SEARCH)) return 'job_search';
  return null;
}
const missing = (s) => SERVICES[s.id].fields.filter((k) => !SERVICES[s.id].optional?.includes(k) && !(s.existingApplication && k in PERCENTAGE_FIELDS) && s.fields[k] == null && (!SERVICES[s.id].when?.[k] || SERVICES[s.id].when[k](s.fields)));
export const missingFormFields = (form) => form?.stage === 'collect' ? missing(form) : [];
export function fillSuggestedFields(form, suggestions, l) {
  const entries = missingFormFields(form).filter((key) => suggestions[key] != null && validValue(form.id, key, suggestions[key]));
  if (!entries.length) return null;
  return nextAsk({
    ...form,
    fields: { ...form.fields, ...Object.fromEntries(entries.map((key) => [key, suggestions[key]])) },
    history: [...form.history, ...entries],
    batchPrompt: false,
  }, l);
}
const m = (text, extra = {}) => ({ text, ...extra });

const qualificationName = (min, l) => (l === 'hi'
  ? ['', '10वीं पास', '12वीं पास', 'स्नातक', 'स्नातकोत्तर']
  : ['', '10th pass', '12th pass', 'graduation', 'post-graduation'])[min];
const verifyCriteria = (l) => L(l,
  'Yeh demo criteria hain. Asli yogyata aur chhoot ke liye official notification dekhein.',
  'Check the official notice for the actual criteria and any relaxations.',
  'ये डेमो मानदंड हैं। वास्तविक पात्रता और छूट के लिए आधिकारिक अधिसूचना देखें।');

const RECRUITMENT_JOBS = JOBS.filter((job) => ['police', 'defence'].includes(job.id));
const recruitmentName = (job, l) => L(l, job.cat + ' bharti', job.cat + ' recruitment', JOB_SPEECH_NAMES[job.id]);
const speakRecruitment = (text, l) => text.replace(/(?<=\d)–(?=\d)/g, L(l, ' se ', ' to ', ' से '));
const recruitmentMessage = (text, l, actions) => m(text, {
  speak: speakRecruitment(text, l), actions,
});

function recruitmentCriteria(job, profile, l) {
  const range = job.minAge + '–' + job.maxAge;
  const minimum = qualificationName(job.minQual, l);
  const { age, qualification } = profile;
  const match = jobEligibility(job, { age, qualLevel: qualLevelOf(qualification) });
  const name = recruitmentName(job, l);
  const criteria = L(l,
    name + ' ke demo mein umar ' + range + ' saal aur kam se kam ' + minimum + ' chahiye.',
    'For ' + name + ', the demo age range is ' + range + ' and the minimum qualification is ' + minimum + '.',
    name + ' के डेमो में उम्र ' + range + ' साल और न्यूनतम योग्यता ' + minimum + ' है।');
  const ageReason = Number.isInteger(age) && !match.age ? L(l,
    'Aapki batayi umar ' + age + ' saal is demo range mein nahi hai.',
    'The age you gave, ' + age + ', is outside that range.',
    'बताई गई उम्र ' + age + ' साल इस सीमा में नहीं आती।') : '';
  const qualificationReason = match.qualification === false ? L(l,
    'Batayi gayi qualification demo minimum se kam hai.',
    'The qualification you gave is below that demo minimum.',
    'बताई गई योग्यता डेमो की न्यूनतम योग्यता से कम है।') : '';
  return [criteria, ageReason, qualificationReason].filter(Boolean).join(' ');
}

export function recruitmentHelp(raw, l, previousProfile, form) {
  const p = prep(raw);
  const criteriaQuestion = hasKw(p, ['age limit', 'age range', 'minimum qualification', 'eligibility criteria', 'आयु सीमा', 'उम्र की सीमा', 'उम्र कितनी', 'न्यूनतम योग्यता', 'पात्रता']);
  const jobs = RECRUITMENT_JOBS.filter((job) => hasKw(p, job.kw)
    || hasKw(p, job.id === 'police' ? ['police', 'पुलिस'] : ['defence', 'defense', 'डिफेंस', 'डिफेन्स', 'रक्षा'])
    || (criteriaQuestion && form?.id === 'job_' + job.id));
  if (!jobs.length || hasKw(p, ['complaint', 'shikayat', 'शिकायत'])) return null;
  const explain = criteriaQuestion || hasKw(p, [
    'why', 'क्यों', 'क्यो', 'kyun', 'kyo', 'missing', 'not there', 'not showing', 'not listed', 'not available', 'नहीं दिख', 'नहीं दिख रही', 'ऑप्शन में नहीं है', 'विकल्प में नहीं है',
  ]);
  const apply = hasKw(p, ['apply', 'आवेदन', 'अप्लाई', 'join', 'जॉइन', 'फॉर्म भरना']) || isCreateRequest(raw);
  if (!explain && (!apply || hasKw(p, ['do not', "don't", 'मत', 'नहीं']))) return null;
  if (!explain && jobs.length === 1) {
    const id = 'job_' + jobs[0].id;
    if (form?.id === id) return null;
    return begin(id, raw, l);
  }
  if (!explain) {
    const choice = L(l, 'Demo application shuru karne ke liye ek bharti chuniye.', 'Choose a recruitment to start a demo application.', 'डेमो आवेदन शुरू करने के लिए एक भर्ती चुनिए।');
    const actions = jobs.map((job) => ({ label: recruitmentName(job, l), cmd: 'prepare', value: 'job_' + job.id }));
    return { form: null, msgs: [m(choice, { actions })] };
  }
  const { age, qualification } = extract(raw);
  const profile = { age: age ?? previousProfile?.age, qualification: qualification ?? previousProfile?.qualification };
  const actions = jobs.map((job) => ({ label: recruitmentName(job, l), cmd: 'prepare', value: 'job:info:' + job.id }));
  const text = [...jobs.map((job) => recruitmentCriteria(job, profile, l)), verifyCriteria(l)].join('\n');
  return { form, msgs: [recruitmentMessage(text, l, actions)] };
}

function jobMismatch(fields, jobs, l) {
  const { age, qualification } = fields;
  const qualLevel = qualLevelOf(qualification);
  const ageMatches = jobs.filter((job) => jobEligibility(job, { age, qualLevel }).age);
  const ageRange = `${Math.min(...jobs.map((job) => job.minAge))}–${Math.max(...jobs.map((job) => job.maxAge))}`;
  const reasons = [];
  if (!ageMatches.length) reasons.push(L(l,
    `Aapki umar (${age} saal) dikhayi gayi demo age limit (${ageRange} saal) mein nahi hai.`,
    `Your age (${age}) is outside the displayed demo age range (${ageRange} years).`,
    `आपकी उम्र (${age} साल) दिखाई गई डेमो आयु-सीमा (${ageRange} साल) में नहीं आती।`));
  const relevant = ageMatches.length ? ageMatches : jobs;
  if (qualLevel == null) reasons.push(L(l,
    `Demo data se aapki qualification (${qualification}) verify nahi ho saki.`,
    `Your qualification (${qualification}) could not be verified against the demo criteria.`,
    `डेमो डेटा से आपकी योग्यता (${qualification}) की पुष्टि नहीं हो सकी।`));
  else if (!relevant.some((job) => jobEligibility(job, { age, qualLevel }).qualification)) {
    const minimum = qualificationName(Math.min(...relevant.map((job) => job.minQual)), l);
    reasons.push(L(l,
      `Aapki qualification (${qualification}) lagu demo minimum (${minimum}) poora nahi karti.`,
      `Your qualification (${qualification}) does not meet the applicable demo minimum (${minimum}).`,
      `आपकी योग्यता (${qualification}) लागू डेमो न्यूनतम मानदंड (${minimum}) को पूरा नहीं करती।`));
  }
  return reasons.length ? `${reasons.join(' ')} ${verifyCriteria(l)}` : '';
}
const JOB_APPLY_LABEL = 'आवेदन';
const serviceActions = (create, scope, createLabel = 'Create a new one') => [
  { label: 'Check status', cmd: 'track' },
  { label: createLabel, cmd: 'prepare', value: create, kind: 'ok' },
  { label: 'Update', cmd: 'prepare', value: `update:${scope}` },
];
const documentForm = (id, action) => LEGACY[`${id}:${action}`] || `doc_${id}_${action}`;

function updateMenu(type, id, l) {
  const doc = type === 'doc' ? DOCS[id] : null;
  const complaint = type === 'complaint' ? POLICE.find((c) => c.id === id) : null;
  const formId = type === 'job' && id === 'upsc_cse' ? id : `${type}_${id}`;
  const records = listRequests().filter((rec) => {
    if (doc) return rec.formId === documentForm(id, 'new') || rec.formId?.startsWith(`doc_${id}_`) || (id === 'aadhaar' && rec.formId === 'aadhaar_address');
    if (complaint) return rec.formId === 'police_complaint' && (rec.title.startsWith(`${complaint.title} complaint`) || classifyPolice(rec.fields.incidentDescription || '')?.id === id);
    return rec.formId === formId;
  });
  const actions = records.map((rec) => ({ label: `${rec.id} · ${rec.applicantName || rec.title}`, cmd: 'update_request', value: rec.id }));
  for (const action of doc?.actions || []) {
    if (action.startsWith('update_') || action === 'correct_dob' || action === 'correction') {
      actions.push({ label: ACT_TITLE[action], cmd: 'prepare', value: `create:${documentForm(id, action)}` });
    }
  }
  const text = actions.length
    ? L(l, 'Update karne ke liye chuniye.', 'Choose what to update.', 'अपडेट करने के लिए चुनें।')
    : L(l, 'Is seva ke liye koi saved application nahi mili.', 'There are no saved applications for this service to update.', 'इस सेवा के लिए अपडेट करने को कोई सेव किया गया आवेदन नहीं मिला।');
  return { form: null, msgs: [m(text, { actions })] };
}

function review(s, l) {
  const sv = SERVICES[s.id], rows = sv.fields.map((k) => ({ key: k, label: lab(k, l === 'hi' && k in PERCENTAGE_FIELDS ? 'hi' : 'en'), value: s.fields[k] == null ? '' : fmt(k, s.fields[k]) }));
  let note = '';
  if (s.id === 'police_complaint') note = 'COMPLAINT DRAFT prepared by BolSeva — not an FIR, not sent to the police. Your description is kept in your own words.';
  const recruitment = RECRUITMENT_JOBS.includes(sv.job);
  let eligibilityWarning = sv.job && !recruitment ? jobMismatch(s.fields, [sv.job], l) : '';
  if (recruitment && Number.isInteger(s.fields.age) && !jobEligibility(sv.job, { age: s.fields.age }).age) {
    eligibilityWarning = recruitmentCriteria(sv.job, s.fields, l) + ' ' + verifyCriteria(l);
  }
  if (s.id === 'scheme_pension' && s.fields.age != null && RULES.pension(s.fields).ok === false) {
    eligibilityWarning = L(l, 'Old Age Pension ki demo ayu-seema 60 saal se shuru hoti hai.', 'The age entered is below the Old Age Pension demo minimum of 60. Check the age before confirming.', 'दर्ज उम्र वृद्धावस्था पेंशन की डेमो न्यूनतम आयु 60 साल से कम है। पुष्टि से पहले उम्र जाँच लें।');
    note = eligibilityWarning;
  }
  if (recruitment) note = eligibilityWarning;
  else if (sv.job) note = eligibilityWarning || `${L(l,
    'Aapki umar aur qualification demo criteria se milti hain.',
    'Your age and qualification match the demo criteria.',
    'आपकी उम्र और योग्यता डेमो मानदंडों से मेल खाती हैं।')} ${verifyCriteria(l)}`;
  if (s.fields.incidentDate && /(?:^|\s)(?:kal|कल)(?:\s|[,.।]|$)/i.test(s.fields.incidentDescription || '')) note += ' Please check the date shown for “kal” before confirming.';
  if (s.fields.stateInferred) note += ' State was taken from the city you said — please check it.';
  const q = L(l, 'Kya yeh sahi hai? Confirm karne par BolSeva local request banayega (official submission nahi).', 'Is this correct? On confirm BolSeva creates a local assistance request (not an official submission).', 'क्या यह सही है? कन्फ़र्म करने पर बोलसेवा लोकल रिक्वेस्ट बनाएगा (आधिकारिक सबमिशन नहीं)।');
  const correctionCue = L(l, 'Sahi karne ke liye boliye “jaankari badlo”.', 'To make a correction, say “change details”.', 'जानकारी सुधारने के लिए बोलें “जानकारी बदलो”।');
  const spokenWarning = recruitment ? speakRecruitment(eligibilityWarning, l) : eligibilityWarning;
  return { form: { ...s, stage: 'review' }, msgs: [m(q, { speak: [spokenWarning, q, correctionCue].filter(Boolean).join(' '), card: { type: 'form-review', title: sv.title, rows, note }, actions: [{ label: L(l, 'Haan, confirm karein', 'Yes, confirm', 'हाँ, कन्फ़र्म करें'), cmd: 'confirm', kind: 'ok' }, { label: L(l, 'Details badlein', 'Edit details', 'जानकारी बदलें'), cmd: 'edit' }, { label: L(l, 'Cancel', 'Cancel', 'रद्द करें'), cmd: 'cancel' }] })] };
}
function nextAsk(s, l) {
  if (s.id === 'scheme_screen' && !s.target && ['business', 'other'].includes(s.fields.occupation)) {
    return { form: null, msgs: [m(L(l,
      'BolSeva ki demo list mein aapke peshe ke hisaab se koi yojana nahi mili. Agar aap kisan, chhatra, karigar ya mazdoor hain, to us peshe se bhi check kar sakte hain. Patrata har yojana ki sharton par nirbhar hai.',
      'No scheme in the BolSeva demo matches your occupation. If you are also a farmer, student, artisan or worker, you can check with that occupation. Eligibility depends on each scheme’s rules.',
      'BolSeva की डेमो सूची में आपके व्यवसाय के आधार पर कोई योजना नहीं मिली। अगर आप किसान, छात्र, कारीगर या मज़दूर भी हैं, तो उस श्रेणी से दोबारा जाँच सकते हैं। पात्रता हर योजना की शर्तों पर निर्भर है।'),
    { actions: [{ label: L(l, 'Yojanayein dekhein', 'Browse schemes', 'योजनाएँ देखें'), cmd: 'prepare', value: 'scheme:menu' }] })] };
  }
  const miss = missing(s);
  if (!miss.length) return SERVICES[s.id].results ? results(s, l) : review(s, l);
  const labels = miss.map((k) => lab(k, l)).join(', ');
  const batchPrompt = miss.length > 1 && (!s.asking || s.batchPrompt) && !s.draftId;
  const prompt = batchPrompt
    ? L(l, `Yeh jaankari ek saath bol sakte hain: ${labels}. Har jawaab ke saath uska naam boliye.`, `You can say these details together: ${labels}. Say the field name before each answer.`, `आप ये जानकारियाँ एक साथ बता सकते हैं: ${labels}। हर जवाब से पहले बताइए कि वह किस जानकारी का जवाब है।`)
    : ask(miss[0], l);
  const guidance = batchPrompt && miss.some((key) => key in PERCENTAGE_FIELDS) ? ` ${percentageGuidance(l)}` : '';
  return { form: { ...s, stage: 'collect', asking: miss[0], batchPrompt }, msgs: [m(prompt + guidance)] };
}
function chooseComplaint(s, options, l) {
  return { form: { ...s, stage: 'complaintCategory', options: options.map((c) => c.id) }, msgs: [m(L(l, 'Shikayat ka prakar batayein.', 'Which type of complaint is this?', 'शिकायत का प्रकार बताइए।'), { actions: options.map((c) => ({ label: l === 'hi' ? c.titleHi : c.title, cmd: 'complaint_type', value: c.id })), ...(options.some((c) => c.high) ? { card: { type: 'emergency' } } : {}) })] };
}
function startComplaint(s, cat, l) {
  const state = { ...s, stage: 'collect', complaintType: cat?.title };
  if (!cat?.high || !s.seed) return collect(state, s.seed || '', l);
  return { form: { ...state, stage: 'safety' }, msgs: [m(L(l, 'Kya aap abhi surakshit hain? Turant madad ke liye 112 par call karein.', 'Are you safe right now? For immediate help, call 112.', 'क्या आप अभी सुरक्षित हैं? तुरंत मदद के लिए 112 पर कॉल करें।'), { card: { type: 'emergency' }, actions: [{ label: 'I am safe', cmd: 'safe' }, { label: 'I need help', cmd: 'unsafe' }] })] };
}
export function matchApplications(text, records) {
  const p = prep(text);
  const doc = docOf(text);
  const words = doc ? DOCS[doc].title : jobOf(p)?.title || ALL[schemeOf(p)]?.name;
  return words ? records.filter((r) => r.title.toLowerCase().includes(words.toLowerCase())) : [];
}
function labelSchemeApplication(result, id, l) {
  const scheme = ALL[id.slice('scheme_'.length)];
  if (scheme && result.form?.stage === 'collect') {
    const title = L(l, `${scheme.name} ka aavedan.`, `Application for ${scheme.name}.`, `${scheme.nameHi} का आवेदन।`);
    result.msgs[0].text = `${title} ${result.msgs[0].text}`;
  }
  return result;
}
function seniorGuidance(id, raw, l, context) {
  const statedAge = extract(raw).age ?? statedNumericAge(raw);
  const age = statedAge >= 1 && statedAge <= 120 ? statedAge : context?.age;
  const pension = age == null
    ? L(l, 'Old Age Pension ki demo umar 60 se shuru hoti hai.', 'The Old Age Pension demo starts at age 60.', 'वृद्धावस्था पेंशन की डेमो आयु-सीमा 60 साल से शुरू होती है।')
    : age >= 60
      ? L(l, 'Umar ' + age + ' saal hai, jo demo age shart poori karti hai.', 'At age ' + age + ', they meet the demo age requirement for Old Age Pension.', 'उम्र ' + age + ' साल है, इसलिए वृद्धावस्था पेंशन की डेमो आयु-शर्त पूरी होती है।')
      : L(l, 'Umar ' + age + ' saal hai. Demo umar 60 se shuru hoti hai.', 'At age ' + age + ', they are below the demo age requirement of 60 for Old Age Pension.', 'उम्र ' + age + ' साल है। वृद्धावस्था पेंशन की डेमो आयु-सीमा 60 साल से शुरू होती है।');
  const verify = L(l, 'Income aur rajya ke niyam bhi verify karne honge.', 'Income and state rules still need verification.', 'आय और राज्य के नियमों की भी जाँच करनी होगी।');
  const jobsRequested = id.startsWith('senior:jobs');
  const outsideJobAges = age != null && !JOBS.some((job) => age >= job.minAge && age <= job.maxAge);
  const jobs = jobsRequested && outsideJobAges
    ? L(l, 'Is umar ke liye demo naukriyon ki suchi mein koi match nahi hai.', 'No job in the demo catalog matches that age.', 'इस उम्र के लिए डेमो नौकरी सूची में कोई मेल नहीं है।')
    : '';
  const actions = [{ label: L(l, 'Old Age Pension', 'Old Age Pension', 'वृद्धावस्था पेंशन'), cmd: 'prepare', value: 'scheme:info:pension' }];
  if (jobsRequested && !outsideJobAges) actions.push({ label: L(l, 'Naukri ki patarta jaanchein', 'Check job eligibility', 'नौकरी की पात्रता जाँचें'), cmd: 'prepare', value: 'job_search' });
  return { form: null, seniorContext: { age }, msgs: [m([pension, verify, jobs].filter(Boolean).join(' '), { actions })] };
}
export function begin(id, raw, l, direct = false, seniorContext) {
  if (hasSensitive(raw)) return { form: null, msgs: [m(L(l, 'Kripya Aadhaar number, OTP ya password na batayein.', 'Please use fictional details and omit ID numbers, OTPs and passwords.', 'कृपया काल्पनिक जानकारी दें और आधार नंबर, ओटीपी या पासवर्ड साझा न करें।'))] };
  if (id.startsWith('senior:')) return seniorGuidance(id, raw, l, id.endsWith(':followup') ? seniorContext : null);
  if (id.startsWith('create:')) return begin(id.slice('create:'.length), raw, l, true);
  if (id.startsWith('update:')) {
    const [, type, key] = id.split(':');
    return updateMenu(type, key, l);
  }
  if (id === 'scheme:menu') return { form: null, msgs: [m(L(l, 'Yojana chuniye.', 'Choose a government scheme.', 'सरकारी योजना चुनिए।'), { actions: Object.entries(ALL).map(([key, sc]) => ({ label: sc.name, cmd: 'prepare', value: 'scheme:info:' + key })) })] };
  if (id === 'emergency') return { form: null, msgs: [m(L(l, 'Agar aap khatre mein hain to turant 112 par call karein.', 'If you are in danger, call 112 immediately.', 'अगर आप खतरे में हैं तो तुरंत 112 पर कॉल करें।'), { card: { type: 'emergency' }, actions: [{ label: 'Call 112', cmd: 'link', value: 'tel:112', kind: 'ok' }] })] };
  if (id === 'police_complaint' || id.startsWith('complaint:')) {
    const matches = id.startsWith('complaint:') ? POLICE.filter((c) => c.id === id.split(':')[1]) : complaintMatches(raw);
    const seed = stripSensitive(raw).trim();
    if (matches.length === 1 && !direct && (!seed || matches[0].kw.some((word) => prep(word) === prep(seed)))) {
      const category = matches[0];
      return { form: null, msgs: [m(`${category.title}: ${L(l, 'aap kya karna chahte hain?', 'what would you like to do?', 'आप क्या करना चाहते हैं?')}`, { actions: serviceActions(`create:complaint:${category.id}`, `complaint:${category.id}`) })] };
    }
    const s = { id: 'police_complaint', fields: {}, seed, history: [] };
    if (matches.length === 1 || (!matches.length && id === 'police_complaint')) return startComplaint(s, matches[0], l);
    return chooseComplaint(s, matches.length ? matches : POLICE, l);
  }
  if (id.startsWith('doc:')) {
    const [, kind, d, a] = id.split(':'), D = DOCS[d];
    if (!D) return begin('unavailable', '', l);
    const actions = serviceActions(`create:${documentForm(d, 'new')}`, `doc:${d}`);
    if (kind === 'menu') return { form: null, msgs: [m(L(l, `${D.title}: aap kya karna chahte hain?`, `${D.title}: what would you like to do?`, `${D.title}: आप क्या करना चाहते हैं?`), { actions })] };
    if (kind === 'na') return { form: null, msgs: [m(L(l, `${ACT_TITLE[a]} ${D.title} par lagu nahi hota.`, `"${ACT_TITLE[a]}" does not apply to ${D.title}.`, `"${ACT_TITLE[a]}" ${D.title} पर लागू नहीं होता।`), { actions })] };
    const body = { docs: `Required documents for ${D.title}: ${D.need}`, eligibility: `Eligibility for ${D.title}: ${D.elig} (General guidance — verify on the official portal.)`, steps: `Steps for ${D.title}: 1) Check eligibility. 2) Keep your documents ready. 3) Open the official portal and choose the service. 4) Verify identity, upload documents and pay any fee there. 5) Note your official application number. ${DOC_OFFICIAL(d)}`, portal: `Official portal for ${D.title}. BolSeva is not a government site.`, status: `To check an official application, use the official portal with your official application number. To check a BolSeva assistance request, say its ID (for example BOL-DOC-1001).` }[a];
    return { form: null, msgs: [m(body, { speak: infoCue(l, D.title, DOC_SPEECH_NAMES[d]), actions })] };
  }
  if (id === 'job_search') return collect({ id, fields: {}, stage: 'collect', history: [] }, raw, l);
  if (id === 'scheme_screen' || id.startsWith('screen:')) return collect({ id: 'scheme_screen', target: id.startsWith('screen:') ? id.slice(7) : null, fields: {}, stage: 'collect', history: [] }, raw, l);
  if (id.startsWith('job:info:')) {
    const j = JOBS.find((x) => x.id === id.split(':')[2]);
    if (!j) return begin('unavailable', '', l);
    const sid = j.id === 'upsc_cse' ? 'upsc_cse' : 'job_' + j.id;
    return { form: null, msgs: [m(`${j.title} — ${j.org}\nGroup: ${j.group} · Posts: ${j.posts}\nWork: ${j.duties}\nEligibility (typical, general category): minimum ${['', '10th pass', '12th pass', 'graduate', 'post-graduate'][j.minQual]}, age ${j.minAge}–${j.maxAge}\nSelection: ${j.selection}\nPattern: ${j.pattern}\nPay: ${j.pay}\nDocuments: ${j.docs}\nHow to apply: Check the official notice, check eligibility, prepare your documents, complete the official form and keep its reference.
Fee: ${j.fee}\nDeadline: ${j.deadline}\nSAMPLE information, not a live notification — always confirm on the official website.`, { speak: infoCue(l, j.id === 'upsc_cse' ? 'UPSC' : j.title, JOB_SPEECH_NAMES[j.id]), actions: serviceActions(sid, `job:${j.id}`, JOB_APPLY_LABEL) })] };
  }
  if (id === 'svc:menu') return { form: null, msgs: [m(L(l, 'Kaun si sarkari seva chahiye?', 'Which government service do you need?', 'कौन सी सरकारी सेवा चाहिए?'), { actions: Object.entries(DOCS).map(([key, d]) => ({ label: d.title, cmd: 'prepare', value: 'doc:menu:' + key })) })] };

  if (id.startsWith('scheme:info:')) {
    const sid = id.split(':')[2], sc = ALL[sid];
    if (!sc) return begin('unavailable', '', l);
    return { form: null, msgs: [m(`${sc.name}\nBenefit: ${sc.benefit}\nFor: ${sc.who}\nDocuments: ${sc.docs || 'See the official portal'}\nHow to apply: ${SCHEME_GUIDANCE[sid]}\nDemo information — eligibility and benefits are decided by the authorities.`, { speak: infoCue(l, sc.name, sc.nameHi), actions: serviceActions('scheme_' + sid, `scheme:${sid}`) })] };
  }
  const s = { id, fields: {}, stage: 'collect', history: [] };
  if (!SERVICES[id]) return { form: null, msgs: [m(L(l, 'Yeh seva BolSeva mein uplabdh nahi hai.', 'This service is unavailable in BolSeva.', 'यह सेवा बोलसेवा में उपलब्ध नहीं है।'))] };
  const result = collect(s, raw, l);
  return id.startsWith('scheme_') ? labelSchemeApplication(result, id, l) : result;
}
function parseAnswer(ak, raw) {
  const t = stripSensitive(raw).trim();
  if (!t) return undefined;
  if (ak in PERCENTAGE_FIELDS) return parsePercentage(t);
  return ak === 'name' ? parseName(t) : ak === 'annualIncome' ? parseIncome(t) : ak === 'age' ? parseAge(t) : ak === 'incidentDate' ? extractDate(t) : ak === 'newMobile' ? (t.match(/[6-9]\d{9}/) || [null])[0] : ak === 'newDob' ? extract(t).newDob : ak === 'newName' ? parseName(t) : ak === 'occupation' ? extract(t).occupation : ak === 'gender' ? extract(t).gender : ak === 'landOwner' ? (/(nahi|no|नहीं)/i.test(t) ? false : /(haan|yes|hai|हां|हाँ)/i.test(t) ? true : undefined) : t;
}

function collect(s, raw, l) {
  const e = extract(raw), isComplaint = s.id === 'police_complaint';
  if (s.id === 'scheme_screen' && !e.occupation
      && unlistedOccupation(raw, s.asking === 'occupation' && !e.gender && e.age == null)) e.occupation = 'other';
  const keys = SERVICES[s.id].fields;
  const keep = isComplaint ? keys : keys.concat(['stateInferred', 'stream']);
  if (s.asking === 'name' && !e.name) {
    const firstField = raw.matchAll(DETAIL_START).next().value;
    const hasOtherField = keys.some((key) => key !== 'name' && e[key] != null);
    const separateLine = firstField?.index > 0 && /[,।;.!?\r\n]\s*$/u.test(raw.slice(0, firstField.index + 1));
    const leadingName = separateLine && hasOtherField ? nameClause(raw.slice(0, firstField.index)) : '';
    if (/^[\p{L}\p{M}][\p{L}\p{M} .’'-]*$/u.test(leadingName)
        && !/\b(?:want|need|apply|live|from|report|complaint|stolen)\b|चाहिए|आवेदन|शिकायत|रहती|रहता/iu.test(leadingName)) {
      e.name = parseName(leadingName);
    }
  }
  if (isComplaint && s.asking === 'name' && !e.name) {
    const leadingName = raw.trim().match(/^([^,.।:]+?)\s+(?:क्या हुआ|kya hua|what happened)(?=\s|[:=])/iu)?.[1];
    if (leadingName && leadingName.split(/\s+/).length <= 4) e.name = parseName(leadingName);
  }
  if (isComplaint && !s.fields.incidentDescription) e.incidentDescription ??= complaintNarrative(raw);
  const fields = { ...s.fields };
  for (const [k, v] of Object.entries(e)) if (keep.includes(k) && v != null && validValue(s.id, k, v)) fields[k] = v;
  const sk = /^(skip|koi nahi|none|pata nahi|नहीं पता|कोई नहीं)$/i.test(raw.trim());
  if (s.asking && (SERVICES[s.id].optional || []).includes(s.asking) && sk) fields[s.asking] = 'Not provided';
  const batch = isComplaint && keys.some((k) => k !== s.asking && e[k] != null);
  const repeatedSchemeRequest = s.asking && s.id.startsWith('scheme_') && route(raw) === s.id;
  const ak = batch || repeatedSchemeRequest || detailClauses(raw).length ? null : s.asking; // Only a standalone answer fills the prompted field by position.
  if (ak && fields[ak] == null) fields[ak] = parseAnswer(ak, raw);
  for (const k of Object.keys(fields)) if (fields[k] != null && fields[k] !== s.fields[k] && !validValue(s.id, k, fields[k])) delete fields[k];
  const hist = [...(s.history || [])]; for (const k of Object.keys(fields)) if (s.fields[k] !== fields[k] && !hist.includes(k)) hist.push(k);
  const next = nextAsk({ ...s, fields, history: hist, batchPrompt: repeatedSchemeRequest ? s.batchPrompt : false }, l);
  if (s.asking === 'incidentDate' && next.form?.asking === 'incidentDate' && raw.trim()) {
    next.msgs = [m(L(l, 'Tareekh samajh nahi aayi. Jaise “7 December 2026” ya “aaj” boliye.', 'I couldn’t read the date. Say a date like “7 December 2026” or “today”.', 'तारीख़ समझ नहीं आई। कृपया “7 दिसंबर 2026” या “आज” जैसे बोलें।'))];
  }
  if (s.asking === 'age' && next.form?.stage === 'collect' && next.form.asking === 'age' && raw.trim() && !repeatedSchemeRequest) {
    const [min, max] = ageRange(s.id);
    next.msgs = [m(L(l,
      'Umar poore saalon mein ' + min + ' se ' + max + ' ke beech batayein.',
      'Please say the age in whole years, from ' + min + ' to ' + max + '.',
      'कृपया उम्र पूरे सालों में ' + min + ' से ' + max + ' के बीच बताइए।'))];
  }
  return repeatedSchemeRequest ? labelSchemeApplication(next, s.id, l) : next;
}

function results(s, l) {
  const sv = SERVICES[s.id], f = s.fields;
  if (sv.results === 'jobs') {
    const list = searchJobs({ qualLevel: qualLevelOf(f.qualification), age: f.age }).slice(0, 6);
    const text = L(l, `Aapki qualification (${f.qualification}) aur umar (${f.age}) ke hisaab se yeh categories sambhav hain (sample jaankari, live vacancy nahi). Details ke liye dabaiye:`, `Based on your qualification (${f.qualification}) and age (${f.age}), these categories may suit you (sample information, not live vacancies). Tap one for details:`, `आपकी योग्यता (${f.qualification}) और उम्र (${f.age}) के हिसाब से ये श्रेणियां संभव हैं (नमूना जानकारी, लाइव रिक्ति नहीं)। विवरण के लिए दबाइए:`);
    return { form: null, jobProfile: { age: f.age, qualification: f.qualification }, msgs: [m(list.length ? text : jobMismatch(f, JOBS, l), { actions: list.map((j) => ({ label: j.title, cmd: 'prepare', value: `job:info:${j.id}` })) })] };
  }
  const rows = Object.keys(RULES).map((id) => ({ id, name: ALL[id].name, ...RULES[id](f) })).filter((r) => r.ok !== false);
  rows.sort((a, b) => (s.target === b.id) - (s.target === a.id) || (b.ok === true) - (a.ok === true));
  const head = s.target && RULES[s.target] ? `${ALL[s.target].name}: ${RULES[s.target](f).ok === false ? 'unlikely based on your answers — ' : 'may be eligible — '}${RULES[s.target](f).why}.\n` : '';
  const body = rows.length ? rows.map((r) => `• ${r.name}: ${r.ok ? 'may be eligible' : 'possible'} — ${r.why}`).join('\n') : 'No scheme matched your answers in the sample rules.';
  return { form: null, msgs: [m(`${head}${body}\nThis is a PRELIMINARY check only. Official verification decides eligibility; BolSeva cannot guarantee any benefit.`, { actions: rows.slice(0, 5).map((r) => ({ label: `${r.name}: ${L(l, 'Kaise apply karein', 'How to apply', 'कैसे आवेदन करें')}`, cmd: 'prepare', value: `scheme:info:${r.id}` })) })] };
}
const requestTitle = (form, service) => form.complaintType ? `${form.complaintType} complaint (demo)` : service.title;

function commit(s, sv, portal) {
  const fields = Object.fromEntries(Object.entries(s.fields).filter(([k]) => sv.fields.includes(k)));
  if (s.draftId) {
    const status = findRequest(s.draftId)?.status;
    return status ? updateRequest(s.draftId, { status: status === 'awaiting' || status === 'draft' ? 'submitted' : status, fields }) : null;
  }
  return createRequest({ prefix: sv.prefix, title: requestTitle(s, sv), fields, portal, formId: s.id });
}
export function saveDraft(f) {
  const sv = f && SERVICES[f.id]; if (!sv || sv.results || f.stage === 'safety') return null;
  const fields = Object.fromEntries(sv.fields.filter((k) => f.fields[k] != null).map((k) => [k, f.fields[k]]));
  if (!Object.keys(fields).length) return null;
  if (f.draftId) {
    const saved = findRequest(f.draftId);
    if (saved?.status === 'awaiting' || saved?.status === 'draft') updateRequest(f.draftId, { fields, status: 'awaiting' });
    return saved;
  }
  return createRequest({ prefix: sv.prefix, title: requestTitle(f, sv), fields, portal: f.portal || sv.portal, status: 'awaiting', formId: f.id });
}
export function resume(rec, l, edit = false) {
  const sv = SERVICES[rec.formId]; if (!sv) return null;
  const fields = Object.fromEntries(sv.fields.map((key) => [key, rec.fields[key]]).filter(([, value]) => value != null));
  for (const k of Object.keys(fields)) {
    if (k === 'newMobile' && /^XXXXXXXX\d{2}$/.test(fields[k])) continue;
    if (!validValue(rec.formId, k, fields[k])) delete fields[k];
  }
  const category = rec.formId === 'police_complaint' && POLICE.find((c) => rec.title.startsWith(`${c.title} complaint`));
  const state = { id: rec.formId, fields, stage: 'collect', history: [], draftId: rec.id, complaintType: category?.title,
    existingApplication: !['draft', 'awaiting'].includes(rec.status) };
  return edit ? editPrompt(state, l) : nextAsk(state, l);
}
export const reprompt = (s, l) => {
  if (s.stage === 'chooseEdit' || s.stage === 'editValue') return editPrompt(s, l, s.editKey);
  if (s.stage === 'review') return review(s, l);
  return s.stage === 'collect' ? nextAsk(s, l) : { form: s, msgs: [] };
};
export function searchCatalog(q) {
  const p = prep(q || ''); if (p.length < 2) return [];
  const out = [], add = (label, value, type, text) => { if (prep(text).includes(p)) out.push({ label, value, type }); };
  for (const [id, d] of Object.entries(DOCS)) add(d.title, `doc:menu:${id}`, 'Document', `${d.title} ${d.kw.join(' ')}`);
  for (const j of JOBS) add(j.title, `job:info:${j.id}`, 'Job', `${j.title} ${j.kw.join(' ')} ${j.cat} ${j.org}`);
  for (const c of POLICE) add(c.title, 'complaint:' + c.id, 'Complaint', [c.title, ...c.kw].join(' '));
  for (const [id, sc] of Object.entries(ALL)) add(sc.name, `scheme:info:${id}`, 'Scheme', `${sc.name} ${(sc.kw || []).join(' ')}`);
  return out.slice(0, 8);
}
export function step(s, inp, l) {
  const text = inp.text || '', p = prep(text), cmd = inp.cmd;
  const has = (...w) => w.some((x) => new RegExp(`(?<=^|\\s)${prep(x)}(?=\\s|$)`).test(p));
  if (cmd === 'cancel' || has('cancel', 'रद्द', 'band karo')) return { form: null, msgs: [m(L(l, 'Application cancel kar di gayi. Kuch save nahi hua.', 'Application cancelled. Nothing was saved.', 'आवेदन रद्द किया गया। कुछ सेव नहीं हुआ।'))] };
  if (hasSensitive(text)) return { form: s, msgs: [m(L(l, 'Kripya Aadhaar/PAN number ya OTP na batayein. BolSeva ise kabhi nahi maangta. Maine use nahi liya.', 'Please do not share Aadhaar/PAN numbers or OTPs. BolSeva never asks for them, and I did not keep it.', 'कृपया आधार/पैन नंबर या ओटीपी न बताएं। बोलसेवा इन्हें कभी नहीं मांगता। मैंने इसे नहीं रखा।'))] };
  if (s.stage === 'complaintCategory') {
    const options = POLICE.filter((c) => s.options.includes(c.id));
    const candidates = complaintMatches(text).filter((c) => s.options.includes(c.id));
    const selected = cmd === 'complaint_type' ? options.find((c) => c.id === inp.value) : candidates.length === 1 ? candidates[0] : null;
    const seed = !s.seed && !cmd && text.trim() ? text : s.seed;
    return selected ? startComplaint({ ...s, seed }, selected, l) : chooseComplaint(s, options, l);
  }
  if (s.stage === 'safety') {
    if (cmd === 'unsafe' || has('nahi', 'not safe', 'khatra', 'asurakshit', 'bachao', 'नहीं', 'खतरा')) return begin('emergency', '', l);
    if (cmd === 'safe' || has('haan', 'yes', 'surakshit', 'safe', 'हां', 'हाँ', 'सुरक्षित')) return collect({ ...s, stage: 'collect' }, s.seed || '', l);
    return { form: s, msgs: [m(L(l, 'Kya aap abhi surakshit hain? "haan" ya "nahi" boliye.', 'Are you safe right now? Say "yes" or "no".', 'क्या आप अभी सुरक्षित हैं? "हाँ" या "नहीं" बोलिए।'))] };
  }
  const keys = SERVICES[s.id].fields;
  if (cmd === 'editfield' && keys.includes(inp.value)) return editPrompt(s, l, inp.value);
  if (cmd === 'edit') return editPrompt(s, l);
  if (s.stage === 'editValue' && !isCorrection(text)) return applyEdit(s, s.editKey, text, l);
  const correction = isCorrection(text);
  const replacement = text.match(/(?:\s+to\s+|\s+बदलकर\s+|(?<!घटना)\s+की जगह\s+|\s+(?:nahi|नहीं|not)\s*,?\s*)(.+)$/i);
  if (correction || s.stage === 'chooseEdit' || (replacement && has('nahi', 'नहीं', 'not', 'की जगह'))) {
    const key = keys.filter((k) => hasKw(p, LABEL[k])).sort((a, b) => LABEL[b][0].length - LABEL[a][0].length)[0]
      || detailClauses(`${text} `).map(([label]) => scoreField(label)).find((field) => keys.includes(field))
      || keys.find((k) => KEYS[k]?.test(text));
    if (key && replacement) return applyEdit(s, key, replacement[1], l);
    if (key || correction || s.stage === 'chooseEdit') return editPrompt(s, l, key);
  }
  if (s.stage === 'review') {
    if (cmd === 'confirm' || REVIEW_AGREEMENTS.has(p) || /^(?:(?:yes|han|ha)(?: please| confirm(?: it| karein| karo)?)?|confirm(?: it| karein| karo)?|हा|हां|(?:हां )?(?:कंफर्म|कन्फर्म)(?: करें| करो)?|पुष्टि करें)$/.test(p)) {
      if (missing(s).length) return nextAsk(s, l);
      const sv = SERVICES[s.id], portal = s.portal || sv.portal, rec = commit(s, sv, portal);
      if (!rec) return { form: null, msgs: [m(L(l, 'Yeh demo application ab available nahi hai. Naya form shuru karein.', 'This demo application is no longer available. Start a new form.', 'यह डेमो आवेदन अब उपलब्ध नहीं है। नया फ़ॉर्म शुरू करें।'))] };
      const spokenNumber = rec.applicationNumber.split('').join(' ');
      const receipt = L(l, `Demo mein application ${rec.applicationNumber} save ho gayi (${rec.id}). Agla kadam: ${sv.official}`, `Demo application ${rec.applicationNumber} saved (${rec.id}). Next step: ${sv.official}`, `डेमो आवेदन ${rec.applicationNumber} सेव हो गया (${rec.id})। अगला कदम: ${sv.official}`);
      const speak = L(l, `Demo application number ${spokenNumber}. Is number se status check kar sakte hain.`, `Demo application number ${spokenNumber}. Use this number to check its status.`, `डेमो आवेदन संख्या ${spokenNumber}। इस नंबर से स्टेटस देख सकते हैं।`);
      const category = s.id === 'police_complaint' && POLICE.find((c) => c.title === s.complaintType);
      const newForm = category ? `complaint:${category.id}` : s.id;
      const actions = [
        { label: 'Check status', cmd: 'check_application', value: rec.applicationNumber },
        { label: sv.prefix === 'JOB' ? JOB_APPLY_LABEL : 'Create a new one', cmd: 'prepare', value: `create:${newForm}` },
        { label: 'Update', cmd: 'update_request', value: rec.id },
      ];
      return { form: null, msgs: [m(receipt, { speak, card: { type: 'ticket', rec }, actions })] };
    }
  }
  if (cmd === 'restart' || has('start again', 'restart', 'shuru se', 'फिर से शुरू')) return begin(s.id, '', l);
  if (has('pichla', 'previous', 'undo', 'hata do', 'हटा', 'go back', 'peeche', 'wapas', 'पीछे')) { const k = (s.history || []).slice(-1)[0]; if (k) return nextAsk({ ...s, fields: { ...s.fields, [k]: null }, history: s.history.slice(0, -1) }, l); }
  if (has('form dikhao', 'dikhao', 'show form', 'details batao')) return review(s, l);
  if (!cmd && s.id === 'police_complaint' && s.stage === 'collect' && !s.complaintType && !s.fields.incidentDescription) {
    const category = POLICE.find((c) => c.kw.some((word) => prep(word) === p));
    if (category) return startComplaint({ ...s, seed: text, asking: null }, category, l);
  }
  return collect(s, text, l);
}
