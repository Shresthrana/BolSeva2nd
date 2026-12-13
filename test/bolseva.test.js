import { beforeEach, describe, expect, it } from 'vitest';
import { chat } from './helpers.js';
import { DOCS, POLICE, extractDate, route, searchCatalog } from '../src/forms.js';
import { JOBS } from '../src/catalog.js';
import { SCHEMES } from '../src/data.js';
import { findRequest, getAllApplications, getApplicationHistory, listRequests, setStatus } from '../src/apps.js';

beforeEach(() => localStorage.clear());

describe('Government Jobs eligibility feedback', () => {
  it.each([
    'सरकारी नौकरियों में रजिस्टर करना है',
    'सरकारी नौकरी में रजिस्टर्ड करना है',
    'सरकारी नौकरियां देखनी हैं',
    'सरकारी नौकरियाँ दिखाओ',
    'सरकारी भर्तियों के बारे में बताओ',
  ])('asks for the same job search details for %s', (utterance) => {
    const c = chat('hi');
    expect(c.say({ text: utterance, via: 'voice' })).toMatch(/योग्यता, उम्र/);
    expect(c.state.form?.id).toBe('job_search');
  });

  it.each([
    ['मेरी योग्यता है बीटेक, मेरा उम्र है 50 साल।', /उम्र \(50 साल\).*17–33 साल/, /आपकी योग्यता/],
    ['मेरी योग्यता आठवीं है, उम्र 25 है', /आपकी योग्यता.*12वीं पास/, /आपकी उम्र/],
    ['मेरी योग्यता आठवीं है, उम्र 50 है', /आपकी उम्र.*आपकी योग्यता.*10वीं पास/],
    ['मेरी योग्यता डिप्लोमा है, उम्र 25 है', /योग्यता \(डिप्लोमा\) की पुष्टि नहीं हो सकी/],
  ])('explains the reason for a no-match result for %s', (utterance, expected, unexpected) => {
    const c = chat('hi');
    c.say('मुझे सरकारी नौकरी चाहिए');
    const reply = c.say({ text: utterance, via: 'voice' });
    expect(reply).toMatch(expected);
    if (unexpected) expect(reply).not.toMatch(unexpected);
    expect(c.state.form).toBeNull();
  });

  it('continues to list jobs that match both age and the recognized qualification', () => {
    const c = chat('en');
    c.say('government jobs');
    c.say('qualifiCation B.Tech, age 25');
    expect(c.msgs[0].actions.map(({ value }) => value)).toContain('job:info:upsc_cse');
    expect(c.msgs[0].actions.map(({ value }) => value)).not.toContain('job:info:defence');
  });

  it('explains both exclusions from the last search and leaves both info cards accessible', () => {
    const c = chat('en');
    c.say('government jobs');
    c.say('Qualification B.Tech, age 26');
    const reply = c.say({ text: 'Why are police and defence not there in the options?', via: 'voice' });
    expect(reply).toMatch(/Police recruitment.*18–25.*26.*outside/);
    expect(reply).toMatch(/Defence recruitment.*17–23.*26.*outside/);
    expect(c.msgs[0].speak).toMatch(/18 to 25[\s\S]*17 to 23/);
    expect(c.msgs[0].actions.map((action) => action.value)).toEqual(['job:info:police', 'job:info:defence']);
    expect(listRequests()).toHaveLength(0);
  });

  it.each([
    ['hi', 'मुझे पुलिस में आवेदन करना है', 'job_police', '18–25', 25, 26],
    ['hi', 'मुझे डिफेंस के लिए अप्लाई करना है', 'job_defence', '17–23', 23, 16],
    ['en', 'I want to apply for police', 'job_police', '18–25', 18, 17],
    ['en', 'I want to apply for defence', 'job_defence', '17–23', 23, 24],
  ])('only gives age criteria at review for an out-of-range age in %s, for %s', (lang, text, formId, ageRange, validAge, invalidAge) => {
    const c = chat(lang);
    c.say('government jobs');
    c.say('qualification B.Tech, age 26');
    const response = c.say({ text, via: 'voice' });
    expect(response).not.toContain(ageRange);
    expect(c.state.form).toMatchObject({ id: formId, stage: 'collect' });
    expect(c.state.form.fields.age).toBeUndefined();
    expect(c.say(`Age ${invalidAge}`)).not.toContain(ageRange);
    c.say('Name Demo Person, qualification B.Tech, state Delhi, Class 10 percentage 82, Class 12 percentage 91, graduation percentage 78');
    expect(c.msgs[0].card.note).toContain(ageRange);
    expect(c.msgs[0].speak).toContain(ageRange.replace('–', lang === 'hi' ? ' से ' : ' to '));
    c.say(`Change age to ${validAge}`);
    expect(c.msgs[0].card.note).toBe('');
    expect(c.msgs[0].speak).not.toContain(ageRange.replace('–', lang === 'hi' ? ' से ' : ' to '));
  });

  it('offers a choice when asked to apply for both recruitments', () => {
    const c = chat('en');
    expect(c.say('I want to apply for police and defence')).toContain('Choose a recruitment');
    expect(c.state.form).toBeNull();
    expect(c.msgs[0].actions.map((action) => action.value)).toEqual(['job_police', 'job_defence']);
    c.say(c.msgs[0].actions[1]);
    expect(c.state.form?.id).toBe('job_defence');
    expect(c.msgs[0].text).not.toContain('17–23');
  });
});

