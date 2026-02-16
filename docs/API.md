# HostelMate API reference

Base path: `/api`. All request and response bodies are JSON unless the endpoint is an export.
Successful JSON responses use `{ "data": ... }`; paginated responses include
`{ "data": [...], "meta": { "page", "limit", "total", "pages" } }`. Errors use
`{ "error": { "code", "message", "details?" } }`.

Pass access tokens as `Authorization: Bearer <accessToken>`. Access tokens are short lived; send
the opaque refresh token to `/auth/refresh` to rotate it. Amounts named `amountMinor` are integer
minor currency units (for PKR, 100 paisa = Rs. 1). Do not send floating point amounts.

Financial POSTs require a unique `Idempotency-Key` header. Reuse the same key only when retrying the
same logical write. Group-scoped endpoints require an active membership in `:groupId`; roles are
read from the database for each request.

## Health and authentication

| Method | Path | Auth | Purpose |
| --- | --- | --- | --- |
| GET | `/health` | Public | API and database readiness |
| POST | `/auth/register` | Public | Create account and session |
| POST | `/auth/login` | Public | Sign in using email or username |
| POST | `/auth/refresh` | Refresh token | Rotate refresh token and issue access token |
| POST | `/auth/logout` | Refresh token | Revoke the supplied session |
| POST | `/auth/forgot-password` | Public | Request a password reset code |
| POST | `/auth/reset-password` | Public | Redeem reset code and set password |
| GET | `/auth/me` | Access | Current user |
| POST | `/auth/change-password` | Access | Change password |
| GET | `/auth/sessions` | Access | List signed-in devices |
| DELETE | `/auth/sessions/:familyId` | Access | Revoke one session family |
| DELETE | `/auth/sessions` | Access | Revoke other sessions |
| DELETE | `/auth/account` | Access | Deactivate account |

Registration requires `name`, `username`, `email`, and `password`. Login accepts `identifier`,
`password`, and optional device metadata. Password reset responses deliberately do not reveal
whether the email exists. In development/test only, the response may include `devResetToken`.

## Profile, notifications, and uploads

| Method | Path | Auth | Purpose |
| --- | --- | --- | --- |
| GET | `/users/me` | Access | Read profile |
| PATCH | `/users/me` | Access | Update name, phone, or avatar URL |
| POST | `/users/push-token` | Access | Register Expo/device push token |
| DELETE | `/users/push-token` | Access | Remove push token |
| GET | `/notifications` | Access | List notifications (`page`, `limit`, `unread`) |
| GET | `/notifications/unread-count` | Access | Get unread count |
| POST | `/notifications/read-all` | Access | Mark all as read |
| POST | `/notifications/:notificationId/read` | Access | Mark one as read |
| POST | `/uploads?purpose=receipt\|avatar\|group-avatar` | Access | Upload one image or PDF (receipts only) |

Uploads use multipart form field `file`; maximum size is 8 MB. The response contains the stored
URL and provider. Production requires Cloudinary; local disk storage is for development.

## Groups and membership

| Method | Path | Access | Purpose |
| --- | --- | --- | --- |
| GET | `/groups` | Access | List caller's groups |
| POST | `/groups` | Access | Create group and become owner |
| GET | `/groups/:groupId` | Member | Group and caller membership |
| PATCH | `/groups/:groupId` | Admin setting permission | Update group details/settings |
| GET | `/groups/:groupId/dashboard` | Member | Dashboard summary |
| GET | `/groups/:groupId/members` | Member | List members and payment state |
| GET | `/groups/:groupId/members/:userId` | Member | Member detail and contribution history |
| PATCH | `/groups/:groupId/members/:userId` | Authorized admin | Change member settings/status |
| DELETE | `/groups/:groupId/members/:userId` | Owner | Remove a member |
| GET | `/groups/:groupId/audit-logs` | Owner | Paginated audit history |
| GET | `/groups/:groupId/admins` | Authorized admin | Admin roster and appointment history |
| POST | `/groups/:groupId/admins` | Authorized admin | Appoint temporary/permanent admin |
| POST | `/groups/:groupId/admins/revoke` | Owner | Revoke admin appointment |
| POST | `/groups/:groupId/ownership-transfer` | Owner | Transfer ownership; confirmation text required |
| GET/POST | `/groups/:groupId/invitations` | Invite permission | List/create invite codes |
| DELETE | `/groups/:groupId/invitations/:invitationId` | Invite permission | Revoke invite |
| GET | `/invitations/:code/preview` | Public | Preview invitation |
| POST | `/invitations/join` | Access | Accept invite using `{ "code": "..." }` |

Group creation fields include `name`, optional `description`, `currency`, `monthlyContributionMinor`,
and `contributionDeadlineDay`. Group settings include weekly/monthly defaults, deadline day, receipt
threshold, report export permissions, week start, and notification preferences.

## Wallet and finance

All routes below are prefixed `/groups/:groupId`. Finance records are append-only; corrections are
made with reversals or owner adjustments. `Idempotency-Key` is required on every financial write.

| Method | Path | Access | Purpose |
| --- | --- | --- | --- |
| GET | `/wallet` | Member | Cached wallet counters and balance |
| GET | `/wallet/verify` | Owner | Recompute balance from the ledger |
| POST | `/wallet/adjustments` | Owner | Post signed correction with reason |
| GET/POST | `/periods` | Member / period manager | List or create contribution periods |
| GET/PATCH | `/periods/:periodId` | Member / period manager | Read or update a period |
| POST | `/periods/:periodId/close` | Period manager | Close period |
| GET/POST | `/contributions` | Member / contribution recorder | List or record confirmed contribution |
| GET | `/contributions/:contributionId` | Member | Contribution detail |
| POST | `/contributions/:contributionId/reverse` | Authorized finance role | Reverse contribution with reason |
| GET/POST | `/payment-requests` | Member | List or submit payment claim |
| POST | `/payment-requests/:requestId/review` | Payment approver | Approve or reject claim |
| POST | `/payment-requests/:requestId/cancel` | Request owner | Cancel pending claim |
| GET/POST | `/expenses` | Member / expense recorder | List or record expense |
| GET | `/expenses/:expenseId` | Member | Expense detail |
| POST | `/expenses/:expenseId/reverse` | Authorized finance role | Reverse expense with reason |
| GET/POST | `/categories` | Member / category manager | List or create categories |
| PATCH | `/categories/:categoryId` | Category manager | Rename, recolor, or deactivate category |
| GET | `/transactions` | Member | Search/filter ledger (`page`, `limit`, `type`, `direction`, `categoryId`, `memberId`, `from`, `to`, `q`, `status`, `sort`) |
| GET | `/transactions/:transactionId` | Member | Ledger entry and audit trail |
| GET | `/reports` or `/reports/summary` | Member | Summary (`period`, `from`, `to`, `groupBy`) |
| GET | `/reports/export?format=csv\|xlsx\|pdf` | Export permission | Download report file |

Period values are `week`, `month`, `last_month`, or `custom`; custom ranges use ISO `from` and `to`.
Contribution/expense writes take integer `amountMinor` plus their domain fields. A member payment
request does not change the wallet; approval creates the contribution.

## Pagination and permissions

Paginated endpoints accept `page` (default 1) and `limit` (default 20, maximum 100). The role matrix
and permission names are maintained in `docs/ARCHITECTURE.md` and `packages/shared/src/permissions.ts`.
The client may hide unavailable controls, but the API enforces every permission.
