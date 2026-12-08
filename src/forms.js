// Schema-driven voice-to-form engine. New services are added by adding an entry to SERVICES (fields + keywords + portal).
import { prep, parseIncome, parseName } from './nlu.js';
import { createRequest, updateRequest, findRequest, hasSensitive, stripSensitive } from './apps.js';
import { SCHEMES } from './data.js';
import { JOBS, SCHEME_GUIDANCE, SCHEME_PORTAL, RULES, OCC, searchJobs, jobNote, qualLevelOf } from './catalog.js';
const ALL = SCHEMES;

export const PORTALS = { uidai: 'https://uidai.gov.in/', upsc: 'https://upsc.gov.in/', state: 'https://web.umang.gov.in/', licence: 'https://parivahan.gov.in/', emergency: 'https://112.gov.in/' };
const STATE_NAMES = { haryana: 'Haryana', हरियाणा: 'Haryana', punjab: 'Punjab', पंजाब: 'Punjab', delhi: 'Delhi', दिल्ली: 'Delhi', rajasthan: 'Rajasthan', राजस्थान: 'Rajasthan', 'uttar pradesh': 'Uttar Pradesh', 'उत्तर प्रदेश': 'Uttar Pradesh', bihar: 'Bihar', बिहार: 'Bihar', maharashtra: 'Maharashtra', महाराष्ट्र: 'Maharashtra', gujarat: 'Gujarat', गुजरात: 'Gujarat', 'madhya pradesh': 'Madhya Pradesh' };
Object.assign(STATE_NAMES, { karnataka: 'Karnataka', कर्नाटक: 'Karnataka' });
const CITY_STATE = { gurgaon: 'Haryana', gurugram: 'Haryana', hisar: 'Haryana', karnal: 'Haryana', panipat: 'Haryana', ludhiana: 'Punjab', jaipur: 'Rajasthan', lucknow: 'Uttar Pradesh', patna: 'Bihar', pune: 'Maharashtra', bangalore: 'Karnataka', bengaluru: 'Karnataka', बेंगलुरु: 'Karnataka' };
const QUALS = [[/b\.?\s?tech|b\.?\s?e\b|बी\.?\s?टेक/i, 'B.Tech', 3], [/b\.?\s?sc|bsc/i, 'B.Sc', 3], [/\bb\.?\s?a\b/i, 'B.A.', 3], [/b\.?\s?com/i, 'B.Com', 3], [/mba|m\.?\s?tech|m\.?\s?sc|\bm\.?\s?a\b/i, 'Post-graduate', 4], [/graduat\w*|स्नातक/i, 'Graduate', 3], [/12th|बारहवीं|twelfth/i, '12th pass', 2], [/10th|दसवीं|tenth/i, '10th pass', 1]];
const STREAMS = [[/computer science|cse|कंप्यूटर साइंस/i, 'Computer Science'], [/mechanical/i, 'Mechanical'], [/civil/i, 'Civil'], [/electrical/i, 'Electrical'], [/commerce/i, 'Commerce'], [/arts/i, 'Arts']];
const stateOf = (t) => { const p = prep(t); for (const [k, v] of Object.entries(STATE_NAMES)) if (hasKw(p, [k])) return v; return null; };

