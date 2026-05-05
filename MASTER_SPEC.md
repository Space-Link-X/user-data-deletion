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
