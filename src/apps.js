export const APPLICATION_STORAGE_KEY = 'bolseva.applications.v3';
const KEY = APPLICATION_STORAGE_KEY;
const BACKUP_KEY = KEY + '.backup';
const RECOVERY_KEY = KEY + '.recovery';
const LEGACY_REQUESTS_KEY = 'bolseva.requests.v1';
const LEGACY_RECORDS_KEY = 'bolseva.records.v2';
export const DEMO_STATUSES = { submitted: 'Submitted', review: 'Under Review', additional: 'Additional Information Required', approved: 'Accepted', rejected: 'Rejected', completed: 'Completed', cancelled: 'Cancelled' };
export const STATUSES = { ...DEMO_STATUSES, draft: 'Draft', awaiting: 'Awaiting information' };
const statusOf = (status) => ({ processing: 'review', confirmed_local: 'submitted', ready_official: 'submitted' })[status] || (Object.hasOwn(STATUSES, status) ? status : 'submitted');
const categories = { DOC: 'government_documents', SVC: 'government_documents', JOB: 'government_jobs', SCH: 'government_schemes', CMP: 'complaints' };
export const CATEGORY_LABELS = { government_documents: 'Government Documents', government_jobs: 'Government Jobs', government_schemes: 'Government Schemes', complaints: 'Complaints' };
const seeds = [
  { id: 'PM12345', applicationNumber: '998', title: 'PM-KISAN', name: 'Ramesh Kumar', status: 'review', category: 'government_schemes' },
  { id: 'PEN7788', applicationNumber: '999', title: 'Old Age Pension', name: 'Savitri Devi', status: 'approved', category: 'government_schemes' },
  { id: 'INC1000', applicationNumber: '1000', title: 'Income Certificate', name: 'Gurmeet Singh', status: 'review', category: 'government_documents' },
];
let memory;
let storageNotice = '';
function readJson(key) {
  try { return JSON.parse(localStorage.getItem(key)); } catch { return null; }
}
function write(db) {
  memory = db;
  const serialized = JSON.stringify(db);
  try { localStorage.setItem(KEY, serialized); } catch {
    storageNotice = 'Browser storage is unavailable. Changes will last only for this session.';
    return false;
  }
  try { localStorage.setItem(BACKUP_KEY, serialized); } catch { /* The primary copy was saved. */ }
  return true;
}
const SENSITIVE = /(?<!\p{Nd})[0-9०-९]{4}(?:[\s-]*[0-9०-९]{4}){2}(?!\p{Nd})|(?:aadhaar|aadhar|adhar|आधार)(?:\s+(?:number|no\.?|नंबर|संख्या))?[\s:=]+(?:(?:is|है)\s+)?[0-9०-९](?:[\s-]+[0-9०-९]){11}(?!\p{Nd})|\b[A-Za-z]{5}\d{4}[A-Za-z]\b|\botp\b[^a-z]{0,10}\d{4,8}|\b(?:password|passcode)\s*(?:is|:|=)\s*\S+/iu;
const SENSITIVE_GLOBAL = new RegExp(SENSITIVE.source, 'giu');
export const hasSensitive = (t = '') => SENSITIVE.test(t);
export const stripSensitive = (t = '') => t.replace(SENSITIVE_GLOBAL, ' ');
const mask = (v) => typeof v === 'string' ? stripSensitive(v).replace(/\b[6-9]\d{9}\b/g, (m) => 'XXXXXXXX' + m.slice(-2)) : v;
export const redactTranscript = mask;
const maskFields = (fields) => Object.fromEntries(Object.entries(fields || {}).map(([k, v]) => [k, mask(v)]));
function normalize(r, number, now) {
  const id = r.id || r.ref, status = statusOf(r.status), fields = maskFields(r.fields || { name: r.name, state: r.state, district: r.district, income: r.income });
  const createdAt = r.createdAt || (r.date ? r.date + 'T00:00:00Z' : now);
  return { ...r, id, service: r.title || r.scheme, applicationNumber: String(number), title: r.title || r.scheme,
    category: r.category || categories[id?.split('-')[1]] || 'government_documents',
    applicantName: fields.name || '', fields, status, note: 'BolSeva demo reference, not an official application number.', createdAt, updatedAt: r.updatedAt || createdAt,
    statusHistory: Array.isArray(r.statusHistory) && r.statusHistory.length ? r.statusHistory.filter(Boolean).map((entry) => ({ ...entry, status: statusOf(entry.status), remarks: mask(entry.remarks) })) : [{ status, timestamp: createdAt }] };
}
const isDatabase = (db) => Array.isArray(db?.records) && Number.isSafeInteger(db.lastNumber) && db.records.every((r) => r && typeof r.id === 'string' && Array.isArray(r.statusHistory));
function read() {
  if (storageNotice.startsWith('Browser storage') && memory) return memory;
  const stored = readJson(KEY);
  if (isDatabase(stored)) {
    memory = stored;
    return stored;
  }
  try { localStorage.getItem(KEY); } catch { if (memory) return memory; }
  const now = new Date().toISOString();
  try {
    const raw = localStorage.getItem(KEY);
    if (raw && !localStorage.getItem(RECOVERY_KEY)) localStorage.setItem(RECOVERY_KEY, raw);
    const backup = readJson(BACKUP_KEY);
    if (isDatabase(backup)) {
      storageNotice = 'The demo database was recovered from its last saved backup.';
      write(backup);
      return backup;
    }
    if (raw) storageNotice = 'Some demo data could not be loaded. A recovery copy is stored in this browser.';
  } catch { /* Storage may be disabled. */ }
  const requests = readJson(LEGACY_REQUESTS_KEY);
  const records = readJson(LEGACY_RECORDS_KEY);
  const validRecords = (source) => Array.isArray(source) ? source.filter((r) => r && typeof (r.id || r.ref) === 'string') : [];
  const legacy = [...validRecords(stored?.records), ...validRecords(requests), ...validRecords(records)];
  const seen = new Set(), used = new Set(seeds.map((r) => Number(r.applicationNumber)));
  let lastNumber = Math.max(1000, Number(stored?.lastNumber) || 0, ...legacy.filter((r) => !seeds.some((seed) => seed.id === (r?.id || r?.ref))).map((r) => Number((r?.id || r?.ref || '').match(/\d+$/)?.[0]) || 0));
  const migrated = [...legacy, ...seeds].flatMap((r) => {
    const id = r?.id || r?.ref;
    if (typeof id !== 'string' || seen.has(id)) return [];
    seen.add(id);
    if (/^(?:pan_correction|doc_(?:pan|passport|voter|ration|caste|ews|birth|death|disability)_|job_(?:ssc|ibps|teaching|psc|state_jobs|engg|it_tech|psu)|scheme_(?!pmkisan$|pension$|awas$|sukanya$)|svc_|grievance_complaint)/.test(r.formId || '')) return [];
    if (!r.formId && /streetlight|garbage|caste certificate|cyber fraud|ayushman|ujjwala/i.test(r.title || r.scheme || '')) return [];
    const seeded = seeds.find((seed) => seed.id === id);
    let number = Number(r.applicationNumber || id.match(/\d+$/)?.[0]);
    if (seeded) number = Number(seeded.applicationNumber);
    else if (!Number.isSafeInteger(number) || number < 1 || used.has(number)) number = ++lastNumber;
    lastNumber = Math.max(lastNumber, number);
    used.add(number);
    return [normalize({ ...seeded, ...r, seed: !!seeded }, number, now)];
  });
  const db = { records: migrated, lastNumber };
  write(db);
  return db;
}
export const getAllApplications = () => read().records;
export const getStorageNotice = () => storageNotice;
export const listRequests = () => getAllApplications().filter((r) => !r.seed);
export const findRequest = (id) => {
  const key = String(id).toUpperCase().replace(/\s/g, '');
  return getAllApplications().find((r) => r.id === key || r.applicationNumber === key) || null;
};
export const getApplicationByNumber = findRequest;
export const getApplicationHistory = (id) => findRequest(id)?.statusHistory || [];
export const getApplicationStatus = (id) => findRequest(id)?.status;
export function searchApplications(query, category = '', status = '', records = getAllApplications()) {
  const terms = query.toLowerCase().trim().split(/\s+/);
  return records.filter((r) => (!category || r.category === category) && (!status || r.status === status) &&
    terms.every((term) => [r.applicationNumber, r.id, r.title, CATEGORY_LABELS[r.category], r.applicantName, STATUSES[r.status]].join(' ').toLowerCase().includes(term)));
}
export function createRequest({ prefix, title, fields, portal, status = 'submitted', formId }) {
  const db = read(), number = db.lastNumber + 1;
  const rec = normalize({ id: 'BOL-' + prefix + '-' + number, title, fields, portal, status, formId }, number, new Date().toISOString());
  write({ lastNumber: number, records: [rec, ...db.records] });
  return rec;
}
export const createApplication = createRequest;
export function updateRequest(id, patch) {
  const db = read(), key = String(id).toUpperCase().replace(/\s/g, '');
  const existing = db.records.find((r) => r.id === key || r.applicationNumber === key);
  if (!existing) return null;
  const now = new Date().toISOString(), status = patch.status ? statusOf(patch.status) : existing.status;
  const fields = patch.fields ? maskFields(patch.fields) : existing.fields;
  const remarks = patch.remarks === undefined ? existing.remarks : mask(patch.remarks);
  const history = status !== existing.status || remarks !== existing.remarks
    ? [...existing.statusHistory, { status, timestamp: now, ...(remarks ? { remarks } : {}) }] : existing.statusHistory;
  const updated = { ...existing, status, fields, applicantName: fields.name || '', remarks, statusHistory: history, updatedAt: now };
  write({ ...db, records: db.records.map((r) => r.id === existing.id ? updated : r) });
  return updated;
}
export const setStatus = (id, status, remarks) => Object.hasOwn(DEMO_STATUSES, status) ? updateRequest(id, { status, remarks }) : null;
export const updateApplicationStatus = setStatus;
export function clearAllDemoData() {
  const { lastNumber } = read();
  // Keep an initialized, empty store and its watermark. Removing the store would re-seed it.
  const empty = { records: [], lastNumber };
  if (!write(empty)) return false;
  try {
    for (const key of [LEGACY_REQUESTS_KEY, LEGACY_RECORDS_KEY, RECOVERY_KEY]) localStorage.removeItem(key);
    if (readJson(BACKUP_KEY)?.records?.length) localStorage.removeItem(BACKUP_KEY);
  } catch {
    storageNotice = 'Could not remove all saved demo recovery data.';
    return false;
  }
  storageNotice = '';
  return true;
}
export function clearApplicationsCreatedOn(day = new Date()) {
  const db = read(), date = day.toDateString();
  const removed = db.records.filter((record) => !record.seed && new Date(record.createdAt).toDateString() === date);
  if (!removed.length) return removed;
  const ids = new Set(removed.map((record) => record.id));
  write({ ...db, records: db.records.filter((record) => !ids.has(record.id)) });
  return removed;
}
export const summaryText = (r) => ['BolSeva demo assistance request (NOT an official government submission)', 'Application number: ' + r.applicationNumber, 'Reference: ' + r.id, r.title, STATUSES[r.status], ...Object.entries(r.fields).map(([k, v]) => k + ': ' + v)].join('\n');
