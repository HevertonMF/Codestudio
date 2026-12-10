// Pruebas { todo: "bug: ..." } de la Revisión Muse 7 (seguridad del programa entero)
// para los bugs del Worker (dueño: Claude). Cada test falla hoy y debe pasar
// cuando el bug se corrija. Sin red real y sin llamar a Groq: la clave es falsa
// y las llamadas a fetch se sustituyen por un doble local.
import { test } from "node:test";
import assert from "node:assert/strict";
import crypto from "node:crypto";
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import worker from "../worker.js";
import { D1Falso, entornoFalso, pedir } from "./d1_falso.mjs";

const raiz = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const fuente = fs.readFileSync(path.join(raiz, "worker.js"), "utf8");
const wrangler = fs.readFileSync(path.join(raiz, "wrangler.toml"), "utf8");

// Cuerpo de una función del Worker: desde su declaración hasta el marcador que sigue.
function cuerpo(texto, inicio, fin) {
  const i = texto.indexOf(inicio);
  assert.notEqual(i, -1, `${inicio} no está en worker.js`);
  const f = fin ? texto.indexOf(fin, i + inicio.length) : -1;
  return texto.slice(i, f === -1 ? undefined : f);
}

function nuevoEntorno(t, extra = {}) {
  const db = new D1Falso();
  pedir.entorno = { ...entornoFalso(db), ...extra };
  t.after(() => { pedir.entorno = entornoFalso(); });
  return db;
}

async function registrar(correo = "ana@teste.com", senha = "senha-secreta-123", nome = "Ana") {
  const r = await pedir(worker, "POST", "/api/registro", { cuerpo: { email: correo, contrasena: senha, nombre: nome } });
  assert.equal(r.status, 200, JSON.stringify(r.cuerpo));
  assert.ok(r.cookie, "registro debe devolver la cookie de sesión");
  return r;
}

// Doble local de fetch para Groq: nunca sale a la red. Devuelve una
// respuesta de Groq válida con el contenido dado y anota las llamadas.
function dobleGroq(t, contenido = "resposta real do modelo") {
  const llamadas = [];
  const original = globalThis.fetch;
  globalThis.fetch = async (url) => {
    llamadas.push(String(url));
    return new Response(JSON.stringify({ choices: [{ message: { content: contenido }, finish_reason: "stop" }] }),
      { headers: { "Content-Type": "application/json" } });
  };
  t.after(() => { globalThis.fetch = original; });
  return llamadas;
}

// Corrección elegida: las cabeceras del programa solo valen con sesión válida; sin sesión se ignoran y el pedido va a Groq
// (aquí un doble local, para que la prueba no salga a la red).
test("R7-14: preparar no devuelve el prompt del sistema sin sesión ni secreto del programa", async (t) => {
  nuevoEntorno(t, { GROQ_API_KEY: "falsa" });
  dobleGroq(t);
  for (const ruta of ["/api/entrevistador", "/api/code-publico"]) {
    const r = await pedir(worker, "POST", ruta, {
      cuerpo: { mensajes: [{ role: "user", content: "Olá" }] },
      cabeceras: { "X-Codestudio-Ia": "preparar" },
    });
    assert.ok(!r.cuerpo?.preparado?.mensajes, `${ruta}: el prompt del sistema no debe salir sin probar que el pedido viene del programa`);
    assert.ok(!JSON.stringify(r.cuerpo).includes("entrevistador técnico simulado"), `${ruta}: nada del prompt en la respuesta`);
  }
});

test("R7-14: con sesión válida, preparar sigue devolviendo los mensajes (programa de Linux) sin llamar a Groq", async (t) => {
  nuevoEntorno(t, { GROQ_API_KEY: "falsa" });
  const llamadas = dobleGroq(t);
  const sesion = await registrar();
  const r = await pedir(worker, "POST", "/api/entrevistador", {
    cookie: sesion.cookie,
    cuerpo: { mensajes: [{ role: "user", content: "Olá" }] },
    cabeceras: { "X-Codestudio-Ia": "preparar" },
  });
  assert.equal(r.status, 200, JSON.stringify(r.cuerpo));
  assert.ok(Array.isArray(r.cuerpo?.preparado?.mensajes) && r.cuerpo.preparado.mensajes.length > 0);
  assert.equal(llamadas.length, 0);
});

