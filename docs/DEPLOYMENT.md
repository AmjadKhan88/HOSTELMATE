# Deployment configuration and runbook

HostelMate is not deployed by this repository. This runbook describes the configuration required
before deploying the API or producing mobile release builds.

## Backend environment

Create `apps/backend/.env` for local work. Do not commit it. Create a MongoDB Atlas cluster (or use
another MongoDB replica set), create a database user, allow your development IP in Atlas Network
Access, and put its connection string in `MONGODB_URI`. Transactions require a replica set; a local
standalone MongoDB server will connect but cannot perform financial writes.

| Variable | Purpose |
| --- | --- |
| `NODE_ENV` | `development`, `test`, or `production` |
| `PORT` | API port (default `4000`) |
| `MONGODB_URI` | MongoDB replica-set connection string; transactions require a replica set |
| `JWT_ACCESS_SECRET` | Random secret, at least 40 characters in production |
| `ACCESS_TOKEN_TTL_MINUTES` | Access token lifetime (5–120; default 15) |
| `REFRESH_TOKEN_TTL_DAYS` | Refresh session lifetime (1–365; default 30) |
| `PASSWORD_RESET_TTL_MINUTES` | Reset code lifetime (5–120; default 30) |
| `CORS_ORIGINS` | Comma-separated exact web origins allowed by the API |
| `PUBLIC_API_URL` | Public API origin used when building local-upload URLs |
| `APP_LINK_BASE` | Public invitation link base |
| `APP_TIMEZONE` | Group/report timezone (default `Asia/Karachi`) |
| `UPLOAD_DRIVER` | `auto`, `cloudinary`, or `local`; production must resolve to Cloudinary |
| `CLOUDINARY_CLOUD_NAME`, `CLOUDINARY_API_KEY`, `CLOUDINARY_API_SECRET` | Cloudinary upload credentials |
| `RESEND_API_KEY`, `MAIL_FROM` | Password reset mail provider and sender |
| `PUSH_ENABLED` | Enable push delivery integration |
| `ENABLE_DEADLINE_JOB` | Enable contribution deadline reminders |
| `RATE_LIMIT_DISABLED` | Development/testing only; production startup rejects `true` |
| `LOG_LEVEL` | Pino log level |

Example values (replace the Atlas placeholders and secret):

```dotenv
NODE_ENV=development
PORT=4000
MONGODB_URI=mongodb+srv://hostelmate-user:<db_password>@<cluster>.mongodb.net/hostelmate?retryWrites=true&w=majority
JWT_ACCESS_SECRET=local-only-secret-change-this-to-at-least-40-characters
CORS_ORIGINS=http://localhost:8081,http://localhost:19006,exp://127.0.0.1:8081
PUBLIC_API_URL=http://localhost:4000
APP_LINK_BASE=https://hostelmate.app/join
APP_TIMEZONE=Asia/Karachi
UPLOAD_DRIVER=local
ENABLE_DEADLINE_JOB=false
PUSH_ENABLED=false
RATE_LIMIT_DISABLED=false
LOG_LEVEL=debug
```

Use a secrets manager or platform secret settings in production, not a checked-in `.env` file.
Production startup validates the JWT secret and refuses local upload storage or disabled rate
limits. Keep the MongoDB database private and create a least-privilege application user.

## Vercel and mobile deployment

- Deploy the backend to Vercel with the project root set to `apps/backend`; `api/index.ts` exposes
  the Express API as a serverless function and `vercel.json` routes requests to it. Set the install
  command to `cd ../.. && npm install` and build command to `cd ../.. && npm run build` so the
  monorepo's shared package is installed and built. Configure `MONGODB_URI`, `JWT_ACCESS_SECRET`,
  `NODE_ENV=production`, `CORS_ORIGINS`, `PUBLIC_API_URL`, and required Cloudinary/email secrets in
  Vercel Project Settings.
- Use the Atlas connection string (`mongodb+srv://...`) for `MONGODB_URI`; allow Vercel's outbound
  IPs in Atlas Network Access, or use Atlas's documented network access option suitable for your
  deployment. Never expose this URI in the mobile app or a `EXPO_PUBLIC_` variable.
- Set `ENABLE_DEADLINE_JOB=false` on Vercel. The in-process interval job is not reliable in
  serverless functions; schedule reminder processing separately before relying on it in production.
- Set mobile `EXPO_PUBLIC_API_URL` to the deployed API origin, such as `https://<your-api>.vercel.app`.
  For a Vercel web deployment, configure that variable at build time as well. Native Android/iOS
  apps call the same API origin and do not require a separate backend deployment.
- For the Vercel mobile web project, set the project root to `apps/mobile` and enable inclusion of
  files outside that root (the app uses the root npm workspace). `apps/mobile/vercel.json` installs
  from the workspace root, runs the Expo web export, and publishes the generated `dist` directory.

## Build and release preparation

- API: `npm run build` builds the shared package and backend; use the Vercel function entry point for
  Vercel. `npm run start:api` is for a long-running Node host.
- Seed: `npm run seed` is for an empty development database only. Never run it against production.
- Mobile: configure `EXPO_PUBLIC_API_URL` to the deployed API URL before EAS builds. Check `apps/mobile/eas.json`, app identifiers in `apps/mobile/app.json`, and signing credentials before building.
- Set CORS to exact origins. Mobile native apps do not rely on browser CORS, but the web build does.

### Mobile release builds (Android APK / iOS)

The app is linked to the EAS project `@amjad.engineer.pro/hostelmate` in
`apps/mobile/app.json`. Run EAS commands from `apps/mobile`, not from the repository root, and log in
with an Expo account that owns the project:

```bash
cd apps/mobile
npx eas-cli login
```

Build profiles are defined in `apps/mobile/eas.json`. `EXPO_PUBLIC_API_URL` is set per profile, so
production builds do not depend on the git-ignored `.env` file being uploaded.

Signed Android APK for direct installation (no Play Store required):

```bash
npx eas-cli build -p android --profile production-apk
```

The finished build page provides the APK download link. Users must enable "install unknown apps" for
their browser or file manager. The EAS-managed keystore is the app signing key; back it up and never
expose it.

Android Play Store bundle:

```bash
npx eas-cli build -p android --profile production
npx eas-cli submit -p android --profile production
```

iOS internal (ad hoc) install requires a paid Apple Developer account and registered device UDIDs:

```bash
npx eas-cli build -p ios --profile preview
```

iOS TestFlight / App Store release:

```bash
npx eas-cli build -p ios --profile production
npx eas-cli submit -p ios --profile production
```

iOS builds run on EAS servers, so Windows can produce them. An unsigned `.ipa` cannot be installed
directly on an iPhone; iOS always requires Apple signing. TestFlight is the recommended production
route. Remote push additionally requires FCM V1 credentials for Android and an APNs key for iOS,
configured with `npx eas-cli credentials`.
- Configure MongoDB backups, Cloudinary storage policy, Resend sender/domain, Expo push credentials,
  provider alerts, and a contact responsible for incidents and restores.

## Operational checks

1. Confirm the service starts with `NODE_ENV=production` and reports healthy database status.
2. Confirm an unauthenticated request cannot access protected routes and a non-member cannot access
   another group's data.
3. Check a real password reset email and receipt upload in the production-like environment.
4. Review logs for database disconnects, failed email/push sends, and failed uploads. Never log auth
   tokens or production reset codes.
5. Exercise and document a MongoDB backup restore before accepting real financial data.
6. After deploying a schema/index change, inspect index creation and confirm the service is healthy.

Deployment, provider account setup, signing, and release submission remain operator actions; no
production services or external accounts are changed by this runbook.
