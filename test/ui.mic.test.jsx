// Microphone behaviour against a FAKE SpeechRecognition. This verifies our logic, NOT real microphone hardware or Chrome's recogniser.
import { describe, it, expect, beforeEach, afterEach, vi } from 'vitest';
import { render, screen, fireEvent, cleanup, act, within } from '@testing-library/react';

const sessions = [];
class FakeSR {
  constructor() { sessions.push(this); this.started = false; this.aborted = false; }
  start() { this.started = true; }
  abort() { this.aborted = true; this.onerror && this.onerror({ error: 'aborted' }); this.onend && this.onend(); }
  say(text, confidence = 0.9, isFinal = true) { const r = [{ transcript: text, confidence }]; r.isFinal = isFinal; this.onresult({ results: [r] }); }
  fail(error) { this.onerror({ error }); this.onend && this.onend(); }
}
let App;
const live = () => sessions.filter((s) => s.started && !s.aborted);
const status = () => screen.getByRole('status').textContent;
beforeEach(async () => { sessionStorage.setItem('bolseva.consent', '1'); sessions.length = 0; localStorage.clear(); window.SpeechRecognition = FakeSR; vi.resetModules(); App = (await import('../src/App.jsx')).default; });
afterEach(() => { cleanup(); delete window.SpeechRecognition; });
const startMic = () => { render(<App />); fireEvent.click(screen.getByRole('checkbox', { name: /Jawab ke baad mic/ })); /* auto-listen off */ fireEvent.click(screen.getByLabelText('Bolkar Shuru Karein')); };

