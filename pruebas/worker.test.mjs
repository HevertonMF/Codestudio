// Pruebas de worker.js (Cloudflare Worker): cuentas, sesiones,
// progreso y ejercicios, con un D1 falso en memoria.
// Sin red y sin llamar a Groq: las rutas de IA solo se prueban por
// su camino de error sin clave (503 sin_clave).
import test from "node:test";
import assert from "node:assert/strict";
import worker from "../worker.js";
import { D1Falso, entornoFalso, pedir } from "./d1_falso.mjs";

function nuevoEntorno(t) {
  const db = new D1Falso();
  pedir.entorno = entornoFalso(db);
  t.after(() => { pedir.entorno = entornoFalso(); });
  return db;
}

async function registrar(correo = "ana@teste.com", senha = "senha-secreta-123", nome = "Ana") {
  const r = await pedir(worker, "POST", "/api/registro", { cuerpo: { email: correo, contrasena: senha, nombre: nome } });
  assert.equal(r.status, 200, JSON.stringify(r.cuerpo));
  assert.ok(r.cookie, "registro debe devolver la cookie de sesión");
  return r;
}

test("registro: crea la cuenta, devuelve email/nombre y pone cookie HttpOnly", async (t) => {
  nuevoEntorno(t);
  const r = await registrar();
  assert.equal(r.cuerpo.email, "ana@teste.com");
  assert.equal(r.cuerpo.nombre, "Ana");
  assert.equal(r.cuerpo.progreso, null);
  assert.match(r.setCookie, /HttpOnly/);
  assert.match(r.setCookie, /SameSite=Lax/);
  assert.match(r.setCookie, /Max-Age=2592000/);
  // La contraseña nunca se devuelve ni se guarda en claro en el D1 falso.
  assert.ok(!JSON.stringify(r.cuerpo).includes("senha-secreta"));
});

test("registro: email duplicado -> 409, email inválido -> 400, senha curta -> 400", async (t) => {
  nuevoEntorno(t);
  await registrar();
  const dup = await pedir(worker, "POST", "/api/registro", { cuerpo: { email: "ana@teste.com", contrasena: "outra-senha-123" } });
  assert.equal(dup.status, 409);
  assert.equal(dup.cuerpo.error, "email_en_uso");
  assert.equal((await pedir(worker, "POST", "/api/registro", { cuerpo: { email: "sem-arroba", contrasena: "senha-secreta-123" } })).cuerpo.error, "email_invalido");
  assert.equal((await pedir(worker, "POST", "/api/registro", { cuerpo: { email: "b@teste.com", contrasena: "curta" } })).cuerpo.error, "contrasena_corta");
  // Email con mayúsculas se normaliza a minúsculas.
  const mai = await pedir(worker, "POST", "/api/registro", { cuerpo: { email: "Beto@Teste.COM", contrasena: "senha-secreta-123", nombre: "Beto" } });
  assert.equal(mai.cuerpo.email, "beto@teste.com");
});

test("registro: JSON inválido -> 400, cuerpo demasiado grande -> 413", async (t) => {
  nuevoEntorno(t);
  const malo = await pedir(worker, "POST", "/api/registro", { cuerpo: "{no es json" });
  assert.equal(malo.status, 400);
  assert.equal(malo.cuerpo.error, "json");
  const grande = await pedir(worker, "POST", "/api/registro", { cuerpo: { email: "x@teste.com", contrasena: "a".repeat(3000) } });
  assert.equal(grande.status, 413);
});

test("entrar: senha certa entra, senha errada -> 401, email inexistente -> 401 (sin revelar si existe)", async (t) => {
  nuevoEntorno(t);
  await registrar();
  const ok = await pedir(worker, "POST", "/api/entrar", { cuerpo: { email: "ana@teste.com", contrasena: "senha-secreta-123" } });
  assert.equal(ok.status, 200);
  assert.equal(ok.cuerpo.email, "ana@teste.com");
  assert.ok(ok.cookie);
  const mal = await pedir(worker, "POST", "/api/entrar", { cuerpo: { email: "ana@teste.com", contrasena: "senha-errada-123" } });
  assert.equal(mal.status, 401);
  assert.equal(mal.cuerpo.error, "credenciales");
  const ausente = await pedir(worker, "POST", "/api/entrar", { cuerpo: { email: "ninguem@teste.com", contrasena: "senha-secreta-123" } });
  assert.equal(ausente.status, 401);
  assert.equal(ausente.cuerpo.error, "credenciales");
});

