import { describe, it, expect, beforeEach } from 'vitest';
import { chat } from './helpers.js';
import { extract, route, SERVICES, PORTALS } from '../src/forms.js';
import { createRequest, listRequests, setStatus } from '../src/apps.js';
beforeEach(() => localStorage.clear());

it.each(['यह सही नहीं है', 'यह सही है, पर अभी कन्फ़र्म मत करो', 'Yes, but do not confirm yet', "It's correct, but don't submit yet"])('keeps an application in review when the user says %s', (text) => {
  const c = chat('hi');
  c.say({ cmd: 'prepare', value: 'scheme_pension' });
  c.say('नाम सुष्मिता उम्र 60 राज्य कर्नाटक सालाना आमदनी 1 लाख');
  c.say({ text, via: 'voice' });
  expect(c.state.form?.stage).toBe('review');
  expect(listRequests()).toHaveLength(0);
});

it.each(["it's correct", 'it’s correct', 'it is correct'])('confirms the application once when the user says %s', (text) => {
  const c = chat('en');
  c.say({ cmd: 'prepare', value: 'scheme_pension' });
  c.say('Name Demo Person, age 75, state Karnataka, annual income 1 lakh');
  expect(c.state.form?.stage).toBe('review');
  c.say({ text, via: 'voice' });
  expect(listRequests()[0].fields.name).toBe('Demo Person');
  c.say({ text, via: 'voice' });
  expect(listRequests()).toHaveLength(1);
});

