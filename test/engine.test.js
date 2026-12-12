import { describe, it, expect, beforeEach } from 'vitest';
import { chat } from './helpers.js';
import { loadAll } from '../src/data.js';
import { listRequests } from '../src/apps.js';
beforeEach(() => localStorage.clear());

describe('Scenario A: PM-KISAN payment status', () => {
  it('consistently starts registration when the request includes the word payment', () => {
    const c = chat('en');
    const text = 'I want to register for PM Kisan payment Yojana';
    const reply = c.say({ text, via: 'voice' });
    expect(reply).toMatch(/^Application for PM-KISAN\./);
    expect(c.say({ text, via: 'voice' })).toBe(reply);
    expect(c.state.form).toMatchObject({ id: 'scheme_pmkisan', fields: {} });
    expect(c.state.form.fields.name).toBeUndefined();
    expect(c.say('Check my PM Kisan payment status')).toMatch(/reference number/);
  });
  it('can switch from confirming a reference to PM-KISAN registration', () => {
    const c = chat('en');
    c.say('Check my PM Kisan payment status');
    c.say('PM12345');
    expect(c.state.stage).toBe('confirm');
    expect(c.say('I want to register for PM Kisan payment Yojana')).toMatch(/^Application for PM-KISAN\./);
  });
  for (const [name, utter] of [['Roman Hindi', 'Meri PM Kisan ki payment kab aayegi?'], ['Devanagari', 'मेरी पीएम किसान की पेमेंट कब आएगी?'], ['English', 'Check my PM Kisan payment status'], ['Hinglish', 'PM Kisan payment status check karo']]) {
    it(`${name}: asks reference, repeats it, confirms, shows status`, () => {
      const c = chat(); expect(c.say(utter)).toMatch(/reference number/i);
      expect(c.say('PM12345')).toMatch(/PM12345 hai\. Kya yeh sahi hai/);
      expect(c.say('Haan')).toMatch(/Demo mein.*998 review mein hai/);
      expect(c.msgs[0].card.rec.ref).toBe('PM12345'); expect(c.state.flow).toBeNull();
    });
  }
  it('spoken Devanagari digits and the Confirm button', () => {
    const c = chat('hi'); c.say('मेरी पीएम किसान की पेमेंट कब आएगी?', 'hi');
    expect(c.say('पी एम एक दो तीन चार पांच', 'hi')).toMatch(/PM12345 है/);
    expect(c.say({ cmd: 'confirm' }, 'hi')).toMatch(/998 समीक्षा में है/);
  });
  it('unknown reference lets the user try again without restarting', () => {
    const c = chat(); c.say('PM Kisan status'); c.say('PM99999'); expect(c.say('haan')).toMatch(/koi record nahi mila/);
    c.say('PM12345'); expect(c.say('haan')).toMatch(/review mein hai/);
  });
  it('typing just a reference at the start also works', () => {
    const c = chat(); expect(c.say('PEN7788')).toMatch(/PEN7788 hai/); expect(c.say('haan')).toMatch(/approve ho chuki hai/);
  });
});

