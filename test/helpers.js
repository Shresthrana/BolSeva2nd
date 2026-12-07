import { handle, fresh } from '../src/engine.js';
// Tiny chat driver: each say() goes through the same engine the UI uses.
export function chat(lang = 'hl') {
  let s = fresh(), out = [];
  const api = {
    say(inp, l = lang) { const r = handle(s, typeof inp === 'string' ? { text: inp, alts: [inp] } : inp, l); s = r.state; out = r.msgs; return r.msgs.map((m) => m.text).join(' | '); },
    get state() { return s; },
    get msgs() { return out; },
  };
  return api;
}
