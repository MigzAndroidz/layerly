import { generateSW } from "workbox-build";

// Cache the exported pages, including Next's route payloads for client-side
// transitions. No runtime cache: user content only lives in IndexedDB.
const { count, size, warnings } = await generateSW({
  globDirectory: "out",
  globPatterns: ["**/*.{html,js,css,txt,json,webmanifest,png,svg,ico,woff2,webp}"],
  globIgnores: ["sw.js", "workbox-*.js"],
  swDest: "out/sw.js",
  inlineWorkboxRuntime: true,
  sourcemap: false,
  cleanupOutdatedCaches: true,
  clientsClaim: true,
  // Every query string uses the same static document, including Next's _rsc.
  ignoreURLParametersMatching: [/.*/],
  navigateFallback: "/404.html",
  // Cache both forms for direct offline launches from an unnormalized URL.
  manifestTransforms: [
    async (entries) => ({
      manifest: entries.flatMap((entry) =>
        entry.url.endsWith("/index.html")
          ? [entry, { ...entry, url: entry.url.slice(0, -"/index.html".length) }]
          : [entry],
      ),
      warnings: [],
    }),
  ],
});

if (warnings.length) throw new Error(warnings.join("\n"));
console.log(`Layerly: precached ${count} files (${Math.round(size / 1024)} KiB).`);
