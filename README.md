# HostelMate

HostelMate is a multi-tenant SaaS for managing shared hostel expenses and group
wallets. Every hostel group is an isolated workspace with its own members, roles,
wallet, contribution periods, expenses, reports, and audit trail.

## Features

- Invitation-only group workspaces with owner, admin, temporary admin, and member roles
- Append-only wallet ledger using integer minor units, idempotent writes, and audited reversals
- Contribution periods, contributions, expenses, categories, and receipt uploads
- Payment requests with approval and rejection flows
- Dashboards, member statistics, transaction search, and CSV/XLSX/PDF reports
- Notifications, deadline reminders, and a complete audit log
- Expo mobile app with a five-tab shell, group switcher, and QR-based joining

## Repository layout

```
apps/backend     Express 5 + TypeScript REST API (MongoDB / Mongoose)
apps/mobile      Expo Router + React Native app (NativeWind)
packages/shared  Shared types, Zod schemas, permissions, and money helpers
docs             Architecture, API, deployment, QA, and progress documentation
```

## Requirements

- Node.js >= 20.19
- npm 10+
- MongoDB replica set (local or Atlas) for transactions

## Getting started

Install all workspace dependencies:

```bash
npm install
```

Configure and start the API:

```bash
copy apps\backend\.env.example apps\backend\.env
npm run dev:api
```

Configure and start the mobile app:

```bash
copy apps\mobile\.env.example apps\mobile\.env
npm run dev:mobile
```

Set `EXPO_PUBLIC_API_URL` in `apps/mobile/.env` to an API address reachable from
your phone or emulator. Other useful commands:

```bash
npm run seed        # load demo data
npm test            # run the backend integration suite
npm run typecheck   # typecheck every workspace
npm run build       # build shared package and backend
```

## Documentation

- [Architecture](docs/ARCHITECTURE.md)
- [API reference](docs/API.md)
- [Deployment guide](docs/DEPLOYMENT.md)
- [Delivery plan](docs/PLAN.md)
- [QA checklist](docs/QA.md)
- [Progress log](docs/PROGRESS.md)
