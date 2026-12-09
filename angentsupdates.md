# Agent Updates

## 2026-10-12 9:00 AM EDT — Codex

### What it did

- Added the approved single-track race-management improvements on
  `feature/race-ops-first-party-heatmaps`: transactional race creation/class selection/results
  saving/publication, optimistic revision conflict protection, immutable official-result
  snapshots, guarded deletion, class configuration snapshots, safe CSV export, explicit racer
  identities, Supabase Realtime result refresh, and a public pit display.
- Preserved Little Doo's existing `fastest`, `consistency`, and `both` scoring modes.
  No offline scoring, staff-role system, series/championship logic, SaaS tenancy, onboarding,
  subscriptions, or billing features were added.
- Added a first-party, batched behavioral analytics collector with strict route allowlisting,
  sampled movement, clicks/dead clicks, scroll/attention/section measurements, responsive
  coordinate metadata, site/layout versions, and failure isolation.
- Added the private admin Heatmaps workspace with click, movement, scroll, and attention modes;
  Gaussian-smoothed intensity rendering; device/page/date/version filters; synchronized
  same-origin iframe preview; element/section overlays; dead-click and section summaries; and
  PNG export.
- Added a privacy policy and footer link. No analytics consent popup was added.

### Database changes

- Added `supabase/migrations/202610120001_race_operations.sql`.
  - Adds revision columns to `races`.
  - Adds per-race catalog/rules/fee/scoring snapshots to `classes`.
  - Adds optional stable `racer_id` and `updated_at` fields to `results`.
  - Adds `racers` and immutable `race_result_versions` tables, indexes, foreign keys, RLS,
    and admin policies.
  - Adds admin-checked transactional RPCs for race creation, class assignment, catalog-class
    creation, atomic result saving, publication snapshots, and guarded deletion.
  - Adds existing race tables to the Supabase Realtime publication only when missing.
- Added `supabase/migrations/202610120002_first_party_heatmaps.sql`.
  - Adds isolated site-version, session, pageview, interaction, section-view, and attention-cell
    tables with constraints and purpose-built indexes.
  - Enables RLS, revokes anonymous table access, grants admin-only reads, and reserves writes
    for the server-side service role.
  - Adds an admin-only 120-day retention purge function.
- These migrations were committed for review but were not applied to the live database.

### Other relevant changes

- New server-only requirement: `SUPABASE_SERVICE_ROLE_KEY`.
- New version/origin configuration is documented in `.env.example` and
  `docs/FIRST_PARTY_ANALYTICS.md`.
- Heatmap tracking fails closed on admin, API, contact, gallery/upload, privacy, booking,
  checkout, payment, login, account, contract, customer, order, rental, registration, profile,
  and unknown routes. Signed-in users and iframe previews are also excluded.
- The heatmap collector never registers keyboard/input/change listeners and never sends form
  values or arbitrary page text.
- Added focused tests for route exclusions, device classes, CSV formula neutralization, and
  invalid zero/negative passes.
- Verification status at this push: source was statically reviewed, but local lint, test, and
  production build could not be executed because the workspace command runner failed before
  starting PowerShell. No check is claimed as passed.
- No merge or production deployment was performed.


## 2026-10-12 9:06 AM EDT — Codex

### What it did

- Corrected the Heatmaps admin shell so the standard management sidebar cannot reappear at
  desktop breakpoints and squeeze the three-column analytics workspace.
- Changed the CSV utility's runtime scoring import to a relative TypeScript import so the
  repository's Node test runner can resolve it.

### Database changes

- None.

### Other relevant changes

- The initial Vercel preview checks failed. The connected build-log page requires a separate
  GitHub/Vercel login, and the local command runner still cannot start PowerShell, so no successful
  build is claimed in this entry.
- No migrations were applied.
- No merge or production deployment was performed.


## 2026-10-12 9:12 AM EDT — Codex

### What it did

- Inspected the authenticated Vercel preview build log.
- Removed the stale `scrollRatios` destructuring from `HeatmapCanvas` after the scroll heatmap
  was changed to consume projected visible points.

### Database changes

- None.

### Other relevant changes

- Vercel confirmed that the optimized production bundle compiled successfully; the prior preview
  stopped only at this TypeScript error. A new preview check was triggered by this push.
- No migrations were applied.
- No merge or production deployment was performed.


## 2026-10-12 9:31 AM EDT — Codex

### What it did

