// Browser-level (jsdom) tests: no SpeechRecognition here, so this exercises the text-fallback path of the real UI.
import { describe, it, expect, beforeEach, afterEach, vi } from 'vitest';
import { render, screen, fireEvent, cleanup, within } from '@testing-library/react';
import App from '../src/App.jsx';

const box = () => screen.getByLabelText('Type your message');
const send = (t) => { fireEvent.change(box(), { target: { value: t } }); fireEvent.click(screen.getByText('Bhejein')); };
const convo = () => screen.getByTestId('conversation');
const see = (re) => screen.findByText(re, {}, { timeout: 4000 });
beforeEach(() => localStorage.clear());
afterEach(cleanup);

describe('homepage', () => {
  it('shows disclaimer, mic button, language choices, four services, examples, fallback notice', () => {
    render(<App />);
    expect(screen.getByText(/Demo Prototype — Not an Official Government Portal/)).toBeTruthy();
    expect(screen.getByLabelText('Bolkar Shuru Karein')).toBeTruthy();
    for (const n of ['Hindi', 'English', 'Auto']) expect(screen.getByText(n)).toBeTruthy();
    for (const n of ['Sarkari Yojanayein', 'Application Status', 'Service ke liye Apply', 'Shikayat Darj Karein']) expect(screen.getByText(n)).toBeTruthy();
    expect(screen.getByText(/Aise boliye/)).toBeTruthy();
    expect(screen.getByText(/voice support nahi hai/)).toBeTruthy();
    expect(screen.getByRole('status').textContent).toBe('Ready');
    expect(screen.getByText(/PM12345/, { selector: 'b' })).toBeTruthy(); // seeded demo records
  });
});

describe('text input drives the same engine', () => {
  it('Send button: PM-KISAN status end-to-end with the Confirm button', async () => {
    render(<App />);
    send('Meri PM Kisan ki payment kab aayegi?'); await see(/Zaroor! Kripya apna application reference number/);
    send('P M one two three four five'); await see(/PM12345 hai\. Kya yeh sahi hai/);
    fireEvent.click(screen.getByText('Haan, sahi hai')); await see('Aapki PM Kisan payment processing mein hai.');
    expect(within(convo()).getByTestId('record-card').textContent).toMatch(/PM12345/);
    expect((box()).value).toBe('');
  });
  it('Enter key submits the form', async () => {
    render(<App />);
    fireEvent.change(box(), { target: { value: 'Hello' } }); fireEvent.submit(box().closest('form'));
    await see(/Main BolSeva hoon\. Main yojana/);
  });
  it('Devanagari input gets a Devanagari reply', async () => {
    render(<App />);
    send('मेरी पीएम किसान की पेमेंट कब आएगी?'); await see(/रेफ़रेंस नंबर बताइए/);
  });
  it('English mode replies in English', async () => {
    render(<App />); fireEvent.click(screen.getByText('English'));
    send('Check my PM Kisan payment status'); await see(/Please tell me your application reference number/);
  });
  it('income certificate by voice-style sentence: review, single confirmation, record in My Applications', async () => {
    render(<App />);
    send('Mera naam Ramesh Kumar hai, main Karnal Haryana mein rehta hoon, meri income 1 lakh hai, income certificate banwana hai');
    await see(/Is this correct|sahi hai/); expect(within(convo()).getByTestId('form-review').textContent).toMatch(/Ramesh Kumar.*Haryana.*1,00,000/);
    expect(JSON.parse(localStorage.getItem('bolseva.requests.v1') || '[]').length).toBe(0);
    const btn = screen.getAllByText('Haan, confirm karein').pop(); fireEvent.click(btn); fireEvent.click(btn);   // double tap
    await screen.findAllByText(/BOL-SVC-1001/, {}, { timeout: 4000 }); await new Promise((r) => setTimeout(r, 500));
    expect(JSON.parse(localStorage.getItem('bolseva.requests.v1')).length).toBe(1);
    expect(screen.getAllByText(/not an official government application number/i).length).toBeGreaterThan(0);
  });
  it('Cancel and Shuru se buttons are available during a workflow; service card switches workflow', async () => {
    render(<App />);
    send('streetlight kharab hai'); await see(/city ya gaon/);
    fireEvent.click(screen.getByText('Application Status')); await see(/Zaroor! Kripya apna application reference number/);
    expect(screen.getByText(/pichla kaam band/)).toBeTruthy();
    fireEvent.click(screen.getByText('Cancel', { selector: 'button.border-rust' })); await see(/maine sab rok diya/);
  });
  it('unknown text explains and then offers options', async () => {
    render(<App />);
    send('qqq www'); await see(/Maine suna: "qqq www"/); send('zzz yyy'); await see(/Mujhe abhi bhi samajh nahi aaya/);
    expect(screen.getAllByText('Sarkari Yojana').length).toBeGreaterThan(0);
  });
  it('example chips and the Reset conversation button', async () => {
    render(<App />);
    fireEvent.click(screen.getByText(/Can you hear me\?/)); await see(/I can hear you|Yes, I can hear you|mujhe aapki awaaz/i);
    fireEvent.click(screen.getByText('Nayi baatcheet')); expect(screen.queryByText(/mujhe aapki awaaz/i)).toBeNull();
    expect(screen.getByText(/Namaste! Main BolSeva hoon\. Mic dabakar/)).toBeTruthy();
  });
});

