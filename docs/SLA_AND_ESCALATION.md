# SLA Policies, Deadlines & Escalation Engine

## Demonstration Policy Defaults

> **Important:** The default time targets configured in ResolveX are **demonstration defaults** designed for evaluation and testing workflows—they do **not** represent official or legal municipal service-level standards. Policies are stored in MongoDB (`SlaPolicy`) and can be tuned per priority level.

| Priority Level | Response Target (`responseDeadline`) | Resolution Target (`resolutionDeadline`) |
| --- | --- | --- |
| `CRITICAL` | 1 hour | 4 hours |
| `HIGH` | 3 hours | 12 hours |
| `MEDIUM` | 6 hours | 24 hours |
| `LOW` | 12 hours | 72 hours |

## Response Deadline vs. Resolution Deadline

ResolveX intentionally tracks two separate SLA milestones on each `IncidentSla` record:

1. **Response Deadline (`responseDeadline`)**:
   - Measures **initial administrative/operational acknowledgment**—when an incident first moves out of `SUBMITTED` or is assigned to a field worker (`respondedAt`).
   - Ensures urgent reports are triaged promptly rather than sitting unread in the intake queue.
2. **Resolution Deadline (`resolutionDeadline`)**:
   - Measures **end-to-end remediation**—when the incident transitions to `RESOLVED` or `CLOSED` (`resolvedAt`).
   - Used as the applicable SLA duration window for threshold monitoring, overdue flags, and automated escalation.

## Scheduled UTC Escalation Rules

A scheduled backend job (`server/src/jobs/index.js`) runs periodically (`SLA_CHECK_INTERVAL_MS`, default `60000` ms) using **UTC timestamps** (`new Date()`), independently of any open browser session. Admins can also trigger an immediate check via `POST /api/sla/check`.

Thresholds are configurable per `SlaPolicy` and default to:

- **75% of SLA window (`SLA_WARNING`)**: Sends an `SLA_WARNING` notification to department admins, logs an activity note, and sets `IncidentSla.warningSentAt`.
- **100% of SLA window (`SLA_OVERDUE`)**: Marks `Incident.isOverdue = true` and `IncidentSla.status = 'OVERDUE'`, persists `overdueMarkedAt`, and dispatches an `SLA_OVERDUE` alert.
- **125% of SLA window (`SLA_ESCALATED`)**: Escalates the incident to the next administrative tier (`SENIOR_DEPARTMENT_ADMIN`, `escalationLevel += 1`), dispatches `INCIDENT_ESCALATED` notifications, and emits real-time `incident:escalated` + `dashboard:refresh` Socket.IO events.

### Idempotency & Excluded States

- **Duplicate prevention:** `EscalationRecord` enforces a unique compound index on `{ incidentSlaId, eventType, escalationLevel }`, backed by `warningSentAt`, `overdueMarkedAt`, and `escalatedAt` timestamps on `IncidentSla`. Repeated runs never create duplicate notifications or duplicate escalation records.
- **Completed & cancelled exclusion:** Incidents in `RESOLVED`, `CLOSED`, or `REJECTED` are reconciled to `IncidentSla.status = 'COMPLETED'` / `'CANCELLED'`, have `isOverdue` cleared, and are skipped by escalation checks.
