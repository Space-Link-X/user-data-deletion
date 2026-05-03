# MASTER_SPEC.md

## 1) Scope, Context, and Non-Negotiable Constraints

- **Repository**: `user-data-deletion` (this repo covers data-deletion for Google/Email/Guest flows; Facebook flow is out-of-scope and handled in a separate repo).
- **Frontend Theme Context**: **Ella-6.6.2**.
- **Core constraints (must always hold)**:
  1. **Do NOT delete real data directly from Shopify** in this service.
  2. **Do NOT change existing UI/UX structure or visual design** unless explicitly requested in future.
  3. **Do NOT break overall architecture** (current API route layout and page flow remain recognizable).
  4. After a customer submits deletion request: **force immediate store logout**.
  5. To submit another deletion request later: customer must **re-sign-in/re-login**.
  6. After each implementation cycle/change, this `MASTER_SPEC.md` must be updated.
  7. For frontend changes in future PRs, always provide **full copy-paste file(s)** for deployment-safe replacement.

---

## 2) Current State Audit (As-Is)

### 2.1 Existing API Endpoints

Current endpoints in `/api/*`:

- `POST /api/verify-email`
- `POST /api/verify-otp`
- `POST /api/data-deletion-request`
- `GET /api/data-deletion-status?code=...`
- `POST /api/resolve-case`
- `POST /api/customer-login`
- `POST /api/webhook-customer-create` (exists in repo; not analyzed deeply in this pass)

### 2.2 Current Behavior Summary

1. User verifies email via OTP.
2. OTP verification issues a short-lived `verify_token` (+ transient `verify_pass`).
3. User submits deletion request with `email + verify_token`.
4. System creates a case in Redis and returns `status_url`.
5. Status endpoint auto-completes progress by elapsed time and marks case `done`.

### 2.3 Major Logic Gaps / Risks

1. **No hard binding to authenticated storefront session at submission time**.
   - `customer-login` currently only creates an ephemeral `login_session` token but is not enforced by `data-deletion-request`.
2. **No “force logout now” contract** in API response or in frontend handling.
3. **No re-login gate for subsequent requests**.
   - Current cooldown + OTP bypass logic is not equivalent to “must re-sign-in”.
4. **Pseudo-completion timer** (`elapsed/200`) is operationally misleading for production compliance.
5. **Case identity model is weak** (random short id, no robust idempotency key, no actor source metadata).
6. **Auditability gaps**:
   - No immutable event trail (`requested`, `verified`, `logout_forced`, `completed`, etc.).
7. **Potential abuse surface**:
   - Some endpoints rely on minimal validation/rate limit patterns; consistency is incomplete.

---

## 3) Production Target Architecture (To-Be)

## 3.1 Deletion Policy and Data Handling

- This service is **orchestration + compliance signaling**, not destructive deletion executor on Shopify.
- Required action on submit:
  - Mark deletion intent.
  - Trigger/require logout immediately.
  - Queue internal deletion workflow for app-owned data stores only.
  - For Shopify customer data, do **anonymization/flagging + legal workflow**, not direct destructive API deletion.

## 3.2 Identity & Session Rules

### Login source coverage

Supported account types in this repo:
- Google login
- Email/password login
- Guest session

Each request must map to normalized identity:
- `identity_type`: `google | email | guest`
- `identity_key`: stable unique key (e.g., customer id, verified email hash, guest UUID)

### Hard submission preconditions

`/api/data-deletion-request` must accept only if all true:
1. valid OTP verify token;
2. active authenticated session context;
3. session matches identity being deleted;
4. no conflicting in-progress case for same identity (idempotent response allowed).

### Mandatory logout rule

After request creation, backend returns explicit contract:
```json
{
  "status_url": "...",
  "force_logout": true,
  "logout_url": "/account/logout?reason=data_deletion_request"
}
```
Frontend must immediately redirect logout (no UI redesign required).

### Re-login for subsequent requests

