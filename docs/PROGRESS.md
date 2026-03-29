# HostelMate — Build Progress

Last updated: 2026-12-07

## Current state

The project has a broad implementation across its shared TypeScript package, Express/MongoDB API,
and Expo mobile app. Most planned product screens and API areas now have code. The main outstanding
work is physical-device/manual acceptance, remaining security advisories, production setup, and
release readiness; the project should not yet be described as complete.

## Completed in the latest sessions

- Added Reports with date presets, balances, category/member summaries, and CSV/XLSX/PDF downloads.
- Added paginated owner audit history.
- Added group settings editing for hostel details, contribution defaults, receipt threshold, and
  report export permissions. Currency amounts use shared minor-unit helpers.
- Added `docs/API.md` describing routes, authentication, idempotency, data conventions, and roles.
- Added `docs/QA.md` for local setup and manual acceptance flows.
- Added `docs/DEPLOYMENT.md` for environment configuration and the production runbook.
- Closed a password-reset logging leak: production no longer logs reset email contents when the
  Resend API key is missing.
- Fixed backend and mobile TypeScript errors; `npm run typecheck` now passes for all workspaces.
- Refresh-token reuse only revokes a family after the presented token secret matches the stored
  token hash, preventing invalid token attempts from signing out a victim.
- Upload handling now checks image/PDF file signatures against the declared MIME type before
  storage.
- Reversal writes now persist and honor their required idempotency key. A retried successful
  contribution or expense reversal returns the original ledger reversal instead of a conflict or
  duplicate balance change.
- Re-ran `npm run typecheck`; backend, mobile, and shared workspaces all pass after these changes.
- Added and ran the Expo Doctor command; all 20 checks pass after aligning the SDK config and
  dependencies. Installed the SDK-compatible web runtime and added `npm run build:mobile:web`.
- Exported the complete mobile web app successfully to `apps/mobile/dist` (ignored build output).
- Backend test suite passes all 17 tests, including duplicate idempotency replay and concurrent
  wallet overspend protection. Root `npm run build` and the final workspace typecheck
  also pass after the latest code changes.
- Replaced deprecated Mongoose `new: true` query options with `returnDocument: 'after'`.
- Fixed the NativeWind web color-scheme crash by switching Tailwind dark mode to class mode;
  confirmed the generated CSS flag is `class dark` and the web export succeeds.
- Reworked `docs/PLAN.md` to show implemented code separately from incomplete verification and QA.

## Next up

1. Expand backend test coverage for remaining auth, permissions, and ledger edge cases.
2. Complete manual Android/iOS device acceptance flows and accessibility review.
3. Decide how to address the remaining moderate transitive npm advisories; `npm audit fix --force`
   proposes breaking dependency downgrades (Expo 52 and ExcelJS 3), so it was not applied.
4. Configure production credentials/hosting, perform backup/restore rehearsal, and release.

## Known constraints

- Financial writes require MongoDB transactions. Use MongoDB Atlas or another replica set; standalone
  MongoDB is not supported.
- Backend API tests, typechecks, backend build, Expo Doctor, and web export have passed.
- Physical-device/manual production QA, production credentials, and deployment are still outstanding.
- npm audit reports moderate transitive findings in `glob`, `minimatch`, and `uuid`; the high Zod
  advisory was addressed by upgrading all workspaces to Zod 4.6.7 and migrating the literal error.