test("yo: con sesión devuelve la cuenta; sin sesión devuelve email null; cookie ajena no vale", async (t) => {
  nuevoEntorno(t);
  const { cookie } = await registrar();
  const yo = await pedir(worker, "GET", "/api/yo", { cookie });
  assert.equal(yo.status, 200);
  assert.equal(yo.cuerpo.email, "ana@teste.com");
  assert.equal(yo.cuerpo.nombre, "Ana");
  const sin = await pedir(worker, "GET", "/api/yo", {});
  assert.equal(sin.cuerpo.email, null);
  const ajena = await pedir(worker, "GET", "/api/yo", { cookie: "sesion=token-inventado-que-no-existe" });
  assert.equal(ajena.cuerpo.email, null);
});

test("salir: borra la sesión; después /api/yo ya no conoce a nadie", async (t) => {
  nuevoEntorno(t);
  const { cookie } = await registrar();
  const fuera = await pedir(worker, "POST", "/api/salir", { cookie });
  assert.equal(fuera.status, 200);
  assert.equal(fuera.cuerpo.ok, true);
  assert.match(fuera.setCookie, /Max-Age=0/);
  const yo = await pedir(worker, "GET", "/api/yo", { cookie });
  assert.equal(yo.cuerpo.email, null);
});

test("progreso: sin sesión -> 401; guardar y leer combina sin perder nada", async (t) => {
  nuevoEntorno(t);
  const sin = await pedir(worker, "PUT", "/api/progreso", { cuerpo: { progreso: { problemas: {} } } });
  assert.equal(sin.status, 401);
  const { cookie } = await registrar();
  const p1 = { problemas: { fizzbuzz: { resuelto: true, intentos: 2, codigo: "def fizzbuzz(): pass" } }, quiz: { respondidas: 3, aciertos: 2 } };
  const g1 = await pedir(worker, "PUT", "/api/progreso", { cookie, cuerpo: { progreso: p1 } });
  assert.equal(g1.status, 200);
  assert.equal(g1.cuerpo.ok, true);
  // Un segundo guardado con otro problema no borra el primero.
  const p2 = { problemas: { fibonacci: { resuelto: false, intentos: 1, codigo: "" } } };
  const g2 = await pedir(worker, "PUT", "/api/progreso", { cookie, cuerpo: { progreso: p2 } });
  assert.equal(g2.cuerpo.progreso.problemas.fizzbuzz.resuelto, true);
  assert.equal(g2.cuerpo.progreso.problemas.fibonacci.intentos, 1);
  const yo = await pedir(worker, "GET", "/api/yo", { cookie });
  assert.equal(yo.cuerpo.progreso.problemas.fizzbuzz.resuelto, true);
});

test("progreso: formato antiguo (claves en portugués) se convierte al leer", async (t) => {
  nuevoEntorno(t);
  const { cookie } = await registrar();
  const antiguo = { problemas: { fizzbuzz: { resolvido: true, tentativas: 1, codigo: "def fizzbuzz(): pass" } } };
  // El primer guardado devuelve el progreso tal como llegó; la
  // conversión se aplica al leer (/api/yo) y al combinar con lo guardado.
  await pedir(worker, "PUT", "/api/progreso", { cookie, cuerpo: { progreso: antiguo } });
  const yo = await pedir(worker, "GET", "/api/yo", { cookie });
  assert.equal(yo.cuerpo.progreso.problemas.fizzbuzz.resuelto, true);
  assert.equal(yo.cuerpo.progreso.problemas.fizzbuzz.intentos, 1);
  // Al guardar de nuevo, la respuesta ya viene convertida.
  const g2 = await pedir(worker, "PUT", "/api/progreso", { cookie, cuerpo: { progreso: { problemas: { fibonacci: { resuelto: false } } } } });
  assert.equal(g2.cuerpo.progreso.problemas.fizzbuzz.resuelto, true);
});

test("progreso: progreso inválido -> 400; sustituir=true reemplaza en vez de combinar", async (t) => {
  nuevoEntorno(t);
  const { cookie } = await registrar();
  await pedir(worker, "PUT", "/api/progreso", { cookie, cuerpo: { progreso: { problemas: { fizzbuzz: { resuelto: true } } } } });
  const malo = await pedir(worker, "PUT", "/api/progreso", { cookie, cuerpo: { progreso: "no es un objeto" } });
  assert.equal(malo.status, 400);
  const rep = await pedir(worker, "PUT", "/api/progreso", { cookie, cuerpo: { progreso: { problemas: {} }, sustituir: true } });
  assert.equal(rep.status, 200);
  assert.deepEqual(rep.cuerpo.progreso.problemas, {});
});

