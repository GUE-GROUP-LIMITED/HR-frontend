# HR Frontend API Requirements

This document lists the REST endpoints the HR frontend needs from the HR Contact Hub backend.

- **Base URL:** configured via `VITE_API_BASE_URL` (e.g. `http://localhost:3000/api/v1`); see `.env.example`
- **Auth:** authenticated endpoints require `Authorization: Bearer <access_token>`
- **Public intake:** `POST /public/contact` requires `X-Site-Key`; a non-empty `website_url` is a honeypot and is not stored
- **Success envelope:** `{ "data": ..., "meta"?: { "page", "limit", "total" } }`
- **Error envelope:** `{ "error": { "code", "message", "fields"? } }`

## Implemented endpoints used by the frontend

### Health

| Method | Endpoint | Notes |
| --- | --- | --- |
| `GET` | `/health` | Returns `{ data: { status: "ok" } }` |

### Auth

| Method | Endpoint | Request | Notes |
| --- | --- | --- | --- |
| `POST` | `/auth/login` | `{ email, password }` | Returns `{ access_token, refresh_token, expires_in, user }`; errors: `VALIDATION_ERROR`, `ACCOUNT_UNAVAILABLE`, `AUTH_NOT_CONFIGURED` |
| `POST` | `/auth/refresh` | `{ refresh_token }` | Returns new token pair + user |
| `POST` | `/auth/logout` | — | Invalidates refresh token |
| `POST` | `/auth/forgot-password` | `{ email }` | Always returns generic success |
| `POST` | `/auth/reset-password` | `{ token, new_password }` | `new_password` 8–4096 chars |
| `GET` | `/auth/me` | — | Returns current user |

### Messages

| Method | Endpoint | Request / Query | Notes |
| --- | --- | --- | --- |
| `GET` | `/messages` | `website_id`, `status`, `category_id`, `assigned_to`, `from`, `to`, `q`, `page`, `limit` | `assigned_to=unassigned` is a client-side filter; backend expects a real staff ID |
| `GET` | `/messages/stats` | — | Totals by status/category/website, overdue, avg response/resolution hours |
| `GET` | `/messages/:id` | — | Detail with notes, events, responses |
| `PATCH` | `/messages/:id/assign` | `{ assigned_to, expected_assigned_to?, expected_status? }` | `null` unassigns; stale guards return `409 STATE_CHANGED` |
| `POST` | `/messages/bulk-assign` | `{ message_ids: string[], assigned_to }` | |
| `PATCH` | `/messages/:id/status` | `{ status, expected_status? }` | `new`, `assigned`, `in_progress`, `resolved`, `closed`, `spam` |
| `PATCH` | `/messages/:id/category` | `{ category_id, expected_category_id? }` | |
| `POST` | `/messages/:id/notes` | `{ note }` | Internal note |
| `POST` | `/messages/:id/responses` | `{ body, send_to_sender }` | Queues email; `first_response` flag returned |
| `GET` | `/messages/:id/responses` | — | Response history |
| `POST` | `/messages/internal-requests` | `{ category_id, target_unit_id?, assignee_id?, subject, message }` | Category audience must be `internal`/`all`; assignee must be active staff |
| `POST` | `/messages/external-requests` | `{ category_id, organization_name, contact_name?, contact_email?, subject, message }` | Category audience must be `external`/`all` |

### Staff

| Method | Endpoint | Request / Query | Notes |
| --- | --- | --- | --- |
| `GET` | `/staff` | `page`, `limit` | Staff profiles |
| `POST` | `/staff` | `{ name, email, phone?, department, category_ids, job_title?, company_id?, unit_id?, work_location?, date_of_birth?, hire_date?, employment_type?, manager_id?, access_scopes?, additional_roles? }` | Creates staff identity, queues invitation |
| `GET` | `/staff/:id` | — | Detail incl. `workload` |
| `PATCH` | `/staff/:id` | Extended profile fields + `category_ids` | `null` clears optional fields |
| `PATCH` | `/staff/:id/status` | `{ is_active }` | |
| `POST` | `/staff/:id/transfer` | `{ company_id?, unit_id?, work_location?, department?, job_title?, effective_date?, reason? }` | Queues notice email; returns `{ staff, email_status, letter_text }` |
| `POST` | `/staff/:id/promote` | `{ new_job_title, effective_date?, reason? }` | Queues notice email |
| `POST` | `/staff/:id/termination-requests` | `{ reason }` | Staff may only request for themselves |
| `GET` | `/staff/termination-requests` | `status`, `staff_id`, `page`, `limit` | HR/Super Admin |
| `POST` | `/staff/termination-requests/:id/decision` | `{ decision: "approved" \| "rejected", note? }` | Approval deactivates profile + Firebase identity |

