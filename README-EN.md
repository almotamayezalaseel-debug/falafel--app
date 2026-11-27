# V46 Deep Final — Al-Mutamayiz Al-Aseel Falafel

This package is an additive repair based on the available V45 application sources. Existing local arrays, localStorage data, application sections and legacy features are preserved. No live Supabase data was deleted or modified while preparing this package.

## Files

- `index.html` — full application page.
- `manifest.webmanifest`, `icon-192.png`, `icon-512.png` — PWA metadata and original icons.
- `firebase-config.js` — public Firebase web configuration and the exact registered app name `almotamayezaseelfalafel`.
- `firebase-messaging-sw.js` — web background FCM service worker.
- `falafel-notification.jpg` — default falafel image for a test notification.
- `V45-SUPABASE-MIGRATION.sql` — customer email/Auth linking and V45 helper functions.
- `V46-SUPABASE-MIGRATION.sql` — owner authorization, wallets, section content, FCM settings and aggregate analytics.
- `supabase/functions/send-notification/index.ts` — FCM sender Edge Function.

## Owner cloud authentication

The Supabase library is loaded from the exact UMD path:

`https://cdn.jsdelivr.net/npm/@supabase/supabase-js@2/dist/umd/supabase.min.js`

The online owner sign-in calls `supabase.auth.signInWithPassword({ email, password })`, then reads only `id,email,role` from `owner_access` and checks `role = مالك`. The browser never selects `password_hash`; account passwords remain in Supabase Auth.

Network failures, invalid credentials, email-not-confirmed errors and RLS authorization failures are reported separately. A real sign-in test still requires the owner's password and the live Supabase project.

## Database migration order

Use the existing project only:

`https://cvoicturjwrzqnqufjwu.supabase.co`

1. Open Supabase → SQL Editor.
2. If the V45 helper migration has not already been applied, review and run `V45-SUPABASE-MIGRATION.sql` first.
3. Run `V46-SUPABASE-MIGRATION.sql` second.
4. Review the read-only verification queries at the end of V46 SQL.

The included SQL files do not contain `DROP TABLE`, `DROP COLUMN`, `TRUNCATE` or row deletion statements. V46 replaces only its explicitly named V46 policies and adds/updates helper objects. It does not remove stale push-token rows. If duplicate `push_tokens.fcm_token` values exist, the migration stops with an explicit error instead of deleting any rows.

The confirmed `owner_access` schema includes `password_hash`. Browser grants are limited to `id,email,role,created_at`, and the migration explicitly revokes column-level SELECT on `password_hash` from `PUBLIC`, `anon` and `authenticated`.

## Offline owner login

- Choose the offline option in the owner access chooser.
- The initial local PIN is `123456789` and must be changed on first use.
- The legacy one-digit emergency value (1–9) is accepted only while the first PIN change is mandatory.
- After saving a new PIN, the owner dashboard opens and Settings is shown directly.
- The local PIN is separate from Supabase Auth. Only a PBKDF2 verifier and salt are stored, never the plain PIN.
- After the next successful cloud sign-in, the device attempts to restore/synchronize the verifier through `owner_offline_credentials`.
- Existing local data and supported local functions remain available offline. Anything requiring Supabase, Storage or push delivery waits for a network connection.

Secure verification, GPS and web push require the app to be opened from a published HTTPS URL. Do not use a `content://` file URL when testing geolocation or web push.

## Owner controls, settings and content

The owner landing order is: “إدارة المتميز الأصيل”, “الإدارة والتحكم”, “الإعدادات”, then “الخروج”. A quick navigation bar is available in owner controls, and Settings has horizontal section navigation.

The accordion content editor handles text/image elements in the supported sections, header logo image, additional custom content and navigation order. Hiding an item requires confirmation; the original row is retained and can be restored. No content is automatically deleted.

Edits are saved locally first and queued for sync. Failed synchronization keeps the item in the pending queue. Sync retries when online with a valid cloud-owner session. Content images are compressed to WebP, maximum side 1100px, before Storage upload when `owner-content-v46` is available.

Wallet management uses `wallets`: general, branch and worker wallets. Worker wallets are scoped to the assigned `assigned_user_id` through RLS. Creating/updating/deleting wallets requires an online cloud-owner session.

