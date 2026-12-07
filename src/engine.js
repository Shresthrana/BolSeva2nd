// Conversation engine: one question at a time, details repeated back before saving, interruptions handled gracefully.
// Reply languages: 'hi' = Devanagari Hindi, 'hl' = Roman Hindi (Hinglish), 'en' = English.
import { norm, tokens, detectIntent, smalltalk, parseYesNo, extractRef, parseName, parseIncome, parsePlace, matchScheme, pickService, pickCategory, pickGroup } from './nlu.js';
import * as Forms from './forms.js';
import { findRequest } from './apps.js';
import { SCHEMES, STATUS, loadAll, addRecord, nextRef, findRecord } from './data.js';

const IDX = { hl: 0, en: 1, hi: 2 };
export const t = (k, l, ...a) => { const v = S[k][IDX[l] ?? 0]; return typeof v === 'function' ? v(...a) : v; };
const inr = (v) => 'Rs. ' + Number(v).toLocaleString('en-IN');
export const SERVICES = { INC: 'Income Certificate', RES: 'Residence Certificate' };
export const CATS = { streetlight: 'Streetlight kharab', water: 'Pani ki samasya', road: 'Sadak / gaddhe', garbage: 'Kooda / kachra', drain: 'Naali jam' };
const SVC_HI = { INC: 'इनकम सर्टिफिकेट', RES: 'रेज़िडेंस सर्टिफिकेट' };
const CAT_HI = { streetlight: 'स्ट्रीटलाइट खराब', water: 'पानी की समस्या', road: 'सड़क / गड्ढे', garbage: 'कूड़ा / कचरा', drain: 'नाली जाम' };
const nm = (l, en, hi) => (l === 'hi' ? hi : en);

