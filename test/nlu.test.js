import { describe, it, expect } from 'vitest';
import { norm, detectIntent, smalltalk, extractRef, parseIncome, parseName, parsePlace, detectLang } from '../src/nlu.js';
const intent = (s) => detectIntent(norm(s))?.intent;

describe('PM-KISAN status in every language style', () => {
  it.each([
    'मेरी पीएम किसान की पेमेंट कब आएगी?',
    'Meri PM Kisan ki payment kab aayegi?',
    'PM Kisan payment status check karo.',
    'Check my PM Kisan payment status.',
    'pm kishan ka paisa kab milega',
    'पीएम किसान की किस्त का स्टेटस बताओ',
    'meri pm kisan ki kist nahi aayi',
    'When will my PM Kisan payment arrive?',
  ])('%s', (s) => expect(intent(s)).toBe('status'));
});
describe('other intents and accents', () => {
  it('Devanagari / Roman / English apply', () => {
    for (const s of ['मुझे इनकम सर्टिफिकेट बनवाना है', 'Mujhe income certificate banwana hai', 'mujhe inkam sartifikat banvana hai', 'I need an income certificate', 'residence certificate ke liye apply karna hai']) expect(intent(s)).toBe('apply');
  });
  it('status of an application (mixed language)', () => {
    expect(intent('Mera income certificate ka application status check karna hai')).toBe('status');
    expect(intent('मेरे आवेदन का स्टेटस क्या है')).toBe('status');
  });
  it('complaints', () => {
    for (const s of ['Hamare area mein streetlight kharab hai', 'हमारे इलाके में स्ट्रीटलाइट खराब है', 'street light band hai', 'gali mein kachra pada hai shikayat karni hai', 'paani nahi aa raha']) expect(intent(s)).toBe('complaint');
  });
  it('regional pronunciations', () => {
    expect(norm('painsan')).toBe('pension');
    expect(norm('sartifikat')).toBe('certificate');
    expect(norm('kissaan')).toBe('kisan');
    expect(intent('hamare gaon me painsan nahi aayi')).toBe('status');
    expect(intent('painsan yojna ke baare mein batao')).toBe('schemes');
  });
  it('typos are tolerated, short ordinary English words are not mangled', () => { expect(norm('tell me about it')).not.toMatch(/cancel/); expect(norm('sartifiket')).toBe('certificate'); expect(norm('shikayt')).toBe('complaint'); });
  it('a name like "Kisan Lal" is only a weak scheme signal', () => { expect(detectIntent(norm('Kisan Lal')).strength).toBe(1); });
});
describe('general conversation', () => {
  it.each([
    ['Hello', 'greet'], ['नमस्ते', 'greet'], ['Namaste', 'greet'],
    ['Can you hear me?', 'hearme'], ['आपको मेरी आवाज आ रही है', 'hearme'], ['आपको मेरी आवाज आ रही है?', 'hearme'], ['Kya aapko meri awaaz aa rahi hai', 'hearme'],
    ['What can you do?', 'capab'], ['आप क्या कर सकते हैं', 'capab'], ['Aap kya kar sakte ho', 'capab'],
    ['Help me.', 'help'], ['मुझे मदद चाहिए', 'help'], ['thank you', 'thanks'], ['धन्यवाद', 'thanks'],
  ])('%s -> %s', (s, k) => expect(smalltalk(norm(s))).toBe(k));
  it('does not treat service requests as small talk', () => { expect(smalltalk(norm('PM Kisan payment status'))).toBeNull(); });
});
describe('reference number normalisation', () => {
  it.each([
    ['PM12345', 'PM12345'], ['pm12345', 'PM12345'], ['PM 12345', 'PM12345'], ['P M 12345', 'PM12345'],
    ['P M one two three four five', 'PM12345'], ['pee em one two three four five', 'PM12345'],
    ['पी एम एक दो तीन चार पांच', 'PM12345'], ['पीएम १२३४५', 'PM12345'], ['पीएम 12345', 'PM12345'],
    ['pm ek do teen char paanch', 'PM12345'], ['mera reference number PM 1 2 3 4 5 hai', 'PM12345'],
    ['PEN7788', 'PEN7788'], ['inc 1000', 'INC1000'], ['pm double one two three', 'PM1123'],
  ])('%s -> %s', (s, ref) => expect(extractRef([s])).toBe(ref));
  it('picks the best of several speech alternatives', () => { expect(extractRef(['hello there', 'p m 12345'])).toBe('PM12345'); });
  it('rejects text without digits', () => { expect(extractRef(['aapko meri awaaz aa rahi hai'])).toBeNull(); });
  it('strict mode needs a known prefix', () => { expect(extractRef(['12345'], true)).toBeNull(); expect(extractRef(['pm 12345'], true)).toBe('PM12345'); });
});
describe('field parsers', () => {
  it('income in several styles', () => {
    expect(parseIncome('do lakh')).toBe(200000); expect(parseIncome('80 hazaar')).toBe(80000); expect(parseIncome('₹1,20,000')).toBe(120000);
    expect(parseIncome('डेढ़ लाख')).toBe(150000); expect(parseIncome('पचास हजार रुपये')).toBe(50000); expect(parseIncome('abc')).toBeNull();
  });
  it('names and places', () => {
    expect(parseName('mera naam Ramesh Kumar hai')).toBe('Ramesh Kumar'); expect(parseName('मेरा नाम रमेश कुमार है')).toBe('रमेश कुमार');
    expect(parseName('haan')).toBeNull(); expect(parsePlace('main hisar se hoon')).toBe('Hisar');
  });
  it('language detection keeps script', () => {
    expect(detectLang('मेरी पेमेंट')).toBe('hi'); expect(detectLang('meri payment kab aayegi')).toBe('hl'); expect(detectLang('check my payment status please')).toBe('en'); expect(detectLang('PM12345', 'hi')).toBe('hi');
  });
});
