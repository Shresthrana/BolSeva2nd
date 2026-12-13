// Browser-level (jsdom) tests: no SpeechRecognition here, so this exercises the text-fallback path of the real UI.
import { describe, it, expect, beforeEach, afterEach, vi } from 'vitest';
import { render, screen, fireEvent, cleanup, within } from '@testing-library/react';
import App from '../src/App.jsx';
import { createRequest, findRequest, listRequests } from '../src/apps.js';

const box = () => screen.getByLabelText('Type your message');
const send = (t) => { fireEvent.change(box(), { target: { value: t } }); fireEvent.click(screen.getByText('Bhejein')); };
const convo = () => screen.getByTestId('conversation');
const see = (re) => screen.findByText(re, {}, { timeout: 4000 });
const showFeatures = () => fireEvent.click(screen.getByRole('button', { name: 'Show features' }));
beforeEach(() => localStorage.clear());
afterEach(cleanup);

describe('homepage', () => {
  it('shows disclaimer, mic button, language choices, four services, examples, fallback notice', () => {
    render(<App />);
    expect(screen.getByText(/Demo Prototype — Not an Official Government Portal/)).toBeTruthy();
    expect(screen.getByLabelText('Bolkar Shuru Karein')).toBeTruthy();
    for (const n of ['Hindi', 'English', 'Auto']) expect(screen.getByText(n)).toBeTruthy();
    for (const n of ['Sarkari Yojanayein', 'Application Status', 'Service ke liye Apply', 'Shikayat Darj Karein']) expect(screen.getByText(n)).toBeTruthy();
    expect(screen.getByRole('button', { name: 'Show features' }).getAttribute('aria-expanded')).toBe('false');
    expect(screen.getByText(/voice support nahi hai/)).toBeTruthy();
    expect(screen.getByRole('status').textContent).toBe('Ready');
    expect(screen.getByText(/Government Schemes · PM12345/)).toBeTruthy(); // seeded demo records
  });
  it('toggles Browse and the example prompts together and preserves the search', () => {
    render(<App />);
    expect(screen.queryByRole('heading', { name: /Sab sevayein/ })).toBeNull();
    expect(screen.queryByRole('region', { name: 'Example commands' })).toBeNull();
    showFeatures();
    const search = screen.getByRole('textbox', { name: /Search services/ });
    fireEvent.change(search, { target: { value: 'aadhaar' } });
    expect(screen.getByRole('region', { name: 'Example commands' })).toBeTruthy();
    fireEvent.click(screen.getByRole('button', { name: 'Hide features' }));
    expect(screen.queryByRole('textbox', { name: /Search services/ })).toBeNull();
    expect(screen.queryByRole('region', { name: 'Example commands' })).toBeNull();
    expect(screen.getByLabelText('Bolkar Shuru Karein')).toBeTruthy();
    expect(box()).toBeTruthy();
    showFeatures();
    expect(screen.getByRole('textbox', { name: /Search services/ }).value).toBe('aadhaar');
  });
});