- A new deletion request requires:
  - fresh authenticated session, and
  - fresh OTP verify token.
- No “silent bypass” from previous verification flags.

---

## 4) Backend Specification (Normalized)

## 4.1 Endpoint Contract Spec

### A) `POST /api/verify-email`

**Purpose**: start verification challenge.

**Input**
```json
{ "email": "user@example.com" }
```

**Rules**
- validate email format
- normalized lowercase
- configurable rate limit by IP + email + device fingerprint (if provided)
- if account existence must be protected, return generic response to avoid enumeration

**Output (safe generic)**
```json
{ "success": true, "message": "If account exists, code has been sent." }
```

### B) `POST /api/verify-otp`

**Input**
```json
{ "email": "user@example.com", "otp": "123456" }
```

**Output**
```json
{
  "success": true,
  "verify_token": "vt_...",
  "verify_token_expires_in": 300
}
```

**Rules**
- OTP one-time use
- lockout after configurable failed attempts
- token cryptographically strong (not short `Math.random`)

### C) `POST /api/data-deletion-request`

**Input**
```json
{
  "email": "user@example.com",
  "verify_token": "vt_...",
  "session_token": "ss_...",
  "identity_type": "google"
}
```

**Output**
```json
{
  "request_id": "drq_...",
  "status_url": "/pages/user-data-deletion?code=...",
  "force_logout": true,
  "logout_url": "/account/logout?reason=data_deletion_request"
}
```

**Rules**
- verify token bound to same identity/email
- verify active session bound to same identity
- create case state = `requested`
- emit audit event
- return force logout contract

### D) `GET /api/data-deletion-status?code=...`

**Output**
```json
{
  "request_id": "drq_...",
  "status": "requested|verified|queued|processing|completed|rejected",
  "progress": 0,
  "step": "Queued",
  "updated_at": "2026-05-03T00:00:00.000Z"
}
```

**Rules**
- no fake progress generation for production
- status is workflow-driven

### E) `POST /api/resolve-case`

**Purpose**: map `email/ref code` -> canonical code.

**Rules**
- strict rate-limit and anti-enumeration
- return generic error where possible

### F) `POST /api/customer-login`

**Purpose**: register/reconcile authenticated storefront session for deletion flow.

**Input**
```json
{
  "identity_type": "email",
  "identity_key": "customer_123",
  "email": "user@example.com",
  "storefront_session_id": "..."
}
```

**Output**
```json
{
  "session_token": "ss_...",
  "expires_in": 900
}
```

---

## 4.2 State Machine Spec

Allowed transitions:

- `initiated` -> `verified` -> `requested` -> `queued` -> `processing` -> `completed`
- `requested|queued|processing` -> `rejected` (if policy conflict)
- terminal: `completed`, `rejected`, `cancelled`

No backward transitions.

---

## 5) Database Schema (Production-Ready)

> Current repo uses Redis key-value. Production should keep Redis for cache/rate-limit and add persistent DB (PostgreSQL recommended) for compliance/audit.

## 5.1 PostgreSQL Tables

### `deletion_requests`
- `id` (uuid, pk)
- `request_code` (varchar, unique)
- `identity_type` (varchar, check in google/email/guest)
- `identity_key` (varchar, indexed)
- `email_normalized` (varchar, nullable, indexed)
- `source` (varchar: storefront/theme/api)
- `status` (varchar, indexed)
- `reason` (text, nullable)
- `submitted_at` (timestamptz)
- `completed_at` (timestamptz, nullable)
- `force_logout_at` (timestamptz, nullable)
- `created_at` (timestamptz default now())
- `updated_at` (timestamptz default now())

### `deletion_request_events`
- `id` (uuid, pk)
- `request_id` (uuid, fk -> deletion_requests.id)
- `event_type` (varchar)
- `event_payload` (jsonb)
- `created_at` (timestamptz default now())

