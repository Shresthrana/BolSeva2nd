# BolSeva architecture

```
User voice / text  (Hindi · English · Hinglish)
        │
 speech.js  — Web Speech API (single recognition session, consent first) + SpeechSynthesis
        │
 engine.js  — router + conversation state (repeat, back, cancel, interrupts, drafts)
        │            ├─ nlu.js     script folding, dictionary, fuzzy match, intents, numbers, reference numbers
        │            └─ legacy flows: payment/application status, scheme details & registration steps, civic complaints
        │
 forms.js   — schema-driven voice-to-form engine
        │        SERVICES = fields + portal + official-procedure text (+ optional `when`, `results`, `job`, `choice`)
        │        route() → extract() multi-field → validate → corrections/undo → review → explicit confirm
        │        catalogues: DOCS (14 documents), POLICE categories, JOBS (19), SERVICE_DIR (14), schemes + RULES
        │
 catalog.js — JSON-style sample data (jobs, services, extra schemes, eligibility rules). Not live data.
        │
 apps.js    — Application & Ticket Manager (localStorage, non-sensitive only): BOL-<TYPE>-#### IDs, statuses, drafts, masking
        │
 ├─ Local request tracking (My Applications: continue, edit, cancel, download summary, mark ready)
 └─ Official government portal (link-out only)
```

## Adding a service
Add an entry to `SERVICES` (or a row in `SERVICE_DIR` / `JOBS` / `DOCS`): list the fields, portal and official-procedure text; add keywords. Extraction, validation, corrections, review, confirmation, tickets and the dashboard work automatically.

## Integration adapter (future)
`PORTALS`/`portal` fields are link-outs only. An authorised API integration would be added behind `commit()` in `forms.js` and could set `Official submission verified` only after the authority confirms. No CAPTCHA, OTP, login or biometric automation is implemented or planned.

## Privacy rules enforced in code
Aadhaar-like 12-digit numbers, PAN patterns and OTPs are refused and stripped (`apps.js: hasSensitive`); phone numbers are masked before storage; only non-sensitive demo fields are stored; microphone needs consent; no network calls other than loading the page and Google Fonts; no console logging of personal data.

## What is rule-based
All understanding is deterministic rules and dictionaries (no trained model, no paid API, no keys).
