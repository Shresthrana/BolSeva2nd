// Fictional demo data + localStorage persistence. No live government records.
export const SCHEMES = {
  pmkisan: { name: 'PM-KISAN', docs: 'land ownership papers, bank passbook, ID proof, mobile number', docsHi: 'ज़मीन के कागज़, बैंक पासबुक, पहचान पत्र, मोबाइल नंबर', nameHi: 'पीएम-किसान', benefitHi: 'तीन किस्तों में सालाना 6,000 रुपये (डेमो जानकारी)', whoHi: 'छोटे और सीमांत किसान परिवार', benefit: 'Rs. 6,000 per year in 3 instalments (demo info)', who: 'Small and marginal farmer families' },
  ayushman: { name: 'Ayushman Bharat (PM-JAY)', docs: 'ID proof, ration card or family proof, mobile number', docsHi: 'पहचान पत्र, राशन कार्ड या परिवार का प्रमाण, मोबाइल नंबर', nameHi: 'आयुष्मान भारत (पीएम-जय)', benefitHi: 'प्रति परिवार सालाना 5 लाख रुपये तक का स्वास्थ्य बीमा (डेमो जानकारी)', whoHi: 'पात्र कम आय वाले परिवार', benefit: 'Health cover up to Rs. 5 lakh per family per year (demo info)', who: 'Eligible low-income families' },
  pension: { name: 'Old Age Pension', docs: 'age proof, ID proof, income certificate, bank passbook', docsHi: 'आयु प्रमाण, पहचान पत्र, आय प्रमाण पत्र, बैंक पासबुक', nameHi: 'वृद्धावस्था पेंशन', benefitHi: 'बुज़ुर्गों के लिए मासिक पेंशन, राशि राज्य के अनुसार अलग (डेमो जानकारी)', whoHi: '60 वर्ष या अधिक आयु, कम आय', benefit: 'Monthly pension for senior citizens; amount varies by state (demo info)', who: 'Citizens aged 60+ with low income' },
  awas: { name: 'PM Awas Yojana - Gramin', docs: 'ID proof, bank passbook, land or house-site papers, ration card', docsHi: 'पहचान पत्र, बैंक पासबुक, ज़मीन के कागज़, राशन कार्ड', nameHi: 'पीएम आवास योजना (ग्रामीण)', benefitHi: 'पक्का घर बनाने के लिए सहायता (डेमो जानकारी)', whoHi: 'बिना पक्के घर वाले ग्रामीण परिवार', benefit: 'Assistance to build a pucca house (demo info)', who: 'Rural families without a pucca house' },
  ujjwala: { name: 'PM Ujjwala Yojana', docs: 'ID proof, ration card, passport-size photo, bank passbook', docsHi: 'पहचान पत्र, राशन कार्ड, फोटो, बैंक पासबुक', nameHi: 'पीएम उज्ज्वला योजना', benefitHi: 'मुफ़्त एलपीजी कनेक्शन (डेमो जानकारी)', whoHi: 'गरीब परिवारों की महिलाएं', benefit: 'Free LPG connection (demo info)', who: 'Women from poor households' },
  sukanya: { name: 'Sukanya Samriddhi Yojana', docs: 'birth certificate of the girl child, parent ID and address proof, photo', docsHi: 'बेटी का जन्म प्रमाण पत्र, माता-पिता का पहचान व पता प्रमाण, फोटो', nameHi: 'सुकन्या समृद्धि योजना', benefitHi: 'बेटी के लिए तय ब्याज वाला बचत खाता (डेमो जानकारी)', whoHi: '10 वर्ष से कम उम्र की बेटी के माता-पिता', benefit: 'Savings account for a girl child with fixed interest (demo info)', who: 'Parents of a girl child under 10' },
};

export const STATUS = {
  processing: { hi: 'processing mein hai', en: 'is being processed', dv: 'प्रोसेसिंग में है', label: 'Processing' },
  approved: { hi: 'approve ho chuki hai', en: 'has been approved', dv: 'मंज़ूर हो चुकी है', label: 'Approved' },
  review: { hi: 'review mein hai', en: 'is under review', dv: 'समीक्षा में है', label: 'Under review' },
  cancelled: { hi: 'cancel ho chuki hai', en: 'has been cancelled', dv: 'रद्द हो चुकी है', label: 'Cancelled' },
  submitted: { hi: 'submit ho chuki hai', en: 'has been submitted', dv: 'सबमिट हो चुकी है', label: 'Submitted' },
};

const SEED = [
  { ref: 'PM12345', type: 'payment', scheme: 'PM-KISAN', short: 'PM Kisan', shortHi: 'पीएम किसान', status: 'processing', name: 'Ramesh Kumar', date: '2026-11-02' },
  { ref: 'PEN7788', type: 'payment', scheme: 'Old Age Pension', short: 'Pension', shortHi: 'पेंशन', status: 'approved', name: 'Savitri Devi', date: '2026-10-18' },
  { ref: 'INC1000', type: 'service', scheme: 'Income Certificate', short: 'Income Certificate', shortHi: 'इनकम सर्टिफिकेट', status: 'review', name: 'Gurmeet Singh', date: '2026-11-20' },
];
const KEY = 'bolseva.records.v2';
const BASE = { INC: 1000, RES: 2000, CMP: 5000 };
let mem = null;
const store = {
  get: () => { try { return localStorage.getItem(KEY); } catch { return mem; } },
  set: (v) => { try { localStorage.setItem(KEY, v); } catch { mem = v; } },
};

export function loadAll() {
  try { const raw = store.get(); if (raw) return JSON.parse(raw); } catch { /* fall through */ }
  store.set(JSON.stringify(SEED));
  return [...SEED];
}
export const resetDemo = () => { store.set(JSON.stringify(SEED)); return loadAll(); };
export function addRecord(rec) { const all = [rec, ...loadAll()]; store.set(JSON.stringify(all)); return rec; }
export function nextRef(prefix) {
  const nums = loadAll().filter((r) => r.ref.startsWith(prefix)).map((r) => parseInt(r.ref.slice(prefix.length), 10) || 0);
  return prefix + (Math.max(BASE[prefix], ...nums) + 1);
}
import { findRequest } from './apps.js';
export function findRecord(ref) {
  const req = /^BOL-/i.test(ref) ? findRequest(ref) : null;
  if (req) return { ref: req.id, type: 'local', scheme: req.title, short: req.title, shortHi: req.title, status: req.status === 'cancelled' ? 'cancelled' : 'submitted', localStatus: req.status, date: req.createdAt.slice(0, 10) };
  const r = String(ref).toUpperCase().replace(/\s/g, '');
  const all = loadAll();
  return all.find((x) => x.ref === r) || (/^\d+$/.test(r) ? all.find((x) => x.ref.endsWith(r)) : null) || null;
}
