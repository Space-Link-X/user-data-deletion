# FULL FILE 3 — `MASTER_SPEC.md`

```md
# MASTER_SPEC.md

Updated 2026-05-05

## Current Status

### Completed
- OTP resend cooldown: 60 seconds
- Submit throttle: max 3 requests / 15 minutes
- Duplicate submit lock
- Force logout after successful request
- Shopify UI layout preserved
- Phase 2 frontend UX improvements completed
- Status text for Send / Verify / Submit actions
- Busy state button protection
- Frontend resend countdown
- Better retry / network handling

### Stable Flow
1. Shopify customer login required
2. customer-me issues login_session
3. verify-email sends OTP
4. verify-otp issues verify_token
5. data-deletion-request creates case
6. force logout
7. redirect to status tracker

### Constraints
- Do not break current UI card layout
- Do not remove logout redirect flow
- Do not expose internal tokens
- Keep Shopify copy-paste compatibility

### Recommended Next Phase
- Replace Math.random token generation with crypto secure random
- Add IP rate limit
- Add audit logs
- Replace Redis-only state with PostgreSQL
- Real worker queue progress states
- Admin review dashboard
```
