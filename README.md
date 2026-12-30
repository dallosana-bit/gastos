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

## Before real use

1. **Database:** create a free Neon project, put its pooled connection string in `DATABASE_URL`, and run `pnpm --filter @gastos/api db:migrate`.
2. **Google sign-in:** create an OAuth client in the Google Cloud console with the redirect address `<API_URL>/auth/google/callback`, then set `GOOGLE_CLIENT_ID` and `GOOGLE_CLIENT_SECRET`.
3. **Hosting:** deploy `apps/api` and the web build of `apps/app` (`pnpm --filter @gastos/app build:web`). Set `API_URL`, `APP_ORIGINS` and `AUTH_SECRET` on the API, and `EXPO_PUBLIC_API_URL` on the app.
4. **Android:** build an APK with Expo's build service, or locally with Android Studio.

All settings are listed in `apps/api/.env.example` and `apps/app/.env.example`.
