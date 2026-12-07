// Schema-driven voice-to-form engine. New services are added by adding an entry to SERVICES (fields + keywords + portal).
import { prep, parseIncome, parseName } from './nlu.js';
import { createRequest, updateRequest, findRequest, hasSensitive, stripSensitive } from './apps.js';
import { SCHEMES } from './data.js';
import { JOBS, ORG_MENUS, SERVICE_DIR, SCHEME_EXTRA, SCHEME_PORTAL, RULES, OCC, searchJobs, jobNote, qualLevelOf } from './catalog.js';
const ALL = { ...SCHEMES, ...SCHEME_EXTRA };

export const PORTALS = { uidai: 'https://uidai.gov.in/', upsc: 'https://upsc.gov.in/', pan: 'https://www.incometax.gov.in/', state: 'https://web.umang.gov.in/', voter: 'https://voters.eci.gov.in/', licence: 'https://parivahan.gov.in/', passport: 'https://www.passportindia.gov.in/', ration: 'https://nfsa.gov.in/', crs: 'https://crsorgi.gov.in/', emergency: 'https://112.gov.in/', cyber: 'https://cybercrime.gov.in/', grievance: 'https://pgportal.gov.in/' };
const STATE_NAMES = { haryana: 'Haryana', हरियाणा: 'Haryana', punjab: 'Punjab', पंजाब: 'Punjab', delhi: 'Delhi', दिल्ली: 'Delhi', rajasthan: 'Rajasthan', राजस्थान: 'Rajasthan', 'uttar pradesh': 'Uttar Pradesh', 'उत्तर प्रदेश': 'Uttar Pradesh', bihar: 'Bihar', बिहार: 'Bihar', maharashtra: 'Maharashtra', महाराष्ट्र: 'Maharashtra', gujarat: 'Gujarat', गुजरात: 'Gujarat', 'madhya pradesh': 'Madhya Pradesh' };
const CITY_STATE = { gurgaon: 'Haryana', gurugram: 'Haryana', hisar: 'Haryana', karnal: 'Haryana', panipat: 'Haryana', ludhiana: 'Punjab', jaipur: 'Rajasthan', lucknow: 'Uttar Pradesh', patna: 'Bihar', pune: 'Maharashtra' };
const QUALS = [[/b\.?\s?tech|b\.?\s?e\b|बी\.?\s?टेक/i, 'B.Tech', 3], [/b\.?\s?sc|bsc/i, 'B.Sc', 3], [/\bb\.?\s?a\b/i, 'B.A.', 3], [/b\.?\s?com/i, 'B.Com', 3], [/mba|m\.?\s?tech|m\.?\s?sc|\bm\.?\s?a\b/i, 'Post-graduate', 4], [/graduat\w*|स्नातक/i, 'Graduate', 3], [/12th|बारहवीं|twelfth/i, '12th pass', 2], [/10th|दसवीं|tenth/i, '10th pass', 1]];
const STREAMS = [[/computer science|cse|कंप्यूटर साइंस/i, 'Computer Science'], [/mechanical/i, 'Mechanical'], [/civil/i, 'Civil'], [/electrical/i, 'Electrical'], [/commerce/i, 'Commerce'], [/arts/i, 'Arts']];
const title = (s) => s.split(/\s+/).map((w) => (/[a-z]/i.test(w) ? w[0].toUpperCase() + w.slice(1).toLowerCase() : w)).join(' ');
const stateOf = (t) => { const p = prep(t); for (const [k, v] of Object.entries(STATE_NAMES)) if (p.includes(prep(k))) return v; return null; };

// Pulls every field it can out of one sentence. Never guesses: a field is only returned if the sentence says it.
export function extract(raw) {
  const text = stripSensitive(raw), f = {};
  const nm = text.match(/(?:mera naam|my name is|name is|मेरा नाम|naam)\s+(.+?)(?=\s+(?:hai|है|hoon|hun|and|aur|age|umar|meri|main|mai|और|मेरी|मैं|उम्र)\b|[,.]|$)/i);
  if (nm && !/\b(change|karo|karwana|karna|karwani|badlo|badalna|badal|update|sudhar|correction|correct|banwana|badalwana)\b|बदल|करवाना|करना|सुधार/i.test(nm[1])) { const v = parseName(nm[1]); if (v) f.name = v; }
  const ag = text.match(/(?<![a-z])(?:age|umar|उम्र|आयु)\s*(?:is|hai|है)?\s*([^\s,]+)/i) || text.match(/([^\s,]+)\s+(?:saal|sal|साल|years?|वर्ष)/i);
  if (ag) { const v = parseIncome(ag[1]); if (v && v >= 14 && v <= 100) f.age = v; }
  const inc = text.match(/(?:income|aamdani|आमदनी|आय|कमाई)\s+(.{1,40})/i);
  if (inc) { const v = parseIncome(inc[1]); if (v) f.annualIncome = v; }
  const na = text.match(/(?:naya address|new address|नया पता|नया address)\s*(?:is|hai|है)?\s*(.+?)(?:\s+(?:hai|है))?\s*$/i);
  if (na) f.newAddress = na[1].replace(/[.]$/, '').trim();
  const live = text.match(/(?:main|mai|मैं|i live in)\s+(.+?)\s+(?:mein|me|में|rehta|rehti|रहता|रहती)/i) || text.match(/^(?!.*\b(?:naam|name|income|age)\b)(.+?)\s+(?:mein|me|में)\s+(?:rehta|rehti|rehte|रहता|रहती|रहते)/i);
  if (live && !na) { const place = live[1].replace(/,/g, ' ').trim(); const st = stateOf(place); const rest = place.split(/\s+/).filter((w) => !stateOf(w)).join(' '); if (rest) { f.address = rest; f.city = rest.split(/\s+/).pop(); } if (st) f.state = st; }
  const nn = text.match(/(?:naya naam|new name|नया नाम)\s+(.+?)(?:\s+(?:hai|है))?\s*$/i); if (nn) f.newName = title(nn[1].replace(/[.,]$/, '').trim());
  const ph = text.match(/(?<!\d)([6-9]\d{9})(?!\d)/); if (ph) f.newMobile = ph[1];
  const dm = text.match(/(\d{1,2})[\/\-.](\d{1,2})[\/\-.](\d{4})/); if (dm) f.newDob = `${dm[3]}-${dm[2].padStart(2, '0')}-${dm[1].padStart(2, '0')}`;
  { const pp = prep(text); for (const [k, kws] of Object.entries(OCC)) if (hasKw(pp, kws)) { f.occupation = k; break; }
    if (hasKw(pp, ['female', 'mahila', 'woman', 'ladki', 'aurat', 'महिला', 'औरत', 'लड़की'])) f.gender = 'female'; else if (hasKw(pp, ['male', 'purush', 'aadmi', 'ladka', 'पुरुष', 'आदमी', 'लड़का'])) f.gender = 'male';
    if (hasKw(pp, ['zameen nahi', 'khet nahi', 'no land', 'bhumihin', 'जमीन नहीं', 'भूमिहीन'])) f.landOwner = false; else if (hasKw(pp, ['khet hai', 'zameen hai', 'own land', 'जमीन है', 'खेत है', 'land hai'])) f.landOwner = true; }
  const dt = extractDate(text); if (dt) f.incidentDate = dt;
  const st = f.state || stateOf(text); if (st) f.state = st;
  if (!f.state && f.city && CITY_STATE[f.city.toLowerCase()]) { f.state = CITY_STATE[f.city.toLowerCase()]; f.stateInferred = true; }
  for (const [re, label, lvl] of QUALS) if (re.test(text)) { f.qualification = label; f.qualLevel = lvl; break; }
  for (const [re, label] of STREAMS) if (re.test(text)) { f.stream = label; break; }
  return f;
}

