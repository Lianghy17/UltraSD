# System Architecture & Interface Contract

- **Project**: {{PROJECT_NAME}}
- **Status**: DRAFT | FROZEN

## 1. Tech Stack & Directory Ownership Boundaries
- **Backend Owned Paths (`be-dev`)**:
- **Frontend Owned Paths (`fe-dev`)**:
- **QA Owned Paths (`qa-engineer`)**:
- **DevOps Owned Paths (`devops-release`)**:

## 2. Canonical Constants & Business Invariants (Sole Numeric Authority)
- Define all limits, caps, rounding/precision rules, and state thresholds here (e.g., max items, currency integer cents, rate-limit window).

## 3. Data Model / Schema
```sql
-- Exact table / JSON persistence definitions
```

## 4. Frozen API Contract (Single Source of Truth)
| Method & Path | Request Payload | Success Response (200/201) | Error Response (4xx/5xx) |
| :--- | :--- | :--- | :--- |
| `GET /api/health` | None | `{ "ok": true }` | `{ "error": "..." }` |

## 5. Mutation Idempotency & Edge Semantics
- **Empty Body Tolerance**: Action `POST` routes without required fields must accept both `{}` and empty body (`Content-Length: 0`).
- **Repeated Action / Retry Safety**: Document how repeated toggles, duplicate submissions, or retries behave so rewards/balances cannot be double-counted.

## 6. Mandatory Auto-Injected NFR & Security Baseline
- [ ] Secrets isolated in server env (zero client-side keys)
- [ ] Input validation & injection/XSS protection
- [ ] Auth / permission or rate-limit protection where applicable
- [ ] Durable persistence & graceful user-facing error handling
