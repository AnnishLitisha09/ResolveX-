# ResolveX API Documentation

Base URL (local): `http://localhost:5000/api`

All responses share a uniform JSON structure:

```json
{
  "success": true,
  "statusCode": 200,
  "message": "...",
  "data": {}
}
```

Errors return `{ "success": false, "statusCode": 4xx|5xx, "message": "...", "errors": [], "requestId": "..." }`.

Protected routes require header: `Authorization: Bearer <jwt>`.

---

## 1. Health & Auth (`/api/health`, `/api/auth`)

| Method | Endpoint | Access | Description |
| --- | --- | --- | --- |
| `GET` | `/api/health` | Public | Returns service uptime, environment, and Mongoose connection state. |
| `POST` | `/api/auth/register` | Public (rate-limited) | Registers a `CITIZEN` user (public registration as `DEPARTMENT_ADMIN` is blocked). |
| `POST` | `/api/auth/login` | Public (rate-limited) | Authenticates user with normalized email + password; returns user + JWT. |
| `GET` | `/api/auth/me` | Authenticated | Returns current user's safe profile (without `passwordHash`). |
| `POST` | `/api/auth/logout` | Authenticated | Persists JWT `jti` in `RevokedToken` so subsequent use returns `401`. |
| `PATCH` | `/api/auth/me/availability` | `FIELD_WORKER` | Updates worker `isAvailable` boolean flag. |

## 2. Admin User Management (`/api/admin`)

| Method | Endpoint | Access | Description |
| --- | --- | --- | --- |
| `GET` | `/api/admin/users` | `DEPARTMENT_ADMIN` | Lists users with optional role/search filters. |
| `POST` | `/api/admin/field-workers` | `DEPARTMENT_ADMIN` | Provisions a new `FIELD_WORKER` with skills and availability. |

## 3. Incidents & Map (`/api/incidents`)

| Method | Endpoint | Access | Description |
| --- | --- | --- | --- |
| `POST` | `/api/incidents` | `CITIZEN` | Multipart `form-data` (`images` up to 5 JPEG/PNG/WebP <= 5 MB). Creates `Incident`, preserved `Report`, `IncidentActivity`, `IncidentSla`, and returns duplicate suggestions. |
| `GET` | `/api/incidents/my` | `CITIZEN` | Lists incidents owned by or linked via reports to the requesting citizen (`category`, `status`, `search`, `page`, `limit`). |
| `GET` | `/api/incidents/assigned` | `FIELD_WORKER` | Lists incidents assigned to requesting worker. |
| `GET` | `/api/incidents/map` | `CITIZEN`, `DEPARTMENT_ADMIN`, `FIELD_WORKER` | Role-scoped incidents with strictly validated numeric `latitude` (`-90..90`) and `longitude` (`-180..180`), optional `category`, `priority`, `status`, `overdueOnly`, `limit`. |
| `GET` | `/api/incidents/analytics` | `DEPARTMENT_ADMIN` | Legacy quick analytics summary (superseded by `/api/analytics/*`). |
| `GET` | `/api/incidents` | `DEPARTMENT_ADMIN` | Lists all incidents with search, `category`, `status`, `priority`, `startDate`, `endDate`, pagination, and counts. |
| `GET` | `/api/incidents/:id` | Role-scoped owner/worker/admin | Returns full `incident`, preserved `reports[]`, `activities[]`, and `allowedTransitions[]`. |
| `PATCH` | `/api/incidents/:id/status` | `DEPARTMENT_ADMIN` | Validates `ALLOWED_STATUS_TRANSITIONS`, logs `IncidentActivity`, syncs `IncidentSla`, notifies citizen, emits Socket.IO update. |
| `PATCH` | `/api/incidents/:id/assign` | `DEPARTMENT_ADMIN` | Creates `Assignment`, sets `respondedAt`, notifies worker, emits `incident:assigned`. |
| `PATCH` | `/api/incidents/:id/worker-status` | Assigned `FIELD_WORKER` | Multipart transition (`IN_PROGRESS` / `RESOLVED`) with resolution notes & proof images. |
| `POST` | `/api/incidents/:id/notes` | `DEPARTMENT_ADMIN` | Appends `ADMIN_NOTE` activity entry. |

## 4. Rule-Based Intelligence (`/api/intelligence`)

| Method | Endpoint | Access | Description |
| --- | --- | --- | --- |
| `POST` | `/api/intelligence/duplicates/preview` | `CITIZEN`, `DEPARTMENT_ADMIN` | Checks draft submission against existing incidents before creation. |
| `GET` | `/api/intelligence/duplicates/:incidentId` | Citizen owner or `DEPARTMENT_ADMIN` | Returns weighted similarity candidates (`similarityScore >= threshold`, default `0.65`) and factor breakdown. |
| `POST` | `/api/intelligence/duplicates/:incidentId/confirm-link` | Citizen owner or `DEPARTMENT_ADMIN` | Moves `Report`s from `incidentId` to `targetIncidentId` while preserving reports and recalculating target priority & SLA. |
| `POST` | `/api/intelligence/duplicates/:incidentId/reject` | `DEPARTMENT_ADMIN` | Dismisses a suggested duplicate candidate. |
| `POST` | `/api/intelligence/priority/:incidentId/recalculate` | `DEPARTMENT_ADMIN` | Recomputes deterministic 0–100 priority score, breakdown, and syncs `IncidentSla`. |

