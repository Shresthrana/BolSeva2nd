import { describe, it, expect, beforeEach } from 'vitest';
import { chat } from './helpers.js';
import { classifyPolice, isEmergency } from '../src/forms.js';
import { listRequests } from '../src/apps.js';
beforeEach(() => localStorage.clear());

describe('police complaint classification (Hindi, Hinglish, English)', () => {
  it.each([['Mere ghar ke paas do logon ne mere saath maarpeet ki hai, mujhe police complaint karni hai', 'assault'], ['मेरे साथ मारपीट हुई है, पुलिस में शिकायत करनी है', 'assault'], ['Meri bike ki chori ho gayi, police complaint karni hai', 'theft'], ['Someone threatened me, I want to file a police complaint', 'threat'], ['Online fraud hua hai UPI se, complaint karni hai', 'cyber'], ['mujhe dhamki mil rahi hai police complaint', 'threat']])('%s', (q, id) => expect(classifyPolice(q).id).toBe(id));
  it('detects emergencies', () => { expect(isEmergency('bachao mujhe')).toBe(true); expect(isEmergency('mujhe emergency hai')).toBe(true); expect(isEmergency('meri bike chori ho gayi')).toBe(false); });
});
describe('assault complaint flow', () => {
  const q = 'Mere ghar ke paas do logon ne mere saath maarpeet ki hai, mujhe police complaint karni hai';
  it('asks about safety first and shows 112', () => { const c = chat(); expect(c.say(q)).toMatch(/surakshit/); expect(c.msgs[0].card.type).toBe('emergency'); expect(c.msgs[0].text).toMatch(/112/); });
  it('"not safe" goes straight to emergency help and creates nothing', () => { const c = chat(); c.say(q); expect(c.say('nahi, mujhe khatra hai')).toMatch(/112/); expect(c.state.form).toBeNull(); expect(listRequests().length).toBe(0); });
  it('safe -> collects only the missing fields, keeps the exact wording, never claims an FIR', () => {
    const c = chat(); c.say(q); expect(c.say('haan main surakshit hoon')).toMatch(/naam|Naam/i);
    c.say('mera naam Rahul Sharma hai'); c.say('kal'); expect(c.say('Sector 15 market ke paas')).toMatch(/skip/);
    c.say('skip'); c.say('skip');
    const card = c.msgs[0].card; expect(card.rows.find((r) => r.key === 'incidentDescription').value).toBe(q);
    expect(card.note).toMatch(/not an FIR/); expect(card.rows.find((r) => r.key === 'persons').value).toBe('Not provided');
    expect(listRequests().length).toBe(0);
    const r = c.say({ cmd: 'confirm' }); expect(r).toMatch(/BOL-CMP-1001/); expect(r).toMatch(/NOT an FIR/); expect(r).not.toMatch(/FIR (is|has been) registered/i);
    expect(listRequests()[0].portal).toMatch(/112\.gov\.in/);
  });
  it('can be cancelled; sensitive numbers refused', () => { const c = chat(); c.say(q); c.say('haan surakshit'); expect(c.say('mera aadhaar 1234 5678 9012')).toMatch(/na batayein/); c.say('cancel'); expect(listRequests().length).toBe(0); });
});
describe('non-violent complaints skip the safety question; cyber uses the cybercrime portal', () => {
  it('theft', () => { const c = chat(); expect(c.say('Meri bike ki chori ho gayi, police complaint karni hai')).toMatch(/naam/i); });
  it('cyber fraud', () => { const c = chat(); c.say('UPI se online fraud hua hai, police complaint karni hai'); c.say('Rahul Sharma'); c.say('aaj'); c.say('online'); c.say('skip'); c.say('skip'); c.say({ cmd: 'confirm' }); expect(listRequests()[0].portal).toBe('https://cybercrime.gov.in/'); });
});
describe('emergency', () => { it('"bachao" shows the emergency card immediately', () => { const c = chat(); c.say('bachao mujhe'); expect(c.msgs[0].card.type).toBe('emergency'); }); });
describe('streetlight complaints still work (existing flow)', () => { it('legacy civic flow unaffected', () => { const c = chat(); expect(c.say('Hamare area mein streetlight kharab hai')).toMatch(/city ya gaon/); }); });
