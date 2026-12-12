import { describe, it, expect, beforeEach } from 'vitest';
import { chat } from './helpers.js';
import { route, DOCS } from '../src/forms.js';
import { listRequests } from '../src/apps.js';
beforeEach(() => localStorage.clear());
const labels = (c) => c.msgs[0].actions.map((a) => a.label);

describe('"adhar card update" (the reported bug) and other loose phrasings', () => {
  it.each(['adhar card update', 'Aadhaar card update karna hai', 'आधार कार्ड अपडेट', 'aadhar mein kuch badalna hai', 'Aadhaar'])('%s -> options menu', (q) => {
    expect(route(q)).toBe('doc:menu:aadhaar'); const c = chat(); expect(c.say(q)).toMatch(/Aadhaar card/); expect(labels(c)).toEqual(['Check status', 'Create a new one', 'Update']);
  });
  it('Hindi mode answers in Devanagari', () => { const c = chat('hi'); expect(c.say('आधार कार्ड अपडेट', 'hi')).toMatch(/आप क्या करना चाहते हैं/); });
});
describe('document availability', () => {
  it.each(['PAN card', 'voter ID', 'passport', 'caste certificate', 'birth certificate', 'ration card', 'EWS certificate'])('does not route %s', (q) => expect(route(q)).toBeNull());
  it.each([['Driving licence renewal', 'doc_licence_renewal'], ['domicile certificate documents', 'doc:info:residence:docs'], ['Income certificate correction', 'doc_income_correction']])('%s', (q, id) => expect(route(q)).toBe(id));
  it('shows only relevant options', () => { expect(DOCS.licence.actions).toContain('renewal'); expect(DOCS.licence.actions).not.toContain('update_mobile'); });
});
describe('new document applications by voice', () => {
  it.each([
    ['ड्राइविंग लाइसेंस में रजिस्ट्री कराना चाहता हूँ', 'doc_licence_new'],
    ['आधार कार्ड की registry कराना चाहता हूँ', 'doc_aadhaar_new'],
    ['आय प्रमाण पत्र register कराना चाहता हूँ', 'income_certificate'],
    ['निवास प्रमाण पत्र का रजिस्ट्रेशन करना है', 'doc_residence_new'],
    ['पीएम आवास योजना की रजिस्ट्री कराना चाहता हूँ', 'scheme_awas'],
    ['एसबीआई बैंक में रजिस्ट्री कराना चाहता हूँ', 'job_sbi'],
  ])('starts the named application for %s', (text, id) => {
    const c = chat('hi');
    c.say({ text, via: 'voice' });
    expect(c.state.form?.id).toBe(id);
  });
  it('keeps a registration procedure question informational', () => {
    expect(route('ड्राइविंग लाइसेंस की रजिस्ट्री कैसे करें')).toBe('doc:info:licence:steps');
    expect(route('PM Kisan ke liye registration kaise karein?')).toBe('scheme:info:pmkisan');
  });
  it('opens the newly named document even when another document is displayed', () => {
    const c = chat('hi');
    c.say('आधार कार्ड');
    c.say('क्रिएट ए न्यू वन ड्राइविंग लाइसेंस');
    expect(c.state.form?.id).toBe('doc_licence_new');
  });
  it('asks which service when a new document is requested without context', () => {
    const c = chat('hi');
    expect(c.say('बनवाना चाहता हूं नया')).toBe('कौन सी सरकारी सेवा चाहिए?');
    expect(c.state.form).toBeNull();
  });
});
describe('document update by voice', () => {
  it('Aadhaar name update: collect -> review -> confirm', () => {
    const c = chat(); expect(c.say('Aadhaar mein naam change karwana hai')).toMatch(/ek saath bol sakte hain: Naam, Naya naam/);
    expect(c.say('Mera naam Rahul Sharma hai aur naya naam Rahul Kumar Sharma hai')).toMatch(/sahi hai/); expect(c.msgs[0].card.rows.map((r) => r.value)).toEqual(['Rahul Sharma', 'Rahul Kumar Sharma']);
    expect(c.say({ cmd: 'confirm' })).toMatch(/BOL-DOC-1001/); expect(listRequests()[0].title).toBe('Aadhaar card: Update name');
  });
  it('mobile update masks the number everywhere it is shown or stored', () => {
    const c = chat(); c.say('aadhaar mein mobile number update karna hai'); c.say('mera naam Rahul Sharma hai'); c.say('naya number 9876543210 hai');
    expect(JSON.stringify(c.msgs[0].card)).not.toMatch(/9876543210/); expect(JSON.stringify(c.msgs[0].card)).toMatch(/XXXXXXXX10/);
    c.say({ cmd: 'confirm' }); expect(JSON.stringify(localStorage)).not.toMatch(/9876543210/);
  });
  it('invalid date of birth is rejected and asked again', () => { const c = chat(); c.say('aadhaar mein date of birth sudharni hai'); c.say('Rahul Sharma'); expect(c.say('31/02/2090')).toMatch(/janm tithi/i); });
  it('keeps document-specific choices under Update', () => {
    const c = chat(); c.say('Aadhaar card');
    c.say(c.msgs[0].actions.find((a) => a.label === 'Update'));
    expect(labels(c)).toEqual(['Update name', 'Update address', 'Update mobile number', 'Correct date of birth']);
    expect(c.say(c.msgs[0].actions.find((a) => a.label === 'Update address'))).toMatch(/Naam, Naya pata/);
  });
  it('a different request while in a form switches cleanly', () => { const c = chat(); c.say('Aadhaar mein naam change karwana hai'); expect(c.say('Meri bike ki chori ho gayi, police complaint karni hai')).toMatch(/naam/i); expect(c.state.form.id).toBe('police_complaint'); });
  it('"naam change" is never saved as a person\'s name', () => { const c = chat(); c.say('Aadhaar mein naam change karwana hai'); expect(c.state.form.fields.name).toBeUndefined(); });
});
