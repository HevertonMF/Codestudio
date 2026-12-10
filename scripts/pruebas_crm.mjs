// Pruebas del CRM (scripts/crm_local.mjs). Usan un HOME falso: nunca tocan los datos reales.
//   HOME=$(mktemp -d) node scripts/pruebas_crm.mjs
import assert from "node:assert/strict";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { execFileSync } from "node:child_process";
import { fileURLToPath } from "node:url";

if (!os.homedir().startsWith("/tmp/")) { console.error("usa un HOME falso en /tmp"); process.exit(1); }
const { atenderCrm, _pruebas } = await import("./crm_local.mjs");
const AQUI = path.dirname(fileURLToPath(import.meta.url));

async function pedir(grupo, cuerpo) {
  const datos = Buffer.from(JSON.stringify(cuerpo));
  const req = { method: "POST", async *[Symbol.asyncIterator]() { yield datos; } };
  let r;
  await atenderCrm({ req, ruta: `/pc/crm/${grupo}`, responder: (status, body) => { r = { status, body }; } });
  return r;
}
const ok = async (grupo, cuerpo) => { const r = await pedir(grupo, cuerpo); assert.equal(r.status, 200, `${grupo}/${cuerpo.accion}: ${JSON.stringify(r.body)}`); return r.body; };
const CLAVE = "una clave larga de prueba", base = path.join(os.homedir(), ".local/share/codestudio-crm");
let n = 0; const paso = t => console.log(`ok ${++n} - ${t}`);

// cofre
let r = await ok("cofre", { accion: "estado" });
assert.deepEqual([r.creado, r.abierto], [false, false]); paso("estado inicial sin cofre");
assert.equal((await pedir("clientes", { accion: "listar" })).status, 423); paso("sin cofre abierto -> 423 cerrado");
assert.equal((await pedir("cofre", { accion: "crear", clave: "corta" })).body.error, "clave_corta"); paso("clave corta rechazada");
r = await ok("cofre", { accion: "crear", clave: CLAVE });
assert.equal(r.sinRecuperacion, true); assert.match(r.aviso, /No hay recuperación/); assert.equal(r.abierto, true); paso("crear avisa que no hay recuperación");
assert.equal((await pedir("cofre", { accion: "crear", clave: CLAVE })).status, 409); paso("crear dos veces -> 409");
const modo = p => (fs.statSync(p).mode & 0o777).toString(8);
assert.equal(modo(base), "700"); assert.equal(modo(path.join(base, "crm.db")), "600"); assert.equal(modo(path.join(base, "docs")), "700"); paso("carpeta 0700 y crm.db 0600");

// clientes
const cliente = { nombre: "Ana María", apellidos: "Pérez Gómez", documento: { tipo: "pasaporte", numero: "XK1234567" }, nacionalidad: "colombiana",
  nacimiento: "1990-05-17", telefono: "+34 600 111 222", email: "ana@example.com", direccion: "Calle Secreta 12, Madrid", idioma: "es",
  consentimiento: { fecha: "2026-12-10", finalidad: "gestión del expediente de extranjería", version: "1" }, observaciones: "NOTA-SECRETA-OBS" };
const c1 = (await ok("clientes", { accion: "guardar", cliente })).cliente;
assert.match(c1.id, /^[\w-]{16}$/); assert.equal(c1.documento.numero, "XK1234567"); paso("guardar cliente (id aleatorio)");
assert.equal((await pedir("clientes", { accion: "guardar", cliente: { ...cliente, email: "no-es-email" } })).body.campo, "email");
assert.equal((await pedir("clientes", { accion: "guardar", cliente: { ...cliente, nombre: "x".repeat(500) } })).status, 400);
assert.equal((await pedir("clientes", { accion: "guardar", cliente: { ...cliente, documento: { tipo: "carnet", numero: "1" } } })).status, 400); paso("validación de tipos y tamaños");
const c2 = (await ok("clientes", { accion: "guardar", cliente: { nombre: "Jorge", apellidos: "Silva" } })).cliente;
assert.equal((await ok("clientes", { accion: "listar", buscar: "perez" })).clientes.length, 1);
assert.equal((await ok("clientes", { accion: "listar", buscar: "XK123" })).clientes[0].id, c1.id);
assert.equal((await ok("clientes", { accion: "listar", buscar: "600111" })).clientes[0].id, c1.id);
assert.equal((await ok("clientes", { accion: "listar" })).clientes.length, 2); paso("listar y buscar (nombre sin acentos, documento y teléfono)");
assert.equal((await ok("clientes", { accion: "listar" })).clientes[0].telefono, undefined); paso("la lista no trae datos sensibles");
assert.equal((await ok("clientes", { accion: "guardar", cliente: { ...c1, telefono: "+34 699 000 000" } })).cliente.telefono, "+34 699 000 000"); paso("actualizar cliente");
assert.equal((await ok("clientes", { accion: "obtener", id: c1.id })).cliente.direccion, cliente.direccion); paso("obtener descifra");

