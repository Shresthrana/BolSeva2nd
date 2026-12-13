// Conversation engine: one question at a time, details repeated back before saving, interruptions handled gracefully.
// Reply languages: 'hi' = Devanagari Hindi, 'hl' = Roman Hindi (Hinglish), 'en' = English.
import { norm, tokens, detectIntent, smalltalk, parseYesNo, extractRef } from './nlu.js';
import * as Forms from './forms.js';
import { matchSemanticIntent } from './semantic.js';
import { findRequest, getAllApplications, hasSensitive, setStatus, DEMO_STATUSES } from './apps.js';
import { STATUS, findRecord } from './data.js';

const IDX = { hl: 0, en: 1, hi: 2 };
export const t = (k, l, ...a) => { const v = S[k][IDX[l] ?? 0]; return typeof v === 'function' ? v(...a) : v; };
const inr = (v) => 'Rs. ' + Number(v).toLocaleString('en-IN');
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
  notFound: ['Is number se demo database mein koi record nahi mila. Kripya number dobara batayein.', 'No record found for this number in the demo database. Please tell me the number again.', 'इस नंबर से डेमो डेटाबेस में कोई रिकॉर्ड नहीं मिला। कृपया नंबर दोबारा बताइए।'],
  schemesIntro: ['Yeh kuch sarkari yojanayein hain. Kisi ka naam boliye ya dabaiye.', 'Here are some government schemes. Say or tap one for details.', 'ये कुछ सरकारी योजनाएं हैं। किसी का नाम बोलिए या दबाइए।'],
  cancelled: ['Theek hai, maine sab rok diya. Aap kuch aur poochh sakte hain.', 'Okay, I stopped everything. You can ask for something else.', 'ठीक है, मैंने सब रोक दिया। आप कुछ और पूछ सकते हैं।'],
  fresh: ['Naye sire se shuru karte hain. Boliye, kya chahiye?', "Let's start fresh. What do you need?", 'नए सिरे से शुरू करते हैं। बोलिए, क्या चाहिए?'],
  switched: ['Theek hai, pichla kaam band karke naya shuru karte hain.', "Okay, I'll set that aside and start the new request.", 'ठीक है, पिछला काम छोड़कर नया शुरू करते हैं।'],
  sameFlow: ['Hum yahi kaam kar rahe hain. ', "We're already on that. ", 'हम यही काम कर रहे हैं। '],
  nothing: ['Abhi koi pending kaam nahi hai. Aap naya kaam shuru kar sakte hain.', 'There is nothing pending. You can start something new.', 'अभी कोई काम बाकी नहीं है। आप नया काम शुरू कर सकते हैं।'],
  resumeQ: ['Kya hum pichla kaam jaari rakhein?', 'Shall we continue what we were doing?', 'क्या हम पिछला काम जारी रखें?'],
  repeatNone: ['Abhi dohrane ke liye kuch nahi hai.', 'There is nothing to repeat yet.', 'अभी दोहराने के लिए कुछ नहीं है।'],
  backNone: ['Peeche jaane ke liye kuch nahi hai.', 'There is nothing to go back to.', 'पीछे जाने के लिए कुछ नहीं है।'],
  backFirst: ['Hum pehle sawal par hi hain. ', 'We are already at the first question. ', 'हम पहले सवाल पर ही हैं। '],
  greet: ['Namaste! Main BolSeva hoon. Main yojana, status, application aur shikayat mein madad karta hoon. Kya karna hai?', 'Hello! I am BolSeva. I can help with schemes, status checks, applications and complaints. What would you like to do?', 'नमस्ते! मैं बोलसेवा हूँ। मैं योजना, स्टेटस, आवेदन और शिकायत में मदद करता हूँ। आप क्या करना चाहेंगे?'],
  hearme: ['Ji haan, mujhe aapki awaaz aa rahi hai. Boliye, main kaise madad karoon?', 'Yes, I can hear you. How can I help?', 'जी हाँ, मुझे आपकी आवाज़ आ रही है। बोलिए, मैं कैसे मदद करूँ?'],
  capab: ['Main yeh kar sakta hoon: sarkari yojana ki jaankari, application ya payment ka status, income ya residence certificate ke liye apply, aur police complaint draft karna.', 'I can: explain government schemes, check application or payment status, help you apply for income or residence certificates, and prepare demo police complaints.', 'मैं ये कर सकता हूँ: सरकारी योजनाओं की जानकारी, एप्लिकेशन या पेमेंट का स्टेटस, इनकम या रेज़िडेंस सर्टिफिकेट के लिए आवेदन, और नागरिक शिकायत दर्ज करना।'],
  help: ['Aap bol sakte hain: "PM Kisan payment kab aayegi", "income certificate banwana hai", ya "meri bike chori ho gayi". Aap likh bhi sakte hain.', 'You can say: "When will my PM Kisan payment arrive", "I need an income certificate", or "my bike was stolen". You can also type.', 'आप बोल सकते हैं: "मेरी पीएम किसान की पेमेंट कब आएगी", "मुझे इनकम सर्टिफिकेट बनवाना है", या "मेरी बाइक चोरी हो गई"। आप लिख भी सकते हैं।'],
  thanks: ['Aapka swagat hai! Aur kuch madad chahiye?', "You're welcome! Anything else?", 'आपका स्वागत है! और कुछ मदद चाहिए?'],
  bye: ['Dhanyavad! Phir milenge.', 'Goodbye! See you again.', 'धन्यवाद! फिर मिलेंगे।'],
  unknown1: [(h) => `Maine suna: "${h}". Yeh mujhe samajh nahi aaya. Aap yeh keh sakte hain: "PM Kisan payment kab aayegi", "income certificate banwana hai", ya "meri bike chori ho gayi".`, 'I couldn’t understand. Please speak again.', 'मुझे समझ नहीं आया। आप दोबारा बोल सकते हैं।'],
  unknown2: ['Mujhe abhi bhi samajh nahi aaya. Neeche se koi seva chuniye, ya likhkar bataiye.', "I still couldn't understand. Please choose a service below, or type it.", 'मुझे अभी भी समझ नहीं आया। नीचे से कोई सेवा चुनिए, या लिखकर बताइए।'],
};