describe('Scenario B: income certificate (schema-driven form)', () => {
  it('plain request asks only for what is missing, shows a review, saves BOL-SVC-1001 after confirmation', () => {
    const c = chat(); expect(c.say('Mujhe income certificate banwana hai')).toMatch(/ek saath bol sakte hain: Naam, Pata, State, Saalana aamdani/);
    expect(c.say('mera naam Ramesh Kumar hai')).toMatch(/kis pate par rehte hain/); expect(c.state.form.fields.name).toBe('Ramesh Kumar');
    c.say('main Sector 15 Karnal Haryana mein rehta hoon'); expect(c.say('do lakh')).toMatch(/sahi hai/);
    expect(c.msgs[0].card.rows.map((r) => r.value)).toEqual(['Ramesh Kumar', '', 'Sector 15 Karnal', '', 'Haryana', 'Rs. 2,00,000']); expect(loadAll().some((r) => r.id.startsWith('BOL'))).toBe(false);
    expect(c.say({ cmd: 'confirm' })).toMatch(/BOL-SVC-1001/);
  });
  it('misheard value can be corrected by voice before saving', () => {
    const c = chat(); c.say('income certificate banwana hai'); c.say('Ramesh Kumar'); c.say('Sector 15 Karnal Haryana mein rehta hoon'); c.say('2 lakh');
    c.say('Income 2 lakh nahi, 3 lakh hai'); expect(c.msgs[0].card.rows.pop().value).toBe('Rs. 3,00,000');
    c.say('Mera naam change karo'); c.say('Suresh Kumar'); expect(c.msgs[0].card.rows[0].value).toBe('Suresh Kumar');
  });
  it('Devanagari Hindi flow replies in Devanagari', () => {
    const c = chat('hi'); expect(c.say('मुझे इनकम सर्टिफिकेट बनवाना है', 'hi')).toMatch(/एक साथ बता सकते हैं: नाम, पता, राज्य, सालाना आमदनी/);
  });
  it('service chooser when the certificate type is not given (legacy flow)', () => {
    const c = chat(); expect(c.say('mujhe application karni hai apply')).toMatch(/Kaun si sarkari seva/); expect(c.say('residence certificate')).toMatch(/Residence Certificate/);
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
  it('repeat with nothing said, back with nothing to go back to', () => {
    const c = chat(); expect(c.say('repeat that', 'en')).toMatch(/nothing to repeat/); expect(c.say('go back', 'en')).toMatch(/nothing to go back/);
  });
  it('switching services mid-workflow works and keeps the unfinished form as a draft', () => {
    const c = chat(); c.say('income certificate banwana hai'); c.say('Ramesh Kumar');
    const r = c.say('Meri bike chori ho gayi'); expect(r).toMatch(/Naam/i); expect(c.state.form.id).toBe('police_complaint');
    expect(listRequests()[0]).toMatchObject({ status: 'awaiting', title: 'Income Certificate' });
    c.say('PM Kisan payment kab aayegi'); expect(c.state.flow).toBe('status');
    c.say('मुझे इनकम सर्टिफिकेट बनवाना है', 'hi'); expect(c.state.form.id).toBe('income_certificate');
  });
  it('service cards (start command) switch too', () => {
    const c = chat(); c.say('income certificate banwana hai'); expect(c.say({ cmd: 'start', kind: 'status' })).toMatch(/reference number/); expect(c.state.flow).toBe('status');
  });
  it('schemes: list, then detail by name (Roman, Devanagari, English)', () => {
    const c = chat(); expect(c.say('sarkari yojana batao')).toMatch(/Yojana chuniye/); expect(c.msgs[0].actions).toHaveLength(4);
    expect(c.say('old age pension')).toMatch(/Old Age Pension/); expect(c.say('सुकन्या', 'hi')).toMatch(/Sukanya/);
  });
  it('a name containing "Kisan" does not hijack the flow', () => {
    const c = chat(); c.say('income certificate banwana hai'); c.say('Kisan Lal'); expect(c.state.form.fields.name).toBe('Kisan Lal'); expect(c.state.form.id).toBe('income_certificate');
  });
});

describe('Error recovery', () => {
  it('asks the user to speak again when an English command is unrecognized', () => {
    const c = chat('en');
    expect(c.say('type of services')).toBe('I couldn’t understand. Please speak again.');
  });
  it('unknown input explains what was heard and, the second time, offers selectable options', () => {
    const c = chat(); expect(c.say('blah blah xyz')).toMatch(/Maine suna: "blah blah xyz"/); expect(c.msgs[0].actions).toBeUndefined();
    c.say('qqq www'); expect(c.msgs[0].text).toMatch(/neeche se/i); expect(c.msgs[0].actions.length).toBe(4);
    c.say('Hello'); expect(c.say('zzz yyy')).toMatch(/Maine suna/); // counter resets after a successful turn
  });
  it('after two failed answers the assistant offers retry / type / back / cancel', () => {
    const c = chat(); c.say('PM Kisan payment status'); c.say('kuch bhi'); expect(c.msgs[0].actions).toBeUndefined();
    c.say('kuch nahi samjha'); expect(c.msgs[0].actions.map((a) => a.cmd)).toEqual(['retry', 'type', 'cancel']);
  });
  it('stray Confirm/Retry buttons with nothing pending are harmless', () => { const c = chat(); expect(c.say({ cmd: 'confirm' })).toMatch(/koi pending kaam nahi/); });
});

describe('Duplicate submission prevention', () => {
  it('new applications get unique, increasing BolSeva reference numbers', () => {
    const run = () => { const c = chat(); c.say('Mera naam Ram Kumar hai, main Sector 15 Hisar Haryana mein rehta hoon, meri income 1 lakh hai, income certificate banwana hai'); return c.say({ cmd: 'confirm' }); };
    expect(run()).toMatch(/BOL-SVC-1001/); expect(run()).toMatch(/BOL-SVC-1002/);
  });
});


describe('Scheme routing', () => {
  it('an income-certificate application is still an application, not a scheme registration', () => {
    const c = chat(); expect(c.say('mujhe income certificate ke liye apply karna hai')).toMatch(/ek saath bol sakte hain: Naam, Pata, State, Saalana aamdani/);
  });
});
