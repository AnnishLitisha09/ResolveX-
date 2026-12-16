# ResolveX System Architecture

## Overview

ResolveX uses a modular **MERN** architecture separating presentation (`client/`), HTTP + WebSocket APIs and background jobs (`server/`), and managed persistence/media (`MongoDB Atlas` + `Cloudinary`).

```mermaid
flowchart LR
  C["React + Vite Client (Vercel)"] -->|HTTPS REST / Axios + JWT| API["Express.js API (Render)"]
  C <-->|Socket.IO WebSocket + JWT| API
  API --> MW["Security, CORS, Helmet, Rate Limit, Mongo Sanitize, Zod"]
  MW --> CTRL["Thin Controllers"]
  CTRL --> SVC["Domain Services & Rule-Based Intelligence"]
  SVC --> DB[("MongoDB Atlas + Mongoose")]
  SVC --> CLD["Cloudinary Evidence Storage"]
  JOB["Scheduled UTC SLA Escalation Job"] --> SVC
  JOB --> DB
```

---

## Backend Layered Design (`server/src/`)

1. **Configuration & Boot (`config/`, `server.js`, `app.js`):**
   - Environment schema validated strictly at startup via Zod (`config/env.js`), failing fast in production if `MONGO_URI` is missing or `JWT_SECRET` is under 32 characters.
   - `ALLOWED_ORIGINS` parses comma-separated `CLIENT_URL` entries and strips trailing slashes for CORS and Socket.IO handshake consistency.
2. **Security & Validation Middleware (`middleware/`):**
   - `securityHeaders` (`helmet`), `createCorsMiddleware`, `apiRateLimiter`, and `authRateLimiter` (relaxed only under `NODE_ENV=test`).
   - Recursive `mongoSanitizeMiddleware` strips `$`-prefixed keys, `.` keys, and prototype-pollution keys (`__proto__`, `constructor`, `prototype`) from request bodies/queries/params.
   - `validate(schema)` parses `body`, `query`, and `params` with Zod before controllers run.
   - `uploadIncidentImages` (`multer` memoryStorage) enforces 5 MB/file and up to 5 images, while `validateImageSignatures` checks JPEG/PNG/WebP magic bytes prior to Cloudinary upload.
   - `authenticate` verifies JWT signature + `RevokedToken` blacklist + `user.isActive`; `authorize(...roles)` enforces RBAC.
3. **Controllers (`controllers/`):**
   - Keep HTTP concerns isolated (`asyncHandler`, extracting validated fields, returning uniform `ApiResponse`).
4. **Services & Intelligence (`services/`, `services/intelligence/`):**
   - `incident.service.js`: Creates consolidated `Incident` + preserved citizen `Report` + `IncidentActivity` + `IncidentSla`, enforces workflow transitions, maps coordinate validation (`getMapIncidents`).
   - `intelligence/duplicateDetection.service.js`: Weighted Jaccard text similarity + Haversine geo proximity + category + time window scoring (`0.40/0.30/0.20/0.10`), requiring manual confirmation before linking reports.
   - `intelligence/priorityScoring.service.js`: Deterministic `0–100` scoring (`0.35` severity + `0.25` affected population + `0.20` urgency + `0.10` age + `0.10` community support) with stored factor breakdowns.
   - `intelligence/assignmentRecommendation.service.js`: Ranks active, available `FIELD_WORKER`s by skills (`40%`), workload (`30%`), distance (`20%`), and availability (`10%`).
   - `assignment.service.js`: Manages `ASSIGNED -> ACCEPTED -> IN_PROGRESS -> COMPLETED` (or `REJECTED`) with before/after Cloudinary proof uploads and first-response SLA timestamps.
   - `sla.service.js`: Maintains `SlaPolicy` demonstration defaults, tracks distinct `responseDeadline` vs `resolutionDeadline` in `IncidentSla`, and evaluates UTC thresholds idempotently.
   - `analytics.service.js`: Runs MongoDB aggregation pipelines for KPIs, category/priority/status counts, daily/weekly UTC trends, department performance, and worker workload.