- Corrected two PostgreSQL function delimiters caught during the final migration audit.
- Made class and result reordering safe under the existing unique position indexes, deletes stale blank result rows before upserts, rejects incomplete/stale payloads, and allows a racer identity to be explicitly unlinked.
- Backfills additive class catalog/rule/fee snapshot columns for existing race classes without changing legacy business columns.
- Advances race revisions and immutable published snapshots when class membership or scoring display changes; class display changes now use an optimistic, admin-checked RPC.
- Captures clicks immediately so navigation clicks are not lost while retaining delayed probable-dead-click classification.
- Uses the exact newest recorded viewport width for spatial replay and avoids mixing device layouts in the optional All Traffic overlay.

### Database changes

- Updated the unexecuted migration `supabase/migrations/202610120001_race_operations.sql` only.
- No migration was applied and no production data or schema was changed.

### Other relevant changes

- A read-only production schema metadata check confirmed the existing race/class/result/catalog columns, UUID keys, unique order indexes, and `is_current_race_admin()` helper expected by the migration.
- The preceding branch preview completed a successful Vercel production build and targeted public/privacy/admin-gate smoke checks. This push triggers a fresh preview build for the fixes above.
- Local lint and Node tests still could not start because the workspace command runner fails before PowerShell launches; they are not claimed as passed.
- No merge or production deployment was performed.


## 2026-10-12 9:36 AM EDT — Codex

### What it did

- Recorded final verification for the combined race-operations and first-party heatmap branch.

### Database changes

- None. Both additive migration files remain unapplied.

### Other relevant changes

- Commit `cdab3d5a7b7b7f029243b4a1458b8741511e4e88` passed both connected Vercel preview production builds.
- Smoke-tested the updated branch homepage, event/class/results/privacy pages, a published race results page, the new live pit display, and admin authentication gate.
- Confirmed no first-party analytics ingestion request appeared on admin, contact, gallery, privacy, account, or checkout routes in the browser smoke pass.
- Checked mobile, tablet, and laptop layouts for the privacy/admin-gate views; the pre-existing homepage animation/container produces a minor roughly 8px mobile horizontal overflow that is outside these features and was not changed.
- Local ESLint and Node tests could not be executed because the workspace command runner still fails before starting PowerShell. The passing Next.js production build includes TypeScript validation, but no lint or unit-test pass is claimed.
- No merge, production deployment, or live database migration was performed.

## 2026-10-12 6:42 PM EDT — Codex

### What it did

- Applied the isolated first-party heatmap analytics schema to the production LDMB Supabase project `shxpqufymaxwvwamlmmz`.
- Verified the created tables, row-level security, admin read policies, service-role write access, indexes, foreign keys, constraints, and retention function.
- Added a follow-up migration that removes Supabase's automatic anonymous EXECUTE grant from the analytics-retention RPC.

### Database changes

- Applied Supabase migration `20261012224007_first_party_heatmaps`, corresponding to `supabase/migrations/202610120002_first_party_heatmaps.sql`.
- Created `web_analytics_site_versions`, `web_analytics_sessions`, `web_analytics_pageviews`, `web_analytics_interactions`, `web_analytics_section_views`, and `web_analytics_attention_cells`.
- Enabled RLS on all six tables; anonymous table access is denied, authenticated reads are limited by the existing `is_current_race_admin()` policy, and server-side writes use `service_role`.
- Created the analytics filter/lookup indexes and `purge_expired_web_analytics(integer)` retention function.
- Applied Supabase migration `20261012224209_lock_down_heatmap_retention_rpc`.
- Added `supabase/migrations/202610120003_lock_down_heatmap_retention_rpc.sql` to source control. The RPC is executable by authenticated users only and still enforces `is_current_race_admin()` internally; anonymous execution is denied.
- The separate race-operations migration `202610120001_race_operations.sql` was not applied.

### Other relevant changes

- The user added `SUPABASE_SERVICE_ROLE_KEY` to local `.env.local`; its value was not read, printed, or committed.
- Post-migration catalog checks confirmed all six analytics tables exist with RLS enabled and zero initial rows.
- Supabase security-advisor verification confirmed the anonymous SECURITY DEFINER warning introduced by the initial grant is resolved. The remaining signed-in warning is expected because the RPC is deliberately exposed to authenticated race admins and performs its own admin check.
- No application deployment, branch merge, or production-code release was performed.

## 2026-10-12 6:43 PM EDT — Codex

### What it did

- Aligned the heatmap migration filenames in source control with the exact migration versions recorded by the LDMB Supabase project.

### Database changes

