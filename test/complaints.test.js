import { describe, it, expect, beforeEach } from 'vitest';
import { chat } from './helpers.js';
import { classifyPolice, isEmergency } from '../src/forms.js';
import { listRequests } from '../src/apps.js';
beforeEach(() => localStorage.clear());

describe('police complaint classification (Hindi, Hinglish, English)', () => {
  it.each([['Mere ghar ke paas do logon ne mere saath maarpeet ki hai, mujhe police complaint karni hai', 'assault'], ['मेरे साथ मारपीट हुई है, पुलिस में शिकायत करनी है', 'assault'], ['Meri bike ki chori ho gayi, police complaint karni hai', 'theft'], ['They attacked me', 'attack'], ['They were harassing me', 'harassment']])('%s', (q, id) => expect(classifyPolice(q).id).toBe(id));
  it('detects emergencies', () => { expect(isEmergency('bachao mujhe')).toBe(true); expect(isEmergency('mujhe emergency hai')).toBe(true); expect(isEmergency('meri bike chori ho gayi')).toBe(false); });
});
describe('assault complaint flow', () => {
  const q = 'Mere ghar ke paas do logon ne mere saath maarpeet ki hai, mujhe police complaint karni hai';
  it('asks about safety first and shows 112', () => { const c = chat(); expect(c.say(q)).toMatch(/surakshit/); expect(c.msgs[0].card.type).toBe('emergency'); expect(c.msgs[0].text).toMatch(/112/); });
  it('"not safe" goes straight to emergency help and creates nothing', () => { const c = chat(); c.say(q); expect(c.say('nahi, mujhe khatra hai')).toMatch(/112/); expect(c.state.form).toBeNull(); expect(listRequests().length).toBe(0); });
  it('safe -> collects only the missing fields, keeps the exact wording, never claims an FIR', () => {
    const c = chat(); c.say(q); expect(c.say('haan main surakshit hoon')).toMatch(/naam|Naam/i);
    c.say('mera naam Rahul Sharma hai'); c.say('kal'); expect(c.say('Sector 15 market ke paas')).toMatch(/sahi hai/);
    const card = c.msgs[0].card; expect(card.rows.find((r) => r.key === 'incidentDescription').value).toBe(q);
    expect(card.note).toMatch(/not an FIR/); expect(card.rows.find((r) => r.key === 'persons').value).toBe('do logon');
    expect(listRequests().length).toBe(0);
    const r = c.say({ cmd: 'confirm' }); expect(r).toMatch(/BOL-CMP-1001/); expect(r).toMatch(/NOT an FIR/); expect(r).not.toMatch(/FIR (is|has been) registered/i);
    expect(listRequests()[0].portal).toMatch(/112\.gov\.in/);
  });
  it('can be cancelled; sensitive numbers refused', () => { const c = chat(); c.say(q); c.say('haan surakshit'); expect(c.say('mera aadhaar 1234 5678 9012')).toMatch(/na batayein/); c.say('cancel'); expect(listRequests().length).toBe(0); });
});
describe('theft complaints skip the safety question', () => {
  it('theft', () => { const c = chat(); expect(c.say('Meri bike ki chori ho gayi, police complaint karni hai')).toMatch(/naam/i); });
  it.each(['7/12 2026', '7 दिसंबर 2026', '७ दिसम्बर २०२६', '7 December 2026', '07/12/2026'])('accepts %s and advances to the incident location', (date) => {
    const c = chat('hi');
    c.say('मेरी बाइक चोरी हो गई, पुलिस शिकायत करनी है');
    expect(c.say('मेरा नाम श्रेष्ठ है')).toMatch(/यह कब हुआ/);
    expect(c.say({ text: date, via: 'voice' })).toBe('यह कहाँ हुआ?');
    expect(c.state.form.fields.incidentDate).toBe('2026-12-07');
  });
  it('explains an invalid date and accepts the next valid answer', () => {
    const c = chat('hi');
    c.say('मेरी बाइक चोरी हो गई, पुलिस शिकायत करनी है');
    c.say('मेरा नाम श्रेष्ठ है');
    expect(c.say('31 फरवरी 2026')).toMatch(/तारीख़ समझ नहीं आई/);
    expect(c.say('7 दिसंबर 2026')).toBe('यह कहाँ हुआ?');
  });
});
describe('emergency', () => { it('"bachao" shows the emergency card immediately', () => { const c = chat(); c.say('bachao mujhe'); expect(c.msgs[0].card.type).toBe('emergency'); }); });