## 5. Assignments (`/api/assignments`)

| Method | Endpoint | Access | Description |
| --- | --- | --- | --- |
| `GET` | `/api/assignments/recommend/:incidentId` | `DEPARTMENT_ADMIN` | Ranks active, available workers (`40%` skills, `30%` workload, `20%` distance, `10%` availability) without auto-assigning. |
| `POST` | `/api/assignments` | `DEPARTMENT_ADMIN` | Assigns a worker to an incident (`ASSIGNED`). |
| `GET` | `/api/assignments/my` | `FIELD_WORKER` | Lists worker's assignments (`status`, pagination, status counts). |
| `GET` | `/api/assignments` | `DEPARTMENT_ADMIN` | Lists all assignments. |
| `GET` | `/api/assignments/:id` | Assigned worker or `DEPARTMENT_ADMIN` | Assignment detail with reports, activities, investigation notes, and before/after evidence. |
| `PATCH` | `/api/assignments/:id/accept` | Assigned `FIELD_WORKER` | Transitions `ASSIGNED -> ACCEPTED` and records SLA response timestamp. |
| `PATCH` | `/api/assignments/:id/reject` | Assigned `FIELD_WORKER` | Transitions `ASSIGNED -> REJECTED` with required `rejectionReason`. |
| `PATCH` | `/api/assignments/:id/status` | Assigned `FIELD_WORKER` | Multipart (`images`, `evidencePhase: before|after`, `status: IN_PROGRESS|COMPLETED`, `notes`). |

## 6. Notifications (`/api/notifications`)

| Method | Endpoint | Access | Description |
| --- | --- | --- | --- |
| `GET` | `/api/notifications` | Authenticated | Lists recipient's notifications (`page`, `limit`). |
| `GET` | `/api/notifications/unread-count` | Authenticated | Returns `{ unreadCount }`. |
| `PATCH` | `/api/notifications/read-all` | Authenticated | Marks all recipient notifications as read. |
| `PATCH` | `/api/notifications/:id/read` | Recipient owner | Marks one notification as read (`403` if owned by another user). |

## 7. SLA & Escalations (`/api/sla`) — Admin Only

| Method | Endpoint | Access | Description |
| --- | --- | --- | --- |
| `GET` | `/api/sla/overview` | `DEPARTMENT_ADMIN` | Returns policies, SLA state counts, and paginated `IncidentSla` items (`status`, `priorityLevel`). |
| `GET` | `/api/sla/overdue` | `DEPARTMENT_ADMIN` | Lists open overdue incidents with overdue hours and elapsed SLA percentage. |
| `GET` | `/api/sla/escalations` | `DEPARTMENT_ADMIN` | Paginated `EscalationRecord` audit history (`eventType` filter). |
| `POST` | `/api/sla/check` | `DEPARTMENT_ADMIN` | Manually triggers idempotent UTC escalation check (optional `evaluationTime` ISO date for testing). |
| `PATCH` | `/api/sla/policies/:priorityLevel` | `DEPARTMENT_ADMIN` | Updates response/resolution hours & thresholds (`responseHours <= resolutionHours`, `warning < overdue < escalation`) and resyncs open SLAs. |

## 8. Analytics (`/api/analytics`) — Admin Only

| Method | Endpoint | Access | Description |
| --- | --- | --- | --- |
| `GET` | `/api/analytics/overview` | `DEPARTMENT_ADMIN` | MongoDB aggregations (`startDate`, `endDate`, `category`) returning KPIs (`avgResolutionHours`, counts), `byCategory`, `byPriority`, `byStatus`, `departmentPerformance`, and `workerWorkload`. |
| `GET` | `/api/analytics/trends` | `DEPARTMENT_ADMIN` | Time-series aggregation (`granularity: daily|weekly`, `startDate`, `endDate`, `category`) in UTC. |

---

## 9. Socket.IO Real-Time Protocol

- **Handshake Auth:** `auth: { token: "<jwt>" }`. Rejects missing, expired, invalid, or revoked tokens.
- **Rooms:** Auto-joined to `user:<userId>` and `role:<role>`. Joining `incident:<id>` checks role & ownership/assignment before allowing subscription.
- **Events:** `incident:created`, `incident:updated`, `incident:assigned`, `incident:escalated`, `incident:activity`, `notification:new`, `dashboard:refresh`. Incident broadcasts strip citizen email/phone/password hashes.
