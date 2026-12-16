# ResolveX — Intelligent Community Incident Intelligence & Resolution Platform

ResolveX is a full-stack MERN civic incident reporting, rule-based triage intelligence, dispatch, SLA escalation, and analytics platform built for citizens, municipal department administrators, and field workers.

---

## Problem Statement

Municipalities and campus/community operations often receive fragmented issue reports across disconnected channels:
- **Duplicate noise:** Multiple residents report the same pothole or burst pipe without consolidation, diluting crew capacity while losing individual reporter evidence.
- **Opaque prioritization:** Urgency is triaged ad hoc instead of using transparent, auditable factors.
- **Blind dispatch & missed SLAs:** Dispatchers lack skill/workload/proximity visibility, and overdue cases sit unnoticed without automated escalation.
- **No live feedback loop:** Citizens lack real-time visibility from submission to field resolution with verified photographic proof.

ResolveX addresses these gaps with preserved individual citizen `Report` records linked to consolidated `Incident`s, explainable deterministic intelligence algorithms, automated UTC SLA monitoring, Socket.IO real-time updates, and MongoDB-aggregated operational dashboards.

---

## Technologies Used

| Layer | Technologies |
| --- | --- |
| **Frontend** | React 18, Vite, Tailwind CSS v4, React Router, Axios, Recharts, React Leaflet + OpenStreetMap, Socket.IO Client |
| **Backend** | Node.js, Express.js, Socket.IO, Zod, Multer, Helmet, CORS, Express Rate Limit |
| **Database & Storage** | MongoDB Atlas + Mongoose (11 models), Cloudinary Media Storage |
| **Auth & Security** | JWT (`jsonwebtoken`), `bcryptjs`, `RevokedToken` TTL revocation, recursive NoSQL key sanitization |
| **Testing & Tooling** | Vitest, Supertest, `mongodb-memory-server`, React Testing Library, `jsdom` |

---

## Key Features

- **Role-Based Access Control (RBAC):** Secure JWT authentication with bcrypt password hashing, stateless token revocation (`RevokedToken` TTL collection), rate limiting, and strict route/object ownership checks for `CITIZEN`, `DEPARTMENT_ADMIN`, and `FIELD_WORKER`.
- **Interactive Geo-Reporting & Cloudinary Evidence:** Citizens select coordinates on an OpenStreetMap Leaflet picker and upload up to 5 validated JPEG/PNG/WebP images (5 MB limit + magic-byte signature verification) stored on Cloudinary.
- **Preserved Report + Consolidated Incident Architecture:** Individual citizen `Report`s stay intact with original author, text, location, and images, even when linked to a consolidated parent `Incident`.
- **Explainable Rule-Based Intelligence Engine (Non-AI / Non-ML):**
  - *Duplicate Incident Detection:* Jaccard text + Haversine geo + category + time window scoring (`0.40/0.30/0.20/0.10`), never auto-merging without confirmation.
  - *Explainable Priority Scoring:* Weighted `0–100` score across severity, affected population, urgency, age, and linked report count with persisted breakdown.
  - *Worker Recommendation Ranking:* Ranks active, available workers across skills, open workload, Haversine distance, and availability without auto-assigning.
- **Field Worker Dispatch & Real-Time Updates:** `ASSIGNED -> ACCEPTED -> IN_PROGRESS -> COMPLETED` (or `REJECTED` with reason), before/after photo proof uploads, persistent inbox `Notification`s, and authenticated room-scoped Socket.IO events (`incident:created`, `incident:updated`, `incident:assigned`, `incident:escalated`, `notification:new`, `dashboard:refresh`).
- **UTC SLA Monitoring & Idempotent Escalation Engine:** Configurable `SlaPolicy` demonstration defaults (`4h / 12h / 24h / 72h`), distinct `responseDeadline` vs. `resolutionDeadline`, scheduled UTC checks (`75%` warning, `100%` overdue, `125%` escalation), and unique-indexed `EscalationRecord` audit history.
- **Recharts Analytics & Interactive Map:** Server-side MongoDB aggregations with UTC date filters, daily/weekly trends, department performance, worker workload, and priority-styled Leaflet map markers filtered strictly to valid coordinates.

