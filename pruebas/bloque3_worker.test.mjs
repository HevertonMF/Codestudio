// Bloque 3 (WEB-01, WEB-03, WEB-05, WEB-06 y WEB-07): protecciones del Worker.
// Sin red ni Groq real: fetch se sustituye por un doble local cuando hace falta.
import { test } from "node:test";
import assert from "node:assert/strict";
import crypto from "node:crypto";
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import worker from "../worker.js";
import { D1Falso, entornoFalso, pedir } from "./d1_falso.mjs";

const raiz = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
function nuevoEntorno(t, extra = {}) {
  const db = new D1Falso();
  pedir.entorno = { ...entornoFalso(db), ...extra };
  t.after(() => { pedir.entorno = entornoFalso(); });
  return db;
}
async function registrar(correo = "ana@teste.com", senha = "senha-secreta-123") {
  const r = await pedir(worker, "POST", "/api/registro", { cuerpo: { email: correo, contrasena: senha, nombre: "Ana" } });
  assert.equal(r.status, 200, JSON.stringify(r.cuerpo));
  return r;
}
function dobleGroq(t, responder) {
  const llamadas = [];
  const original = globalThis.fetch;
  globalThis.fetch = async (url, init) => {
    llamadas.push({ url: String(url), cuerpo: JSON.parse(init.body) });
    const estado = responder ? responder(llamadas.length, llamadas.at(-1).cuerpo) : 200;
    return new Response(JSON.stringify(estado === 200
      ? { choices: [{ message: { content: "respuesta" }, finish_reason: "stop" }] }
      : { error: { message: "parámetro" } }), { status: estado, headers: { "Content-Type": "application/json" } });
  };
  t.after(() => { globalThis.fetch = original; });
  return llamadas;
}
const mensaje = { mensajes: [{ role: "user", content: "Olá" }] };

test("WEB-01: listas con paginación compatible y limitador de lectura antes de D1", async (t) => {
  nuevoEntorno(t);
  const { cookie } = await registrar();
  for (const titulo of ["Uno", "Dos", "Tres"])
    assert.equal((await pedir(worker, "POST", "/api/ejercicios", { cookie, cuerpo: { titulo, archivos: [] } })).status, 201);
  const pagina = await pedir(worker, "GET", "/api/ejercicios?limite=2", { cookie });
  assert.equal(pagina.cuerpo.ejercicios.length, 2);
  assert.deepEqual(pagina.cuerpo.paginacion, { limite: 2, desplazamiento: 0, devueltos: 2, hay_mas: true });
  const resto = await pedir(worker, "GET", "/api/ejercicios?limite=2&desplazamiento=2", { cookie });
  assert.equal(resto.cuerpo.ejercicios.length, 1);
  const completo = await pedir(worker, "GET", "/api/ejercicios?completo=1&limite=1", { cookie });
  assert.equal(completo.cuerpo.ejercicios.length, 1);
  assert.ok(Array.isArray(completo.cuerpo.ejercicios[0].archivos), "completo conserva el formato de exportación");
  const slugs = await pedir(worker, "GET", "/api/ejercicios?slugs=1&limite=2", { cookie });
  assert.equal(slugs.cuerpo.ejercicios.length, 2);
  // sin «limite» (como piden la pantalla Proyectos, la importación y «Exportar tudo») vuelve la lista entera
  for (const ruta of ["/api/ejercicios", "/api/ejercicios?completo=1", "/api/ejercicios?slugs=1"]) {
    const todo = await pedir(worker, "GET", ruta, { cookie });
    assert.equal(todo.cuerpo.ejercicios.length, 3, ruta + " sin limite devuelve todo");
    assert.equal(todo.cuerpo.paginacion.hay_mas, false, ruta);
  }
  const claves = [];
  pedir.entorno.LIMITE_LECTURA = { limit: async ({ key }) => { claves.push(key); return { success: false }; } };
  assert.equal((await pedir(worker, "GET", "/api/ejercicios", { cookie })).status, 429);
  assert.deepEqual(claves, ["lista:u:1"]);
});

test("WEB-01: buscar-proyectos limita antes de cargar el catálogo", async (t) => {
  nuevoEntorno(t, { GROQ_API_KEY: "clave-falsa" });
  const { cookie } = await registrar();
  const claves = [];
  pedir.entorno.LIMITE_LECTURA = { limit: async ({ key }) => { claves.push(key); return { success: false }; } };
  const r = await pedir(worker, "POST", "/api/buscar-proyectos", { cookie, cuerpo: { pregunta: "base de datos" } });
  assert.deepEqual([r.status, r.cuerpo], [429, { error: "limite" }]);
  assert.deepEqual(claves, ["catalogo:u:1"]);
});

