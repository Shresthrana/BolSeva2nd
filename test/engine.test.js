import { describe, it, expect, beforeEach } from 'vitest';
import { chat } from './helpers.js';
import { loadAll } from '../src/data.js';
import { listRequests } from '../src/apps.js';
beforeEach(() => localStorage.clear());

describe('Scenario A: PM-KISAN payment status', () => {
  for (const [name, utter] of [['Roman Hindi', 'Meri PM Kisan ki payment kab aayegi?'], ['Devanagari', 'मेरी पीएम किसान की पेमेंट कब आएगी?'], ['English', 'Check my PM Kisan payment status'], ['Hinglish', 'PM Kisan payment status check karo']]) {
    it(`${name}: asks reference, repeats it, confirms, shows status`, () => {
      const c = chat(); expect(c.say(utter)).toMatch(/reference number/i);
      expect(c.say('PM12345')).toMatch(/PM12345 hai\. Kya yeh sahi hai/);
      expect(c.say('Haan')).toBe('Aapki PM Kisan payment processing mein hai.');
      expect(c.msgs[0].card.rec.ref).toBe('PM12345'); expect(c.state.flow).toBeNull();
    });
  }
  it('spoken Devanagari digits and the Confirm button', () => {
    const c = chat('hi'); c.say('मेरी पीएम किसान की पेमेंट कब आएगी?', 'hi');
    expect(c.say('पी एम एक दो तीन चार पांच', 'hi')).toMatch(/PM12345 है/);
    expect(c.say({ cmd: 'confirm' }, 'hi')).toBe('आपकी पीएम किसान पेमेंट प्रोसेसिंग में है।');
  });
  it('unknown reference lets the user try again without restarting', () => {
    const c = chat(); c.say('PM Kisan status'); c.say('PM99999'); expect(c.say('haan')).toMatch(/koi record nahi mila/);
    c.say('PM12345'); expect(c.say('haan')).toMatch(/processing/);
  });
  it('typing just a reference at the start also works', () => {
    const c = chat(); expect(c.say('PEN7788')).toMatch(/PEN7788 hai/); expect(c.say('haan')).toMatch(/approve ho chuki hai/);
  });
});

describe('Scenario B: income certificate (schema-driven form)', () => {
  it('plain request asks only for what is missing, shows a review, saves BOL-SVC-1001 after confirmation', () => {
    const c = chat(); expect(c.say('Mujhe income certificate banwana hai')).toMatch(/naam kya hai/i);
    expect(c.say('mera naam Ramesh Kumar hai')).toMatch(/Ramesh Kumar/); expect(c.state.form.fields.name).toBe('Ramesh Kumar');
    c.say('main Sector 15 Karnal Haryana mein rehta hoon'); expect(c.say('do lakh')).toMatch(/sahi hai/);
    expect(c.msgs[0].card.rows.map((r) => r.value)).toEqual(['Ramesh Kumar', 'Sector 15 Karnal', 'Haryana', 'Rs. 2,00,000']); expect(loadAll().some((r) => r.ref.startsWith('BOL'))).toBe(false);
    expect(c.say({ cmd: 'confirm' })).toMatch(/BOL-SVC-1001/);
  });
  it('misheard value can be corrected by voice before saving', () => {
    const c = chat(); c.say('income certificate banwana hai'); c.say('Ramesh Kumar'); c.say('Sector 15 Karnal Haryana mein rehta hoon'); c.say('2 lakh');
    c.say('Income 2 lakh nahi, 3 lakh hai'); expect(c.msgs[0].card.rows.pop().value).toBe('Rs. 3,00,000');
    c.say('Mera naam change karo'); c.say('Suresh Kumar'); expect(c.msgs[0].card.rows[0].value).toBe('Suresh Kumar');
  });
  it('Devanagari Hindi flow replies in Devanagari', () => {
    const c = chat('hi'); expect(c.say('मुझे इनकम सर्टिफिकेट बनवाना है', 'hi')).toMatch(/आपका नाम क्या है/);
  });
  it('service chooser when the certificate type is not given (legacy flow)', () => {
    const c = chat(); expect(c.say('mujhe application karni hai apply')).toMatch(/kaun si service/); expect(c.say('residence')).toMatch(/naam kya hai/);
  });
});

describe('Scenario C: civic complaint', () => {
  it('collects city, locality, landmark, summarises, registers CMP5001', () => {
    const c = chat(); expect(c.say('Hamare area mein streetlight kharab hai')).toMatch(/city ya gaon/);
    c.say('Hisar'); c.say('haan'); c.say('Model Town'); c.say('haan'); c.say('koi nahi');
    expect(c.say('haan')).toMatch(/shikayat darj karna/); expect(c.msgs[0].card.rows.map((r) => r.value)).toEqual(['Streetlight kharab', 'Hisar', 'Model Town', 'Koi landmark nahi']);
    const r = c.say({ cmd: 'confirm' }); expect(r).toMatch(/CMP5001/); expect(r).toMatch(/Submitted/);
    expect(loadAll().find((x) => x.ref === 'CMP5001').type).toBe('complaint');
  });
  it('can be tracked afterwards by its complaint id', () => {
    const c = chat(); c.say('streetlight kharab hai'); for (const v of ['Hisar', 'Model Town', 'Shiv Mandir']) { c.say(v); c.say('haan'); } c.say({ cmd: 'confirm' });
    c.say('complaint status check karo'); c.say('CMP5001'); expect(c.say('haan')).toMatch(/shikayat.*submit ho chuki hai/);
  });
});