### Self-service (`/me`)

| Method | Endpoint | Notes |
| --- | --- | --- |
| `GET` | `/me/dashboard` | Assigned/in-progress/resolved/overdue counts |
| `GET` | `/me/messages` | `status`, `page`, `limit` |
| `GET` | `/me/responses` | `page`, `limit` |
| `GET` | `/me/performance` | `from`, `to` |

### Monitoring

| Method | Endpoint | Request / Query | Notes |
| --- | --- | --- | --- |
| `GET` | `/monitoring/overview` | `from`, `to` | Unassigned/assigned/overdue/resolved + breakdowns |
| `GET` | `/monitoring/staff` | — | Per-staff performance list |
| `GET` | `/monitoring/staff/:id` | — | Staff detail + performance + messages + responses |
| `POST` | `/monitoring/staff/:id/remind` | `{ message_id?, note? }` | Returns `{ queued: true }` |
| `GET` | `/monitoring/responses` | `staff_id`, `page`, `limit` | |
| `GET` | `/monitoring/overdue` | — | Overdue messages |
| `GET` | `/monitoring/export` | `from`, `to` | CSV export |

### Users / Admin

| Method | Endpoint | Request / Query | Notes |
| --- | --- | --- | --- |
| `GET` | `/users` | `q`, `role`, `is_active`, `page`, `limit` | HR and Super Admin accounts only |
| `POST` | `/users` | `{ name, email, role }` | `role`: `hr` or `super_admin` only; staff use `POST /staff` |
| `PATCH` | `/users/:id` | `{ name?, email?, phone?, department?, role? }` | Role stays `hr`/`super_admin` |
| `PATCH` | `/users/:id/status` | `{ is_active }` | |
| `GET` | `/audit-logs` | `actor_id`, `action`, `entity`, `from`, `to`, `minimum_importance`, `page`, `limit` | Super Admin; default `minimum_importance=medium` |
| `GET` | `/audit-logs/:id` | — | Full trace + guarded reversal request sequence |

### Websites

| Method | Endpoint | Request | Notes |
| --- | --- | --- | --- |
| `GET` | `/websites` | — | |
| `POST` | `/websites` | `{ name, domain }` | Raw `site_key` returned once; only hash stored |
| `PATCH` | `/websites/:id` | `{ rotate_key: true }` or profile fields | Rotation returns new raw `site_key` once |

### Categories

| Method | Endpoint | Request | Notes |
| --- | --- | --- | --- |
| `GET` | `/categories` | — | |
| `POST` | `/categories` | `{ name, description?, audience?, keywords?, default_assignee_id? }` | `audience`: `public`, `internal`, `external`, `all`; keywords normalized to lowercase |
| `PATCH` | `/categories/:id` | Same fields + `is_active` | |
| `DELETE` | `/categories/:id` | — | |

### Notifications

| Method | Endpoint | Notes |
| --- | --- | --- |
| `GET` | `/notifications` | `unread` (`true`/`false`), `page`, `limit`; scoped to current user |
| `PATCH` | `/notifications/:id/read` | Mark one read |
| `POST` | `/notifications/read-all` | Marks all unread read; returns `{ updated, read_at }` |

### Operations (group work items)

