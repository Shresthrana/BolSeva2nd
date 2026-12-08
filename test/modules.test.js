import { describe, it, expect, beforeEach } from 'vitest';
import { chat } from './helpers.js';
import { searchCatalog } from '../src/forms.js';
import { listRequests, summaryText } from '../src/apps.js';
beforeEach(() => localStorage.clear());

describe('remaining scheme and application workflows', () => {
  it.each(['pmkisan', 'pension', 'sukanya', 'awas'])('prepares a %s application, then confirms and tracks it', (id) => {
    const c = chat('en');
    c.say({ cmd: 'prepare', value: 'scheme:info:' + id });
    expect(c.msgs[0].text).toMatch(/Benefit.*[\s\S]*Documents/);
    c.say({ cmd: 'prepare', value: 'scheme_' + id });
    c.say('My name is Demo Person, age 65, state Haryana, income 2 lakh');
    expect(c.state.form.stage).toBe('review');
    c.say({ cmd: 'confirm' });
    const record = listRequests()[0];
    expect(record).toMatchObject({ category: 'government_schemes', applicationNumber: '1001', status: 'submitted' });
    expect(c.say('Check application status 1001')).toMatch(/has been submitted/);
  });
  it('continues an unfinished application and preserves its reference when confirmed', () => {
    const c = chat();
    c.say('income certificate banwana hai'); c.say('Mera naam Sunita Devi hai');
    c.say({ cmd: 'start', kind: 'status' });
    const [draft] = listRequests();
    expect(draft).toMatchObject({ status: 'awaiting', applicantName: 'Sunita Devi' });
    c.say({ cmd: 'resume_request', value: draft.id });
    c.say('mera pata Sector 5 Hisar Haryana hai, meri aamdani 2 lakh hai');
    c.say({ cmd: 'confirm' });
    const [submitted] = listRequests();
    expect(submitted).toMatchObject({ id: draft.id, status: 'submitted', applicantName: 'Sunita Devi' });
    expect(summaryText(submitted)).toContain('NOT an official government submission');
  });
  it('matches supported catalogue entries through universal search', () => {
    expect(searchCatalog('aadhaar').map((r) => r.type)).toContain('Document');
    expect(searchCatalog('railway').map((r) => r.type)).toContain('Job');
    expect(searchCatalog('pension').map((r) => r.type)).toContain('Scheme');
  });
});