test("ejercicios: sin sesión -> 401; crear, listar, leer, favorito, borrar", async (t) => {
  nuevoEntorno(t);
  const sin = await pedir(worker, "GET", "/api/ejercicios", {});
  assert.equal(sin.status, 401);
  const { cookie } = await registrar();
  const creado = await pedir(worker, "POST", "/api/ejercicios", { cookie, cuerpo: { titulo: "Mi app Flask", lenguajes: ["python"], etiquetas: ["flask"], archivos: [{ ruta: "app.py", lenguaje: "python", contenido: "print(1)" }] } });
  assert.equal(creado.status, 201);
  assert.ok(Number.isSafeInteger(creado.cuerpo.id));
  const id = creado.cuerpo.id;
  const lista = await pedir(worker, "GET", "/api/ejercicios", { cookie });
  assert.equal(lista.cuerpo.ejercicios.length, 1);
  assert.equal(lista.cuerpo.ejercicios[0].titulo, "Mi app Flask");
  const uno = await pedir(worker, "GET", `/api/ejercicios/${id}`, { cookie });
  assert.equal(uno.cuerpo.titulo, "Mi app Flask");
  assert.equal(uno.cuerpo.archivos[0].contenido, "print(1)");
  const fav = await pedir(worker, "PATCH", `/api/ejercicios/${id}`, { cookie, cuerpo: { favorito: true } });
  assert.equal(fav.cuerpo.favorito, true);
  const borrado = await pedir(worker, "DELETE", `/api/ejercicios/${id}`, { cookie });
  assert.equal(borrado.cuerpo.ok, true);
  assert.equal((await pedir(worker, "GET", `/api/ejercicios/${id}`, { cookie })).status, 404);
});

test("ejercicios: un usuario no ve ni toca los del otro", async (t) => {
  const db = nuevoEntorno(t);
  const a = await registrar("ana@teste.com");
  const b = await registrar("beto@teste.com");
  const creado = await pedir(worker, "POST", "/api/ejercicios", { cookie: a.cookie, cuerpo: { titulo: "Solo de Ana", archivos: [] } });
  const id = creado.cuerpo.id;
  assert.equal((await pedir(worker, "GET", `/api/ejercicios/${id}`, { cookie: b.cookie })).status, 404);
  assert.equal((await pedir(worker, "GET", "/api/ejercicios", { cookie: b.cookie })).cuerpo.ejercicios.length, 0);
  assert.equal((await pedir(worker, "DELETE", `/api/ejercicios/${id}`, { cookie: b.cookie })).status, 404);
  assert.equal(db.ejercicios.length, 1);
});

test("ejercicios: sin título -> 400; búsqueda por q; PUT actualiza", async (t) => {
  nuevoEntorno(t);
  const { cookie } = await registrar();
  const sinTitulo = await pedir(worker, "POST", "/api/ejercicios", { cookie, cuerpo: { titulo: "   ", archivos: [] } });
  assert.equal(sinTitulo.status, 400);
  await pedir(worker, "POST", "/api/ejercicios", { cookie, cuerpo: { titulo: "App Flask", etiquetas: ["web"], archivos: [] } });
  await pedir(worker, "POST", "/api/ejercicios", { cookie, cuerpo: { titulo: "Juego Java", etiquetas: ["juego"], archivos: [] } });
  const busca = await pedir(worker, "GET", "/api/ejercicios?q=flask", { cookie });
  assert.equal(busca.cuerpo.ejercicios.length, 1);
  assert.equal(busca.cuerpo.ejercicios[0].titulo, "App Flask");
  const id = busca.cuerpo.ejercicios[0].id;
  const act = await pedir(worker, "PUT", `/api/ejercicios/${id}`, { cookie, cuerpo: { titulo: "App Flask 2", archivos: [] } });
  assert.equal(act.status, 200);
  assert.equal((await pedir(worker, "GET", `/api/ejercicios/${id}`, { cookie })).cuerpo.titulo, "App Flask 2");
});

