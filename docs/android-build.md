# Building the Android app (APK)

How to turn `apps/app` into an APK file you can install on a phone and send to friends.

**Where this stands:** the build is configured but has never been run, and the app has never
run on an Android device. The first build is also the first real test on Android, so expect
to fix a thing or two (see [What to test](#what-to-test-on-the-first-install)).

The build happens on Expo's cloud service (the `eas` command), so this computer needs no
Java or Android tooling. Facts about Expo's service below were checked against its
documentation on 30 December 2026; it changes often, so trust the command's own output over
this page when they disagree.

## What is already set up

| Thing | Where | Value |
|---|---|---|
| Build profile | `apps/app/eas.json`, profile `preview` | Produces an APK; version number goes up by itself on every build |
| Addresses baked into the app | `env` in that profile | The live API and web app |
| Android ID | `android.package` in `apps/app/app.json` | `com.dallosana.gastos` |
| Link scheme | `scheme` in `apps/app/app.json` | `gastos` (Google sign-in returns to the app through `gastos://sign-in`) |
| Build command | `apps/app/package.json` | `build:android` |

## First build only

1. **Expo account.** Create a free one at https://expo.dev if you do not have one.

2. **Log in** from a terminal (it asks for your Expo email and password):

   ```bash
   npx eas-cli@latest login
   ```

3. **Run the build** (next section). The first time, it asks two things:
   - **Create a project on your Expo account?** Yes. This normally writes a project ID
     into `apps/app/app.json`; if `git status` shows that file changed afterwards, commit it.
   - **Generate a new Android keystore?** Yes. The keystore is the app's signature. Expo
     stores it and reuses it for every later build, which is what lets a new APK install
     over the old one.

## Build

From the repository root:

```bash
pnpm --filter @gastos/app build:android
```

This runs `eas build --platform android --profile preview` inside `apps/app`. Expo expects
the command to run from the app's folder, not the repository root, which is why it goes
through the script.

What to expect:

- It uploads the project's files, leaving out what `.gitignore` excludes, and builds them on
  Expo's servers. Commit first, so you know exactly which version a given APK contains.
- The free plan's queue is low priority, and Expo warns of waits over 90 minutes at peak
  times, with a 45-minute limit on the build itself. You can close the terminal; the build
  carries on and shows up at https://expo.dev under the project.
- When it finishes, the terminal prints a link to the build page, where the APK can be downloaded.
- The free plan includes 15 Android builds. Expo's pricing page does not say per what period,
  so check https://expo.dev/pricing before relying on it.

## Install it and share it

1. Open the build link on the phone and download the APK.
2. Android warns that the app did not come from the Play Store. Accept the warning; the
   phone may first ask you to allow your browser or chat app to install apps.
3. To share it, send the link or the APK file itself by chat or email. Anyone with the link
   can download it.

**Keep a copy of the APK file.** Expo's documentation does not say how long build files stay
downloadable, so do not treat the link as permanent.

## What to test on the first install

- **Google sign-in.** Tap "Continuar con Google", pick an account, and check you land back
  in the app, signed in. This is the part most likely to need a fix, because the return trip
  through `gastos://sign-in` has only ever run in a browser.
- **Everyday flow.** Create a group, add an expense, check the balance, settle up.
- **Invite link.** Create one in a group's settings. It opens the web app in the browser,
  not the installed app; that is expected for now.
- **Leaving and returning.** Send the app to the background and reopen it; the data should refresh.
- **Keyboard and back button.** Check the amount field shows a number pad, and that the
  phone's back button goes where you expect.

## When a new APK is needed

| You changed | What to do |
|---|---|
| The API (`apps/api`) or the database | Nothing on the phone. Pushing to `main` deploys it and installed apps use it at once. |
| The web app only | Nothing on the phone. Pushing to `main` deploys it. |
| Screens or logic in `apps/app`, or `packages/shared` | Build a new APK and have people install it over the old one. |
| `app.json` (name, icon, scheme, plugins) or a native package | Build a new APK. |

An installed APK never updates itself. Keep the API compatible with the app people already
have: if the API changes in a way an older app cannot handle, those phones break until they
install the new build.

For the version people see, raise `version` in `apps/app/app.json` when a build is worth
naming (`1.0.0` to `1.1.0`). The internal build number Android compares when installing over
an existing app goes up on its own (`autoIncrement` in `eas.json`).

## Before sending it to many people

- **Icon.** The app still has Expo's placeholder. Replace the files in
  `apps/app/assets/images/`: `icon.png`, the three `android-icon-*.png`, and `splash-icon.png`.
- **Name.** `name` in `apps/app/app.json` is what shows under the icon.
- **Android ID.** `com.dallosana.gastos` is how Android tells apps apart. Change it only
  before anyone installs the app; afterwards a different ID is a different app and people
  would have to uninstall and start over.

## Back up the keystore

If the keystore is lost, new builds get a different signature and can no longer install over
the old app. Expo keeps it for you, but a copy of your own is cheap insurance:

```bash
cd apps/app && npx eas-cli@latest credentials
```

Choose Android, then the `preview` profile, then the option to download credentials. Store
the downloaded files somewhere safe and **never commit them**.

## If something goes wrong

| Symptom | Likely cause |
|---|---|
| After choosing a Google account, the browser stays open or shows an error | The `scheme` in `apps/app/app.json` and `appScheme` in `apps/api/src/env.ts` must both be `gastos`. If they match, check the API's logs on Vercel for the `/auth/google/callback` request. |
| The app opens but says it cannot connect | `EXPO_PUBLIC_API_URL` in `apps/app/eas.json` is wrong, or the API is down. The address is fixed at build time, so correcting it needs a new build. |
| "App not installed" when installing over an old version | The new APK has a different signature or Android ID. Uninstall the old app first; its data lives on the server, so nothing is lost. |
| The build fails while installing packages | Run it through the script above, so it starts in `apps/app`; Expo's documentation asks for that in a repository with several packages. Then read the failing step in the build log on expo.dev. |
| The build asks to create a project every time | The project ID from the first build is probably missing from `apps/app/app.json`; check whether that change was committed. |

## Building on this computer instead

Possible, but it needs a Java JDK plus the Android SDK and NDK installed (Android Studio is
the easy way to get them), none of which are on this machine today:

```bash
cd apps/app && npx eas-cli@latest build --platform android --profile preview --local
```

Expo marks local builds as experimental. They do not use up cloud builds.

## Later: the Play Store

A store release is a different kind of build: an app bundle rather than an APK, from a
`production` profile that does not exist yet in `eas.json`, uploaded through a Google Play
developer account (a one-time fee, about USD 25). Nothing here blocks that; it is simply not
set up.