test("R7-15: Respuesta-Local no inventa la respuesta del modelo", async (t) => {
  nuevoEntorno(t, { GROQ_API_KEY: "falsa" });
  const llamadas = dobleGroq(t);
  const inventada = Buffer.from("resposta inventada pelo cliente", "utf8").toString("base64");
  const r = await pedir(worker, "POST", "/api/entrevistador", {
    cuerpo: { mensajes: [{ role: "user", content: "Olá" }] },
    cabeceras: { "X-Codestudio-Respuesta-Local": inventada },
  });
  assert.notEqual(r.cuerpo?.respuesta, "resposta inventada pelo cliente", "la cabecera local no debe fijar la respuesta del modelo");
  assert.equal(r.cuerpo?.respuesta, "resposta real do modelo", "sin sesión la cabecera se ignora y responde Groq");
  assert.equal(llamadas.length, 1);
});

test("R7-15: con sesión válida, Respuesta-Local sigue valiendo (IA del PC en el programa) y no llama a Groq", async (t) => {
  nuevoEntorno(t, { GROQ_API_KEY: "falsa" });
  const llamadas = dobleGroq(t);
  const sesion = await registrar();
  const local = Buffer.from("resposta do Claude do PC", "utf8").toString("base64");
  const r = await pedir(worker, "POST", "/api/entrevistador", {
    cookie: sesion.cookie,
    cuerpo: { mensajes: [{ role: "user", content: "Olá" }] },
    cabeceras: { "X-Codestudio-Respuesta-Local": local },
  });
  assert.equal(r.cuerpo?.respuesta, "resposta do Claude do PC");
  assert.equal(llamadas.length, 0);
});

// Decisión del dueño: su cuenta es admin directo (web y programa), sin contraseña extra. La única protección es la sesión
// de esa cuenta; la cabecera X-Codestudio-Programa no da nada a nadie.
const cuerpoLinkedin = { archivos: [{ ruta: "app.py", contenido: "print(1)" }], titulo: "Mi app", resumen: "Una app" };

test("R7-16: la cuenta del dueño es admin sin cabecera y sin contraseña", async (t) => {
  nuevoEntorno(t, { ADMIN_EMAIL: "dueno@teste.com" });
  const sesion = await registrar("dueno@teste.com");
  const estado = await pedir(worker, "GET", "/api/admin", { cookie: sesion.cookie });
  assert.equal(estado.status, 200);
  assert.equal(estado.cuerpo?.admin, true);
  const r = await pedir(worker, "POST", "/api/admin/linkedin", { cookie: sesion.cookie, cuerpo: cuerpoLinkedin });
  // pasa el control de admin y solo falla por la clave de Groq (no configurada en la prueba)
  assert.equal(r.status, 503, JSON.stringify(r.cuerpo));
  assert.equal(r.cuerpo?.error, "sin_clave");
});

test("R7-16: otro usuario (con o sin X-Codestudio-Programa) y sin sesión dan 401", async (t) => {
  nuevoEntorno(t, { ADMIN_EMAIL: "dueno@teste.com" });
  await registrar("dueno@teste.com");
  const otro = await registrar("otro@teste.com");
  for (const cabeceras of [{}, { "X-Codestudio-Programa": "1" }]) {
    const r = await pedir(worker, "POST", "/api/admin/linkedin", { cookie: otro.cookie, cabeceras, cuerpo: cuerpoLinkedin });
    assert.equal(r.status, 401, JSON.stringify(r.cuerpo));
    assert.equal(r.cuerpo?.error, "admin");
    assert.equal((await pedir(worker, "GET", "/api/admin", { cookie: otro.cookie, cabeceras })).cuerpo?.admin, false);
  }
  for (const cabeceras of [{}, { "X-Codestudio-Programa": "1" }]) {
    const r = await pedir(worker, "POST", "/api/admin/linkedin", { cabeceras, cuerpo: cuerpoLinkedin });
    assert.equal(r.status, 401, JSON.stringify(r.cuerpo));
    assert.equal(r.cuerpo?.error, "admin");
  }
});