const parseReference = (i) => extractRef(i.alts || [i.text]);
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
function begin(kind, _options, l) {
  if (kind === 'status') return askMsg({ ...fresh(), flow: 'status', origin: { kind }, stage: 'ask', fields: ['ref'] }, l);
  const id = ({ apply: 'svc:menu', complaint: 'complaint:menu', discover: 'scheme_screen', schemes: 'scheme:menu', register: 'scheme:menu' })[kind];
  const form = Forms.begin(id || 'unavailable', '', l);
  return { state: { ...fresh(), form: form.form }, msgs: form.msgs };
}
const startFromIntent = (it, _n, l) => begin(it.intent, {}, l);
export function statusLine(rec, l) {
  const st = STATUS[rec.status], name = l === 'hi' ? rec.shortHi || rec.short : rec.short;
  if (rec.type === 'complaint') return l === 'en' ? `Your complaint (${rec.scheme}) ${st.en}.` : l === 'hi' ? `आपकी शिकायत (${rec.scheme}) ${st.dv}।` : `Aapki shikayat (${rec.scheme}) ${st.hi}.`;
  const noun = rec.type === 'payment' ? btn(l, 'payment', 'payment', 'पेमेंट') : btn(l, 'application', 'application', 'एप्लिकेशन');
  if (rec.type === 'local') return btn(l, `Demo mein aapki ${name} application ${rec.applicationNumber} ${st.hi}.`, `In the demo, your ${name} application ${rec.applicationNumber} ${st.en}.`, `डेमो में आपकी ${name} एप्लिकेशन ${rec.applicationNumber} ${st.dv}।`);
  return l === 'en' ? `Your ${name} ${noun} ${st.en}.` : l === 'hi' ? `आपकी ${name} ${noun} ${st.dv}।` : `Aapki ${name} ${noun} ${st.hi}.`;
}
function lookup(s, l) {
  const rec = findRecord(s.data.ref);
  if (!rec) {
    const ref = s.data.ref;
    const text = btn(l, `Application number ${ref} ka koi record nahi mila.`, `No record was found for application number ${ref}.`, `एप्लिकेशन नंबर ${ref} का कोई रिकॉर्ड नहीं मिला।`);
    return { state: { ...s, stage: 'ask', idx: 0, pending: null }, msgs: [msg(text)] };
  }
  return { state: fresh(), msgs: [msg(statusLine(rec, l), { card: { type: 'record', rec } })] };
}
function confirmMsg(s, value, l) {
  const k = s.fields[s.idx], q = t('confirmQ', l);
  return { state: { ...s, stage: 'confirm', pending: value, fails: 0 }, msgs: [msg(`${t('say_' + k, l, value)} ${q}`, { speak: `${t('say_' + k, l, k === 'ref' ? spell(value) : value)} ${q}`, actions: confirmActions(l) })] };
}
function reprompt(s, l) {
  const c = { ...s, paused: false };
  if (c.stage === 'confirm') return confirmMsg(c, c.pending, l);
  return askMsg(c, l);
}
function interrupt(s, kind, l) {
  return { state: { ...s, paused: true }, msgs: [msg(t(kind, l)), msg(t('resumeQ', l), { actions: [{ label: btn(l, 'Jaari rakhein', 'Continue', 'जारी रखें'), cmd: 'resume', kind: 'ok' }, cancelBtn(l)] })] };
}
function goBack(s, l) {
  if (!s.flow) return { state: s, msgs: [msg(t('backNone', l))] };
  if (s.stage === 'confirm') return askMsg({ ...s, pending: null }, l);
  if (s.idx > 0) return askMsg({ ...s, idx: s.idx - 1 }, l);
  const r = askMsg(s, l); r.msgs[0].text = t('backFirst', l) + r.msgs[0].text; return r;
}

