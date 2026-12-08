# Architecture

- speech.js owns the browser speech recognition and synthesis lifecycle. App.jsx sends voice and text through the same conversation engine.
- nlu.js normalizes input and spoken references. engine.js routes service requests, status lookups and confirmed Demo Admin Mode updates.
- forms.js owns the supported schemas and common collection, correction and confirmation flow. catalog.js and data.js provide sample guidance and read views.
- apps.js owns a persistent application envelope containing all application records and the application-number high-water mark. It migrates older records, resolves legacy aliases, and tracks status and remarks changes.
- Both dashboards use the same application snapshot and refresh it after mutations. Each assistant lookup reads current persisted data.
- Docker Compose serves the Vite application on port 3000 using Node.js 20.