describe('multi-field extraction from one sentence', () => {
  it('keeps the English tens and units together in spoken ages', () => {
    expect(extract('I am sixty five years old').age).toBe(65);
    expect(extract('Age: sixty-five').age).toBe(65);
  });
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
  it('collects only missing info, requires confirmation, creates BOL-DOC id', () => {
    const c = chat(); expect(c.say('Mujhe Aadhaar card mein address change karwana hai')).toMatch(/ek saath bol sakte hain: Naam, Naya pata/);
    expect(c.say('Mera naam Rahul Sharma hai aur naya address Sector 15, Gurgaon, Haryana hai')).toMatch(/Is this|sahi hai/i);
    expect(c.msgs[0].card.rows.map((r) => r.value)).toEqual(['Rahul Sharma', 'Sector 15, Gurgaon, Haryana']);
    expect(listRequests().length).toBe(0);                       // nothing is created before explicit confirmation
    expect(c.say({ cmd: 'confirm' })).toMatch(/BOL-DOC-1001/); expect(c.say('x')).not.toMatch(/BOL-DOC-1002/);
    expect(listRequests()[0].note).toMatch(/not an official/);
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
    expect(c.say({ cmd: 'prepare', value: 'upsc_cse' })).toContain('नाम, उम्र, योग्यता, राज्य, कक्षा 10 का प्रतिशत, कक्षा 12 का प्रतिशत, ग्रेजुएशन (स्नातक) का प्रतिशत');
    c.say('मेरा नाम श्रेष्ठ है मेरी उम्र 23 साल है मेरी qualification BTech CSE है मेरा address Karnataka, Bangalore है दसवीं में 87 प्रतिशत बारहवीं का प्रतिशत ९०.५ और स्नातक का प्रतिशत 82.25');
    expect(c.msgs[0].card.rows.map((row) => row.value)).toEqual(['श्रेष्ठ', 23, 'B.Tech Computer Science', 'Karnataka', '87%', '90.5%', '82.25%', '']);
  });
  it('extracts name/age/qualification/state, screens eligibility, creates BOL-JOB id', () => {
    const c = chat(); expect(c.say('Mujhe UPSC ki government jobs ke baare mein batao')).toMatch(/SAMPLE information/);
    c.say(c.msgs[0].actions.find((action) => action.label === 'आवेदन'));
    c.say('Mera naam Rahul Sharma hai, age 23 hai, qualification B.Tech Computer Science hai, Haryana se hoon aur IAS ke liye apply karna chahta hoon, Class 10 percentage 85, Class 12 percentage 91, graduation percentage 79');
    const card = c.msgs[0].card; expect(card.rows.map((r) => r.value)).toEqual(['Rahul Sharma', 23, 'B.Tech Computer Science', 'Haryana', '85%', '91%', '79%', '']); expect(card.note).toMatch(/demo criteria se milti hain/);
    expect(c.say({ cmd: 'confirm' })).toMatch(/BOL-JOB-1001/); expect(c.say('x')).not.toMatch(/submitted/i);
  });
  it('shows and speaks each mismatch when reviewing an application', () => {
    const c = chat('hi');
    c.say('यूपीएससी के लिए आवेदन करना है मेरा नाम रवि कुमार है मेरी उम्र 50 साल है मेरी योग्यता 12th pass है राज्य बिहार, 10th percentage 77, 12th percentage 82, graduation percentage लागू नहीं');
    const { card, speak } = c.msgs[0];
    expect(card.note).toMatch(/उम्र \(50 साल\).*21–32 साल/);
    expect(card.note).toMatch(/योग्यता \(12th pass\).*स्नातक/);
    expect(speak).toContain(card.note);
  });
  it('asks for missing percentages, retries an invalid score and saves a spoken correction', () => {
    const c = chat('en');
    c.say({ cmd: 'prepare', value: 'job_rrb_ntpc' });
    expect(c.say('Name Alex, age 23, qualification 12th pass, state Delhi, class 10 88%')).toMatch(/class 12 percentage/);
    expect(c.say('105 percent')).toMatch(/class 12 percentage/);
    expect(c.say('91.5 percent')).toMatch(/graduation percentage/);
    c.say('not applicable');
    expect(c.state.form?.stage).toBe('review');
    c.say('change 10th percentage to 90');
    c.say({ cmd: 'confirm' });
    expect(listRequests()[0].fields).toMatchObject({ class10Percentage: 90, class12Percentage: 91.5, graduationPercentage: 'Not applicable' });
  });
  it.each([
    'मेरे अंक है 70%', 'मेरे को 70 अंक मिले हैं', 'मेरे को ७० प्रतिशत मिले हैं',
    'मुझे 70 marks मिले हैं', 'मेरे प्रतिशत अंक हैं 70', 'My marks are 70', 'I got 70 marks',
  ])('accepts %s while asking for Class 12 marks', (text) => {
    const c = chat('hi');
    c.say({ cmd: 'prepare', value: 'job_rrb_ntpc' });
    c.say('Name Alex, age 23, qualification 12th pass, state Delhi, class 10 88%');
    c.say({ text, via: 'voice' });
    expect(c.state.form.fields.class12Percentage).toBe(70);
    expect(c.state.form.asking).toBe('graduationPercentage');
  });
  it('accepts marks in a batch and asks again for an incomplete or ambiguous score', () => {
    const c = chat('hi');
    c.say({ cmd: 'prepare', value: 'job_rrb_ntpc' });
    c.say('Name Alex, age 23, qualification 12th pass, state Delhi, class 10 marks 88.5, कक्षा 12 में मेरे को 70 अंक मिले हैं');
    expect(c.state.form.fields).toMatchObject({ class10Percentage: 88.5, class12Percentage: 70 });
    for (const text of ['प्रतिशत', 'I got 105 marks', '70 out of 80']) {
      c.say({ text, via: 'voice' });
      expect(c.state.form.asking).toBe('graduationPercentage');
      expect(c.state.form.fields.graduationPercentage).toBeUndefined();
    }
  });
  it.each([
    'स्नातक के प्रतिशत अंक ७८.५', 'ग्रेजुएशन मार्क्स परसेंटेज है 78.5',
    'स्नातक के प्राप्तांक 78.5', 'ग्रैजुएशन में मुझे 78.5 फ़ीसदी प्राप्त हुए',
    'ग्रेज्यूएशन पर्सेंटेज 78.5', 'स्नातक अंक का प्रतिशत 78.5', 'graduation percentage 78.5',
  ])('captures %s and shows the graduation score in Hindi at review', (text) => {
    const c = chat('hi');
    c.say({ cmd: 'prepare', value: 'job_sbi' });
    c.say('नाम अमन उम्र 25 योग्यता B.Tech राज्य बिहार कक्षा 10 अंक 87 कक्षा 12 प्रतिशत 91');
    expect(c.state.form?.asking).toBe('graduationPercentage');
    c.say({ text, via: 'voice' });
    expect(c.state.form?.fields.graduationPercentage).toBe(78.5);
    expect(c.msgs[0].card?.rows).toContainEqual({ key: 'graduationPercentage', label: 'ग्रेजुएशन (स्नातक) का प्रतिशत', value: '78.5%' });
  });
  it.each(['Graduation', 'ग्रेजुएशन', 'स्नातक'])('treats %s as the same graduate qualification for job eligibility', (qualification) => {
    const c = chat('hi');
    c.say('सरकारी नौकरी चाहिए');
    expect(extract(`मेरी योग्यता ${qualification} है`).qualification).toBe('Graduate');
    c.say({ text: `मेरी योग्यता ${qualification} है उम्र 25 साल`, via: 'voice' });
    expect(c.msgs[0].actions?.map((action) => action.value)).toContain('job:info:upsc_cse');
  });
  it('lets a previously saved job application be edited without requiring new fields', () => {
    const rec = createRequest({ prefix: 'JOB', title: 'UPSC', formId: 'upsc_cse', fields: { name: 'Alex', age: 24, qualification: 'Graduate', state: 'Delhi' } });
    const c = chat('en');
    c.say({ cmd: 'update_request', value: rec.id });
    c.say('name');
    c.say('Alex Sharma');
    c.say({ cmd: 'confirm' });
    expect(listRequests()[0].fields.name).toBe('Alex Sharma');
  });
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