- None additional in this commit.
- Renamed the source migration files to `20261012224007_first_party_heatmaps.sql` and `20261012224209_lock_down_heatmap_retention_rpc.sql` so future migration tooling recognizes the already-applied production versions instead of replaying them.

### Other relevant changes

- No application code changed.
- No merge or production application deployment was performed.

## 2026-10-12 7:34 PM EDT — Codex

### What it did

- Adapted race-results' individual race contestant registration workflow for LDMB's single permanent track.
- Added a private Contestant Registration admin page with race/class selection, optional verified-racer linking, automatic next running order, roster editing, scored-entry protection, and direct handoff to pass entry.
- Added results QR controls to Race Nights and the public spectator results page.
- The QR image uses `utm_source=local&utm_medium=screen&utm_campaign=results`; the visible and printable text link deliberately contains no campaign parameters.
- Added an in-dashboard explanation of racer identity linking.

### Database changes

- Re-applied the idempotent race-operations migration through the migration API so the manually-created schema is now recorded as `20261012232859_race_operations`.
- Renamed its source file to `supabase/migrations/20261012232859_race_operations.sql` to match production history.
- Applied `20261012233100_contestant_registration` and added `supabase/migrations/20261012233100_contestant_registration.sql`.
- Added the partial unique index `results_class_racer_unique` to prevent one verified racer identity from being registered twice in the same class.
- Added admin-checked RPCs `register_race_contestant`, `update_race_contestant`, and `remove_race_contestant`.
- Registration reuses LDMB's existing `results` roster: new contestants are saved as name/class/order rows with blank passes, so no series, championship, tenant, or SaaS tables were introduced.
- Removed anonymous EXECUTE grants from the prior race-operation RPCs and the new registration RPCs. Authenticated calls remain guarded by `is_current_race_admin()`.
- Existing race, class, result, and racer data was preserved.

### Other relevant changes

- Added `qrcode@1.5.4` and `@types/qrcode@1.5.5` for in-browser, first-party QR image generation.
- Added a focused test for tracked-versus-clean results URLs.
- Local lint and tests were not run because the workspace command runner still fails before PowerShell starts. Connected preview build verification is pending for this push.
- No merge or production application deployment was performed. The database migrations were applied to the LDMB Supabase project `shxpqufymaxwvwamlmmz`.

## 2026-10-12 7:36 PM EDT — Codex

### What it did

- Recorded verification for contestant registration, racer-link guidance, and results QR controls.

### Database changes

- None additional in this verification commit.

### Other relevant changes

- Vercel project `ldmb` completed a successful Preview production build for commit `04982a25adb3ad7a0bd1e7f83dacec37de2b80b2`; the build includes Next.js compilation and TypeScript validation.
- The duplicate `ldmb2` Vercel project reported `Deployment was blocked`; the active `ldmb` preview built successfully and is Ready.
- Smoke-tested the preview's public September results page. The Results QR button opened a generated QR image and displayed the clean, campaign-free typed URL beneath it.
- Confirmed the preview admin navigation contains Contestant Registration and that the route remains protected by the existing admin authentication gate.
- A live add/edit/remove contestant mutation was not performed because the preview domain did not have an authenticated admin session; no production result rows were created or modified during testing.
- Local lint and Node tests remain unrun because the workspace command runner still fails before PowerShell starts.
- No merge or production application deployment was performed.

## 2026-10-12 8:14 PM EDT — Codex (GPT-5)

### What it did

- Reworked the Racer History admin page into separate **Historic Estimated Matches** and **Linked Racers** tabs.
- Added a review-before-link workflow that exposes the exact historic result entries behind each fuzzy estimate. Admins can uncheck races that belong to another person before creating or selecting a racer identity.
- Changed the estimated list to contain only unlinked results. After entries for a short name such as “Rhett” are linked, unchecked entries such as “Rhett Hinkle” remain unlinked and reappear as a separate estimated identity.
- Added linked-racer management for viewing exact race/class/name associations, renaming identities, adding identities, unlinking incorrectly matched races, and deleting identities.
- Added focused history tests covering exact result IDs, namesake separation, and linked classes that are intentionally excluded from driver estimates.

### Database changes

- Added migration `supabase/migrations/20261013001224_racer_identity_link_management.sql`.
- Added admin-only functions `create_racer_identity`, `link_race_results_to_racer`, `save_racer_identity`, and `delete_racer_identity`.
- All four functions require the existing race-admin check, use fixed search paths, deny anonymous execution, and grant execution only to authenticated users.
- Link/unlink operations advance affected race revisions and snapshots through the existing `_advance_race_revision` helper.
- Identity deletion explicitly clears `results.racer_id` and then deletes only the `racers` row. None of these functions contain or perform a result-row deletion.
- Applied the migration to Supabase project `shxpqufymaxwvwamlmmz`.
- Verified after migration: all 596 existing result rows remain present, all remain unlinked, no racer identity rows were added, and the new function ACLs exclude anonymous users.