// procesos, plazos, pagos
const tipos = await ok("procesos", { accion: "tipos" }); assert.ok(tipos.tipos.includes("arraigo sociolaboral"));
const p1 = (await ok("procesos", { accion: "guardar", proceso: { clienteId: c1.id, tipo: "arraigo social", estado: "documentación", expediente: "EXP-SECRETO-99",
  oficina: "Oficina de Extranjería de Madrid", fechas: { inicio: "2026-12-01" }, honorarios: 45000, notas: "NOTA-SECRETA-PROC" } })).proceso;
assert.equal((await pedir("procesos", { accion: "guardar", proceso: { clienteId: c1.id, tipo: "inventado", estado: "consulta" } })).status, 400);
const p1b = (await ok("procesos", { accion: "guardar", proceso: { ...p1, estado: "presentado", fechas: { ...p1.fechas, presentacion: "2026-12-09" } } })).proceso;
assert.equal(p1b.estado, "presentado");
const p2 = (await ok("procesos", { accion: "guardar", proceso: { clienteId: c2.id, tipo: "renovación", estado: "consulta" } })).proceso;
assert.equal((await ok("procesos", { accion: "listar", estado: "presentado" })).procesos.length, 1);
assert.equal((await ok("procesos", { accion: "listar", clienteId: c2.id })).procesos[0].id, p2.id); paso("procesos: guardar, cambiar estado y filtrar");
const req = await ok("procesos", { accion: "requisitos", tipo: "arraigo social" }); assert.ok(req.items.length > 3);
await ok("procesos", { accion: "requisitos", tipo: "arraigo social", items: ["Pasaporte", "Empadronamiento"] });
assert.deepEqual((await ok("documentos", { accion: "requisitos", tipo: "arraigo social" })).items, ["Pasaporte", "Empadronamiento"]); paso("checklist de requisitos editable");

const hoy = new Date(), dia = d => new Date(hoy.getTime() + d * 86_400_000).toISOString().slice(0, 10);
const pl1 = (await ok("plazos", { accion: "guardar", plazo: { procesoId: p1.id, titulo: "Aportar contrato", vence: `${dia(3)}T10:00`, tipo: "requerimiento" } })).plazo;
await ok("plazos", { accion: "guardar", plazo: { procesoId: p2.id, titulo: "Cita huellas", vence: dia(-1), tipo: "cita" } });
await ok("plazos", { accion: "guardar", plazo: { procesoId: p2.id, titulo: "Lejano", vence: dia(40), tipo: "renovación" } });
assert.equal((await pedir("plazos", { accion: "guardar", plazo: { procesoId: p1.id, titulo: "x", vence: "mañana" } })).status, 400);
let prox = await ok("plazos", { accion: "proximos", dias: 14 });
assert.equal(prox.plazos.length, 2); assert.equal(prox.plazos[0].vencido, true); assert.equal(prox.plazos[1].cliente.nombre, "Ana María");
await ok("plazos", { accion: "hecho", id: pl1.id });
assert.equal((await ok("plazos", { accion: "proximos", dias: 14 })).plazos.length, 1);
assert.equal((await ok("plazos", { accion: "listar", desde: dia(0), hasta: dia(60) })).plazos.length, 2); paso("plazos: próximos (con vencidos), hecho y listar por fechas");

await ok("pagos", { accion: "guardar", pago: { procesoId: p1.id, concepto: "Primera parte", importe: 20000, fecha: `${hoy.toISOString().slice(0, 7)}-01`, metodo: "bizum", pagado: true } });
await ok("pagos", { accion: "guardar", pago: { procesoId: p1.id, concepto: "Segunda parte", importe: 25000, fecha: `${hoy.toISOString().slice(0, 7)}-02`, metodo: "transferencia" } });
assert.equal((await pedir("pagos", { accion: "guardar", pago: { procesoId: p1.id, concepto: "x", importe: 12.5, fecha: "2026-12-01" } })).status, 400);
const res = await ok("pagos", { accion: "resumen", mes: hoy.toISOString().slice(0, 7) });
assert.deepEqual([res.recibido, res.pendiente], [20000, 25000]); paso("pagos en céntimos y resumen del mes");

