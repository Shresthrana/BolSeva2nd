// Local request store. Holds only NON-sensitive demo data; identity numbers are refused and phone numbers masked.
const KEY = 'bolseva.requests.v1';
export const STATUSES = { draft: 'Draft', awaiting: 'Awaiting information', review: 'Ready for review', confirmed_local: 'Confirmed locally', ready_official: 'Ready for official submission', cancelled: 'Cancelled' };
const read = () => { try { return JSON.parse(localStorage.getItem(KEY) || '[]'); } catch { return []; } };
const write = (a) => { try { localStorage.setItem(KEY, JSON.stringify(a)); } catch { /* storage unavailable */ } };
export const hasSensitive = (t = '') => /\b\d{4}\s?\d{4}\s?\d{4}\b/.test(t) || /\b[A-Za-z]{5}\d{4}[A-Za-z]\b/.test(t) || /\botp\b[^a-z]{0,10}\d{4,8}/i.test(t);
export const stripSensitive = (t = '') => t.replace(/\b\d{4}\s?\d{4}\s?\d{4}\b/g, ' ').replace(/\b[A-Za-z]{5}\d{4}[A-Za-z]\b/g, ' ');
const mask = (v) => (typeof v === 'string' ? v.replace(/\b[6-9]\d{9}\b/g, (m) => 'XXXXXXXX' + m.slice(-2)) : v);
export const listRequests = () => read();
export function createRequest({ prefix, title, fields, portal, status = 'confirmed_local', formId }) {
  const all = read();
  const n = Math.max(1000, ...all.map((r) => parseInt(r.id.split('-')[2], 10) || 0)) + 1;   // one running counter: BOL-DOC-1001, BOL-JOB-1002 ...
  const rec = { formId, id: `BOL-${prefix}-${n}`, title, status, portal, fields: Object.fromEntries(Object.entries(fields).map(([k, v]) => [k, mask(v)])), createdAt: new Date().toISOString(), note: 'BolSeva assistance ID — not an official government application number.' };
  write([rec, ...all]); return rec;
}
export const updateRequest = (id, patch) => write(read().map((r) => (r.id === id ? { ...r, ...patch, fields: patch.fields ? Object.fromEntries(Object.entries(patch.fields).map(([k, v]) => [k, mask(v)])) : r.fields } : r)));
export const setStatus = (id, status) => write(read().map((r) => (r.id === id ? { ...r, status } : r)));
export const clearRequests = () => write([]);
export const findRequest = (id) => read().find((r) => r.id === String(id).toUpperCase()) || null;
export const summaryText = (r) => `BolSeva assistance request (NOT an official government submission)\nID: ${r.id}\nService: ${r.title}\nStatus: ${STATUSES[r.status]}\n${Object.entries(r.fields).map(([k, v]) => `${k}: ${v}`).join('\n')}\nOfficial portal: ${r.portal}\n`;