## Firebase Cloud Messaging

The Firebase app name is exactly `almotamayezaseelfalafel` (no hyphens or commas).

- Place `firebase-config.js` and `firebase-messaging-sw.js` in the website root next to `index.html`.
- Web push and service workers require an HTTPS origin. Localhost is suitable for local development; verify real FCM delivery on the published HTTPS origin.
- The application requests notification permission only after the user presses the enable button.
- Device tokens are stored in `push_tokens`. Authenticated devices are linked through the Edge Function; guest devices can register with `user_id = null`.
- “Customers only” targeting relies on `push_tokens.user_id` matching `customers.auth_user_id`. Legacy phone-only accounts without Auth may be treated as guest devices for this target.

### Supabase Edge Function secrets

Never place server secrets in `index.html` or `firebase-config.js`. Add these in Supabase Edge Function secrets:

- `FIREBASE_SERVICE_ACCOUNT_JSON` — Firebase Admin service account JSON for project `almotamayezaseel-2361a`.
- `SUPABASE_SERVICE_ROLE_KEY` or `SUPABASE_SECRET_KEY` — server-only Supabase key.
- `SUPABASE_PUBLISHABLE_KEY` or `SUPABASE_ANON_KEY` — public project key.
- `ORDER_WEBHOOK_SECRET` — a long random secret you generate and keep private.

The VAPID key in `firebase-config.js` is public and used for browser Web Push subscription. It is not sufficient for server-side FCM sending. The Edge Function uses the Firebase service account to obtain an OAuth token for FCM HTTP v1.

Deploy `supabase/functions/send-notification/index.ts` as `send-notification`. Then create a Database Webhook on `public.orders` for `INSERT`, targeting the Edge Function URL and sending:

`x-order-webhook-secret: <the same ORDER_WEBHOOK_SECRET value>`

The owner must be able to read their own `owner_access` row. This package does not deploy the function, create the webhook or send a real push notification in the user's cloud account.

## Deploy with HTTPS on Cloudflare Pages

1. Extract the ZIP.
2. Create a Cloudflare Pages project using Direct Upload.
3. Upload the folder contents so `index.html` is at the site root alongside the manifest, Firebase files and icons.
4. Open the resulting HTTPS URL and test owner/customer login and order flow.
5. Configure and deploy the Firebase Edge Function before enabling real FCM delivery.

See `DEPLOY-HTTPS-AR.md` for detailed steps.

## APK

This package contains a web application and web FCM service-worker files, not an Android Studio/Gradle project. No APK was built. Native background FCM in an APK requires the Android wrapper/project to include Firebase Messaging SDK, Google Services configuration and the matching `google-services.json`. See `ANDROID-APK-GUIDE-AR.md`.

## Validation and limits

- V47 adds an owner store-hours panel using Asia/Aden time: Saturday–Thursday 09:00–22:00 by default, Friday closed by default. The owner can edit the hours/days, disable automation and control the store manually, or permanently delete the schedule and switch to manual mode.
- The menu remains browsable while closed, but checkout confirmation is blocked. Existing points logic and Add-to-cart / checkout button colors are unchanged.
- Hours/status are cached locally. To synchronize across devices, the owner may run `V47-STORE-HOURS-RLS-OPTIONAL.sql` manually in Supabase SQL Editor. This SQL was not executed against the live project.
- Customers may leave the branch blank; the order is stored for owner branch assignment. Local orders awaiting assignment appear in the owner order list. A synced order is updated remotely when owner authorization permits.
- New order timestamps display in Yemen time (Asia/Aden).
- No database tables or columns were deleted/renamed, and no live SQL was run.
- All 23 inline JavaScript blocks passed `node --check`; the combined inline scripts also passed syntax validation without top-level declaration conflicts.
- Firebase config and service worker passed Node syntax checks; `manifest.webmanifest` is valid JSON.
- An interactive browser could not be run in the build environment because the browser sandbox rejected the process.
- No live Supabase login, SQL execution, live Edge Function deployment or real FCM delivery was performed.
- `index.html` is readable HTML. No artificial obfuscation/encryption was applied because the source package did not contain a reproducible prior encryption tool or build command.
