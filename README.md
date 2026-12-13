# BolSeva

BolSeva is a Hindi, English and Hinglish voice-and-text assistant for exploring services and preparing fictional applications. Registrations, complaint references and status changes are simulated.

## Run locally

Use Node.js 20, which matches the Docker image.

```sh
npm ci
npm run dev
```

Open [localhost:3000](http://localhost:3000). No .env file or API key is required.

```sh
npm test
npm run build
```

The suite uses Vitest and jsdom. Speech recognition tests use a mock of the browser speech interface.

## Run with Docker

```sh
docker compose up --build
```

Open [localhost:3000](http://localhost:3000). To stop a detached service, run `docker compose down`.

## Optional Gemini fallback

1. Create a Gemini API key in [Google AI Studio](https://aistudio.google.com/apikey).
2. Copy `.env.example` to `.env` and set `GEMINI_API_KEY` there. `GEMINI_MODEL` defaults to `gemini-3.1-flash-lite`. Keep `.env` local and outside Git.
3. Restart `npm run dev` or use `docker compose up -d --build`. Open [localhost:3000](http://localhost:3000) and enable **Use Gemini when needed**. The toggle starts off each time you reload.

BolSeva tries its local rules first. Gemini can suggest a supported service or extract missing fields from a difficult message. The app checks suggestions against the message and form rules. The existing review and confirmation step still controls saving.

Use fictional details. The fallback sends the current text and form context to Google. It sends no audio or prior application data and skips detected sensitive identifiers and police complaints. The app works without the key or if Gemini is unavailable. Gemini runs through Vite's local middleware in development and in `npm run preview` after `npm run build`. A static deployment uses only the local rules unless it has a separate backend integration.

## Supported services

| Section | Categories |
| --- | --- |
| Government Documents | Aadhaar Card, Driving Licence, Residence Certificate, Income Certificate |
| Government Jobs | UPSC Civil Services, Railway Recruitment, SBI Bank Jobs, Police Recruitment, Defence Recruitment |
| Government Schemes | Farmer Schemes (PM-KISAN), Senior Citizen Schemes (Old Age Pension), Girl Child Schemes (Sukanya Samriddhi), Housing Schemes (PMAY-Gramin) |
| Complaint Registration | Theft, Harassment, Attack, Assault |

You can speak or type. Try “Mujhe income certificate banwana hai. Mera naam Rahul Sharma hai, meri age 23 saal hai, main Gurgaon Haryana mein rehta hoon, mera district Gurgaon hai aur meri annual family income teen lakh rupaye hai.” Review the populated form. Say “naam badlo” or use Edit to correct it, then confirm. For a demo complaint, include the date, location and time if known. Call **112** for immediate help in India.

Recruitment posts and eligibility summaries are examples. Follow the link for the specific official recruitment notice. For document updates see [UIDAI](https://uidai.gov.in/en/updating-data-on-aadhaar) or [Parivahan](https://parivahan.gov.in/). For Sukanya account opening see [India Post](https://www.indiapost.gov.in/banking-services/savings).

## Demonstrate status synchronization

1. Confirm a new application. Its first status is **Submitted**. A fresh profile starts new applications at **1001**.
2. Enable **Demo Admin Mode**. Open **My Applications → Update status** and save **Under Review**.
3. Open **Demo Data** and search by number, applicant or service. Use **Edit status** to save **Accepted**, then **Rejected**. Open **Status history** to see the transitions.
4. Ask “Application number 1001 ka status kya hai?” You can also say “ek hazaar ek” or “one zero zero one”. The assistant reads the latest status.
5. With Demo Admin Mode enabled, say “Application 1001 ko accept kar do” and confirm the proposed change.

To empty the demo database, choose **Demo Data → Clear All Data** and confirm. This removes sample records, applications, complaints and status history. The empty state persists after reload, and new applications continue the existing number sequence. **Clear today's applications** in Demo Admin Mode remains available for a narrower cleanup.

Say a supported scheme or job name, such as “ओल्ड एज पेंशन”, “यू पी एस सी” or “एस बी आई बैंक”, to open its information directly.

## Persistence and limits

- Data lives in localStorage for the same browser profile and origin. The sequence, details, timestamps, remarks and history survive refresh and browser restarts. Browser storage does not synchronize across devices.
- Supported applications migrate from the previous demo store. Historic prefixed references remain valid aliases. Prior storage keys remain available for recovery.
- Demo Admin Mode is a session toggle for simulation. A government integration would require server-side identity, authorization and a transactional number allocator.
- Voice extraction is rule-based. You can correct fields before confirmation. Speech availability depends on browser support, permissions and occasionally the browser vendor’s online speech service. Text input follows the same workflow.
- Enter fictional details only. The demo masks recognized phone numbers and removes obvious credential patterns. Use official portals for real applications and authorities for police reports.
