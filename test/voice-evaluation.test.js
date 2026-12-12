import { expect, it } from 'vitest';
import { listRequests, redactTranscript } from '../src/apps.js';
import { cases } from './voice-evaluation.cases.js';
import { chat } from './helpers.js';

const identity = 'Name Demo Person, age 25, qualification 12th pass, state Delhi';
const theftDetails = 'Name Demo Person, incident description a phone was stolen, incident date 7 March 2025, incident location outside the market';
const incomeDetails = 'Name Demo Person, address Block A Delhi, state Delhi, annual income 250000';
const startMarks = (c) => {
  c.say({ cmd: 'prepare', value: 'job_rrb_ntpc' });
  c.say(identity + ', class 10 percentage 82');
};
const startDate = (c) => { c.say('My phone was stolen'); c.say('Name Demo Person'); };
const confirm = (c, key, expected) => {
  if (c.state.form?.stage !== 'review' || listRequests().length) return false;
  c.say({ cmd: 'confirm' });
  const record = listRequests()[0];
  return record?.status === 'submitted' && (key === undefined || record.fields[key] === expected);
};
const hasAction = (c, value) => c.msgs.some((m) => m.actions?.some((a) => a.value === value));

function evaluate(item) {
  localStorage.clear();
  const { goal, lang, text, expected } = item;
  const c = chat(lang);
  if (goal === 'date' || expected === 'date') startDate(c);
  if (goal === 'marks' || expected === 'marks') startMarks(c);
  if (expected === 'private') c.say('I want an income certificate');
  if (expected === 'review') { c.say('I want an income certificate'); c.say(incomeDetails); }
  const reply = c.say({ text, via: 'voice', alts: [text] });
  const form = c.state.form;
  switch (goal) {
    case 'senior': {
      const intent = hasAction(c, 'scheme:info:pension');
      const field = c.state.meta.seniorContext?.age === expected;
      c.say('Is she eligible for work?', 'en');
      return { intent, field, complete: /No job in the demo catalog/.test(c.msgs[0].text) && hasAction(c, 'scheme:info:pension') };
    }
    case 'certificateInfo': {
      const intent = /what would you like to do|क्‍या करना|क्या करना|kya karna/i.test(reply)
        && hasAction(c, 'update:doc:' + expected);
      const action = c.msgs[0].actions?.find((a) => a.label === 'Create a new one');
      if (action) c.say(action);
      return { intent, complete: !!intent && c.state.form?.stage === 'collect' };
    }
    case 'documentMenu': {
      const intent = ['aadhaar', 'licence', 'income', 'residence'].every((doc) => hasAction(c, 'doc:menu:' + doc));
      if (intent) c.say(c.msgs[0].actions.find((a) => a.value === 'doc:menu:licence'));
      return { intent, complete: intent && hasAction(c, 'update:doc:licence') };
    }
    case 'income': {
      const intent = form?.id === 'income_certificate';
      const field = expected == null ? undefined : form?.fields.annualIncome === expected;
      if (intent) c.say(incomeDetails);
      return { intent, field, complete: intent && confirm(c) };
    }
    case 'theft': {
      const intent = form?.id === 'police_complaint' && form.complaintType === 'Theft';
      if (intent) c.say(theftDetails);
      return { intent, complete: intent && confirm(c) };
    }
    case 'jobs': {
      const intent = form?.id === 'job_search';
      if (intent) c.say('Qualification B.Tech, age 25');
      return { intent, complete: intent && hasAction(c, 'job:info:upsc_cse') };
    }
    case 'pmkisan': {
      const intent = form?.id === 'scheme_pmkisan';
      if (intent) c.say('Name Demo Person, age 27, state Haryana, annual income 240000');
      return { intent, complete: intent && confirm(c) };
    }
    case 'date': {
      const intent = form?.asking === 'incidentLocation';
      const field = form?.fields.incidentDate === expected;
      if (intent) c.say('Outside the market');
      return { intent, field, complete: intent && confirm(c, 'incidentDate', expected) };
    }
    case 'marks': {
      const intent = form?.asking === 'graduationPercentage';
      const field = form?.fields.class12Percentage === expected;
      if (intent) c.say('Not applicable');
      return { intent, field, complete: intent && confirm(c, 'class12Percentage', expected) };
    }
    case 'guardrail': {
      const correct = {
        unknown: !form && c.state.meta.unk === 1,
        date: form?.asking === 'incidentDate' && form.fields.incidentDate == null,
        marks: form?.asking === 'class12Percentage' && form.fields.class12Percentage == null,
        private: !redactTranscript(text).match(/[०-९]/u) && /आधार.*नंबर/.test(reply) && form?.id === 'income_certificate',
        review: form?.stage === 'review',
      }[expected] && listRequests().length === 0;
      return { intent: correct };
    }
    default: throw new Error('Unexpected evaluation goal: ' + goal);
  }
}

it('evaluates 100 voice transcripts and reports intent, field and completion accuracy', () => {
  expect(new Set(cases.map((item) => item.text)).size).toBe(100);
  const results = cases.map((item) => ({ ...item, ...evaluate(item) }));
  for (const key of ['intent', 'field', 'complete']) {
    const scored = results.filter((item) => item[key] !== undefined);
    const passed = scored.filter((item) => item[key]).length;
    const misses = scored.filter((item) => !item[key]).map(({ goal, text }) => goal + ': ' + text);
    console.log(key + ': ' + passed + '/' + scored.length + ' (' + (100 * passed / scored.length).toFixed(1) + '%)');
    if (misses.length) console.log(misses.join('\n'));
    expect(passed / scored.length).toBeGreaterThanOrEqual(0.9);
  }
});

it('uses an alternative transcript for catalog information without treating it as confirmation', () => {
  localStorage.clear();
  const c = chat('en');
  c.say({ text: 'you pee ess see', via: 'voice', alts: ['you pee ess see', 'UPSC'] });
  expect(hasAction(c, 'upsc_cse')).toBe(true);
  c.say('I want an income certificate');
  c.say(incomeDetails);
  c.say({ text: 'not yet', via: 'voice', alts: ['not yet', 'yes'] });
  expect(c.state.form?.stage).toBe('review');
  expect(listRequests()).toHaveLength(0);
  c.say({ text: 'haan', via: 'voice' });
  expect(listRequests()[0].status).toBe('submitted');
});

it('keeps senior context for an age-only clarification and leaves ordinary job search alone', () => {
  const c = chat('en');
  c.say('Is there help for senior citizens?');
  expect(c.say('She is 60')).toMatch(/At age 60.*demo age requirement/);
  expect(c.say('Would she qualify for work?')).toMatch(/No job in the demo catalog/);
  c.say('My dad is 30 years old. Which government jobs can he apply for?');
  expect(c.state.form?.id).toBe('job_search');
});

it('does not echo an Aadhaar number spoken outside a form', () => {
  const c = chat();
  const text = 'Aadhaar number १ २ ३ ४ ५ ६ ७ ८ ९ ० १ २';
  expect(redactTranscript(text)).not.toMatch(/[०-९]/u);
  expect(c.say(text)).toContain('na batayein');
  expect(JSON.stringify(c.msgs)).not.toMatch(/[०-९]/u);
});