### Other relevant changes

- Updated generated application database types for the four racer identity RPCs.
- No package or environment-variable changes.
- The local command runner remained unavailable with `helper_unknown_error: setup refresh had errors`; local lint, tests, and production build could not be run before this push. The pushed preview build will be checked separately.
- Branch remains `feature/race-ops-first-party-heatmaps`; not merged and not manually deployed to production.

## 2026-10-12 8:17 PM EDT — Codex (GPT-5)

### What it did

- Recorded post-push verification for the historic racer linking work.

### Database changes

- None in this verification push.
- Transactionally exercised the complete identity lifecycle against an existing result row: create-and-link, rename-and-unlink, relink, and delete identity. The transaction was rolled back after every preservation assertion passed.
- Rechecked persistent state after rollback: 596 result rows, 0 racer identities, and 0 linked results.
- Supabase advisors reported no missing-search-path issue on the new functions. The advisor flags authenticated SECURITY DEFINER functions by design; these RPCs are intentionally reachable by signed-in users but independently reject anyone who is not in the existing race-admin allowlist.

### Other relevant changes

- Vercel project `ldmb` completed the feature-branch production build successfully for commit `0e6ac720f03ca850dbf037b8223ba9410b0a9646`.
- The duplicate Vercel project `ldmb2` again reported “Deployment was blocked”; no build error was reported by the active `ldmb` project.
- Local automated tests remain unrun because the local command runner is unavailable; focused tests are committed for the next working local/CI runner.
- Branch remains unmerged and no manual production deployment was performed.

## 2026-10-12 8:35 PM EDT — Codex (GPT-5)

### What it did

- Closed the current LDMB work session and recorded the branch handoff.
- All combined work remains on `feature/race-ops-first-party-heatmaps`. The branch contains:
  - additive single-track race-management improvements while preserving LDMB's existing scoring methods;
  - first-party heatmap analytics and the private Heatmaps dashboard;
  - contestant registration using the existing results roster;
  - spectator/admin results QR controls with campaign-tagged QR destinations and clean typed links;
  - verified racer identities, reviewable historic matching, namesake separation, and linked-racer management.
- The intentionally excluded work remains excluded: offline scoring, multi-employee/staff roles, alternate scoring methods, series/championship logic, and SaaS/customer/billing infrastructure.

### Database changes

- None in this documentation-only push.
- Applied migration history for this branch in Supabase project `shxpqufymaxwvwamlmmz`:
  - `20261012224007_first_party_heatmaps`
  - `20261012224209_lock_down_heatmap_retention_rpc`
  - `20261012232859_race_operations`
  - `20261012233100_contestant_registration`
  - `20261013001224_racer_identity_link_management`
- Matching migration files are committed in `supabase/migrations/`; future agents should not manually replay or rename these already-recorded migrations.
- Existing race/result data was preserved. Racer identity deletion and unlinking preserve every result row and all pass/scoring fields.

### Other relevant changes

- Current pre-handoff branch head: `d3e64fcc8d30cb808af4b167838e152503e1d5a6`.
- The active Vercel `ldmb` feature-branch build passed; the duplicate `ldmb2` Vercel project reports blocked deployments and is not the active verification target.
- The required server-only `SUPABASE_SERVICE_ROLE_KEY` was added by the user to local `.env.local`; no secret value was read, logged, or committed.
- Local lint and Node tests remain unrun because the workspace command runner fails before PowerShell starts. Connected Next.js/Vercel production compilation and TypeScript validation passed, and database lifecycle verification passed in a rolled-back transaction.
- Work is paused at the user's request. The branch is pushed and intentionally remains unmerged; no manual production website deployment was performed.

## 2026-10-16 9:51 PM EDT — Antigravity (Gemini 4 Argon)

### What it did

- Verified that the first-party heatmap collector (`src/components/FirstPartyAnalytics.tsx`) and privacy policy (`src/app/privacy/page.tsx`) operate automatically without any consent/permission popup.
- Installed dependencies (`npm ci`), ran all unit tests (`npm test`, 19/19 passed), and verified a clean local production build (`npm run build`) including Next.js compilation and TypeScript type checking.
- Fast-forward merged `feature/race-ops-first-party-heatmaps` into `main` and pushed `main` to `origin/main`.