const S = {
  ask_ref: ['Zaroor! Kripya apna application reference number batayein.', 'Sure! Please tell me your application reference number.', 'ज़रूर! कृपया अपना एप्लिकेशन रेफ़रेंस नंबर बताइए।'],
  ask_name: ['Aapka naam kya hai?', 'What is your name?', 'आपका नाम क्या है?'],
  ask_state: ['Aap kaun se state mein rehte hain?', 'Which state do you live in?', 'आप किस राज्य में रहते हैं?'],
  ask_district: ['Aapka district kaun sa hai?', 'Which district are you in?', 'आपका ज़िला कौन सा है?'],
  ask_income: ['Aapki saal ki aamdani kitni hai? Jaise 1 lakh ya 80 hazaar.', 'What is your annual income? For example 1 lakh or 80 thousand.', 'आपकी सालाना आमदनी कितनी है? जैसे 1 लाख या 80 हज़ार।'],
  ask_city: ['Aap kis city ya gaon mein hain?', 'Which city or village are you in?', 'आप किस शहर या गाँव में हैं?'],
  ask_locality: ['Kaun si locality ya mohalla?', 'Which locality or neighbourhood?', 'कौन सा मोहल्ला या इलाका?'],
  ask_landmark: ["Paas mein koi landmark hai? Na ho to 'koi nahi' boliye.", "Is there a landmark nearby? Say 'none' if not.", "पास में कोई पहचान की जगह (लैंडमार्क) है? न हो तो 'कोई नहीं' बोलिए।"],
  say_ref: [(v) => `Aapka reference number ${v} hai.`, (v) => `Your reference number is ${v}.`, (v) => `आपका रेफ़रेंस नंबर ${v} है।`],
  say_name: [(v) => `Aapka naam ${v} hai.`, (v) => `Your name is ${v}.`, (v) => `आपका नाम ${v} है।`],
  say_state: [(v) => `Aapka state ${v} hai.`, (v) => `Your state is ${v}.`, (v) => `आपका राज्य ${v} है।`],
  say_district: [(v) => `Aapka district ${v} hai.`, (v) => `Your district is ${v}.`, (v) => `आपका ज़िला ${v} है।`],
  say_income: [(v) => `Aapki saalana aamdani ${v} hai.`, (v) => `Your annual income is ${v}.`, (v) => `आपकी सालाना आमदनी ${v} है।`],
  say_city: [(v) => `Aapki city ${v} hai.`, (v) => `Your city is ${v}.`, (v) => `आपका शहर ${v} है।`],
  say_locality: [(v) => `Locality ${v} hai.`, (v) => `The locality is ${v}.`, (v) => `इलाका ${v} है।`],
  say_landmark: [(v) => `Landmark: ${v}.`, (v) => `Landmark: ${v}.`, (v) => `लैंडमार्क: ${v}।`],
  confirmQ: ['Kya yeh sahi hai?', 'Is this correct?', 'क्या यह सही है?'],
  notParsed: ['Yeh samajh nahi aaya. ', "I didn't catch that. ", 'यह समझ नहीं आया। '],
  stuck: ['Lagta hai baat nahi ban rahi. Aap likhkar bata sakte hain, ya neeche se chuniye.', 'This is not working well. You can type your answer, or choose below.', 'लगता है बात नहीं बन रही। आप लिखकर बता सकते हैं, या नीचे से चुनिए।'],
  editPrompt: ['Theek hai. Sahi jaankari likhiye ya dobara boliye.', 'Okay. Please type or say the correct value.', 'ठीक है। सही जानकारी लिखिए या दोबारा बोलिए।'],
  retryPrompt: ['Koi baat nahi. Dobara boliye.', 'No problem. Please say it again.', 'कोई बात नहीं। दोबारा बोलिए।'],
  yesNo: ["Kripya 'haan' ya 'nahi' boliye, ya button dabaiye.", "Please say 'yes' or 'no', or tap a button.", "कृपया 'हाँ' या 'नहीं' बोलिए, या बटन दबाइए।"],
  qApply: ['Kya aap application submit karna chahte hain?', 'Do you want to submit this application?', 'क्या आप एप्लिकेशन सबमिट करना चाहते हैं?'],
  qComplaint: ['Kya aap yeh shikayat darj karna chahte hain?', 'Do you want to register this complaint?', 'क्या आप यह शिकायत दर्ज करना चाहते हैं?'],
  doneApply: [(r) => `Aapka application submit ho gaya. Aapka reference number ${r} hai. Ise yaad rakhiye.`, (r) => `Your application has been submitted. Your reference number is ${r}. Please note it down.`, (r) => `आपका एप्लिकेशन सबमिट हो गया। आपका रेफ़रेंस नंबर ${r} है। इसे याद रखिए।`],
  doneComplaint: [(r) => `Aapki shikayat darj ho gayi. Complaint ID ${r} hai. Status: Submitted.`, (r) => `Your complaint is registered. Complaint ID ${r}. Status: Submitted.`, (r) => `आपकी शिकायत दर्ज हो गई। शिकायत आईडी ${r} है। स्थिति: सबमिट।`],
  notFound: ['Is number se demo database mein koi record nahi mila. Kripya number dobara batayein.', 'No record found for this number in the demo database. Please tell me the number again.', 'इस नंबर से डेमो डेटाबेस में कोई रिकॉर्ड नहीं मिला। कृपया नंबर दोबारा बताइए।'],
  selApply: ['Aap kaun si service ke liye apply karna chahte hain?', 'Which service would you like to apply for?', 'आप किस सेवा के लिए आवेदन करना चाहते हैं?'],
  selCat: ['Aapko kaun si samasya report karni hai?', 'Which problem would you like to report?', 'आपको कौन सी समस्या दर्ज करनी है?'],
  schemesIntro: ['Yeh kuch sarkari yojanayein hain. Kisi ka naam boliye ya dabaiye.', 'Here are some government schemes. Say or tap one for details.', 'ये कुछ सरकारी योजनाएं हैं। किसी का नाम बोलिए या दबाइए।'],
  introApply: ['Main aapki madad karunga.', "I'll help you with that.", 'मैं आपकी मदद करूँगा।'],
  introComplaint: [(c) => `Samajh gaya, ${c} ki shikayat darj karte hain.`, (c) => `Understood, let's register a complaint: ${c}.`, (c) => `समझ गया, ${c} की शिकायत दर्ज करते हैं।`],
  cancelled: ['Theek hai, maine sab rok diya. Aap kuch aur poochh sakte hain.', 'Okay, I stopped everything. You can ask for something else.', 'ठीक है, मैंने सब रोक दिया। आप कुछ और पूछ सकते हैं।'],
  fresh: ['Naye sire se shuru karte hain. Boliye, kya chahiye?', "Let's start fresh. What do you need?", 'नए सिरे से शुरू करते हैं। बोलिए, क्या चाहिए?'],
  switched: ['Theek hai, pichla kaam band karke naya shuru karte hain.', "Okay, I'll set that aside and start the new request.", 'ठीक है, पिछला काम छोड़कर नया शुरू करते हैं।'],
  sameFlow: ['Hum yahi kaam kar rahe hain. ', "We're already on that. ", 'हम यही काम कर रहे हैं। '],
  nothing: ['Abhi koi pending kaam nahi hai. Aap naya kaam shuru kar sakte hain.', 'There is nothing pending. You can start something new.', 'अभी कोई काम बाकी नहीं है। आप नया काम शुरू कर सकते हैं।'],
  resumeQ: ['Kya hum pichla kaam jaari rakhein?', 'Shall we continue what we were doing?', 'क्या हम पिछला काम जारी रखें?'],
  repeatNone: ['Abhi dohrane ke liye kuch nahi hai.', 'There is nothing to repeat yet.', 'अभी दोहराने के लिए कुछ नहीं है।'],
  backNone: ['Peeche jaane ke liye kuch nahi hai.', 'There is nothing to go back to.', 'पीछे जाने के लिए कुछ नहीं है।'],
  backFirst: ['Hum pehle sawal par hi hain. ', 'We are already at the first question. ', 'हम पहले सवाल पर ही हैं। '],
  pickField: [(x) => `Aap kya badalna chahte hain? Jaise: ${x}.`, (x) => `What would you like to change? ${x}.`, (x) => `आप क्या बदलना चाहते हैं? जैसे: ${x}।`],
  pickFail: ['Samajh nahi aaya. Kaunsi cheez badalni hai?', 'Which item do you want to change?', 'समझ नहीं आया। कौन सी चीज़ बदलनी है?'],
  greet: ['Namaste! Main BolSeva hoon. Main yojana, status, application aur shikayat mein madad karta hoon. Kya karna hai?', 'Hello! I am BolSeva. I can help with schemes, status checks, applications and complaints. What would you like to do?', 'नमस्ते! मैं बोलसेवा हूँ। मैं योजना, स्टेटस, आवेदन और शिकायत में मदद करता हूँ। आप क्या करना चाहेंगे?'],
  hearme: ['Ji haan, mujhe aapki awaaz aa rahi hai. Boliye, main kaise madad karoon?', 'Yes, I can hear you. How can I help?', 'जी हाँ, मुझे आपकी आवाज़ आ रही है। बोलिए, मैं कैसे मदद करूँ?'],
  capab: ['Main yeh kar sakta hoon: sarkari yojana ki jaankari, application ya payment ka status, income ya residence certificate ke liye apply, aur civic shikayat darj karna.', 'I can: explain government schemes, check application or payment status, help you apply for income or residence certificates, and register civic complaints.', 'मैं ये कर सकता हूँ: सरकारी योजनाओं की जानकारी, एप्लिकेशन या पेमेंट का स्टेटस, इनकम या रेज़िडेंस सर्टिफिकेट के लिए आवेदन, और नागरिक शिकायत दर्ज करना।'],
  help: ['Aap bol sakte hain: "PM Kisan payment kab aayegi", "income certificate banwana hai", ya "streetlight kharab hai". Aap likh bhi sakte hain.', 'You can say: "When will my PM Kisan payment arrive", "I need an income certificate", or "streetlight is broken". You can also type.', 'आप बोल सकते हैं: "मेरी पीएम किसान की पेमेंट कब आएगी", "मुझे इनकम सर्टिफिकेट बनवाना है", या "स्ट्रीटलाइट खराब है"। आप लिख भी सकते हैं।'],
  thanks: ['Aapka swagat hai! Aur kuch madad chahiye?', "You're welcome! Anything else?", 'आपका स्वागत है! और कुछ मदद चाहिए?'],
  bye: ['Dhanyavad! Phir milenge.', 'Goodbye! See you again.', 'धन्यवाद! फिर मिलेंगे।'],
  discoverQ: ['Aap kis shreni mein aate hain? Chuniye ya boliye.', 'Which describes you best? Choose or say it.', 'आप किस श्रेणी में आते हैं? चुनिए या बोलिए।'],
  discoverRes: [(n) => `Aapke liye yeh yojanayein ho sakti hain: ${n}. Registration ka tareeka dekhne ke liye dabaiye.`, (n) => `These schemes may suit you: ${n}. Tap one to see how to register.`, (n) => `आपके लिए ये योजनाएं हो सकती हैं: ${n}। रजिस्ट्रेशन का तरीका देखने के लिए दबाइए।`],
  regSteps: [(n, d) => `${n} ke liye registration:\n1. Eligibility check karein.\n2. Zaroori kagaz taiyaar rakhein: ${d}.\n3. Official portal par ya nazdiki Common Service Centre / gram panchayat mein apply karein.\n4. Application number note karein; yahan BolSeva mein status check kar sakte hain.\nYeh demo jaankari hai — official website par verify karein.`, (n, d) => `How to register for ${n}:\n1. Check that you are eligible.\n2. Keep these documents ready: ${d}.\n3. Apply on the official portal, or at your nearest Common Service Centre / gram panchayat.\n4. Note your application number; you can check its status here in BolSeva.\nThis is demo information — please verify on the official website.`, (n, d) => `${n} के लिए रजिस्ट्रेशन:\n1. पात्रता जाँच लें।\n2. ज़रूरी कागज़ तैयार रखें: ${d}।\n3. आधिकारिक पोर्टल पर, या नज़दीकी कॉमन सर्विस सेंटर / ग्राम पंचायत में आवेदन करें।\n4. आवेदन नंबर नोट करें; यहाँ बोलसेवा में उसका स्टेटस देख सकते हैं।\nयह डेमो जानकारी है — आधिकारिक वेबसाइट पर जाँच लें।`],
  unknown1: [(h) => `Maine suna: "${h}". Yeh mujhe samajh nahi aaya. Aap yeh keh sakte hain: "PM Kisan payment kab aayegi", "income certificate banwana hai", ya "streetlight kharab hai".`, (h) => `I heard: "${h}". I couldn't match that to a service. Try: "When will my PM Kisan payment arrive", "I need an income certificate", or "streetlight is broken".`, (h) => `मैंने सुना: "${h}"। यह मुझे समझ नहीं आया। आप कह सकते हैं: "मेरी पीएम किसान की पेमेंट कब आएगी", "मुझे इनकम सर्टिफिकेट बनवाना है", या "स्ट्रीटलाइट खराब है"।`],
  unknown2: ['Mujhe abhi bhi samajh nahi aaya. Neeche se koi seva chuniye, ya likhkar bataiye.', "I still couldn't understand. Please choose a service below, or type it.", 'मुझे अभी भी समझ नहीं आया। नीचे से कोई सेवा चुनिए, या लिखकर बताइए।'],
};

