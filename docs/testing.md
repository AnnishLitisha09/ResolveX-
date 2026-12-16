# ResolveX Testing Guide

## Test Tooling

- **Backend (`server/tests/`):** Vitest + Supertest + `mongodb-memory-server` + `socket.io-client`
- **Frontend (`client/src/`):** Vitest + `@testing-library/react` + `@testing-library/jest-dom` + `jsdom`

Running `NODE_ENV=test` uses isolated in-memory MongoDB instances (`server/tests/helpers/mongoMemory.js`) so tests never mutate live MongoDB Atlas records.

---

## Test Suites

### Backend (`npm --prefix server test`)

1. `health.test.js`: `/api/health` structure, structured `404`, malformed JSON `400`.
2. `errorHandling.test.js`: Centralized error normalization (`ApiError`, stack omission outside development).
3. `auth.test.js`: Citizen registration, normalized email login, bcrypt hashing, `passwordHash` omission, invalid/expired JWT rejection, JWT revocation on logout (`401`), RBAC enforcement (`403` for Citizen/Worker on admin routes), and blocking public `DEPARTMENT_ADMIN` signup.
4. `incidents.test.js`: Consolidated `Incident` + separate `Report` + `IncidentActivity` creation, untrusted URL stripping, image MIME/magic-bytes/size validation, citizen ownership isolation, search/category/priority/date filters, pagination, allowed workflow transitions, and admin notes.
5. `intelligenceUnit.test.js`: Deterministic unit tests for Jaccard similarity, Haversine distance, weighted duplicate scores, priority score factors & thresholds, worker ranking, missing coordinates, and zero workload edge cases.
6. `intelligenceIntegration.test.js`: Duplicate detection without auto-merging, manual confirmation report linking, suggestion dismissal, priority recalculation, and eligible worker ranking against real MongoDB records.
7. `assignmentsAndRealtime.test.js`: Assignment RBAC, worker acceptance/rejection transitions, evidence image uploads, notification persistence/read states, Socket.IO JWT auth, unauthorized room blocking, PII omission, and live cross-session event delivery.
8. `workflowExtensions.test.js`: Consolidation preservation, full worker dispatch & completion proof flow, analytics endpoint RBAC, and live `incident:created` delivery.
9. `slaAndAnalytics.test.js`: Distinct response vs resolution deadline math, UTC `75%` warning / `100%` overdue / `125%` escalation triggers, idempotent duplicate escalation prevention, completed/cancelled exclusion, MongoDB analytics & weekly/daily trends, invalid coordinate exclusion on `/api/incidents/map`, and NoSQL operator sanitization.

### Frontend (`npm --prefix client test`)

1. `App.test.jsx`: Core layout, role overview cards, and API health status badge.
2. `Auth.test.jsx`: Citizen registration redirect, login flow, role-protected route enforcement.
3. `Incidents.test.jsx`: Citizen map report submission & confirmation modal, admin filters/status transition/notes, intelligence panels (duplicates, priority breakdown, worker recommendation confirmation), and analytics rendering.
4. `WorkerAndNotifications.test.jsx`: `NotificationBell` unread state + mark-all-read, worker assignment acceptance through `COMPLETED`.
5. `SlaAndMap.test.jsx`: `AdminSlaPage` policy display, manual SLA check trigger, overdue/history tabs; `AdminAnalyticsPage` daily/weekly switch; `IncidentMapPage` markers, filter updates, and empty state.

---

## Commands (PowerShell)

```powershell
# Run backend tests
npm --prefix server test

# Run frontend tests
npm --prefix client test

# Run production frontend bundle build
npm --prefix client run build
```

> **Windows Sandbox Note:** Backend integration tests bind loopback TCP ports for `mongodb-memory-server`, Supertest, and Socket.IO. On restricted Windows sandboxes, run `npm --prefix server test` outside restrictive network/port isolation.