describe('scheme eligibility occupation replies', () => {
  it('ends the screenshot flow with an occupation-based no-match result', () => {
    const c = chat('hi');
    c.say({ cmd: 'start', kind: 'discover' });
    expect(say(c, 'व्यवसाय है किस मेरी उम्र है 25 और मैं मर्द हूं')).toMatch(/आप क्या काम करते हैं/);
    expect(c.state.form.fields).toMatchObject({ age: 25, gender: 'male' });
    expect(say(c, 'मैं एक बिजनेसमैन हूं')).toMatch(/डेमो सूची में आपके व्यवसाय के आधार पर कोई योजना नहीं मिली/);
    expect(c.state.form).toBeNull();
    expect(c.msgs[0].actions[0].value).toBe('scheme:menu');
  });

  it.each(['I am a software engineer', 'शिक्षक', 'पेशा सॉफ्टवेयर इंजीनियर मेरी उम्र 25 है'])('ends screening after an unlisted occupation: %s', (answer) => {
    const c = chat('hi');
    c.say({ cmd: 'start', kind: 'discover' });
    expect(say(c, answer)).toMatch(/आपके व्यवसाय के आधार पर कोई योजना नहीं मिली/);
    expect(c.state.form).toBeNull();
  });

  it('recognizes business in a one-shot scheme question and still evaluates supported farmer details', () => {
    const c = chat('hi');
    expect(say(c, 'मैं एक व्यापारी हूं मेरे लिए कौन सी योजना है')).toMatch(/आपके व्यवसाय के आधार पर कोई योजना नहीं मिली/);
    const farmer = say(c, 'मैं किसान हूं मेरी उम्र 25 साल है मैं मर्द हूं मेरी जमीन है मेरे लिए कौन सी योजना है');
    expect(farmer).toMatch(/PM-KISAN: may be eligible/);
  });
});

