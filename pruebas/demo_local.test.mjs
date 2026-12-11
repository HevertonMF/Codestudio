// Pruebas de scripts/demo_local.mjs: resumen del proyecto,
// publicación (.codestudio/publicacion.json) y servidor de
// demostración (web, una demo por vez, secreto + cookies, Host
// estrito, archivos sensibles 404, métodos que cambian estado
// exigen la Origin de la demo).
// Nunca se ejecuta código Flask/Node del proyecto, salvo en los
// caminos que lo exigen y que aquí solo se prueban por su rechazo
// (no_confiable / no_soportado). Red solo a 127.0.0.1.
import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import http from "node:http";
import os from "node:os";
import path from "node:path";
import { resumenProyecto, atenderDemo, puertosDemo, cabecerasProxy } from "../scripts/demo_local.mjs";
import { dirTemporal } from "./ayuda.mjs";

function proyecto(t, archivos) {
  const raiz = dirTemporal(t, "codestudio-demo-");
  for (const [rel, contenido] of Object.entries(archivos)) {
    const abs = path.join(raiz, rel);
    fs.mkdirSync(path.dirname(abs), { recursive: true });
    fs.writeFileSync(abs, contenido);
  }
  return raiz;
}

// Llamada falsa a atenderDemo: responder captura, leerCuerpo devuelve
// el cuerpo dado, carpetaDe resuelve el id en un mapa.
function llamarDemo(raizPorId, { metodo = "GET", rota, url, corpo, confiable = () => true } = {}) {
  let codigo = null, cuerpo = null;
  const responder = (c, b) => { codigo = c; cuerpo = b; };
  const carpetaDe = (id) => { const r = raizPorId[id]; if (!r) throw Object.assign(new Error("proyecto"), { status: 404 }); return r; };
  const req = { method: metodo };
  const u = new URL(url ?? `http://127.0.0.1${rota}`, "http://127.0.0.1");
  return atenderDemo({ req, ruta: rota, url: u, responder, leerCuerpo: async () => corpo ?? {}, carpetaDe, confiable })
    .then(() => ({ codigo, cuerpo }))
    .catch((e) => ({ codigo: e.status || 500, cuerpo: { error: e.message, detalle: e.detalle }, error: e }));
}
async function iniciar(raizPorId, id, origenPadre) {
  return llamarDemo(raizPorId, { metodo: "POST", rota: "/pc/demo/iniciar", corpo: { proyecto: id, ...(origenPadre !== undefined ? { origenPadre } : {}) } });
}
async function parar(raizPorId, id) {
  return llamarDemo(raizPorId, { metodo: "POST", rota: "/pc/demo/parar", corpo: { id } });
}
// fetch contra la demo sin seguir redirecciones, con cabeceras dadas.
function pedirDemo(url, { metodo = "GET", cookie, host, origin } = {}) {
  return new Promise((ok, mal) => {
    const u = new URL(url);
    const req = http.request({ host: u.hostname, port: u.port, path: u.pathname + u.search, method: metodo,
      headers: { ...(host ? { Host: host } : {}), ...(cookie ? { Cookie: cookie } : {}), ...(origin ? { Origin: origin } : {}) } },
      (res) => { const trozos = []; res.on("data", (d) => trozos.push(d)); res.on("end", () => ok({ status: res.statusCode, cabeceras: res.headers, texto: Buffer.concat(trozos).toString("utf8") })); });
    req.on("error", mal);
    req.end();
  });
}
function cookiesDe(res) {
  const lista = res.cabeceras["set-cookie"] || [];
  return lista.map((c) => c.split(";")[0]).join("; ");
}

const WEB = { "index.html": "<!doctype html><html><head><title>x</title></head><body><h1>Ola</h1></body></html>\n", "README.md": "# Minha App\n\nUma app de exemplo.\n", "estilo.css": "h1 { color: red; }\n" };

