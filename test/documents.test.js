import { describe, it, expect, beforeEach } from 'vitest';
import { chat } from './helpers.js';
import { route, DOCS, PORTALS } from '../src/forms.js';
import { listRequests } from '../src/apps.js';
beforeEach(() => localStorage.clear());
const labels = (c) => c.msgs[0].actions.map((a) => a.label);

describe('"adhar card update" (the reported bug) and other loose phrasings', () => {
  it.each(['adhar card update', 'Aadhaar card update karna hai', 'आधार कार्ड अपडेट', 'aadhar mein kuch badalna hai', 'Aadhaar'])('%s -> options menu', (q) => {
    expect(route(q)).toBe('doc:menu:aadhaar'); const c = chat(); expect(c.say(q)).toMatch(/Aadhaar card/); expect(labels(c)).toEqual(expect.arrayContaining(['Update name', 'Update address', 'Update mobile number', 'Correct date of birth']));
  });
  it('Hindi mode answers in Devanagari', () => { const c = chat('hi'); expect(c.say('आधार कार्ड अपडेट', 'hi')).toMatch(/आप क्या करना चाहते हैं/); });
});
describe('document availability', () => {
  it.each(['PAN card', 'voter ID', 'passport', 'caste certificate', 'birth certificate', 'ration card', 'EWS certificate'])('does not route %s', (q) => expect(route(q)).toBeNull());
  it.each([['Driving licence renewal', 'doc_licence_renewal'], ['domicile certificate documents', 'doc:info:residence:docs'], ['Income certificate correction', 'doc_income_correction']])('%s', (q, id) => expect(route(q)).toBe(id));
  it('shows only relevant options', () => { expect(DOCS.licence.actions).toContain('renewal'); expect(DOCS.licence.actions).not.toContain('update_mobile'); });
});
describe('document update by voice', () => {
  it('Aadhaar name update: choice -> collect -> review -> confirm', () => {
    const c = chat(); expect(c.say('Aadhaar mein naam change karwana hai')).toMatch(/official procedure/); expect(c.say('Application prepare karo')).toMatch(/ek saath bol sakte hain: Naam, Naya naam/);
    expect(c.say('Mera naam Rahul Sharma hai aur naya naam Rahul Kumar Sharma hai')).toMatch(/sahi hai/); expect(c.msgs[0].card.rows.map((r) => r.value)).toEqual(['Rahul Sharma', 'Rahul Kumar Sharma']);
    expect(c.say({ cmd: 'confirm' })).toMatch(/BOL-DOC-1001/); expect(listRequests()[0].title).toBe('Aadhaar card: Update name');
  });
  it('mobile update masks the number everywhere it is shown or stored', () => {
    const c = chat(); c.say('aadhaar mein mobile number update karna hai'); c.say({ cmd: 'prepare' }); c.say('mera naam Rahul Sharma hai'); c.say('naya number 9876543210 hai');
    expect(JSON.stringify(c.msgs[0].card)).not.toMatch(/9876543210/); expect(JSON.stringify(c.msgs[0].card)).toMatch(/XXXXXXXX10/);
    c.say({ cmd: 'confirm' }); expect(JSON.stringify(localStorage)).not.toMatch(/9876543210/);
  });
  it('invalid date of birth is rejected and asked again', () => { const c = chat(); c.say('aadhaar mein date of birth sudharni hai'); c.say({ cmd: 'prepare' }); c.say('Rahul Sharma'); expect(c.say('31/02/2090')).toMatch(/janm tithi/i); });
  it('choosing "official procedure" gives the portal and creates nothing', () => { const c = chat(); c.say('aadhaar mein address change karna hai'); c.say({ cmd: 'official' }); expect(c.msgs[0].actions[0].value).toBe(PORTALS.uidai); expect(listRequests().length).toBe(0); });
  it('menu buttons start the chosen action or answer directly', () => {
    const c = chat(); c.say('adhar card update'); const btn = c.msgs[0].actions.find((a) => a.label === 'Required documents'); expect(c.say({ cmd: 'prepare', value: btn.value })).toMatch(/Required documents for Aadhaar/);
    c.say('adhar card update'); const b2 = c.msgs[0].actions.find((a) => a.label === 'Update address'); expect(c.say({ cmd: 'prepare', value: b2.value })).toMatch(/official procedure/);
  });
  it('a different request while in a form switches cleanly', () => { const c = chat(); c.say('Aadhaar mein naam change karwana hai'); c.say({ cmd: 'prepare' }); expect(c.say('Meri bike ki chori ho gayi, police complaint karni hai')).toMatch(/naam/i); expect(c.state.form.id).toBe('police_complaint'); });
  it('"naam change" is never saved as a person\'s name', () => { const c = chat(); c.say('Aadhaar mein naam change karwana hai'); c.say({ cmd: 'prepare' }); expect(c.state.form.fields.name).toBeUndefined(); });
});