describe('scheme application follow-ups', () => {
  it.each(['से आवेदन की तैयारी', 'आवेदन की तैयारी करें', 'I want to apply'])('continues housing scheme after a short apply request: %s', (utterance) => {
    const c = chat('hi');
    c.say('पीएम आवास योजना');
    expect(say(c, utterance)).toMatch(/पीएम आवास योजना \(ग्रामीण\) का आवेदन/);
    expect(c.state.form.id).toBe('scheme_awas');
  });
  it('uses the most recently displayed scheme and leaves explicitly named requests in control', () => {
    const c = chat('hi');
    c.say('पीएम आवास योजना');
    c.say('वृद्धावस्था पेंशन');
    expect(say(c, 'इस योजना में आवेदन करना है')).toMatch(/वृद्धावस्था पेंशन का आवेदन/);
    expect(c.state.form.id).toBe('scheme_pension');
    c.say({ cmd: 'cancel' });
    c.say('पीएम आवास योजना');
    c.say('मुझे सुकन्या योजना में आवेदन करना है');
    expect(c.state.form.id).toBe('scheme_sukanya');
  });

  it('asks the user to choose a scheme if no scheme has been displayed', () => {
    const c = chat('hi');
    expect(say(c, 'मुझे सरकारी योजना में आवेदन करना है')).toBe('सरकारी योजना चुनिए।');
    expect(c.msgs[0].actions.every((action) => action.value.startsWith('scheme:info:'))).toBe(true);
  });
});
const income = 'Mujhe income certificate banwana hai. Mera naam Rahul Sharma hai, meri age 23 saal hai, main Gurgaon Haryana mein rehta hoon, mera district Gurgaon hai aur meri annual family income teen lakh rupaye hai.';
const upsc = 'Mujhe UPSC Civil Services ke liye apply karna hai. Mera naam Rahul Sharma hai, meri age 23 saal hai, maine B.Tech Computer Science kiya hai, main Haryana se hoon aur IAS officer banna chahta hoon. Class 10 percentage 85, Class 12 percentage 90, graduation percentage 78.';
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
    const create = c.msgs[0].actions.some(({ value }) => value?.startsWith('update:job:')) ? 'आवेदन' : 'Create a new one';
    expect(c.msgs[0].actions.map(({ label }) => label)).toEqual(['Check status', create, 'Update']);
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
  it.each(JOBS)('provides guidance and the three service actions for $title', (job) => {
    const c = chat('en');
    expect(c.say({ cmd: 'prepare', value: 'job:info:' + job.id })).toMatch(/Posts.*[\s\S]*Selection.*[\s\S]*Documents.*[\s\S]*SAMPLE/);
    expect(c.msgs[0].actions.map(({ label }) => label)).toEqual(['Check status', 'आवेदन', 'Update']);
  });
  it.each(['रजिस्टर', 'रजिस्ट्रेशन', 'पंजीकरण'])('starts a named job application with %s', (word) => {
    const c = chat('hi');
    c.say(`मुझे एसबीआई बैंक में ${word} करना है`);
    expect(c.state.form?.id).toBe('job_sbi');
  });
});

describe('three-action service menus', () => {
  const menus = [
    ...Object.keys(DOCS).map((id) => `doc:menu:${id}`),
    ...JOBS.map((job) => `job:info:${job.id}`),
    ...Object.keys(SCHEMES).map((id) => `scheme:info:${id}`),
    ...POLICE.map((category) => `complaint:${category.id}`),
  ];
  const choose = (c, label) => c.say(c.msgs[0].actions.find((action) => action.label === label));
  it.each(menus)('only offers status, create and update in %s', (id) => {
    const c = chat('en');
    c.say({ cmd: 'prepare', value: id });
    const create = id.startsWith('job:') ? 'आवेदन' : 'Create a new one';
    expect(c.msgs[0].actions.map(({ label }) => label)).toEqual(['Check status', create, 'Update']);
    choose(c, create);
    expect(c.state.form.stage).toBe('collect');
    expect(c.state.form.asking).toBe('name');
  });

  it('checks status and updates only the selected saved scheme without issuing a new number', () => {
    const c = chat('en');
    const unrelated = createIncome();
    const menu = () => c.say({ cmd: 'prepare', value: 'scheme:info:awas' });
    menu();
    choose(c, 'Create a new one');
    c.say('My name is Demo Person, age 45, state Haryana, income 2 lakh');
    c.say({ cmd: 'confirm' });
    const { id, applicationNumber } = c.msgs[0].card.rec;
    expect(choose(c, 'Check status')).toContain('has been submitted');
    menu();
    choose(c, 'Update');
    expect(c.msgs[0].actions.map((action) => action.value)).toEqual([id]);
    c.say(c.msgs[0].actions[0]);
    choose(c, 'Name');
    c.say('My name is Updated Person');
    c.say({ cmd: 'confirm' });
    expect(findRequest(id)).toMatchObject({ applicantName: 'Updated Person', applicationNumber });
    expect(findRequest(unrelated.id).applicantName).toBe('Rahul Sharma');
    expect(listRequests()).toHaveLength(2);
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
    expect(c.state.form.complaintType).toBe('Attack');
    expect(c.state.form.fields).toEqual({ name: 'Rahul Sharma', incidentDate: extractDate('kal'), incidentLocation: 'market ke paas', incidentDescription: incident });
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
