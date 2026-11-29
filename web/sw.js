// Service worker del Codestudio instalado como app (PWA).
// Solo atiende la carga de la página: si no hay conexión, muestra un aviso en vez de la pantalla de error del navegador.
// El resto (API, CDN, vídeos) va directo a la red, sin pasar por aquí.
const PAGINA_SIN_RED = `<!doctype html><html lang="pt-BR"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1"><title>Codestudio</title>
<style>body{margin:0;min-height:100vh;display:grid;place-items:center;background:#09090b;color:#fafafa;font:16px/1.5 system-ui,sans-serif;text-align:center;padding:24px}
.marca{width:64px;height:64px;border-radius:14px;background:linear-gradient(135deg,#8b5cf6,#22d3ee);display:grid;place-items:center;margin:0 auto 16px}
button{margin-top:16px;padding:10px 18px;border:0;border-radius:10px;background:linear-gradient(135deg,#8b5cf6,#22d3ee);color:#fff;font:inherit;font-weight:600;cursor:pointer}</style></head>
<body><div><div class="marca"><svg width="40" height="40" viewBox="0 0 32 32"><path d="M13 10 7 16l6 6M19 10l6 6-6 6" fill="none" stroke="#09090b" stroke-width="2.6" stroke-linecap="round" stroke-linejoin="round"/></svg></div>
<h1 style="margin:0 0 8px;font-size:22px">Sem conexão · Sin conexión</h1>
<p style="margin:0;color:#a1a1aa">O Codestudio precisa de internet. · Codestudio necesita internet.</p>
<button onclick="location.reload()">Tentar de novo · Reintentar</button></div></body></html>`;

self.addEventListener("install", () => self.skipWaiting());
self.addEventListener("activate", e => e.waitUntil(self.clients.claim()));
self.addEventListener("fetch", e => {
  if (e.request.mode !== "navigate") return;
  e.respondWith(fetch(e.request).catch(() => new Response(PAGINA_SIN_RED, { headers: { "content-type": "text/html; charset=utf-8" } })));
});
