import { hasSensitive, redactTranscript } from './apps.js';
import { JOBS } from './catalog.js';
import { SCHEMES } from './data.js';
import { begin, classifyPolice, DOCS, fillSuggestedFields, isEmergency, missingFormFields } from './forms.js';
import { clean, parseIncome } from './nlu.js';

export const AI_PATH = '/api/assist';
export const AI_FIELDS = {
  name: 'text', age: 'number', address: 'text', state: 'text', district: 'text',
  annualIncome: 'number', qualification: 'text', preferredPost: 'text',
  class10Percentage: 'number', class12Percentage: 'number', graduationPercentage: 'number',
};
export const AI_SERVICES = {
  'svc:menu': 'browse government documents',
  'scheme:menu': 'browse government schemes',
  scheme_screen: 'check possible benefit schemes',
  job_search: 'check government job options',
};
for (const [id, doc] of Object.entries(DOCS)) {
  AI_SERVICES['doc:menu:' + id] = 'information or options for ' + doc.title;
  AI_SERVICES[id === 'income' ? 'income_certificate' : 'doc_' + id + '_new'] = 'start a new ' + doc.title;
}
for (const [id, scheme] of Object.entries(SCHEMES)) {
  AI_SERVICES['scheme:info:' + id] = 'learn about ' + scheme.name;
  AI_SERVICES['scheme_' + id] = 'start an application for ' + scheme.name;
}
for (const job of JOBS) {
  AI_SERVICES['job:info:' + job.id] = 'learn about ' + job.title;
  AI_SERVICES[job.id === 'upsc_cse' ? job.id : 'job_' + job.id] = 'start an application for ' + job.title;
}

export function maySendToAi(text) {
  return typeof text === 'string' && text.trim().length >= 3 && text.length <= 800
    && !hasSensitive(text) && redactTranscript(text) === text
    && !/[\w.+-]+@[\w.-]+\.\w+|\bBOL-(?:DOC|SVC|JOB|SCH|CMP)-\d+|\b(?:passport|phone|bank account|aadhaar|pan)\s*(?:number|no\.?)\b/i.test(text)
    && !/(?<!\p{Nd})[0-9०-९]{10}(?!\p{Nd})|(?:मोबाइल|फोन|खाता|आधार|पैन)\s*(?:नंबर|नम्बर|संख्या)/u.test(text)
    && !classifyPolice(text) && !isEmergency(text)
    && !/\b(?:complaint|fir|stole|snatched|violence|abuse|threatened|hit me)\b|शिकायत|छीन/iu.test(text);
}

export function aiRequest(previous, local, input) {
  if (input.cmd || previous.flow || previous.statusChange || !maySendToAi(input.text)) return null;
  const text = input.text.trim();
  const form = local.state.form;
  if (!previous.form && local.unknown) return { text, service: null, fields: Object.keys(AI_FIELDS) };
  if (previous.form && previous.form.stage !== 'collect') return null;
  if (!form || !Object.hasOwn(AI_SERVICES, form.id)) return null;
  const fields = missingFormFields(form).filter((key) => Object.hasOwn(AI_FIELDS, key));
  if (!fields.length || /^(?:yes|no|नहीं|हाँ|cancel|repeat|confirm|stop)[.!?]?$/iu.test(text)) return null;
  const words = text.split(/\s+/u).length;
  const opened = !previous.form || previous.form.id !== form.id;
  const progressed = fields.length < missingFormFields(previous.form).length;
  if ((opened && words < 12) || (progressed && words < 8)) return null;
  return { text, service: form.id, fields };
}

function suggestions(reply, request) {
  const text = clean(request.text);
  const fields = Object.create(null);
  for (const item of Array.isArray(reply.fields) ? reply.fields : []) {
    if (!item || !request.fields.includes(item.field) || typeof item.value !== 'string' || typeof item.quote !== 'string') continue;
    const quote = clean(item.quote);
    const value = item.value.trim();
    if (!quote || !(' ' + text + ' ').includes(' ' + quote + ' ') || !value || value.length > 120 || hasSensitive(value) || redactTranscript(value) !== value) continue;
    if (AI_FIELDS[item.field] === 'number') {
      if (!/^\d+(?:\.\d+)?$/.test(value) || /(?:^|[\s:])[-−]\s*[0-9०-९]/u.test(item.quote)) continue;
      const number = Number(value);
      const direct = item.quote.match(/[0-9०-९]+(?:\.[0-9०-९]+)?/gu);
      const matches = direct?.length === 1 && Number(direct[0].replace(/[०-९]/g, (digit) => '०१२३४५६७८९'.indexOf(digit))) === number;
      if ((item.field !== 'annualIncome' && matches) || parseIncome(item.quote) === number) fields[item.field] = number;
    } else if ((' ' + quote + ' ').includes(' ' + clean(value) + ' ')) {
      fields[item.field] = value;
    }
  }
  return fields;
}

export function applyAiReply(local, request, reply, l) {
  if (!reply || reply.certainty !== 'clear') return local;
  const initial = !request.service && Object.hasOwn(AI_SERVICES, reply.service)
    ? begin(reply.service, request.text, l) : null;
  const form = initial ? initial.form : local.state.form;
  const result = fillSuggestedFields(form, suggestions(reply, request), l) || initial;
  if (!result) return local;
  return {
    state: { ...local.state, form: result.form, meta: { last: result.msgs, unk: 0 } },
    msgs: result.msgs,
    expects: !!result.form,
  };
}
