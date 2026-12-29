# System Architecture & Interface Contract

- **Project**: {{PROJECT_NAME}}
- **Status**: DRAFT | FROZEN

## 1. Tech Stack & Directory Ownership Boundaries
- **Backend Owned Paths (`be-dev`)**:
- **Frontend Owned Paths (`fe-dev`)**:
- **QA Owned Paths (`qa-engineer`)**:

## 2. Data Model / Schema
```sql
-- Exact table / JSON persistence definitions
```

## 3. Frozen API Contract (Single Source of Truth)
| Method & Path | Request Payload | Success Response (200/201) | Error Response (4xx/5xx) |
| :--- | :--- | :--- | :--- |
| `GET /api/health` | None | `{ "ok": true }` | `{ "error": "..." }` |

## 4. Mandatory Auto-Injected NFR & Security Baseline
- [ ] Secrets isolated in server env (zero client-side keys)
- [ ] Input validation & injection/XSS protection
- [ ] Auth / permission or rate-limit protection where applicable
- [ ] Durable persistence & graceful user-facing error handling