// Speech transcripts can omit punctuation between labeled details.
const DETAIL_START = /(?:^|[\s,।;.!?])(?:(?:मेरा|मेरी|मेरे|mera|meri|mere|my)\s+)?(new address|naya address|नया पता|नया address|new name|naya naam|नया नाम|name|naam|नाम|age|umar|उम्र|आयु|qualification|yogyata|योग्यता|address|pata|पता|(?:(?:annual|family|saalana|सालाना|पारिवारिक)\s+)*(?:income|aamdani|आमदनी|आय|कमाई)|state|rajya|राज्य|incident location|घटना की जगह|incident description|घटना का विवरण|evidence|सबूत|persons involved|शामिल लोग|correction|district|zila|jila|ज़िला|जिला|preferred post|preferred service|पसंदीदा पद|witness|गवाह|accused|आरोपी)\s+/giu;
const DETAIL_FIELDS = {
  address: /^(address|pata|पता)$/i,
  newAddress: /^(new address|naya address|नया पता|नया address)$/i,
  qualification: /^(qualification|yogyata|योग्यता)$/i,
  incidentLocation: /^(incident location|घटना की जगह)$/i,
  incidentDescription: /^(incident description|घटना का विवरण)$/i,
  evidence: /^(evidence|सबूत)$/i,
  persons: /^(persons involved|शामिल लोग)$/i,
  correction: /^correction$/i,
  witness: /^(witness|गवाह)$/i,
  accused: /^(accused|आरोपी)$/i,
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

// Pulls every field it can out of one sentence. Never guesses: a field is only returned if the sentence says it.
export function extract(raw) {
  const text = stripSensitive(raw), f = {};
  const clauses = detailClauses(text);
  const nm = clauses.find(([label]) => /^(?:name|naam|नाम)$/i.test(label));
  const name = nm?.[1].split(/[,।;]|\s+(?:is|hai|है|hoon|hun|and|aur|और|main|मैं)(?=\s|[,.।;!?]|$)/i)[0];
  if (name && !/\b(change|karo|karwana|karna|karwani|badlo|badalna|badal|update|sudhar|correction|correct|banwana|badalwana)\b|बदल|करवाना|करना|सुधार/i.test(name)) { const v = name.trim().replace(/\.$/, ''); if (valid.name(v)) f.name = v; }
  const ag = text.match(/(?<![a-z])(?:age|umar|उम्र|आयु)\s*(?:is|hai|है)?\s*([^\s,]+)/i) || text.match(/([^\s,]+)\s+(?:saal|sal|साल|years?|वर्ष)/i);
  if (ag) { const v = parseIncome(ag[1]); if (v && v >= 14 && v <= 100) f.age = v; }
  const income = clauses.filter(([label]) => /(?:income|aamdani|आमदनी|आय|कमाई)$/i.test(label)).map(([, value]) => parseIncome(value)).find((value) => value > 0);
  if (income) f.annualIncome = income;
  const live = text.match(/(?:main|mai|मैं|i live in)\s+(.+?)\s+(?:mein|me|में|rehta|rehti|रहता|रहती)/i) || text.match(/^(?!.*\b(?:naam|name|income|age)\b)(.+?)\s+(?:mein|me|में)\s+(?:rehta|rehti|rehte|रहता|रहती|रहते)/i);
  if (live) { const place = live[1].replace(/,/g, ' ').trim(); const st = stateOf(place); const rest = place.split(/\s+/).filter((w) => !stateOf(w)).join(' '); if (rest) { f.address = rest; f.city = rest.split(/\s+/).pop(); } if (st) f.state = st; }
  const nn = text.match(/(?:naya naam|new name|नया नाम)\s+(.+?)(?:\s+(?:hai|है))?\s*$/i); if (nn) f.newName = nn[1].replace(/[.,।]$/, '').trim();
  const ph = text.match(/(?<!\d)([6-9]\d{9})(?!\d)/); if (ph) f.newMobile = ph[1];
  const dm = text.match(/\d{1,2}[\/.-]\d{1,2}[\/.-]\d{4}/); if (dm) f.newDob = extractDate(dm[0]);
  { const pp = prep(text); for (const [k, kws] of Object.entries(OCC)) if (hasKw(pp, kws)) { f.occupation = k; break; }
    if (hasKw(pp, ['female', 'mahila', 'woman', 'ladki', 'aurat', 'महिला', 'औरत', 'लड़की'])) f.gender = 'female'; else if (hasKw(pp, ['male', 'purush', 'aadmi', 'ladka', 'पुरुष', 'आदमी', 'लड़का'])) f.gender = 'male';
    if (hasKw(pp, ['zameen nahi', 'khet nahi', 'no land', 'bhumihin', 'जमीन नहीं', 'भूमिहीन'])) f.landOwner = false; else if (hasKw(pp, ['khet hai', 'zameen hai', 'own land', 'जमीन है', 'खेत है', 'land hai'])) f.landOwner = true; }
  const dt = extractDate(text); if (dt) f.incidentDate = dt;
  for (const [label, value] of clauses) {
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
  for (const [re, label] of STREAMS) if (re.test(f.qualification || text)) { f.stream = label; break; }
  for (const [re, label, lvl] of QUALS) if (re.test(f.qualification || text)) { f.qualification = f.stream ? `${label} ${f.stream}` : label; f.qualLevel = lvl; break; }
  const district = clauses.find(([label]) => /^(district|zila|jila|जिला|ज़िला)$/i.test(label));
  if (district?.[1]) f.district = district[1];
  const post = clauses.find(([label]) => /^(preferred post|preferred service|पसंदीदा पद)$/i.test(label));
  const civil = text.match(/\b(IAS|IPS|IFS)\s+(?:officer|banna|role)|(?:आईएएस|आईपीएस|आईएफएस)(?=\s|$)/i);
  const role = text.match(/\b(?:station master|goods guard|track maintainer|probationary officer|junior associate|sub[ -]inspector|constable|agniveer|tradesman)\b/i);
  if (post?.[1] || civil || role) f.preferredPost = post?.[1] || (civil && (civil[1] || civil[0]).toUpperCase()) || role[0];
  const time = text.match(/(?<!\d)(?:(?:shaam|subah|raat|dopahar|शाम|सुबह|रात|दोपहर)\s+)?(?:\d{1,2}(?::[0-5]\d)?|[a-z]+|[\u0900-\u097f]+)\s+(?:baje|बजे|am|pm)(?=\s|[.,।]|$)|(?<!\d)\d{1,2}:[0-5]\d(?!\d)/i);
  if (time) f.incidentTime = time[0];
  const near = text.match(/(?:\bbaje\s+|बजे\s+|\b(?:am|pm)\s+)([^,.।]+?\s+(?:ke paas|के पास|mein|में))(?=\s|[,.।]|$)/i)
    || text.match(/\b(?:near|outside|at)\s+((?!\d)[^,.।]+?)(?=\s+(?:at\s+\d|when|while|yesterday|today|last night|two people|someone)|[,.।]|$)/i);
  if (!f.incidentLocation && near) f.incidentLocation = near[1].trim();
  const persons = text.match(/(?:\d+|ek|do|teen|one|two|three|एक|दो|तीन)\s+(?:logon|log|people|persons|लोगों|लोग)(?=\s|[,.।]|$)/i);
  if (persons) f.persons = persons[0];
  const witness = text.split(/[.!?।]+/u).find((part) => /witness|gawah|maujood|गवाह|मौजूद/i.test(part));
  if (witness) f.witness ||= witness.trim();
  if (ph && /contact|phone|mobile|संपर्क|फोन|मोबाइल/i.test(text)) f.contact = ph[1];
  return f;
}

export const POLICE = [
  { id: 'theft', title: 'Theft', kw: ['theft','stolen','chori','चोरी'] },
  { id: 'harassment', title: 'Harassment', kw: ['harassment','harass','harassed','harassing','pareshan','chhed','उत्पीड़न','परेशान','छेड़छाड़'] },
  { id: 'attack', title: 'Attack', high: true, kw: ['attack','attacked','hamla','hamle','हमला'] },
  { id: 'assault', title: 'Assault', high: true, kw: ['assault','maarpeet','marpit','मारपीट','maara','मारा'] },
];
const hasKw = (p, kws) => kws.some((k) => new RegExp('(?<=^|\\s)' + prep(k) + '(?=\\s|$)').test(p));
const complaintMatches = (raw) => POLICE.filter((c) => hasKw(prep(raw), c.kw));
export const classifyPolice = (raw) => complaintMatches(raw)[0] || null;
export const isEmergency = (raw) => hasKw(prep(raw), ['bachao', 'बचाओ', 'emergency', 'इमरजेंसी', '112', 'jaan ka khatra', 'जान का खतरा', 'abhi maar rahe']);
const REL = { aaj: 0, today: 0, आज: 0, kal: -1, yesterday: -1, कल: -1, parso: -2, परसों: -2 };
const MONTHS = [
  'january|jan|जनवरी', 'february|feb|फरवरी|फ़रवरी', 'march|mar|मार्च',
  'april|apr|अप्रैल', 'may|मई', 'june|jun|जून', 'july|jul|जुलाई',
  'august|aug|अगस्त', 'september|sep|sept|सितंबर|सितम्बर',
  'october|oct|अक्टूबर', 'november|nov|नवंबर|नवम्बर', 'december|dec|दिसंबर|दिसम्बर',
];
const SPOKEN_DATE = new RegExp(`(?<!\\d)(\\d{1,2})\\s+(${MONTHS.join('|')})\\.?\\s+(\\d{4})(?!\\d)`, 'iu');
export function extractDate(t, now = new Date()) {
  const text = t.normalize('NFC').replace(/[०-९]/g, (digit) => String('०१२३४५६७८९'.indexOf(digit)));
  const numeric = text.match(/(?<!\d)(\d{1,2})(?:\s*[/.-]\s*|\s+)(\d{1,2})(?:\s*[/.-]\s*|\s+)(\d{4})(?!\d)/);
  const spoken = numeric ? null : text.match(SPOKEN_DATE);
  if (numeric || spoken) {
    const [, day, month, year] = numeric || spoken;
    const monthNumber = numeric ? Number(month) : MONTHS.findIndex((names) => names.split('|').includes(month.toLowerCase())) + 1;
    const iso = `${year}-${String(monthNumber).padStart(2, '0')}-${day.padStart(2, '0')}`;
    const date = new Date(iso);
    return !Number.isNaN(date.getTime()) && date.toISOString().slice(0, 10) === iso ? iso : null;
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
  const a = h('status','स्टेटस','स्थिति') ? 'status' : h('renewal','renew','navinikaran','नवीनीकरण','रिन्यू') ? 'renewal' : certificate && h('correction','correct','update','sudhar','सुधार','बदलना') ? 'correction' : h('apply','application form','banwana','बनवाना','बनवानी','आवेदन') && !h('change','update','badal','badalwana','बदलवाना','सुधार') ? 'new' : docAction(raw);
  if (d === 'income' && (!a || a === 'new')) return 'income_certificate';
  if (a === 'update' || !a) return `doc:menu:${d}`;
  if (!D.actions.includes(a)) return `doc:na:${d}:${a}`;
  if (FORM_FIELDS[a]) return LEGACY[`${d}:${a}`] || `doc_${d}_${a}`;
  return `doc:info:${d}:${a}`;
};
const L = (l, hl, en, hi) => (l === 'en' ? en : l === 'hi' ? hi || hl : hl);
export const SERVICES = {
  income_certificate: { prefix: 'SVC', title: 'Income Certificate', fields: ['name', 'age', 'address', 'district', 'state', 'annualIncome'], optional: ['age', 'district'], portal: PORTALS.state, official: 'Apply via your state e-District / service portal (find it on UMANG). Identity verification, document upload and any fee happen there.' },
  aadhaar_address: { prefix: 'DOC', title: 'Aadhaar address update', fields: ['name', 'newAddress'], portal: PORTALS.uidai, official: 'Address updates are done on the UIDAI portal (myAadhaar) with OTP login and a supporting document. BolSeva never handles OTPs or your Aadhaar number.' },
  police_complaint: { prefix: 'CMP', title: 'Police complaint (draft)', fields: ['complaintCategory', 'name', 'address', 'incidentDescription', 'incidentDate', 'incidentTime', 'incidentLocation', 'persons', 'accused', 'witness', 'evidence', 'contact'], optional: ['address','incidentTime','persons','accused','witness','evidence','contact'], portal: PORTALS.emergency, official: 'This is a complaint DRAFT and a local BolSeva ticket. It is NOT an FIR and has not been sent to the police. To register an FIR, visit your nearest police station or your state police citizen portal. In danger, call 112.' },
  upsc_cse: { prefix: 'JOB', title: 'UPSC Civil Services (IAS/IPS/IFS)', fields: ['name', 'age', 'qualification', 'state', 'preferredPost'], optional: ['preferredPost'], portal: PORTALS.upsc, official: 'Apply only on the official UPSC website when the notification is open. Check dates and fees there; BolSeva has no live vacancy data.' },
};
for (const j of JOBS) if (j.id !== 'upsc_cse') SERVICES['job_' + j.id] = { prefix: 'JOB', title: j.title, fields: ['name', 'age', 'qualification', 'state', 'preferredPost'], optional: ['preferredPost'], portal: j.portal, job: j, official: `Apply only on the official website (${j.org}) when the notification is open. Check dates, fee and eligibility there; BolSeva has no live vacancy data.` };
SERVICES.upsc_cse.job = JOBS.find((j) => j.id === 'upsc_cse');
for (const [id, sc] of Object.entries(ALL)) SERVICES['scheme_' + id] = { prefix: 'SCH', title: `${sc.name}: application assistance`, fields: ['name', 'age', 'state', 'annualIncome'], portal: SCHEME_PORTAL[id] || sc.portal, official: SCHEME_GUIDANCE[id] };
SERVICES.job_search = { prefix: 'JOB', title: 'Job search', fields: ['qualification', 'age'], results: 'jobs', portal: 'https://www.ncs.gov.in/' };
SERVICES.scheme_screen = { prefix: 'SCH', title: 'Scheme eligibility check', fields: ['occupation', 'age', 'gender', 'landOwner'], when: { landOwner: (f) => f.occupation === 'farmer' }, results: 'schemes', portal: 'https://www.myscheme.gov.in/' };
for (const [d, D] of Object.entries(DOCS)) for (const a of Object.keys(FORM_FIELDS)) if (D.actions.includes(a) && !LEGACY[`${d}:${a}`]) SERVICES[`doc_${d}_${a}`] = { prefix: 'DOC', title: `${D.title}: ${ACT_TITLE[a]}`, fields: FORM_FIELDS[a], portal: D.portal, choice: true, official: DOC_OFFICIAL(d) };
SERVICES.aadhaar_address.choice = true;
const LABEL = { district: ['District','Zila','ज़िला'], preferredPost: ['Preferred post','Pasand ka pad','पसंदीदा पद'], complaintCategory: ['Complaint category','Shikayat ka prakar','शिकायत का प्रकार'], incidentTime: ['Incident time','Ghatna ka samay','घटना का समय'], witness: ['Witness','Gawah','गवाह'], accused: ['Accused details','Aaropi','आरोपी'], contact: ['Contact','Sampark','संपर्क'], occupation: ['Occupation', 'Vyavsaay', 'व्यवसाय'], gender: ['Gender', 'Ling', 'लिंग'], landOwner: ['Own farmland', 'Apni zameen', 'अपनी ज़मीन'], newName: ['New name', 'Naya naam', 'नया नाम'], newMobile: ['New mobile number', 'Naya mobile number', 'नया मोबाइल नंबर'], newDob: ['Correct date of birth', 'Sahi janm tithi', 'सही जन्म तिथि'], incidentDescription: ['What happened (your words)', 'Kya hua (aapke shabd)', 'क्या हुआ (आपके शब्द)'], incidentDate: ['Incident date', 'Ghatna ki tareekh', 'घटना की तारीख'], incidentLocation: ['Incident location', 'Ghatna ki jagah', 'घटना की जगह'], persons: ['Persons involved', 'Shaamil log', 'शामिल लोग'], evidence: ['Witness / evidence', 'Gawah / saboot', 'गवाह / सबूत'], name: ['Name', 'Naam', 'नाम'], address: ['Address', 'Pata', 'पता'], state: ['State', 'State', 'राज्य'], annualIncome: ['Annual income', 'Saalana aamdani', 'सालाना आमदनी'], newAddress: ['New address', 'Naya pata', 'नया पता'], correction: ['What to correct', 'Kya sudhaarna hai', 'क्या सुधारना है'], age: ['Age', 'Umar', 'उम्र'], qualification: ['Qualification', 'Yogyata', 'योग्यता'] };
const ASK = { district: ['Which district?','Kaun sa zila?','कौन सा ज़िला?'], preferredPost: ['Which post do you prefer?','Kaunsa pad chahte hain?','आप कौन सा पद चाहते हैं?'], complaintCategory: ['Which complaint category?','Shikayat ka prakar?','शिकायत का प्रकार क्या है?'], incidentTime: ['What time?','Kitne baje?','कितने बजे?'], witness: ['Who witnessed it?','Gawah kaun tha?','गवाह कौन था?'], accused: ['Who was involved?','Aaropi kaun tha?','आरोपी कौन था?'], contact: ['What fictional contact should be recorded?','Demo sampark kya hai?','डेमो संपर्क क्या है?'], occupation: ['What do you do? (farmer, student, artisan, worker, business)', 'Aap kya kaam karte hain? (kisan, student, karigar, mazdoor, business)', 'आप क्या काम करते हैं? (किसान, छात्र, कारीगर, मज़दूर, व्यापार)'], gender: ['Are you male or female?', 'Aap purush hain ya mahila?', 'आप पुरुष हैं या महिला?'], landOwner: ['Do you own farmland? (yes or no)', 'Kya aapke naam par kheti ki zameen hai? (haan ya nahi)', 'क्या आपके नाम पर खेती की ज़मीन है? (हाँ या नहीं)'], newName: ['What is the new name, exactly as it should appear?', 'Naya naam kya hona chahiye, jaisa likhna hai?', 'नया नाम क्या होना चाहिए, जैसा लिखना है?'], newMobile: ['Tell me the new mobile number.', 'Naya mobile number batayein.', 'नया मोबाइल नंबर बताइए।'], newDob: ['What is the correct date of birth? (for example 15/03/1998)', 'Sahi janm tithi kya hai? (jaise 15/03/1998)', 'सही जन्म तिथि क्या है? (जैसे 15/03/1998)'], incidentDescription: ['Please describe what happened.', 'Kripya batayein kya hua.', 'कृपया बताइए क्या हुआ।'], incidentDate: ['When did it happen? (for example today, yesterday or 15/03/2026)', 'Yeh kab hua? (jaise aaj, kal ya 15/03/2026)', 'यह कब हुआ? (जैसे आज, कल या 15/03/2026)'], incidentLocation: ['Where did it happen?', 'Yeh kahan hua?', 'यह कहाँ हुआ?'], persons: ['Who was involved, if you know? (say "skip" if not)', 'Kaun kaun shaamil tha, agar pata ho? (na pata ho to "skip" boliye)', 'कौन-कौन शामिल था, अगर पता हो? (न पता हो तो "skip" बोलिए)'], evidence: ['Any witness or evidence? (say "skip" if none)', 'Koi gawah ya saboot? (na ho to "skip" boliye)', 'कोई गवाह या सबूत? (न हो तो "skip" बोलिए)'], name: ['What is your name?', 'Aapka naam kya hai?', 'आपका नाम क्या है?'], address: ['Which address do you live at?', 'Aap kis pate par rehte hain?', 'आप किस पते पर रहते हैं?'], state: ['Which state?', 'Kaun sa state?', 'कौन सा राज्य?'], annualIncome: ['What is your annual family income?', 'Aapki saalana family income kitni hai?', 'आपकी सालाना पारिवारिक आमदनी कितनी है?'], newAddress: ['Tell me the new address.', 'Naya address batayein.', 'नया पता बताइए।'], correction: ['What needs to be corrected (name, date of birth, address)?', 'Kya sudhaarna hai (naam, janm tithi, pata)?', 'क्या सुधारना है (नाम, जन्म तिथि, पता)?'], age: ['What is your age?', 'Aapki umar kitni hai?', 'आपकी उम्र कितनी है?'], qualification: ['What is your highest qualification (for example B.Tech)?', 'Aapki sabse badi qualification kya hai (jaise B.Tech)?', 'आपकी सबसे बड़ी योग्यता क्या है (जैसे बी.टेक)?'] };
const lab = (k, l) => LABEL[k][l === 'en' ? 0 : l === 'hi' ? 2 : 1], ask = (k, l) => ASK[k][l === 'en' ? 0 : l === 'hi' ? 2 : 1];
const KEYS = { name: /naam|name|नाम/i, address: /address|pata|पता/i, annualIncome: /income|aamdani|आमदनी/i, age: /age|umar|उम्र/i, newAddress: /address|pata|पता/i, state: /state|rajya|राज्य/i, qualification: /qualification|yogyata|योग्यता/i };
const EDIT_WORDS = ['edit', 'update', 'change', 'galat', 'wrong', 'badlo', 'badal', 'sudhar', 'बदलो', 'बदलें', 'बदलना', 'बदलकर', 'गलत', 'सुधारो', 'सुधारें', 'ठीक करो', 'अपडेट', 'एडिट'];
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
  const value = (key === 'complaintCategory' ? classifyPolice(raw)?.title : e[key]) ?? alternate ?? (!detailClauses(raw).length ? parseAnswer(key, raw) : undefined);
  if (value == null || (valid[key] && !valid[key](value))) return editPrompt(s, l, key);
  const fields = { ...s.fields, [key]: value };
  if (key === 'qualification') fields.qualLevel = e.qualLevel ?? qualLevelOf(value);
  if (key === 'state') delete fields.stateInferred;
  if (key === 'address' && s.fields.stateInferred) {
    delete fields.state;
    delete fields.stateInferred;
    const location = extract(`address ${value}`);
    if (location.state) { fields.state = location.state; fields.stateInferred = location.stateInferred; }
  }
  return nextAsk({ ...s, fields, editKey: null, history: [...(s.history || []).filter((k) => k !== key), key] }, l);
}
const fmt = (k, v) => (typeof v === 'boolean' ? (v ? 'Yes' : 'No') : k === 'newMobile' ? 'XXXXXXXX' + String(v).slice(-2) : k === 'annualIncome' ? 'Rs. ' + Number(v).toLocaleString('en-IN') : v);
const valid = { complaintCategory: (v) => POLICE.some((c) => c.title === v), gender: (v) => ['male', 'female'].includes(v), occupation: (v) => !!v, newMobile: (v) => /^[6-9]\d{9}$/.test(v), newDob: (v) => /^\d{4}-\d{2}-\d{2}$/.test(v) && new Date(v) < new Date() && !isNaN(new Date(v)), name: (v) => /^[^\d]{2,}$/.test(v), age: (v) => v >= 14 && v <= 100, annualIncome: (v) => v > 0 };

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
const JOB_SEARCH = ['sarkari naukri', 'सरकारी नौकरी', 'government job', 'government jobs', 'govt job', 'naukri', 'नौकरी', 'recruitment', 'bharti', 'भर्ती', 'jobs', 'job'];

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
  if (sid && !statusW) {
    if (has('prepare', 'tayar', 'taiyar', 'तैयार')) return 'scheme_' + sid;
    if (has('eligib', 'patra', 'पात्र')) return 'screen:' + sid;
    const applyW = has('apply', 'bharna', 'banwana', 'banwani', 'आवेदन', 'बनवाना', 'karna hai', 'karni hai', 'karwana', 'करना है', 'करनी है');
    return applyW ? 'scheme_' + sid : 'scheme:info:' + sid;
  }
  const occ = extract(raw).occupation;
  if (has('scheme', 'yojana', 'योजना') && occ && has('main', 'mai', 'i am', 'मैं', 'hoon', 'hun', 'हूं')) return 'scheme_screen';
  return null;
}
export function route(raw) {
  const p = prep(raw), has = (...w) => w.some((x) => p.includes(prep(x)));
  if (isEmergency(raw)) return 'emergency';
  if (classifyPolice(raw) || hasKw(p, ['police complaint','police shikayat','पुलिस शिकायत','पुलिस में शिकायत'])) return 'police_complaint';
  { const r = docRoute(raw); if (r) return r; }
  const job = jobOf(p);
  if (job) {
    const apply = hasKw(p, ['apply', 'bharna', 'form', 'banwana', 'आवेदन', 'फॉर्म', 'अप्लाई', 'bharte', 'fill']);
    return apply ? (job.id === 'upsc_cse' ? job.id : 'job_' + job.id) : `job:info:${job.id}`;
  }
  if (has('aadhaar', 'aadhar', 'आधार') && has('address', 'pata', 'पता')) return 'aadhaar_address';
  { const r = serviceRoute(raw, has); if (r) return r; }
  if (hasKw(p, JOB_SEARCH)) return 'job_search';
  return null;
}
const missing = (s) => SERVICES[s.id].fields.filter((k) => !SERVICES[s.id].optional?.includes(k) && s.fields[k] == null && (!SERVICES[s.id].when?.[k] || SERVICES[s.id].when[k](s.fields)));
const m = (text, extra = {}) => ({ text, ...extra });

function review(s, l) {
  const sv = SERVICES[s.id], rows = sv.fields.map((k) => ({ key: k, label: lab(k, 'en'), value: s.fields[k] == null ? '' : fmt(k, s.fields[k]) }));
  let note = '';
  if (s.id === 'police_complaint') note = 'COMPLAINT DRAFT prepared by BolSeva — not an FIR, not sent to the police. Your description is kept in your own words.';
  if (sv.job) note = jobNote(sv.job, s.fields);
  if (s.fields.incidentDate && /(?:^|\s)(?:kal|कल)(?:\s|[,.।]|$)/i.test(s.fields.incidentDescription || '')) note += ' Please check the date shown for “kal” before confirming.';
  if (s.fields.stateInferred) note += ' State was taken from the city you said — please check it.';
  const q = L(l, 'Kya yeh sahi hai? Confirm karne par BolSeva local request banayega (official submission nahi).', 'Is this correct? On confirm BolSeva creates a local assistance request (not an official submission).', 'क्या यह सही है? कन्फ़र्म करने पर बोलसेवा लोकल रिक्वेस्ट बनाएगा (आधिकारिक सबमिशन नहीं)।');
  return { form: { ...s, stage: 'review' }, msgs: [m(q, { speak: `${q} ${L(l, 'Badalne ke liye boliye “naam badlo”.', 'To correct a detail, say “change name”.', 'जानकारी सुधारने के लिए कहें “नाम बदलो”।')}`, card: { type: 'form-review', title: sv.title, rows, note }, actions: [{ label: L(l, 'Haan, confirm karein', 'Yes, confirm', 'हाँ, कन्फ़र्म करें'), cmd: 'confirm', kind: 'ok' }, { label: L(l, 'Details badlein', 'Edit details', 'जानकारी बदलें'), cmd: 'edit' }, { label: L(l, 'Cancel', 'Cancel', 'रद्द करें'), cmd: 'cancel' }] })] };
}
function nextAsk(s, l) {
  const miss = missing(s);
  if (!miss.length) return SERVICES[s.id].results ? results(s, l) : review(s, l);
  const labels = miss.map((k) => lab(k, l)).join(', ');
  const batchPrompt = miss.length > 1 && (!s.asking || s.batchPrompt) && !s.draftId;
  const prompt = batchPrompt
    ? L(l, `Yeh jaankari ek saath bol sakte hain: ${labels}. Har jawaab ke saath uska naam boliye.`, `You can say these details together: ${labels}. Say the field name before each answer.`, `आप ये जानकारियाँ एक साथ बता सकते हैं: ${labels}। हर जवाब से पहले बताइए कि वह किस जानकारी का जवाब है।`)
    : ask(miss[0], l);
  return { form: { ...s, stage: 'collect', asking: miss[0], batchPrompt }, msgs: [m(prompt)] };
}
function chooseComplaint(s, options, l) {
  return { form: { ...s, stage: 'complaintCategory', options: options.map((c) => c.id) }, msgs: [m(L(l, 'Shikayat ka prakar batayein.', 'Which type of complaint is this?', 'शिकायत का प्रकार बताइए।'), { actions: options.map((c) => ({ label: c.title, cmd: 'complaint_type', value: c.id })), ...(options.some((c) => c.high) ? { card: { type: 'emergency' } } : {}) })] };
}
function startComplaint(s, cat, l) {
  const state = { ...s, stage: 'collect', fields: { ...s.fields, complaintCategory: cat.title } };
  if (!cat.high || !s.seed) return collect(state, s.seed || '', l);
  return { form: { ...state, stage: 'safety' }, msgs: [m(L(l, 'Kya aap abhi surakshit hain? Turant madad ke liye 112 par call karein.', 'Are you safe right now? For immediate help, call 112.', 'क्या आप अभी सुरक्षित हैं? तुरंत मदद के लिए 112 पर कॉल करें।'), { card: { type: 'emergency' }, actions: [{ label: 'I am safe', cmd: 'safe' }, { label: 'I need help', cmd: 'unsafe' }] })] };
}
export function matchApplications(text, records) {
  const p = prep(text);
  const doc = docOf(text);
  const words = doc ? DOCS[doc].title : jobOf(p)?.title || ALL[schemeOf(p)]?.name;
  return words ? records.filter((r) => r.title.toLowerCase().includes(words.toLowerCase())) : [];
}
export function begin(id, raw, l) {
  if (hasSensitive(raw)) return { form: null, msgs: [m(L(l, 'Kripya Aadhaar number, OTP ya password na batayein.', 'Please use fictional details and omit ID numbers, OTPs and passwords.', 'कृपया काल्पनिक जानकारी दें और आधार नंबर, ओटीपी या पासवर्ड साझा न करें।'))] };
  if (id === 'scheme:menu') return { form: null, msgs: [m(L(l, 'Yojana chuniye.', 'Choose a government scheme.', 'सरकारी योजना चुनिए।'), { actions: Object.entries(ALL).map(([key, sc]) => ({ label: sc.name, cmd: 'prepare', value: 'scheme:info:' + key })) })] };
  if (id === 'emergency') return { form: null, msgs: [m(L(l, 'Agar aap khatre mein hain to turant 112 par call karein.', 'If you are in danger, call 112 immediately.', 'अगर आप खतरे में हैं तो तुरंत 112 पर कॉल करें।'), { card: { type: 'emergency' }, actions: [{ label: 'Call 112', cmd: 'link', value: 'tel:112', kind: 'ok' }] })] };
  if (id === 'police_complaint' || id.startsWith('complaint:')) {
    const matches = id.startsWith('complaint:') ? POLICE.filter((c) => c.id === id.split(':')[1]) : complaintMatches(raw);
    const seed = stripSensitive(raw).trim();
    const s = { id: 'police_complaint', fields: matches.length && seed && !/^(?:theft|harassment|attack|assault|चोरी|हमला|मारपीट)[.!।]?$/iu.test(seed) ? { incidentDescription: seed } : {}, seed, history: [] };
    if (matches.length === 1) return startComplaint(s, matches[0], l);
    return chooseComplaint(s, matches.length ? matches : POLICE, l);
  }
  if (id.startsWith('doc:')) {
    const [, kind, d, a] = id.split(':'), D = DOCS[d];
    if (!D) return begin('unavailable', '', l);
    if (kind === 'menu') return { form: null, msgs: [m(L(l, `${D.title}: aap kya karna chahte hain? Yahan sirf wahi vikalp hain jo is document par lagu hote hain.`, `${D.title}: what would you like to do? Only options that apply to this document are shown.`, `${D.title}: आप क्या करना चाहते हैं? यहाँ केवल वही विकल्प हैं जो इस दस्तावेज़ पर लागू होते हैं।`), { actions: D.actions.map((x) => ({ label: ACT_TITLE[x], cmd: 'prepare', value: FORM_FIELDS[x] ? (LEGACY[`${d}:${x}`] || `doc_${d}_${x}`) : x === 'status' ? `doc:info:${d}:status` : `doc:info:${d}:${x}` })) })] };
    if (kind === 'na') return { form: null, msgs: [m(L(l, `${ACT_TITLE[a]} ${D.title} par lagu nahi hota. Yeh vikalp dekhiye:`, `"${ACT_TITLE[a]}" does not apply to ${D.title}. Please choose one of these:`, `"${ACT_TITLE[a]}" ${D.title} पर लागू नहीं होता। इनमें से चुनिए:`), { actions: D.actions.map((x) => ({ label: ACT_TITLE[x], cmd: 'prepare', value: FORM_FIELDS[x] ? (LEGACY[`${d}:${x}`] || `doc_${d}_${x}`) : `doc:info:${d}:${x}` })) })] };
    const body = { docs: `Required documents for ${D.title}: ${D.need}`, eligibility: `Eligibility for ${D.title}: ${D.elig} (General guidance — verify on the official portal.)`, steps: `Steps for ${D.title}: 1) Check eligibility. 2) Keep your documents ready. 3) Open the official portal and choose the service. 4) Verify identity, upload documents and pay any fee there. 5) Note your official application number. ${DOC_OFFICIAL(d)}`, portal: `Official portal for ${D.title}. BolSeva is not a government site.`, status: `To check an official application, use the official portal with your official application number. To check a BolSeva assistance request, say its ID (for example BOL-DOC-1001).` }[a];
    return { form: null, msgs: [m(body, { actions: [{ label: 'Open official portal', cmd: 'link', value: D.portal, kind: 'ok' }, ...(a === 'status' ? [{ label: 'Track demo application', cmd: 'track' }] : [])] })] };
  }
  if (id === 'job_search') return collect({ id, fields: {}, stage: 'collect', history: [] }, raw, l);
  if (id === 'scheme_screen' || id.startsWith('screen:')) return collect({ id: 'scheme_screen', target: id.startsWith('screen:') ? id.slice(7) : null, fields: {}, stage: 'collect', history: [] }, raw, l);
  if (id.startsWith('job:info:')) {
    const j = JOBS.find((x) => x.id === id.split(':')[2]);
    if (!j) return begin('unavailable', '', l);
    const sid = j.id === 'upsc_cse' ? 'upsc_cse' : 'job_' + j.id;
    return { form: null, msgs: [m(`${j.title} — ${j.org}\nGroup: ${j.group} · Posts: ${j.posts}\nWork: ${j.duties}\nEligibility (typical, general category): minimum ${['', '10th pass', '12th pass', 'graduate', 'post-graduate'][j.minQual]}, age ${j.minAge}–${j.maxAge}\nSelection: ${j.selection}\nPattern: ${j.pattern}\nPay: ${j.pay}\nDocuments: ${j.docs}\nHow to apply: Check the official notice, check eligibility, prepare your documents, complete the official form and keep its reference.
Fee: ${j.fee}\nDeadline: ${j.deadline}\nSAMPLE information, not a live notification — always confirm on the official website.`, { actions: [{ label: L(l, 'Voice se application taiyaar karein', 'Prepare application by voice', 'आवाज़ से आवेदन तैयार करें'), cmd: 'prepare', value: sid, kind: 'ok' }, { label: 'Official website', cmd: 'link', value: j.portal }, { label: 'Track application', cmd: 'track' }] })] };
  }
  if (id === 'svc:menu') return { form: null, msgs: [m(L(l, 'Kaun si sarkari seva chahiye?', 'Which government service do you need?', 'कौन सी सरकारी सेवा चाहिए?'), { actions: Object.entries(DOCS).map(([key, d]) => ({ label: d.title, cmd: 'prepare', value: 'doc:menu:' + key })) })] };

  if (id.startsWith('scheme:info:')) {
    const sid = id.split(':')[2], sc = ALL[sid];
    if (!sc) return begin('unavailable', '', l);
    return { form: null, msgs: [m(`${sc.name}\nBenefit: ${sc.benefit}\nFor: ${sc.who}\nDocuments: ${sc.docs || 'See the official portal'}\nHow to apply: ${SCHEME_GUIDANCE[sid]}\nDemo information — eligibility and benefits are decided by the authorities.`, { actions: [{ label: L(l, 'Voice se application taiyaar karein', 'Prepare application by voice', 'आवाज़ से आवेदन तैयार करें'), cmd: 'prepare', value: 'scheme_' + sid, kind: 'ok' }, { label: L(l, 'Meri eligibility check karein', 'Check my eligibility', 'मेरी पात्रता जाँचें'), cmd: 'prepare', value: 'screen:' + sid }, { label: 'Official portal', cmd: 'link', value: SCHEME_PORTAL[sid] || sc.portal }, { label: 'Track application', cmd: 'track' }] })] };
  }
  const s = { id, fields: {}, stage: 'collect', seed: raw, history: [] };
  if (!SERVICES[id]) return { form: null, msgs: [m(L(l, 'Yeh seva BolSeva mein uplabdh nahi hai.', 'This service is unavailable in BolSeva.', 'यह सेवा बोलसेवा में उपलब्ध नहीं है।'))] };
  if (SERVICES[id].choice && !SERVICES[id].fields.some((k) => extract(raw)[k] != null)) return { form: { ...s, stage: 'choice' }, msgs: [m(L(l, `Aap "${SERVICES[id].title}" chahte hain. Kya aapko official procedure jaana hai ya application request prepare karni hai?`, `You want "${SERVICES[id].title}". Do you want the official procedure, or should I prepare an application request?`, `आप "${SERVICES[id].title}" चाहते हैं। क्या आपको आधिकारिक प्रक्रिया जाननी है या आवेदन अनुरोध तैयार करना है?`), { actions: [{ label: L(l, 'Application prepare karo', 'Prepare application', 'आवेदन तैयार करें'), cmd: 'prepare', kind: 'ok' }, { label: L(l, 'Official procedure', 'Official procedure', 'आधिकारिक प्रक्रिया'), cmd: 'official' }] })] };
  return collect(s, raw, l);
}
function parseAnswer(ak, raw) {
  const t = stripSensitive(raw).trim();
  if (!t) return undefined;
  return ak === 'name' ? parseName(t) : ak === 'annualIncome' ? parseIncome(t) : ak === 'age' ? parseIncome(t) : ak === 'incidentDate' ? extractDate(t) : ak === 'newMobile' ? (t.match(/[6-9]\d{9}/) || [null])[0] : ak === 'newDob' ? extract(t).newDob : ak === 'newName' ? parseName(t) : ak === 'occupation' ? extract(t).occupation : ak === 'gender' ? extract(t).gender : ak === 'landOwner' ? (/(nahi|no|नहीं)/i.test(t) ? false : /(haan|yes|hai|हां|हाँ)/i.test(t) ? true : undefined) : t;
}

function collect(s, raw, l) {
  const e = extract(raw), keep = SERVICES[s.id].fields.concat(['stateInferred', 'qualLevel', 'stream']);
  const fields = { ...s.fields };
  for (const [k, v] of Object.entries(e)) if (keep.includes(k)) fields[k] = v;
  const sk = /^(skip|koi nahi|none|pata nahi|नहीं पता|कोई नहीं)$/i.test(raw.trim());
  if (s.asking && (SERVICES[s.id].optional || []).includes(s.asking) && sk) fields[s.asking] = 'Not provided';
  const ak = detailClauses(raw).length ? null : s.asking; // Only an unlabeled answer fills the prompted field by position.
  if (ak && fields[ak] == null) fields[ak] = parseAnswer(ak, raw);
  for (const k of Object.keys(fields)) if (valid[k] && fields[k] != null && fields[k] !== s.fields[k] && !valid[k](fields[k])) delete fields[k];
  const hist = [...(s.history || [])]; for (const k of Object.keys(fields)) if (s.fields[k] !== fields[k] && !hist.includes(k)) hist.push(k);
  const next = nextAsk({ ...s, fields, history: hist, batchPrompt: false }, l);
  if (s.asking === 'incidentDate' && next.form?.asking === 'incidentDate' && raw.trim()) {
    next.msgs = [m(L(l, 'Tareekh samajh nahi aayi. Jaise “7 December 2026” ya “aaj” boliye.', 'I couldn’t read the date. Say a date like “7 December 2026” or “today”.', 'तारीख़ समझ नहीं आई। कृपया “7 दिसंबर 2026” या “आज” जैसे बोलें।'))];
  }
  return next;
}

function results(s, l) {
  const sv = SERVICES[s.id], f = s.fields;
  if (sv.results === 'jobs') {
    const list = searchJobs({ qualLevel: f.qualLevel || qualLevelOf(f.qualification), age: f.age }).slice(0, 6);
    const text = list.length ? L(l, `Aapki qualification (${f.qualification}) aur umar (${f.age}) ke hisaab se yeh categories sambhav hain (sample jaankari, live vacancy nahi). Details ke liye dabaiye:`, `Based on your qualification (${f.qualification}) and age (${f.age}), these categories may suit you (sample information, not live vacancies). Tap one for details:`, `आपकी योग्यता (${f.qualification}) और उम्र (${f.age}) के हिसाब से ये श्रेणियां संभव हैं (नमूना जानकारी, लाइव रिक्ति नहीं)। विवरण के लिए दबाइए:`) : L(l, 'Sample data mein koi match nahi mila. National Career Service (ncs.gov.in) par dekhein.', 'No match in the sample data. Please check the National Career Service (ncs.gov.in).', 'नमूना डेटा में कोई मेल नहीं मिला। राष्ट्रीय कैरियर सेवा (ncs.gov.in) देखें।');
    return { form: null, msgs: [m(text, { actions: list.map((j) => ({ label: j.title, cmd: 'prepare', value: `job:info:${j.id}` })) })] };
  }
  const rows = Object.keys(RULES).map((id) => ({ id, name: ALL[id].name, ...RULES[id](f) })).filter((r) => r.ok !== false);
  rows.sort((a, b) => (s.target === b.id) - (s.target === a.id) || (b.ok === true) - (a.ok === true));
  const head = s.target && RULES[s.target] ? `${ALL[s.target].name}: ${RULES[s.target](f).ok === false ? 'unlikely based on your answers — ' : 'may be eligible — '}${RULES[s.target](f).why}.\n` : '';
  const body = rows.length ? rows.map((r) => `• ${r.name}: ${r.ok ? 'may be eligible' : 'possible'} — ${r.why}`).join('\n') : 'No scheme matched your answers in the sample rules.';
  return { form: null, msgs: [m(`${head}${body}\nThis is a PRELIMINARY check only. Official verification decides eligibility; BolSeva cannot guarantee any benefit.`, { actions: rows.slice(0, 5).map((r) => ({ label: `${r.name}: ${L(l, 'Kaise apply karein', 'How to apply', 'कैसे आवेदन करें')}`, cmd: 'prepare', value: `scheme:info:${r.id}` })) })] };
}
function commit(s, sv, portal) {
  const fields = Object.fromEntries(Object.entries(s.fields).filter(([k]) => sv.fields.includes(k)));
  if (s.draftId) {
    const status = findRequest(s.draftId)?.status;
    return status ? updateRequest(s.draftId, { status: status === 'awaiting' || status === 'draft' ? 'submitted' : status, fields }) : null;
  }
  return createRequest({ prefix: sv.prefix, title: s.id === 'police_complaint' ? s.fields.complaintCategory + ' complaint (demo)' : sv.title, fields, portal, formId: s.id });
}
export function saveDraft(f) {
  const sv = f && SERVICES[f.id]; if (!sv || sv.results || ['choice', 'safety'].includes(f.stage)) return null;
  const fields = Object.fromEntries(sv.fields.filter((k) => f.fields[k] != null).map((k) => [k, f.fields[k]]));
  if (!Object.keys(fields).length) return null;
  if (f.draftId) {
    const saved = findRequest(f.draftId);
    if (saved?.status === 'awaiting' || saved?.status === 'draft') updateRequest(f.draftId, { fields, status: 'awaiting' });
    return saved;
  }
  return createRequest({ prefix: sv.prefix, title: sv.title, fields, portal: f.portal || sv.portal, status: 'awaiting', formId: f.id });
}
export function resume(rec, l) {
  const sv = SERVICES[rec.formId]; if (!sv) return null;
  const fields = { ...rec.fields };
  for (const k of Object.keys(fields)) {
    if (k === 'newMobile' && /^XXXXXXXX\d{2}$/.test(fields[k])) continue;
    if (valid[k] && !valid[k](fields[k])) delete fields[k];
  }
  if (fields.qualification) fields.qualLevel = qualLevelOf(fields.qualification);
  return nextAsk({ id: rec.formId, fields, stage: 'collect', history: [], draftId: rec.id }, l);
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
    return selected ? startComplaint(s, selected, l) : chooseComplaint(s, options, l);
  }
  if (s.stage === 'safety') {
    if (cmd === 'unsafe' || has('nahi', 'not safe', 'khatra', 'asurakshit', 'bachao', 'नहीं', 'खतरा')) return begin('emergency', '', l);
    if (cmd === 'safe' || has('haan', 'yes', 'surakshit', 'safe', 'हां', 'हाँ', 'सुरक्षित')) return collect({ ...s, stage: 'collect' }, s.seed || '', l);
    return { form: s, msgs: [m(L(l, 'Kya aap abhi surakshit hain? "haan" ya "nahi" boliye.', 'Are you safe right now? Say "yes" or "no".', 'क्या आप अभी सुरक्षित हैं? "हाँ" या "नहीं" बोलिए।'))] };
  }
  if (s.stage === 'choice') {
    if (cmd === 'official' || has('official', 'procedure', 'jaanna', 'steps')) return { form: null, msgs: [m(`${SERVICES[s.id].official}`, { actions: [{ label: 'Open official portal', cmd: 'link', value: SERVICES[s.id].portal, kind: 'ok' }] })] };
    return collect({ ...s, stage: 'collect' }, cmd === 'prepare' || !text.trim() || /prepare|tayar|taiyar|तैयार/i.test(text) ? s.seed : [s.seed, text].filter(Boolean).join('। '), l);
  }
  const keys = SERVICES[s.id].fields;
  if (cmd === 'editfield' && keys.includes(inp.value)) return editPrompt(s, l, inp.value);
  if (cmd === 'edit') return editPrompt(s, l);
  if (s.stage === 'editValue' && !isCorrection(text)) return applyEdit(s, s.editKey, text, l);
  const correction = isCorrection(text);
  const replacement = text.match(/(?:\s+to\s+|\s+बदलकर\s+|\s+की जगह\s+|\s+(?:nahi|नहीं|not)\s*,?\s*)(.+)$/i);
  if (correction || s.stage === 'chooseEdit' || (replacement && has('nahi', 'नहीं', 'not', 'की जगह'))) {
    const key = keys.filter((k) => hasKw(p, LABEL[k])).sort((a, b) => LABEL[b][0].length - LABEL[a][0].length)[0]
      || keys.find((k) => KEYS[k]?.test(text));
    if (key && replacement) return applyEdit(s, key, replacement[1], l);
    if (key || correction || s.stage === 'chooseEdit') return editPrompt(s, l, key);
  }
  if (s.stage === 'review') {
    if (cmd === 'confirm' || has('haan', 'yes', 'confirm', 'हां', 'हाँ')) {
      if (missing(s).length) return nextAsk(s, l);
      const sv = SERVICES[s.id], portal = s.portal || sv.portal, rec = commit(s, sv, portal);
      if (!rec) return { form: null, msgs: [m(L(l, 'Yeh demo application ab available nahi hai. Naya form shuru karein.', 'This demo application is no longer available. Start a new form.', 'यह डेमो आवेदन अब उपलब्ध नहीं है। नया फ़ॉर्म शुरू करें।'))] };
      const spokenNumber = rec.applicationNumber.split('').join(' ');
      const receipt = L(l, `Demo mein application ${rec.applicationNumber} save ho gayi (${rec.id}). Agla kadam: ${sv.official}`, `Demo application ${rec.applicationNumber} saved (${rec.id}). Next step: ${sv.official}`, `डेमो आवेदन ${rec.applicationNumber} सेव हो गया (${rec.id})। अगला कदम: ${sv.official}`);
      const speak = L(l, `Demo application number ${spokenNumber}. Is number se status check kar sakte hain.`, `Demo application number ${spokenNumber}. Use this number to check its status.`, `डेमो आवेदन संख्या ${spokenNumber}। इस नंबर से स्टेटस देख सकते हैं।`);
      return { form: null, msgs: [m(receipt, { speak, card: { type: 'ticket', rec }, actions: [{ label: 'Track application', cmd: 'check_application', value: rec.applicationNumber }, { label: 'Open official portal', cmd: 'link', value: portal }, ...(s.id === 'police_complaint' ? [{ label: 'Call 112', cmd: 'link', value: 'tel:112' }] : [])] })] };
    }
  }
  if (cmd === 'restart' || has('start again', 'restart', 'shuru se', 'फिर से शुरू')) return begin(s.id, '', l);
  if (has('pichla', 'previous', 'undo', 'hata do', 'हटा', 'go back', 'peeche', 'wapas', 'पीछे')) { const k = (s.history || []).slice(-1)[0]; if (k) return nextAsk({ ...s, fields: { ...s.fields, [k]: null }, history: s.history.slice(0, -1) }, l); }
  if (has('form dikhao', 'dikhao', 'show form', 'details batao')) return review(s, l);
  return collect(s, text, l);
}