const FIELDS = {
  ref: { label: 'Reference number', parse: (i) => extractRef(i.alts || [i.text]) },
  name: { label: 'Name', parse: (i) => parseName(i.text) },
  state: { label: 'State', parse: (i, n) => parsePlace(i.text, n) },
  district: { label: 'District', parse: (i, n) => parsePlace(i.text, n) },
  income: { label: 'Annual income', parse: (i) => parseIncome(i.text), fmt: inr },
  city: { label: 'City / village', parse: (i, n) => parsePlace(i.text, n) },
  locality: { label: 'Locality', parse: (i, n) => parsePlace(i.text, n) },
  landmark: { label: 'Landmark', parse: (i, n) => parsePlace(i.text, n, true) },
};
const fmt = (k, v) => (FIELDS[k].fmt ? FIELDS[k].fmt(v) : v);
const FLOWS = { status: ['ref'], apply: ['name', 'state', 'district', 'income'], complaint: ['city', 'locality', 'landmark'] };
const KEYWORDS = { name: ['naam', 'name', 'नाम'], state: ['state', 'rajya', 'राज्य', 'स्टेट'], district: ['district', 'zila', 'jila', 'जिला', 'ज़िला'], income: ['income', 'aamdani', 'salana', 'आमदनी', 'आय', 'इनकम'], city: ['city', 'shahar', 'gaon', 'शहर', 'गांव'], locality: ['locality', 'mohalla', 'area', 'मोहल्ला', 'इलाका'], landmark: ['landmark', 'लैंडमार्क'] };
const LABEL_HI = { name: 'नाम', state: 'राज्य', district: 'ज़िला', income: 'आमदनी', city: 'शहर', locality: 'इलाका', landmark: 'लैंडमार्क' };