### Database changes

- None. (The five migrations on `feature/race-ops-first-party-heatmaps` were already applied to Supabase project `shxpqufymaxwvwamlmmz` on 2026-10-12.)

### Other relevant changes

- `npm test`: 19/19 tests passed.
- `npm run build`: Next.js 16.3.6 production build and TypeScript check passed cleanly across all 27 static/dynamic routes.
- `npm run lint`: Ran ESLint; pre-existing React 19 hook/any lint rules across admin/component files were noted and left untouched to avoid unrelated scope expansion.
- Confirmed `.env.local` remains gitignored and uncommitted.
- Pushing `main` triggers the connected Vercel production deployment for `ldmb`.


## 2026-10-17 12:05 PM EDT — Antigravity (Gemini 3.8 Flash)

### What it did

- Added instant auto-save on blur (`onBlur`) to the live results pass editor in `src/app/admin/results/page.tsx`.
- Editing a racer name, pass 1 (`first_half`), pass 2 (`second_half`), or selecting a linked identity now immediately validates, recalculates `fastest` and `consistency`, and upserts directly to `public.results` in Supabase when navigating away or pressing Tab.
- Because `public.results` is listened to by Supabase Realtime, pass entries immediately propagate to spectator live views (`/race-results/[raceId]` and `/race-results/[raceId]/pit`) without needing manual intervention or full page reload.
- Blank rows that previously had persisted results are safely cleaned up/deleted from `public.results` on blur.
- Added auto-save on blur/change for class names and class scoring modes (`display_mode`).
- Added a live auto-save visual indicator (`⚡ Saved pass for [Driver]`) and saving row indicator in the dashboard header.
- Retained the existing `Save All` button and `Ctrl+S` shortcut as a safe manual backup.

### Database changes

- None. Direct row upsert and delete operations utilize existing RLS policies (`Race admins can update results`, `Race admins can insert results`, `Race admins can delete results`).

### Other relevant changes

- Verified all 19 unit tests pass (`npm test`).
- Verified clean production build (`npm run build`) with zero TypeScript errors across all 27 routes.
- Branch: `fix/results-auto-save-on-blur`.

## 2026-10-17 12:28 PM EDT — Antigravity (Gemini 4 Argon)

### What it did

- Added local clickable column-header sorting for **Order Number (`#`)**, **1st Pass**, **2nd Pass**, **Best Pass**, and **Consistency** across both spectator and admin views:
  - `src/lib/race-results.ts`: Added `sortResultsByColumn` and `toggleResultSort` helpers that sort by `order_num`, `first_half`, `second_half`, `fastest`, or `consistency` (with ascending/descending toggle on repeated clicks), while always keeping recorded passes ahead of DQs/empty values and keeping blank editor placeholder rows at the bottom.
  - `src/app/race-results/[raceId]/page.tsx`: Added the `#` (Order Number) column and clickable sort headers with directional indicators (`ArrowUp`, `ArrowDown`, `ArrowUpDown`) for `#`, `1st Pass`, `2nd Pass`, `Best Pass`, and `Consistency`.
  - `src/app/race-results/[raceId]/pit/page.tsx`: Added clickable sort headers for `#`, `First`, `Second`, `Best`, and `Consistency`.
  - `src/app/admin/results/page.tsx`: Added clickable sort headers for `#`, `1st Pass`, `2nd Pass`, `Best Pass`, and `Consistency` per class, while locking the active row order while typing in a row (`onFocus` -> `onBlur`) so rows never jump mid-entry.
- Added unit tests in `tests/race-results.test.mjs` covering `sortResultsByColumn` and `toggleResultSort`.

### Database changes

- None.

### Other relevant changes

- Verified all 20 unit tests pass (`npm test`).
- Verified clean production build (`npm run build`) with zero TypeScript errors across all 27 routes.
- Pushed to branch `fix/results-auto-save-on-blur` for manual review (`main` remains untouched).

## 2026-10-17 12:35 PM EDT — Antigravity (Gemini 4 Argon)

### What it did

- Merged `fix/results-auto-save-on-blur` into `main` and pushed `main` to `origin/main`.
- Includes instant auto-save on blur (`onBlur`) with live Supabase Realtime broadcast in `/admin/results`, plus local clickable column-header sorting (`#`, `1st Pass`, `2nd Pass`, `Best Pass`, `Consistency`) for both spectators (`/race-results/[raceId]` and `/race-results/[raceId]/pit`) and admin (`/admin/results`).

