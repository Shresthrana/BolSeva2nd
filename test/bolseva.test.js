import { beforeEach, describe, expect, it } from 'vitest';
import { chat } from './helpers.js';
import { DOCS, POLICE, extractDate, route, searchCatalog } from '../src/forms.js';
import { JOBS } from '../src/catalog.js';
import { SCHEMES } from '../src/data.js';
import { findRequest, getAllApplications, getApplicationHistory, listRequests, setStatus } from '../src/apps.js';

beforeEach(() => localStorage.clear());
const income = 'Mujhe income certificate banwana hai. Mera naam Rahul Sharma hai, meri age 23 saal hai, main Gurgaon Haryana mein rehta hoon, mera district Gurgaon hai aur meri annual family income teen lakh rupaye hai.';
const upsc = 'Mujhe UPSC Civil Services ke liye apply karna hai. Mera naam Rahul Sharma hai, meri age 23 saal hai, maine B.Tech Computer Science kiya hai, main Haryana se hoon aur IAS officer banna chahta hoon.';
const incident = 'Mera naam Rahul Sharma hai, main Sector 15 Gurgaon mein rehta hoon. Kal shaam 7 baje market ke paas do logon ne mere upar attack kiya. Unhone mujhe dhamki di aur mere saath maarpeet ki. Mera ek dost bhi wahan maujood tha. Mujhe police complaint register karani hai.';
const say = (c, text, admin = false) => c.say({ text, via: 'voice', admin });
function createIncome() {
  const c = chat();
  say(c, income);
  expect(c.msgs[0].card.type).toBe('form-review');
  c.say({ cmd: 'confirm' });
  return c.msgs[0].card.rec;
}

describe('restricted catalog', () => {
  it.each([
    ['खोजना चाहिए मेरे को ओल्ड एज पेंशन', /Old Age Pension/], ['Old Age Pension', /Old Age Pension/],
    ['पी एम किसान', /PM-KISAN/], ['पी एम ए वाई', /Awas Yojana/], ['सुकन्या समृद्धि योजना', /Sukanya/],
    ['यू पी एस सी', /UPSC Civil Services/], ['एस बी आई बैंक', /SBI Bank Jobs/], ['स्टेट बैंक', /SBI Bank Jobs/],
    ['आर आर बी', /Railway Recruitment/], ['पुलिस रिक्रूटमेंट', /Police recruitment/], ['डिफेन्स', /Defence recruitment/],
  ])('opens the details directly for %s after the scheme menu', (utterance, detail) => {
    const c = chat('hi');
    c.say({ cmd: 'start', kind: 'schemes' });
    expect(say(c, utterance)).toMatch(detail);
    expect(c.msgs[0].actions.some((action) => action.cmd === 'link')).toBe(true);
  });
  it('switches to a named lookup from an open form but keeps Railway Road as an address', () => {
    const c = chat('hi');
    say(c, 'मुझे इनकम सर्टिफिकेट बनवाना है। मेरा नाम अमन है।');
    say(c, 'Railway Road Karnataka');
    expect(c.state.form.fields.address).toBe('Railway Road Karnataka');
    expect(say(c, 'खोजना चाहिए मेरे को ओल्ड एज पेंशन')).toMatch(/Old Age Pension/);
    expect(listRequests()[0].status).toBe('awaiting');
  });
  it('only lists four documents, five jobs, four schemes and four complaints', () => {
    expect(Object.keys(DOCS)).toEqual(['aadhaar', 'licence', 'residence', 'income']);
    expect(JOBS.map((job) => job.id)).toEqual(['upsc_cse', 'rrb_ntpc', 'sbi', 'police', 'defence']);
    expect(Object.keys(SCHEMES)).toEqual(['pmkisan', 'pension', 'awas', 'sukanya']);
    expect(POLICE.map((category) => category.id)).toEqual(['theft', 'harassment', 'attack', 'assault']);
    for (const q of ['passport', 'PAN card', 'voter id', 'birth certificate', 'ration card', 'SSC CGL', 'IBPS', 'Ayushman', 'Ujjwala', 'streetlight']) {
      expect(route(q)).toBeNull();
      expect(searchCatalog(q)).toEqual([]);
    }
    const c = chat();
    c.say({ cmd: 'prepare', value: 'doc_passport_new' });
    expect(c.state.form).toBeNull();
  });
  it.each(JOBS)('provides guidance, an official link and prepare/track actions for $title', (job) => {
    const c = chat('en');
    expect(c.say({ cmd: 'prepare', value: 'job:info:' + job.id })).toMatch(/Posts.*[\s\S]*Selection.*[\s\S]*Documents.*[\s\S]*SAMPLE/);
    expect(c.msgs[0].actions.map((action) => action.cmd)).toEqual(['prepare', 'link', 'track']);
  });
});