export const fresh = () => ({ flow: null, stage: null, fields: [], idx: 0, data: {}, pending: null, returnTo: null, origin: null, intro: null, fails: 0, paused: false, meta: { last: [], unk: 0 } });
const msg = (text, extra = {}) => ({ text, ...extra });
const spell = (v) => String(v).split('').join(' ');
const btn = (l, hl, en, hi) => (l === 'en' ? en : l === 'hi' ? hi : hl);
const confirmActions = (l) => [{ label: btn(l, 'Haan, sahi hai', 'Yes, correct', 'हाँ, सही है'), cmd: 'confirm', kind: 'ok' }, { label: btn(l, 'Badlein', 'Edit', 'बदलें'), cmd: 'edit' }, { label: btn(l, 'Dobara boliye', 'Retry', 'दोबारा बोलिए'), cmd: 'retry' }];
const cancelBtn = (l) => ({ label: btn(l, 'Cancel', 'Cancel', 'रद्द करें'), cmd: 'cancel' });
const serviceChips = (l) => [['schemes', 'Sarkari Yojana', 'Schemes', 'सरकारी योजनाएं'], ['status', 'Application Status', 'Application Status', 'एप्लिकेशन स्टेटस'], ['apply', 'Service ke liye Apply', 'Apply for a Service', 'सेवा के लिए आवेदन'], ['complaint', 'Shikayat darj karein', 'Report a Problem', 'शिकायत दर्ज करें']]
  .map(([kind, a, b, c]) => ({ label: btn(l, a, b, c), cmd: 'start', kind }));