---

## User Roles

| Role | Access Scope |
| --- | --- |
| `CITIZEN` | Register publicly, submit geo-tagged reports, confirm duplicate suggestions on own drafts/reports, view incident map, track live status & notifications. |
| `DEPARTMENT_ADMIN` | Triage all incidents, configure SLA policies, trigger manual SLA checks, run intelligence recalculation & worker assignment recommendations, provision field workers, inspect analytics & overdue queues. |
| `FIELD_WORKER` | Provisioned by admin; view assigned work orders, toggle availability, accept or reject tasks with reason, log investigation notes, upload before/after proof photos, and complete repairs. |

---

## Live Demonstration & Implemented Views

All core user interfaces are routed in [client/src/App.jsx](client/src/App.jsx). Start the app locally (`npm run dev`) with the seeded Atlas demo data to walk through every role end-to-end:

1. **Auth Showcase (`/login`, `/register`):** Standalone split-screen `AuthLayout` with password strength checks and dev quick-fill buttons for Demo Admin, Demo Citizen, and Demo Field Worker.
2. **Citizen Portal (`/citizen`, `/citizen/report`, `/citizen/map`, `/citizen/incidents/:id`):** Interactive Leaflet map location picker, Cloudinary evidence upload (JPEG/PNG/WebP), duplicate draft/report suggestions, live status badges, and timeline history.
3. **Admin Portal (`/admin`, `/admin/sla`, `/admin/analytics`, `/admin/map`, `/admin/users`, `/admin/incidents/:id`):** Filterable triage table, explainable 0–100 priority breakdown & worker recommendations, SLA policy editor & escalation audit queue, Recharts server-aggregated analytics (`daily`/`weekly`, dual-axis department performance, worker workload), and OpenStreetMap pin explorer.
4. **Worker Portal (`/worker`, `/worker/map`, `/worker/tasks/:id`):** Work-order acceptance/rejection (`rejectionReason` persisted), Google Maps directions link, status progression (`ASSIGNED -> ACCEPTED -> IN_PROGRESS -> COMPLETED`), investigation notes, and before/after proof photo uploads.

---

## Architecture Diagram

```mermaid
flowchart TB
  Browser["React 18 + Vite + Tailwind + Leaflet + Recharts"] -->|REST HTTPS + JWT| Express["Express.js API (Helmet, CORS, RateLimit, Sanitizer, Zod)"]
  Browser <-->|Socket.IO + JWT Auth| Express
  Express --> Services["Domain Services + Explainable Intelligence + SLA Engine"]
  Services --> Mongo[("MongoDB Atlas + Mongoose")]
  Services --> Cloudinary["Cloudinary Media Storage"]
  Scheduler["Scheduled UTC SLA Escalation Job"] --> Services
```

See [docs/architecture.md](docs/architecture.md) for detailed layer responsibilities and database schemas.

---

## Database Design

Ten Mongoose collections enforce indexes, enums, and unique constraints:
1. `users` (`email` unique, `role`, `skills`, `isAvailable`, `isActive`)
2. `revokedtokens` (`jti`, TTL expiration index)
3. `incidents` (`priorityScore`, `priorityLevel`, `priorityBreakdown`, `status`, `slaDeadline`, `isOverdue`, `escalationLevel`, `reportCount`)
4. `reports` (`incidentId`, `citizenId`, preserved evidence & coordinates)
5. `incidentactivities` (chronological status, SLA, assignment, and admin note audit trail)
6. `assignments` (`incidentId`, `workerId`, `status`, `beforeImages`, `afterImages`, `investigationNotes`, `rejectionReason`)
7. `notifications` (`recipientId`, `type`, `isRead`, `relatedIncidentId`)
8. `slapolicies` (`priorityLevel` unique, `responseHours`, `resolutionHours`, `75/100/125` thresholds)
9. `incidentslas` (`incidentId` unique, `responseDeadline`, `resolutionDeadline`, `warningSentAt`, `overdueMarkedAt`, `escalatedAt`, `respondedAt`, `resolvedAt`)
10. `escalationrecords` (unique compound index `{ incidentSlaId, eventType, escalationLevel }`)