describe('microphone', () => {
  it('saves the pension review when the user says यह सही है', async () => {
    startMic();
    act(() => sessions.at(-1).say('मुझे वृद्धावस्था पेंशन के लिए आवेदन करना है'));
    await screen.findByText(/वृद्धावस्था पेंशन का आवेदन/);
    fireEvent.click(await screen.findByLabelText('Bolkar Shuru Karein'));
    act(() => sessions.at(-1).say('नाम सुष्मिता उम्र 60 राज्य कर्नाटक सालाना आमदनी 1 लाख'));
    await screen.findByTestId('form-review');
    fireEvent.click(await screen.findByLabelText('Bolkar Shuru Karein'));
    act(() => sessions.at(-1).say('यह सही है'));
    await screen.findByTestId('ticket-card');
    const { listRequests } = await import('../src/apps.js');
    expect(listRequests()).toHaveLength(1);
    expect(listRequests()[0].fields).toMatchObject({ name: 'सुष्मिता', age: 60 });
  });
  it('splits the screenshot transcript into name, age, state and income', async () => {
    startMic();
    act(() => sessions.at(-1).say('I want to apply for Old Age Pension'));
    await screen.findByText(/Application for Old Age Pension/);
    fireEvent.click(await screen.findByLabelText('Bolkar Shuru Karein'));
    act(() => sessions.at(-1).say('name is Sushmita AJ 65 state Karnataka annual income 1 lakh'));
    const review = within(await screen.findByTestId('form-review'));
    for (const detail of ['Sushmita AJ', '65', 'Karnataka', 'Rs. 1,00,000']) expect(review.getByText(detail)).toBeTruthy();
  });

  it('accepts a spoken age of five and shows the pension age requirement at review', async () => {
    startMic();
    const reply = async (words) => {
      fireEvent.click(await screen.findByLabelText('Bolkar Shuru Karein'));
      act(() => sessions.at(-1).say(words));
    };
    act(() => sessions.at(-1).say('I want to apply for Old Age Pension'));
    await screen.findByText(/Application for Old Age Pension/);
    await reply('Name Sushmita, state Karnataka, annual income 1 lakh');
    await screen.findByText('What is your age?');
    await reply('5 year old Sushmita');
    const review = within(await screen.findByTestId('form-review'));
    expect(review.getByText('5')).toBeTruthy();
    expect(review.getByText(/below the Old Age Pension demo minimum of 60/)).toBeTruthy();
  });
  it.each([
    ['7 March 2025', '2025-03-07'], ['7th March 2025', '2025-03-07'], ['7th December 2026', '2026-12-07'],
  ])('keeps the English theft complaint date %s through review and saving', async (transcript, date) => {
    startMic();
    const reply = async (words) => {
      fireEvent.click(await screen.findByLabelText('Bolkar Shuru Karein'));
      act(() => sessions.at(-1).say(words));
    };
    act(() => sessions.at(-1).say('My phone was stolen'));
    await screen.findByText(/What is your name|You can say these details together/);
    await reply('My name is Alex');
    await screen.findByText(/When did it happen/);
    await reply(transcript);
    await screen.findByText('Where did it happen?');
    await reply('Outside the market');
    expect(within(await screen.findByTestId('form-review')).getByText(date)).toBeTruthy();
    await reply('yes');
    await screen.findByTestId('ticket-card');
    const { listRequests } = await import('../src/apps.js');
    expect(listRequests()[0].fields.incidentDate).toBe(date);
  });
  it('lists available document services from the screenshot question and opens Update', async () => {
    startMic();
    act(() => sessions.at(-1).say('मेरे लिए कौन सी गवर्नमेंट सेवाएं उपलब्ध है'));
    for (const name of ['Aadhaar card', 'Driving licence', 'Residence Certificate', 'Income Certificate']) {
      await screen.findByRole('button', { name });
    }
    fireEvent.click(screen.getByRole('button', { name: 'Driving licence' }));
    fireEvent.click(await screen.findByRole('button', { name: 'Update' }));
    await screen.findByRole('button', { name: 'Update address' });
  });
  it.each(['क्रिएट ए न्यू वन ड्राइविंग लाइसेंस', 'बनवाना चाहता हूं नया', 'create new one', 'create a new one', 'register कराना चाहता हूँ'])('starts the displayed driving licence application for %s', async (transcript) => {
    startMic();
    act(() => sessions.at(-1).say('ड्राइविंग लाइसेंस'));
    await screen.findByRole('button', { name: 'Create a new one' });
    fireEvent.click(await screen.findByLabelText('Bolkar Shuru Karein'));
    act(() => sessions.at(-1).say(transcript));
    await screen.findByText(/आप ये जानकारियाँ एक साथ बता सकते हैं.*नाम/);
    fireEvent.click(await screen.findByLabelText('Bolkar Shuru Karein'));
    act(() => sessions.at(-1).say('मेरा नाम राहुल शर्मा है मेरी उम्र 25 साल है मेरा पता बेंगलुरु है मेरा राज्य कर्नाटक है'));
    expect(within(await screen.findByTestId('form-review')).getByText(/Driving licence/)).toBeTruthy();
  });
  it.each(['इसमें आवेदन करने मुझे', 'से आवेदन की तैयारी'])('applies to the displayed housing scheme for the transcript %s', async (transcript) => {
    startMic();
    act(() => sessions.at(-1).say('पीएम आवास योजना के बारे में बताओ'));
    await screen.findByRole('button', { name: 'Create a new one' });
    fireEvent.click(await screen.findByLabelText('Bolkar Shuru Karein'));
    act(() => sessions.at(-1).say(transcript));
    await screen.findByText(/पीएम आवास योजना \(ग्रामीण\) का आवेदन।.*नाम/);
    expect(screen.queryByText('कौन सी सरकारी सेवा चाहिए?')).toBeNull();
  });
  it('starts the displayed railway application when the user says रजिस्टर', async () => {
    startMic();
    act(() => sessions.at(-1).say('रेलवे भर्ती के बारे में बताओ'));
    await screen.findByRole('button', { name: 'आवेदन' });
    fireEvent.click(await screen.findByLabelText('Bolkar Shuru Karein'));
    act(() => sessions.at(-1).say('सी में रजिस्टर करना है मुझे'));
    await screen.findByText(/आप ये जानकारियाँ एक साथ बता सकते हैं.*नाम/);
  });
  it('fills the screenshot complaint transcript without treating the year as an application number', async () => {
    startMic();
    const reply = async (words) => {
      fireEvent.click(await screen.findByLabelText('Bolkar Shuru Karein'));
      act(() => sessions.at(-1).say(words));
    };
    act(() => sessions.at(-1).say('मेरे साथ हमला हुआ, पुलिस शिकायत करनी है'));
    await screen.findByText(/क्या आप अभी सुरक्षित हैं/);
    await reply('सुरक्षित हूं');
    await screen.findByText(/आप ये जानकारियाँ एक साथ बता सकते हैं/);
    await reply('गौरव है क्या हुआ मेरे साथ हमला हुआ मेरे चार लोगों ने मेरे पर चाकू से हमला कर घटना की तारीख है 8 दिसंबर 2026 घटना की जगह है बेंगलुरु');
    const review = within(await screen.findByTestId('form-review'));
    expect(review.getByText('गौरव')).toBeTruthy();
    expect(review.getByText(/मेरे साथ हमला हुआ मेरे चार लोगों/)).toBeTruthy();
    expect(review.getByText('2026-12-08')).toBeTruthy();
    expect(review.getByText('बेंगलुरु')).toBeTruthy();
    expect(screen.queryByText(/एप्लिकेशन नंबर 2026/)).toBeNull();
    await reply('हाँ');
    await screen.findByTestId('ticket-card');
    await reply('मेरी शिकायत नंबर 1001 का क्या हुआ');
    expect(within(await screen.findByTestId('record-card')).getByText('Submitted')).toBeTruthy();
  });
  it('clears ten records after confirmation, keeps the empty store across restart, and accepts a new voice application', async () => {
    const { createRequest, setStatus } = await import('../src/apps.js');
    const prefixes = ['DOC', 'JOB', 'SCH', 'CMP', 'DOC', 'JOB', 'SCH'];
    const records = prefixes.map((prefix) => createRequest({ prefix, title: 'Demo ' + prefix, fields: { name: 'Demo User' } }));
    setStatus(records[0].id, 'approved');
    localStorage.setItem('bolseva.requests.v1', JSON.stringify(records));
    localStorage.setItem('bolseva.records.v2', JSON.stringify(records));
    localStorage.setItem('bolseva.applications.v3.recovery', JSON.stringify(records));
    localStorage.setItem('unrelated-setting', 'keep');

    const demo = () => within(screen.getByRole('region', { name: 'Demo Administration Dashboard' }));
    const mine = () => within(screen.getByRole('region', { name: 'My Applications' }));
    const open = () => fireEvent.click(demo().getByRole('button', { name: 'Clear All Data' }));
    const first = render(<App />);
    expect(demo().getByText('Total Entries: 10')).toBeTruthy();
    open();
    fireEvent.click(within(screen.getByRole('dialog')).getByRole('button', { name: 'Cancel' }));
    expect(demo().getByText('Total Entries: 10')).toBeTruthy();
    open();
    fireEvent.click(within(screen.getByRole('dialog')).getByRole('button', { name: 'Yes, Clear All Data' }));
    expect(demo().getByText('All demo data has been cleared successfully.')).toBeTruthy();
    for (const label of ['Total Entries', 'Submitted', 'Under Review', 'Accepted', 'Rejected']) expect(demo().getByText(`${label}: 0`)).toBeTruthy();
    expect(demo().getByRole('button', { name: 'Clear All Data' }).disabled).toBe(true);
    expect(demo().getByText('No applications found. Create a new application using the BolSeva voice assistant to get started.')).toBeTruthy();
    expect(mine().queryAllByRole('listitem')).toHaveLength(0);
    fireEvent.click(screen.getByRole('button', { name: 'Show features' }));
    fireEvent.click(screen.getByRole('tab', { name: 'Government Jobs' }));
    fireEvent.click(screen.getByRole('tab', { name: 'Government Documents' }));
    expect(demo().getByText('Total Entries: 0')).toBeTruthy();
    expect(localStorage.getItem('unrelated-setting')).toBe('keep');
    expect(sessionStorage.getItem('bolseva.consent')).toBe('1');
    for (const key of ['bolseva.requests.v1', 'bolseva.records.v2', 'bolseva.applications.v3.recovery']) expect(localStorage.getItem(key)).toBeNull();
    for (const key of ['bolseva.applications.v3', 'bolseva.applications.v3.backup']) expect(JSON.parse(localStorage.getItem(key))).toEqual({ records: [], lastNumber: 1007 });

    first.unmount();
    const refreshed = render(<App />);
    expect(demo().getByText('Total Entries: 0')).toBeTruthy();
    refreshed.unmount();
    vi.resetModules();
    const RestartedApp = (await import('../src/App.jsx')).default;
    render(<RestartedApp />);
    expect(demo().getByText('Total Entries: 0')).toBeTruthy();
    fireEvent.click(screen.getByRole('checkbox', { name: /Jawab ke baad mic/ }));
    const say = async (words) => {
      fireEvent.click(await screen.findByLabelText('Bolkar Shuru Karein'));
      act(() => sessions.at(-1).say(words));
    };
    await say('Application number 1001 ka status kya hai?');
    await screen.findByText('Application number 1001 ka koi record nahi mila.');
    await say('Mera naam Aman hai, mera pata Bangalore hai, meri income 2 lakh hai, income certificate banwana hai');
    await screen.findByTestId('form-review');
    await say('haan');
    await demo().findByText('Total Entries: 1');
    expect(mine().getByText(/#1008/)).toBeTruthy();
    fireEvent.click(screen.getByRole('checkbox', { name: 'Demo Admin Mode' }));
    fireEvent.click(demo().getByText('Edit status'));
    fireEvent.change(demo().getByLabelText('Demo status'), { target: { value: 'review' } });
    fireEvent.click(demo().getByRole('button', { name: 'Save status' }));
    expect(demo().getByText('Under Review: 1')).toBeTruthy();
    expect(mine().getByText('Under Review', { selector: 'span' })).toBeTruthy();
    await say('Application number 1008 ka status kya hai?');
    expect(within(await screen.findByTestId('record-card')).getByText('Under Review')).toBeTruthy();
  });
  it('shows Listening and a Stop Listening button; Stop aborts the session', () => {
    startMic(); expect(status()).toBe('Listening'); expect(live().length).toBe(1);
    fireEvent.click(screen.getByText(/Stop Listening/)); expect(status()).toBe('Ready'); expect(sessions[0].aborted).toBe(true); expect(screen.queryByText(/Stop Listening/)).toBeNull();
  });
  it('never runs two recognition sessions at once', () => {
    startMic(); fireEvent.click(screen.getByLabelText('Sun raha hoon...')); expect(live().length).toBe(0);   // second tap = stop
    fireEvent.click(screen.getByLabelText('Bolkar Shuru Karein')); fireEvent.click(screen.getByText(/Stop Listening/)); fireEvent.click(screen.getByLabelText('Bolkar Shuru Karein'));
    expect(live().length).toBe(1);
  });
  it('shows interim speech, then the recognised text, then handles it like typed text', async () => {
    startMic(); act(() => sessions[0].say('meri pm kisan', 0.9, false)); expect(screen.getByTestId('heard').textContent).toMatch(/meri pm kisan/);
    act(() => sessions[0].say('Meri PM Kisan ki payment kab aayegi', 0.9)); expect(status()).toBe('Processing');
    await screen.findByText(/Zaroor! Kripya apna application reference number/, {}, { timeout: 4000 });
    expect(screen.getAllByText('Meri PM Kisan ki payment kab aayegi').length).toBeGreaterThan(0);
  });
  it('opens Old Age Pension directly from a Hindi speech transcript', async () => {
    startMic();
    act(() => sessions[0].say('खोजना चाहिए मेरे को ओल्ड एज पेंशन', 0.9));
    await screen.findByText(/Old Age Pension[\s\S]*Benefit:/, {}, { timeout: 4000 });
    expect(screen.queryByText('सरकारी योजना चुनिए।')).toBeNull();
  });
  it('speaks one Hindi sentence while keeping the full service information on screen', async () => {
    const spoken = vi.fn((utterance) => utterance.onend());
    vi.stubGlobal('speechSynthesis', { cancel: vi.fn(), getVoices: () => [], speak: spoken });
    vi.stubGlobal('SpeechSynthesisUtterance', class { constructor(text) { this.text = text; } });
    try {
      vi.resetModules();
      App = (await import('../src/App.jsx')).default;
      startMic();
      const cases = [
        ['मुझे यूपीएससी के बारे में जानना है', /UPSC Civil Services[\s\S]*Selection:/, 'यह रही यूपीएससी से जुड़ी जानकारी।'],
        ['ओल्ड एज पेंशन', /Old Age Pension[\s\S]*Benefit:/, 'यह रही वृद्धावस्था पेंशन से जुड़ी जानकारी।'],
        ['आधार कार्ड के दस्तावेज', /Required documents for Aadhaar card/, 'यह रही आधार कार्ड से जुड़ी जानकारी।'],
      ];
      for (const [index, [words, details, cue]] of cases.entries()) {
        if (index) fireEvent.click(await screen.findByLabelText('Bolkar Shuru Karein'));
        act(() => sessions.at(-1).say(words));
        await screen.findByText(details);
        expect(spoken).toHaveBeenCalledTimes(index + 1);
        expect(spoken.mock.calls[index][0]).toMatchObject({ text: cue, lang: 'hi-IN' });
      }
    } finally {
      cleanup();
      vi.unstubAllGlobals();
    }
  });
  it('low confidence -> "Awaaz saaf nahi aayi" with Retry and Type buttons that work', () => {
    startMic(); act(() => sessions[0].say('mumble', 0.2));
    expect(screen.getByText('Awaaz saaf nahi aayi')).toBeTruthy(); expect(status()).not.toBe('Listening');
    fireEvent.click(screen.getAllByText('Dobara boliye').pop()); expect(status()).toBe('Listening'); expect(live().length).toBe(1);
    act(() => sessions[1].say('mumble', 0.2)); fireEvent.click(screen.getAllByText('Type karein').pop()); expect(document.activeElement).toBe(screen.getByLabelText('Type your message'));
  });
  it('each error type has its own message (and only unclear speech says "Awaaz saaf nahi aayi")', () => {
    startMic();
    act(() => sessions[0].fail('no-speech')); expect(screen.getByText('Kuch sunai nahi diya')).toBeTruthy(); expect(screen.queryByText('Awaaz saaf nahi aayi')).toBeNull();
    fireEvent.click(screen.getAllByText('Dobara boliye').pop()); act(() => sessions[1].fail('network')); expect(screen.getByText(/Internet ya speech service/)).toBeTruthy();
    fireEvent.click(screen.getAllByText('Dobara boliye').pop()); act(() => sessions[2].fail('not-allowed')); expect(screen.getByText('Mic ki permission band hai')).toBeTruthy();
    fireEvent.click(screen.getAllByText('Dobara boliye').pop()); act(() => sessions[3].fail('audio-capture')); expect(screen.getByText('Microphone nahi mila')).toBeTruthy();
    expect(screen.queryByText('Awaaz saaf nahi aayi')).toBeNull();
  });
  it('after two failed attempts, selectable service options are offered', () => {
    startMic(); act(() => sessions[0].fail('no-speech')); fireEvent.click(screen.getAllByText('Dobara boliye').pop()); act(() => sessions[1].fail('no-speech'));
    expect(screen.getByText(/Dikkat bani hui hai/)).toBeTruthy(); expect(screen.getAllByText('Shikayat Darj Karein').length).toBeGreaterThan(1);
  });
  it('a microphone error never loses confirmed workflow data', async () => {
    startMic(); act(() => sessions[0].say('income certificate banwana hai')); await screen.findByText(/ek saath bol sakte hain: Naam, Pata, State, Saalana aamdani/, {}, { timeout: 4000 });
    fireEvent.change(screen.getByLabelText('Type your message'), { target: { value: 'Ramesh Kumar' } }); fireEvent.click(screen.getByText('Bhejein'));
    await screen.findByText(/Aap kis pate par rehte hain/, {}, { timeout: 4000 });
    fireEvent.click(await screen.findByLabelText('Bolkar Shuru Karein', {}, { timeout: 4000 })); act(() => sessions[sessions.length - 1].fail('no-speech'));
    fireEvent.change(screen.getByLabelText('Type your message'), { target: { value: 'Sector 15 Karnal Haryana mein rehta hoon' } }); fireEvent.click(screen.getByText('Bhejein'));
    await screen.findByText(/saalana family income kitni hai/, {}, { timeout: 4000 });
    fireEvent.change(screen.getByLabelText('Type your message'), { target: { value: '2 lakh' } });
    fireEvent.click(screen.getByText('Bhejein'));
    const review = await screen.findByTestId('form-review');
    expect(review.textContent).toMatch(/Ramesh Kumar.*Sector 15 Karnal/);
  });
  it('auto-listen restarts the mic after the assistant has finished speaking', async () => {
    render(<App />); fireEvent.click(screen.getByLabelText('Bolkar Shuru Karein')); act(() => sessions[0].say('Meri PM Kisan ki payment kab aayegi'));
    await screen.findByText(/Zaroor! Kripya/, {}, { timeout: 4000 });
    await vi.waitFor(() => expect(live().length).toBe(1), { timeout: 3000 }); expect(status()).toBe('Listening');
  });
});

describe('microphone consent', () => {
  it('asks before first use, explains external processing, and starts only after Allow', async () => {
    sessionStorage.clear(); render(<App />); fireEvent.click(screen.getByRole('checkbox', { name: /Jawab ke baad mic/ }));
    fireEvent.click(screen.getByLabelText('Bolkar Shuru Karein')); expect(live().length).toBe(0);
    expect(screen.getByRole('dialog').textContent).toMatch(/browser banane wali company/); expect(status()).toBe('Ready');
    fireEvent.click(screen.getByText('Allow microphone')); expect(live().length).toBe(1); expect(status()).toBe('Listening'); expect(screen.queryByRole('dialog')).toBeNull();
  });
  it('"Not now" keeps the app usable by typing', () => { sessionStorage.clear(); render(<App />); fireEvent.click(screen.getByLabelText('Bolkar Shuru Karein')); fireEvent.click(screen.getByText(/Not now/)); expect(live().length).toBe(0); expect(document.activeElement).toBe(screen.getByLabelText('Type your message')); });
});