test("origen: POST desde otro origen -> 403; GET no lo exige", async (t) => {
  nuevoEntorno(t);
  const otro = await pedir(worker, "POST", "/api/registro", { cuerpo: { email: "a@teste.com", contrasena: "senha-secreta-123" }, origen: "https://sitio-malo.test" });
  assert.equal(otro.status, 403);
  assert.equal(otro.cuerpo.error, "origen");
  const yo = await pedir(worker, "GET", "/api/yo", { origen: "https://sitio-malo.test" });
  assert.equal(yo.status, 200);
});

test("ruta desconocida -> 404 manejador; método no permitido en una ruta conocida -> 404", async (t) => {
  nuevoEntorno(t);
  assert.equal((await pedir(worker, "GET", "/api/no-existe", {})).cuerpo.error, "manejador");
  assert.equal((await pedir(worker, "DELETE", "/api/yo", {})).status, 404);
});

test("entrevistador sin clave: 503 sin_clave con o sin sesión (sin llamar a Groq)", async (t) => {
  // El entrevistador es público (no pide sesión: la entrevista se
  // puede hacer sin cuenta); lo primero que mira es la clave.
  nuevoEntorno(t);
  const sin = await pedir(worker, "POST", "/api/entrevistador", { cuerpo: { mensajes: [{ role: "user", content: "hola" }] } });
  assert.equal(sin.status, 503);
  assert.equal(sin.cuerpo.error, "sin_clave");
  const { cookie } = await registrar();
  const r = await pedir(worker, "POST", "/api/entrevistador", { cookie, cuerpo: { tipo: "tecnico", idioma: "pt", mensajes: [{ role: "user", content: "hola" }], contexto: {} } });
  assert.equal(r.status, 503);
  assert.equal(r.cuerpo.error, "sin_clave");
});

test("explicar sin clave: sin sesión -> 401; con sesión -> 503 sin_clave", async (t) => {
  nuevoEntorno(t);
  const { cookie } = await registrar();
  const r = await pedir(worker, "POST", "/api/explicar", { cookie, cuerpo: { titulo: "x", archivos: [{ ruta: "a.py", contenido: "x=1" }] } });
  assert.equal(r.status, 503);
  assert.equal(r.cuerpo.error, "sin_clave");
  const sin = await pedir(worker, "POST", "/api/explicar", { cuerpo: { titulo: "x", archivos: [{ ruta: "a.py", contenido: "x=1" }] } });
  assert.equal(sin.status, 401);
});

test("entrevistador: origen distinto del sitio -> 403 antes de mirar la clave", async (t) => {
  nuevoEntorno(t);
  const { cookie } = await registrar();
  const r = await pedir(worker, "POST", "/api/entrevistador", { cookie, cuerpo: { mensajes: [{ role: "user", content: "hola" }] }, origen: "https://sitio-malo.test" });
  assert.equal(r.status, 403);
  assert.equal(r.cuerpo.error, "origen");
});

test("tope diario de Groq (R7-17): la 1ª llamada pasa y la 2ª da 429", async (t) => {
  // Prueba el contador de uso_groq del D1 falso (INSERT ... ON
  // CONFLICT(dia) DO UPDATE ... RETURNING llamadas) y el tope diario
  // de todo el sitio: con GROQ_TETO_DIARIO=1, la segunda llamada a
  // Groq se corta antes de gastar la clave.
  const db = nuevoEntorno(t);
  db.crearUsoGroq(); // la tabla del contador existe (migración 0008)
  pedir.entorno = { ...entornoFalso(db), GROQ_API_KEY: "falsa", GROQ_TETO_DIARIO: "1" };
  const fetchReal = globalThis.fetch;
  globalThis.fetch = async () => new Response(JSON.stringify({ choices: [{ message: { content: "olá" }, finish_reason: "stop" }] }), { headers: { "Content-Type": "application/json" } });
  t.after(() => { globalThis.fetch = fetchReal; });
  const cuerpo = { mensajes: [{ role: "user", content: "olá" }] };
  const primera = await pedir(worker, "POST", "/api/entrevistador", { cuerpo });
  assert.equal(primera.status, 200, JSON.stringify(primera.cuerpo));
  assert.equal(primera.cuerpo.respuesta, "olá");
  const segunda = await pedir(worker, "POST", "/api/entrevistador", { cuerpo });
  assert.equal(segunda.status, 429);
  assert.equal(segunda.cuerpo.error, "teto_diario");
});