| Method | Endpoint | Notes |
| --- | --- | --- |
| `GET` | `/operations/entities` | HR/Super Admin; entities provisioned separately (no create route); inactive entities can't take new work items |
| `GET` | `/operations/work-items` | HR/Super Admin; filters `entity_id`, `assigned_to`, `status`, `page`, `limit` (cap 100) |
| `POST` | `/operations/work-items` | `{ entity_id, title, description?, assigned_to?, status?, priority?, due_at? }`; status `open`/`in_progress`/`blocked`/`completed`/`cancelled`; priority `low`/`medium`/`high` |
| `PATCH` | `/operations/work-items/:id` | Partial update of same fields; `null` clears `description`/`assigned_to`/`due_at` |

### Public contact intake

| Method | Endpoint | Request | Notes |
| --- | --- | --- | --- |
| `POST` | `/public/contact` | `{ name, email, phone?, subject, message, category?, website_url? }` | Requires `X-Site-Key`; `website_url` honeypot |

## Missing endpoints still required

These frontend features have no mounted backend route and currently run on demo data or throw "not available" errors.

### 1. Profile self-update

- `PATCH /auth/me` or `PATCH /users/me` — body `{ name, phone }`; returns updated user.

### 2. Payroll bank details

- `GET /me/payroll-bank` (or `/staff/:id/bank-details`) — returns `{ bank_name, account_holder, account_last_four }` or `null`
- `PUT /me/payroll-bank` — body `{ bank_name, account_holder, account_number, password }` for re-authentication

### 3. Staff contact details

Imported HR data the staff profile page expects to display/edit:

- `GET /staff/:id/contact-details` — `{ personal_email, contact_phone, next_of_kin_name, next_of_kin_phone?, address?, qualification? }`
- `PATCH /staff/:id/contact-details` — partial update of the same fields

### 4. Work locations

- `POST /work-locations` — body `{ name }`; returns `{ id, name, is_active }`. Alternatively extend `GET /staff` directory response or add `GET /work-locations` + CRUD if locations become first-class records.

### 5. Demo-only modules (require full endpoint families)

These screens are hidden in backend mode. If they should go live, the backend needs:

**Meetings & events**
- `GET /meetings` — scoped to current user
- `POST /meetings` — `{ kind, title, description, starts_at, ends_at, location?, audience, invitee_ids?, include_branch_managers?, higher_invite_reason? }` → `{ meeting, notified_user_ids }`
- `PATCH /meetings/:id/response` — `{ response: "accepted" | "declined" }`

**Recruitment & onboarding**
- `GET /recruitment` — openings + applications
- `POST /recruitment/openings`, `PATCH /recruitment/openings/:id/status`
- `POST /recruitment/applications` — `{ opening_id, candidate_name, candidate_email }`
- `PATCH /recruitment/applications/:id/screening`
- `POST /recruitment/applications/:id/interviews` — `{ scheduled_at, interviewer }`
- `PATCH /recruitment/applications/:id/interviews/evaluation` — `{ rating, feedback }`
- `POST /recruitment/applications/:id/offers`
- `PATCH /recruitment/applications/:id/rejection` — `{ reason }`
- `PATCH /recruitment/applications/:id/offer-response` — `{ response: "accepted" | "declined" }`
- `PATCH /recruitment/applications/:id/onboarding-tasks/:taskId` — `{ is_complete }`

**Point of Sale**
- `GET /pos/dashboard` — outlet-scoped for the actor
- `POST /pos/sales` — creates a sale, returns receipt data

**Web orders**
- `GET /web-orders` — outlet-scoped order dashboard
- `PATCH /web-orders/:id/status` — order fulfilment transitions
- `POST /payments/webhooks/paystack` — payment verification webhook if online orders are supported

**Logistics & fulfillment**
- `GET /logistics/tasks` — fulfilment tasks scoped to actor
- `POST /logistics/tasks/:id/fulfillment`
- `POST /logistics/tasks/:id/receipt` — returns `{ order, sale }`

**Payroll**
- `GET /payroll/periods`
- `POST /payroll/periods`
- `PATCH /payroll/periods/:id/submissions/:submissionId/unit-entries/:entryId`
- `POST /payroll/periods/:id/submissions/:submissionId/unit-entries/:entryId/submit`
- `POST /payroll/periods/:id/submissions/:submissionId/approve`
- `POST /payroll/periods/:id/group-approval`
- `GET /payroll/periods/:id/payslips` — payslip delivery status