// documentos cifrados
const contenido = Buffer.from("%PDF-1.4 PASAPORTE-EN-CLARO-XK1234567 " + "x".repeat(5000));
const d1 = (await ok("documentos", { accion: "subir", procesoId: p1.id, nombre: "pasaporte_ana.pdf", tipo: "application/pdf", b64: contenido.toString("base64") })).documento;
const bin = fs.readFileSync(path.join(base, "docs", `${d1.id}.bin`));
assert.equal(modo(path.join(base, "docs", `${d1.id}.bin`)), "600");
assert.ok(!bin.includes("PASAPORTE-EN-CLARO") && !bin.includes("%PDF")); paso("el .bin no contiene el texto en claro (y es 0600)");
const bajada = await ok("documentos", { accion: "descargar", id: d1.id });
assert.ok(Buffer.from(bajada.b64, "base64").equals(contenido)); assert.equal(bajada.nombre, "pasaporte_ana.pdf"); paso("descargar descifra igual");
assert.equal((await ok("documentos", { accion: "listar", procesoId: p1.id })).documentos.length, 1);
assert.equal((await pedir("documentos", { accion: "subir", procesoId: p1.id, nombre: "g", b64: Buffer.alloc(25 * 1024 * 1024 + 10).toString("base64") })).status, 400); paso("documento de más de 25 MB rechazado");
const crudo = fs.readFileSync(path.join(base, "crm.db"));
for (const s of ["XK1234567", "Calle Secreta", "NOTA-SECRETA", "EXP-SECRETO", "ana@example.com", "600 111", "pasaporte_ana", "Aportar contrato", "Primera parte", "colombiana"])
  assert.ok(!crudo.includes(s), `en claro en crm.db: ${s}`);
assert.ok(crudo.includes("Ana María")); paso("crm.db sin campos sensibles en claro (el nombre sí, para listar)");

// historial y notas
await ok("clientes", { accion: "nota", clienteId: c1.id, texto: "Llamó preocupada por el requerimiento" });
const hist = (await ok("clientes", { accion: "historial", clienteId: c1.id })).historial;
assert.ok(hist.length >= 6); assert.equal(hist[0].texto, "Llamó preocupada por el requerimiento");
assert.ok(hist.every(h => !/XK1234567|Secreta|example/.test(h.resumen))); paso("historial sin datos sensibles y nota cifrada");
const exp = await ok("clientes", { accion: "exportarCliente", id: c1.id });
assert.equal(exp.cliente.email, "ana@example.com"); assert.equal(exp.procesos.length, 1); assert.equal(exp.documentos.length, 1); assert.equal(exp.pagos.length, 2); paso("exportarCliente (RGPD) completo");

// cerrar, clave errada, espera, inactividad
await ok("cofre", { accion: "cerrar" });
assert.equal((await pedir("clientes", { accion: "listar" })).status, 423);
assert.equal((await pedir("cofre", { accion: "abrir", clave: "clave equivocada!!" })).body.error, "clave");
await ok("cofre", { accion: "abrir", clave: CLAVE }); paso("cerrar, clave errada (401) y abrir");
for (let i = 0; i < 4; i++) assert.equal((await pedir("cofre", { accion: "abrir", clave: "otra clave mala " + i })).status, 401);
r = await pedir("cofre", { accion: "abrir", clave: "quinta clave mala" });
assert.equal(r.status, 401); assert.ok(r.body.esperaSegundos >= 29);
r = await pedir("cofre", { accion: "abrir", clave: CLAVE });
assert.equal(r.status, 429); assert.equal(r.body.error, "espera"); paso("5 errores seguidos -> espera (429) incluso con la clave buena");
fs.writeFileSync(path.join(os.homedir(), "espera.sql"), "UPDATE meta SET valor = '0' WHERE clave = 'espera_hasta';");
_pruebas.cerrarDb(); execFileSync("python3", ["-c", `import sqlite3;c=sqlite3.connect(${JSON.stringify(path.join(base, "crm.db"))});c.executescript(open(${JSON.stringify(path.join(os.homedir(), "espera.sql"))}).read());c.commit()`]);
await ok("cofre", { accion: "abrir", clave: CLAVE });
_pruebas.forzarInactividad();
assert.equal((await pedir("clientes", { accion: "listar" })).status, 423);
assert.equal((await ok("cofre", { accion: "estado" })).abierto, false); paso("bloqueo automático tras 15 min sin uso");
await ok("cofre", { accion: "abrir", clave: CLAVE });
const otro = execFileSync(process.execPath, ["--input-type=module", "-e",
  `const { atenderCrm } = await import(${JSON.stringify(path.join(AQUI, "crm_local.mjs"))}); const d = Buffer.from('{"accion":"estado"}');
   await atenderCrm({ req: { method: "POST", async *[Symbol.asyncIterator]() { yield d; } }, ruta: "/pc/crm/cofre", responder: (s, b) => console.log(JSON.stringify(b)) });`],
  { env: process.env, stdio: ["ignore", "pipe", "ignore"] }).toString();