---

## Intelligence & SLA Formulas

All intelligence algorithms are **deterministic and explainable** (no external AI APIs or machine learning):

- **Duplicate Similarity ($0\text{–}1$, default threshold $0.65$):**
  $$D = 0.40(\text{textJaccard}_{\text{unigram+bigram}}) + 0.30(\text{geoProximity}_{\text{per-category}}) + 0.20(\text{categoryMatrix}) + 0.10(\text{timeProximity}_{\text{per-category}})$$
  *(Includes domain stop words, neutral $0.5$ fallback when coordinates are missing, MongoDB bounding-box pre-filter, and same-citizen exclusion.)*
- **Priority Score ($0\text{–}100$):**
  $$P = 0.35(\text{severity}) + 0.25(\text{affectedPopulation}) + 0.20(\text{urgency}) + 0.10(\text{age}) + 0.10(\text{communitySupport})$$
  Levels: `CRITICAL` ($80\text{–}100$), `HIGH` ($60\text{–}79$), `MEDIUM` ($35\text{–}59$), `LOW` ($0\text{–}34$).
- **Worker Recommendation ($0\text{–}100$):**
  $$S = 0.40(\text{skillsMatch}) + 0.30(\text{workloadSuitability}) + 0.20(\text{distance}_{20\text{km}}) + 0.10(\text{availability})$$
- **SLA Demonstration Defaults** (*not real-world municipal standards*): `CRITICAL: 1h resp / 4h res`, `HIGH: 3h / 12h`, `MEDIUM: 6h / 24h`, `LOW: 12h / 72h`, checked in UTC at `75%` warning, `100%` overdue, and `125%` escalation.

Detailed formulas and edge cases: [docs/INTELLIGENCE_ENGINE.md](docs/INTELLIGENCE_ENGINE.md) | [docs/SLA_AND_ESCALATION.md](docs/SLA_AND_ESCALATION.md).

---

## API Documentation

Full endpoint reference and Socket.IO contract: [docs/api-documentation.md](docs/api-documentation.md).

---

## Local Installation & Running (PowerShell)

```powershell
# 1. Install root, server, and client dependencies
npm run install:all

# 2. Configure environment variables
Copy-Item server\.env.example server\.env
Copy-Item client\.env.example client\.env
# Edit server\.env with your MONGO_URI, 32+ char JWT_SECRET, and Cloudinary credentials

# 3. Seed admin only OR full demonstration dataset (development only)
npm run seed:demo

# 4. Run Express API (port 5000) and Vite React client (port 5173)
npm run dev
```

---

## Environment Variables

### Backend (`server/.env`)

| Variable | Required | Description |
| --- | --- | --- |
| `NODE_ENV` | Yes | `development`, `test`, or `production` |
| `PORT` | Yes | HTTP & Socket.IO listening port (`5000` local, `10000` Render) |
| `MONGO_URI` | Prod | MongoDB Atlas connection string |
| `CLIENT_URL` | Yes | Comma-separated allowed CORS/Socket.IO origins (e.g., Vercel URL) |
| `JWT_SECRET` | Yes | Secret string ($\ge 32$ chars enforced in production) |
| `JWT_EXPIRES_IN` | No | Token TTL (default `7d`) |
| `BCRYPT_SALT_ROUNDS` | No | Hashing cost factor (default `12`) |
| `CLOUDINARY_CLOUD_NAME` | Uploads | Cloudinary cloud identifier |
| `CLOUDINARY_API_KEY` | Uploads | Cloudinary API key |
| `CLOUDINARY_API_SECRET` | Uploads | Cloudinary API secret |
| `SLA_CHECK_INTERVAL_MS` | No | Scheduled UTC SLA sweep interval in ms (default `60000`) |
| `SEED_ADMIN_*` | Seeding | Admin credentials for `npm run seed:admin` / `npm run seed:demo` |