function askMsg(s, l) {
  const k = s.fields[s.idx];
  const text = (s.intro && s.idx === 0 ? s.intro[IDX[l] ?? 0] + ' ' : '') + t('ask_' + k, l);
  return { state: { ...s, stage: 'ask', intro: null }, msgs: [msg(text)] };
}
function selectMsg(kind, l) {
  if (kind === 'discover') return msg(t('discoverQ', l), { actions: Object.keys(GROUPS).map((g) => ({ label: GROUP_LABEL[g][IDX[l] ?? 0], cmd: 'choose', value: g })) });
  const opts = kind === 'apply' ? Object.entries(SERVICES) : Object.entries(CATS);
  return msg(t(kind === 'apply' ? 'selApply' : 'selCat', l), { actions: opts.map(([value, label]) => ({ label: kind === 'apply' ? nm(l, label, SVC_HI[value]) : nm(l, label, CAT_HI[value]), cmd: 'choose', value })) });
}
const GROUPS = { farmer: ['pmkisan', 'ayushman'], senior: ['pension', 'ayushman'], woman: ['ujjwala', 'sukanya', 'ayushman'], house: ['awas', 'ayushman'] };
const GROUP_LABEL = { farmer: ['Kisan', 'Farmer', 'किसान'], senior: ['Buzurg (60+)', 'Senior citizen', 'बुज़ुर्ग (60+)'], woman: ['Mahila / Beti', 'Woman / girl child', 'महिला / बेटी'], house: ['Ghar chahiye', 'Need a house', 'घर चाहिए'] };
const sName = (id, l) => (l === 'hi' ? SCHEMES[id].nameHi : SCHEMES[id].name);
function registerMsg(id, l) {
  const sc = SCHEMES[id];
  return msg(t('regSteps', l, sName(id, l), l === 'hi' ? sc.docsHi : sc.docs), { card: { type: 'scheme', id }, actions: [{ label: btn(l, 'Voice se application taiyaar karein', 'Prepare application by voice', 'आवाज़ से आवेदन तैयार करें'), cmd: 'prepare', value: 'scheme_' + id, kind: 'ok' }, { label: btn(l, 'Meri eligibility check karein', 'Check my eligibility', 'मेरी पात्रता जाँचें'), cmd: 'prepare', value: 'screen:' + id }] });
}
function recommend(group, l) {
  const ids = GROUPS[group];
  return { state: fresh(), msgs: [msg(t('discoverRes', l, ids.map((i) => sName(i, l)).join(', ')), { actions: ids.map((i) => ({ label: `${sName(i, l)}: ${btn(l, 'Registration', 'How to register', 'रजिस्ट्रेशन')}`, cmd: 'register', value: i })) })] };
}
function schemeDetail(id, l) {
  const s = SCHEMES[id];
  const text = l === 'hi' ? `${s.nameHi}: ${s.benefitHi}। यह ${s.whoHi} के लिए है।` : l === 'en' ? `${s.name}: ${s.benefit}. For: ${s.who}.` : `${s.name}: ${s.benefit}. Yeh ${s.who} ke liye hai.`;
  return msg(text, { card: { type: 'scheme', id }, actions: [{ label: btn(l, 'Registration ka tareeka', 'How to register', 'रजिस्ट्रेशन कैसे करें'), cmd: 'register', value: id }] });
}
function begin(kind, o, l) {
  if (kind === 'register') return o.scheme ? { state: fresh(), msgs: [registerMsg(o.scheme, l)] } : { state: fresh(), msgs: [msg(t('schemesIntro', l), { card: { type: 'schemes' } })] };
  if (kind === 'discover') return { state: { ...fresh(), flow: 'discover', origin: { kind }, stage: 'select' }, msgs: [selectMsg('discover', l)] };
  if (kind === 'schemes') return { state: fresh(), msgs: [o.scheme ? schemeDetail(o.scheme, l) : msg(t('schemesIntro', l), { card: { type: 'schemes' } })] };
  const base = { ...fresh(), flow: kind, origin: { kind, ...o }, stage: 'ask', fields: FLOWS[kind] };
  if (kind === 'apply' && !o.service) return { state: { ...base, stage: 'select', fields: [] }, msgs: [selectMsg('apply', l)] };
  if (kind === 'complaint' && !o.category) return { state: { ...base, stage: 'select', fields: [] }, msgs: [selectMsg('complaint', l)] };
  if (kind === 'apply') { base.data = { service: o.service }; base.intro = S.introApply; }
  if (kind === 'complaint') { base.data = { category: o.category }; base.intro = S.introComplaint.map((f) => f(CATS[o.category])); base.intro[2] = S.introComplaint[2](CAT_HI[o.category]); }
  return askMsg(base, l);
}
const startFromIntent = (it, n, l) => begin(it.intent, it.intent === 'status' ? { hint: matchScheme(n) } : it.intent === 'apply' ? { service: pickService(n) } : it.intent === 'complaint' ? { category: pickCategory(n) } : it.intent === 'discover' ? {} : { scheme: matchScheme(n) }, l);