assert.equal(JSON.parse(otro).abierto, false); assert.equal(JSON.parse(otro).creado, true); paso("al reiniciar el ayudante el cofre empieza cerrado");

// copias: la copia diaria al abrir, exportar, importar
await new Promise(ok => setTimeout(ok, 300));
let copias = (await ok("copia", { accion: "listar" })).copias;
assert.ok(copias.some(c => c.archivo.includes("-auto"))); paso("copia automática diaria al abrir");
const copia = await ok("copia", { accion: "exportar" });
const bak = fs.readFileSync(path.join(base, "copias", copia.archivo));
assert.equal(modo(path.join(base, "copias", copia.archivo)), "600");
assert.ok(!bak.includes("Ana María") && !bak.includes("SQLite format")); paso("exportar .crmbak cifrado (ni el nombre en claro)");
const c3 = (await ok("clientes", { accion: "guardar", cliente: { nombre: "Después de la copia" } })).cliente;
assert.equal((await pedir("copia", { accion: "importar", archivo: copia.archivo, clave: CLAVE })).status, 428);
assert.equal((await pedir("copia", { accion: "importar", archivo: "../../crm.db", clave: CLAVE, confirmado: true })).status, 400);
assert.equal((await pedir("copia", { accion: "importar", archivo: copia.archivo, clave: "clave equivocada!!", confirmado: true })).status, 401);
r = await ok("copia", { accion: "importar", archivo: copia.archivo, clave: CLAVE, confirmado: true });
assert.ok(r.copiaAnterior); assert.equal(r.abierto, true);
assert.equal((await pedir("clientes", { accion: "obtener", id: c3.id })).status, 404);
assert.equal((await ok("documentos", { accion: "descargar", id: d1.id })).b64, contenido.toString("base64")); paso("importar restaura banco y documentos (y guarda antes lo actual)");
// restaurar en un PC nuevo (sin cofre): con la clave del momento de la copia
const homeNuevo = fs.mkdtempSync("/tmp/crm-nuevo-");
fs.mkdirSync(path.join(homeNuevo, "x"));
const b64 = bak.toString("base64");
const salida = execFileSync(process.execPath, ["--input-type=module", "-e",
  `const { atenderCrm } = await import(${JSON.stringify(path.join(AQUI, "crm_local.mjs"))});
   const pedir = async (g, c) => { const d = Buffer.from(JSON.stringify(c)); let r; await atenderCrm({ req: { method: "POST", async *[Symbol.asyncIterator]() { yield d; } }, ruta: "/pc/crm/" + g, responder: (s, b) => { r = { s, b }; } }); return r; };
   const i = await pedir("copia", { accion: "importar", b64: process.env.B64, clave: process.env.CLAVE, confirmado: true });
   const l = await pedir("clientes", { accion: "listar" });
   console.log(JSON.stringify({ i: i.s, n: l.b.clientes?.length }));`],
  { env: { ...process.env, HOME: homeNuevo, B64: b64, CLAVE }, stdio: ["ignore", "pipe", "inherit"] }).toString();
assert.deepEqual(JSON.parse(salida), { i: 200, n: 2 }); paso("importar en un PC nuevo (sin cofre)");
fs.rmSync(homeNuevo, { recursive: true, force: true });
for (let i = 0; i < 12; i++) await ok("copia", { accion: "exportar" });
assert.equal((await ok("copia", { accion: "listar" })).copias.length, 10); paso("se guardan solo las 10 últimas copias");

// borrar cliente en cascada (RGPD)
assert.equal((await pedir("clientes", { accion: "borrar", id: c1.id })).status, 428);
await ok("clientes", { accion: "borrar", id: c1.id, confirmado: true });
assert.equal((await pedir("clientes", { accion: "obtener", id: c1.id })).status, 404);
assert.ok(!fs.existsSync(path.join(base, "docs", `${d1.id}.bin`)));
assert.equal((await ok("procesos", { accion: "listar", clienteId: c1.id })).procesos.length, 0);
assert.equal((await ok("plazos", { accion: "listar" })).plazos.length, 2);
assert.equal((await ok("pagos", { accion: "listar" })).pagos.length, 0);
_pruebas.cerrarDb();
const limpio = fs.readFileSync(path.join(base, "crm.db"));
assert.ok(!limpio.includes("Ana María") && !limpio.includes("Pérez")); paso("borrar cliente en cascada: procesos, plazos, pagos, documentos, historial y sin restos en el archivo");

// rutas
assert.equal((await pedir("nada", { accion: "x" })).status, 404);
assert.equal((await pedir("clientes", { accion: "__proto__" })).status, 400);
assert.equal((await pedir("clientes", { accion: "obtener", id: "../../etc" })).status, 400); paso("rutas y acciones desconocidas");
console.log(`\n${n} pruebas pasaron`);
