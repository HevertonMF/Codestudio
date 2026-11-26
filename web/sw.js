// Service worker del Codestudio instalado como app (PWA).
// Solo atiende la carga de la página: si no hay conexión, muestra un aviso en vez de la pantalla de error del navegador.
// El resto (API, CDN, vídeos) va directo a la red, sin pasar por aquí.
const PAGINA_SIN_RED = `<!doctype html><html lang="pt-BR"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1"><title>Codestudio</title>
<style>body{margin:0;min-height:100vh;display:grid;place-items:center;background:#10111f;color:#e8e6ff;font:16px/1.5 system-ui,sans-serif;text-align:center;padding:24px}
.marca{width:64px;height:64px;border-radius:14px;background:linear-gradient(145deg,#5a40b8,#444faa);display:grid;place-items:center;margin:0 auto 16px}
button{margin-top:16px;padding:10px 18px;border:0;border-radius:10px;background:#5a40b8;color:#fff;font:inherit;font-weight:700;cursor:pointer}</style></head>
<body><div><div class="marca"><svg width="40" height="40" viewBox="0 0 64 64" fill="none" stroke="#fff" stroke-width="6" stroke-linecap="round" stroke-linejoin="round"><path d="M22 21 12 31l10 10m20-20 10 10-10 10M28 43h8"/></svg></div>
<h1 style="margin:0 0 8px;font-size:22px">Sem conexão · Sin conexión</h1>
<p style="margin:0;color:#a9a6c9">O Codestudio precisa de internet. · Codestudio necesita internet.</p>
<button onclick="location.reload()">Tentar de novo · Reintentar</button></div></body></html>`;

self.addEventListener("install", () => self.skipWaiting());
self.addEventListener("activate", e => e.waitUntil(self.clients.claim()));
self.addEventListener("fetch", e => {
  if (e.request.mode !== "navigate") return;
  e.respondWith(fetch(e.request).catch(() => new Response(PAGINA_SIN_RED, { headers: { "content-type": "text/html; charset=utf-8" } })));
});
