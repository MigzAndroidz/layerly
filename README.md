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

## Today

Open `/` or `/wardrobe` to see your latest wear in local time and your shelf with current fill levels. **Set weather** is a manual preference shared with Layer Lab. It starts at Hot & humid and stays on this device; Layerly never checks your location or a weather service.

With at least two nonempty bottles, Today shows Layer Lab’s top casual recipe for that selection. Tap **View spray map** to check application order, placement and any clash warnings. **Save Combo** keeps the recipe in Layer Lab without changing fill levels. Use Logs to record a wear.

## Keep your wardrobe

Bottles, WebP photos, wear logs and saved recipes live in this browser’s IndexedDB. Layerly requests persistent storage at startup and when you export a backup. You can also tap **Settings → Storage persistence** to retry. Your browser decides whether to grant it; a denial or unsupported browser won’t prevent a download. Clearing site data, switching origins or using another browser can leave you with an empty wardrobe.

Use **Settings → Export Backup** regularly. Keep the plain JSON file private; it includes photos and notes. **Import / Merge** validates the backup and adds only missing IDs. It never overwrites existing records or repeats stock deductions. **Reset Data** permanently clears all wardrobe records after confirmation, keeping appearance preferences and offline files.

## Checks

The shared Layered Bottle vector is `public/mark.svg`. After editing it, run `node scripts/icons.mjs` to regenerate the favicon, Apple touch icon and install icons. The full-bleed 512px tile also fits the maskable icon safe zone.

Run `npm test`, `npm run typecheck`, `npm run lint` and `npm run build`. The build runs Next.js static export followed by Workbox precaching.