### Frontend (`client/.env`)

| Variable | Description |
| --- | --- |
| `VITE_API_BASE_URL` | Backend REST base URL (e.g., `http://localhost:5000/api` or `https://your-api.onrender.com/api`) |
| `VITE_SOCKET_URL` | Backend WebSocket base URL (falls back to `VITE_API_BASE_URL` origin if omitted) |
| `VITE_APP_NAME` | UI brand title (`ResolveX`) |

---

## Development-Only Demo Credentials

> **Security Warning:** These credentials are strictly for **local development and assessment evaluation** created by `npm run seed:demo`. Never reuse demo passwords in production; `seedDemo.js` refuses execution when `NODE_ENV=production`.

| Role | Email | Password | Notes |
| --- | --- | --- | --- |
| `DEPARTMENT_ADMIN` | `demo.admin@resolvex.local` (plus `SEED_ADMIN_EMAIL`) | `AdminDemo123!` | Full triage, SLA, analytics, and worker management |
| `CITIZEN` | `citizen.one@resolvex.local` (also `two`, `three`) | `CitizenDemo123!` | Linked reports on overdue Connaught pipeline incident |
| `FIELD_WORKER` | `worker.roads@resolvex.local` | `WorkerDemo123!` | Skills: Road Damage, Drainage Problem (2 active tasks) |
| `FIELD_WORKER` | `worker.water@resolvex.local` | `WorkerDemo123!` | Skills: Water Leakage, Drainage Problem (1 active task) |
| `FIELD_WORKER` | `worker.electrical@resolvex.local` | `WorkerDemo123!` | Skills: Streetlight Failure, Public Safety (0 active tasks) |
| `FIELD_WORKER` | `worker.sanitation@resolvex.local` | `WorkerDemo123!` | Skills: Garbage / Waste, Other (1 completed task) |

---

## Testing

See [docs/testing.md](docs/testing.md) for the complete test inventory.

```powershell
# Backend unit + Supertest/MongoMemoryServer integration tests
npm --prefix server test

# Frontend Vitest + React Testing Library tests
npm --prefix client test

# Verify production bundle
npm --prefix client run build
```

---

## Deployment Preparation (Vercel + Render + MongoDB Atlas)

The repository is configured for split production hosting (not yet live-hosted on Render/Vercel until you connect your accounts):

1. **MongoDB Atlas:** Create cluster, configure IP allowlist (`0.0.0.0/0` or Render egress IPs) and database user, copy `MONGO_URI`.
2. **Backend on Render (`render.yaml`):**
   - Root Directory: `server`
   - Build Command: `npm install`
   - Start Command: `npm start`
   - Health Check Path: `/api/health`
   - Set environment variables: `NODE_ENV=production`, `MONGO_URI`, `JWT_SECRET`, `CLIENT_URL=https://<your-vercel-app>.vercel.app`, `CLOUDINARY_*`.
3. **Frontend on Vercel (`client/vercel.json`):**
   - Root Directory: `client`
   - Framework Preset: `Vite` (Build Command `npm run build`, Output Directory `dist`)
   - SPA fallback rewrites all routes to `/index.html` via `client/vercel.json`.
   - Set environment variables: `VITE_API_BASE_URL=https://<your-render-service>.onrender.com/api` and `VITE_SOCKET_URL=https://<your-render-service>.onrender.com`.

---

## Code0 & AI-Assisted Development Experience

Development followed an iterative **human-verified engineering loop** using Code0 VS Code Extension outputs (saved under `analysis/`) and interactive AI pair programming. Every generated change was inspected, benchmarked against requirements, and validated with automated Vitest suites before acceptance:

1. **Mongoose Schema & Indexing Audit (`analysis/Schema_Issues.md`):**
   - *How it helped:* Surfaced missing `Department` references, optional `phone`/`skills` bounds, `resolvedAt` chronological invariants, and duplicate ObjectId risks in `dismissedDuplicates`.
   - *Independently verified & adapted:* Rejected the generated suggestion to make `User.departmentId` `unique` (which would forbid multiple field workers in one department) and kept historic `slaDeadline` values valid (needed for overdue escalation records). Implemented [Department.model.js](server/src/models/Department.model.js), skill/dismissal deduplication hooks, `resolvedAt >= createdAt` checks, and same-department `Assignment` guards, then verified with [slaAndAnalytics.test.js](server/tests/slaAndAnalytics.test.js).
