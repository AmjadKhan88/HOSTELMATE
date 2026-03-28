# Local setup and acceptance checklist

## Requirements

- Node.js 20.19 or newer and npm.
- A MongoDB Atlas URI (or another MongoDB replica-set URI); standalone MongoDB does not support the
  transactions used by financial writes.
- For production, configure Cloudinary storage, a strong JWT secret, an allowed CORS origin, and
  Resend if password reset email delivery is required.

## Local startup

1. Create `apps/backend/.env` using the example in `docs/DEPLOYMENT.md`, set your Atlas URI and
   local values, and keep secrets out of source control.
2. Install dependencies with `npm install` from the repository root.
3. Start the API and mobile bundler with `npm run dev`, or run them individually with
   `npm run dev:api` and `npm run dev:mobile`.
4. For a physical phone, set `EXPO_PUBLIC_API_URL` to an address the phone can reach. The inferred
   localhost URL only works on the development computer/emulator.
5. Optional demo data: `npm run seed`. Demo accounts use the `@demo.hostelmate.app` addresses and
   password `Demo@1234`. Never seed a production database.

The backend health endpoint is `GET /api/health`. For a local API, open
`http://localhost:4000/api/health`; a healthy response reports `status: "ok"` and `db: "connected"`.

## Manual acceptance flows

### Account and workspace

- Register, sign out, sign in, refresh a session, and confirm invalid credentials give a useful error.
- Request a password reset for both a real and unknown email; user-facing responses should be
  indistinguishable. Redeem a valid code once and confirm reuse fails.
- Create a hostel, edit settings, create an invitation, accept it from a second account, and switch
  between workspaces. Confirm a user cannot read a group they have not joined.
- Open a deep link/QR invitation while signed out and while already a member; check preview and join
  routing in both cases.

### Ledger and permissions

- Create a contribution period, record a contribution, and confirm the wallet, transaction list,
  period totals, member payment status, and report use the server's same amount.
- Submit a payment request as a member. Confirm the wallet is unchanged until an admin approves it;
  then confirm approval creates one contribution and duplicate submission/review retries do not
  create extra ledger entries.
- Record an expense with and without a receipt, check category totals and receipt access, then
  reverse it with a reason. Confirm the original remains visible and wallet values reconcile.
- Try member/admin/owner operations with each role. A temporary admin must lose write permissions
  after expiry. No non-owner can remove, demote, or transfer the owner.
- Use the owner wallet verification screen/endpoint after writes and confirm the ledger balances.
- Export CSV, XLSX, and PDF; check the selected date range and verify members without export access
  are denied by the API.

### Account and device behavior

- Update a profile/avatar, register/remove a push token, review active sessions, revoke one session,
  change password, and verify session rotation/revocation behavior.
- Check notification unread count, read one item, read all, and confirm the badge refreshes.
- On Android and iOS, check empty/loading/error states, keyboard behavior, safe areas, deep links,
  file sharing, camera/QR permissions, and receipt upload.

## Before a production release

- Set `NODE_ENV=production`, a unique strong `JWT_ACCESS_SECRET` (at least 40 characters),
  `MONGODB_URI` for a replica set, `CORS_ORIGINS`, `PUBLIC_API_URL`, Cloudinary credentials, and
  mail/push credentials as needed. Production startup rejects the development secret, disabled
  rate limits, and local upload storage.
- Confirm `.env`, signing keys, provider credentials, and user data are not committed or included in
  build artifacts.
- Deploy the backend, configure the mobile `EXPO_PUBLIC_API_URL`, build preview binaries, and run
  the acceptance flows on physical Android and iOS devices before release.
- Back up MongoDB and document restore steps. Check provider quotas, retention, alerting, and the
  operational owner for each integration.

This is a checklist, not evidence that the flows have already passed. Record device/OS, account role,
steps, expected result, actual result, and issue link for each executed QA run.