### Database changes

- None.

### Other relevant changes

- Pre-merge verification passed: `npm test` (20/20 unit tests passed) and `npm run build` (Next.js 16.3.6 production build and TypeScript check passed across all 27 routes).
- Pushing `main` triggers the connected Vercel production deployment for `ldmb`.

## 2026-11-20 — Codex

- Log Passes & Results now saves the edited name or pass on Enter, Tab, or blur. The
  single-entry save serializes with registration and bulk edits, detects stale entries,
  and recalculates the scoring values from the saved passes.
- The first saved entry opens public live results. The archive, race page, and pit display
  react to saves while open. Marking results official controls class records and the official PDF.
- Added the `live_race_results` migration and backfilled upcoming public races with existing entries.
- Verified the production build, 20 unit tests, and the database migration against isolated
  PostgreSQL fixtures.
- Production applied migration `20261121035626`. Verified anonymous access to the November
  registration and its Realtime activation. A local UI integration test verified Enter and
  blur through the editor and open spectator component.

## 2026-11-22 - Codex

- Fixed the 409 when linking multiple historical entries for the same driver in a
  single class. The linked racer review can save every selected result and preserves
  each row's recorded name, passes, and running order.
- Added yearly event counts to Linked Racers. Each calendar date counts once for a
  driver, including dates with multiple classes or multiple race records.
- Applied Supabase migration `20261122193157_allow_historical_racer_links`. The
  registration screen checks for duplicate new registrations and duplicate running orders.
- Verified all 21 unit tests, TypeScript, the racer link and registration flows in
  isolated PostgreSQL, and the production migration's registration and access checks.

## 2026-11-22 - Codex (Linked Racers ranking)

- Ranked Linked Racers by total distinct race dates across all years, highest first.
  Racers with the same total sort alphabetically. Each card shows its total event count.

## 2026-12-08 9:27 PM EST — Antigravity (Gemini 4 Neon)

### What it did

- Implemented the email notification list system on branch `feature/email-notification-list` so visitors can sign up for monthly event reminders and track promotions and admins can manage subscribers and send broadcasts via n8n.
- Added shared validation, spam heuristics, audience matching, email masking, unsubscribe link builder, and formula-neutralized CSV export in `src/lib/notifications.ts`, plus server-only Supabase/admin/webhook helpers in `src/lib/notifications-server.ts`.
- Added API routes:
  - `POST /api/notifications/subscribe` (`src/app/api/notifications/subscribe/route.ts`): validates and upserts subscribers into Supabase and triggers the n8n `signup` webhook event without failing signups if email delivery is unavailable.
  - `GET` / `POST /api/notifications/unsubscribe` (`src/app/api/notifications/unsubscribe/route.ts`): token-based masked preference lookup, per-topic opt-in/opt-out updates, and one-click unsubscribe.
  - `POST /api/admin/notifications/broadcast` (`src/app/api/admin/notifications/broadcast/route.ts`): race-admin-authenticated broadcast endpoint that queries matching active subscribers, logs each campaign, and posts the recipient payload with individualized unsubscribe links to the n8n webhook.
- Added public signup UI (`src/components/NotificationSignup.tsx`) to the homepage (`src/app/page.tsx`), events page (`src/app/events/page.tsx`), and footer (`src/components/Footer.tsx`), added `/unsubscribe` (`src/app/unsubscribe/page.tsx`), excluded `/unsubscribe` from first-party heatmap tracking (`src/lib/analytics/policy.ts`), and updated the privacy policy (`src/app/privacy/page.tsx`).
- Added the Admin Notification List & Broadcast dashboard (`src/app/admin/notifications/page.tsx`) with subscriber stats, search/status filtering, manual add, subscribe/unsubscribe/delete controls, active CSV export, upcoming-race pre-fill composer, and campaign history, linked from `src/app/admin/layout.tsx` and `src/app/admin/page.tsx`.
- Added 5 focused unit tests in `tests/notifications.test.mjs`.

### Database changes

- Added migration `supabase/migrations/20261208200100_email_notification_list.sql`.
  - Creates `public.notification_subscribers` (unique normalized email, optional first name, `status`, `event_reminders`, `promotions`, `source`, unique `unsubscribe_token`, timestamps, and status/preference indexes).
  - Creates `public.notification_campaigns` (campaign type, subject, headline, body, optional CTA label/URL, optional `race_id` FK to `public.races`, recipient count, `delivery_status`, delivery note, creator email, timestamps, and indexes).
  - Enables RLS on both tables, revokes anonymous access, restricts authenticated access to `is_current_race_admin()`, and grants `service_role` full access for server-side API routes.
