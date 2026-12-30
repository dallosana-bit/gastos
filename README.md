# Gastos

Track your own expenses and share them with friends and family, in Colombian pesos.
One codebase gives an Android app and a web app; both talk to the same API.

## Run it locally

Needs Node and pnpm (built and tested on Node 26). No accounts or database setup are required.

```bash
pnpm install
pnpm dev:api    # API on http://localhost:3001
pnpm dev:app    # web app on http://localhost:8081
```

With no configuration the API stores data in a local file database (`apps/api/.data`,
delete the folder to start over) and offers a development sign-in where you type any name.
That sign-in switches itself off as soon as a real database is configured.

```bash
pnpm test        # split and balance maths, plus API tests against a real in-memory Postgres
pnpm typecheck
```

## What is where

| Folder | What it is |
|---|---|
| `packages/shared` | Rules both sides must agree on: how an amount is split, how balances are worked out, what valid input looks like, and the shapes the API returns. |
| `apps/api` | Express API. `src/db/schema.ts` is the data model, `src/routes` the endpoints, `src/auth` sign-in. |
| `apps/app` | Expo app (React Native) for Android and web. |

### Finding your way around the Expo app, coming from React

- `app.json`: the app's name, icon, deep-link scheme (`gastos://`) and native plugins. The closest thing to `index.html` plus the Android manifest.
- `src/app/`: every file is a screen and its path is its URL. `groups/[id]/index.tsx` is `/groups/123`.
- `src/app/_layout.tsx`: the root. Providers live here, along with the list of screens and which ones need a signed-in user.
- `src/lib/storage.ts` and `storage.web.ts`: the same module written twice. The bundler picks the `.web.ts` file for the browser and the plain one for Android.
- `src/ui/`: the building blocks (`Screen`, `Txt`, `Button`, `Field`…). There is no HTML or CSS: layout is `View` plus `StyleSheet`, which is flexbox with `column` as the default direction.
- There is no `vite.config`. Metro is the bundler and works without a config file here.

## How the money works

- Amounts are whole pesos, stored as integers.
- A group divides new expenses equally, or by a percentage per member set in the group's settings.
- Each expense stores its own split when it is saved, so changing a group's percentages only affects expenses added afterwards.
- When a split does not divide evenly, the spare pesos go to the members with the largest remainders, so shares always add up to the exact amount.
- Balances are never stored; they are worked out from expenses and recorded payments.
- Your personal expenses are a group with you as the only member.

## Hosting

| Piece | Where | Address |
|---|---|---|
| API | Vercel project `gastos-api` (folder `apps/api`) | https://gastos-api-lime.vercel.app |
| Web app | Vercel project `gastos-web` (folder `apps/app`) | https://gastos-web-two.vercel.app |
| Database | Neon Postgres `gastos-db`, added from Vercel's Marketplace and connected to `gastos-api` | Storage tab of `gastos-api` |

Both Vercel projects are connected to the GitHub repository: every push to `main` deploys
the API and the web app to production. Pushes to other branches get preview deployments,
which have no database or settings and are not expected to work.

To deploy by hand without pushing, from the repository root:

```bash
vercel deploy --prod -p gastos-api --yes
```

```bash
vercel deploy --prod -p gastos-web --yes
```

Vercel compiles TypeScript one file at a time and does not bundle, so the API has a
build step (`apps/api/build.mjs`) that bundles `src/vercel.ts` and the shared package into
`apps/api/index.mjs`, the file Vercel runs. `.vercelignore` keeps local data and secrets out
of uploads.

Settings live in each Vercel project's environment variables: `DATABASE_URL` (set by Neon),
`AUTH_SECRET`, `API_URL` and `APP_ORIGINS` on the API, and `EXPO_PUBLIC_API_URL` on the web
app. Changing one takes effect on the next deploy.

### Changing the database tables

1. Edit `apps/api/src/db/schema.ts`.
2. `pnpm --filter @gastos/api db:generate` writes a new SQL file to `apps/api/drizzle/`. The local database applies it by itself the next time the API starts.
3. Apply it to Neon before pushing code that needs it, since a push deploys straight away:

```bash
vercel env pull apps/api/.env.production.local --environment production -p gastos-api --yes
```

```bash
cd apps/api && (set -a; . ./.env.production.local; set +a; pnpm db:migrate); rm .env.production.local
```

The pulled file holds the database password; the second command deletes it when done.

### Android app

The Android app is built by Expo's cloud build service, by hand, when you want a new
version to hand out. Nothing builds it on push.

```bash
pnpm --filter @gastos/app build:android
```

The build takes a few minutes and ends with a link to an APK you can send to anyone; they
open it on their phone and install it. The profile is `preview` in `apps/app/eas.json`,
which also sets the API and web addresses the app uses. An installed APK does not update
itself: each new build has to be sent and installed again.

The app's Android ID is `com.dallosana.gastos` (`apps/app/app.json`). Changing it later
makes Android treat the app as a different one, so people would have to reinstall.

All settings are listed in `apps/api/.env.example` and `apps/app/.env.example`.