function previewMsg(s, l) {
  const d = s.data;
  const head = s.flow === 'apply' ? { key: 'service', label: 'Service', value: SERVICES[d.service], fixed: true } : { key: 'category', label: 'Problem', value: CATS[d.category], fixed: true };
  const rows = [head, ...s.fields.map((k) => ({ key: k, label: FIELDS[k].label, value: fmt(k, d[k]) }))];
  const q = t(s.flow === 'apply' ? 'qApply' : 'qComplaint', l);
  const summary = rows.map((r) => `${r.label} ${r.value}`).join(', ');
  return { state: { ...s, stage: 'preview', returnTo: null }, msgs: [msg(q, { speak: `${summary}. ${q}`, card: { type: 'preview', rows }, actions: [{ label: btn(l, 'Haan, submit karein', 'Yes, submit', 'हाँ, सबमिट करें'), cmd: 'confirm', kind: 'ok' }, cancelBtn(l)] })] };
}
function submit(s, l) {
  const d = s.data, date = new Date().toISOString().slice(0, 10);
  if (s.flow === 'apply') {
    const ref = nextRef(d.service);
    const rec = addRecord({ ref, type: 'service', scheme: SERVICES[d.service], short: SERVICES[d.service], shortHi: SVC_HI[d.service], status: 'submitted', name: d.name, state: d.state, district: d.district, income: d.income, date });
    return { state: fresh(), msgs: [msg(t('doneApply', l, ref), { speak: t('doneApply', l, spell(ref)), card: { type: 'record', rec } })] };
  }
  const ref = nextRef('CMP');
  const rec = addRecord({ ref, type: 'complaint', scheme: CATS[d.category], short: 'Complaint', shortHi: 'शिकायत', status: 'submitted', name: `${d.locality}, ${d.city}`, state: `Near: ${d.landmark}`, date });
  return { state: fresh(), msgs: [msg(t('doneComplaint', l, ref), { speak: t('doneComplaint', l, spell(ref)), card: { type: 'record', rec } })] };
}
export function statusLine(rec, l) {
  const st = STATUS[rec.status], name = l === 'hi' ? rec.shortHi || rec.short : rec.short;
  if (rec.type === 'complaint') return l === 'en' ? `Your complaint (${rec.scheme}) ${st.en}.` : l === 'hi' ? `आपकी शिकायत (${rec.scheme}) ${st.dv}।` : `Aapki shikayat (${rec.scheme}) ${st.hi}.`;
  const noun = rec.type === 'payment' ? btn(l, 'payment', 'payment', 'पेमेंट') : btn(l, 'application', 'application', 'एप्लिकेशन');
  return l === 'en' ? `Your ${name} ${noun} ${st.en}.` : l === 'hi' ? `आपकी ${name} ${noun} ${st.dv}।` : `Aapki ${name} ${noun} ${st.hi}.`;
}
function lookup(s, l) {
  const rec = findRecord(s.data.ref);
  if (!rec) return { state: { ...s, stage: 'ask', idx: 0, pending: null }, msgs: [msg(t('notFound', l))] };
  return { state: fresh(), msgs: [msg(statusLine(rec, l), { card: { type: 'record', rec } })] };
}
function advance(s, l) {
  if (s.returnTo === 'preview' || s.idx + 1 >= s.fields.length) return s.flow === 'status' ? lookup(s, l) : previewMsg(s, l);
  return askMsg({ ...s, idx: s.idx + 1 }, l);
}
function confirmMsg(s, value, l) {
  const k = s.fields[s.idx], q = t('confirmQ', l);
  return { state: { ...s, stage: 'confirm', pending: value, fails: 0 }, msgs: [msg(`${t('say_' + k, l, fmt(k, value))} ${q}`, { speak: `${t('say_' + k, l, k === 'ref' ? spell(value) : fmt(k, value))} ${q}`, actions: confirmActions(l) })] };
}
function reprompt(s, l) {
  const c = { ...s, paused: false };
  if (c.stage === 'confirm') return confirmMsg(c, c.pending, l);
  if (c.stage === 'preview') return previewMsg(c, l);
  if (c.stage === 'select') return { state: c, msgs: [selectMsg(c.flow, l)] };
  if (c.stage === 'pickfield') return { state: c, msgs: [msg(t('pickField', l, c.fields.map((x) => (l === 'hi' ? LABEL_HI[x] : FIELDS[x].label)).join(', ')))] };
  return askMsg(c, l);
}
function interrupt(s, kind, l) {
  return { state: { ...s, paused: true }, msgs: [msg(t(kind, l)), msg(t('resumeQ', l), { actions: [{ label: btn(l, 'Jaari rakhein', 'Continue', 'जारी रखें'), cmd: 'resume', kind: 'ok' }, cancelBtn(l)] })] };
}
function goBack(s, l) {
  if (!s.flow) return { state: s, msgs: [msg(t('backNone', l))] };
  if (s.stage === 'select') return { state: fresh(), msgs: [msg(t('cancelled', l))] };
  if (s.stage === 'confirm') return askMsg({ ...s, pending: null }, l);
  if (s.stage === 'preview' || s.stage === 'pickfield') return askMsg({ ...s, stage: 'ask', idx: s.fields.length - 1, returnTo: 'preview' }, l);
  if (s.idx > 0) return askMsg({ ...s, idx: s.idx - 1 }, l);
  const r = askMsg(s, l); r.msgs[0].text = t('backFirst', l) + r.msgs[0].text; return r;
}

