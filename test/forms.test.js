import { describe, it, expect, beforeEach } from 'vitest';
import { chat } from './helpers.js';
import { extract, route, SERVICES, PORTALS } from '../src/forms.js';
import { listRequests, setStatus } from '../src/apps.js';
beforeEach(() => localStorage.clear());

describe('multi-field extraction from one sentence', () => {
  it('Hinglish sentence with spoken numbers', () => {
    expect(extract('Mera naam Rahul Sharma hai, meri age teis saal hai, main Gurgaon Haryana mein rehta hoon, meri annual income teen lakh hai aur mujhe income certificate banwana hai')).toMatchObject({ name: 'Rahul Sharma', age: 23, city: 'Gurgaon', state: 'Haryana', annualIncome: 300000 });
  });
  it('Devanagari sentence', () => { expect(extract('मेरा नाम रमेश कुमार है, मेरी उम्र 30 साल है और मेरी आमदनी दो लाख है')).toMatchObject({ name: 'रमेश कुमार', age: 30, annualIncome: 200000 }); });
  it('does not guess missing data', () => { const e = extract('mujhe income certificate banwana hai'); expect(e.name).toBeUndefined(); expect(e.annualIncome).toBeUndefined(); });
});
describe('routing', () => {
  it.each([['Mujhe Aadhaar card mein address change karwana hai', 'aadhaar_address'], ['आधार में पता बदलवाना है', 'aadhaar_address'], ['UPSC Civil Services ke liye apply karna hai', 'upsc_cse'], ['Mujhe UPSC ki government jobs ke baare mein batao', 'job:info:upsc_cse'], ['Mera naam Rahul Sharma hai, income 3 lakh hai, mujhe income certificate banwana hai', 'income_certificate']])('%s', (q, id) => expect(route(q)).toBe(id));
  it('plain income certificate request opens the schema-driven income form', () => expect(route('Mujhe income certificate banwana hai')).toBe('income_certificate'));
});
describe('Aadhaar address update (assistance only)', () => {
  it('asks official-vs-prepare, collects only missing info, requires confirmation, creates BOL-DOC id', () => {
    const c = chat(); expect(c.say('Mujhe Aadhaar card mein address change karwana hai')).toMatch(/official procedure/);
    expect(c.msgs[0].actions.map((a) => a.cmd)).toEqual(['prepare', 'official']);
    expect(c.say('Application prepare karo')).toMatch(/ek saath bol sakte hain: Naam, Naya pata/);
    expect(c.say('Mera naam Rahul Sharma hai aur naya address Sector 15, Gurgaon, Haryana hai')).toMatch(/Is this|sahi hai/i);
    expect(c.msgs[0].card.rows.map((r) => r.value)).toEqual(['Rahul Sharma', 'Sector 15, Gurgaon, Haryana']);
    expect(listRequests().length).toBe(0);                       // nothing is created before explicit confirmation
    expect(c.say({ cmd: 'confirm' })).toMatch(/BOL-DOC-1001/); expect(c.say('x')).not.toMatch(/BOL-DOC-1002/);
    expect(listRequests()[0].note).toMatch(/not an official/);
  });
  it('official procedure option gives the UIDAI link and creates nothing', () => {
    const c = chat(); c.say('Aadhaar mein address change karwana hai'); c.say({ cmd: 'official' });
    expect(c.msgs[0].actions[0].value).toBe(PORTALS.uidai); expect(listRequests().length).toBe(0);
  });
});
describe('income certificate by voice', () => {
  it.each(['। ', ' '])('accepts a Hindi batch reply with separator %j and asks only for income', (separator) => {
    const c = chat('hi');
    expect(c.say('मुझे इनकम सर्टिफिकेट बनवाना है')).toContain('नाम, पता, राज्य, सालाना आमदनी');
    const transcript = ['मेरा नाम श्रेष्ठ है', 'मेरी उम्र 23 साल है', 'मेरी qualification BTech CSE है', 'मेरा address Karnataka, Bangalore है'].join(separator);
    expect(c.say({ text: transcript, via: 'voice' })).toBe('आपकी सालाना पारिवारिक आमदनी कितनी है?');
    expect(c.state.form.fields).toMatchObject({ name: 'श्रेष्ठ', address: 'Karnataka, Bangalore', state: 'Karnataka' });
    c.say('तीन लाख');
    expect(c.msgs[0].card.rows.map((row) => row.value)).toEqual(['श्रेष्ठ', 23, 'Karnataka, Bangalore', '', 'Karnataka', 'Rs. 3,00,000']);
  });
  it('keeps a missing name blank when the reply starts with a different field', () => {
    const c = chat('hi');
    c.say('मुझे इनकम सर्टिफिकेट बनवाना है');
    expect(c.say('मेरा पता Bangalore है और मेरी सालाना आमदनी तीन लाख है')).toBe('आपका नाम क्या है?');
    expect(c.state.form.fields.name).toBeUndefined();
  });
  it('fills 3 fields from one sentence and asks only for the rest', () => {
    const c = chat(); const r = c.say('Mera naam Rahul Sharma hai, main Sector 15 Gurgaon mein rehta hoon aur meri family income 3 lakh rupaye saal ki hai mujhe income certificate banwana hai');
    expect(r).toMatch(/sahi hai/); expect(c.msgs[0].card.note).toMatch(/taken from the city/);   // state inferred from Gurgaon is flagged for the user to check
    expect(c.msgs[0].card.rows.map((x) => x.value)).toEqual(['Rahul Sharma', '', 'Sector 15 Gurgaon', '', 'Haryana', 'Rs. 3,00,000']);
    expect(c.say({ cmd: 'confirm' })).toMatch(/BOL-SVC-1001/);
  });
});
describe('corrections, undo, cancel', () => {
  it('keeps the reference and demo status when saving a correction to an existing application', () => {
    const c = chat('hi');
    c.say('मुझे इनकम सर्टिफिकेट बनवाना है');
    c.say('मेरा नाम अमन है मेरा पता Bangalore है मेरी आमदनी तीन लाख है');
    c.say({ cmd: 'confirm' });
    const [{ id }] = listRequests();
    setStatus(id, 'approved');
    c.say({ cmd: 'resume_request', value: id });
    c.say({ cmd: 'editfield', value: 'name' });
    c.say({ via: 'voice', text: 'श्रेष्ठ' });
    c.say({ cmd: 'confirm' });
    const records = listRequests();
    expect(records).toHaveLength(1);
    expect(records[0]).toMatchObject({ id, status: 'approved', fields: { name: 'श्रेष्ठ', address: 'Bangalore', state: 'Karnataka', annualIncome: 300000 } });
  });
  it.each(['doc_aadhaar_new', 'doc_licence_new'])('corrects a name by voice on %s and keeps the other details', (id) => {
    const c = chat('hi');
    c.say({ cmd: 'prepare', value: id });
    c.say({ cmd: 'prepare' });
    c.say('मेरा नाम अमन है मेरी उम्र 23 साल है मेरा पता Karnataka, Bangalore है');
    expect(c.say({ via: 'voice', text: 'मेरा नाम गलत है, नाम बदलो' })).toBe('आपका नाम क्या है?');
    expect(c.state.form.fields.name).toBe('अमन');
    c.say({ via: 'voice', text: 'मेरा नाम श्रेष्ठ है' });
    expect(c.msgs[0].card.rows.map((row) => row.value)).toEqual(['श्रेष्ठ', 23, 'Karnataka, Bangalore', 'Karnataka']);
    c.say({ cmd: 'confirm' });
    expect(listRequests()[0].fields.name).toBe('श्रेष्ठ');
  });
  const start = () => { const c = chat(); c.say('Aadhaar address change'); c.say({ cmd: 'prepare' }); c.say('Mera naam Rahul Sharma hai aur naya address Sector 15 Gurgaon Haryana hai'); return c; };
  it('"naam change karo" updates only the name', () => { const c = start(); c.say('Mera naam change karo'); c.say('Amit Verma'); expect(c.msgs[0].card.rows.map((r) => r.value)).toEqual(['Amit Verma', 'Sector 15 Gurgaon Haryana']); });
  it('income "3 lakh nahi, 4 lakh hai"', () => {
    const c = chat(); c.say('Mera naam Rahul Sharma hai, main Sector 15 Gurgaon Haryana mein rehta hoon, meri income 3 lakh hai, income certificate banwana hai');
    c.say('Income 3 lakh nahi, 4 lakh hai'); expect(c.msgs[0].card.rows.pop().value).toBe('Rs. 4,00,000');
  });
  it('"pichla answer hata do" removes the last field; cancel saves nothing', () => {
    const c = start(); c.say('pichla answer hata do'); expect(c.state.form.fields.newAddress).toBeNull(); c.say('cancel karo'); expect(c.state.form).toBeNull(); expect(listRequests().length).toBe(0);
  });
});
describe('UPSC application preparation', () => {
  it('fills age and qualification from a mixed Hindi and English reply', () => {
    const c = chat('hi');
    expect(c.say({ cmd: 'prepare', value: 'upsc_cse' })).toContain('नाम, उम्र, योग्यता, राज्य');
    c.say('मेरा नाम श्रेष्ठ है मेरी उम्र 23 साल है मेरी qualification BTech CSE है मेरा address Karnataka, Bangalore है');
    expect(c.msgs[0].card.rows.map((row) => row.value)).toEqual(['श्रेष्ठ', 23, 'B.Tech Computer Science', 'Karnataka', '']);
  });
  it('extracts name/age/qualification/state, screens eligibility, creates BOL-JOB id', () => {
    const c = chat(); expect(c.say('Mujhe UPSC ki government jobs ke baare mein batao')).toMatch(/SAMPLE information/); expect(c.msgs[0].actions[0].cmd).toBe('prepare');
    c.say({ cmd: 'prepare', value: 'upsc_cse' });
    c.say('Mera naam Rahul Sharma hai, age 23 hai, qualification B.Tech Computer Science hai, Haryana se hoon aur IAS ke liye apply karna chahta hoon');
    const card = c.msgs[0].card; expect(card.rows.map((r) => r.value)).toEqual(['Rahul Sharma', 23, 'B.Tech Computer Science', 'Haryana', '']); expect(card.note).toMatch(/look consistent/);
    expect(c.say({ cmd: 'confirm' })).toMatch(/BOL-JOB-1001/); expect(c.say('x')).not.toMatch(/submitted/i);
  });
  it('flags an age outside the usual range', () => { const c = chat(); c.say('UPSC ke liye apply karna hai Mera naam Ravi Kumar hai age 40 hai B.Tech hai Bihar se hoon'); expect(c.msgs[0].card.note).toMatch(/may not meet/); });
});
describe('privacy', () => {
  it('refuses Aadhaar/PAN/OTP digits and never stores them', () => {
    const c = chat(); c.say('Aadhaar address change'); c.say({ cmd: 'prepare' });
    expect(c.say('mera aadhaar 1234 5678 9012 hai')).toMatch(/na batayein/); expect(JSON.stringify(c.state)).not.toMatch(/123456789012|1234 5678/);
    c.say('Mera naam Rahul Sharma hai aur naya address Sector 15 Gurgaon hai, phone 9876543210'); c.say({ cmd: 'confirm' });
    expect(JSON.stringify(localStorage)).not.toMatch(/1234 ?5678|9876543210/);
  });
  it('official links are https government domains; no API key needed', () => { for (const u of Object.values(PORTALS)) expect(u).toMatch(/^https:\/\/[\w.]*(gov\.in|nic\.in)\//); expect(Object.keys(import.meta.env).filter((k) => /KEY|SECRET/i.test(k))).toEqual([]); });
  it('every service has fields and a portal', () => { for (const s of Object.values(SERVICES)) { expect(s.fields.length).toBeGreaterThan(1); expect(s.portal).toMatch(/^https:/); } });
});
describe('tracking', () => {
  it('a created BOL id can be looked up through the status flow', () => {
    const c = chat(); c.say('Aadhaar address change'); c.say({ cmd: 'prepare' }); c.say('Mera naam Rahul Sharma hai aur naya address Sector 15 Gurgaon hai'); c.say({ cmd: 'confirm' });
    expect(c.say('BOL-DOC-1001 ka status')).toMatch(/submit ho chuki hai/);
  });
});