describe('Conversation intelligence', () => {
  it('greeting, hearing check, capabilities and help work with no workflow', () => {
    const c = chat();
    expect(c.say('Hello')).toMatch(/BolSeva/); expect(c.msgs[0].actions.length).toBe(4);
    expect(c.say('Can you hear me?', 'en')).toBe('Yes, I can hear you. How can I help?');
    expect(c.say('आपको मेरी आवाज आ रही है', 'hi')).toMatch(/मुझे आपकी आवाज़ आ रही है/);
    expect(c.say('What can you do?', 'en')).toMatch(/government schemes/); expect(c.say('Help me.', 'en')).toMatch(/When will my PM Kisan/);
    expect(c.say('thanks')).toMatch(/swagat/);
  });
  it('"can you hear me" during a reference prompt is answered, not treated as a reference', () => {
    const c = chat(); c.say('PM Kisan payment kab aayegi');
    const r = c.say('आपको मेरी आवाज आ रही है', 'hi'); expect(r).toMatch(/आवाज़ आ रही है/); expect(r).not.toMatch(/नहीं मिला/);
    expect(c.msgs[1].actions.map((a) => a.cmd)).toEqual(['resume', 'cancel']); expect(c.state.flow).toBe('status');
    expect(c.say({ cmd: 'resume' }, 'hi')).toMatch(/रेफ़रेंस नंबर/);
    expect(c.say('PM12345', 'hi')).toMatch(/PM12345/);
  });
  it('a greeting while giving a name is not saved as the name; "yes" resumes', () => {
    const c = chat(); c.say('income certificate banwana hai'); const r = c.say('Hello'); expect(r).toMatch(/BolSeva/); expect(c.state.data.name).toBeUndefined();
    expect(c.say('haan')).toMatch(/naam kya hai/);
  });
  it('repeat, go back, start again and cancel', () => {
    const c = chat(); c.say('streetlight kharab hai'); c.say('Hisar'); c.say('haan'); c.say('Model Town');
    expect(c.say('repeat that', 'en')).toMatch(/locality/i);
    expect(c.say('go back', 'en')).toMatch(/locality/i); expect(c.state.stage).toBe('ask');
    expect(c.say('go back', 'en')).toMatch(/city or village/i); expect(c.state.idx).toBe(0);
    expect(c.say('go back', 'en')).toMatch(/first question/);
    c.say('Hisar'); c.say('haan'); expect(c.say('start again', 'en')).toMatch(/city or village/i); expect(c.state.data.city).toBeUndefined();
    expect(c.say('cancel', 'en')).toMatch(/stopped everything/); expect(c.state.flow).toBeNull();
    expect(c.say('Cancel')).toMatch(/Theek hai/);
  });
  it('repeat with nothing said, back with nothing to go back to', () => {
    const c = chat(); expect(c.say('repeat that', 'en')).toMatch(/nothing to repeat/); expect(c.say('go back', 'en')).toMatch(/nothing to go back/);
  });
  it('switching services mid-workflow works and keeps the unfinished form as a draft', () => {
    const c = chat(); c.say('income certificate banwana hai'); c.say('Ramesh Kumar');
    const r = c.say('Hamare area mein streetlight kharab hai'); expect(r).toMatch(/city ya gaon/); expect(c.state.flow).toBe('complaint');
    expect(listRequests()[0]).toMatchObject({ status: 'awaiting', title: 'Income Certificate' });
    c.say('PM Kisan payment kab aayegi'); expect(c.state.flow).toBe('status');
    c.say('मुझे इनकम सर्टिफिकेट बनवाना है', 'hi'); expect(c.state.form.id).toBe('income_certificate');
  });
  it('service cards (start command) switch too', () => {
    const c = chat(); c.say('income certificate banwana hai'); expect(c.say({ cmd: 'start', kind: 'status' })).toMatch(/reference number/); expect(c.state.flow).toBe('status');
  });
  it('schemes: list, then detail by name (Roman, Devanagari, English)', () => {
    const c = chat(); expect(c.say('sarkari yojana batao')).toMatch(/yojanayein/); expect(c.msgs[0].card.type).toBe('schemes');
    expect(c.say('painsan ke baare mein')).toMatch(/Old Age Pension/); expect(c.say('आयुष्मान भारत', 'hi')).toMatch(/आयुष्मान भारत/); expect(c.say('Tell me about Ujjwala', 'en')).toMatch(/LPG/);
  });
  it('a name containing "Kisan" does not hijack the flow', () => {
    const c = chat(); c.say('income certificate banwana hai'); c.say('Kisan Lal'); expect(c.state.form.fields.name).toBe('Kisan Lal'); expect(c.state.form.id).toBe('income_certificate');
  });
});