function inFlow(s, inp, n, l) {
  const cmd = inp.cmd, yn = parseYesNo(n), k = s.fields[s.idx];
  if (s.paused) { if (cmd === 'resume' || (!cmd && yn === 'yes')) return reprompt(s, l); s = { ...s, paused: false }; }
  if (cmd === 'resume') return reprompt(s, l);
  if (!cmd) {
    const it = detectIntent(n), selecting = s.stage === 'select' && (pickService(n) || pickCategory(n));
    if (it && it.strength >= 2 && !selecting) {
      if (it.intent === s.flow) { const r = reprompt(s, l); r.msgs[0] = { ...r.msgs[0], text: t('sameFlow', l) + r.msgs[0].text }; return r; }
      const r = startFromIntent(it, n, l); return { ...r, msgs: [msg(t('switched', l)), ...r.msgs] };
    }
    const sm = smalltalk(n);
    if (sm && sm !== 'bye') return interrupt(s, sm, l);
  }
  if (s.stage === 'select') {
    if (s.flow === 'discover') { const g = cmd === 'choose' ? inp.value : pickGroup(n); return g ? recommend(g, l) : { state: s, msgs: [msg(t('notParsed', l) + t('discoverQ', l), { actions: selectMsg('discover', l).actions })] }; }
    const v = cmd === 'choose' ? inp.value : s.flow === 'apply' ? pickService(n) : pickCategory(n);
    if (!v) return { state: s, msgs: [msg(t('notParsed', l) + t(s.flow === 'apply' ? 'selApply' : 'selCat', l), { actions: selectMsg(s.flow, l).actions })] };
    return begin(s.flow, { [s.flow === 'apply' ? 'service' : 'category']: v }, l);
  }
  if (s.stage === 'ask') {
    if (cmd === 'retry') return askMsg(s, l);
    const v = FIELDS[k].parse(inp, n);
    if (v == null) {
      const fails = s.fails + 1, ns = { ...s, fails };
      const text = fails >= 2 ? t('stuck', l) : t('notParsed', l) + t('ask_' + k, l);
      return { state: ns, msgs: [msg(text, fails >= 2 ? { actions: [{ label: btn(l, 'Dobara boliye', 'Retry', 'दोबारा बोलिए'), cmd: 'retry', kind: 'ok' }, { label: btn(l, 'Type karein', 'Type instead', 'लिखकर बताएं'), cmd: 'type' }, ...(s.idx > 0 ? [{ label: btn(l, 'Peeche jaayein', 'Go back', 'पीछे जाएं'), cmd: 'back' }] : []), cancelBtn(l)] } : {})] };
    }
    return confirmMsg(s, v, l);
  }
  if (s.stage === 'confirm') {
    if (cmd === 'confirm' || yn === 'yes') return advance({ ...s, data: { ...s.data, [k]: s.pending }, pending: null, fails: 0 }, l);
    if (cmd === 'edit') return { state: { ...s, stage: 'ask', pending: null }, focus: true, msgs: [msg(t('editPrompt', l))] };
    if (cmd === 'retry' || yn === 'no') return { state: { ...s, stage: 'ask', pending: null }, msgs: [msg(t('retryPrompt', l))] };
    const v = FIELDS[k].parse(inp, n); // the user said a corrected value instead of yes/no
    return v == null ? { state: s, msgs: [msg(t('yesNo', l), { actions: confirmActions(l) })] } : confirmMsg(s, v, l);
  }
  if (s.stage === 'preview') {
    if (cmd === 'confirm' || yn === 'yes') return submit(s, l);
    if (cmd === 'editfield') return { state: { ...s, stage: 'ask', idx: s.fields.indexOf(inp.value), returnTo: 'preview' }, focus: true, msgs: [msg(t('ask_' + inp.value, l))] };
    return reprompt({ ...s, stage: 'pickfield' }, l);
  }
  if (s.stage === 'pickfield') {
    const low = (inp.text || '').toLowerCase(), key = s.fields.find((x) => KEYWORDS[x].some((w) => low.includes(w)));
    if (!key) return { state: s, msgs: [msg(t('pickFail', l))] };
    return inFlow({ ...s, stage: 'preview' }, { cmd: 'editfield', value: key, text: '' }, '', l);
  }
  return { state: fresh(), msgs: [] };
}

