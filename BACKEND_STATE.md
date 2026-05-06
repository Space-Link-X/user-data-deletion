# Backend State

## Runtime APIs

Current API files:

- `api/customer-me.js`
  - Issues a privacy `login_session` only when `signed_in` is true and a concrete customer email is provided.
  - Stores `login_session:{email}` in Redis with TTL.
  - Must not use anonymous fallback identities such as `session-user`.

- `api/customer-status.js`
  - Future App Proxy auth endpoint.
  - Reads Shopify App Proxy query params `logged_in_customer_email` and `logged_in_customer_id`.
  - Returns `{ logged_in:true, email, customer_id }` only when both values exist.

- `api/verify-email.js`
  - Validates `login_session:{email}` before sending OTP.
  - Preserves OTP cooldown behavior.

- `api/verify-otp.js`
  - Validates `login_session:{email}` and OTP before issuing `verify_token`.

- `api/data-deletion-request.js`
  - Validates `login_session` and `verify_token`.
  - Applies submit rate limit and processing lock.
  - Deletes login/OTP/verify token keys after request creation.
  - Returns `logout_url` for force logout behavior.

- `api/data-deletion-status.js`
  - Returns progress status for deletion case code.

- `api/resolve-case.js`
  - Resolves deletion cases with rate limiting and Shopify customer checks.

- `api/webhook-customer-create.js`
  - Handles Shopify customer create webhook.

## Removed / Forbidden Pattern

`api/customer-session-status.js` must remain removed under the current architecture.

Reason:

- Redis can validate that a previously issued privacy `login_session` exists for an email.
- Redis cannot prove that the browser is currently logged into Shopify as that same email after account switching or manual logout.
- Restoring signed-in UI from this pattern caused wrong-user detection.

## Security Invariants

- Privacy session issuance requires a real email.
- OTP and submit endpoints must validate `login_session:{email}`.
- Submit must preserve force logout behavior.
- Browser localStorage must not be treated as proof of Shopify customer identity.
- App Proxy can become a realtime source only after Shopify signs/provides current customer identity.

## Recommended Future Hardening

- Replace random session generation with cryptographically strong tokens.
- Add OTP fail counter lockout.
- Make `verify_token` consume-once if not already guaranteed in all paths.
- Add generic responses where user enumeration is a concern.
- Add audit logging metadata for deletion requests.
- Add IP/request throttling at the edge or API layer.