test("resumenProyecto: web com README, tecnologias e entrada", (t) => {
  const raiz = proyecto(t, { ...WEB, "app.js": "console.log(1);\n", "requirements.txt": "flask\n" });
  // requirements.txt com flask não faz o projeto ser flask sem app Flask.
  const r = resumenProyecto(raiz);
  assert.equal(r.tipo, "web");
  assert.equal(r.entrada, "index.html");
  assert.equal(r.titulo, "Minha App");
  assert.equal(r.descripcion, "Uma app de exemplo.");
  assert.ok(r.tecnologias.includes("HTML"));
  assert.ok(r.tecnologias.includes("JavaScript"));
  assert.equal(r.finalizado, false);
});

test("resumenProyecto: flask, python, node, java e desconhecido", (t) => {
  const flask = proyecto(t, { "app.py": "from flask import Flask\napp = Flask(__name__)\n" });
  assert.deepEqual([resumenProyecto(flask).tipo, resumenProyecto(flask).entrada], ["flask", "app.py"]);
  const py = proyecto(t, { "main.py": "if __name__ == \"__main__\":\n    print(1)\n" });
  assert.deepEqual([resumenProyecto(py).tipo, resumenProyecto(py).entrada], ["python", "main.py"]);
  const node = proyecto(t, { "package.json": JSON.stringify({ name: "x", main: "server.js", scripts: { start: "node server.js" } }), "server.js": "console.log(1);\n" });
  assert.deepEqual([resumenProyecto(node).tipo, resumenProyecto(node).entrada], ["node", "server.js"]);
  const java = proyecto(t, { "Main.java": "public class Main { public static void main(String[] a) {} }\n" });
  assert.equal(resumenProyecto(java).tipo, "java");
  const vazio = proyecto(t, {});
  assert.deepEqual([resumenProyecto(vazio).tipo, resumenProyecto(vazio).entrada], ["desconocido", ""]);
});

test("resumenProyecto: titulo cai para o nome da pasta sem README nem package.json", (t) => {
  const raiz = proyecto(t, { "index.html": "<html><body>x</body></html>\n" });
  assert.equal(resumenProyecto(raiz).titulo, path.basename(raiz));
});

test("publicacion: guardar finalizado e guion, ler no resumo, apagar com null", async (t) => {
  const raiz = proyecto(t, WEB);
  const mapa = { p1: raiz };
  const guion = { pasos: [{ tipo: "abrir", ruta: "/" }, { tipo: "clic", selector: "h1", leyenda: "titulo" }, { tipo: "esperar", ms: 500 }] };
  const g = await llamarDemo(mapa, { metodo: "POST", rota: "/pc/proyecto/publicacion", corpo: { proyecto: "p1", finalizado: true, guion } });
  assert.equal(g.codigo, 200);
  assert.equal(g.cuerpo.ok, true);
  assert.equal(g.cuerpo.finalizado, true);
  assert.equal(g.cuerpo.guion.pasos.length, 3);
  assert.equal(resumenProyecto(raiz).finalizado, true);
  assert.equal(resumenProyecto(raiz).guion.pasos[1].tipo, "clic");
  const arquivo = JSON.parse(fs.readFileSync(path.join(raiz, ".codestudio", "publicacion.json"), "utf8"));
  assert.equal(arquivo.finalizado, true);
  const apagar = await llamarDemo(mapa, { metodo: "POST", rota: "/pc/proyecto/publicacion", corpo: { proyecto: "p1", guion: null } });
  assert.equal(apagar.codigo, 200);
  assert.equal(resumenProyecto(raiz).guion, undefined);
});

