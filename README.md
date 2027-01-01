# Layerly

A local fragrance wardrobe, wear journal and layering guide. No account, API keys, server database or sample records.

## Run the offline build

Use Node.js 22.14+ and npm:

```sh
npm ci
npm run build
npm start -- --listen 4137
```

Open `http://localhost:4137` online once. Allow the service worker to finish caching the app, then reload offline. You can also install it from your browser’s app or home-screen menu. For hosting, serve the **contents** of `out/` at the root of an HTTPS origin with directory indexes enabled. Opening HTML files directly won’t work. `npm run dev` is for development and doesn’t register the offline worker.

## Update an installed app

Layerly checks at launch, when it returns to the foreground and when the connection returns. You can also use **Settings → About → Check for updates**. When **Update ready** appears, save your edits and tap **Update & reload**, or tap **Later** and return to Settings when ready. Other windows won’t reload automatically. An update can also take effect normally once every window closes.

Versions through v0.3.0 don't have these controls. For that first upgrade, save your edits, export a backup and let the installed app run online to download the update. Fully close all Layerly windows (on iPhone, swipe Layerly away in the app switcher), reopen the same icon and check **Settings → About**. Don't delete the app or clear site data. Safari and the Home Screen app may have separate local wardrobes.

## Today

Open `/` or `/wardrobe` to see your latest wear in local time, your current and longest wear streak, and your shelf with current fill levels. A streak is the number of consecutive local calendar days, ending today or yesterday, with at least one logged wear. A missed day resets the current streak to zero; the longest streak is counted from the same wear history. **Set weather** is a manual preference shared with Layer Lab. It starts at Hot & humid and stays on this device; Layerly never checks your location or a weather service.

Choose a display name on first launch or skip it. You can edit or clear it in **Settings → Profile**. The greeting uses your local clock. The name and preferences stay in this browser’s localStorage; no account is created. **Settings → About** includes the offline Privacy Policy and Terms of Use and the version from `package.json`. The first version is recorded silently; a change shows a one-time update notice.

With at least two nonempty bottles, Today shows Layer Lab’s top casual recipe for that selection. Tap **View spray map** to check application order, placement and any clash warnings. **Save Combo** keeps the recipe in Layer Lab without changing fill levels. Use Logs to record a wear.

## Keep your wardrobe

Bottles, cover and extra photos, files, wear logs and saved recipes live in this browser’s IndexedDB. Photos are compressed on this device. Layerly requests persistent storage at startup and when you export a backup. You can also tap **Settings → Storage persistence** to retry. Your browser decides whether to grant it; a denial or unsupported browser won’t prevent a download. Clearing site data, switching origins or using another browser can leave you with an empty wardrobe.

Use **Settings → Export Backup** regularly. Keep the plain JSON file private; it includes photos, files, notes and your display name. **Import / Merge** validates the backup and adds only missing IDs. It never overwrites existing records or repeats stock deductions. Older backups without a profile still work.

On a new device, skip the welcome step and import your backup to restore your name. A name you entered or deliberately cleared in Settings takes priority over an imported name. **Reset Data** permanently removes wardrobe records and the name after confirmation, keeping appearance preferences and offline files. Backups you saved elsewhere are unaffected.

## Checks

The shared Layered Bottle vector is `public/mark.svg`. After editing it, run `node scripts/icons.mjs` to regenerate the favicon, Apple touch icon and install icons. The full-bleed 512px tile also fits the maskable icon safe zone.

Run `npm test`, `npm run typecheck`, `npm run lint` and `npm run build`. The build runs Next.js static export followed by Workbox precaching.