export const POLICE = [
  { id: 'assault', title: 'Physical assault', high: true, kw: ['maarpeet', 'marpit', 'मारपीट', 'hamla', 'हमला', 'assault', 'maara', 'मारा', 'attacked'] },
  { id: 'threat', title: 'Threats', high: true, kw: ['dhamki', 'धमकी', 'threat', 'threatened', 'dhamka'] },
  { id: 'domestic', title: 'Domestic violence', high: true, kw: ['gharelu hinsa', 'घरेलू हिंसा', 'domestic violence'] },
  { id: 'missing', title: 'Missing person', high: true, kw: ['gum ho gaya', 'laapata', 'लापता', 'missing', 'गुम'] },
  { id: 'cyber', title: 'Cybercrime / online fraud', kw: ['cyber', 'online fraud', 'fraud', 'scam', 'thagi', 'ठगी'], portal: PORTALS.cyber },
  { id: 'theft', title: 'Theft', kw: ['chori', 'चोरी', 'theft', 'snatch', 'loot'] },
  { id: 'harassment', title: 'Harassment', kw: ['pareshan', 'परेशान', 'harass', 'chhed', 'छेड़'] },
  { id: 'lost', title: 'Lost belongings', kw: ['kho gaya', 'खो गया', 'kho gayi'] },
  { id: 'dispute', title: 'Neighbourhood / property dispute', kw: ['jhagda', 'झगड़ा', 'dispute', 'kabza', 'कब्ज़ा'] },
];
const hasKw = (p, kws) => kws.some((k) => new RegExp('(?<=^|\\s)' + prep(k) + '(?=\\s|$)').test(p));
export const classifyPolice = (raw) => { const p = prep(raw); return POLICE.find((c) => hasKw(p, c.kw)) || null; };
export const isEmergency = (raw) => hasKw(prep(raw), ['bachao', 'बचाओ', 'emergency', 'इमरजेंसी', '112', 'jaan ka khatra', 'जान का खतरा', 'abhi maar rahe']);
const REL = { aaj: 0, today: 0, आज: 0, kal: -1, yesterday: -1, कल: -1, parso: -2, परसों: -2 };
export function extractDate(t, now = new Date()) {
  const p = prep(t);
  for (const [w, d] of Object.entries(REL)) if (hasKw(p, [w])) { const x = new Date(now); x.setDate(x.getDate() + d); return x.toISOString().slice(0, 10); }
  const m = t.match(/(\d{1,2})[\/\-.](\d{1,2})[\/\-.](\d{4})/);
  return m ? `${m[3]}-${m[2].padStart(2, '0')}-${m[1].padStart(2, '0')}` : null;
}
const ACT_TITLE = { new: 'Apply for a new one', update_name: 'Update name', update_address: 'Update address', update_mobile: 'Update mobile number', correct_dob: 'Correct date of birth', lost: 'Lost / replacement', docs: 'Required documents', steps: 'Step-by-step procedure', eligibility: 'Eligibility', portal: 'Open official portal', status: 'Check status' };
const CERT = ['new', 'lost', 'docs', 'steps', 'eligibility', 'status', 'portal'];
export const DOCS = {
  aadhaar: { title: 'Aadhaar card', kw: ['aadhaar', 'aadhar', 'adhar', 'आधार'], portal: PORTALS.uidai, actions: ['update_name', 'update_address', 'update_mobile', 'correct_dob', 'lost', 'new', 'docs', 'steps', 'eligibility', 'status', 'portal'], need: 'Proof of identity and proof of address from the list accepted by UIDAI. Mobile number, photo and biometric changes need a visit to an Aadhaar Seva Kendra.', elig: 'Every resident can enrol. Update limits (for example for name and date of birth) apply — check UIDAI.' },
  pan: { title: 'PAN card', kw: ['pan card', 'pan', 'पैन'], portal: PORTALS.pan, actions: ['new', 'update_name', 'update_address', 'update_mobile', 'correct_dob', 'lost', 'docs', 'steps', 'eligibility', 'status', 'portal'], need: 'Proof of identity, address and date of birth as listed on the official PAN service.', elig: 'Any Indian citizen (including minors, via a guardian) can apply.' },
  voter: { title: 'Voter ID', kw: ['voter id', 'voter', 'matdata', 'मतदाता', 'वोटर'], portal: PORTALS.voter, actions: ['new', 'update_name', 'update_address', 'correct_dob', 'lost', 'docs', 'steps', 'eligibility', 'status', 'portal'], need: 'Age proof, address proof and a passport-size photograph.', elig: 'Indian citizens aged 18 or above on the qualifying date.' },
  licence: { title: 'Driving licence', kw: ['driving licence', 'driving license', 'licence', 'license', 'लाइसेंस'], portal: PORTALS.licence, actions: ['new', 'update_name', 'update_address', 'update_mobile', 'lost', 'docs', 'steps', 'eligibility', 'status', 'portal'], need: 'Age proof, address proof, passport-size photo, medical certificate where required, and learner licence details.', elig: 'Minimum age depends on the vehicle class (for example 18 for a light motor vehicle).' },
  passport: { title: 'Passport', kw: ['passport', 'पासपोर्ट'], portal: PORTALS.passport, actions: ['new', 'update_name', 'update_address', 'correct_dob', 'lost', 'docs', 'steps', 'eligibility', 'status', 'portal'], need: 'Proof of address, proof of date of birth and other documents listed on Passport Seva.', elig: 'Indian citizens can apply; minors apply through parents.' },
  ration: { title: 'Ration card', kw: ['ration card', 'ration', 'राशन'], portal: PORTALS.ration, actions: ['new', 'update_name', 'update_address', 'update_mobile', 'lost', 'docs', 'steps', 'eligibility', 'status', 'portal'], need: 'Identity and address proof for family members and income proof as required by your state.', elig: 'Rules and categories are set by each state food department.' },
  caste: { title: 'Caste certificate', kw: ['caste certificate', 'jati praman', 'जाति प्रमाण', 'caste'], portal: PORTALS.state, actions: CERT, need: 'Identity proof, address proof and a caste proof document (such as a relative\'s certificate), as required by your state.', elig: 'Members of notified communities of your state.' },
  domicile: { title: 'Domicile certificate', kw: ['domicile', 'niwas praman', 'मूल निवास'], portal: PORTALS.state, actions: CERT, need: 'Identity proof, address proof and proof of years of residence as required by your state.', elig: 'Residents of the state for the period fixed by that state.' },
  ews: { title: 'EWS certificate', kw: ['ews', 'आर्थिक रूप से कमजोर'], portal: PORTALS.state, actions: CERT, need: 'Identity proof, income and asset details, and address proof as required by your state.', elig: 'Families below the EWS income and asset limits set by the government.' },
  birth: { title: 'Birth certificate', kw: ['birth certificate', 'janm praman', 'जन्म प्रमाण'], portal: PORTALS.crs, actions: CERT, need: 'Hospital birth record, parents\' identity proof and address proof.', elig: 'Every birth must be registered; late registration has extra steps.' },
  death: { title: 'Death certificate', kw: ['death certificate', 'mrityu praman', 'मृत्यु प्रमाण'], portal: PORTALS.crs, actions: CERT, need: 'Medical or cremation/burial record, identity proof of the deceased and of the applicant.', elig: 'Every death must be registered; late registration has extra steps.' },
  disability: { title: 'Disability certificate', kw: ['disability certificate', 'viklang', 'divyang', 'दिव्यांग', 'विकलांग'], portal: PORTALS.state, actions: CERT, need: 'Identity proof, address proof, photograph and medical records; assessment by a medical board.', elig: 'Persons with benchmark disabilities as defined by law.' },
};
const FORM_FIELDS = { new: ['name', 'age', 'address', 'state'], update_name: ['name', 'newName'], update_address: ['name', 'newAddress'], update_mobile: ['name', 'newMobile'], correct_dob: ['name', 'newDob'], lost: ['name', 'state'] };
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
const LEGACY = { 'aadhaar:update_address': 'aadhaar_address' };
const DOC_OFFICIAL = (d) => `${DOCS[d].title}: complete identity verification, biometrics, document upload and any payment ONLY on the official portal. BolSeva never handles OTPs, logins, CAPTCHAs or ID numbers.`;
export const docRoute = (raw) => {
  const d = docOf(raw); if (!d) return null;
  const a = docAction(raw), D = DOCS[d];
  if (a === 'update' || !a) return `doc:menu:${d}`;
  if (!D.actions.includes(a)) return `doc:na:${d}:${a}`;
  if (FORM_FIELDS[a]) return LEGACY[`${d}:${a}`] || `doc_${d}_${a}`;
  return `doc:info:${d}:${a}`;
};
const L = (l, hl, en, hi) => (l === 'en' ? en : l === 'hi' ? hi || hl : hl);
export const SERVICES = {
  income_certificate: { prefix: 'SVC', title: 'Income Certificate', fields: ['name', 'address', 'state', 'annualIncome'], portal: PORTALS.state, official: 'Apply via your state e-District / service portal (find it on UMANG). Identity verification, document upload and any fee happen there.' },
  aadhaar_address: { prefix: 'DOC', title: 'Aadhaar address update', fields: ['name', 'newAddress'], portal: PORTALS.uidai, official: 'Address updates are done on the UIDAI portal (myAadhaar) with OTP login and a supporting document. BolSeva never handles OTPs or your Aadhaar number.' },
  pan_correction: { prefix: 'DOC', title: 'PAN card correction', fields: ['name', 'correction'], portal: PORTALS.pan, official: 'PAN correction is submitted on the official PAN services (Income Tax / NSDL / UTIITSL) with document upload and payment.' },
  police_complaint: { prefix: 'CMP', title: 'Police complaint (draft)', fields: ['name', 'incidentDescription', 'incidentDate', 'incidentLocation', 'persons', 'evidence'], optional: ['persons', 'evidence'], portal: PORTALS.emergency, official: 'This is a complaint DRAFT and a local BolSeva ticket. It is NOT an FIR and has not been sent to the police. To register an FIR, visit your nearest police station or your state police citizen portal. For cyber fraud use cybercrime.gov.in or call 1930. In danger, call 112.' },
  upsc_cse: { prefix: 'JOB', title: 'UPSC Civil Services (IAS/IPS/IFS)', fields: ['name', 'age', 'qualification', 'state'], portal: PORTALS.upsc, official: 'Apply only on the official UPSC website when the notification is open. Check dates and fees there; BolSeva has no live vacancy data.' },
};
const OFFICIAL_GENERIC = (who) => `Complete identity verification, document upload and any fee ONLY on the official ${who}. This is a BolSeva assistance request, not an official submission. BolSeva never handles OTPs, logins or ID numbers.`;
for (const j of JOBS) if (j.id !== 'upsc_cse') SERVICES['job_' + j.id] = { prefix: 'JOB', title: j.title, fields: ['name', 'age', 'qualification', 'state'], portal: j.portal, job: j, official: `Apply only on the official website (${j.org}) when the notification is open. Check dates, fee and eligibility there; BolSeva has no live vacancy data.` };
SERVICES.upsc_cse.job = JOBS.find((j) => j.id === 'upsc_cse');
for (const d of SERVICE_DIR) if (d.id !== 'income_certificate') SERVICES['svc_' + d.id] = { prefix: d.fields ? 'CMP' : 'SVC', title: d.title, fields: d.fields || ['name', 'address', 'state'], portal: d.portal, official: OFFICIAL_GENERIC(`portal (${d.dept})`) };
for (const [id, sc] of Object.entries(ALL)) SERVICES['scheme_' + id] = { prefix: 'SCH', title: `${sc.name}: application assistance`, fields: ['name', 'age', 'state', 'annualIncome'], portal: SCHEME_PORTAL[id] || sc.portal, official: OFFICIAL_GENERIC('scheme portal or at your nearest Common Service Centre / gram panchayat') + ' Eligibility is decided by the authorities.' };
SERVICES.job_search = { prefix: 'JOB', title: 'Job search', fields: ['qualification', 'age'], results: 'jobs', portal: 'https://www.ncs.gov.in/' };
SERVICES.scheme_screen = { prefix: 'SCH', title: 'Scheme eligibility check', fields: ['occupation', 'age', 'gender', 'landOwner'], when: { landOwner: (f) => f.occupation === 'farmer' }, results: 'schemes', portal: 'https://www.myscheme.gov.in/' };
SERVICES.grievance_complaint = { prefix: 'CMP', title: 'Public grievance (draft)', fields: ['name', 'incidentDescription', 'incidentLocation'], portal: PORTALS.grievance, official: 'This is a LOCAL grievance draft/ticket and NOT an official submission. File it on CPGRAMS (pgportal.gov.in) or with the concerned department.' };
for (const [d, D] of Object.entries(DOCS)) for (const a of Object.keys(FORM_FIELDS)) if (D.actions.includes(a) && !LEGACY[`${d}:${a}`]) SERVICES[`doc_${d}_${a}`] = { prefix: 'DOC', title: `${D.title}: ${ACT_TITLE[a]}`, fields: FORM_FIELDS[a], portal: D.portal, choice: true, official: DOC_OFFICIAL(d) };
SERVICES.aadhaar_address.choice = true; SERVICES.pan_correction.choice = true;
const LABEL = { occupation: ['Occupation', 'Vyavsaay', 'व्यवसाय'], gender: ['Gender', 'Ling', 'लिंग'], landOwner: ['Own farmland', 'Apni zameen', 'अपनी ज़मीन'], newName: ['New name', 'Naya naam', 'नया नाम'], newMobile: ['New mobile number', 'Naya mobile number', 'नया मोबाइल नंबर'], newDob: ['Correct date of birth', 'Sahi janm tithi', 'सही जन्म तिथि'], incidentDescription: ['What happened (your words)', 'Kya hua (aapke shabd)', 'क्या हुआ (आपके शब्द)'], incidentDate: ['Incident date', 'Ghatna ki tareekh', 'घटना की तारीख'], incidentLocation: ['Incident location', 'Ghatna ki jagah', 'घटना की जगह'], persons: ['Persons involved', 'Shaamil log', 'शामिल लोग'], evidence: ['Witness / evidence', 'Gawah / saboot', 'गवाह / सबूत'], name: ['Name', 'Naam', 'नाम'], address: ['Address', 'Pata', 'पता'], state: ['State', 'State', 'राज्य'], annualIncome: ['Annual income', 'Saalana aamdani', 'सालाना आमदनी'], newAddress: ['New address', 'Naya pata', 'नया पता'], correction: ['What to correct', 'Kya sudhaarna hai', 'क्या सुधारना है'], age: ['Age', 'Umar', 'उम्र'], qualification: ['Qualification', 'Yogyata', 'योग्यता'] };
const ASK = { occupation: ['What do you do? (farmer, student, artisan, worker, business)', 'Aap kya kaam karte hain? (kisan, student, karigar, mazdoor, business)', 'आप क्या काम करते हैं? (किसान, छात्र, कारीगर, मज़दूर, व्यापार)'], gender: ['Are you male or female?', 'Aap purush hain ya mahila?', 'आप पुरुष हैं या महिला?'], landOwner: ['Do you own farmland? (yes or no)', 'Kya aapke naam par kheti ki zameen hai? (haan ya nahi)', 'क्या आपके नाम पर खेती की ज़मीन है? (हाँ या नहीं)'], newName: ['What is the new name, exactly as it should appear?', 'Naya naam kya hona chahiye, jaisa likhna hai?', 'नया नाम क्या होना चाहिए, जैसा लिखना है?'], newMobile: ['Tell me the new mobile number.', 'Naya mobile number batayein.', 'नया मोबाइल नंबर बताइए।'], newDob: ['What is the correct date of birth? (for example 15/03/1998)', 'Sahi janm tithi kya hai? (jaise 15/03/1998)', 'सही जन्म तिथि क्या है? (जैसे 15/03/1998)'], incidentDescription: ['Please describe what happened.', 'Kripya batayein kya hua.', 'कृपया बताइए क्या हुआ।'], incidentDate: ['When did it happen? (for example today, yesterday or 15/03/2026)', 'Yeh kab hua? (jaise aaj, kal ya 15/03/2026)', 'यह कब हुआ? (जैसे आज, कल या 15/03/2026)'], incidentLocation: ['Where did it happen?', 'Yeh kahan hua?', 'यह कहाँ हुआ?'], persons: ['Who was involved, if you know? (say "skip" if not)', 'Kaun kaun shaamil tha, agar pata ho? (na pata ho to "skip" boliye)', 'कौन-कौन शामिल था, अगर पता हो? (न पता हो तो "skip" बोलिए)'], evidence: ['Any witness or evidence? (say "skip" if none)', 'Koi gawah ya saboot? (na ho to "skip" boliye)', 'कोई गवाह या सबूत? (न हो तो "skip" बोलिए)'], name: ['What is your name?', 'Aapka naam kya hai?', 'आपका नाम क्या है?'], address: ['Which address do you live at?', 'Aap kis pate par rehte hain?', 'आप किस पते पर रहते हैं?'], state: ['Which state?', 'Kaun sa state?', 'कौन सा राज्य?'], annualIncome: ['What is your annual family income?', 'Aapki saalana family income kitni hai?', 'आपकी सालाना पारिवारिक आमदनी कितनी है?'], newAddress: ['Tell me the new address.', 'Naya address batayein.', 'नया पता बताइए।'], correction: ['What needs to be corrected (name, date of birth, address)?', 'Kya sudhaarna hai (naam, janm tithi, pata)?', 'क्या सुधारना है (नाम, जन्म तिथि, पता)?'], age: ['What is your age?', 'Aapki umar kitni hai?', 'आपकी उम्र कितनी है?'], qualification: ['What is your highest qualification (for example B.Tech)?', 'Aapki sabse badi qualification kya hai (jaise B.Tech)?', 'आपकी सबसे बड़ी योग्यता क्या है (जैसे बी.टेक)?'] };
const lab = (k, l) => LABEL[k][l === 'en' ? 0 : l === 'hi' ? 2 : 1], ask = (k, l) => ASK[k][l === 'en' ? 0 : l === 'hi' ? 2 : 1];
const KEYS = { name: /naam|name|नाम/i, address: /address|pata|पता/i, annualIncome: /income|aamdani|आमदनी/i, age: /age|umar|उम्र/i, newAddress: /address|pata|पता/i, state: /state|rajya|राज्य/i, qualification: /qualification|yogyata|योग्यता/i };
const fmt = (k, v) => (typeof v === 'boolean' ? (v ? 'Yes' : 'No') : k === 'newMobile' ? 'XXXXXXXX' + String(v).slice(-2) : k === 'annualIncome' ? 'Rs. ' + Number(v).toLocaleString('en-IN') : v);
const valid = { gender: (v) => ['male', 'female'].includes(v), occupation: (v) => !!v, newMobile: (v) => /^[6-9]\d{9}$/.test(v), newDob: (v) => /^\d{4}-\d{2}-\d{2}$/.test(v) && new Date(v) < new Date() && !isNaN(new Date(v)), name: (v) => /^[^\d]{2,}$/.test(v), age: (v) => v >= 14 && v <= 100, annualIncome: (v) => v > 0 };