test("WEB-03: contador por modelo y reserva para sesión", async (t) => {
  const db = nuevoEntorno(t, { GROQ_API_KEY: "clave-falsa", GROQ_TETO_DIARIO: "2", GROQ_RESERVA_SESION: "1" });
  const llamadas = dobleGroq(t);
  assert.equal((await pedir(worker, "POST", "/api/entrevistador", { cuerpo: mensaje })).status, 200);
  const publico = await pedir(worker, "POST", "/api/entrevistador", { cuerpo: mensaje });
  assert.deepEqual([publico.status, publico.cuerpo], [429, { error: "teto_diario" }], "el público no usa la reserva");
  const { cookie } = await registrar();
  assert.equal((await pedir(worker, "POST", "/api/entrevistador", { cookie, cuerpo: mensaje })).status, 200, "la sesión sí usa la reserva");
  assert.equal((await pedir(worker, "POST", "/api/entrevistador", { cookie, cuerpo: mensaje })).status, 429);
  // Otro modelo tiene su propio contador: completar (rápido) todavía pasa.
  const completar = await pedir(worker, "POST", "/api/completar", { cookie, cuerpo: { prefijo: "def suma(a, b):\n    ", sufijo: "", lenguaje: "python" } });
  assert.equal(completar.status, 200, JSON.stringify(completar.cuerpo));
  assert.equal(llamadas.length, 3);
  assert.deepEqual(db.uso_groq_modelo.map(({ modelo, llamadas: n, publicas }) => ({ modelo, n, publicas })), [
    { modelo: "openai/gpt-oss-120b", n: 2, publicas: 1 },
    { modelo: "openai/gpt-oss-20b", n: 1, publicas: 0 },
  ]);
});

test("WEB-03: la repetición tras 400 también cuenta", async (t) => {
  const db = nuevoEntorno(t, { GROQ_API_KEY: "clave-falsa", GROQ_TETO_DIARIO: "2", GROQ_RESERVA_SESION: "0" });
  const llamadas = dobleGroq(t, (n) => n === 1 ? 400 : 200);
  const { cookie } = await registrar();
  const r = await pedir(worker, "POST", "/api/completar", { cookie, cuerpo: { prefijo: "print(", sufijo: ")", lenguaje: "python" } });
  assert.equal(r.status, 200, JSON.stringify(r.cuerpo));
  assert.equal(llamadas.length, 2);
  assert.equal(db.uso_groq_modelo[0].llamadas, 2, "los dos intentos reales cuentan");
});

test("WEB-03: en producción, tope ausente o inválido corta sin llamar a Groq", async (t) => {
  nuevoEntorno(t, { GROQ_API_KEY: "clave-falsa", LIMITE: { limit: async () => ({ success: true }) } });
  delete pedir.entorno.ENTORNO;
  const llamadas = dobleGroq(t);
  const sinTope = await pedir(worker, "POST", "/api/entrevistador", { cuerpo: mensaje });
  assert.deepEqual([sinTope.status, sinTope.cuerpo], [503, { error: "contador" }]);
  pedir.entorno.GROQ_TETO_DIARIO = "10";
  pedir.entorno.GROQ_RESERVA_SESION = "10";
  const reservaMala = await pedir(worker, "POST", "/api/entrevistador", { cuerpo: mensaje });
  assert.deepEqual([reservaMala.status, reservaMala.cuerpo], [503, { error: "contador" }]);
  assert.equal(llamadas.length, 0);
});

test("WEB-05/WEB-06: medio privado revalidable con Range y cabeceras; salir limpia la caché", async (t) => {
  const db = nuevoEntorno(t);
  const { cookie } = await registrar();
  const id = "a".repeat(32);
  db.medios.push({ id, usuario_id: 1, mime: "video/mp4", tamano: 4, partes: 1, completo: 1, creado_en: 0 });
  db.medios_partes.push({ medio_id: id, n: 0, datos: new Uint8Array([1, 2, 3, 4]) });
  const r = await pedir(worker, "GET", `/api/medios/${id}`, { cookie, cabeceras: { Range: "bytes=1-2" } });
  assert.equal(r.status, 206);
  assert.equal(r.cabeceras.get("cache-control"), "private, no-cache");
  assert.equal(r.cabeceras.get("content-range"), "bytes 1-2/4");
  assert.equal(r.cabeceras.get("x-content-type-options"), "nosniff");
  assert.equal(r.cabeceras.get("x-frame-options"), "DENY");
  const fuera = await pedir(worker, "POST", "/api/salir", { cookie });
  assert.equal(fuera.cabeceras.get("clear-site-data"), '"cache"');
});

