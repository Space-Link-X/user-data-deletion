# Shopify Frontend State

## Canonical File

The canonical Shopify section reference is stored in this repo at:

`docs/shopify/page-user-data-deletion.liquid`

The live Shopify file is outside this GitHub repo and must be manually pasted into:

`sections/page-user-data-deletion.liquid`

When updating Shopify frontend, always paste the full file. Do not apply partial snippets or partial diffs.

## Current Behavior

The current frontend keeps the approved UI/UX and implements auth detection without trusting cached customer identity:

- Liquid customer bootstrap sets:
  - `window.customerEmail`
  - `window.customerId`
  - `window.customerLoggedIn`
- `detectByLiquid()` issues backend session only when Liquid provides a customer email.
- `detectByProxy()` remains available for `/apps/privacy/customer-status` after App Proxy activation.
- `startAuthHandoff()` uses `/customer_authentication/login?return_to=...` when Liquid/App Proxy cannot confirm the customer.
- `clearLegacyAuthCache()` removes stale local keys that caused wrong-user detection.

## Preserved Flows

The following flows must remain unchanged unless explicitly requested:

- OTP send flow via `POST /api/verify-email`.
- OTP verify flow via `POST /api/verify-otp`.
- Submit flow via `POST /api/data-deletion-request`.
- Cooldown button state and timing.
- Force logout redirect from `data.logout_url`.
- Progress step UI.
- Existing visible user-facing messages.

## Manual Deployment Checklist

1. Deploy backend changes first.
2. Open Shopify Admin.
3. Go to `Online Store -> Themes -> Edit code`.
4. Open `sections/page-user-data-deletion.liquid`.
5. Replace the entire file with `docs/shopify/page-user-data-deletion.liquid`.
6. Save.
7. Test:
   - User A login -> privacy page shows User A only.
   - Manual logout -> privacy page must not show stale `Signed in as ...`.
   - User B login in the same browser -> privacy page shows User B only.
   - Fast account-click/login return -> privacy page uses Shopify handoff and then detects current Liquid customer.

## Maintenance Notes

- If App Proxy becomes active, keep the existing `/apps/privacy/customer-status` path.
- Do not store customer email as an auth source in localStorage.
- Do not restore signed-in UI from cached browser values.
- If auth detection appears intermittent, inspect Liquid hydration and App Proxy activation before adding new client-side fallbacks.
