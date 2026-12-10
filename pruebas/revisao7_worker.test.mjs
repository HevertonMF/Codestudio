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

test("R7-16: la cabecera X-Codestudio-Programa no sustituye a la contraseña de admin", async (t) => {
  nuevoEntorno(t, { ADMIN_EMAIL: "dueno@teste.com" });
  const sesion = await registrar("dueno@teste.com");
  const r = await pedir(worker, "POST", "/api/admin/linkedin", {
    cookie: sesion.cookie,
    cabeceras: { "X-Codestudio-Programa": "1" },
    cuerpo: { archivos: [{ ruta: "app.py", contenido: "print(1)" }], titulo: "Mi app", resumen: "Una app" },
  });
  assert.equal(r.status, 401, JSON.stringify(r.cuerpo));
  assert.equal(r.cuerpo?.error, "admin");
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

test("R7-18: GET /api/medios/:id no sirve el archivo sin sesión", { todo: "bug: servirMedio devuelve el archivo a cualquiera que conozca el id, sin sesión ni dueño" }, async (t) => {
  const db = new D1ConMedio();
  const id = "a".repeat(32);
  db.medios.push({ id, usuario_id: 1, mime: "image/png", tamano: 4, partes: 1, completo: 1, creado_en: 0 });
  db.medios_partes.push({ medio_id: id, n: 0, datos: new Uint8Array([137, 80, 78, 71]) });
  pedir.entorno = entornoFalso(db);
  t.after(() => { pedir.entorno = entornoFalso(); });
  const r = await pedir(worker, "GET", `/api/medios/${id}`);
  assert.notEqual(r.status, 200, "el archivo no debe servirse sin sesión");
});

// D1 falso con un medio completo, para probar que servirMedio exige sesión.
// Solo añade las dos consultas que usa servirMedio; el resto lo hace D1Falso.
class D1ConMedio extends D1Falso {
  prepare(sql) {
    const s = String(sql).replace(/\s+/g, " ").trim().toLowerCase();
    if (s.startsWith("select mime, tamano, partes from medios where id")) {
      return { bind: (id) => ({ first: async () => this.medios.find((m) => m.id === id && m.completo === 1) ?? null }) };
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

test("R7-19: sin el binding LIMITE, el entrevistador falla cerrado (no responde 200)", { todo: "bug: limitar devuelve true sin el binding y el entrevistador responde 200 sin límite" }, async (t) => {
  nuevoEntorno(t, { GROQ_API_KEY: "falsa" });
  dobleGroq(t);
  const r = await pedir(worker, "POST", "/api/entrevistador", {
    cuerpo: { mensajes: [{ role: "user", content: "Olá" }] },
  });
  assert.notEqual(r.status, 200, "sin limitador configurado el pedido no debe llegar a Groq");
});

test("R7-20: el registro no revela si un email ya tiene cuenta", { todo: "bug: registrar dos veces el mismo email devuelve 409 email_en_uso y enumera cuentas" }, async (t) => {
  nuevoEntorno(t);
  await registrar();
  const segunda = await pedir(worker, "POST", "/api/registro", {
    cuerpo: { email: "ana@teste.com", contrasena: "outra-senha-123", nombre: "Ana" },
  });
  assert.notEqual(segunda.cuerpo?.error, "email_en_uso", "el registro no debe confirmar que el email existe");
});

test("R7-21: un progreso muy anidado no da 500 por desbordar la pila", { todo: "bug: convertirProgresoAntiguo es recursivo y un JSON anidado 5000 niveles da 500" }, async (t) => {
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
});

test("R7-22: el límite de entrar como admin no usa una clave global compartida", { todo: "bug: adminEntrar limita con la clave literal \"admin\", un solo cubo de 5/min para todas las IPs" }, () => {
  const c = cuerpo(fuente, "async function adminEntrar(", "async function adminSalir");
  assert.ok(!/limitar\(entorno,\s*"LIMITE_EMAIL",\s*"admin"\)/.test(c),
    "la clave del limitador de admin debe incluir la IP, no ser la cadena literal \"admin\"");
});

test("R7-23: guardarProgreso aplica un límite por usuario como las demás rutas de escritura", { todo: "bug: guardarProgreso (y ejercicios/medios) no llama a limitar: un usuario logado puede escribir en D1 en bucle" }, () => {
  const c = cuerpo(fuente, "async function guardarProgreso(", "function normalizarEjercicio(");
  assert.ok(c.includes("limitar("), "guardarProgreso debe llamar a limitar() antes de escribir");
});
