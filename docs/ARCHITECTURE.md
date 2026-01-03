# HostelMate — Architecture & Design Decisions

> Phase 1 deliverable. This document is the source of truth for how HostelMate is built.

## 1. Product model (SaaS, multi-tenant)

HostelMate is a **multi-tenant SaaS**: every hostel group is an isolated tenant ("workspace").
A user account can belong to multiple groups; all financial data is scoped by `groupId` and
every request is authorised against the caller's **GroupMembership** for that group.

```
User ──< GroupMembership >── Group ──1:1── Wallet
                               │
                               ├──< ContributionPeriod ──< Contribution ──1:1── Transaction
                               ├──< Expense ──1:1── Transaction
                               ├──< Invitation
                               ├──< AdminTransfer
                               ├──< ExpenseCategory
                               ├──< Notification
                               └──< AuditLog
```

- The first user creates a group and becomes its **OWNER**. There is exactly one owner per group
  (`Group.ownerId` + membership `role=OWNER`, `isOriginalOwner=true`).
- Everyone else joins through an invitation (code, link or QR that encodes the code) or a
  direct invitation. There is no public group directory.
- **Global platform super-admin is not needed for this product.** "Super Admin / Owner" in the
  brief maps to the group owner. Data isolation is enforced per group on the server.
- Users can own/join more than one group in the future; the mobile app exposes a group switcher.

## 2. Roles, hierarchy and effective permissions

Roles are **inside a group** (never trusted from the client):

| Capability | Owner | Admin | Temp admin | Member |
| --- | :-: | :-: | :-: | :-: |
| View wallet, expenses, reports, members | ✅ | ✅ | ✅ | ✅ |
| Record contribution / expense | ✅ | ✅ | ✅ (while active) | ❌ |
| Upload receipt, manage categories | ✅ | ✅ | ✅ | ❌ |
| Approve/reject payment requests | ✅ | ✅ | ✅ | ❌ |
| Invite members | ✅ | ✅ | ✅ | ❌ |
| Reverse a transaction they recorded within 24h (reason required) | ✅ | ✅ | ✅ | ❌ |
| Reverse any transaction / correct via adjustment | ✅ | ❌ | ❌ | ❌ |
| Appoint/revoke **temporary** admin | ✅ | ✅ | ✅ | ❌ |
| Appoint/revoke **permanent** admin | ✅ | ❌ | ❌ | ❌ |
| Remove members | ✅ | ❌ | ❌ | ❌ |
| Transfer ownership | ✅ | ❌ | ❌ | ❌ |
| Edit group settings / defaults | ✅ | ✅ | ✅ | ❌ |
| Export reports | ✅ | ✅\* | ✅\* | ✅\* |
| View audit log | ✅ | ❌ | ❌ | ❌ |

\* Controlled by owner-configurable group settings (`memberReportExport`, `adminReportExport`).

- **Owner protection:** an admin can never remove, demote, suspend or transfer the owner.
  Ownership transfer requires the owner plus explicit confirmation text, is audited, and updates
  `Group.ownerId` and both memberships in one transaction.
- **Temporary admin:** stored as membership `role=ADMIN` + `tempAdminUntil`. Effective role is
  computed on every request (`ADMIN` only while `tempAdminUntil` is null or in the future).
  Expiry does not need a cron job for security; the role check is time-aware. A daily job cleans
  expired flags for display.
- Temporary admin appointment must have an expiry (default 7 days, max 90). An admin cannot
  promote themselves; the client may only target an existing active member of the same group.

## 3. Money & currency

- All money is stored as **integer minor units** (`amountMinor`). For PKR, 1 rupee = 100 paisa,
  so `Rs. 2,000` is stored as `200000`. No floating point arithmetic is ever used.
- Every group has one currency (default `PKR`) with `currencyMinorUnit=2`.
- The backend is the single source of truth. The app renders values exactly as returned by the
  API; it never derives a wallet balance client-side.
- Display helpers (`formatMoney`, `parseMoneyToMinor`) live in `packages/shared` so both sides
  format identically.

## 4. The ledger (core accounting engine)

The `Transaction` collection is an **append-only ledger**. Domain documents (`Contribution`,
`Expense`) link 1:1 to ledger entries. Nothing is silently deleted or edited.

Wallet invariants (enforced in `Wallet` and verifiable from ledger):

```
balanceMinor = openingBalanceMinor
             + contributionsMinor
             - expensesMinor
             + adjustmentsMinor
```

Where:
- `contributionsMinor` = posted contributions **net of reversals**.
- `expensesMinor` = posted expenses **net of reversals**.
- `adjustmentsMinor` = signed net of manual adjustments (`IN` positive, `OUT` negative).

Every write follows the same pipeline inside a MongoDB client session transaction:

1. Authorise the actor against the group and effective role.
2. Validate input and check idempotency key.
3. Atomically `$inc` the wallet counters (and `lastSequence`) and read the new balance.
4. Create the domain document.
5. Append the immutable ledger entry capturing `sequence`, `balanceAfterMinor`, references and
   `idempotencyKey`.
6. Write an `AuditLog`, create notifications (outside the transaction) and commit.

If any step fails, the session aborts and **no** counter changes.

### Reversals & corrections

