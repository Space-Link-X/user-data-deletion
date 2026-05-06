# Auth State - User Data Deletion

## Final Auth Architecture

This project uses the following privacy-page authentication architecture as the current stable baseline:

1. Shopify Liquid is the primary customer identity source.
   - `sections/page-user-data-deletion.liquid` exposes `window.customerEmail`, `window.customerId`, and `window.customerLoggedIn` from `{% if customer %}`.
   - The frontend only asks the backend to issue a privacy `login_session` when a concrete customer email is available.

2. Shopify App Proxy remains in the flow as a future realtime auth source.
   - Current path: `/apps/privacy/customer-status`.
   - Backend handler: `api/customer-status.js`.
   - Keep this fallback in place for future activation, but do not rely on it while App Proxy is inactive.

3. If Liquid and App Proxy do not confirm the customer, use Shopify storefront login handoff.
   - Route: `/customer_authentication/login?return_to=<current privacy page>`.
   - This is the required fallback instead of trusting cached browser/localStorage customer identity.
   - This prevents stale user A/user B cross-account detection after account switching or manual logout.

4. Browser-cached auth identity must not be used for signed-in detection.
   - Do not restore `Signed in as ...` from `localStorage`.
   - Do not reuse cached `customer_email`, `customer_id`, or cached privacy `login_session` to identify a customer.
   - `localStorage` cleanup remains for legacy keys and `verify_token` cleanup only.

5. Backend privacy sessions require a concrete email.
   - `api/customer-me.js` returns `{ logged_in:false }` if `signed_in` is false or if no email is provided.
   - The old `session-user` fallback is unsafe and must not be restored.

## Current Safe Auth Order

The Shopify frontend auth gateway must follow this order:

1. Clear legacy cached auth keys.
2. Try Liquid customer detection via `window.customerLoggedIn` and `window.customerEmail`.
3. Try App Proxy detection via `/apps/privacy/customer-status` for future compatibility.
4. If still unresolved, redirect top-level to `/customer_authentication/login?return_to=...` with a bounded sessionStorage handoff counter.
5. If Shopify still cannot confirm a customer after bounded handoff attempts, show `Please sign in to your customer account.`.

## Non-Negotiable Stability Rules

- Do not change UI/layout/copy unless explicitly requested.
- Do not break OTP send/verify, cooldown, rate-limit, submit, or force logout behavior.
- Do not add cached customer identity fallback.
- Do not reintroduce `api/customer-session-status.js` unless the design includes a reliable Shopify-current-customer binding; Redis session validation alone is not enough to know the currently logged-in Shopify customer.
- Do not issue privacy sessions without a real customer email.

## Known Limitation

While App Proxy is inactive, first-time auth detection still depends on Shopify Liquid hydration after the storefront login handoff. The frontend cannot safely infer the current customer's email if both Liquid and App Proxy are unavailable.

## Upgrade Path

When App Proxy can be activated:

1. Verify `/apps/privacy/customer-status` receives Shopify signed customer query params.
2. Confirm the endpoint returns the current customer email and customer ID only when Shopify signs the request.
3. Keep Liquid as primary and App Proxy as the realtime fallback.
4. Keep storefront login handoff as the final fallback.
5. Keep cached browser identity disabled.
