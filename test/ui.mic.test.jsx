// Microphone behaviour against a FAKE SpeechRecognition. This verifies our logic, NOT real microphone hardware or Chrome's recogniser.
import { describe, it, expect, beforeEach, afterEach, vi } from 'vitest';
import { render, screen, fireEvent, cleanup, act } from '@testing-library/react';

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
