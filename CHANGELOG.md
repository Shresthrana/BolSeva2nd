# Changelog

- Added confirmed cleanup of applications created today from Demo Admin Mode and improved direct voice lookup for supported scheme and job names in Hindi and English.

## Service simplification and demo application management

- Restricted the catalogue to four documents, five recruitment categories, four schemes and four complaint categories.
- Extended one-shot extraction for income certificates, preferred job posts and complaint details. Added category clarification and editable reviews.
- Unified application records, sequential numbers, timestamps, remarks and status history in browser-local storage.
- Added synchronized status editing, search and filters in the Demo Administration Dashboard, and confirmed voice editing in Demo Admin Mode.
- Added spoken numeric lookup and revised setup documentation and regression coverage.

## 2.0 (lean core of the advanced upgrade)
- Added schema-driven voice-to-form engine (`src/forms.js`): multi-field extraction from one sentence, missing-field detection, validation, voice corrections ("naam change karo", "income 3 lakh nahi, 4 lakh hai"), undo, cancel, review + explicit confirmation.
- Added Aadhaar address update, PAN correction, UPSC Civil Services preparation (with preliminary eligibility screening) and multi-field Income Certificate.
- Added local request store (`src/apps.js`): BOL-DOC/JOB/SVC-#### assistance IDs, My Applications dashboard, download summary, cancel, clear-my-data.
- Official portal links (UIDAI, UPSC, Income Tax, UMANG, 112) and clear "not an official submission" wording.
- Privacy: Aadhaar/PAN/OTP numbers are refused, phone numbers masked, no sensitive data in localStorage.
- Number words (teen, teis, tees...) parsed without mixing up spellings.

## 2.1
- Police complaint module: classification (assault, threats, theft, cyber fraud, harassment, missing person, domestic violence, disputes), safety question for violent incidents, 112 emergency card, verbatim description, complaint DRAFT (never an FIR), BOL-CMP ids.

## 2.2
- Documents module: Aadhaar, PAN, voter ID, driving licence, passport, ration card, caste/domicile/EWS/birth/death/disability certificates. Loose phrasings ("adhar card update") open a menu showing only applicable options; update name/address/mobile/DOB, lost, new, documents, eligibility, steps, portal, status.
- Switching to a different request mid-form now works.

## 3.0
- Jobs directory (19 categories) with search, details, eligibility screening and voice application preparation.
- Services directory (14), scheme eligibility screening, MGNREGA/PM Vishwakarma/NSP/widow & disability pension, scheme application assistance, public grievance drafts.
- Dashboard: sections, universal search, My Applications (continue/edit/cancel/ready/download), microphone consent prompt, updated disclaimer.
- Income certificate now always uses the schema-driven form (BOL-SVC ids). Architecture doc added.
