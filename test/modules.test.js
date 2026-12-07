import { describe, it, expect, beforeEach } from 'vitest';
import { chat } from './helpers.js';
import { route, searchCatalog, SERVICES } from '../src/forms.js';
import { JOBS, SERVICE_DIR, SCHEME_EXTRA, searchJobs, RULES } from '../src/catalog.js';
import { listRequests, findRequest, summaryText } from '../src/apps.js';
beforeEach(() => localStorage.clear());
const vals = (c) => c.msgs[0].card.rows.map((r) => r.value);

describe('government jobs directory', () => {
  it('covers every required recruitment category with an https official site', () => {
    expect(JOBS.length).toBeGreaterThanOrEqual(19);
    for (const j of JOBS) { expect(j.portal).toMatch(/^https:\/\//); expect(j.deadline).toMatch(/not verified/); expect(j.fee).toMatch(/not verified/); expect(SERVICES[j.id === 'upsc_cse' ? 'upsc_cse' : 'job_' + j.id]).toBeTruthy(); }
  });
  it.each([['SSC CGL ke baare mein batao', 'job:info:ssc_cgl'], ['Railway group D ke liye apply karna hai', 'job_rrb_groupd'], ['IBPS bank po', 'job:info:ibps'], ['CDS exam kya hai', 'job:info:upsc_cds'], ['NDA ke liye apply', 'job_upsc_nda'], ['Agniveer bharti', 'job:info:defence'], ['CTET teacher job', 'job:info:teaching'], ['SSC ki exams', 'job:menu:ssc'], ['railway jobs', 'job:menu:railway'], ['Mujhe sarkari naukri chahiye', 'job_search'], ['मुझे सरकारी नौकरी चाहिए', 'job_search']])('%s', (q, id) => expect(route(q)).toBe(id));
  it('UPSC overview explains CSE, CDS and NDA, with no invented vacancies', () => { const c = chat(); const r = c.say('Mujhe UPSC ki government jobs ke baare mein batao'); expect(r).toMatch(/CSE.*CDS.*NDA/); expect(r).toMatch(/Live vacancy/); });
  it('job details show posts, eligibility, selection, documents and mark data as sample', () => { const c = chat(); const r = c.say('SSC CGL ke baare mein batao'); for (const w of ['Posts', 'Eligibility', 'Selection', 'Pattern', 'Documents', 'Deadline: See the official', 'SAMPLE']) expect(r).toContain(w); });
  it('voice job search: asks qualification and age, then recommends only suitable categories', () => {
    const c = chat(); expect(c.say('Mujhe sarkari naukri chahiye')).toMatch(/Yogyata|qualification/i); expect(c.say('12th pass hoon')).toMatch(/umar/i);
    const r = c.say('19 saal'); expect(r).toMatch(/sample jaankari/); const labels = c.msgs[0].actions.map((a) => a.label).join('|'); expect(labels).toMatch(/SSC CHSL/); expect(labels).not.toMatch(/SSC CGL/);
  });
  it('searchJobs filters by qualification and age', () => { expect(searchJobs({ qualLevel: 1, age: 20 }).every((j) => j.minQual <= 1)).toBe(true); expect(searchJobs({ qualLevel: 3, age: 40 }).map((j) => j.id)).not.toContain('upsc_cse'); });
  it('apply by voice: Railway Group D draft with eligibility note', () => { const c = chat(); c.say('Railway group D ke liye apply karna hai Mera naam Amit Kumar hai age 20 hai 10th pass hai Bihar se hoon'); expect(c.msgs[0].card.note).toMatch(/look consistent/); });
  it('never claims an official job submission', () => { const c = chat(); c.say('SBI ke liye apply karna hai Mera naam Rahul Sharma hai age 25 hai B.Tech hai Haryana se hoon'); const r = c.say({ cmd: 'confirm' }); expect(r).toMatch(/BOL-JOB-/); expect(r).toMatch(/official sarkari application number nahi/i); expect(r).not.toMatch(/successfully submitted|has been submitted to/i); });
});
describe('government services directory', () => {
  it('has every required service family', () => { for (const k of ['income_certificate', 'land_records', 'scholarship', 'healthcare', 'agriculture', 'electricity_water', 'municipal', 'employment', 'labour_registration', 'business_registration', 'pension_services', 'property_services']) expect(SERVICE_DIR.some((d) => d.id === k)).toBe(true); for (const d of SERVICE_DIR) expect(d.portal).toMatch(/^https:\/\/[\w.]*(gov\.in|nic\.in)\//); });
  it.each([['scholarship ke baare mein batao', 'svc:info:scholarship'], ['e-shram labour registration', 'svc:info:labour_registration'], ['Udyam business registration karna hai', 'svc_business_registration'], ['jamabandi land record dekhna hai', 'svc:info:land_records'], ['nagar nigam property tax', 'svc:info:municipal']])('%s', (q, id) => expect(route(q)).toBe(id));
  it('service info has description, eligibility, documents, steps, apply/official/track buttons', () => { const c = chat(); const r = c.say('scholarship ke baare mein batao'); for (const w of ['Eligibility', 'Documents', 'Steps', 'state']) expect(r).toContain(w); expect(c.msgs[0].actions.map((a) => a.cmd)).toEqual(['prepare', 'link', 'track']); });
  it('apply by voice creates a BOL-SVC request; track button starts status lookup', () => {
    const c = chat(); c.say('Udyam business registration karna hai'); c.say('Mera naam Sunita Devi hai'); c.say('Sector 5 Hisar Haryana mein rehti hoon'); expect(vals(c)).toEqual(['Sunita Devi', 'Sector 5 Hisar', 'Haryana']);
    expect(c.say({ cmd: 'confirm' })).toMatch(/BOL-SVC-1001/); expect(c.say({ cmd: 'track' })).toMatch(/reference number/); expect(c.say('BOL-SVC-1001')).toMatch(/BOL-SVC-1001/);
  });
  it('income certificate: spec example fills name, address, state, income and asks only for the rest', () => {
    const c = chat(); c.say('Mujhe income certificate banwana hai'); const r = c.say('Mera naam Rahul Sharma hai, main Sector 15 Gurgaon mein rehta hoon aur meri family income 3 lakh rupaye saal ki hai');
    expect(vals(c)).toEqual(['Rahul Sharma', 'Sector 15 Gurgaon', 'Haryana', 'Rs. 3,00,000']); expect(c.msgs[0].card.note).toMatch(/taken from the city/); expect(r).toMatch(/sahi hai/);
  });
});
describe('welfare schemes: screening and application', () => {
  it('has the required extra schemes', () => { for (const k of ['mgnrega', 'vishwakarma', 'nsp', 'widowpension', 'disabilitypension']) expect(SCHEME_EXTRA[k].portal).toMatch(/^https:\/\/[\w.]*(gov\.in|nic\.in)\//); });
  it('"Main farmer hoon aur schemes ke baare mein batao" asks relevant eligibility questions and finds agriculture schemes', () => {
    const c = chat(); expect(c.say('Main farmer hoon aur mujhe government ki schemes ke baare mein batao')).toMatch(/umar/i);
    expect(c.say('45 saal')).toMatch(/purush|mahila/i); expect(c.say('purush')).toMatch(/zameen/i); const r = c.say('haan hai');
    expect(r).toMatch(/PM-KISAN: may be eligible/); expect(r).toMatch(/PRELIMINARY/); expect(r).toMatch(/cannot guarantee/); expect(r).not.toMatch(/Old Age Pension/);
  });
  it('a landless farmer is told PM-KISAN is unlikely', () => { const c = chat(); c.say('Main kisan hoon, schemes batao'); c.say('45 saal'); c.say('purush'); const r = c.say('nahi, zameen nahi hai'); expect(r).not.toMatch(/PM-KISAN: may be eligible/); });
  it('senior woman gets pension and household schemes; student gets scholarships', () => {
    expect(RULES.pension({ age: 65 }).ok).toBe(true); expect(RULES.pension({ age: 40 }).ok).toBe(false); expect(RULES.nsp({ occupation: 'student' }).ok).toBe(true); expect(RULES.sukanya({ gender: 'female', age: 8 }).ok).toBe(true); expect(RULES.vishwakarma({ occupation: 'artisan', age: 30 }).ok).toBe(true);
    const c = chat(); c.say('I am a student, tell me about schemes'); c.say('19'); const r = c.say('female'); expect(r).toMatch(/National Scholarship Portal/);
  });
  it('scheme info routes: MGNREGA, PM Vishwakarma, widow pension', () => { expect(route('MGNREGA ke baare mein batao')).toBe('scheme:info:mgnrega'); expect(route('PM Vishwakarma yojana apply')).toBe('scheme_vishwakarma'); expect(route('widow pension kaise milegi')).toBe('scheme:info:widowpension'); });
  it('prepare an application by voice -> BOL-SCH id with preliminary wording', () => {
    const c = chat(); c.say('PM Kisan ke liye application taiyaar karo'); c.say('Mera naam Ramesh Kumar hai, 45 saal'); c.say('Haryana'); c.say('2 lakh'); expect(vals(c)).toEqual(['Ramesh Kumar', 45, 'Haryana', 'Rs. 2,00,000']);
    const r = c.say({ cmd: 'confirm' }); expect(r).toMatch(/BOL-SCH-1001/); expect(r).toMatch(/Eligibility is decided by the authorities/);
  });
  it('registration steps for an existing scheme now offer voice application and eligibility check', () => { const c = chat(); c.say('PM Kisan ke liye registration kaise karein?'); expect(c.msgs[0].actions.map((a) => a.value)).toEqual(['scheme_pmkisan', 'screen:pmkisan']); });
  it('grievances (corruption / pension delay) become a local draft, not an official submission', () => { const c = chat(); c.say('Mujhe bhrashtachar ki shikayat karni hai'); c.say('Rahul Sharma'); c.say('Hisar tehsil office'); expect(c.msgs[0].card.note).toMatch(/not an official/); expect(c.say({ cmd: 'confirm' })).toMatch(/BOL-CMP-1001/); expect(listRequests()[0].portal).toBe('https://pgportal.gov.in/'); });
});
describe('drafts, editing and dashboard data', () => {
  it('leaving an unfinished form saves an "Awaiting information" draft that can be continued', () => {
    const c = chat(); c.say('Udyam business registration karna hai'); c.say('Mera naam Sunita Devi hai'); c.say({ cmd: 'start', kind: 'status' });
    const d = listRequests()[0]; expect(d).toMatchObject({ status: 'awaiting', formId: 'svc_business_registration' }); expect(d.fields.name).toBe('Sunita Devi');
    expect(c.say({ cmd: 'resume_request', value: d.id })).toMatch(/Sunita Devi/); c.say('Sector 5 Hisar Haryana mein rehti hoon'); expect(c.say({ cmd: 'confirm' })).toMatch(new RegExp(d.id)); expect(listRequests().length).toBe(1); expect(findRequest(d.id).status).toBe('confirmed_local');
  });
  it('download summary labels the request as non-official; cancel keeps nothing new', () => {
    const c = chat(); c.say('Udyam registration karna hai'); c.say('Sunita Devi'); c.say('Sector 5 Hisar Haryana mein rehti hoon'); c.say({ cmd: 'confirm' });
    expect(summaryText(listRequests()[0])).toMatch(/NOT an official government submission/); const n = listRequests().length; c.say('Udyam registration karna hai'); c.say('cancel'); expect(listRequests().length).toBe(n);
  });
  it('a greeting or "can you hear me" inside a form is answered and the question is asked again', () => { const c = chat(); c.say('Udyam business registration karna hai'); const r = c.say('Can you hear me?', 'en'); expect(r).toMatch(/I can hear you/); expect(c.state.form.fields.name).toBeUndefined(); });
  it('ID numbers are refused in every form', () => { const c = chat(); c.say('Udyam registration karna hai'); expect(c.say('1234 5678 9012')).toMatch(/na batayein/); expect(JSON.stringify(c.state)).not.toMatch(/123456789012|1234 5678/); });
});
describe('universal search', () => {
  it('finds documents, jobs, services and schemes', () => { expect(searchCatalog('aadhaar')[0].value).toBe('doc:menu:aadhaar'); expect(searchCatalog('upsc').some((x) => x.type === 'Job')).toBe(true); expect(searchCatalog('scholar').some((x) => x.type === 'Service')).toBe(true); expect(searchCatalog('mgnrega')[0].type).toBe('Scheme'); expect(searchCatalog('zzzz')).toEqual([]); });
});