// ADMIN_CLAVE de prueba con la misma forma que genera scripts/clave_admin.py (solo para esta prueba)
function claveAdminDePrueba(contrasena) {
  const sal = crypto.randomBytes(16);
  const hash = crypto.pbkdf2Sync(contrasena, sal, 10000, 32, "sha256");
  return `pbkdf2$10000$${sal.toString("base64")}$${hash.toString("base64")}`;
}

test("R7-16: con la contraseña de admin, la cookie (30 días, HttpOnly/Secure/SameSite=Strict) abre las rutas de admin", async (t) => {
  nuevoEntorno(t, { ADMIN_EMAIL: "dueno@teste.com", ADMIN_USUARIO: "heverton", ADMIN_CLAVE: claveAdminDePrueba("contrasena-de-prueba") });
  const sesion = await registrar("dueno@teste.com");
  const mala = await pedir(worker, "POST", "/api/admin/entrar", { cookie: sesion.cookie, cuerpo: { usuario: "heverton", contrasena: "otra" } });
  assert.equal(mala.status, 401);
  const entrar = await pedir(worker, "POST", "/api/admin/entrar", { cookie: sesion.cookie, cuerpo: { usuario: "heverton", contrasena: "contrasena-de-prueba" } });
  assert.equal(entrar.status, 200, JSON.stringify(entrar.cuerpo));
  const c = entrar.setCookie;
  assert.match(c, /^admin=\d+\.[A-Za-z0-9_-]+;/);
  assert.match(c, /Max-Age=2592000/);
  for (const atributo of ["HttpOnly", "Secure", "SameSite=Strict", "Path=/"]) assert.ok(c.includes(atributo), `falta ${atributo}`);
  const cookieAdmin = c.split(";")[0];
  const r = await pedir(worker, "POST", "/api/admin/linkedin", {
    cookie: `${sesion.cookie}; ${cookieAdmin}`,
    cuerpo: { archivos: [{ ruta: "app.py", contenido: "print(1)" }], titulo: "Mi app", resumen: "Una app" },
  });
  // pasa el control de admin y solo falla por la clave de Groq (no configurada en la prueba)
  assert.equal(r.status, 503, JSON.stringify(r.cuerpo));
  assert.equal(r.cuerpo?.error, "sin_clave");
});

// Corrección elegida (con el usuario): el entrevistador y el code-publico siguen públicos, pero con un tope diario de
// llamadas a Groq para todo el sitio (GROQ_TETO_DIARIO, contador en D1) y límites por IP más estrictos.
// CAPTCHA y verificación de correo en el registro quedan como seguimiento.

// D1 falso con la tabla uso_groq (upsert con RETURNING, como en worker.js)
class D1ConUso extends D1Falso {
  constructor() { super(); this.uso_groq = new Map(); }
  prepare(sql) {
    const s = String(sql).replace(/\s+/g, " ").trim().toLowerCase();
    if (s.startsWith("insert into uso_groq")) {
      assert.ok(s.includes("on conflict(dia) do update set llamadas = llamadas + 1 returning llamadas"), s);
      return { bind: (dia) => ({ first: async () => { const n = (this.uso_groq.get(dia) ?? 0) + 1; this.uso_groq.set(dia, n); return { llamadas: n }; } }) };
    }
    return super.prepare(sql);
  }
}
const mensaje = { mensajes: [{ role: "user", content: "Olá" }] };

