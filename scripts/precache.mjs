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
  // Next checks the canonical URL with HEAD before prefetching route data.
  // Workbox precache routes only match GET; answer from the same cached page.
  runtimeCaching: [{
    method: "HEAD",
    urlPattern: ({ sameOrigin, url }) => sameOrigin && url.pathname.endsWith("/"),
    handler: async ({ url, request }) => {
      const page = await caches.match(new URL("index.html", url), { ignoreSearch: true });
      return page ? new Response(null, { status: page.status, headers: page.headers }) : fetch(request);
    },
  }],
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