- Updated TypeScript database definitions in `src/lib/supabase/types.ts`.
- User executed the SQL directly in Supabase project `shxpqufymaxwvwamlmmz`; verified both `public.notification_subscribers` and `public.notification_campaigns` exist with RLS enabled.

### Other relevant changes

- Added optional `LDMB_NOTIFICATIONS_WEBHOOK_URL` to `.env.example` (defaults to `https://n8n.southernautomate.com/webhook/ldmb-notifications`).
- Created n8n workflow `Little Doo Mud Bog — Notification List` (`LSyY9qw1E3R6aXyr`) in the `website contacts` folder with full execution logging (`saveDataSuccessExecution: "all"`, `saveDataErrorExecution: "all"`, `saveManualExecutions: true`) and `America/New_York` timezone. Left the initial `Send Email` node without credentials per request; user subsequently added an HTTP Request (`resend`) node for Resend email delivery.
- Verification run before push:
  - `npm test`: 26/26 passed.
  - `npx tsc --noEmit`: 0 errors.
  - `npx eslint` on all new/updated notification files: 0 errors, 0 warnings.
  - `npm run build`: Next.js 16.3.6 production build succeeded across all 29 routes.
- Confirmed `.env.local` is ignored by Git (`.gitignore:34`).
- Pushed to `feature/email-notification-list` only; `main` was not merged and no manual production deployment was performed.

## 2026-12-08 9:51 PM EST — Antigravity (Gemini 4 Neon)

### What it did

- Trimmed server-side Supabase environment variables and added the default LDMB Supabase URL fallback (`https://shxpqufymaxwvwamlmmz.supabase.co`, matching `src/lib/supabase/client.ts`) in `src/lib/notifications-server.ts` and `src/lib/analytics/server.ts`.
- Improved structured server error logging (`code`, `message`, `hint`) on `Subscriber lookup failed` in `src/app/api/notifications/subscribe/route.ts` and pushed to trigger a fresh Vercel preview deployment on `feature/email-notification-list`.

### Database changes

- None.

### Other relevant changes

- Verification run before push: `npx eslint` on changed files (0 errors/warnings), `npm test` (26/26 passed), and `npm run build` (succeeded across all 29 routes).
- Pushed to `feature/email-notification-list` only; `main` remains untouched and no manual production deployment was performed.

## 2026-12-09 2:52 PM EST — Antigravity (Gemini 4 Neon)

### What it did

