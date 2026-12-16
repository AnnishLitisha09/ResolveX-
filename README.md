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

## Implemented Application Views

All core user interfaces are implemented and routed in `client/src/App.jsx` (static screenshot binaries are intentionally omitted; start the app locally or run the demo seed script to inspect live views):
- **Citizen Portal (`/citizen`, `/citizen/report`, `/citizen/map`, `/citizen/incidents/:id`)** — Report wizard with Leaflet pin picker, Cloudinary photo upload, duplicate warnings, status filter, timeline, and map.
- **Admin Portal (`/admin`, `/admin/sla`, `/admin/analytics`, `/admin/map`, `/admin/users`, `/admin/incidents/:id`)** — Live filterable incident table, SLA monitoring tabs + policy editor, Recharts analytics charts, interactive OpenStreetMap pin explorer, user provisioning, and intelligence triage panels.
- **Worker Portal (`/worker`, `/worker/map`, `/worker/tasks/:id`)** — Pending/active/completed work orders, Google Maps directions link, status progression controls, investigation notes, and before/after evidence uploader.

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
  $$D = 0.40(\text{textJaccard}) + 0.30(\text{geoProximity}_{1000\text{m}}) + 0.20(\text{categoryMatch}) + 0.10(\text{timeProximity}_{7\text{d}})$$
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
| `DEPARTMENT_ADMIN` | `admin@resolvex.local` (or `SEED_ADMIN_EMAIL`) | `AdminDemo123!` (or `SEED_ADMIN_PASSWORD`) | Full triage, SLA, analytics, and worker management |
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

## Code0 / AI Coding Assistant Usage Documentation

Engineering work across phases used interactive AI coding assistance (including this Antigravity/Code0 assessment workflow) strictly within verified repository boundaries:
- **Architecture & Boilerplate:** Structured Express routers, Zod validators, Mongoose schemas, Tailwind responsive views, and React Router guards iteratively across foundation, auth, incident workflow, intelligence engine, realtime worker dispatch, and SLA/analytics/map phases.
- **Verification Discipline:** Bugs uncovered during automated test execution (such as score-boundary mismatch in `priorityScoring` inputs, corrupted-coordinate insertion bypassing Mongoose schema validation, missing `incidentId` inside an `IncidentActivity.create` refactor, and Render/Vercel `"resolvex": "file:.."` dependency isolation) were diagnosed directly from observed test outputs and fixed in source files.
- **Deterministic Intelligence Rule:** No external LLM or AI APIs are called at runtime by ResolveX; all duplicate detection, priority scoring, worker ranking, and SLA threshold checks are explicit rule-based math implemented in `server/src/services/`.

---

## Known Limitations

- **Single-process SLA scheduler:** `startBackgroundJobs()` runs `setInterval` inside the Node server process; scaling to multiple horizontal Render instances would benefit from a distributed job queue (e.g., BullMQ + Redis) or external cron trigger to reduce redundant sweeps (though DB unique indexes already prevent duplicate escalations).
- **Single operational department grouping:** Incidents support optional `departmentId`, and `analytics.service.js` falls back to grouping department performance by `category` when a dedicated `Department` collection is not populated.
- **Production deployment unverified live:** Deployment configs (`render.yaml`, `client/vercel.json`) and CORS/Socket.IO production checks are prepared and locally built/tested, but live Vercel/Render instances have not been provisioned or probed externally.
- **In-memory upload buffering:** `multer.memoryStorage()` buffers up to 5 x 5 MB images before streaming to Cloudinary, suitable for municipal report photos on standard Node memory limits.

## Future Improvements

- Dedicated `Department` management CRUD & supervisor hierarchy tiers beyond Level 1 (`SENIOR_DEPARTMENT_ADMIN`).
- Dynamic code-splitting (`React.lazy`) for Leaflet and Recharts chunks to trim initial JS bundle size.
- External push/email alerts (e.g., Web Push or transactional SMTP) paired with existing in-app `Notification` records.
- GeoJSON `2dsphere` spatial indexing and bounded-viewport map pagination for high-volume city deployments.
