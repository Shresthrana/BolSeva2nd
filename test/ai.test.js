import { Readable } from 'node:stream';
import { describe, expect, it, vi } from 'vitest';
import { createGeminiMiddleware } from '../server/gemini.js';
import { aiRequest, applyAiReply } from '../src/ai.js';
import { listRequests } from '../src/apps.js';
import { fresh, handle } from '../src/engine.js';

const sample = 'People at home call me Sushmita. I turned sixty-five last month and we bring in one lakh a year.';
const reply = {
  certainty: 'clear', service: 'none',
  fields: [
    { field: 'name', value: 'Sushmita', quote: 'call me Sushmita' },
    { field: 'age', value: '65', quote: 'sixty-five' },
    { field: 'annualIncome', value: '100000', quote: 'one lakh' },
  ],
};

describe('AI fallback workflow', () => {
  it('fills only missing fields backed by the current message and still requires confirmation', () => {
    localStorage.clear();
    const started = handle(fresh(), { cmd: 'prepare', value: 'scheme_pension' }, 'en');
    const previous = handle(started.state, { text: 'State Karnataka' }, 'en').state;
    const input = { text: sample };
    const local = handle(previous, input, 'en');
    const request = aiRequest(previous, local, input);
    expect(request.fields).toEqual(['name', 'age', 'annualIncome']);
    expect(applyAiReply(local, request, { certainty: 'uncertain' }, 'en')).toBe(local);
    const assisted = applyAiReply(local, request, {
      ...reply, service: 'doc_aadhaar_new',
      fields: [...reply.fields,
        { field: 'age', value: '99', quote: 'sixty-five' },
        { field: 'state', value: 'Delhi', quote: 'People' }],
    }, 'en');
    expect(assisted.state.form).toMatchObject({
      id: 'scheme_pension', stage: 'review',
      fields: { name: 'Sushmita', age: 65, state: 'Karnataka', annualIncome: 100000 },
    });
    expect(listRequests()).toHaveLength(0);
    handle(assisted.state, { cmd: 'confirm' }, 'en');
    expect(listRequests()[0].fields.name).toBe('Sushmita');
  });

  it('keeps local successes, sensitive turns and confirmation out of the fallback', () => {
    const started = handle(fresh(), { cmd: 'prepare', value: 'scheme_pension' }, 'en').state;
    for (const input of [
      { text: 'Name Sushmita' }, { text: 'My Aadhaar number is 1234-5678-9012' },
      { text: 'My phone was stolen' }, { cmd: 'confirm' },
    ]) {
      const local = handle(started, input, 'en');
      expect(aiRequest(started, local, input)).toBeNull();
    }
  });

  it('can resolve an unfamiliar service request using only the known catalog', () => {
    const previous = fresh();
    const input = { text: 'Something to prove that I live in this district' };
    const local = handle(previous, input, 'en');
    const request = aiRequest(previous, local, input);
    expect(request.service).toBeNull();
    expect(applyAiReply(local, request, { certainty: 'clear', service: 'emergency' }, 'en')).toBe(local);
    expect(applyAiReply(local, request, { certainty: 'clear', service: 'doc:menu:residence' }, 'en').msgs[0].text).toContain('Residence Certificate');
  });
});

function send(middleware, body, options = {}) {
  const req = Readable.from([Buffer.from(JSON.stringify(body ?? {}))]);
  req.headers = { host: 'localhost:3000', origin: 'http://localhost:3000', 'content-type': 'application/json', ...options.headers };
  req.method = options.method || 'POST';
  return new Promise((resolve, reject) => {
    let status;
    middleware(req, {
      writeHead: (code) => { status = code; },
      end: (text) => resolve({ status, data: JSON.parse(text) }),
    }).catch(reject);
  });
}

describe('Gemini server endpoint', () => {
  it('uses the server-side key, a fixed provider origin and a structured response', async () => {
    const fetchImpl = vi.fn(async () => ({ ok: true, json: async () => ({
      candidates: [{ finishReason: 'STOP', content: { parts: [{ text: JSON.stringify(reply) }] } }],
    }) }));
    const middleware = createGeminiMiddleware({ apiKey: 'test-key', fetchImpl });
    const result = await send(middleware, { text: sample, service: 'scheme_pension', fields: ['name', 'age'] });
    expect(result).toMatchObject({ status: 200, data: { certainty: 'clear', fields: reply.fields.slice(0, 2) } });
    expect(JSON.stringify(result)).not.toContain('test-key');
    const [url, options] = fetchImpl.mock.calls[0];
    expect(url).toBe('https://generativelanguage.googleapis.com/v1beta/models/gemini-3.1-flash-lite:generateContent');
    expect(options.headers['x-goog-api-key']).toBe('test-key');
    expect(JSON.parse(options.body).generationConfig.responseJsonSchema.type).toBe('object');
  });

  it('stays disabled without a key and rejects nonlocal or sensitive requests before calling Gemini', async () => {
    const fetchImpl = vi.fn();
    const body = { text: sample, service: 'scheme_pension', fields: ['name'] };
    const disabled = createGeminiMiddleware({ fetchImpl });
    expect(await send(disabled, null, { method: 'GET' })).toEqual({ status: 200, data: { enabled: false } });
    expect((await send(disabled, body)).status).toBe(503);
    const enabled = createGeminiMiddleware({ apiKey: 'test-key', fetchImpl });
    expect((await send(enabled, body, { headers: { origin: 'https://other.example' } })).status).toBe(403);
    expect((await send(enabled, { ...body, text: 'Aadhaar number 1234-5678-9012' })).status).toBe(400);
    expect((await send(enabled, { ...body, text: 'मेरा मोबाइल नंबर ९८७६५४३२१० है' })).status).toBe(400);
    expect(fetchImpl).not.toHaveBeenCalled();
  });
});