describe('sections, search and dashboard', () => {
  it('universal search finds services and opens the document menu', async () => {
    render(<App />);
    fireEvent.change(screen.getByLabelText(/Search services, documents, jobs and schemes/), { target: { value: 'aadhaar' } });
    fireEvent.click(within(screen.getByTestId('search-results')).getByText('Aadhaar card')); await see(/Aadhaar card: aap kya karna chahte hain/);
    expect(screen.getAllByText('Update address').length).toBeGreaterThan(0);
  });
  it('section tabs list jobs, services, schemes, complaints and emergency numbers', async () => {
    render(<App />);
    fireEvent.click(screen.getByRole('tab', { name: 'Government Jobs' })); fireEvent.click(screen.getByText('SSC CGL (Combined Graduate Level)')); await see(/SAMPLE information, not a live notification/);
    fireEvent.click(screen.getByRole('tab', { name: 'Police & Civic Complaints' })); expect(screen.getByText('Cyber fraud')).toBeTruthy();
    fireEvent.click(screen.getByRole('tab', { name: 'Emergency' })); expect(screen.getByTestId('emergency-card').textContent).toMatch(/112/);
    for (const n of ['Government Documents', 'Government Services', 'Government Schemes']) expect(screen.getByRole('tab', { name: n })).toBeTruthy();
  });
  it('My Applications: draft can be continued, confirmed request can be marked ready or cancelled; summary download offered', async () => {
    render(<App />);
    send('Udyam business registration karna hai'); await see(/Aapka naam kya hai/); send('Mera naam Sunita Devi hai'); await see(/Maine yeh note kiya/);
    fireEvent.click(screen.getByText('Application Status')); await see(/Zaroor! Kripya apna application reference number/);
    await vi.waitFor(() => expect(screen.getByText('Continue')).toBeTruthy());           // unfinished form saved as a draft
    fireEvent.click(screen.getByText('Continue')); await vi.waitFor(() => expect(screen.getAllByText(/Aap kis pate par rehte hain/).length).toBe(2));
    send('Sector 5 Hisar Haryana mein rehti hoon'); await see(/sahi hai/);
    fireEvent.click(screen.getAllByText('Haan, confirm karein').pop()); await screen.findAllByText(/BOL-SVC-1001/, {}, { timeout: 4000 });
    await vi.waitFor(() => expect(screen.getByText('Mark ready for official submission')).toBeTruthy()); expect(screen.getByText('Download summary')).toBeTruthy();
    fireEvent.click(screen.getByText('Mark ready for official submission')); await screen.findByText('Ready for official submission');
    fireEvent.click(screen.getAllByText('Cancel', { selector: 'button.text-rust' }).pop()); await screen.findByText('Cancelled');
    fireEvent.click(screen.getByText('Clear my data')); expect(screen.queryByText('Cancelled')).toBeNull();
  });
  it('shows the required disclaimer and Google-free privacy text', () => {
    render(<App />); expect(screen.getByText(/independent government service assistance prototype/)).toBeTruthy(); expect(screen.getByText(/Applications and reference numbers generated in demo mode are not official government submissions/)).toBeTruthy();
  });
});