2. **Duplicate Detection Review & Calibration (`analysis/Duplicate_Detection_Review.md`):**
   - *How it helped:* Highlighted full-collection scanning overhead, generic street/road stop-word noise, missing-coordinate `0` penalties, binary category scoring, and uniform city/time radius limits.
   - *Independently verified & implemented:* Added `getBoundingBox` MongoDB geospatial pre-filtering, domain stop words + two-word bigrams, a symmetric category similarity matrix, per-category distance/time windows, neutral `0.5` fallback for missing coordinates, and same-citizen candidate exclusion; updated and ran [intelligenceUnit.test.js](server/tests/intelligenceUnit.test.js) and [intelligenceIntegration.test.js](server/tests/intelligenceIntegration.test.js).
3. **SLA Escalation Engine & Server-Side Analytics Debugging:**
   - *How it helped:* Structured UTC threshold calculations (`75%` warning, `100%` overdue, `125%` escalation), idempotent `EscalationRecord` compound unique indexes, and MongoDB aggregation pipelines.
   - *Independently verified & fixed:* Supertest integration tests caught a `ReferenceError` (`resolutionRatePct`) in `analytics.service.js` and live seeding on MongoDB Atlas revealed `7h`-old `HIGH` demo incidents stayed under their `12h` threshold; fixed both and verified live HTTP `200 OK` metrics and `Level 1` escalations against Atlas.
4. **Auth Showcase & Recharts Dashboard UI Refinement:**
   - *How it helped:* Extracted `/login` and `/register` out of the dashboard navbar into a dedicated split-screen `AuthLayout.jsx`, added dev quick-fill demo controls, and resolved pie-label overlaps and mismatched single-axis scales in `AdminAnalyticsPage.jsx`.
   - *Independently verified & fixed:* React Testing Library caught an accessible label collision on `"Show password"` buttons in [Auth.test.jsx](client/src/Auth.test.jsx); resolved all `aria-label` collisions and verified `21/21` client tests + `vite build`.

- **Deterministic Runtime Guarantee:** ResolveX makes zero external LLM/AI API calls at runtime—every recommendation, score, and escalation runs deterministically in `server/src/services/`.

---

## Known Limitations

- **Single-process SLA scheduler:** `startBackgroundJobs()` runs `setInterval` inside the Node server process; scaling to multiple horizontal Render instances would benefit from a distributed job queue (e.g., BullMQ + Redis) or external cron trigger to reduce redundant sweeps (though DB unique indexes already prevent duplicate escalations).
- **Department CRUD unimplemented:** `Department` (`server/src/models/Department.model.js`) schema is defined and enforced on `Assignment` validation when `departmentId` is set, while incidents currently default `departmentId` to `null` and `analytics.service.js` groups operational performance by `category` until Department management endpoints are added.
- **Production deployment unverified live:** Deployment configs (`render.yaml`, `client/vercel.json`) and CORS/Socket.IO production checks are prepared and locally built/tested, but live Vercel/Render instances have not been provisioned or probed externally.
- **In-memory upload buffering:** `multer.memoryStorage()` buffers up to 5 x 5 MB images before streaming to Cloudinary, suitable for municipal report photos on standard Node memory limits.

## Future Improvements

- Dedicated `Department` management CRUD & supervisor hierarchy tiers beyond Level 1 (`SENIOR_DEPARTMENT_ADMIN`).
- Dynamic code-splitting (`React.lazy`) for Leaflet and Recharts chunks to trim initial JS bundle size.
- External push/email alerts (e.g., Web Push or transactional SMTP) paired with existing in-app `Notification` records.
- GeoJSON `2dsphere` spatial indexing and bounded-viewport map pagination for high-volume city deployments.