describe('one-shot application engine', () => {
  it('extracts the example income details and only saves on explicit confirmation', () => {
    const c = chat();
    say(c, income);
    expect(c.state.form.fields).toMatchObject({ name: 'Rahul Sharma', age: 23, address: 'Gurgaon', district: 'Gurgaon', state: 'Haryana', annualIncome: 300000 });
    expect(listRequests()).toHaveLength(0);
    c.say({ cmd: 'confirm' });
    expect(c.msgs[0].speak).toContain('1 0 0 1');
    expect(findRequest('1001')).toMatchObject({ status: 'submitted', applicantName: 'Rahul Sharma' });
    c.say({ cmd: 'confirm' });
    expect(listRequests()).toHaveLength(1);
  });
  it('asks only for income when all other required information is present', () => {
    const c = chat('hi');
    expect(say(c, 'मुझे इनकम सर्टिफिकेट बनवाना है। मेरा नाम श्रेष्ठ है। मेरा पता Karnataka, Bangalore है।')).toBe('आपकी सालाना पारिवारिक आमदनी कितनी है?');
    say(c, 'तीन लाख');
    expect(c.state.form.stage).toBe('review');
    say(c, 'नाम बदलो');
    say(c, 'मेरा नाम अमन है');
    expect(c.state.form.fields).toMatchObject({ name: 'अमन', annualIncome: 300000 });
  });
  it('fills the preferred post and generates distinct sequential numbers across categories', () => {
    expect(createIncome().applicationNumber).toBe('1001');
    const c = chat();
    say(c, upsc);
    expect(c.state.form.fields).toMatchObject({ name: 'Rahul Sharma', age: 23, qualification: 'B.Tech Computer Science', state: 'Haryana', preferredPost: 'IAS' });
    c.say({ cmd: 'confirm' });
    expect(c.msgs[0].card.rec.applicationNumber).toBe('1002');
    expect(findRequest('1002').category).toBe('government_jobs');
  });
  it('clarifies attack versus assault, retains facts and then generates a complaint number', () => {
    const c = chat('en');
    say(c, incident);
    expect(c.msgs[0].actions.map((a) => a.label)).toEqual(['Attack', 'Assault']);
    expect(c.msgs[0].card.type).toBe('emergency');
    say(c, 'Attack');
    c.say({ cmd: 'safe' });
    expect(c.state.form.stage).toBe('review');
    expect(c.state.form.fields).toMatchObject({ name: 'Rahul Sharma', address: 'Sector 15 Gurgaon', complaintCategory: 'Attack', incidentDate: extractDate('kal'), incidentTime: 'shaam 7 baje', incidentLocation: 'market ke paas', persons: 'do logon', witness: 'Mera ek dost bhi wahan maujood tha', incidentDescription: incident });
    c.say({ cmd: 'confirm' });
    expect(c.msgs[0].card.rec).toMatchObject({ category: 'complaints', status: 'submitted' });
  });
});

describe('persistent status and authorization', () => {
  it('reads the same latest record through numeric, spoken and historic reference IDs', () => {
    const rec = createIncome();
    setStatus(rec.id, 'review', 'Checking documents');
    for (const q of ['Application number 1001 ka status kya hai?', 'Application ek hazaar ek ka status batao.', 'One thousand one application status', 'One zero zero one ka status batao', 'एक हजार एक नंबर वाली एप्लीकेशन का स्टेटस बताओ।', '१००१ स्टेटस']) {
      expect(say(chat('en'), q)).toContain('is under review');
    }
    setStatus('1001', 'approved');
    setStatus('1001', 'rejected');
    expect(say(chat('en'), 'What is the status of application number 1001?')).toContain('has been rejected');
    expect(findRequest(rec.id)).toMatchObject({ applicationNumber: '1001', status: 'rejected', updatedAt: expect.any(String) });
    expect(getApplicationHistory('1001').map(({ status }) => status)).toEqual(['submitted', 'review', 'approved', 'rejected']);
    expect(getApplicationHistory('1001')[1]).toMatchObject({ remarks: 'Checking documents', timestamp: expect.any(String) });
    expect(getAllApplications()).toHaveLength(4);
  });
  it('rejects voice status changes outside admin mode and requires separate confirmation in admin mode', () => {
    createIncome();
    const c = chat('en');
    const command = 'Application 1001 ko reject kar do';
    expect(say(c, command)).toMatch(/Enable Demo Admin Mode/);
    expect(findRequest('1001').status).toBe('submitted');
    expect(say(c, command, true)).toMatch(/Submitted → Rejected/);
    c.say({ cmd: 'confirm_demo_status', admin: false });
    expect(findRequest('1001').status).toBe('submitted');
    say(c, command, true);
    c.say({ cmd: 'confirm_demo_status', admin: true });
    expect(findRequest('1001').status).toBe('rejected');
  });
  it('migrates stored records without dropping supported applications or reusing numbers', () => {
    localStorage.setItem('bolseva.requests.v1', JSON.stringify([{ id: 'BOL-DOC-1024', title: 'Aadhaar card', formId: 'doc_aadhaar_new', fields: { name: 'Demo User' }, status: 'approved' }]));
    expect(findRequest('1024').status).toBe('approved');
    expect(createIncome().applicationNumber).toBe('1025');
    expect(findRequest('1024').applicantName).toBe('Demo User');
  });
  it('recovers saved status, history and the sequence when the primary copy is malformed', () => {
    createIncome();
    setStatus('1001', 'completed', 'Demo complete');
    localStorage.setItem('bolseva.applications.v3', '{incomplete');
    expect(findRequest('1001').status).toBe('completed');
    expect(getApplicationHistory('1001')).toHaveLength(2);
    expect(createIncome().applicationNumber).toBe('1002');
    expect(localStorage.getItem('bolseva.applications.v3.recovery')).toBe('{incomplete');
  });
});
