// Service worker: deixa o app abrir sem internet.
// - Arquivos do próprio app: rede primeiro (sempre a versão mais nova), cache se a rede falhar.
// - Chamadas à API: não passam por aqui. O app já guarda o último histórico no localStorage.

const CACHE = "cambio-v1";
const SHELL = [
  "./", "index.html", "style.css", "manifest.webmanifest",
  "js/app.js", "js/api.js", "js/chart.js", "js/stats.js", "js/scoreboard.js", "js/player.js", "js/card.js",
  "icons/icon-192.png", "icons/icon-512.png",
];
const NETWORK_TIMEOUT_MS = 4000;

self.addEventListener("install", (event) => {
  event.waitUntil(caches.open(CACHE).then((c) => c.addAll(SHELL)).then(() => self.skipWaiting()));
});

self.addEventListener("activate", (event) => {
  event.waitUntil(
    caches.keys()
      .then((keys) => Promise.all(keys.filter((k) => k !== CACHE).map((k) => caches.delete(k))))
      .then(() => self.clients.claim()),
  );
});

self.addEventListener("fetch", (event) => {
  const { request } = event;
  const url = new URL(request.url);
  if (request.method !== "GET" || url.origin !== self.location.origin) return;

  event.respondWith(
    (async () => {
      const cache = await caches.open(CACHE);
      try {
        const ctrl = new AbortController();
        const timer = setTimeout(() => ctrl.abort(), NETWORK_TIMEOUT_MS);
        const res = await fetch(request, { signal: ctrl.signal });
        clearTimeout(timer);
        if (res.ok) cache.put(request, res.clone());
        return res;
      } catch {
        const hit = (await cache.match(request, { ignoreSearch: true })) ??
          (request.mode === "navigate" ? await cache.match("index.html") : undefined);
        return hit ?? Response.error();
      }
    })(),
  );
});