const ORG_WORDS = { ssc: ['ssc'], railway: ['railway', 'rrb', 'रेलवे'], bank: ['bank', 'banking', 'बैंक'], defence: ['army', 'navy', 'air force', 'defence', 'सेना'], upsc: [] };
function jobRoute(raw, has) {
  const p = prep(raw), applyW = has('apply', 'bharna', 'form', 'banwana', 'आवेदन', 'bharte', 'fill');
  const hit = JOBS.find((j) => hasKw(p, j.kw));
  if (hit) { const sid = hit.id === 'upsc_cse' ? 'upsc_cse' : 'job_' + hit.id; return applyW ? sid : `job:info:${hit.id}`; }
  if (hasKw(p, ['upsc', 'यूपीएससी'])) return applyW ? 'upsc_cse' : 'upsc_info';
  for (const [org, words] of Object.entries(ORG_WORDS)) if (words.length && hasKw(p, words)) return `job:menu:${org}`;
  if (hasKw(p, ['sarkari naukri', 'सरकारी नौकरी', 'government job', 'government jobs', 'govt job', 'naukri', 'नौकरी', 'recruitment', 'bharti', 'भर्ती', 'jobs', 'job'])) return 'job_search';
  return null;
}
const LEGACY_KW = { pmkisan: ['pm kisan', 'पीएम किसान'], ayushman: ['ayushman', 'आयुष्मान'], pension: ['old age pension', 'budhapa pension'], awas: ['awas', 'आवास'], ujjwala: ['ujjwala', 'उज्ज्वला'], sukanya: ['sukanya', 'सुकन्या'] };
function serviceRoute(raw, has) {
  const p = prep(raw), statusW = has('status', 'स्टेटस'), applyW = has('apply', 'bharna', 'banwana', 'banwani', 'आवेदन', 'बनवाना', 'karna hai', 'karni hai', 'karwana', 'करना है', 'करनी है');
  if (hasKw(p, ['corruption', 'bhrashtachar', 'भ्रष्टाचार', 'rishwat', 'रिश्वत', 'pension delay', 'ration nahi mil', 'public service complaint'])) return 'grievance_complaint';
  const occ = extract(raw).occupation;
  if (has('scheme', 'yojana', 'योजना') && occ && has('main', 'mai', 'i am', 'मैं', 'hoon', 'hun', 'हूं')) return 'scheme_screen';
  const ex = Object.keys(SCHEME_EXTRA).find((id) => hasKw(p, SCHEME_EXTRA[id].kw)), lg = Object.keys(LEGACY_KW).find((id) => hasKw(p, LEGACY_KW[id])), sid = ex || lg;
  if (sid && !statusW) {
    if (has('prepare', 'tayar', 'taiyar', 'तैयार')) return 'scheme_' + sid;
    if (has('eligib', 'patra', 'पात्र')) return 'screen:' + sid;
    if (ex) return applyW ? 'scheme_' + sid : 'scheme:info:' + sid;
  }
  const dir = SERVICE_DIR.find((d) => hasKw(p, d.kw));
  if (dir && !statusW) { if (dir.id === 'income_certificate') return 'income_certificate'; return applyW ? 'svc_' + dir.id : `svc:info:${dir.id}`; }
  return null;
}
export function route(raw) {
  const p = prep(raw), has = (...w) => w.some((x) => p.includes(prep(x)));
  if (isEmergency(raw)) return 'emergency';
  if (classifyPolice(raw) && has('police', 'complaint', 'shikayat', 'fir', 'पुलिस', 'शिकायत', 'maarpeet', 'मारपीट', 'chori', 'चोरी', 'dhamki', 'धमकी', 'cyber', 'fraud')) return 'police_complaint';
  { const r = docRoute(raw); if (r && !(r === 'doc:menu:pan' && has('pan card', 'पैन') && has('correction', 'sudhar', 'सुधार'))) return r; }
  { const r = jobRoute(raw, has); if (r) return r; }
  if (has('aadhaar', 'aadhar', 'आधार') && has('address', 'pata', 'पता')) return 'aadhaar_address';
  if (has('pan card', 'pan', 'पैन') && has('correction', 'sudhar', 'change', 'badal', 'सुधार')) return 'pan_correction';
  { const r = serviceRoute(raw, has); if (r) return r; }
  return null;
}
const missing = (s) => SERVICES[s.id].fields.filter((k) => s.fields[k] == null && (!SERVICES[s.id].when?.[k] || SERVICES[s.id].when[k](s.fields)));
const m = (text, extra = {}) => ({ text, ...extra });

