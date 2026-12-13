import { useState, useRef, useEffect } from 'react';
import { handle, fresh } from './engine.js';
import { detectLang } from './nlu.js';
import { AI_PATH, aiRequest, applyAiReply } from './ai.js';
import { speak, stopSpeak, startListening, abortListen, srSupported, hasVoice, onVoicesChange } from './speech.js';
import { SCHEMES, STATUS } from './data.js';
import { DOCS, POLICE, searchCatalog } from './forms.js';
import { JOBS } from './catalog.js';
import { APPLICATION_STORAGE_KEY, clearAllDemoData, clearApplicationsCreatedOn, getAllApplications, getStorageNotice, setStatus, summaryText, STATUSES, DEMO_STATUSES, searchApplications, CATEGORY_LABELS, redactTranscript } from './apps.js';

const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const IDX = { hl: 0, en: 1, hi: 2 };
const tx = (o, l) => (o[IDX[l] ?? 0]);
const MIC = { idle: 'Ready', listening: 'Listening', processing: 'Processing', speaking: 'Speaking' };
const MIC_LABEL = { idle: 'Bolkar Shuru Karein', listening: 'Sun raha hoon...', processing: 'Samajh raha hoon...', speaking: 'Bol raha hoon...' };
const SERVICES = [
  { id: 'schemes', title: 'Sarkari Yojanayein', sub: 'Government Schemes' },
  { id: 'status', title: 'Application Status', sub: 'Status check karein' },
  { id: 'apply', title: 'Service ke liye Apply', sub: 'Apply for Services' },
  { id: 'complaint', title: 'Shikayat Darj Karein', sub: 'Complaint Registration' },
];
const SCHEME_CATEGORIES = { pmkisan: 'Farmer Schemes', pension: 'Senior Citizen Schemes', sukanya: 'Girl Child Schemes', awas: 'Housing Schemes' };
const EXAMPLES = ['Which schemes am I eligible for?', 'PM Kisan ke liye registration kaise karein?', 'Meri PM Kisan ki payment kab aayegi?', 'कौन-सी सरकारी सेवाएँ उपलब्ध हैं?', 'मुझे इनकम सर्टिफिकेट बनवाना है', 'Meri bike chori ho gayi', 'Can you hear me?'];
const WELCOME = { who: 'bot', text: 'Namaste! Main BolSeva hoon. Mic dabakar boliye, ya neeche likhiye. Jaise: "Meri PM Kisan ki payment kab aayegi?"' };
// Separate, specific messages for each kind of microphone problem: [Roman Hindi, English, Devanagari]
const MICERR = {
  unclear: { title: ['Awaaz saaf nahi aayi', 'I could not hear that clearly', 'आवाज़ साफ़ नहीं आई'], text: ['Thoda paas se aur dheere-dheere boliye.', 'Please speak a little closer and slower.', 'थोड़ा पास से और धीरे-धीरे बोलिए।'], say: ['Kripya dobara boliye.', 'Please say that again.', 'कृपया दोबारा बोलिए।'] },
  'no-speech': { title: ['Kuch sunai nahi diya', 'I did not hear anything', 'कुछ सुनाई नहीं दिया'], text: ['Mic ke paas boliye, ya neeche likh dijiye.', 'Speak near the mic, or type below.', 'माइक के पास बोलिए, या नीचे लिख दीजिए।'], say: ['Mujhe kuch sunai nahi diya. Kripya dobara boliye.', 'I did not hear anything. Please try again.', 'मुझे कुछ सुनाई नहीं दिया। कृपया दोबारा बोलिए।'] },
  network: { title: ['Internet ya speech service mein dikkat', 'Network problem with speech service', 'इंटरनेट या स्पीच सेवा में दिक्कत'], text: ['Voice ke liye internet chahiye. Connection check karke dobara try karein, ya likhiye.', 'Voice recognition needs internet. Check your connection and retry, or type.', 'वॉइस के लिए इंटरनेट चाहिए। कनेक्शन जाँचकर दोबारा कोशिश करें, या लिखिए।'] },
  'not-allowed': { title: ['Mic ki permission band hai', 'Microphone permission is blocked', 'माइक की अनुमति बंद है'], text: ['Browser ke address bar mein lock/mic icon dabakar Microphone ko Allow karein, phir page refresh karein. Tab tak likhkar kaam chalaiye.', 'Click the lock/mic icon in the address bar, set Microphone to Allow, then refresh. Meanwhile you can type.', 'ब्राउज़र के एड्रेस बार में लॉक/माइक आइकन दबाकर माइक्रोफ़ोन को अनुमति दें, फिर पेज रीफ़्रेश करें। तब तक लिखकर काम चलाइए।'] },
  'audio-capture': { title: ['Microphone nahi mila', 'No microphone found', 'माइक्रोफ़ोन नहीं मिला'], text: ['Apna microphone lagakar check karein, ya likhiye.', 'Check that a microphone is connected, or type.', 'अपना माइक्रोफ़ोन जाँचें, या लिखिए।'] },
  'language-not-supported': { title: ['Yeh bhasha support nahi hai', 'Language not supported', 'यह भाषा समर्थित नहीं है'], text: ['English mode try karein, ya likhiye.', 'Try English mode, or type.', 'अंग्रेज़ी मोड आज़माएं, या लिखिए।'] },
  insecure: { title: ['Voice ke liye secure page chahiye', 'Voice needs a secure page', 'वॉइस के लिए सुरक्षित पेज चाहिए'], text: ['Is app ko localhost ya https par kholiye.', 'Open the app on localhost or https.', 'इस ऐप को localhost या https पर खोलिए।'] },
  other: { title: ['Voice recognition mein dikkat', 'Voice recognition problem', 'वॉइस पहचान में दिक्कत'], text: ['Dobara try karein, ya likhiye.', 'Please retry, or type.', 'दोबारा कोशिश करें, या लिखिए।'] },
};
const FATAL = ['not-allowed', 'service-not-allowed', 'audio-capture', 'language-not-supported', 'insecure', 'start-failed'];
const UI = {
  retry: ['Dobara boliye', 'Speak again', 'दोबारा बोलिए'], type: ['Type karein', 'Type instead', 'लिखकर बताएं'],
  tryMore: ['Dikkat bani hui hai. Likhkar bataiye, ya neeche se koi seva chuniye.', 'Still having trouble. Please type, or pick a service below.', 'दिक्कत बनी हुई है। लिखकर बताइए, या नीचे से कोई सेवा चुनिए।'],
  heard: ['Maine suna', 'I heard', 'मैंने सुना'],
};

