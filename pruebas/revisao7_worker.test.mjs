// Pruebas { todo: "bug: ..." } de la Revisión Muse 7 (seguridad del programa entero)
// para los bugs del Worker (dueño: Claude). Cada test falla hoy y debe pasar
// cuando el bug se corrija. Sin red real y sin llamar a Groq: la clave es falsa
// y las llamadas a fetch se sustituyen por un doble local.
import { test } from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import worker from "../worker.js";
import { D1Falso, entornoFalso, pedir } from "./d1_falso.mjs";

const raiz = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const fuente = fs.readFileSync(path.join(raiz, "worker.js"), "utf8");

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

test("R7-14: preparar no devuelve el prompt del sistema sin sesión ni secreto del programa", { todo: "bug: X-Codestudio-Ia: preparar devuelve los mensajes (prompt del sistema) a cualquiera, sin sesión" }, async (t) => {
  nuevoEntorno(t, { GROQ_API_KEY: "falsa" });
  const r = await pedir(worker, "POST", "/api/entrevistador", {
    cuerpo: { mensajes: [{ role: "user", content: "Olá" }] },
    cabeceras: { "X-Codestudio-Ia": "preparar" },
  });
  assert.ok(!r.cuerpo?.preparado?.mensajes, "el prompt del sistema no debe salir sin probar que el pedido viene del programa");
});

test("R7-15: Respuesta-Local no inventa la respuesta del modelo", { todo: "bug: X-Codestudio-Respuesta-Local deja al cliente inventar la respuesta del modelo" }, async (t) => {
  nuevoEntorno(t, { GROQ_API_KEY: "falsa" });
  dobleGroq(t);
  const inventada = Buffer.from("resposta inventada pelo cliente", "utf8").toString("base64");
  const r = await pedir(worker, "POST", "/api/entrevistador", {
    cuerpo: { mensajes: [{ role: "user", content: "Olá" }] },
    cabeceras: { "X-Codestudio-Respuesta-Local": inventada },
  });
  assert.notEqual(r.cuerpo?.respuesta, "resposta inventada pelo cliente", "la cabecera local no debe fijar la respuesta del modelo");
});

test("R7-16: la cabecera X-Codestudio-Programa no sustituye a la contraseña de admin", { todo: "bug: esAdmin acepta la sesión de la cuenta del dueño + la cabecera forjable, sin la contraseña de admin" }, async (t) => {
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

test("R7-17: el entrevistador exige sesión antes de gastar la clave de Groq", { todo: "bug: /api/entrevistador es público (sin sesión) y llega a llamar a Groq" }, async (t) => {
  nuevoEntorno(t, { GROQ_API_KEY: "falsa" });
  const llamadas = dobleGroq(t);
  const r = await pedir(worker, "POST", "/api/entrevistador", {
    cuerpo: { mensajes: [{ role: "user", content: "Olá" }] },
  });
  assert.equal(r.status, 401, JSON.stringify(r.cuerpo));
  assert.equal(llamadas.length, 0, "sin sesión no debe llamarse a Groq");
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
