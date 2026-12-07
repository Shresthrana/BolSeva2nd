// Thin wrappers over the browser Web Speech APIs. Only ONE recognition session can be active at a time.
const W = typeof window !== 'undefined' ? window : {};
const SR = W.SpeechRecognition || W.webkitSpeechRecognition;
export const srSupported = !!SR;
let active = null;

export function abortListen() {
  if (!active) return;
  const a = active; active = null; a.aborted = true;
  try { a.r.abort(); } catch { /* already stopped */ }
}
// Callbacks: onInterim(text), onFinal(alternatives[], confidence), onError(code), onEnd() (only if not aborted).
export function startListening(lang, { onInterim, onFinal, onError, onEnd }) {
  abortListen();
  const me = { r: new SR(), aborted: false, got: false };
  active = me;
  const live = () => active === me && !me.aborted;
  me.r.lang = lang; me.r.continuous = false; me.r.interimResults = true; me.r.maxAlternatives = 3;
  me.r.onresult = (e) => {
    if (!live()) return;
    const res = e.results[e.results.length - 1];
    if (res.isFinal) { me.got = true; onFinal([...res].map((a) => a.transcript.trim()).filter(Boolean), res[0].confidence); } else onInterim && onInterim(res[0].transcript);
  };
  me.r.onerror = (e) => { if (!live() || e.error === 'aborted') return; me.got = true; onError(e.error); };
  me.r.onend = () => { if (live() && !me.got) { me.got = true; onError('no-speech'); } if (active === me) active = null; onEnd && onEnd(); };
  try { me.r.start(); } catch { active = null; onError('start-failed'); }
  return me;
}

// ---- Text to speech ----
const synth = W.speechSynthesis;
let voices = [];
const listeners = new Set();
if (synth) {
  const load = () => { voices = synth.getVoices(); listeners.forEach((f) => f()); };
  load();
  if (synth.addEventListener) synth.addEventListener('voiceschanged', load);
}
export const onVoicesChange = (f) => { listeners.add(f); return () => listeners.delete(f); };
export const hasVoice = (prefix) => voices.some((v) => v.lang.toLowerCase().replace('_', '-').startsWith(prefix));
const pick = (lang) => voices.find((v) => v.lang.toLowerCase().replace('_', '-') === lang.toLowerCase()) || voices.find((v) => v.lang.toLowerCase().startsWith(lang.slice(0, 2).toLowerCase()));

export const stopSpeak = () => { if (synth) synth.cancel(); };
export function speak(text) {
  return new Promise((resolve) => {
    if (!synth || !text) return resolve();
    synth.cancel();
    const lang = /[\u0900-\u097F]/.test(text) ? 'hi-IN' : 'en-IN'; // Devanagari -> Hindi voice; Roman Hinglish reads best with an Indian-English voice
    const parts = text.split(/(?<=[.?!।])\s+/).filter(Boolean);       // short chunks avoid Chrome cutting off long utterances
    let i = 0, finished = false;
    const done = () => { if (!finished) { finished = true; clearTimeout(guard); resolve(); } };
    const guard = setTimeout(done, 30000);
    const next = () => {
      if (finished) return;
      if (i >= parts.length) return done();
      const u = new SpeechSynthesisUtterance(parts[i++]);
      u.lang = lang; u.rate = 0.92;
      const v = pick(lang); if (v) u.voice = v;
      u.onend = next; u.onerror = done;
      synth.speak(u);
    };
    next();
  });
}