### `identity_sessions`
- `id` (uuid, pk)
- `session_token_hash` (varchar, unique)
- `identity_type` (varchar)
- `identity_key` (varchar, indexed)
- `email_normalized` (varchar, nullable)
- `storefront_session_ref` (varchar, nullable)
- `issued_at` (timestamptz)
- `expires_at` (timestamptz, indexed)
- `revoked_at` (timestamptz, nullable)

### `otp_challenges`
- `id` (uuid, pk)
- `email_normalized` (varchar, indexed)
- `otp_hash` (varchar)
- `attempt_count` (int default 0)
- `max_attempts` (int default 5)
- `expires_at` (timestamptz)
- `consumed_at` (timestamptz, nullable)
- `created_at` (timestamptz default now())

## 5.2 Redis Keys (kept)

- `rate:*` for short-window limits
- `cache:case_status:*` optional
- avoid storing canonical compliance records only in Redis

---

## 6) API Audit: Current vs Required Changes

## 6.1 `/api/verify-email`
- **Current**: checks Shopify existence and reveals 404.
- **Need upgrade**:
  - optional anti-enumeration generic response,
  - stronger rate limiting,
  - event logging.

## 6.2 `/api/verify-otp`
- **Current**: simple OTP compare, creates transient token with `Math.random` style generator.
- **Need upgrade**:
  - CSPRNG token,
  - attempts counter + lockout,
  - bind token to session context.

## 6.3 `/api/data-deletion-request`
- **Current**: allows create with verify token; no enforced logged-in session; uses cooldown logic.
- **Need upgrade**:
  - mandatory valid session token,
  - enforce identity consistency,
  - return `force_logout` contract,
  - remove bypass/cooldown semantics as primary gate.

## 6.4 `/api/data-deletion-status`
- **Current**: fake progress from elapsed time.
- **Need upgrade**:
  - workflow-backed status only,
  - no pseudo completion.

## 6.5 `/api/resolve-case`
- **Current**: basic rate limit and case lookup.
- **Need upgrade**:
  - tighten enumeration protections,
  - consistent generic errors for unknown emails where policy requires.

## 6.6 `/api/customer-login`
- **Current**: emits temporary login_session by email only; not enforced elsewhere.
- **Need upgrade**:
  - authoritative session issue/bind by identity type,
  - integrated enforcement by request submission endpoint.

---

## 7) Frontend Integration Spec (No UI changes)

> **Important**: Keep existing markup/CSS structure intact. Only logic wiring changes in JS.

## 7.1 `user-data-deletion-request` logic updates

Required behavior updates:
1. Include `verify_token` from `verifyOTP()` response and persist in-memory.
2. Include `session_token` (obtained via `/api/customer-login`) in submit payload.
3. On submit success, if `force_logout=true`, do immediate redirect to `logout_url` first.
4. After logout roundtrip, user can track request via status URL or manual code lookup.

## 7.2 `user-data-deletion` tracking page logic updates

- Keep current card/progress UI unchanged.
- Only status polling contract updated to new status fields.
- If status indicates `completed`, show completion message as today.

---

## 8) Security, Compliance, and Ops Checklist

1. CORS strict allowlist per storefront domains.
2. Structured logs with request IDs.
3. PII minimization in logs.
4. OTP/email provider retry policy + circuit breaker.
5. Dead-letter queue for async processing failures.
6. Monitoring SLOs:
   - OTP send success rate
   - verify success ratio
   - deletion request creation latency
   - forced logout success rate
7. Audit export endpoint for compliance officers (read-only).

---

## 9) Implementation Plan (Phased)

### Phase 1 (Critical logic fix)
- Enforce session token in `/api/data-deletion-request`.
- Return `force_logout` + `logout_url`.
- Remove fake bypass semantics.
- Keep UI unchanged.

### Phase 2 (Data model hardening)
- Introduce PostgreSQL tables + event trail.
- Move canonical request lifecycle from Redis-only to DB + Redis cache.

### Phase 3 (Operational excellence)
- Alerts, dashboards, audit exports, anti-abuse refinements.

