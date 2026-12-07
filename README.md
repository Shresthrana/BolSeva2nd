# BolSeva — voice-first government service assistant (demo)
**Demo Prototype — Not an Official Government Portal.** BolSeva is an independent government service assistance prototype. Applications and reference numbers generated in demo mode are not official government submissions. All data is fictional and stays in your browser.

## Run
    docker compose up --build        # open http://localhost:3000
    # or: npm install && npm run dev
    npm test                         # 217 automated tests
    npm run build

No API keys, no `.env`, no paid services. Voice uses the browser Web Speech API (Chrome/Edge/Android Chrome; `localhost` or HTTPS; microphone consent prompt). Without it, the text box runs the same conversation.

## What it does
| Area | Examples (say or type) |
|---|---|
| Documents (Aadhaar, PAN, voter ID, licence, passport, ration, caste/domicile/EWS/birth/death/disability) | "adhar card update", "Aadhaar mein address change karwana hai", "driving licence kho gaya" — only applicable options are shown; official procedure **or** BolSeva-assisted request |
| Jobs (UPSC CSE/CDS/NDA, SSC, Railway, Banking, PSC, police, defence, teaching, engineering, IT, PSU) | "Mujhe sarkari naukri chahiye", "UPSC ke baare mein batao", "Mera naam Rahul Sharma hai, age 23, B.Tech Computer Science, Haryana se, IAS ke liye apply karna hai" |
| Services directory | "scholarship", "e-shram labour registration", "Udyam registration karna hai", income certificate with multi-field sentence |
| Schemes | "Main farmer hoon aur schemes ke baare mein batao" (eligibility questions, preliminary result), "PM Kisan ke liye application taiyaar karo", registration steps |
| Complaints | police (assault, theft, cyber fraud, threats…) with safety question + 112, civic (streetlight, garbage…), public grievance draft |
| Control | "Mera naam change karo", "Income 3 lakh nahi, 4 lakh hai", "pichla answer hata do", "form dikhao", "cancel", "repeat that", "go back", "start again" |
| My Applications | BOL-DOC/JOB/SVC/SCH/CMP-#### assistance IDs, statuses, continue drafts, edit, cancel, download summary, official portal links, "Clear my data" |

## Honest limits
Rule-based language understanding (not a trained model). Jobs/services/scheme details are **sample data**, never live vacancies, fees or deadlines. Eligibility results are preliminary. A complaint is a **draft/local ticket — never an FIR**. Nothing is submitted to any government system; there is no OTP/login/CAPTCHA/biometric automation. Real-microphone accuracy depends on the browser's recogniser.

## Files
`src/nlu.js` language · `src/engine.js` router/conversation · `src/forms.js` voice-to-form engine · `src/catalog.js` sample data · `src/apps.js` tickets · `src/speech.js` speech · `src/App.jsx` UI · `test/` · see `ARCHITECTURE.md`, `CHANGELOG.md`.

## Built with Wispr Flow
<!-- Fill in honestly: which prompts/specs you dictated with Wispr Flow, into which tools, with a screenshot or demo-video timestamp. -->
