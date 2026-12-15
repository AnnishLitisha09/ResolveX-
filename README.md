# ResolveX-

**ResolveX — Intelligent Community Incident Intelligence & Resolution Platform**

## Phase 1 Foundation

- **Frontend (`client/`):** React, Vite, Tailwind CSS, React Router, Axios, Socket.IO client, Vitest + Testing Library
- **Backend (`server/`):** Node.js, Express, Mongoose, Zod, Socket.IO, Helmet, CORS, Morgan, Rate Limiting, Vitest + Supertest

## Quick Start (PowerShell)

```powershell
npm run install:all
Copy-Item server\.env.example server\.env
Copy-Item client\.env.example client\.env
npm run dev
```

## Scripts

- `npm run dev` — Run backend and frontend concurrently
- `npm test` — Run backend and frontend test suites
- `npm run build` — Build frontend production bundle
- `npm start` — Start backend server in production mode