---

## 10) Definition of Done (DoD)

A release is accepted only if:

1. User can submit deletion request only with valid OTP + valid active session.
2. Submission response always instructs force logout.
3. User must re-login before new request.
4. No destructive deletion is executed directly against Shopify customer records.
5. UI layout/theme (Ella-6.6.2 presentation) remains unchanged.
6. `MASTER_SPEC.md` updated in same PR.

---

## 11) Current Revision Metadata

- Spec revision date (UTC): **2026-05-03**.
- Revision type: **Initial full normalization + production hardening blueprint**.
- Applies to: Google / Email / Guest flows in `user-data-deletion` repo only.
- Hotfix note: `POST /api/data-deletion-request` must gracefully accept legacy frontend submit path (email-only after OTP verify via `verify_pass`) to avoid `Missing data` errors while frontend rollout catches up.

- Runtime compatibility update (2026-05-03): OTP verification grace for submit is 15 minutes via `verify_pass`/`verified` flags to prevent false `Verification required` during production latency or delayed submit actions.

## 12) Implementation Progress Update (2026-05-03)

### Completed in code
- Added force-logout response contract in `POST /api/data-deletion-request`:
  - `force_logout: true`
  - `logout_url: "/account/logout?reason=data_deletion_request"`
- Enforced re-login gate for deletion flow steps by requiring `login_session` in:
  - `POST /api/verify-email`
  - `POST /api/verify-otp`
  - `POST /api/data-deletion-request`
- Added submit-time session invalidation after request creation (or active-case return), forcing a new login session for future submissions.
- Added per-email rate limit guards:
  - OTP send rate limit
  - OTP verify rate limit
  - Deletion submit rate limit
- Kept backward compatibility for verification (`verify_token` or legacy `verify_pass`/`verified`) to avoid rollout breakage.

### Remaining for full production-grade completion
- Replace weak token/session generation (`Math.random`) with cryptographically strong generator.
- Bind login session to real storefront auth proof (signed token/JWT/HMAC), not only email-key Redis lookup.
- Add global + IP-based rate limits and bot defenses (captcha/risk scoring) in addition to per-email limits.
- Implement structured audit events for every state transition and security decision.
- Migrate canonical compliance records from Redis-only to persistent DB (PostgreSQL) with immutable event log.
- Align frontend request payloads to always send `login_session` and `verify_token`, then retire legacy fallback flags.

- Compatibility fix (2026-05-03): removed hard `login_session` requirement from OTP send/verify payload validation to prevent immediate `Missing data` on legacy frontend; backend now auto-bootstraps/returns `login_session` from `/api/verify-email` and validates session only when provided.
- Logic normalization update (2026-05-03): request parsers now accept alias fields (`email|input|user.email`, `login_session|loginSession|session`, `verify_token|verifyToken`) to prevent payload-shape regressions and improve UX reliability without UI markup changes.
- Security/UX balance update (2026-05-03): backend now enforces existence of server-side login session for OTP verify and submit, while OTP-send bootstraps session automatically for legacy frontend and returns it in API response.
- Hotfix robustness update (2026-05-03): API now accepts email from either JSON body aliases or query-string fallback (`?email=`) to avoid `Missing data` failures caused by inconsistent client payload encoding during storefront rollout.
- Stability fix (2026-05-03): improved error semantics for UX (`Email required`, `OTP required`, `Unable to send verification code`) and added verified-submit fallback path when `login_session` is unexpectedly missing but OTP verification state is still valid.
- Critical bugfix (2026-05-03): fixed `hasLegacyVerification` reference ordering in `/api/data-deletion-request` that could trigger runtime `Server error` on submit; verification flags are now loaded before session fallback checks.
- Resilience update (2026-05-03): `/api/verify-email` now returns explicit `503 Verification service temporarily unavailable` when Shopify customer-check upstream fails, avoiding opaque 500s during dependency outages.