test("R7-17: tope diario global de Groq: al pasarlo, 429 teto_diario sin llamar a Groq (entrevistador y code-publico)", async (t) => {
  const db = new D1ConUso();
  pedir.entorno = { ...entornoFalso(db), GROQ_API_KEY: "falsa", GROQ_TETO_DIARIO: "3" };
  t.after(() => { pedir.entorno = entornoFalso(); });
  const llamadas = dobleGroq(t);
  for (let i = 0; i < 2; i++) assert.equal((await pedir(worker, "POST", "/api/entrevistador", { cuerpo: mensaje })).status, 200);
  assert.equal((await pedir(worker, "POST", "/api/code-publico", { cuerpo: mensaje })).status, 200);
  for (const ruta of ["/api/entrevistador", "/api/code-publico"]) {
    const r = await pedir(worker, "POST", ruta, { cuerpo: mensaje });
    assert.equal(r.status, 429, JSON.stringify(r.cuerpo));
    assert.deepEqual(r.cuerpo, { error: "teto_diario" });
  }
  assert.equal(llamadas.length, 3, "solo las llamadas dentro del tope llegan a Groq");
  assert.equal(db.uso_groq.get(new Date().toISOString().slice(0, 10)), 5, "contador por día UTC");
});

test("R7-17: el tope cuenta también las rutas con sesión, y la respuesta local del programa no gasta tope", async (t) => {
  const db = new D1ConUso();
  pedir.entorno = { ...entornoFalso(db), GROQ_API_KEY: "falsa", GROQ_TETO_DIARIO: "1" };
  t.after(() => { pedir.entorno = entornoFalso(); });
  const llamadas = dobleGroq(t);
  const sesion = await registrar();
  const local = Buffer.from("resposta local", "utf8").toString("base64");
  const r1 = await pedir(worker, "POST", "/api/entrevistador", { cookie: sesion.cookie, cuerpo: mensaje, cabeceras: { "X-Codestudio-Respuesta-Local": local } });
  assert.equal(r1.cuerpo?.respuesta, "resposta local");
  assert.equal(db.uso_groq.size, 0, "la respuesta local no toca el contador");
  assert.equal((await pedir(worker, "POST", "/api/entrevistador", { cookie: sesion.cookie, cuerpo: mensaje })).status, 200);
  const r3 = await pedir(worker, "POST", "/api/entrevistador", { cookie: sesion.cookie, cuerpo: mensaje });
  assert.deepEqual([r3.status, r3.cuerpo], [429, { error: "teto_diario" }]);
  assert.equal(llamadas.length, 1);
});

test("R7-17: si el contador falla (tabla sin crear), corta con 503 y no llama a Groq", async (t) => {
  nuevoEntorno(t, { GROQ_API_KEY: "falsa", GROQ_TETO_DIARIO: "2000" });   // D1Falso lanza en SQL desconocido, como una tabla que no existe
  const llamadas = dobleGroq(t);
  const r = await pedir(worker, "POST", "/api/entrevistador", { cuerpo: mensaje });
  assert.deepEqual([r.status, r.cuerpo], [503, { error: "contador" }]);
  assert.equal(llamadas.length, 0);
});

test("R7-17: wrangler.toml configura el tope y límites por IP más estrictos en las rutas públicas", () => {
  assert.match(wrangler, /^GROQ_TETO_DIARIO\s*=\s*"\d+"/m);
  const limite = (nombre) => Number(new RegExp(`name = "${nombre}"[\\s\\S]*?limit = (\\d+)`).exec(wrangler)?.[1]);
  assert.ok(limite("LIMITE") <= 8, "entrevistador: como máximo 8 por minuto por IP");
  assert.ok(limite("LIMITE_PUBLICO") <= 3, "code-publico: como máximo 3 por minuto por IP");
  assert.ok(cuerpo(fuente, "async function codePublico(", "\n}\n").includes('"LIMITE_PUBLICO"'), "codePublico usa LIMITE_PUBLICO");
  assert.ok(fs.existsSync(path.join(raiz, "migrations", "0008_uso_groq.sql")), "migración de la tabla uso_groq");
});