test("publicacion: guion inválido dá 400 (tipo, selector, ms, ruta, muitos passos)", async (t) => {
  const raiz = proyecto(t, WEB);
  const mapa = { p1: raiz };
  const invalidos = [
    { pasos: [{ tipo: "voar" }] },
    { pasos: [{ tipo: "clic" }] },
    { pasos: [{ tipo: "escribir" }] },
    { pasos: [{ tipo: "esperar", ms: 61000 }] },
    { pasos: Array.from({ length: 31 }, () => ({ tipo: "esperar", ms: 1 })) },
    { pasos: [], ruta: "//evil.com" },
    { pasos: [], ruta: "https://evil.com" },
    { pasos: "nao-e-lista" },
  ];
  for (const guion of invalidos) {
    const r = await llamarDemo(mapa, { metodo: "POST", rota: "/pc/proyecto/publicacion", corpo: { proyecto: "p1", guion } });
    assert.equal(r.codigo, 400, JSON.stringify(guion));
    assert.equal(r.cuerpo.error, "datos");
  }
});

test("demo web: iniciar devolve url com secreto, segunda vez o mesmo id, parar funciona", async (t) => {
  const raiz = proyecto(t, WEB);
  const mapa = { p1: raiz };
  const r1 = await iniciar(mapa, "p1");
  assert.equal(r1.codigo, 200);
  assert.equal(r1.cuerpo.tipo, "web");
  assert.match(r1.cuerpo.url, /^http:\/\/127\.0\.0\.1:\d+\/\?codestudio_demo=[A-Za-z0-9_-]+$/);
  assert.ok(puertosDemo().length >= 1);
  const r2 = await iniciar(mapa, "p1");
  assert.equal(r2.cuerpo.id, r1.cuerpo.id);
  t.after(async () => { await parar(mapa, r1.cuerpo.id); });
  const p = await parar(mapa, r1.cuerpo.id);
  assert.deepEqual(p.cuerpo, { ok: true });
  assert.deepEqual((await parar(mapa, r1.cuerpo.id)).cuerpo, { ok: false });
});

test("demo web: sem secreto dá 403; com secreto redireciona e põe cookies; com cookie serve e injeta o ajudante", async (t) => {
  const raiz = proyecto(t, { ...WEB, ".env": "GROQ_API_KEY=gsk_secreto\n", "dados.db": "binario" });
  const mapa = { p1: raiz };
  const { cuerpo } = await iniciar(mapa, "p1");
  t.after(async () => { await parar(mapa, cuerpo.id); });
  const sem = await pedirDemo(cuerpo.url.replace(/\?codestudio_demo=[^&]+/, ""));
  assert.equal(sem.status, 403);
  const primeiro = await pedirDemo(cuerpo.url);
  assert.equal(primeiro.status, 303);
  assert.ok(!primeiro.cabeceras.location.includes("codestudio_demo="));
  const cookie = cookiesDe(primeiro);
  assert.match(cookie, /codestudio_demo_\d+=/);
  assert.match(cookie, /_p=/);
  // Seguir a redireção com a cookie dá 200 (o conteúdo é coberto no teste seguinte).
  const base = new URL(cuerpo.url);
  const pagina = await pedirDemo(`http://127.0.0.1:${base.port}${primeiro.cabeceras.location}`, { cookie });
  assert.equal(pagina.status, 200);
  assert.match(pagina.texto, /Ola/);
});

test("demo web: conteúdo, 404 para sensíveis e Host estrito (via servidor real)", async (t) => {
  const raiz = proyecto(t, { ...WEB, ".env": "SEGREDO=1\n", "secreto.pem": "x\n", ".git/config": "[core]\n" });
  const mapa = { p1: raiz };
  const { cuerpo } = await iniciar(mapa, "p1");
  t.after(async () => { await parar(mapa, cuerpo.id); });
  const base = new URL(cuerpo.url);
  const cookie = cookiesDe(await pedirDemo(cuerpo.url));
  const comCookie = (rota, extra = {}) => pedirDemo(`http://127.0.0.1:${base.port}${rota}`, { cookie, ...extra });
  const pagina = await comCookie("/");
  assert.equal(pagina.status, 200);
  assert.match(pagina.texto, /Ola/);
  assert.match(pagina.texto, /<script src="\/__codestudio_demo\.js"><\/script>/);
  assert.equal((await comCookie("/.env")).status, 404);
  assert.equal((await comCookie("/.git/config")).status, 404);
  assert.equal((await comCookie("/secreto.pem")).status, 404);
  assert.equal((await comCookie("/nao-existe.html")).status, 404);
  assert.equal((await comCookie("/..%2f..%2fetc%2fpasswd")).status, 404);
  const css = await comCookie("/estilo.css");
  assert.equal(css.status, 200);
  assert.match(css.cabeceras["content-type"], /text\/css/);
  assert.ok(!css.texto.includes("__codestudio_demo"));
  const ajudante = await comCookie("/__codestudio_demo.js");
  assert.equal(ajudante.status, 200);
  assert.match(ajudante.texto, /codestudioDemo/);
  const hostMau = await pedirDemo(`http://127.0.0.1:${base.port}/`, { cookie, host: "evil.com:9999" });
  assert.equal(hostMau.status, 403);
  const semCookie = await pedirDemo(`http://127.0.0.1:${base.port}/__codestudio_demo.js`);
  assert.equal(semCookie.status, 403);
});