- A reversal is a new `REVERSAL` ledger entry in the opposite direction, linked via
  `reversalOf` / `relatedTransactionId`, labelled with `adjusts` (what it reverses).
  The original entry's `status` becomes `REVERSED`; it is never removed.
- Owner-only **adjustments** cover corrections that cannot be represented as a reversal
  (`ADJUSTMENT` in/out with a mandatory reason). They are first-class audited ledger entries.
- Expense/contribution corrections = reverse the original + post the corrected entry (both kept).
- Reversal permission: owner any time; admin/temp admin only for an entry they recorded within
  24 hours and with a reason.

### Duplicate protection & concurrency

- Financial POSTs accept an `Idempotency-Key` header. It is unique per group
  (`unique partial index {groupId, idempotencyKey}`). Retries return the original transaction.
- Wallet updates are single-document atomic `$inc`s inside a transaction; MongoDB serialises
  them and the session aborts on conflict/double-submit.
- Sequence numbers are allocated from `Wallet.lastSequence`; transaction references look like
  `HM-2026-000042` and are unique per group.
- `GET /wallet/verify` recomputes the ledger from transactions and compares it with the cached
  wallet; any mismatch is reported to the owner.

## 5. Contribution accounting vs. wallet accounting

- **Expected contribution** is per member per `ContributionPeriod`. Defaults come from the period
  amount, optionally overridden per member. Partial payments are allowed.
- **Member status:** `PAID` (paid ≥ expected), `PARTIAL` (`0 < paid < expected`), `UNPAID`
  (`paid = 0`), `OVERDUE` (deadline passed and not fully paid).
- **Member "owed" amount is not wallet money.** Only an admin-confirmed `Contribution` increases
  the wallet. A member-submitted payment claim is a `PaymentRequest` with status `PENDING`; it
  affects no balance until approved by an admin (which then creates the contribution atomically).
- Admins can create monthly, weekly, custom and one-time contribution periods, set a deadline,
  and override amounts per member.

## 6. Authentication & sessions

- Access JWT (short-lived, 15 min) signed with `JWT_ACCESS_SECRET`, payload only `sub` + `sid`;
  permissions are always re-read from the DB (stale tokens can't keep admin rights).
- Refresh tokens are opaque (`<id>.<secret>`), SHA-256 hashed in the DB, rotated on every refresh,
  grouped in token families. Reuse of a rotated token revokes the whole family.
- Passwords hashed with bcrypt (cost 12). Password change and "revoke all sessions" invalidate all
  refresh tokens.
- Password reset tokens are single-use, hashed, 30-minute expiry. Email is sent via Resend if
  configured; otherwise the token is logged (development only).
- Device sessions are listed (name, platform, last seen) and individually revocable.

## 7. Multi-tenant isolation & security

- `requireAuth` → `requireGroupMember` loads the membership for `:groupId`; the group is never
  inferred from client body data.
- Every model that contains money has a required indexed `groupId`.
- No client-provided role, balance, sequence or `groupId` is trusted.
- Validation with Zod for every body/query/param, central error handling, helmet, CORS allowlist,
  global + auth rate limits, upload MIME/size validation, pino request logs with secrets redacted.
- Receipt uploads: images/PDF only, 8 MB max, random names, stored in Cloudinary when configured,
  otherwise in local `uploads/` (dev only). No public directory listings.
- Audit log records actor, action, entity, before/after snapshots, reason, IP and user agent.

## 8. API design

REST, versionless `/api/...`, JSON envelope `{ data, meta? }`, errors as
`{ error: { code, message, details? } }`. Pagination uses `?page&limit` with `{ meta:{page,limit,total,pages} }`.
All mutations require auth; financial mutations also require an idempotency key. See
`docs/API.md` after Phase 2 for the full endpoint reference.

## 9. Mobile architecture (Expo)

- Expo SDK 58, React Native, TypeScript, Expo Router (file-based routes), NativeWind styling,
  Zustand stores, Axios with automatic refresh, React Hook Form + Zod.
- Zustand: `authStore` (session/user), `groupStore` (memberships + active group + effective role),
  `notificationStore` (unread count).
- Design system: white/lilac surfaces, deep navy ink, indigo-violet primary, emerald positive,
  coral/red negative, 24–28px radii, Plus Jakarta Sans, soft shadows, gradient wallet card,
  custom SVG charts. Loading skeletons, empty states, inline field errors and toasts throughout.
- Role gates in navigation are UX only; the backend remains the authority.

## 10. Testing strategy

- Backend: Vitest + Supertest against an in-memory MongoDB **replica set** (transactions work).
  Coverage: auth/refresh rotation, isolation, permissions, ledger math, partial contributions,
  idempotency, reversals/adjustments, admin transfer/ownership protection, reports, export access.
- Mobile: TypeScript typecheck, Expo Doctor, bundle/export smoke test, manual role-based QA matrix
  documented in `docs/TESTING.md`. Jest/RNTL can be added later; the critical financial logic is
  tested on the backend where the authority lives.

## 11. Deployment

- Backend: Vercel Node.js function + MongoDB Atlas (replica set). Env-driven.
- Mobile: EAS Build profiles (`development`, `preview`, `production`) and EAS Submit.
- Uploads: Cloudinary (required in production), local disk only for development.
- Health check: `GET /api/health` (DB status). Graceful shutdown on SIGTERM.