test("R7-18: GET /api/medios/:id no sirve el archivo sin sesión", async (t) => {
  const db = new D1ConMedio();
  const id = "a".repeat(32);
  db.medios.push({ id, usuario_id: 1, mime: "image/png", tamano: 4, partes: 1, completo: 1, creado_en: 0 });
  db.medios_partes.push({ medio_id: id, n: 0, datos: new Uint8Array([137, 80, 78, 71]) });
  pedir.entorno = entornoFalso(db);
  t.after(() => { pedir.entorno = entornoFalso(); });
  const r = await pedir(worker, "GET", `/api/medios/${id}`);
  assert.notEqual(r.status, 200, "el archivo no debe servirse sin sesión");
  assert.deepEqual([r.status, r.cuerpo], [401, { error: "sesion" }]);
});

test("R7-18: el dueño ve su archivo con la sesión; otro usuario recibe 404", async (t) => {
  const db = new D1ConMedio();
  pedir.entorno = entornoFalso(db);
  t.after(() => { pedir.entorno = entornoFalso(); });
  const ana = await registrar("ana@teste.com");
  const bruno = await registrar("bruno@teste.com");
  const id = "b".repeat(32);
  db.medios.push({ id, usuario_id: 1, mime: "image/png", tamano: 4, partes: 1, completo: 1, creado_en: 0 });
  db.medios_partes.push({ medio_id: id, n: 0, datos: new Uint8Array([137, 80, 78, 71]) });
  const suya = await pedir(worker, "GET", `/api/medios/${id}`, { cookie: ana.cookie });
  assert.equal(suya.status, 200);
  assert.equal(suya.texto.length, 4);
  const ajena = await pedir(worker, "GET", `/api/medios/${id}`, { cookie: bruno.cookie });
  assert.equal(ajena.status, 404, "un medio de otro usuario no se sirve");
});

// D1 falso con un medio completo, para probar que servirMedio exige sesión.
// Solo añade las dos consultas que usa servirMedio; el resto lo hace D1Falso.
class D1ConMedio extends D1Falso {
  prepare(sql) {
    const s = String(sql).replace(/\s+/g, " ").trim().toLowerCase();
    if (s.startsWith("select mime, tamano, partes from medios where id = ? and usuario_id = ?")) {
      return { bind: (id, usuarioId) => ({ first: async () => this.medios.find((m) => m.id === id && m.usuario_id === usuarioId && m.completo === 1) ?? null }) };
    }
    if (s.startsWith("select datos from medios_partes where medio_id")) {
      return {
        bind: (id, n) => ({
          first: async () => {
            const f = this.medios_partes.find((p) => p.medio_id === id && p.n === n);
            return f ? { datos: f.datos } : null;
          },
        }),
      };
    }
    return super.prepare(sql);
  }
}

test("R7-19: sin el binding LIMITE, el entrevistador falla cerrado (no responde 200)", async (t) => {
  // Sin ENTORNO = "pruebas", como en producción: la falta del limitador niega el pedido.
  nuevoEntorno(t, { GROQ_API_KEY: "falsa", ENTORNO: undefined });
  const llamadas = dobleGroq(t);
  const errores = [];
  t.mock.method(console, "error", (...a) => { errores.push(a.join(" ")); });
  const r = await pedir(worker, "POST", "/api/entrevistador", {
    cuerpo: { mensajes: [{ role: "user", content: "Olá" }] },
  });
  assert.notEqual(r.status, 200, "sin limitador configurado el pedido no debe llegar a Groq");
  assert.deepEqual([r.status, r.cuerpo], [429, { error: "limite" }]);
  assert.equal(llamadas.length, 0);
  assert.ok(errores.some((e) => e.includes("LIMITE")), "registra el error del limitador que falta");
});

