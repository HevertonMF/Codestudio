// Service worker del Codestudio instalado como app (PWA).
// Solo atiende la carga de la página: si no hay conexión, muestra un aviso en vez de la pantalla de error del navegador.
// El resto (API, CDN, vídeos) va directo a la red, sin pasar por aquí.
const PAGINA_SIN_RED = `<!doctype html><html lang="pt-BR"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1"><title>Codestudio</title>
<style>body{margin:0;min-height:100vh;display:grid;place-items:center;background:#09090b;color:#fafafa;font:16px/1.5 system-ui,sans-serif;text-align:center;padding:24px}
.marca{width:64px;height:64px;border-radius:14px;background:linear-gradient(135deg,#8b5cf6,#22d3ee);display:grid;place-items:center;margin:0 auto 16px}
button{margin-top:16px;padding:10px 18px;border:0;border-radius:10px;background:linear-gradient(135deg,#8b5cf6,#22d3ee);color:#fff;font:inherit;font-weight:600;cursor:pointer}</style></head>
<body><div><div class="marca"><svg width="44" height="44" viewBox="0 0 256 256"><g transform="translate(128 128) scale(0.86) translate(-128 -128)"><g transform="translate(-12 0)" fill="#09090b"><path d="M186.2 79.1A76 76 0 1 0 186.2 176.9L163.2 157.6A46 46 0 1 1 163.2 98.4ZM102 128a26 26 0 1 0 52 0a26 26 0 1 0 -52 0Z"/><rect x="150" y="114" width="82" height="28" rx="14"/></g></g></svg></div>
<h1 style="margin:0 0 8px;font-size:22px">Sem conexão · Sin conexión</h1>
<p style="margin:0;color:#a1a1aa">O Codestudio precisa de internet. · Codestudio necesita internet.</p>
<button onclick="location.reload()">Tentar de novo · Reintentar</button></div></body></html>`;

self.addEventListener("install", () => self.skipWaiting());
self.addEventListener("activate", e => e.waitUntil(self.clients.claim()));
self.addEventListener("fetch", e => {
  if (e.request.mode !== "navigate") return;
  e.respondWith(fetch(e.request).catch(() => new Response(PAGINA_SIN_RED, { headers: { "content-type": "text/html; charset=utf-8" } })));
});