function idle(s, inp, n, l) {
  if (inp.cmd) return { state: fresh(), msgs: [msg(t('nothing', l))] };
  const it = detectIntent(n);
  if (it && it.strength >= 2) return startFromIntent(it, n, l);
  const sm = smalltalk(n);
  if (sm) return { state: fresh(), msgs: [msg(t(sm, l), sm === 'greet' || sm === 'capab' || sm === 'help' ? { actions: serviceChips(l) } : {})] };
  if (it) return startFromIntent(it, n, l);
  const ref = extractRef(inp.alts || [inp.text], true);
  if (ref) { const r = begin('status', {}, l); return confirmMsg({ ...r.state, idx: 0 }, ref, l); }
  const unk = (s.meta?.unk || 0);
  const heard = (inp.text || '').slice(0, 80);
  return { state: fresh(), unknown: true, msgs: [unk >= 1 ? msg(t('unknown2', l), { actions: serviceChips(l) }) : msg(t('unknown1', l, heard))] };
}

function core(s, inp, l) {
  const n = norm(inp.text || ''), tk = tokens(n), words = n ? n.split(' ').length : 0;
  let cmd = inp.cmd;
  if (!cmd && n) cmd = tk.has('cancel') ? 'cancel' : tk.has('restart') ? 'restart' : tk.has('back') && words <= 4 ? 'back' : tk.has('repeat') && words <= 5 ? 'repeat' : null;
  if (cmd === 'cancel') return { state: fresh(), msgs: [msg(t('cancelled', l))] };
  if (cmd === 'restart') return s.origin ? begin(s.origin.kind, s.origin, l) : { state: fresh(), msgs: [msg(t('fresh', l))] };
  if (cmd === 'register') return { state: fresh(), msgs: [registerMsg(inp.value, l)] };
  if (cmd === 'start') { const r = begin(inp.kind, {}, l); return s.flow && inp.kind !== s.flow ? { ...r, msgs: [msg(t('switched', l)), ...r.msgs] } : r; }
  if (cmd === 'back') return goBack(s, l);
  if (cmd === 'repeat') { const last = s.meta?.last || []; return { state: s, keep: true, msgs: last.length ? last : [msg(t('repeatNone', l))] }; }
  return s.flow ? inFlow(s, { ...inp, cmd }, n, l) : idle(s, { ...inp, cmd }, n, l);
}
export function handle(s, inp, l = 'hl') {
  const meta = s.meta || { last: [], unk: 0 };
  if (inp.cmd === 'track') inp = { ...inp, cmd: 'start', kind: 'status', text: '' };
  let form = s.form || null, f = null;
  const n = inp.text ? norm(inp.text) : '';
  if (inp.cmd === 'resume_request') { const rec = findRequest(inp.value); if (form) Forms.saveDraft(form); f = rec ? Forms.resume(rec, l) : null; }
  else if (inp.cmd === 'prepare' && inp.value) { Forms.saveDraft(form); f = Forms.begin(inp.value, '', l); }
  else if (inp.cmd === 'start') { Forms.saveDraft(form); form = null; if (inp.kind === 'apply') f = Forms.begin('svc:menu', '', l); }
  else if (form && !inp.cmd) {
    const sw = Forms.route(inp.text || ''), info = sw && sw.includes(':'), it = detectIntent(n), tk = new Set(n.split(' ')), sm = smalltalk(n);
    if (tk.has('repeat') && n.split(' ').length <= 5) return { state: s, msgs: meta.last.length ? meta.last : [msg(t('repeatNone', l))], expects: true };
    if (sm && sm !== 'bye' && !sw) { const rp = Forms.reprompt(form, l); return { state: { ...s, meta: { last: rp.msgs, unk: 0 } }, msgs: [msg(t(sm, l)), ...rp.msgs], expects: true }; }
    if (sw && sw !== form.id && !(info && form.stage === 'collect')) { Forms.saveDraft(form); f = Forms.begin(sw, inp.text, l); }
    else if (!sw && it && it.intent !== 'apply' && it.strength >= 2) { Forms.saveDraft(form); form = null; }
    else f = Forms.step(form, inp, l);
  } else if (form) f = Forms.step(form, inp, l);
  else if (!inp.cmd && s.stage !== 'confirm') { const id = Forms.route(inp.text || ''); if (id) f = Forms.begin(id, inp.text, l); }
  if (f) return { state: { ...fresh(), form: f.form, meta: { last: f.msgs, unk: 0 } }, msgs: f.msgs, expects: !!f.form };
  const r = core({ ...s, form: null, meta }, inp, l);
  const next = { last: r.keep ? meta.last : r.msgs.length ? r.msgs : meta.last, unk: r.unknown ? meta.unk + 1 : 0 };
  return { ...r, state: { ...r.state, meta: next }, expects: !!r.state.flow };
}