test("R7-19: con ENTORNO = \"pruebas\" se acepta la falta de limitadores; un limitador que niega da 429", async (t) => {
  nuevoEntorno(t, { GROQ_API_KEY: "falsa" });
  dobleGroq(t);
  const ok = await pedir(worker, "POST", "/api/entrevistador", { cuerpo: { mensajes: [{ role: "user", content: "Olá" }] } });
  assert.equal(ok.status, 200);
  pedir.entorno.LIMITE = { limit: async () => ({ success: false }) };
  const no = await pedir(worker, "POST", "/api/entrevistador", { cuerpo: { mensajes: [{ role: "user", content: "Olá" }] } });
  assert.deepEqual([no.status, no.cuerpo], [429, { error: "limite" }]);
});

test("R7-20: el registro no revela si un email ya tiene cuenta", { skip: "riesgo aceptado: ver TAREFAS-revisao7.md R7-20" }, async (t) => {
  nuevoEntorno(t);
  await registrar();
  const segunda = await pedir(worker, "POST", "/api/registro", {
    cuerpo: { email: "ana@teste.com", contrasena: "outra-senha-123", nombre: "Ana" },
  });
  assert.notEqual(segunda.cuerpo?.error, "email_en_uso", "el registro no debe confirmar que el email existe");
});

test("R7-21: un progreso muy anidado no da 500 por desbordar la pila", async (t) => {
  nuevoEntorno(t);
  const sesion = await registrar();
  const primero = await pedir(worker, "PUT", "/api/progreso", {
    cookie: sesion.cookie,
    cuerpo: { progreso: { problemas: { fizzbuzz: { resuelto: true, intentos: 1, codigo: "" } } } },
  });
  assert.equal(primero.status, 200, JSON.stringify(primero.cuerpo));
  // El cuerpo se arma como texto para no desbordar la pila del propio test al serializarlo.
  const anidado = '{"a":'.repeat(5000) + "{}" + "}".repeat(5000);
  const profundo = await pedir(worker, "PUT", "/api/progreso", {
    cookie: sesion.cookie,
    cuerpo: `{"progreso":${anidado}}`,
  });
  assert.notEqual(profundo.status, 500, "la profundidad debe limitarse con 400, no con 500");
  assert.deepEqual([profundo.status, profundo.cuerpo], [400, { error: "profundo", maximo: 64 }]);
  // 64 niveles pasan; 65 no. Las llaves dentro de cadenas no cuentan.
  const niveles = (n) => '{"a":'.repeat(n - 1) + "{}" + "}".repeat(n - 1);   // n niveles; {"progreso":…} suma uno
  const justo = await pedir(worker, "PUT", "/api/progreso", { cookie: sesion.cookie, cuerpo: `{"progreso":${niveles(63)}}` });
  assert.equal(justo.status, 200, JSON.stringify(justo.cuerpo));
  const pasa = await pedir(worker, "PUT", "/api/progreso", { cookie: sesion.cookie, cuerpo: `{"progreso":${niveles(64)}}` });
  assert.equal(pasa.status, 400);
  const enCadena = await pedir(worker, "PUT", "/api/progreso", {
    cookie: sesion.cookie,
    cuerpo: { progreso: { problemas: { fizzbuzz: { resuelto: true, intentos: 1, codigo: "[".repeat(500) + '\\"{{' } } } },
  });
  assert.equal(enCadena.status, 200, JSON.stringify(enCadena.cuerpo));
});

test("R7-22: el límite de entrar como admin no usa una clave global compartida", async (t) => {
  const c = cuerpo(fuente, "async function adminEntrar(", "async function adminSalir");
  assert.ok(!/limitar\(entorno,\s*"LIMITE_EMAIL",\s*"admin"\)/.test(c),
    "la clave del limitador de admin debe incluir la IP, no ser la cadena literal \"admin\"");
  const claves = [];
  nuevoEntorno(t, { LIMITE_EMAIL: { limit: async ({ key }) => { claves.push(key); return { success: true }; } } });
  await pedir(worker, "POST", "/api/admin/entrar", { cuerpo: { usuario: "x", contrasena: "y" }, cabeceras: { "CF-Connecting-IP": "203.0.113.7" } });
  await pedir(worker, "POST", "/api/admin/entrar", { cuerpo: { usuario: "x", contrasena: "y" }, cabeceras: { "CF-Connecting-IP": "198.51.100.9" } });
  assert.deepEqual(claves, ["admin:203.0.113.7", "admin:198.51.100.9"], "un cubo por IP");
});