// A página do Codestudio é cross-origin isolated (COOP same-origin + COEP credentialless):
// sem estes cabeçalhos o iframe da demo dá ERR_BLOCKED_BY_RESPONSE.
function aislada(res, onde) {
  assert.equal(res.cabeceras["cross-origin-embedder-policy"], "credentialless", onde);
  assert.equal(res.cabeceras["cross-origin-resource-policy"], "cross-origin", onde);
}
test("demo web: COEP credentialless e CORP cross-origin em HTML, recursos, ajudante, redireção e erros", async (t) => {
  const raiz = proyecto(t, WEB);
  const mapa = { p1: raiz };
  const { cuerpo } = await iniciar(mapa, "p1");
  t.after(async () => { await parar(mapa, cuerpo.id); });
  const base = new URL(cuerpo.url);
  const primeiro = await pedirDemo(cuerpo.url);
  aislada(primeiro, "303");
  const cookie = cookiesDe(primeiro);
  const comCookie = (rota) => pedirDemo(`http://127.0.0.1:${base.port}${rota}`, { cookie });
  const pagina = await comCookie("/");
  assert.match(pagina.cabeceras["content-type"], /text\/html/);
  aislada(pagina, "html");
  aislada(await comCookie("/estilo.css"), "css");
  aislada(await comCookie("/__codestudio_demo.js"), "ajudante");
  aislada(await comCookie("/nao-existe.png"), "404");
  aislada(await pedirDemo(`http://127.0.0.1:${base.port}/`), "403");
  // a segurança continua igual
  assert.equal(pagina.cabeceras["x-content-type-options"], "nosniff");
  assert.equal(pagina.cabeceras["cache-control"], "no-store");
});

test("demo proxy (flask): cabeçalhos de isolamento sobrescrevem os da app e o resto continua", () => {
  const h = cabecerasProxy({ "content-type": "text/html", "cross-origin-embedder-policy": "require-corp", "Cross-Origin-Resource-Policy": "same-origin",
    "x-frame-options": "DENY", "content-security-policy": "frame-ancestors 'none'", "transfer-encoding": "chunked",
    location: "http://127.0.0.1:5000/painel" }, 5000);
  assert.equal(h["cross-origin-embedder-policy"], "credentialless");
  assert.equal(h["cross-origin-resource-policy"], "cross-origin");
  assert.ok(!("Cross-Origin-Resource-Policy" in h));
  assert.ok(!("x-frame-options" in h) && !("content-security-policy" in h) && !("transfer-encoding" in h));
  assert.equal(h.location, "/painel");
  assert.equal(h["content-type"], "text/html");
  const r = cabecerasProxy({ "content-type": "image/png" }, 5000);
  assert.equal(r["cross-origin-embedder-policy"], "credentialless");
  assert.equal(r["cross-origin-resource-policy"], "cross-origin");
});

