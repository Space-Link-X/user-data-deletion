## UPDATE 2026-05-05

### Current Stable State

System flow operational:

* OTP cooldown realtime stable
* Submit rate limit 3 requests / 15 min stable
* Progress tracking stable
* Logout redirect stable
* Backend APIs operational

### Root Cause Found

Shopify Liquid `{% if customer %}` login detection inconsistent due to render timing/cache/account-domain sync.

### New Final Auth Architecture

PHASE AUTH-PROXY:

* Added `api/customer-status.js`
* Shopify App Proxy slug `/apps/privacy/customer-status`
* Frontend should call realtime endpoint instead of Liquid customer object
* Eliminates login race condition / delayed hydration

### Next Required Shopify Frontend Update

Replace old auth bootstrap in `sections/page-user-data-deletion.liquid`

Use:

`fetch('/apps/privacy/customer-status')`

Then pass email/customer_id into `/api/customer-me`

### Security Roadmap

* OTP fail counter lockout
* verify_token consume-once
* generic resolve-case response
* optional IP rate limiting
* audit log metadata

### UI Status

Current UI approved. No layout/CSS changes required.

## Change: Fix race condition account auth detection on privacy page
- Files changed:
  - docs/shopify/page-user-data-deletion.liquid
  - MASTER_SPEC.md
- Reason:
  - Trạng thái đăng nhập có thể chưa hoàn tất redirect account domain, làm probe cũ false-negative và kẹt ở trạng thái chưa đăng nhập.
- Impact:
  - Chuyển luồng check auth sang App Proxy `/apps/privacy/customer-status` để lấy realtime auth signal; giữ nguyên UI/UX, OTP flow, rate-limit và logout behavior.
- Next step:
  - Paste full file vào Shopify section `sections/page-user-data-deletion.liquid` và verify theo kịch bản đăng nhập nhanh.


## Change: Restore non-breaking Shopify auth fallback
- Files changed:
  - docs/shopify/page-user-data-deletion.liquid
  - MASTER_SPEC.md
- Reason:
  - App Proxy-only fallback made login detection worse when the proxy signal is unavailable or not hydrated, so the original Shopify redirect probe/reload path must remain as a fallback.
- Impact:
  - Keeps the approved UI/UX, OTP, rate-limit, and force logout behavior unchanged while using Liquid first, App Proxy second, and the original Shopify probe/reload fallback last.
- Next step:
  - Paste the full updated Shopify file into `sections/page-user-data-deletion.liquid` and verify both normal signed-in return and quick account-click race scenarios.

## Change: Add cached session validation fallback for Shopify auth races
- Files changed:
  - api/customer-session-status.js
  - docs/shopify/page-user-data-deletion.liquid
  - MASTER_SPEC.md
- Reason:
  - Shopify Liquid and account redirect checks can remain intermittent when App Proxy is inactive; a previously issued backend login session should be validated and reused instead of forcing repeated Shopify auth detection.
- Impact:
  - Adds a backend-validated cached session fallback without changing UI/layout, OTP cooldown, rate-limit, submit, or force logout behavior; App Proxy remains present for future activation.
- Next step:
  - Deploy the backend endpoint, paste the full updated Shopify file, and verify reload/return-from-account scenarios in a browser that has already received a valid privacy login session once.

## Change: Remove unsafe cached session auth and use Shopify storefront login handoff
- Files changed:
  - api/customer-session-status.js
  - docs/shopify/page-user-data-deletion.liquid
  - MASTER_SPEC.md
- Reason:
  - Browser-cached customer sessions can identify the wrong customer after account switching or manual logout, while App Proxy is currently inactive and cannot be the primary realtime auth source.
- Impact:
  - Removes cached-session auth restoration, keeps Liquid and future App Proxy detection, and uses Shopify's `/customer_authentication/login?return_to=` top-level handoff to complete login hydration without changing UI/layout, OTP, rate-limit, submit, or force logout behavior.
- Next step:
  - Deploy the removal of `api/customer-session-status.js`, paste the full updated Shopify file, then verify account switching, manual logout, and fast login-return scenarios.

## Change: Require verified customer email before issuing privacy session
- Files changed:
  - api/customer-me.js
  - MASTER_SPEC.md
- Reason:
  - A privacy login session must be tied to a concrete customer email; fallback identities such as `session-user` are unsafe for account switching and data deletion flows.
- Impact:
  - Backend refuses to issue a logged-in privacy session when Shopify/frontend auth does not provide an email, while preserving existing OTP, submit, rate-limit, and force logout behavior.
- Next step:
  - Deploy with the Shopify handoff update and confirm all signed-in states display only the currently authenticated customer's email.