test("R7-23: guardarProgreso aplica un límite por usuario como las demás rutas de escritura", () => {
  const c = cuerpo(fuente, "async function guardarProgreso(", "function normalizarEjercicio(");
  assert.ok(/limitar\w*\(/.test(c), "guardarProgreso debe llamar a limitar() (o limitarEscritura) antes de escribir");
});

test("R7-23: progreso, ejercicios y medios usan LIMITE_ESCRITURA por usuario; los pedazos, LIMITE_PEDAZOS; leer no cuenta", async (t) => {
  const cubos = [];
  const limitador = (nombre, deja = true) => ({ limit: async ({ key }) => { cubos.push(`${nombre} ${key}`); return { success: deja }; } });
  const db = nuevoEntorno(t, { LIMITE_ESCRITURA: limitador("escritura"), LIMITE_PEDAZOS: limitador("pedazos") });
  const sesion = await registrar();
  const cookie = sesion.cookie;
  assert.equal((await pedir(worker, "PUT", "/api/progreso", { cookie, cuerpo: { progreso: { quiz: { respondidas: 1 } } } })).status, 200);
  const nuevo = await pedir(worker, "POST", "/api/ejercicios", { cookie, cuerpo: { titulo: "Uno", archivos: [] } });
  assert.equal(nuevo.status, 201, JSON.stringify(nuevo.cuerpo));
  assert.equal((await pedir(worker, "GET", "/api/ejercicios", { cookie })).status, 200);
  const medio = await pedir(worker, "POST", "/api/medios", { cookie, cuerpo: { mime: "image/png", tamano: 4 } });
  assert.equal(medio.status, 201, JSON.stringify(medio.cuerpo));
  assert.deepEqual(cubos, ["escritura u:1", "escritura u:1", "escritura u:1"], "GET no cuenta; cada escritura cuenta una vez");
  // un pedazo cuenta en su propio cubo
  await pedir(worker, "PUT", `/api/medios/${medio.cuerpo.id}/0`, { cookie, cuerpo: "abcd" });
  assert.equal(cubos.at(-1), "pedazos u:1");
  // con el cubo lleno, la escritura da 429 y no toca D1
  pedir.entorno.LIMITE_ESCRITURA = limitador("escritura", false);
  const antes = JSON.stringify(db.progreso);
  const lleno = await pedir(worker, "PUT", "/api/progreso", { cookie, cuerpo: { progreso: { quiz: { respondidas: 9 } } } });
  assert.deepEqual([lleno.status, lleno.cuerpo], [429, { error: "limite" }]);
  assert.equal(JSON.stringify(db.progreso), antes);
  assert.equal((await pedir(worker, "PUT", "/api/ejercicios/1", { cookie, cuerpo: { titulo: "Dos", archivos: [] } })).status, 429);
});

test("R7-23: wrangler.toml declara LIMITE_ESCRITURA y LIMITE_PEDAZOS con límites generosos", () => {
  const bloque = (nombre) => new RegExp(`name = "${nombre}"\\s*namespace_id = "(\\d+)"[\\s\\S]*?limit = (\\d+)\\s*period = (\\d+)`).exec(wrangler);
  const e = bloque("LIMITE_ESCRITURA"), p = bloque("LIMITE_PEDAZOS");
  assert.ok(e && p, "faltan los bloques [[ratelimits]]");
  assert.ok(Number(e[2]) >= 60 && e[3] === "60", "escritura: al menos 60 por minuto");
  assert.ok(Number(p[2]) >= 600 && p[3] === "60", "pedazos: al menos 600 por minuto (10 MB/s)");
  const ids = [...wrangler.matchAll(/namespace_id = "(\d+)"/g)].map((m) => m[1]);
  assert.equal(new Set(ids).size, ids.length, "cada limitador con su namespace_id");
});