test("WEB-06: API y _headers llevan las cabeceras sin quitar COOP/COEP", async (t) => {
  nuevoEntorno(t);
  const r = await pedir(worker, "GET", "/api/yo");
  for (const [nombre, valor] of [["x-content-type-options", "nosniff"], ["referrer-policy", "strict-origin-when-cross-origin"], ["x-frame-options", "DENY"]])
    assert.equal(r.cabeceras.get(nombre), valor);
  assert.match(r.cabeceras.get("permissions-policy"), /microphone=\(self\)/);
  assert.match(r.cabeceras.get("content-security-policy-report-only"), /frame-ancestors 'none'/);
  const headers = fs.readFileSync(path.join(raiz, "web/_headers"), "utf8");
  for (const texto of ["Cross-Origin-Opener-Policy: same-origin", "Cross-Origin-Embedder-Policy: credentialless",
    "X-Content-Type-Options: nosniff", "Referrer-Policy:", "Permissions-Policy:", "X-Frame-Options: DENY",
    "Content-Security-Policy-Report-Only:", "https://cdnjs.cloudflare.com", "https://cdn.jsdelivr.net", "display-capture=(self)"])
    assert.ok(headers.includes(texto), texto);
});

test("WEB-07: fallos por cuenta con espera progresiva; al caducar, el acierto limpia", async (t) => {
  const db = nuevoEntorno(t);
  await registrar();
  for (let i = 0; i < 8; i++)
    assert.equal((await pedir(worker, "POST", "/api/entrar", { cuerpo: { email: "ana@teste.com", contrasena: "senha-errada-123" } })).status, 401);
  const espera = await pedir(worker, "POST", "/api/entrar", { cuerpo: { email: "ana@teste.com", contrasena: "senha-secreta-123" } });
  assert.equal(espera.status, 429);
  assert.ok(espera.cuerpo.reintentar_en > 0 && espera.cuerpo.reintentar_en <= 60);
  db.intentos_acceso[0].bloqueado_hasta = Math.floor(Date.now() / 1000) - 1;
  assert.equal((await pedir(worker, "POST", "/api/entrar", { cuerpo: { email: "ana@teste.com", contrasena: "senha-secreta-123" } })).status, 200);
  assert.equal(db.intentos_acceso.length, 0);
});

function claveAdminDePrueba(contrasena) {
  const sal = crypto.randomBytes(16);
  const hash = crypto.pbkdf2Sync(contrasena, sal, 10000, 32, "sha256");
  return `pbkdf2$10000$${sal.toString("base64")}$${hash.toString("base64")}`;
}

test("WEB-07: admin con espera tras fallos, sesión de 12 h revocable al salir", async (t) => {
  const db = nuevoEntorno(t, { ADMIN_USUARIO: "dueno", ADMIN_CLAVE: claveAdminDePrueba("clave-de-prueba") });
  for (let i = 0; i < 5; i++)
    assert.equal((await pedir(worker, "POST", "/api/admin/entrar", { cuerpo: { usuario: "dueno", contrasena: "mala" } })).status, 401);
  assert.equal((await pedir(worker, "POST", "/api/admin/entrar", { cuerpo: { usuario: "dueno", contrasena: "clave-de-prueba" } })).status, 429);
  db.intentos_acceso[0].bloqueado_hasta = Math.floor(Date.now() / 1000) - 1;
  const entrar = await pedir(worker, "POST", "/api/admin/entrar", { cuerpo: { usuario: "dueno", contrasena: "clave-de-prueba" } });
  assert.equal(entrar.status, 200, JSON.stringify(entrar.cuerpo));
  assert.match(entrar.setCookie, /Max-Age=43200/);
  const cookieAdmin = entrar.setCookie.split(";")[0];
  assert.equal((await pedir(worker, "GET", "/api/admin", { cookie: cookieAdmin })).cuerpo.admin, true);
  const fuera = await pedir(worker, "POST", "/api/admin/salir", { cookie: cookieAdmin });
  assert.equal(fuera.cabeceras.get("clear-site-data"), '"cache"');
  assert.equal(db.sesiones_admin.length, 0, "salir revoca en el servidor");
  assert.equal((await pedir(worker, "GET", "/api/admin", { cookie: cookieAdmin })).cuerpo.admin, false, "la cookie vieja ya no vale");
});

test("configuración: wrangler y migración 0009 solo añaden protecciones", () => {
  const wrangler = fs.readFileSync(path.join(raiz, "wrangler.toml"), "utf8");
  assert.match(wrangler, /^GROQ_TETO_DIARIO\s*=\s*"1000"/m);
  assert.match(wrangler, /^GROQ_RESERVA_SESION\s*=\s*"200"/m);
  assert.match(wrangler, /name = "LIMITE_LECTURA"[\s\S]*?namespace_id = "1010"[\s\S]*?limit = 60/);
  const migracion = fs.readFileSync(path.join(raiz, "migrations/0009_protecciones_worker.sql"), "utf8");
  for (const tabla of ["uso_groq_modelo", "intentos_acceso", "sesiones_admin"]) assert.ok(migracion.includes(`CREATE TABLE IF NOT EXISTS ${tabla}`));
  assert.doesNotMatch(migracion, /\b(DROP|ALTER|DELETE|UPDATE)\b/i);
});