describe('Error recovery', () => {
  it('unknown input explains what was heard and, the second time, offers selectable options', () => {
    const c = chat(); expect(c.say('blah blah xyz')).toMatch(/Maine suna: "blah blah xyz"/); expect(c.msgs[0].actions).toBeUndefined();
    c.say('qqq www'); expect(c.msgs[0].text).toMatch(/neeche se/i); expect(c.msgs[0].actions.length).toBe(4);
    c.say('Hello'); expect(c.say('zzz yyy')).toMatch(/Maine suna/); // counter resets after a successful turn
  });
  it('after two failed answers the assistant offers retry / type / back / cancel', () => {
    const c = chat(); c.say('PM Kisan payment status'); c.say('kuch bhi'); expect(c.msgs[0].actions).toBeUndefined();
    c.say('kuch nahi samjha'); expect(c.msgs[0].actions.map((a) => a.cmd)).toEqual(['retry', 'type', 'cancel']);
  });
  it('confirmed answers survive failures and repeated retries', () => {
    const c = chat(); c.say('streetlight kharab hai'); c.say('Hisar'); c.say('haan'); c.say('...'); c.say('???'); c.say({ cmd: 'retry' });
    expect(c.state.data.city).toBe('Hisar');
  });
  it('stray Confirm/Retry buttons with nothing pending are harmless', () => { const c = chat(); expect(c.say({ cmd: 'confirm' })).toMatch(/koi pending kaam nahi/); });
});

describe('Duplicate submission prevention', () => {
  it('confirming twice creates exactly one record', () => {
    const c = chat(); c.say('streetlight kharab hai'); for (const v of ['Hisar', 'Model Town', 'koi nahi']) { c.say(v); c.say('haan'); }
    const before = loadAll().length; c.say({ cmd: 'confirm' }); expect(loadAll().length).toBe(before + 1);
    expect(c.say({ cmd: 'confirm' })).toMatch(/pending/); expect(c.say('haan')).not.toMatch(/CMP/); expect(loadAll().length).toBe(before + 1);
  });
  it('new applications get unique, increasing BolSeva reference numbers', () => {
    const run = () => { const c = chat(); c.say('Mera naam Ram Kumar hai, main Sector 15 Hisar Haryana mein rehta hoon, meri income 1 lakh hai, income certificate banwana hai'); return c.say({ cmd: 'confirm' }); };
    expect(run()).toMatch(/BOL-SVC-1001/); expect(run()).toMatch(/BOL-SVC-1002/);
  });
});

describe('Scheme discovery and registration steps (Civic Services)', () => {
  it('"which schemes am I eligible for" asks a category, then recommends with registration buttons', () => {
    const c = chat(); expect(c.say('Which schemes am I eligible for?', 'en')).toMatch(/describes you best/);
    expect(c.msgs[0].actions.map((a) => a.value)).toEqual(['farmer', 'senior', 'woman', 'house']);
    const r = c.say('मैं किसान हूं', 'hi'); expect(r).toMatch(/पीएम-किसान/); expect(c.msgs[0].actions.map((a) => a.value)).toEqual(['pmkisan', 'ayushman']); expect(c.state.flow).toBeNull();
  });
  it('category can be chosen with the button', () => {
    const c = chat(); c.say({ cmd: 'start', kind: 'discover' }); expect(c.say({ cmd: 'choose', value: 'senior' })).toMatch(/Old Age Pension/);
  });
  it.each([
    ['PM Kisan ke liye registration kaise karein?', 'hl', /PM-KISAN ke liye registration:\n1\./],
    ['How do I register for PM Kisan', 'en', /How to register for PM-KISAN:/],
    ['पीएम किसान में रजिस्ट्रेशन कैसे करें', 'hi', /पीएम-किसान के लिए रजिस्ट्रेशन/],
    ['Ujjwala yojana mein apply kaise karna hai', 'hl', /PM Ujjwala Yojana ke liye registration/],
  ])('%s', (q, l, re) => { const c = chat(); expect(c.say(q, l)).toMatch(re); expect(c.state.flow).toBeNull(); });
  it('the "How to register" button on a scheme works, and lists documents', () => {
    const c = chat(); c.say('painsan ke baare mein batao'); expect(c.msgs[0].actions[0].cmd).toBe('register');
    expect(c.say({ cmd: 'register', value: 'pension' })).toMatch(/age proof/);
  });
  it('an income-certificate application is still an application, not a scheme registration', () => {
    const c = chat(); expect(c.say('mujhe income certificate ke liye apply karna hai')).toMatch(/madad karunga|naam kya hai|kaun si service/);
  });
});