describe('text input drives the same engine', () => {
  it('uses the optional Gemini fallback for a difficult dictated reply and saves only after confirmation', async () => {
    const fetchMock = vi.fn().mockImplementation(async (_url, options = {}) => ({
      ok: true,
      json: async () => options.method === 'POST' ? {
        certainty: 'clear', service: 'none', fields: [
          { field: 'name', value: 'Sushmita', quote: 'call me Sushmita' },
          { field: 'age', value: '65', quote: 'sixty-five' },
          { field: 'annualIncome', value: '100000', quote: 'one lakh' },
        ],
      } : { enabled: true },
    }));
    vi.stubGlobal('fetch', fetchMock);
    try {
      render(<App />);
      const toggle = await screen.findByRole('checkbox', { name: 'Use Gemini' });
      expect(toggle.checked).toBe(false);
      fireEvent.click(toggle);
      send('I want to apply for Old Age Pension');
      await see(/Application for Old Age Pension/);
      send('State Karnataka');
      await see(/What is your name/);
      expect(fetchMock.mock.calls.filter(([, opt]) => opt?.method === 'POST')).toHaveLength(0);
      send('People at home call me Sushmita. I turned sixty-five last month and we bring in one lakh a year.');
      const review = within(await screen.findByTestId('form-review'));
      expect(review.getByText('Sushmita')).toBeTruthy();
      expect(review.getByText('65')).toBeTruthy();
      expect(listRequests()).toHaveLength(0);
      fireEvent.click(await screen.findByRole('button', { name: 'Yes, confirm' }));
      await screen.findByTestId('ticket-card');
      expect(listRequests()[0].fields).toMatchObject({ name: 'Sushmita', age: 65, state: 'Karnataka' });
    } finally {
      vi.unstubAllGlobals();
    }
  });
  it.each([
    'My name is Sushmita. I’m 65 years old. I live in Karnataka. My annual income is ₹1 lakh.',
    'Sushmita.\nAge: 65\nState: Karnataka\nAnnual income: 1 lakh',
  ])('keeps and saves the name from dictation inserted in the message box: %s', async (transcript) => {
    render(<App />);
    send('I want to apply for Old Age Pension');
    await see(/Application for Old Age Pension/);
    fireEvent.change(box(), { target: { value: transcript } });
    expect(box().value).toBe(transcript);
    fireEvent.keyDown(box(), { key: 'Enter' });
    const review = within(await screen.findByTestId('form-review'));
    for (const value of ['Sushmita', '65', 'Karnataka', 'Rs. 1,00,000']) expect(review.getByText(value)).toBeTruthy();
    expect(listRequests()).toHaveLength(0);
    fireEvent.click(await screen.findByRole('button', { name: 'Yes, confirm' }));
    await screen.findByTestId('ticket-card');
    expect(listRequests()[0].fields.name).toBe('Sushmita');
  });
  it('Send button: PM-KISAN status end-to-end with the Confirm button', async () => {
    render(<App />);
    send('Meri PM Kisan ki payment kab aayegi?'); await see(/Zaroor! Kripya apna application reference number/);
    send('P M one two three four five'); await see(/PM12345 hai\. Kya yeh sahi hai/);
    fireEvent.click(screen.getByText('Haan, sahi hai')); await see(/998 review mein hai/);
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
    expect(listRequests().length).toBe(0);
    const btn = screen.getAllByText('Haan, confirm karein').pop(); fireEvent.click(btn); fireEvent.click(btn);   // double tap
    await screen.findAllByText(/BOL-SVC-1001/, {}, { timeout: 4000 }); await new Promise((r) => setTimeout(r, 500));
    expect(listRequests().length).toBe(1);
    expect(screen.getAllByText(/not an official government application number/i).length).toBeGreaterThan(0);
  });
  it('Cancel and Shuru se buttons are available during a workflow; service card switches workflow', async () => {
    render(<App />);
    send('Meri bike chori ho gayi'); await see(/Naam/i);
    fireEvent.click(screen.getByText('Application Status')); await see(/Zaroor! Kripya apna application reference number/);
    fireEvent.click(screen.getByText('Cancel', { selector: 'button.border-rust' })); await see(/maine sab rok diya/);
  });
  it('unknown text explains and then offers options', async () => {
    render(<App />);
    send('qqq www'); await see(/Maine suna: "qqq www"/); send('zzz yyy'); await see(/Mujhe abhi bhi samajh nahi aaya/);
    expect(screen.getAllByText('Sarkari Yojana').length).toBeGreaterThan(0);
  });
  it('example chips and the Reset conversation button', async () => {
    render(<App />);
    showFeatures();
    fireEvent.click(screen.getByText(/Can you hear me\?/)); await see(/I can hear you|Yes, I can hear you|mujhe aapki awaaz/i);
    fireEvent.click(screen.getByText('Nayi baatcheet')); expect(screen.queryByText(/mujhe aapki awaaz/i)).toBeNull();
    expect(screen.getByText(/Namaste! Main BolSeva hoon\. Mic dabakar/)).toBeTruthy();
  });
});

