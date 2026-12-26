# My Day (iPhone, iPad and Android app)

Planner and habit tracker. All data is stored on the device (`mydaytracker.json` in the app's data folder, plus a daily snapshot). Backup = a JSON file the user saves via the share sheet (iCloud Drive, Google Drive...). Restore = pick that file. Backups from the original web tracker import as-is.

- `www/` the app (HTML, CSS, JS). Edit design here. `english.js` is the English section and `english-words.js` its word list.
- `src/native.js` the bridge to native features (storage, share sheet, notifications, haptics). Rebuilt into `www/native.js`.
- `ios/`, `android/` native projects made by Capacitor 9.
- `.github/workflows/` cloud builds: "iPhone app" uploads to TestFlight; "Android app" makes a signed .aab.
- `store/` privacy policy, store text, screenshots.

Rule: never break old data. New fields must be optional; never rename or drop existing keys in `docs`.

Local dev (on a computer): `npm ci`, `npm run sync`, then open `www/index.html` in a browser to preview.
