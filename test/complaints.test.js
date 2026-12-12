import { describe, it, expect, beforeEach } from 'vitest';
import { chat } from './helpers.js';
import { classifyPolice, extractDate, isEmergency, route, searchCatalog } from '../src/forms.js';
import { listRequests } from '../src/apps.js';
beforeEach(() => localStorage.clear());

describe('police complaint classification (Hindi, Hinglish, English)', () => {
  it.each([
    ['चोरी', 'theft'], ['डकैती', 'theft'], ['उत्पीड़', 'harassment'], ['उत्पीड़न', 'harassment'],
    ['छेड़छाड़', 'harassment'], ['छेड़ छाड़', 'harassment'], ['हमला', 'attack'], ['मारपीट', 'assault'], ['मार पीट', 'assault'],
    ['थेफ्ट', 'theft'], ['हैरसमेंट', 'harassment'], ['अटैक', 'attack'], ['असॉल्ट', 'assault'],
  ])('recognizes %s from speech and in complaint search', (word, category) => {
    const transcript = `मेरे साथ ${word} हुई, पुलिस शिकायत करनी है`;
    expect(classifyPolice(transcript)?.id).toBe(category);
    expect(route(transcript)).toBe('police_complaint');
    expect(searchCatalog(word).map((result) => result.value)).toContain(`complaint:${category}`);
  });
  it.each([['थेफ्ट', 'Theft', 'collect'], ['हैरसमेंट', 'Harassment', 'collect'], ['अटैक', 'Attack', 'safety'], ['असॉल्ट', 'Assault', 'safety']])('accepts %s as the category of a complaint already in progress', (word, category, stage) => {
    const c = chat('hi');
    c.say('मुझे पुलिस शिकायत करनी है');
    c.say({ text: word, via: 'voice' });
    expect(c.state.form).toMatchObject({ complaintType: category, stage, fields: {} });
    expect(c.state.form.fields.name).toBeUndefined();
  });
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
    expect(card.note).toMatch(/not an FIR/);
    expect(card.rows.map((row) => row.key)).toEqual(['name', 'incidentDescription', 'incidentDate', 'incidentLocation']);
    expect(listRequests().length).toBe(0);
    const r = c.say({ cmd: 'confirm' }); expect(r).toMatch(/BOL-CMP-1001/); expect(r).toMatch(/NOT an FIR/); expect(r).not.toMatch(/FIR (is|has been) registered/i);
    expect(listRequests()[0].portal).toMatch(/112\.gov\.in/);
  });
  it('can be cancelled; sensitive numbers refused', () => { const c = chat(); c.say(q); c.say('haan surakshit'); expect(c.say('mera aadhaar 1234 5678 9012')).toMatch(/na batayein/); c.say('cancel'); expect(listRequests().length).toBe(0); });
});
describe('theft complaints skip the safety question', () => {
  it.each([['7th of March 2025', '2025-03-07'], ['March 7th, 2025', '2025-03-07'], ['31st February 2025', null]])('parses English incident date %s', (date, expected) => {
    expect(extractDate(date)).toBe(expected);
  });
  it('fills and saves only four details from a single Hindi voice turn', () => {
    const c = chat('hi');
    c.say({ text: 'मेरा नाम अमन है। कल सेक्टर 15 के बाज़ार में मेरा फोन चोरी हो गया। मुझे पुलिस शिकायत दर्ज करनी है।', via: 'voice' });
    expect(c.state.form.stage).toBe('review');
    expect(c.msgs[0].speak).toContain('जानकारी सुधारने के लिए बोलें “जानकारी बदलो”।');
    const keys = ['name', 'incidentDescription', 'incidentDate', 'incidentLocation'];
    expect(c.msgs[0].card.rows.map((row) => row.key)).toEqual(keys);
    expect(c.state.form.fields).toMatchObject({ name: 'अमन', incidentLocation: 'सेक्टर 15 के बाज़ार' });
    c.say({ text: 'जानकारी बदलो', via: 'voice' });
    expect(c.msgs[0].actions.map((action) => action.value)).toEqual(keys);
    c.say('जगह');
    c.say('सेक्टर 16 का बाज़ार');
    c.say({ cmd: 'confirm' });
    expect(Object.keys(listRequests()[0].fields).sort()).toEqual([...keys].sort());
    expect(listRequests()[0].fields.incidentLocation).toBe('सेक्टर 16 का बाज़ार');
  });
  it('takes the spoken incident, name, place and date together after the generic complaint request', () => {
    const c = chat('hi');
    expect(c.say('मुझे पुलिस शिकायत करनी है')).toMatch(/एक साथ बता सकते हैं/);
    c.say({ text: 'मेरा नाम अमन है, घटना का विवरण मेरा बैग खो गया, घटना की जगह बस अड्डा, घटना की तारीख 7 दिसंबर 2026', via: 'voice' });
    expect(c.state.form.stage).toBe('review');
    expect(c.state.form.fields).toEqual({ name: 'अमन', incidentDescription: 'मेरा बैग खो गया', incidentLocation: 'बस अड्डा', incidentDate: '2026-12-07' });
  });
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