5. **Real-Time & Scheduled Jobs (`sockets/`, `jobs/`):**
   - Socket.IO authenticates tokens on handshake (including `RevokedToken` checks) and validates room access (`role:DEPARTMENT_ADMIN`, `user:<id>`, and ownership/assignment-checked `incident:<id>` rooms) before emitting sanitized payloads after MongoDB commits.
   - `jobs/index.js` schedules `runSlaEscalationCheck` at `SLA_CHECK_INTERVAL_MS` using UTC timestamps and an overlap guard.

---

## Database Design (MongoDB Collections)

- **`users`**: `fullName`, `email` (unique lowercase), `passwordHash` (bcrypt, `select: false`), `role` (`CITIZEN`, `DEPARTMENT_ADMIN`, `FIELD_WORKER`), `phone`, `departmentId`, `skills[]`, `baseLocation`, `isAvailable`, `isActive`.
- **`revokedtokens`**: `{ jti, expiresAt }` with MongoDB TTL index for stateless JWT revocation on `/api/auth/logout`.
- **`incidents`**: Consolidated issue record (`title`, `description`, `category`, `location { address, latitude, longitude }`, `images[]`, `citizenId`, `priorityScore`, `priorityLevel`, `priorityBreakdown`, `status`, `reportCount`, `slaDeadline`, `isOverdue`, `escalationLevel`, `assignedWorkerId`, `resolvedAt`, `resolutionNote`, `resolutionImages[]`, `dismissedDuplicates[]`).
- **`reports`**: Original individual citizen submissions (`incidentId`, `citizenId`, `title`, `description`, `category`, `location`, `images[]`). Preserved even when linked as duplicates to a consolidated `Incident`.
- **`incidentactivities`**: Immutable chronological audit trail (`incidentId`, `actorId`, `actorRole`, `actionType`, `fromStatus`, `toStatus`, `note`, `createdAt`).
- **`assignments`**: Work order lifecycle (`incidentId`, `workerId`, `assignedBy`, `status`, `assignedAt`, `acceptedAt`, `completedAt`, `notes`, `investigationNotes[]`, `beforeImages[]`, `afterImages[]`, `rejectionReason`).
- **`notifications`**: Recipient inbox (`recipientId`, `type`, `title`, `message`, `relatedIncidentId`, `relatedAssignmentId`, `isRead`).
- **`slapolicies`**: Configurable thresholds (`priorityLevel`, `responseHours`, `resolutionHours`, `warningThresholdPct`, `overdueThresholdPct`, `escalationThresholdPct`, `isActive`).
- **`incidentslas`**: Per-incident SLA timeline (`incidentId` unique, `priorityLevel`, `responseDeadline`, `resolutionDeadline`, `policyId`, `status`, `escalationLevel`, `warningSentAt`, `overdueMarkedAt`, `escalatedAt`, `respondedAt`, `resolvedAt`, `lastCheckedAt`).
- **`escalationrecords`**: Idempotent SLA audit log with unique compound index `{ incidentSlaId: 1, eventType: 1, escalationLevel: 1 }`.

---

## Frontend Architecture (`client/src/`)

- **Routing & Guards (`App.jsx`, `ProtectedRoute.jsx`):** Role-aware route isolation (`/citizen/*`, `/admin/*`, `/worker/*`) with redirect protection.
- **State (`context/`):** `AuthContext` (JWT hydration & login/logout), `SocketContext` (authenticated Socket.IO lifecycle, disabled in Vitest mode), `ToastContext`, `AppContext`.
- **Views (`pages/`):** Role dashboards, Leaflet OpenStreetMap incident pin/map views (`IncidentMap.jsx`, `IncidentMapPage.jsx`), Recharts server-aggregated analytics (`AdminAnalyticsPage.jsx`), SLA monitor (`AdminSlaPage.jsx`), Intelligence triage panels, and Worker task detail with before/after photo upload.