test("demo web: método que muda estado sem a Origin da demo dá 403; com ela dá 405 (só leitura)", async (t) => {
  const raiz = proyecto(t, WEB);
  const mapa = { p1: raiz };
  const { cuerpo } = await iniciar(mapa, "p1");
  t.after(async () => { await parar(mapa, cuerpo.id); });
  const base = new URL(cuerpo.url);
  const cookie = cookiesDe(await pedirDemo(cuerpo.url));
  const url = `http://127.0.0.1:${base.port}/`;
  assert.equal((await pedirDemo(url, { metodo: "POST", cookie, origin: "https://evil.com" })).status, 403);
  assert.equal((await pedirDemo(url, { metodo: "POST", cookie, origin: `http://127.0.0.1:${base.port}` })).status, 405);
});

test("demo: uma por vez — iniciar a segunda para a primeira", async (t) => {
  const mapa = { p1: proyecto(t, WEB), p2: proyecto(t, { "index.html": "<html><body>dois</body></html>\n" }) };
  const r1 = await iniciar(mapa, "p1");
  const r2 = await iniciar(mapa, "p2");
  assert.notEqual(r2.cuerpo.id, r1.cuerpo.id);
  t.after(async () => { await parar(mapa, r2.cuerpo.id); });
  // A primeira já não responde (servidor fechado).
  await assert.rejects(pedirDemo(r1.cuerpo.url));
  const viva = await pedirDemo(r2.cuerpo.url);
  assert.equal(viva.status, 303);
});

test("demo: origemPadre inválida dá 400; local e site valem", async (t) => {
  const raiz = proyecto(t, WEB);
  const mapa = { p1: raiz };
  const mau = await iniciar(mapa, "p1", "https://evil.com");
  assert.equal(mau.codigo, 400);
  assert.equal(mau.cuerpo.detalle, "origenPadre");
  const local = await iniciar(mapa, "p1", "http://127.0.0.1:3000");
  assert.equal(local.codigo, 200);
  t.after(async () => { await parar(mapa, local.cuerpo.id); });
  await parar(mapa, local.cuerpo.id);
  const site = await iniciar(mapa, "p1", "https://treino-entrevista.hmfapps.workers.dev");
  assert.equal(site.codigo, 200);
  t.after(async () => { await parar(mapa, site.cuerpo.id); });
});

test("demo: node sem build dá 409; flask não confiável dá 409; tipo desconhecido dá 400", async (t) => {
  const node = proyecto(t, { "package.json": JSON.stringify({ name: "x", scripts: { start: "node server.js" } }), "server.js": "console.log(1);\n" });
  const flask = proyecto(t, { "app.py": "from flask import Flask\napp = Flask(__name__)\n" });
  const vazio = proyecto(t, {});
  const mapa = { n1: node, f1: flask, v1: vazio };
  const rNode = await iniciar(mapa, "n1");
  assert.equal(rNode.codigo, 409);
  assert.equal(rNode.cuerpo.error, "no_soportado");
  const rFlask = await llamarDemo(mapa, { metodo: "POST", rota: "/pc/demo/iniciar", corpo: { proyecto: "f1" }, confiable: () => false });
  assert.equal(rFlask.codigo, 409);
  assert.equal(rFlask.cuerpo.error, "no_confiable");
  const rVazio = await iniciar(mapa, "v1");
  assert.equal(rVazio.codigo, 400);
  assert.equal(rVazio.cuerpo.error, "sin_servidor");
});

test("demo: resumo por rota e projeto inexistente", async (t) => {
  const raiz = proyecto(t, WEB);
  const mapa = { p1: raiz };
  const r = await llamarDemo(mapa, { metodo: "GET", rota: "/pc/proyecto/resumen", url: "http://127.0.0.1/pc/proyecto/resumen?proyecto=p1" });
  assert.equal(r.codigo, 200);
  assert.equal(r.cuerpo.tipo, "web");
  assert.equal((await llamarDemo(mapa, { metodo: "GET", rota: "/pc/proyecto/resumen", url: "http://127.0.0.1/pc/proyecto/resumen?proyecto=inexistente" })).codigo, 404);
});