function review(s, l) {
  const sv = SERVICES[s.id], rows = sv.fields.map((k) => ({ key: k, label: lab(k, 'en'), value: fmt(k, s.fields[k]) }));
  let note = '';
  if (s.id === 'police_complaint') note = 'COMPLAINT DRAFT prepared by BolSeva — not an FIR, not sent to the police. Your description is kept in your own words.';
  if (sv.job) note = jobNote(sv.job, s.fields);
  if (s.id === 'grievance_complaint') note = 'LOCAL GRIEVANCE DRAFT prepared by BolSeva — not an official submission. File it on CPGRAMS or with the department.';
  if (s.fields.stateInferred) note += ' State was taken from the city you said — please check it.';
  const q = L(l, 'Kya yeh sahi hai? Confirm karne par BolSeva local request banayega (official submission nahi).', 'Is this correct? On confirm BolSeva creates a local assistance request (not an official submission).', 'क्या यह सही है? कन्फ़र्म करने पर बोलसेवा लोकल रिक्वेस्ट बनाएगा (आधिकारिक सबमिशन नहीं)।');
  return { form: { ...s, stage: 'review' }, msgs: [m(q, { card: { type: 'form-review', title: sv.title, rows, note }, actions: [{ label: L(l, 'Haan, confirm karein', 'Yes, confirm', 'हाँ, कन्फ़र्म करें'), cmd: 'confirm', kind: 'ok' }, { label: L(l, 'Cancel', 'Cancel', 'रद्द करें'), cmd: 'cancel' }] })] };
}
function nextAsk(s, l) {
  const miss = missing(s);
  if (!miss.length) return SERVICES[s.id].results ? results(s, l) : review(s, l);
  const have = SERVICES[s.id].fields.filter((k) => s.fields[k] != null).map((k) => `${lab(k, l)}: ${fmt(k, s.fields[k])}`);
  const got = have.length ? L(l, 'Maine yeh note kiya: ', 'I noted: ', 'मैंने यह नोट किया: ') + have.join(', ') + '. ' : '';
  return { form: { ...s, stage: 'collect', asking: miss[0] }, msgs: [m(got + ask(miss[0], l))] };
}
export function begin(id, raw, l) {
  if (id === 'emergency') return { form: null, msgs: [m(L(l, 'Agar aap khatre mein hain to turant 112 par call karein.', 'If you are in danger, call 112 immediately.', 'अगर आप खतरे में हैं तो तुरंत 112 पर कॉल करें।'), { card: { type: 'emergency' }, actions: [{ label: 'Call 112', cmd: 'link', value: 'tel:112', kind: 'ok' }] })] };
  if (id === 'police_complaint') {
    const cat = classifyPolice(raw), s0 = { id, cat: cat.id, fields: { incidentDescription: stripSensitive(raw).trim() }, stage: cat.high ? 'safety' : 'collect', history: [] };
    if (cat.portal) s0.portal = cat.portal;
    if (cat.high) return { form: s0, msgs: [m(L(l, `Yeh "${cat.title}" ki shikayat lagti hai. Kya aap abhi surakshit hain? Agar turant madad chahiye to 112 par call karein.`, `This looks like a "${cat.title}" complaint. Are you safe right now? If you need help immediately, call 112.`, `यह "${cat.title}" की शिकायत लगती है। क्या आप अभी सुरक्षित हैं? तुरंत मदद चाहिए तो 112 पर कॉल करें।`), { card: { type: 'emergency' }, actions: [{ label: L(l, 'Haan, main surakshit hoon', "Yes, I'm safe", 'हाँ, मैं सुरक्षित हूँ'), cmd: 'safe', kind: 'ok' }, { label: L(l, 'Nahi, madad chahiye', 'No, I need help', 'नहीं, मदद चाहिए'), cmd: 'unsafe' }] })] };
    return collect(s0, raw, l);
  }
  if (id.startsWith('doc:')) {
    const [, kind, d, a] = id.split(':'), D = DOCS[d];
    if (kind === 'menu') return { form: null, msgs: [m(L(l, `${D.title}: aap kya karna chahte hain? Yahan sirf wahi vikalp hain jo is document par lagu hote hain.`, `${D.title}: what would you like to do? Only options that apply to this document are shown.`, `${D.title}: आप क्या करना चाहते हैं? यहाँ केवल वही विकल्प हैं जो इस दस्तावेज़ पर लागू होते हैं।`), { actions: D.actions.map((x) => ({ label: ACT_TITLE[x], cmd: 'prepare', value: FORM_FIELDS[x] ? (LEGACY[`${d}:${x}`] || `doc_${d}_${x}`) : x === 'status' ? `doc:info:${d}:status` : `doc:info:${d}:${x}` })) })] };
    if (kind === 'na') return { form: null, msgs: [m(L(l, `${ACT_TITLE[a]} ${D.title} par lagu nahi hota. Yeh vikalp dekhiye:`, `"${ACT_TITLE[a]}" does not apply to ${D.title}. Please choose one of these:`, `"${ACT_TITLE[a]}" ${D.title} पर लागू नहीं होता। इनमें से चुनिए:`), { actions: D.actions.map((x) => ({ label: ACT_TITLE[x], cmd: 'prepare', value: FORM_FIELDS[x] ? (LEGACY[`${d}:${x}`] || `doc_${d}_${x}`) : `doc:info:${d}:${x}` })) })] };
    const body = { docs: `Required documents for ${D.title}: ${D.need}`, eligibility: `Eligibility for ${D.title}: ${D.elig} (General guidance — verify on the official portal.)`, steps: `Steps for ${D.title}: 1) Check eligibility. 2) Keep your documents ready. 3) Open the official portal and choose the service. 4) Verify identity, upload documents and pay any fee there. 5) Note your official application number. ${DOC_OFFICIAL(d)}`, portal: `Official portal for ${D.title}. BolSeva is not a government site.`, status: `To check an official application, use the official portal with your official application number. To check a BolSeva assistance request, say its ID (for example BOL-DOC-1001).` }[a];
    return { form: null, msgs: [m(body, { actions: [{ label: 'Open official portal', cmd: 'link', value: D.portal, kind: 'ok' }] })] };
  }
  if (id === 'job_search') return collect({ id, fields: {}, stage: 'collect', history: [] }, raw, l);
  if (id === 'scheme_screen' || id.startsWith('screen:')) return collect({ id: 'scheme_screen', target: id.startsWith('screen:') ? id.slice(7) : null, fields: {}, stage: 'collect', history: [] }, raw, l);
  if (id === 'grievance_complaint') return collect({ id, fields: { incidentDescription: stripSensitive(raw).trim() }, stage: 'collect', history: [] }, raw, l);
  if (id.startsWith('job:menu:')) { const org = id.split(':')[2]; return { form: null, msgs: [m(L(l, 'Yeh bharti categories hain. Kisi par dabaiye details ke liye (sample jaankari, live vacancy nahi).', 'These are the recruitment categories. Tap one for details (sample information, not live vacancies).', 'ये भर्ती श्रेणियां हैं। विवरण के लिए किसी पर दबाइए (नमूना जानकारी, लाइव रिक्ति नहीं)।'), { actions: (ORG_MENUS[org] || []).map((x) => ({ label: JOBS.find((j) => j.id === x).title, cmd: 'prepare', value: `job:info:${x}` })) })] }; }
  if (id.startsWith('job:info:')) {
    const j = JOBS.find((x) => x.id === id.split(':')[2]), sid = j.id === 'upsc_cse' ? 'upsc_cse' : 'job_' + j.id;
    return { form: null, msgs: [m(`${j.title} — ${j.org}\nGroup: ${j.group} · Posts: ${j.posts}\nWork: ${j.duties}\nEligibility (typical, general category): minimum ${['', '10th pass', '12th pass', 'graduate', 'post-graduate'][j.minQual]}, age ${j.minAge}–${j.maxAge}\nSelection: ${j.selection}\nPattern: ${j.pattern}\nPay: ${j.pay}\nDocuments: ${j.docs}\nFee: ${j.fee}\nDeadline: ${j.deadline}\nSAMPLE information, not a live notification — always confirm on the official website.`, { actions: [{ label: L(l, 'Voice se application taiyaar karein', 'Prepare application by voice', 'आवाज़ से आवेदन तैयार करें'), cmd: 'prepare', value: sid, kind: 'ok' }, { label: 'Official website', cmd: 'link', value: j.portal }] })] };
  }
  if (id === 'svc:menu') return { form: null, msgs: [m(L(l, 'Kaun si sarkari seva chahiye?', 'Which government service do you need?', 'कौन सी सरकारी सेवा चाहिए?'), { actions: SERVICE_DIR.map((d) => ({ label: d.title, cmd: 'prepare', value: `svc:info:${d.id}` })) })] };
  if (id.startsWith('svc:info:')) {
    const d = SERVICE_DIR.find((x) => x.id === id.split(':')[2]), fid = d.id === 'income_certificate' ? 'income_certificate' : 'svc_' + d.id;
    return { form: null, msgs: [m(`${d.title} (${d.dept})\n${d.desc}\nEligibility: ${d.elig}\nDocuments: ${d.docs}\nSteps: ${d.steps.map((x, i) => `${i + 1}) ${x}`).join(' ')}\nProcedure and portal differ by state — tell me your state when you apply. General guidance; verify on the official site.`, { actions: [{ label: L(l, 'Voice se apply karein', 'Apply using voice', 'आवाज़ से आवेदन करें'), cmd: 'prepare', value: fid, kind: 'ok' }, { label: 'Official website', cmd: 'link', value: d.portal }, { label: L(l, 'Application track karein', 'Track application', 'आवेदन ट्रैक करें'), cmd: 'track' }] })] };
  }
  if (id.startsWith('scheme:info:')) {
    const sid = id.split(':')[2], sc = ALL[sid];
    return { form: null, msgs: [m(`${sc.name}\nBenefit: ${sc.benefit}\nFor: ${sc.who}\nDocuments: ${sc.docs || 'See the official portal'}\nHow to apply: 1) Check eligibility 2) Keep documents ready 3) Apply on the official portal or at your nearest Common Service Centre / gram panchayat 4) Note your application number and track it.\nDemo information — eligibility and benefits are decided by the authorities.`, { actions: [{ label: L(l, 'Voice se application taiyaar karein', 'Prepare application by voice', 'आवाज़ से आवेदन तैयार करें'), cmd: 'prepare', value: 'scheme_' + sid, kind: 'ok' }, { label: L(l, 'Meri eligibility check karein', 'Check my eligibility', 'मेरी पात्रता जाँचें'), cmd: 'prepare', value: 'screen:' + sid }, { label: 'Official portal', cmd: 'link', value: SCHEME_PORTAL[sid] || sc.portal }] })] };
  }
  if (id === 'upsc_info') return { form: null, msgs: [m(L(l, 'UPSC Civil Services (IAS/IPS/IFS): graduate, aam taur par 21–32 saal. Prelims, Mains aur Interview. Sample jaankari hai; official notification upsc.gov.in par dekhein. Live vacancy ya deadline mere paas nahi hai. UPSC mein CSE (IAS/IPS, graduate), CDS (defence officer, graduate) aur NDA (12th ke baad) alag exams hain.', 'UPSC Civil Services (IAS/IPS/IFS): graduate, usually age 21–32 (general). Prelims, Mains and Interview. Sample information only; check the official notification at upsc.gov.in. I have no live vacancy or deadline data.', 'यूपीएससी सिविल सेवा (आईएएस/आईपीएस/आईएफएस): स्नातक, आमतौर पर 21–32 वर्ष। प्रीलिम्स, मेन्स और इंटरव्यू। यह नमूना जानकारी है; आधिकारिक अधिसूचना upsc.gov.in पर देखें।'), { actions: [{ label: L(l, 'Application voice se taiyaar karein', 'Prepare application by voice', 'आवेदन आवाज़ से तैयार करें'), cmd: 'prepare', value: 'upsc_cse', kind: 'ok' }, { label: 'UPSC CDS', cmd: 'prepare', value: 'job:info:upsc_cds' }, { label: 'UPSC NDA', cmd: 'prepare', value: 'job:info:upsc_nda' }, { label: 'upsc.gov.in', cmd: 'link', value: PORTALS.upsc }] })] };
  const s = { id, fields: {}, stage: 'collect', seed: raw, history: [] };
  if (SERVICES[id].choice) return { form: { ...s, stage: 'choice' }, msgs: [m(L(l, `Aap "${SERVICES[id].title}" chahte hain. Kya aapko official procedure jaana hai ya application request prepare karni hai?`, `You want "${SERVICES[id].title}". Do you want the official procedure, or should I prepare an application request?`, `आप "${SERVICES[id].title}" चाहते हैं। क्या आपको आधिकारिक प्रक्रिया जाननी है या आवेदन अनुरोध तैयार करना है?`), { actions: [{ label: L(l, 'Application prepare karo', 'Prepare application', 'आवेदन तैयार करें'), cmd: 'prepare', kind: 'ok' }, { label: L(l, 'Official procedure', 'Official procedure', 'आधिकारिक प्रक्रिया'), cmd: 'official' }] })] };
  return collect(s, raw, l);
}
function collect(s, raw, l) {
  const e = extract(raw), keep = SERVICES[s.id].fields.concat(['stateInferred', 'qualLevel', 'stream']);
  const fields = { ...s.fields };
  for (const [k, v] of Object.entries(e)) if (keep.includes(k)) fields[k] = v;
  if (s.id === 'upsc_cse' && fields.stream && fields.qualification) fields.qualification += ' ' + fields.stream;
  const sk = /^(skip|koi nahi|none|pata nahi|नहीं पता|कोई नहीं)$/i.test(raw.trim());
  if (s.asking && (SERVICES[s.id].optional || []).includes(s.asking) && sk) fields[s.asking] = 'Not provided';
  const ak = s.asking;                                   // a bare answer ("Rahul Sharma", "3 lakh") fills the field being asked
  if (ak && fields[ak] == null && raw.trim() && fields[ak] !== 'Not provided') { const t = stripSensitive(raw).trim(); fields[ak] = ak === 'name' ? parseName(t) : ak === 'annualIncome' ? parseIncome(t) : ak === 'age' ? parseIncome(t) : ak === 'incidentDate' ? extractDate(t) : ak === 'newMobile' ? (t.match(/[6-9]\d{9}/) || [null])[0] : ak === 'newDob' ? extract(t).newDob : ak === 'newName' ? title(t) : ak === 'occupation' ? extract(t).occupation : ak === 'gender' ? extract(t).gender : ak === 'landOwner' ? (/(nahi|no|नहीं)/i.test(t) ? false : /(haan|yes|hai|हां|हाँ)/i.test(t) ? true : undefined) : t; }
  for (const k of Object.keys(fields)) if (valid[k] && fields[k] != null && !valid[k](fields[k])) delete fields[k];
  const hist = [...(s.history || [])]; for (const k of Object.keys(fields)) if (s.fields[k] !== fields[k] && !hist.includes(k)) hist.push(k);
  return nextAsk({ ...s, fields, history: hist, asking: null }, l);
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
  if (s.draftId) { updateRequest(s.draftId, { status: 'confirmed_local', fields }); return findRequest(s.draftId); }
  return createRequest({ prefix: sv.prefix, title: sv.title, fields, portal, formId: s.id });
}
export function saveDraft(f) {
  const sv = f && SERVICES[f.id]; if (!sv || sv.results || ['choice', 'safety'].includes(f.stage)) return null;
  const fields = Object.fromEntries(sv.fields.filter((k) => f.fields[k] != null).map((k) => [k, f.fields[k]]));
  if (!Object.keys(fields).length) return null;
  if (f.draftId) { updateRequest(f.draftId, { fields, status: 'awaiting' }); return findRequest(f.draftId); }
  return createRequest({ prefix: sv.prefix, title: sv.title, fields, portal: f.portal || sv.portal, status: 'awaiting', formId: f.id });
}
export function resume(rec, l) {
  const sv = SERVICES[rec.formId]; if (!sv) return null;
  const fields = { ...rec.fields }; for (const k of Object.keys(fields)) if (valid[k] && !valid[k](fields[k])) delete fields[k];
  if (fields.qualification) fields.qualLevel = qualLevelOf(fields.qualification);
  return nextAsk({ id: rec.formId, fields, stage: 'collect', history: [], draftId: rec.id }, l);
}
export const reprompt = (s, l) => (s.stage === 'review' ? review(s, l) : s.stage === 'collect' ? nextAsk(s, l) : { form: s, msgs: [] });
export function searchCatalog(q) {
  const p = prep(q || ''); if (p.length < 2) return [];
  const out = [], add = (label, value, type, text) => { if (prep(text).includes(p)) out.push({ label, value, type }); };
  for (const [id, d] of Object.entries(DOCS)) add(d.title, `doc:menu:${id}`, 'Document', `${d.title} ${d.kw.join(' ')}`);
  for (const j of JOBS) add(j.title, `job:info:${j.id}`, 'Job', `${j.title} ${j.kw.join(' ')} ${j.cat} ${j.org}`);
  for (const d of SERVICE_DIR) add(d.title, `svc:info:${d.id}`, 'Service', `${d.title} ${d.kw.join(' ')} ${d.dept}`);
  for (const [id, sc] of Object.entries(ALL)) add(sc.name, `scheme:info:${id}`, 'Scheme', `${sc.name} ${(sc.kw || []).join(' ')}`);
  return out.slice(0, 8);
}
export function step(s, inp, l) {
  const text = inp.text || '', p = prep(text), cmd = inp.cmd;
  const has = (...w) => w.some((x) => new RegExp(`(?<=^|\\s)${prep(x)}(?=\\s|$)`).test(p));
  if (cmd === 'cancel' || has('cancel', 'रद्द', 'band karo')) return { form: null, msgs: [m(L(l, 'Application cancel kar di gayi. Kuch save nahi hua.', 'Application cancelled. Nothing was saved.', 'आवेदन रद्द किया गया। कुछ सेव नहीं हुआ।'))] };
  if (hasSensitive(text)) return { form: s, msgs: [m(L(l, 'Kripya Aadhaar/PAN number ya OTP na batayein. BolSeva ise kabhi nahi maangta. Maine use nahi liya.', 'Please do not share Aadhaar/PAN numbers or OTPs. BolSeva never asks for them, and I did not keep it.', 'कृपया आधार/पैन नंबर या ओटीपी न बताएं। बोलसेवा इन्हें कभी नहीं मांगता। मैंने इसे नहीं रखा।'))] };
  if (s.stage === 'safety') {
    if (cmd === 'unsafe' || has('nahi', 'not safe', 'khatra', 'asurakshit', 'bachao', 'नहीं', 'खतरा')) return begin('emergency', '', l);
    if (cmd === 'safe' || has('haan', 'yes', 'surakshit', 'safe', 'हां', 'हाँ', 'सुरक्षित')) return collect({ ...s, stage: 'collect' }, '', l);
    return { form: s, msgs: [m(L(l, 'Kya aap abhi surakshit hain? "haan" ya "nahi" boliye.', 'Are you safe right now? Say "yes" or "no".', 'क्या आप अभी सुरक्षित हैं? "हाँ" या "नहीं" बोलिए।'))] };
  }
  if (s.stage === 'choice') {
    if (cmd === 'official' || has('official', 'procedure', 'jaanna', 'steps')) return { form: null, msgs: [m(`${SERVICES[s.id].official}`, { actions: [{ label: 'Open official portal', cmd: 'link', value: SERVICES[s.id].portal, kind: 'ok' }] })] };
    return collect({ ...s, stage: 'collect' }, s.seed, l);
  }
  // corrections work in any stage: update only the named field
  const sv = SERVICES[s.id], corr = has('change', 'galat', 'wrong', 'badlo', 'badal', 'sudhar', 'nahi') && sv.fields.find((k) => KEYS[k]?.test(text));
  if (corr) {
    const after = text.split(/\bnahi\b|नहीं|\bnot\b/i).pop(), e = extract(`${corr === 'annualIncome' ? 'income ' : ''}${after}`), nv = e[corr] ?? (corr === 'annualIncome' ? parseIncome(after) : null);
    if (nv != null && /nahi|नहीं|\bnot\b/i.test(text)) return nextAsk({ ...s, fields: { ...s.fields, [corr]: nv } }, l);
    return { form: { ...s, stage: 'collect', asking: corr, fields: { ...s.fields, [corr]: null } }, msgs: [m(ask(corr, l))] };
  }
  if (s.stage === 'review') {
    if (cmd === 'confirm' || has('haan', 'yes', 'confirm', 'हां', 'हाँ')) {
      const sv = SERVICES[s.id], portal = s.portal || sv.portal, rec = commit(s, sv, portal);
      return { form: null, msgs: [m(L(l, `Local assistance request ban gayi: ${rec.id}. Yeh BolSeva ID hai, official sarkari application number nahi. Agla kadam: ${sv.official}`, `Local assistance request created: ${rec.id}. This is a BolSeva ID, not an official government number. Next step: ${sv.official}`, `लोकल अनुरोध बन गया: ${rec.id}। यह बोलसेवा आईडी है, आधिकारिक सरकारी नंबर नहीं। अगला कदम: ${sv.official}`), { speak: L(l, `Request ban gayi. BolSeva ID ${rec.id.split('').join(' ')}.`, `Request created. BolSeva ID ${rec.id.split('').join(' ')}.`), card: { type: 'ticket', rec }, actions: [{ label: 'Open official portal', cmd: 'link', value: portal, kind: 'ok' }, ...(s.id === 'police_complaint' ? [{ label: 'Call 112', cmd: 'link', value: 'tel:112' }] : [])] })] };
    }
    if (cmd === 'edit' || has('galat', 'wrong', 'change', 'badlo', 'badal', 'sudhar')) return { form: { ...s, stage: 'collect', asking: null }, msgs: [m(L(l, 'Kaunsi cheez badalni hai? Jaise "naam change karo" ya "income 4 lakh hai".', 'What should change? For example "change name" or "income is 4 lakh".', 'क्या बदलना है? जैसे "नाम बदलो" या "आमदनी 4 लाख है"।'))] };
  }
  if (has('start again', 'restart', 'shuru se', 'फिर से शुरू')) return begin(s.id, '', l);
  if (has('pichla', 'previous', 'undo', 'hata do', 'हटा', 'go back', 'peeche', 'wapas', 'पीछे')) { const k = (s.history || []).slice(-1)[0]; if (k) return nextAsk({ ...s, fields: { ...s.fields, [k]: null }, history: s.history.slice(0, -1) }, l); }
  if (has('form dikhao', 'dikhao', 'show form', 'details batao')) return review(s, l);
  return collect(s, text, l);
}