describe('sections, search and dashboard', () => {
  it('universal search finds services and opens the document menu', async () => {
    render(<App />);
    showFeatures();
    fireEvent.change(screen.getByLabelText(/Search services, documents, jobs and schemes/), { target: { value: 'aadhaar' } });
    fireEvent.click(within(screen.getByTestId('search-results')).getByText('Aadhaar card')); await see(/Aadhaar card: aap kya karna chahte hain/);
    expect(within(convo()).getByRole('button', { name: 'Update', exact: true })).toBeTruthy();
  });
  it('section tabs list jobs, services, schemes, complaints and emergency numbers', async () => {
    render(<App />);
    showFeatures();
    fireEvent.click(screen.getByRole('tab', { name: 'Government Jobs' })); fireEvent.click(screen.getByText('Railway Recruitment')); await see(/SAMPLE information, not a live notification/);
    fireEvent.click(screen.getByRole('tab', { name: 'Complaint Registration' })); expect(screen.getByText('Harassment')).toBeTruthy();
    fireEvent.click(screen.getByRole('tab', { name: 'Emergency' })); expect(screen.getByTestId('emergency-card').textContent).toMatch(/112/);
    for (const n of ['Government Documents', 'Government Schemes']) expect(screen.getByRole('tab', { name: n })).toBeTruthy();
  });
  it('shows the required disclaimer and Google-free privacy text', () => {
    render(<App />); expect(screen.getByText(/independent government service assistance prototype/)).toBeTruthy(); expect(screen.getByText(/Applications and reference numbers generated in demo mode are not official government submissions/)).toBeTruthy();
  });
  it('synchronizes status edits from both dashboards and retains history after remount', async () => {
    const view = render(<App />);
    send('Mera naam Aman hai, mera pata Bangalore hai, meri income 2 lakh hai, income certificate banwana hai');
    fireEvent.click(await screen.findByRole('button', { name: 'Haan, confirm karein' }));
    const mine = within(screen.getByRole('region', { name: 'My Applications' }));
    const demo = within(screen.getByRole('region', { name: 'Demo Administration Dashboard' }));
    await mine.findByText(/#1001/);
    expect(mine.queryByText('Update status')).toBeNull();
    expect(demo.queryByText('Edit status')).toBeNull();
    fireEvent.change(demo.getByLabelText('Search applications'), { target: { value: '1001 Aman' } });
    fireEvent.click(screen.getByRole('checkbox', { name: /Demo Admin Mode/ }));
    const save = (scope, label, status) => {
      fireEvent.click(scope.getByText(label));
      fireEvent.change(scope.getByLabelText('Demo status'), { target: { value: status } });
      fireEvent.click(scope.getByRole('button', { name: 'Save status' }));
    };
    save(mine, 'Update status', 'review');
    expect(demo.getByText('Under Review', { selector: 'span' })).toBeTruthy();
    save(demo, 'Edit status', 'approved');
    expect(mine.getByText('Accepted', { selector: 'span' })).toBeTruthy();
    save(demo, 'Edit status', 'rejected');
    expect(mine.getByText('Rejected', { selector: 'span' })).toBeTruthy();
    expect(demo.getByText('Rejected', { selector: 'span' })).toBeTruthy();
    expect(findRequest('1001').statusHistory.map(({ status }) => status)).toEqual(['submitted', 'review', 'approved', 'rejected']);
    view.unmount();
    render(<App />);
    expect(within(screen.getByRole('region', { name: 'My Applications' })).getByText('Rejected', { selector: 'span' })).toBeTruthy();
    send('Check application status 1001');
    expect(within(await screen.findByTestId('record-card')).getByText('Rejected')).toBeTruthy();
  });
  it('clears only applications created today after an admin explicitly confirms', () => {
    const newRecord = () => createRequest({ prefix: 'DOC', title: 'Aadhaar card', fields: { name: 'Demo User' } });
    const yesterday = new Date();
    yesterday.setDate(yesterday.getDate() - 1);
    vi.setSystemTime(yesterday);
    let older;
    try { older = newRecord(); } finally { vi.useRealTimers(); }
    const today = newRecord();
    render(<App />);
    const mine = within(screen.getByRole('region', { name: 'My Applications' }));
    const demo = within(screen.getByRole('region', { name: 'Demo Administration Dashboard' }));
    expect(demo.queryByText("Clear today's applications")).toBeNull();
    fireEvent.click(screen.getByRole('checkbox', { name: 'Demo Admin Mode' }));
    const open = () => fireEvent.click(demo.getByRole('button', { name: "Clear today's applications" }));
    open();
    fireEvent.click(demo.getByRole('button', { name: 'Keep applications' }));
    expect(findRequest(today.id)).not.toBeNull();
    open();
    fireEvent.click(demo.getByRole('button', { name: "Delete today's applications" }));
    expect(demo.getByText('Cleared 1 demo application.')).toBeTruthy();
    expect(mine.queryByText(/#1002/)).toBeNull();
    expect(demo.queryByText(/#1002/)).toBeNull();
    expect(mine.getByText(/#1001/)).toBeTruthy();
    expect(findRequest('998')).not.toBeNull();
    expect(findRequest(older.id)).not.toBeNull();
    expect(findRequest(today.id)).toBeNull();
    expect(newRecord().applicationNumber).toBe('1003');
  });
});