function Chakra({ size = 40 }) {   // 24-spoke wheel, flag-inspired decoration only (not the emblem)
  return (
    <svg width={size} height={size} viewBox="0 0 48 48" aria-hidden="true">
      <circle cx="24" cy="24" r="21" fill="none" stroke="#000080" strokeWidth="2.5" />
      <circle cx="24" cy="24" r="3" fill="#000080" />
      {Array.from({ length: 24 }, (_, i) => <line key={i} x1="24" y1="24" x2="24" y2="4" stroke="#000080" strokeWidth="1.2" transform={`rotate(${i * 15} 24 24)`} />)}
    </svg>
  );
}
const Tricolor = ({ h = 'h-1.5' }) => <div className="flex flex-col" aria-hidden="true"><div className={`${h} bg-[#FF9933]`} /><div className={`${h} bg-white`} /><div className={`${h} bg-[#138808]`} /></div>;

const STATUS_COLORS = { submitted: 'bg-blue-100 text-blue-900', review: 'bg-orange-100 text-orange-900', additional: 'bg-yellow-100 text-yellow-900', approved: 'bg-green-100 text-green-900', rejected: 'bg-red-100 text-red-900', completed: 'bg-green-100 text-green-900', cancelled: 'bg-gray-200 text-gray-900' };
function Applications({ records, demo = false, admin, refresh, onEdit, onClear, onClearAll }) {
  const [query, setQuery] = useState(''), [category, setCategory] = useState(''), [status, setFilter] = useState(''), [feedback, setFeedback] = useState('');
  const [clearDay, setClearDay] = useState(null);
  const clearDialog = useRef(null), clearButton = useRef(null), cancelClearButton = useRef(null);
  const visible = demo ? searchApplications(query, category, status, records) : records;
  const title = demo ? 'Demo Administration Dashboard' : 'My Applications';
  const prefix = demo ? 'demo' : 'mine';
  const date = (value) => new Date(value).toLocaleString();
  const closeClearDialog = () => {
    const dialog = clearDialog.current;
    if (typeof dialog.close === 'function') dialog.close();
    else dialog.removeAttribute('open');
    clearButton.current.focus();
  };
  return <section id={demo ? 'demo-data' : 'my-applications'} className="px-4 md:px-0 mt-8" aria-label={title}>
    <div className="mb-2 flex flex-wrap items-center justify-between gap-2">
      <h2 className="text-lg font-extrabold">{title}</h2>
      {demo && <button type="button" ref={clearButton} disabled={!records.length} className="inline-flex items-center gap-2 rounded-lg bg-rust px-3 py-2 text-sm font-semibold text-white disabled:opacity-50" onClick={() => {
        const dialog = clearDialog.current;
        if (typeof dialog.showModal === 'function') dialog.showModal();
        else dialog.setAttribute('open', '');
        cancelClearButton.current.focus();
      }}>
        <svg aria-hidden="true" width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2"><path d="M3 6h18M8 6V3h8v3m3 0-1 15H6L5 6m5 4v7m4-7v7" /></svg>
        Clear All Data
      </button>}
    </div>
    {demo && <p className="mb-3 flex flex-wrap gap-x-4 gap-y-1 text-sm text-ink/70">
      <span>Total Entries: {records.length}</span>
      {['submitted', 'review', 'approved', 'rejected'].map((key) => <span key={key}>{STATUSES[key]}: {records.filter((record) => record.status === key).length}</span>)}
    </p>}
    {demo && <dialog ref={clearDialog} aria-labelledby="clear-all-title" aria-describedby="clear-all-warning" className="m-auto w-[calc(100%-2rem)] max-w-md rounded-xl border-2 border-rust bg-white p-5 text-ink backdrop:bg-ink/50" onCancel={(event) => { event.preventDefault(); closeClearDialog(); }}>
      <h3 id="clear-all-title" className="mb-2 text-lg font-extrabold">Clear All Data</h3>
      <p id="clear-all-warning">Are you sure you want to delete all demo data? This will permanently remove all existing applications, complaints, application statuses and status history from the demo database. This action cannot be undone.</p>
      <div className="mt-4 flex flex-wrap justify-end gap-2">
        <button type="button" ref={cancelClearButton} className="rounded border border-ink/30 px-3 py-2" onClick={closeClearDialog}>Cancel</button>
        <button type="button" className="rounded bg-rust px-3 py-2 font-semibold text-white" onClick={() => {
          const cleared = onClearAll();
          closeClearDialog();
          setClearDay(null);
          setFeedback(cleared ? 'All demo data has been cleared successfully.' : 'Could not fully clear persistent demo data. Check browser storage.');
        }}>Yes, Clear All Data</button>
      </div>
    </dialog>}
    {demo && <div className="mb-3 flex flex-wrap gap-2 text-sm">
      <input aria-label="Search applications" value={query} onChange={(e) => setQuery(e.target.value)} placeholder="Number, service or applicant" className="rounded-lg border-2 border-ink/30 bg-white p-2" />
      <select aria-label="Filter application category" value={category} onChange={(e) => setCategory(e.target.value)} className="rounded-lg border-2 border-ink/30 bg-white p-2"><option value="">All categories</option>{Object.entries(CATEGORY_LABELS).map(([key, label]) => <option key={key} value={key}>{label}</option>)}</select>
      <select aria-label="Filter application status" value={status} onChange={(e) => setFilter(e.target.value)} className="rounded-lg border-2 border-ink/30 bg-white p-2"><option value="">All statuses</option>{Object.entries(STATUSES).map(([key, label]) => <option key={key} value={key}>{label}</option>)}</select>
    </div>}
    {demo && admin && (clearDay ? <div className="mb-3 rounded-lg border border-rust bg-white p-3 text-sm" role="group" aria-label="Confirm application cleanup">
      <p>Delete all locally created demo applications from {clearDay.toLocaleDateString()}? This cannot be undone.</p>
      <div className="mt-2 flex gap-2">
        <button type="button" className="rounded bg-rust px-3 py-1 font-semibold text-white" onClick={() => {
          const count = onClear(clearDay);
          setClearDay(null);
          setFeedback(count ? `Cleared ${count} demo application${count === 1 ? '' : 's'}.` : 'No new applications to clear for this date.');
        }}>Delete today's applications</button>
        <button type="button" className="rounded border border-ink/30 px-3 py-1" onClick={() => setClearDay(null)}>Keep applications</button>
      </div>
    </div> : <button type="button" className="mb-3 rounded-lg border border-rust px-3 py-2 text-sm font-semibold text-rust" onClick={() => setClearDay(new Date())}>Clear today's applications</button>)}
    {feedback && <p role="status" className="text-sm text-leaf">{feedback}</p>}
    {!visible.length && <p className="text-sm text-ink/60">{demo && !records.length ? 'No applications found. Create a new application using the BolSeva voice assistant to get started.' : 'No matching applications.'}</p>}
    <ul className="space-y-2">{visible.map((r) => <li key={r.id} className="rounded-xl border-2 border-ink/15 bg-white p-3">
      <div className="flex flex-wrap items-start justify-between gap-2"><div><b>#{r.applicationNumber} · {r.title}</b><div className="text-sm text-ink/70">{r.applicantName || 'Applicant unspecified'} · {CATEGORY_LABELS[r.category]} · {r.id}</div></div><Badge k={r.status} /></div>
      <p className="text-xs text-ink/70">Created {date(r.createdAt)} · Updated {date(r.updatedAt)}</p>
      <div className="mt-2 flex flex-wrap items-start gap-3 text-sm">
        {onEdit && r.formId && <button className="font-semibold underline" onClick={() => onEdit(r)}>{r.status === 'awaiting' ? 'Continue' : 'Edit details'}</button>}
        <details><summary className="cursor-pointer font-semibold">View details</summary><dl>{Object.entries(r.fields).filter(([, value]) => value != null).map(([key, value]) => <div key={key}><dt className="inline font-semibold">{key} </dt><dd className="inline">{String(value)}</dd></div>)}</dl>{r.portal && <a className="underline" href={r.portal} target="_blank" rel="noreferrer">Official portal</a>}</details>
        <details><summary className="cursor-pointer font-semibold">Status history</summary><ol>{r.statusHistory.map((entry, index) => <li key={index}>{STATUSES[entry.status]} · {date(entry.timestamp)}{entry.remarks && ' · ' + entry.remarks}</li>)}</ol></details>
        {!demo && <a download={r.id + '.txt'} href={'data:text/plain;charset=utf-8,' + encodeURIComponent(summaryText(r))} className="underline">Download summary</a>}
      </div>
      {admin && <details className="mt-2 text-sm"><summary className="cursor-pointer font-semibold">{demo ? 'Edit status' : 'Update status'}</summary>
        <form key={r.updatedAt} className="mt-2 flex flex-wrap items-end gap-2" onSubmit={(event) => {
          event.preventDefault();
          if (!admin) return;
          const form = new FormData(event.currentTarget);
          if (setStatus(r.id, form.get('status'), String(form.get('remarks')).trim())) {
            refresh(); setFeedback('Demo status saved for application ' + r.applicationNumber + '.');
            event.currentTarget.closest('details').open = false;
          }
        }}>
          <label htmlFor={prefix + '-status-' + r.id}>Demo status <select id={prefix + '-status-' + r.id} name="status" defaultValue={Object.hasOwn(DEMO_STATUSES, r.status) ? r.status : ''} className="rounded border border-ink/30 p-1" required><option value="" disabled>Choose a status</option>{Object.entries(DEMO_STATUSES).map(([key, label]) => <option key={key} value={key}>{label}</option>)}</select></label>
          <label>Remarks <input name="remarks" defaultValue={r.remarks || ''} maxLength={300} className="rounded border border-ink/30 p-1" /></label>
          <button type="submit" className="rounded bg-ink px-3 py-1 text-white">Save status</button>
        </form>
      </details>}
    </li>)}</ul>
  </section>;
}

function Badge({ k }) {
  const c = STATUS_COLORS[k];
  return <span className={`px-3 py-1 rounded-full text-sm font-semibold ${c || 'bg-ink/10'}`}>{STATUSES[k] || STATUS[k]?.label || k}</span>;
}
function Card({ card, onAct, active, requests }) {
  if (card.type === 'record') {
    const r = card.rec;
    const latest = requests.find((entry) => entry.id === r.id);
    return (
      <div className="mt-2 rounded-xl border-2 border-ink/15 bg-field p-3 text-sm" data-testid="record-card">
        <div className="flex items-center justify-between"><b className="text-base">#{r.applicationNumber} · {r.ref}</b><Badge k={latest?.status || r.status} /></div>
        <div className="mt-1">{r.scheme}</div>
        {r.name && <div className="text-ink/70">{r.name}{r.state ? ` - ${r.state}` : ''}</div>}
        <div className="text-ink/50">{r.date}</div>
      </div>
    );
  }
  if (card.type === 'form-review') return (
    <div className="mt-2 rounded-xl border-2 border-ink/15 bg-field p-3 text-sm" data-testid="form-review">
      <b className="text-base">{card.title}</b>
      <dl className="mt-1">{card.rows.map((r) => <div key={r.key} className="flex justify-between gap-3 py-1 border-b border-ink/10 last:border-0"><dt className="text-ink/60">{r.label}</dt><dd className="flex items-center gap-2 font-semibold text-right">{r.value}{active && <button type="button" aria-label={`Edit ${r.label}`} onClick={() => onAct({ cmd: 'editfield', value: r.key, label: `Edit ${r.label}` })} className="rounded border border-ink/30 px-2 py-1">Edit</button>}</dd></div>)}</dl>
      {card.note && <p className="mt-2 text-rust">{card.note}</p>}
    </div>
  );
  if (card.type === 'emergency') return (
    <div className="mt-2 rounded-xl border-4 border-rust bg-white p-3 text-sm" data-testid="emergency-card">
      <b className="text-rust text-lg">Emergency: call 112</b>
      <div className="mt-1 grid grid-cols-2 gap-1">{[['112', 'All emergencies'], ['1930', 'Cyber fraud'], ['181', 'Women helpline'], ['1098', 'Childline'], ['108', 'Ambulance']].map(([n, d]) => <a key={n} href={`tel:${n}`} className="px-2 py-1.5 rounded-lg border-2 border-rust font-semibold">{n} · {d}</a>)}</div>
    </div>
  );
  if (card.type === 'ticket') {
    const latest = requests.find((entry) => entry.id === card.rec.id);
    return (
    <div className="mt-2 rounded-xl border-2 border-leaf bg-field p-3 text-sm" data-testid="ticket-card">
      <div className="flex items-center justify-between"><b className="text-base">#{card.rec.applicationNumber} · {card.rec.id}</b><Badge k={latest?.status || card.rec.status} /></div>
      <div>{card.rec.title}</div><div className="mt-1 text-rust">BolSeva assistance ID — not an official government application number.</div>
    </div>
    );
  }
  if (card.type === 'preview') return (
    <dl className="mt-2 rounded-xl border-2 border-ink/15 bg-field p-3 text-sm">
      {card.rows.map((r) => (
        <div key={r.key} className="flex items-center justify-between gap-2 py-1.5 border-b border-ink/10 last:border-0">
          <div><dt className="text-ink/60">{r.label}</dt><dd className="font-semibold">{r.value}</dd></div>
          {!r.fixed && active && <button onClick={() => onAct({ cmd: 'editfield', value: r.key, label: `${r.label}: Edit` })} className="px-3 py-2 rounded-lg border-2 border-ink/30 font-semibold">Edit</button>}
        </div>
      ))}
    </dl>
  );
  if (card.type === 'schemes') return (
    <div className="mt-2 grid gap-2">
      {Object.entries(SCHEMES).map(([id, s]) => (
        <button key={id} disabled={!active} onClick={() => onAct({ text: s.name, label: s.name })} className="text-left rounded-xl border-2 border-ink/15 bg-field p-3 disabled:opacity-60">
          <b>{s.name}</b><div className="text-sm text-ink/70">{s.who}</div>
        </button>
      ))}
    </div>
  );
  if (card.type === 'scheme') { const s = SCHEMES[card.id]; return (
    <div className="mt-2 rounded-xl border-2 border-ink/15 bg-field p-3 text-sm"><b className="text-base">{s.name}</b><div>{s.benefit}</div><div className="text-ink/70">For: {s.who}</div><div className="mt-1 text-rust">Demo info - verify on the official source.</div></div>
  ); }
  return null;
}

function Browse({ onPick }) {
  const [tab, setTab] = useState('documents'), [q, setQ] = useState('');
  const hits = searchCatalog(q);
  const lists = { documents: Object.entries(DOCS).map(([id, d]) => [d.title, 'doc:menu:' + id]), jobs: JOBS.map((j) => [j.title, 'job:info:' + j.id]), schemes: Object.entries(SCHEMES).map(([id, sc]) => [SCHEME_CATEGORIES[id] + ' · ' + sc.name, 'scheme:info:' + id]), complaints: POLICE.map((c) => [c.title, 'complaint:' + c.id]) };
  const TABS = [['documents', 'Government Documents'], ['jobs', 'Government Jobs'], ['schemes', 'Government Schemes'], ['complaints', 'Complaint Registration'], ['emergency', 'Emergency']];
  return (
    <section className="px-4 md:px-0 mt-6" aria-label="Browse government services">
      <h2 className="font-extrabold text-lg">Sab sevayein (Browse)</h2>
      <input value={q} onChange={(e) => setQ(e.target.value)} placeholder="Khojein: aadhaar, UPSC, scholarship..." aria-label="Search services, documents, jobs and schemes" className="mt-2 w-full rounded-xl border-2 border-ink px-4 py-3 bg-white" />
      {q && <ul className="mt-2 space-y-1" data-testid="search-results">{hits.length ? hits.map((h) => <li key={h.value}><button onClick={() => onPick(h.value, h.label)} className="w-full text-left px-3 py-2 rounded-lg bg-white border-2 border-ink/15"><b>{h.label}</b> <span className="text-xs text-ink/60">{h.type}</span></button></li>) : <li className="text-sm text-ink/60">Kuch nahi mila. Boliye ya likhiye, main madad karunga.</li>}</ul>}
      <div className="mt-3 flex flex-wrap gap-2" role="tablist">{TABS.map(([id, label]) => <button key={id} role="tab" aria-selected={tab === id} onClick={() => setTab(id)} className={`px-3 py-2 rounded-lg border-2 border-ink text-sm font-semibold ${tab === id ? 'bg-ink text-white' : 'bg-white'}`}>{label}</button>)}
        <button onClick={() => onPick("help", "Help")} className="px-3 py-2 rounded-lg border-2 border-ink text-sm font-semibold bg-white">Help</button><a href="#demo-data" className="px-3 py-2 rounded-lg border-2 border-ink text-sm font-semibold bg-white">Demo Data</a><a href="#my-applications" className="px-3 py-2 rounded-lg border-2 border-ink text-sm font-semibold bg-white">My Applications</a></div>
      <div className="mt-3 flex flex-wrap gap-2">
        {lists[tab]?.map(([label, value]) => <button key={value} onClick={() => onPick(value, label)} className="px-3 py-2 rounded-xl border-2 border-ink/30 bg-white text-sm text-left">{label}</button>)}
        {tab === 'emergency' && <Card card={{ type: 'emergency' }} />}
      </div>
    </section>
  );
}

export default function App() {
  const [featuresOpen, setFeaturesOpen] = useState(false);
  const [lang, setLang] = useState('auto');
  const [mic, setMic] = useState('idle');
  const [msgs, setMsgs] = useState([WELCOME]);
  const [text, setText] = useState('');
  const [admin, setAdmin] = useState(false);
  const adminRef = useRef(false);
  const [reqs, setReqs] = useState(getAllApplications);
  const [auto, setAuto] = useState(true);
  const [heard, setHeard] = useState('');
  const [aiAvailable, setAiAvailable] = useState(false);
  const [aiOptIn, setAiOptIn] = useState(false);
  const aiRef = useRef(false);
  const [consent, setConsent] = useState(() => { try { return sessionStorage.getItem('bolseva.consent') === '1'; } catch { return false; } });
  const [askConsent, setAskConsent] = useState(false);
  const [perm, setPerm] = useState('prompt');
  const [, setVoiceTick] = useState(0);
  const st = useRef(fresh()), last = useRef('hl'), runId = useRef(0), fails = useRef(0), inputRef = useRef(null), scrollRef = useRef(null);
  const langRef = useRef(lang); langRef.current = lang;
  const autoRef = useRef(auto); autoRef.current = auto;
  const consentRef = useRef(consent); consentRef.current = consent;
  const push = (...m) => setMsgs((p) => [...p, ...m]);

  useEffect(() => { const el = scrollRef.current; if (el) el.scrollTop = el.scrollHeight; }, [msgs, heard]);
  useEffect(() => onVoicesChange(() => setVoiceTick((x) => x + 1)), []);
  useEffect(() => {
    const controller = new AbortController();
    fetch(AI_PATH, { signal: controller.signal })
      .then((response) => response.ok ? response.json() : null)
      .then((info) => { if (!controller.signal.aborted) setAiAvailable(info?.enabled === true); })
      .catch(() => {});
    return () => controller.abort();
  }, []);
  useEffect(() => {
    if (!navigator.permissions?.query) return;
    navigator.permissions.query({ name: 'microphone' }).then((p) => { setPerm(p.state); p.onchange = () => setPerm(p.state); }).catch(() => {});
  }, []);
  useEffect(() => () => { abortListen(); stopSpeak(); }, []);

  const resolve = (t) => { if (langRef.current === 'hi') return 'hi'; if (langRef.current === 'en') return 'en'; last.current = detectLang(t || '', last.current); return last.current; };
  const curLang = () => (langRef.current === 'auto' ? last.current : langRef.current);

  async function run(input, label) {
    const id = ++runId.current;               // a newer action always replaces an older one (also prevents double handling)
    abortListen(); stopSpeak();
    const l = resolve(input.text);
    if (label) push({ who: 'user', text: redactTranscript(label), voice: input.via === 'voice' });
    setMic('processing'); await sleep(250);
    if (id !== runId.current) return;
    const previous = st.current;
    let r = handle(previous, { ...input, admin: adminRef.current }, l);
    st.current = r.state;
    const request = aiRef.current ? aiRequest(previous, r, input) : null;
    if (request) {
      let suggestion;
      try {
        const response = await fetch(AI_PATH, {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify(request),
          signal: AbortSignal.timeout(6000),
        });
        if (response.ok) suggestion = await response.json();
      } catch { /* Continue with the local result if Gemini is unavailable. */ }
      if (id !== runId.current) return;
      if (suggestion && aiRef.current) {
        r = applyAiReply(r, request, suggestion, l);
        st.current = r.state;
      }
    }
    setHeard('');
    push(...r.msgs.map((m) => ({ who: 'bot', ...m })));
    setReqs(getAllApplications());
    if (r.focus) inputRef.current?.focus();
    setMic('speaking');
    await speak(r.msgs.map((m) => m.speak || m.text).join(' '));
    if (id !== runId.current) return;
    setMic('idle');
    if (r.expects && autoRef.current && srSupported && !r.focus) { await sleep(400); if (id === runId.current) startListen(); }
  }

  async function recFail(kind) {
    const id = ++runId.current, l = curLang();
    setHeard(''); setMic('idle');
    if (kind === 'aborted') return;
    const fatal = FATAL.includes(kind);
    if (!fatal) fails.current += 1;
    const m = MICERR[kind === 'service-not-allowed' ? 'not-allowed' : kind === 'start-failed' ? 'other' : MICERR[kind] ? kind : 'other'];
    const actions = [{ label: tx(UI.retry, l), cmd: 'listen', kind: 'ok' }, { label: tx(UI.type, l), cmd: 'type' }];
    let body = tx(m.text, l);
    if (fails.current >= 2 || fatal) { body += ' ' + (fails.current >= 2 ? tx(UI.tryMore, l) : ''); }
    if (fails.current >= 2) actions.push(...SERVICES.map((s) => ({ label: s.title, cmd: 'start', kind: s.id })));
    push({ who: 'bot', error: true, title: tx(m.title, l), text: body.trim(), actions });
    if (m.say && !fatal) { setMic('speaking'); await speak(tx(m.say, l)); if (id === runId.current) setMic('idle'); }
    if (fails.current >= 2) inputRef.current?.focus();
  }

  function startListen() {
    if (!srSupported) { inputRef.current?.focus(); return; }
    if (!consentRef.current) { setAskConsent(true); return; }
    if (window.isSecureContext === false) return recFail('insecure');
    stopSpeak(); runId.current += 1; setHeard(''); setMic('listening');
    const code = langRef.current === 'en' || (langRef.current === 'auto' && last.current === 'en') ? 'en-IN' : 'hi-IN';
    startListening(code, {
      onInterim: (t) => setHeard(redactTranscript(t)),
      onFinal: (alts, conf) => {
        if (conf > 0 && conf < 0.4) return recFail('unclear');
        fails.current = 0; setHeard(redactTranscript(alts[0]));
        run({ text: alts[0], alts, via: 'voice' }, alts[0]);
      },
      onError: (e) => recFail(e),
      onEnd: () => {},
    });
  }
  const allowMic = () => { try { sessionStorage.setItem('bolseva.consent', '1'); } catch { /* ignore */ } consentRef.current = true; setConsent(true); setAskConsent(false); startListen(); };
  const stopListening = () => { abortListen(); runId.current += 1; setHeard(''); setMic('idle'); };
  const stopSpeaking = () => { stopSpeak(); runId.current += 1; setMic('idle'); };
  const onMic = () => { if (mic === 'processing') return; if (mic === 'listening') stopListening(); else startListen(); };
  const resetAll = () => { abortListen(); stopSpeak(); runId.current += 1; st.current = fresh(); fails.current = 0; setHeard(''); setMic('idle'); setText(''); setMsgs([WELCOME]); };
  useEffect(() => {
    const sync = (event) => {
      if (event.key !== APPLICATION_STORAGE_KEY) return;
      const records = getAllApplications();
      if (!records.length) resetAll();
      setReqs(records);
    };
    window.addEventListener('storage', sync);
    return () => window.removeEventListener('storage', sync);
  }, []);
  const clearDemo = () => {
    const cleared = clearAllDemoData();
    resetAll();
    setReqs(getAllApplications());
    return cleared;
  };
  const clearToday = (day) => {
    if (!adminRef.current) return 0;
    const removed = clearApplicationsCreatedOn(day);
    const ids = new Set(removed.map((record) => record.id));
    if (ids.has(st.current.form?.draftId)) {
      abortListen(); stopSpeak(); runId.current += 1; st.current = fresh(); setHeard(''); setMic('idle');
    }
    setMsgs((messages) => messages.filter((message) => !ids.has(message.card?.rec?.id)));
    setReqs(getAllApplications());
    return removed.length;
  };
  const act = (a) => {
    if (a.cmd === 'link') return void window.open(a.value, '_blank', 'noopener,noreferrer');
    if (a.cmd === 'listen') return startListen();
    if (a.cmd === 'type') { abortListen(); setMic('idle'); return inputRef.current?.focus(); }
    run({ cmd: a.cmd, value: a.value, kind: a.kind, text: a.text || '' }, a.label);
    setTimeout(() => setReqs(getAllApplications()), 600);
  };
  const submitText = (e) => { e.preventDefault(); const t = text.trim(); if (t) { setText(''); run({ text: t, alts: [t], via: 'text' }, t); } };
  const lastBot = msgs.map((m, i) => (m.who === 'bot' ? i : -1)).filter((i) => i >= 0).pop();
  const flowActive = !!(st.current.flow || st.current.form || st.current.statusChange);
  const showHiNote = (lang === 'hi' || (lang === 'auto' && last.current === 'hi')) && typeof speechSynthesis !== 'undefined' && !hasVoice('hi');

  return (
    <div className="mx-auto max-w-md md:max-w-5xl min-h-screen pb-10">
      {askConsent && (
        <div role="dialog" aria-modal="true" aria-label="Microphone consent" className="fixed inset-0 z-50 bg-ink/60 flex items-center justify-center p-4">
          <div className="bg-white rounded-2xl p-5 max-w-sm border-4 border-ink">
            <h2 className="font-extrabold text-xl">Microphone ki ijazat</h2>
            <p className="mt-2 text-sm">BolSeva aapke browser ki speech recognition use karta hai. Chrome jaise browsers mein aapki awaaz text mein badalne ke liye browser banane wali company (jaise Google) ke servers par bheji ja sakti hai. BolSeva khud awaaz save nahi karta. Aap chahein to likhkar bhi kaam kar sakte hain.</p>
            <p className="mt-1 text-xs text-ink/60">BolSeva uses your browser's speech recognition; audio may be processed by the browser vendor. BolSeva does not store audio.</p>
            <div className="mt-4 flex gap-2"><button onClick={allowMic} className="px-4 py-3 rounded-xl bg-leaf text-white font-bold">Allow microphone</button><button onClick={() => { setAskConsent(false); inputRef.current?.focus(); }} className="px-4 py-3 rounded-xl border-2 border-ink font-bold">Not now (type)</button></div>
          </div>
        </div>
      )}
      <div className="bg-rust text-white text-center text-sm font-semibold py-2 px-3">Demo Prototype — Not an Official Government Portal. BolSeva is an independent government service assistance prototype. Applications and reference numbers generated in demo mode are not official government submissions.</div>
      <Tricolor h="h-2" />
      <header className="px-4 pt-5 pb-2 flex items-end justify-between gap-3">
        <div className="flex items-center gap-3"><Chakra size={48} /><div><h1 className="text-4xl font-extrabold tracking-tight">BolSeva</h1><p className="text-ink/70">Bolkar sarkari seva — Hindi, English ya Hinglish mein.</p></div></div>
        <button onClick={resetAll} className="px-3 py-2 rounded-xl border-2 border-ink bg-white font-semibold whitespace-nowrap">Nayi baatcheet<span className="block text-xs font-normal">Reset conversation</span></button>
      </header>

      <div className="md:grid md:grid-cols-2 md:gap-8 md:px-4">
        <div>
          <section className="px-4 md:px-0 flex flex-col items-center" aria-label="Voice control">
            <div className="relative my-5">
              {mic === 'listening' && <span className="ring absolute inset-0 rounded-full bg-mic" />}
              <button onClick={onMic} aria-label={MIC_LABEL[mic]} className="relative w-36 h-36 rounded-full bg-mic border-4 border-ink text-ink flex items-center justify-center active:scale-95">
                <svg width="44" height="44" viewBox="0 0 24 24" fill="currentColor" aria-hidden><path d="M12 15a3 3 0 0 0 3-3V6a3 3 0 0 0-6 0v6a3 3 0 0 0 3 3zm5-3a5 5 0 0 1-10 0H5a7 7 0 0 0 6 6.9V22h2v-3.1A7 7 0 0 0 19 12h-2z" /></svg>
              </button>
            </div>
            <div className="text-xl font-extrabold text-center">{MIC_LABEL[mic]}</div>
            <div className={`mt-1 px-3 py-0.5 rounded-full text-sm font-semibold ${mic === 'idle' ? 'bg-ink/10' : 'bg-ink text-white'}`} role="status" aria-live="polite">{MIC[mic]}</div>
            {mic === 'listening' && <button onClick={stopListening} className="mt-3 px-5 py-3 rounded-xl bg-rust text-white font-bold text-lg">Sunna band karein (Stop Listening)</button>}
            {mic === 'speaking' && <button onClick={stopSpeaking} className="mt-3 px-4 py-2 rounded-xl border-2 border-ink bg-white font-semibold">Bolna band karein (Stop Speaking)</button>}
            {heard && <p className="mt-3 text-center rounded-xl bg-white border-2 border-ink/15 px-3 py-2" data-testid="heard">{tx(UI.heard, curLang())}: “{heard}”</p>}
            <div className="mt-4 inline-flex rounded-xl border-2 border-ink overflow-hidden" role="group" aria-label="Language">
              {[['hi', 'Hindi'], ['en', 'English'], ['auto', 'Auto']].map(([v, n]) => (
                <button key={v} onClick={() => setLang(v)} aria-pressed={lang === v} className={`px-4 py-2 font-semibold ${lang === v ? 'bg-ink text-white' : 'bg-white'}`}>{n}</button>
              ))}
            </div>
            <label className="mt-3 flex items-center gap-2 text-sm"><input type="checkbox" checked={auto} onChange={(e) => setAuto(e.target.checked)} className="w-5 h-5" /> Jawab ke baad mic apne aap on ho</label>
            {aiAvailable && <label className="mt-3 flex items-start gap-2 text-sm" title={tx(['Zaroorat par demo message ka text Google ko bheja jaata hai. Sirf kalpanik jaankari dein.', 'This sends the current demo message to Google when needed. Use fictional details only.', 'ज़रूरत पड़ने पर डेमो संदेश का टेक्स्ट Google को भेजा जाता है। सिर्फ़ काल्पनिक जानकारी दें।'], curLang())}>
              <input type="checkbox" checked={aiOptIn} onChange={(e) => { aiRef.current = e.target.checked; setAiOptIn(e.target.checked); }} className="w-5 h-5 shrink-0" />
              <span>{tx(['Use Gemini', 'Use Gemini', 'ज़रूरत पड़ने पर Gemini की मदद लें'], curLang())}</span>
            </label>}
            {!srSupported && <p className="mt-3 text-sm bg-marigold/30 border-2 border-marigold rounded-lg p-2">Is browser mein voice support nahi hai. Neeche likhkar bataiye — kaam wahi rahega. (Chrome ya Edge try karein.)</p>}
            {perm === 'denied' && <p className="mt-3 text-sm bg-rust/10 border-2 border-rust rounded-lg p-2">Mic ki permission blocked hai. Address bar ke lock icon se Microphone ko Allow karein aur page refresh karein.</p>}
            {showHiNote && <p className="mt-3 text-sm bg-marigold/30 border-2 border-marigold rounded-lg p-2">Is device mein Hindi voice install nahi hai, isliye awaaz English accent mein ho sakti hai. Text hamesha screen par dikhega.</p>}
          </section>

          <section className="px-4 md:px-0 mt-6 grid grid-cols-2 gap-3" aria-label="Services">
            {SERVICES.map((s) => (
              <button key={s.id} onClick={() => run({ cmd: 'start', kind: s.id, text: '' }, s.title)} className="text-left bg-white rounded-xl border-2 border-ink p-3 min-h-[84px] active:bg-marigold/30">
                <div className="font-extrabold leading-tight">{s.title}</div><div className="text-sm text-ink/60">{s.sub}</div>
              </button>
            ))}
            <button onClick={() => run({ cmd: 'start', kind: 'discover', text: '' }, 'Mere liye kaun si yojana?')} className="col-span-2 text-left bg-marigold/40 rounded-xl border-2 border-ink p-3 active:bg-marigold">
              <div className="font-extrabold leading-tight">Mere liye kaun si yojana?</div><div className="text-sm text-ink/70">Find schemes for me + registration steps</div>
            </button>
          </section>

          <div className="mx-4 mt-6 md:mx-0">
            <button type="button" aria-expanded={featuresOpen} aria-controls="browse-features" onClick={() => setFeaturesOpen((open) => !open)} className="flex w-full items-center justify-between rounded-xl border-2 border-ink bg-white px-4 py-3 text-left font-bold">
              {featuresOpen ? 'Hide features' : 'Show features'}
              <span aria-hidden="true" className={`mr-1 h-2.5 w-2.5 border-b-2 border-r-2 border-ink ${featuresOpen ? 'rotate-[225deg]' : 'rotate-45'}`} />
            </button>
          </div>
          <div id="browse-features" hidden={!featuresOpen}>
            <Browse onPick={(value, label) => run({ cmd: 'prepare', value, text: '' }, label)} />
            <section className="px-4 md:px-0 mt-6" aria-label="Example commands">
              <h2 className="font-extrabold text-lg">Aise boliye (Try saying)</h2>
              <div className="mt-2 flex flex-wrap gap-2">
                {EXAMPLES.map((e) => <button key={e} onClick={() => run({ text: e, alts: [e], via: 'text' }, e)} className="px-3 py-2 rounded-full border-2 border-ink/30 bg-white text-sm text-left">“{e}”</button>)}
              </div>
            </section>
          </div>
        </div>

        <div>
          <section className="px-4 md:px-0 mt-6 md:mt-5" aria-label="Conversation">
            <div className="flex items-center justify-between mb-2">
              <h2 className="font-extrabold text-lg">Baatcheet</h2>
              {flowActive && <div className="flex gap-2">
                <button onClick={() => act({ cmd: 'restart', label: 'Shuru se' })} className="px-3 py-1.5 rounded-lg border-2 border-ink font-semibold bg-white">Shuru se</button>
                <button onClick={() => act({ cmd: 'cancel', label: 'Cancel' })} className="px-3 py-1.5 rounded-lg border-2 border-rust text-rust font-semibold bg-white">Cancel</button>
              </div>}
            </div>
            <div ref={scrollRef} className="space-y-3 overflow-y-auto max-h-[60vh] pr-1" aria-live="polite" data-testid="conversation">
              {msgs.map((m, i) => {
                const active = i === lastBot && mic !== 'processing';
                return (
                  <div key={i} className={`flex ${m.who === 'user' ? 'justify-end' : ''}`}>
                    <div className={`max-w-[92%] rounded-2xl px-4 py-3 ${m.who === 'user' ? 'bg-ink text-white' : m.error ? 'bg-white border-2 border-rust' : 'bg-white border-2 border-ink/15'}`}>
                      {m.title && <p className="font-extrabold text-rust text-lg">{m.title}</p>}
                      <p className="whitespace-pre-line">{m.text}</p>
                      {m.card && <Card card={m.card} onAct={act} active={active} requests={reqs} />}
                      {m.actions && <div className="mt-3 flex flex-wrap gap-2">
                        {m.actions.map((a) => (
                          <button key={a.label} disabled={!active} onClick={() => act(a)} className={`px-4 py-2.5 rounded-xl font-bold border-2 disabled:opacity-40 ${a.kind === 'ok' ? 'bg-leaf border-leaf text-white' : 'bg-white border-ink'}`}>{a.label}</button>
                        ))}
                      </div>}
                    </div>
                  </div>
                );
              })}
            </div>
            <form onSubmit={submitText} className="mt-4 flex gap-2">
              <textarea ref={inputRef} value={text} onChange={(e) => setText(e.target.value)} rows={1}
                onKeyDown={(e) => {
                  if (e.key !== 'Enter' || e.shiftKey || e.nativeEvent.isComposing) return;
                  e.preventDefault();
                  e.currentTarget.form.requestSubmit();
                }}
                placeholder="Yahan likhein (type here)..." aria-label="Type your message" className="flex-1 min-w-0 resize-none rounded-xl border-2 border-ink px-4 py-3 text-lg bg-white" />
              <button type="submit" className="px-5 rounded-xl bg-ink text-white font-bold">Bhejein</button>
            </form>
            <p className="mt-2 text-xs text-ink/60">Kripya Aadhaar number, OTP ya bank details kabhi na batayein. BolSeva yeh kabhi nahi maangta.</p>
          </section>

          <div className="mx-4 mt-8 rounded-xl border-2 border-ink/15 bg-white p-3 md:mx-0">
            <label className="flex items-center gap-2 font-semibold"><input type="checkbox" checked={admin} onChange={(e) => { adminRef.current = e.target.checked; setAdmin(e.target.checked); }} /> Demo Admin Mode</label>
            <p className="text-sm text-ink/70">Enable simulated status changes for this session. Records are stored in this browser.</p>
            {getStorageNotice() && <p className="mt-1 text-sm text-rust">{getStorageNotice()}</p>}
          </div>
          <Applications records={reqs.filter((r) => !r.seed)} admin={admin} refresh={() => setReqs(getAllApplications())} onEdit={(r) => run({ cmd: "resume_request", value: r.id }, "Edit " + r.id)} />
          <Applications records={reqs} demo admin={admin} refresh={() => setReqs(getAllApplications())} onClear={clearToday} onClearAll={clearDemo} />
        </div>
      </div>
    </div>
  );
}