function inFlow(s, inp, n, l) {
  const cmd = inp.cmd, yn = parseYesNo(n), k = s.fields[s.idx];
  if (s.paused) { if (cmd === 'resume' || (!cmd && yn === 'yes')) return reprompt(s, l); s = { ...s, paused: false }; }
  if (cmd === 'resume') return reprompt(s, l);
  if (!cmd) {
    const it = detectIntent(n);
    if (it && it.strength >= 2) {
      if (it.intent === s.flow) { const r = reprompt(s, l); r.msgs[0] = { ...r.msgs[0], text: t('sameFlow', l) + r.msgs[0].text }; return r; }
      const r = startFromIntent(it, n, l); return { ...r, msgs: [msg(t('switched', l)), ...r.msgs] };
    }
    const sm = smalltalk(n);
    if (sm && sm !== 'bye') return interrupt(s, sm, l);
  }
  if (s.stage === 'ask') {
    if (cmd === 'retry') return askMsg(s, l);
    const v = parseReference(inp);
    if (v == null) {
      const fails = s.fails + 1, ns = { ...s, fails };
      const text = fails >= 2 ? t('stuck', l) : t('notParsed', l) + t('ask_' + k, l);
      return { state: ns, msgs: [msg(text, fails >= 2 ? { actions: [{ label: btn(l, 'Dobara boliye', 'Retry', 'दोबारा बोलिए'), cmd: 'retry', kind: 'ok' }, { label: btn(l, 'Type karein', 'Type instead', 'लिखकर बताएं'), cmd: 'type' }, ...(s.idx > 0 ? [{ label: btn(l, 'Peeche jaayein', 'Go back', 'पीछे जाएं'), cmd: 'back' }] : []), cancelBtn(l)] } : {})] };
    }
    return confirmMsg(s, v, l);
  }
  if (s.stage === 'confirm') {
    if (cmd === 'confirm' || yn === 'yes') return lookup({ ...s, data: { ...s.data, [k]: s.pending }, pending: null, fails: 0 }, l);
    if (cmd === 'edit') return { state: { ...s, stage: 'ask', pending: null }, focus: true, msgs: [msg(t('editPrompt', l))] };
    if (cmd === 'retry' || yn === 'no') return { state: { ...s, stage: 'ask', pending: null }, msgs: [msg(t('retryPrompt', l))] };
    const v = parseReference(inp); // the user said a corrected value instead of yes/no
    return v == null ? { state: s, msgs: [msg(t('yesNo', l), { actions: confirmActions(l) })] } : confirmMsg(s, v, l);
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
  if (cmd === 'register') return begin('schemes', {}, l);
  if (cmd === 'start') { const r = begin(inp.kind, {}, l); return s.flow && inp.kind !== s.flow ? { ...r, msgs: [msg(t('switched', l)), ...r.msgs] } : r; }
  if (cmd === 'back') return goBack(s, l);
  if (cmd === 'repeat') { const last = s.meta?.last || []; return { state: s, keep: true, msgs: last.length ? last : [msg(t('repeatNone', l))] }; }
  return s.flow ? inFlow(s, { ...inp, cmd }, n, l) : idle(s, { ...inp, cmd }, n, l);
}
function applicationTurn(s, inp, l) {
  const text = inp.text || '', n = norm(text), raw = text.toLowerCase();
  const summary = (r) => lookup({ ...fresh(), data: { ref: r.applicationNumber } }, l);
  if (inp.cmd === 'check_application') return lookup({ ...fresh(), data: { ref: inp.value } }, l);
  if (s.statusChange) {
    if (inp.admin && (inp.cmd === 'confirm_demo_status' || parseYesNo(n) === 'yes')) {
      const record = setStatus(s.statusChange.ref, s.statusChange.status);
      if (record) return summary(record);
    }
    return { state: fresh(), msgs: [msg(t('cancelled', l))] };
  }
  if (inp.cmd) return null;
  const statusWords = { additional: /additional information|अतिरिक्त जानकारी/, rejected: /reject|अस्वीकार/, submitted: /submitted|सबमिट/, review: /under review|review|समीक्षा/, approved: /accept|approve|स्वीकार|मंजूर|मंज़ूर/, completed: /complete|पूरा/, cancelled: /cancel|रद्द/ };
  const status = Object.keys(statusWords).find((key) => statusWords[key].test(raw));
  const changing = /kar do|kar dein|कर दो|कर दें|set\b|mark\b|change.*status|update.*status/.test(raw);
  const explicitStatus = tokens(norm(text.replace(/\bkya\s+hua\b|क्या\s+हुआ/giu, ' '))).has('status');
  const referenceCue = /\b(?:application|complaint|reference|case|ticket)\s+(?:number|no\.?|id|nambar)\b|(?:आवेदन|एप्लीकेशन|एप्लिकेशन|शिकायत|केस|रेफ़रेंस|रेफरेंस)\s+(?:नंबर|नम्बर|संख्या|आईडी)/i.test(raw);
  const words = tokens(n);
  const paymentLookup = detectIntent(n)?.intent === 'status' && /payment|kisan|pension/.test(n)
    && (words.has('when') || !Forms.isCreateRequest(text));
  const tracking = explicitStatus || (referenceCue && words.has('status')) || paymentLookup || (!!status && /application|complaint|आवेदन|एप्लीकेशन|एप्लिकेशन|शिकायत/.test(raw));
  if (!tracking && !(status && changing)) return null;
  const ref = extractRef(inp.alts || [text]);
  if (s.flow === 'status' && !status && !ref && !changing) return null;
  Forms.saveDraft(s.form);
  if (status && changing) {
    if (!inp.admin) return { state: fresh(), msgs: [msg(btn(l, 'Demo Admin Mode on karein.', 'Enable Demo Admin Mode to change a simulated status.', 'डेमो स्टेटस बदलने के लिए Demo Admin Mode चालू करें।'))] };
    const record = ref && findRequest(ref);
    if (!record) return { state: fresh(), msgs: [msg(t('notFound', l))] };
    return { state: { ...fresh(), statusChange: { ref, status } }, msgs: [msg('Demo status ' + record.applicationNumber + ' · ' + (DEMO_STATUSES[record.status] || record.status) + ' → ' + DEMO_STATUSES[status] + '. ' + t('confirmQ', l), { actions: [{ label: 'Confirm demo change', cmd: 'confirm_demo_status', kind: 'ok' }, cancelBtn(l)] })], expects: true };
  }
  if (ref) return lookup({ ...fresh(), data: { ref } }, l);
  const matches = Forms.matchApplications(text, getAllApplications());
  if (matches.length === 1 && !matches[0].seed) return summary(matches[0]);
  const request = begin('status', {}, l);
  if (matches.length > 1) return { ...request, msgs: [msg(btn(l, 'Kaunsi application check karni hai?', 'Which application should I check?', 'कौन-सा आवेदन जाँचना है?'), { actions: matches.map((r) => ({ label: r.applicationNumber + ' · ' + r.title, cmd: 'check_application', value: r.applicationNumber })) })], expects: true };
  return { ...request, expects: true };
}

function applicationFromContext(last, n, raw, explicitService) {
  const words = tokens(n);
  if (words.has('no') || words.has('certificate')) return null;
  // The primary application action in the latest reply identifies the displayed service.
  const choices = (last || []).flatMap((message) => message.actions || [])
    .filter((action) => action.cmd === 'prepare' && action.kind === 'ok');
  if (choices.length !== 1) return null;
  const target = choices[0].value;
  const createRequest = Forms.isCreateRequest(raw);
  const create = words.has('apply') || createRequest;
  if (!explicitService && /^create:(?:doc_|income_certificate$)/.test(target) && create) return target;
  if (!explicitService && /^(?:upsc_cse$|job_)/.test(target) && create) return target;
  if ((!explicitService || explicitService === 'scheme:menu') && target?.startsWith('scheme_') && create && (!words.has('register') || createRequest)) return target;
  return null;
}

export function handle(s, inp, l = 'hl') {
  if (!inp.cmd && hasSensitive(inp.text)) {
    const warning = btn(l, 'Aadhaar/PAN number, OTP ya password na batayein. Demo jaankari dein.', 'Please use fictional details and omit ID numbers, OTPs and passwords.', 'कृपया काल्पनिक जानकारी दें और आधार या पैन नंबर, ओटीपी या पासवर्ड साझा न करें।');
    return { state: s, msgs: [msg(warning)], expects: !!(s.form || s.flow) };
  }
  if (inp.alts?.some(hasSensitive)) inp = { ...inp, alts: inp.alts.filter((text) => !hasSensitive(text)) };
  const meta = s.meta || { last: [], unk: 0 };
  const tracking = applicationTurn(s, inp, l);
  if (tracking) return { ...tracking, state: { ...tracking.state, meta: { last: tracking.msgs, unk: 0, jobProfile: meta.jobProfile } }, expects: tracking.expects ?? !!tracking.state.flow };
  if (inp.cmd === 'track') inp = { ...inp, cmd: 'start', kind: 'status', text: '' };
  let form = s.form || null, f = null;
  const n = inp.text ? norm(inp.text) : '';
  const explicitService = !inp.cmd && n ? Forms.route(inp.text) : null;
  const recruitment = !inp.cmd && n && !['emergency', 'police_complaint'].includes(explicitService)
    && !(form && Forms.isEditTurn(form, inp.text)) ? Forms.recruitmentHelp(inp.text, l, meta.jobProfile, form) : null;
  // Keep specific deterministic routes in control. Semantic results can refine broad menus.
  const broadRoute = !explicitService || ['scheme:menu', 'scheme_screen', 'job_search', 'svc:menu'].includes(explicitService);
  const semanticService = !form && !s.flow && !inp.cmd && n && broadRoute && matchSemanticIntent(inp.text, meta.seniorContext);
  const alternateService = !form && !s.flow && !inp.cmd && inp.via === 'voice' && n && !explicitService && !semanticService
    && !detectIntent(n) && !smalltalk(n)
    ? inp.alts?.slice(1).map((text) => Forms.route(text)).find((id) => id?.startsWith('scheme:info:') || id?.startsWith('job:info:'))
    : null;
  const contextualApplication = !form && !s.flow && !inp.cmd && n
    ? applicationFromContext(meta.last, n, inp.text, explicitService) : null;
  const service = contextualApplication || semanticService || explicitService || alternateService;
  const namedLookup = service && Forms.isNamedLookup(inp.text, service);
  if (recruitment) { if (form && recruitment.form !== form) Forms.saveDraft(form); f = recruitment; }
  else if (inp.cmd === 'start' && ['complaint', 'schemes', 'discover'].includes(inp.kind)) { Forms.saveDraft(form); f = Forms.begin(({ complaint: 'complaint:menu', schemes: 'scheme:menu', discover: 'scheme_screen' })[inp.kind], '', l); }
  else if (inp.cmd === 'resume_request' || inp.cmd === 'update_request') { const rec = findRequest(inp.value); if (form) Forms.saveDraft(form); f = rec ? Forms.resume(rec, l, inp.cmd === 'update_request') : null; }
  else if (inp.cmd === 'prepare' && inp.value) { Forms.saveDraft(form); f = Forms.begin(inp.value, '', l); }
  else if (inp.cmd === 'start') { Forms.saveDraft(form); form = null; if (inp.kind === 'apply') f = Forms.begin('svc:menu', '', l); }
  else if (form && !inp.cmd && Forms.isEditTurn(form, inp.text || '')) f = Forms.step(form, inp, l);
  else if (form && !inp.cmd) {
    const sw = service, info = sw && sw.includes(':'), it = detectIntent(n), tk = new Set(n.split(' ')), sm = smalltalk(n);
    if (tk.has('repeat') && n.split(' ').length <= 5) return { state: s, msgs: meta.last.length ? meta.last : [msg(t('repeatNone', l))], expects: true };
    if (sm && sm !== 'bye' && !sw) { const rp = Forms.reprompt(form, l); return { state: { ...s, meta: { last: rp.msgs, unk: 0 } }, msgs: [msg(t(sm, l)), ...rp.msgs], expects: true }; }
    if (sw && sw !== form.id && (namedLookup || !(info && form.stage === 'collect'))) { Forms.saveDraft(form); f = Forms.begin(sw, inp.text, l); }
    else if (!sw && it && it.intent !== 'apply' && it.intent !== 'status' && it.strength >= 2) { Forms.saveDraft(form); form = null; }
    else f = Forms.step(form, inp, l);
  } else if (form) f = Forms.step(form, inp, l);
  else if (!inp.cmd && (s.stage !== 'confirm' || namedLookup || explicitService?.startsWith('scheme_'))) { if (service) f = Forms.begin(service, inp.text, l, false, meta.seniorContext); else if (detectIntent(n)?.intent === 'complaint') f = Forms.begin('complaint:menu', '', l); else if (detectIntent(n)?.intent === 'apply' || Forms.isCreateRequest(inp.text || '')) f = Forms.begin('svc:menu', '', l); }
  if (f) return { state: { ...fresh(), form: f.form, meta: { last: f.msgs, unk: 0, seniorContext: f.seniorContext, jobProfile: f.jobProfile ?? meta.jobProfile } }, msgs: f.msgs, expects: !!f.form };
  const r = core({ ...s, form: null, meta }, inp, l);
  const next = { last: r.keep ? meta.last : r.msgs.length ? r.msgs : meta.last, unk: r.unknown ? meta.unk + 1 : 0, jobProfile: meta.jobProfile };
  return { ...r, state: { ...r.state, meta: next }, expects: !!(r.state.flow || r.state.form) };
}