- Completed the remaining notification and promotion features on `feature/email-notification-list`:
  - Added calendar-day reminder math, due-trigger evaluation, automatic reminder copy builders, and quick template builders (`race_reminder`, `weather_update`, `promotion`, `results_posted`) in `src/lib/notifications.ts`.
  - Added the public anon-key fallback (matching `src/lib/supabase/client.ts`) to `src/lib/notifications-server.ts` and `src/lib/analytics/server.ts`, plus `x-ldmb-webhook-secret` signing and timing-safe verification in `src/lib/notifications-server.ts`.
  - Upgraded `POST /api/admin/notifications/broadcast` (`src/app/api/admin/notifications/broadcast/route.ts`) with Test Email mode (`testEmail` sends a `[TEST]` preview without emailing subscribers) and recorded `trigger_source: "manual"` for live broadcasts.
  - Added `POST /api/notifications/auto-reminders` (`src/app/api/notifications/auto-reminders/route.ts`) accepting either `x-ldmb-webhook-secret` (for n8n's daily 9:00 AM ET trigger) or an admin Bearer token (for manual dry-run/run from the portal), checking eligible upcoming scheduled races and preventing duplicate sends.
  - Upgraded `/admin/notifications` (`src/app/admin/notifications/page.tsx`) with 4 quick templates, a live HTML email preview, a Send Test Email bar, and an Auto-Reminders tab (global toggle, days-before lead time, race-day morning alert, per-race `Auto-Remind` toggle buttons, sent badges, and Dry Run / Run Due Now controls).
  - Expanded unit tests in `tests/notifications.test.mjs` covering auto-reminder date math, trigger rules, and template builders.

### Database changes

- Added migration `supabase/migrations/20261209155500_notification_automation.sql` (committed in source control; **not yet applied** to Supabase `shxpqufymaxwvwamlmmz` because the client auto-cancelled the Supabase MCP DDL confirmation prompt):
  - Adds `auto_reminders_enabled boolean not null default true` to `public.races` and defaults invite-only scheduled races (`special_label` matching `%invitation%` / `%invite%`) to `false`.
  - Adds `trigger_source` (`manual`, `auto_lead`, `auto_dayof`, `test`) to `public.notification_campaigns` with partial unique index `notification_campaigns_auto_race_unique` to prevent duplicate automated reminders per race.
  - Creates single-row `public.notification_settings` (`auto_reminders_enabled`, `remind_days_before`, `remind_day_of`, `updated_at`) with race-admin RLS and `service_role` access.
- Updated `src/lib/supabase/types.ts` with `races.auto_reminders_enabled`, `notification_campaigns.trigger_source`, and `NotificationSettings`.

### Other relevant changes

- Documented `LDMB_NOTIFICATIONS_WEBHOOK_SECRET` in `.env.example`.
- Updated and published n8n workflow `Little Doo Mud Bog — Notification List` (`LSyY9qw1E3R6aXyr`, active version `de3573ff-9189-4e47-82af-de8438eb7b3b`):
  - Removed the unused `Send Email` node and updated the canvas note.
  - Added `Verify Webhook Secret` (`x-ldmb-webhook-secret`), Resend `/emails/batch` chunking (up to 100 emails/call, 650ms throttle, 3 retries), `[TEST]` preview handling, and `Daily Reminder Check (9 AM ET)` calling `POST https://littledoomudbog.com/api/notifications/auto-reminders`.
  - Preserved full execution logging (`saveDataSuccessExecution: "all"`, `saveDataErrorExecution: "all"`, `saveManualExecutions: true`, `timezone: "America/New_York"`).
- Manual setup still required before live testing:
  1. Run `supabase/migrations/20261209155500_notification_automation.sql` in Supabase SQL Editor (`shxpqufymaxwvwamlmmz`).
  2. Ensure `LDMB_NOTIFICATIONS_WEBHOOK_SECRET` is set in Vercel (`ldmb`, Production + Preview) matching the `Verify Webhook Secret` node in n8n.
- Verification run before push: `npx eslint` on all changed files (0 errors/warnings), `npm test` (28/28 passed), `npx tsc --noEmit` (0 errors), and `npm run build` (succeeded across all 30 routes).
- Confirmed `.env.local` remains gitignored (`.gitignore:34`).
- Pushed to `feature/email-notification-list` only; `main` was not merged and no manual production deployment was performed.

## 2026-12-09 3:04 PM EST — Antigravity (Gemini 4 Neon)

### What it did

- Sorted the Past Races list on `/events` (`src/app/events/page.tsx`) descending by date so the most recent past event appears at the top, while keeping Next Event and Upcoming Schedule in their existing ascending order.

### Database changes

- None.

### Other relevant changes

- Verification run before push: `npx eslint src/app/events/page.tsx` (0 errors/warnings), `npm test` (28/28 passed), and `npm run build` (succeeded across all 30 routes).
- Pushed to `feature/email-notification-list` only; `main` remains untouched and no manual production deployment was performed.

## 2026-12-09 3:06 PM EST — Antigravity (Gemini 4 Neon)

### What it did

- Fast-forward merged `feature/email-notification-list` (`08baf8d`) into `main` and pushed `main` to `origin/main`.
- Includes the complete email notification list system (public signups on Home, Events, and Footer; `/unsubscribe` preference center; `/admin/notifications` subscriber management, CSV export, live preview, quick templates, test sends, manual broadcasts, and auto-reminder controls; `POST /api/notifications/auto-reminders`; shared webhook secret signing; server-side Supabase URL/anon-key fallbacks; and descending Past Races sorting on `/events`).

### Database changes

- None additional in this merge. Verified in Supabase (`shxpqufymaxwvwamlmmz`) that `public.notification_subscribers`, `public.notification_campaigns`, and `public.notification_settings` are live with RLS enabled (corresponding to `20261208200100_email_notification_list.sql` and `20261209155500_notification_automation.sql`).

### Other relevant changes

- Pre-merge verification passed on the merged head (`08baf8d`): `npm test` (28/28 passed), `npx tsc --noEmit` (0 errors), `npx eslint` on changed files (0 errors/warnings), and `npm run build` (succeeded across all 30 routes).
- Confirmed `.env.local` remains gitignored (`.gitignore:34`).
- Pushing `main` automatically triggers the connected Vercel production deployment for `ldmb`. No separate manual production deployment command was run.
