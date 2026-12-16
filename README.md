# Fitness Tracker

A phone-first fitness app: workout logger with a 16-week plan, food log with manual gram entry, weight and measurements, progress photos and a Saturday check-in report. It installs to the home screen and works offline.

Everything is stored on the device (localStorage and IndexedDB). There is no account and no server. Use **Settings > Export backup** weekly.

## Install on a phone

Open the deployed page, then:

- **iPhone:** Safari > Share > Add to Home Screen
- **Android:** Chrome > menu > Install app

## Develop

```bash
npm install
npm run dev        # local dev server
npm run build      # typecheck + production build into dist/
npm run preview    # serve the production build
```

## Deploy

Pushing to `main` builds and publishes to GitHub Pages through `.github/workflows/deploy.yml`.
In the repository: **Settings > Pages > Source: GitHub Actions** (one-time).

## Notes

- Food search and barcode lookup use [Open Food Facts](https://world.openfoodfacts.org). Everything else works with no connection.
- Barcode scanning uses the camera through ZXing (decoded in JavaScript), so it works in Safari on iPhone and Chrome on Android. It needs the https page and camera permission. Lookups use Open Food Facts and need a connection; typing the number or using Grams always works.
- The plan, macro targets and dates live in `src/lib/plan.ts` and the app's Settings screen.

## Programs and handing the app to someone else

The training plan is data, not code. A brand new install opens a three-step setup (goals, macros, program). A program is a JSON file: see [PROGRAM_FORMAT.md](PROGRAM_FORMAT.md). Existing installs skip setup and keep their data and program. Settings, Start fresh backs up and clears the phone for the next person.
