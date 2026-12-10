// Pruebas del CRM (scripts/crm_local.mjs). Usan un HOME falso: nunca tocan los datos reales.
//   HOME=$(mktemp -d) node scripts/pruebas_crm.mjs
import assert from "node:assert/strict";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { execFileSync } from "node:child_process";
import http from "node:http";
import { fileURLToPath } from "node:url";

if (!os.homedir().startsWith("/tmp/")) { console.error("usa un HOME falso en /tmp"); process.exit(1); }
const { atenderCrm, _pruebas } = await import("./crm_local.mjs");
const AQUI = path.dirname(fileURLToPath(import.meta.url));

async function pedir(grupo, cuerpo, ctx = {}) {
  const datos = Buffer.from(JSON.stringify(cuerpo));
  const req = { method: "POST", async *[Symbol.asyncIterator]() { yield datos; } };
  let r;
  await atenderCrm({ req, ruta: `/pc/crm/${grupo}`, responder: (status, body) => { r = { status, body }; }, ...ctx });
  return r;
}
const ok = async (grupo, cuerpo, ctx) => { const r = await pedir(grupo, cuerpo, ctx); assert.equal(r.status, 200, `${grupo}/${cuerpo.accion}: ${JSON.stringify(r.body)}`); return r.body; };
const CLAVE = "una clave larga de prueba", base = path.join(os.homedir(), ".local/share/codestudio-crm");
let n = 0; const paso = t => console.log(`ok ${++n} - ${t}`);
// Nada que diga quién es el cliente o en qué proceso está puede aparecer en claro en el archivo (lectura binaria y `strings`)
const EN_CLARO = ["Ana María", "ana maria", "Pérez", "perez gomez", "Jorge", "Silva", "colombiana", "arraigo social", "renovación", "documentación",
  "presentado", "consulta", "EXP-SECRETO", "Oficina de Extranjer", "Primera parte", "Segunda parte", "bizum", "transferencia", "pasaporte_ana",
  "application/pdf", "Aportar contrato", "Cita huellas", "requerimiento", "Empadronamiento", "XK1234567", "Calle Secreta", "NOTA-SECRETA",
  "ana@example.com", "600 111", "gestión del expediente", "450.00", "200.00 €"];
function sinClaro(ruta, lista = EN_CLARO, etiqueta = "") {
  const crudo = fs.readFileSync(ruta);
  let texto = ""; try { texto = execFileSync("strings", ["-a", "-n", "4", ruta], { maxBuffer: 1 << 28 }).toString(); } catch {}
  for (const s of lista) {
    assert.ok(!crudo.includes(s) && !crudo.includes(Buffer.from(s, "latin1")), `${etiqueta} en claro en ${path.basename(ruta)}: ${s}`);
    assert.ok(!texto.includes(s), `${etiqueta} strings encontró: ${s}`);
  }
}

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
sinClaro(path.join(base, "crm.db")); paso("crm.db sin nada en claro: nombre, nacionalidad, tipo/estado/expediente/oficina, plazos, pagos, documentos, checklist");
// filtros y kanban sobre datos cifrados (en memoria)
assert.deepEqual((await ok("procesos", { accion: "listar", tipo: "renovación" })).procesos.map(p => p.id), [p2.id]);
assert.equal((await ok("procesos", { accion: "listar", estado: "presentado" })).procesos[0].cliente.nombre, "Ana María");
assert.equal((await ok("procesos", { accion: "listar", estado: "archivado" })).procesos.length, 0);
assert.deepEqual((await ok("clientes", { accion: "listar" })).clientes.map(c => [c.nombre, c.procesos, c.activos]), [["Ana María", 1, 1], ["Jorge", 1, 1]]);
assert.equal((await ok("clientes", { accion: "listar", buscar: "SILVA" })).clientes[0].id, c2.id);
assert.deepEqual((await ok("pagos", { accion: "listar", mes: hoy.toISOString().slice(0, 7) })).pagos.map(p => p.concepto), ["Segunda parte", "Primera parte"]);
assert.equal(res.pendienteTotal, 25000); paso("filtros por estado/tipo, cuentas, orden y totales descifrando en memoria");

// historial y notas
await ok("clientes", { accion: "nota", clienteId: c1.id, texto: "Llamó preocupada por el requerimiento" });
const hist = (await ok("clientes", { accion: "historial", clienteId: c1.id })).historial;
assert.ok(hist.length >= 6); assert.equal(hist[0].texto, "Llamó preocupada por el requerimiento");
const GENERICOS = ["Cliente creado", "Ficha del cliente actualizada", "Nota de atención", "Proceso abierto", "Proceso actualizado", "Estado cambiado",
  "Plazo creado", "Plazo hecho", "Documento adjuntado", "Documento abierto", "Pago registrado"];
assert.ok(hist.every(h => GENERICOS.includes(h.resumen)), JSON.stringify(hist.map(h => h.resumen)));
const cambio = hist.find(h => h.accion === "estado");
assert.equal(cambio.resumen, "Estado cambiado"); assert.equal(cambio.detalle, "arraigo social: documentación → presentado");
assert.ok(hist.some(h => h.resumen === "Pago registrado" && h.detalle === "200.00 € recibido"));
sinClaro(path.join(base, "crm.db")); paso("historial: resumen genérico fijo, detalle y nota cifrados");
// editar y borrar no dejan los valores viejos en el archivo (secure_delete)
await ok("procesos", { accion: "guardar", proceso: { ...p2, tipo: "nacionalidad española", estado: "requerimiento", expediente: "EXP-SECRETO-2" } });
const plTmp = (await ok("plazos", { accion: "guardar", plazo: { procesoId: p2.id, titulo: "PLAZO-BORRABLE", vence: dia(5), tipo: "cita" } })).plazo;
await ok("plazos", { accion: "borrar", id: plTmp.id });
const paTmp = (await ok("pagos", { accion: "guardar", pago: { procesoId: p2.id, concepto: "PAGO-BORRABLE", importe: 777, fecha: dia(0) } })).pago;
await ok("pagos", { accion: "borrar", id: paTmp.id });
await ok("clientes", { accion: "guardar", cliente: { ...c2, nombre: "Jorgito", apellidos: "Ramos" } });
sinClaro(path.join(base, "crm.db"), [...EN_CLARO, "nacionalidad espa", "Jorgito", "Ramos", "PLAZO-BORRABLE", "PAGO-BORRABLE"], "tras editar/borrar:");
paso("editar y borrar: nada en claro en crm.db");
const exp = await ok("clientes", { accion: "exportarCliente", id: c1.id });
assert.equal(exp.cliente.email, "ana@example.com"); assert.equal(exp.procesos.length, 1); assert.equal(exp.documentos.length, 1); assert.equal(exp.pagos.length, 2); paso("exportarCliente (RGPD) completo");
// R6-8: el export lleva el contenido de los documentos (descifrado, base64, con nombre y tipo), hasta el límite total
const docOrig = await ok("documentos", { accion: "descargar", id: exp.documentos[0].id });
assert.deepEqual([exp.documentos[0].nombre, exp.documentos[0].tipo, exp.documentos[0].b64, exp.documentos[0].omitido],
  [docOrig.nombre, docOrig.tipo, docOrig.b64, undefined]);
assert.ok(Buffer.from(exp.documentos[0].b64, "base64").length === exp.documentos[0].tamano && exp.documentos[0].tamano > 0);
assert.deepEqual([exp.documentosOmitidos, exp.limiteDocumentos], [0, 50 * 1024 * 1024]);
assert.ok(exp.historial.some(h => h.resumen === "Datos del cliente exportados (RGPD)"));
const docGrande = (await ok("documentos", { accion: "subir", procesoId: p1.id, nombre: "EXPORT-GRANDE.bin", tipo: "application/octet-stream",
  b64: Buffer.alloc(3000, 7).toString("base64") })).documento;
_pruebas.limiteExportar(exp.documentos[0].tamano + 100);   // cabe el primero, no el de 3000 bytes
let expL = await ok("clientes", { accion: "exportarCliente", id: c1.id });
assert.deepEqual(expL.documentos.map(d => [d.id, !!d.b64, d.omitido ?? null]), [[exp.documentos[0].id, true, null], [docGrande.id, false, "limite"]]);
assert.equal(expL.documentosOmitidos, 1);
_pruebas.limiteExportar(50 * 1024 * 1024);
fs.renameSync(path.join(base, "docs", `${docGrande.id}.bin`), path.join(base, "docs", `${docGrande.id}.tmp`));
expL = await ok("clientes", { accion: "exportarCliente", id: c1.id });
assert.deepEqual([expL.documentos[1].omitido, expL.documentosOmitidos], ["no_existe", 1]);
fs.renameSync(path.join(base, "docs", `${docGrande.id}.tmp`), path.join(base, "docs", `${docGrande.id}.bin`));
expL = await ok("clientes", { accion: "exportarCliente", id: c1.id });
assert.equal(Buffer.from(expL.documentos[1].b64, "base64").equals(Buffer.alloc(3000, 7)), true);
await ok("documentos", { accion: "borrar", id: docGrande.id });
paso("exportarCliente lleva el contenido de los documentos (base64, nombre y tipo) hasta 50 MB en total; lo que no cabe o falta sale con «omitido» y se cuenta");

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
const b64 = path.join(homeNuevo, "copia.b64");   // por archivo: en una variable de entorno pasa del límite de 128 KB
fs.writeFileSync(b64, bak.toString("base64"));
const salida = execFileSync(process.execPath, ["--input-type=module", "-e",
  `const { atenderCrm } = await import(${JSON.stringify(path.join(AQUI, "crm_local.mjs"))});
   const pedir = async (g, c) => { const d = Buffer.from(JSON.stringify(c)); let r; await atenderCrm({ req: { method: "POST", async *[Symbol.asyncIterator]() { yield d; } }, ruta: "/pc/crm/" + g, responder: (s, b) => { r = { s, b }; } }); return r; };
   const fs = await import("node:fs");
   const i = await pedir("copia", { accion: "importar", b64: fs.readFileSync(process.env.B64, "utf8"), clave: process.env.CLAVE, confirmado: true });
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
assert.ok(!limpio.includes("Ana María") && !limpio.includes("Pérez")); sinClaro(path.join(base, "crm.db"));
paso("borrar cliente en cascada: procesos, plazos, pagos, documentos, historial y sin restos en el archivo");

// ======================= leva 2: asesoría, modelos, facturas, informes, IA =======================
const ANIO_HOY = String(new Date().getFullYear()), HOY = (() => { const d = new Date(), p = x => String(x).padStart(2, "0"); return `${d.getFullYear()}-${p(d.getMonth() + 1)}-${p(d.getDate())}`; })();
// lo de la leva 2 que tampoco puede quedar en claro en crm.db
const EN_CLARO_2 = ["Valentina", "Rocha Lima", "Avenida Oculta", "Nueva Direcci", "Y7654321Z", "EXP-LEVA2", "Unidad de Grandes", "nómada", "Honorarios-SECRETOS",
  "Traducción jurada", "NOTAS-FACTURA", "Asesoría Secreta", "B12345678", "Plaza Escondida", "PIE-SECRETO", "ES91", "CLAUSULA-SECRETA", "Contrato de prestación",
  "MOTIVO-SECRETO", "A-2026-000", "B-2026-000", "Factura A-", "valen@example", "=CMD", "alert(1)", "contrato-arraigo", "Consentimiento de IA", "Modelo-PT-SECRETO", "IA: ", "faltantes", "Reembolso factura"];

// asesoría
let as = (await ok("asesoria", { accion: "obtener" })).asesoria;
assert.deepEqual([as.nombre, as.nif, as.serieFactura, as.ivaPorDefecto, as.irpfPorDefecto], ["", "", "A", 21, 0]);
assert.equal((await pedir("asesoria", { accion: "guardar", asesoria: { serieFactura: "R" } })).body.campo, "serieFactura");
assert.equal((await pedir("asesoria", { accion: "guardar", asesoria: { iban: "ES00 0000 0000 0000 0000 0000" } })).body.campo, "iban");
assert.equal((await pedir("asesoria", { accion: "guardar", asesoria: { irpfPorDefecto: 150 } })).body.campo, "irpfPorDefecto");
paso("asesoría: vacía al principio; serie R, IBAN inválido y porcentaje fuera de rango rechazados");

// cliente sin documento todavía
const cf = (await ok("clientes", { accion: "guardar", cliente: { nombre: "Valentina", apellidos: "Rocha Lima", direccion: "Avenida Oculta 7, Sevilla",
  email: "valen@example.com", telefono: "+34 611 222 333", nacionalidad: "brasileña" } })).cliente;
assert.deepEqual([cf.consentimientoIa, cf.consentimientoIaFecha], [false, null]);
const pf = (await ok("procesos", { accion: "guardar", proceso: { clienteId: cf.id, tipo: "nómada digital", estado: "documentación", expediente: "EXP-LEVA2-55",
  oficina: "Unidad de Grandes Empresas", honorarios: 120000, fechas: { inicio: "2026-01-15" } } })).proceso;

// facturas: cálculo por línea en céntimos
// línea 1: 333,33 € -> IVA 69,9993 -> 70,00; IRPF 49,9995 -> 50,00 · línea 2: 3 × 19,99 = 59,97 -> IVA 12,5937 -> 12,59; IRPF 8,9955 -> 9,00
// línea 3: 0,5 × 0,03 = 0,015 -> 0,02; IVA 0,0042 -> 0; IRPF 0,003 -> 0
const lineas = [{ concepto: "Honorarios-SECRETOS de gestión", cantidad: 1, precio: 33333 }, { concepto: "Traducción jurada", cantidad: 3, precio: 1999 },
  { concepto: "Media hora", cantidad: 0.5, precio: 3 }];
let f1 = (await ok("facturas", { accion: "guardar", factura: { clienteId: cf.id, procesoId: pf.id, fecha: "2026-02-01", vencimiento: "2026-02-15", lineas,
  ivaPct: 21, irpfPct: 15, notas: "NOTAS-FACTURA-SECRETAS" } })).factura;
assert.deepEqual([f1.estado, f1.codigo, f1.numero, f1.base, f1.iva, f1.irpf, f1.total], ["borrador", null, null, 39332, 8259, 5900, 41691]);
// la mitad se redondea hacia arriba en cada línea: 2 × (0,50 € con IVA 0,105 -> 0,11 e IRPF 0,075 -> 0,08); sobre el total sería 0,21 / 0,15
const fMitad = (await ok("facturas", { accion: "guardar", factura: { clienteId: cf.id, fecha: "2026-02-01", lineas: [{ concepto: "a", precio: 50 }, { concepto: "b", precio: 50 }], ivaPct: 21, irpfPct: 15 } })).factura;
assert.deepEqual([fMitad.base, fMitad.iva, fMitad.irpf, fMitad.total], [100, 22, 16, 106]);
assert.equal((await pedir("facturas", { accion: "guardar", factura: { clienteId: cf.id, fecha: "2026-02-01", lineas: [{ concepto: "x", precio: 12.5 }] } })).status, 400);
assert.equal((await pedir("facturas", { accion: "guardar", factura: { clienteId: cf.id, fecha: "2026-02-01", lineas: [] } })).body.campo, "lineas");
assert.equal((await pedir("facturas", { accion: "guardar", factura: { clienteId: cf.id, procesoId: p2.id, fecha: "2026-02-01", lineas } })).body.campo, "procesoId");
paso("facturas: IVA 21 % e IRPF 15 % en céntimos, redondeo correcto por línea; validación de líneas y del proceso");

// emitir exige NIF de la asesoría y documento del cliente
r = await pedir("facturas", { accion: "emitir", id: f1.id });
assert.equal(r.status, 400); assert.equal(r.body.error, "faltan"); assert.deepEqual(r.body.faltan, ["asesoria.nombre", "asesoria.nif", "cliente.documento"]);
as = (await ok("asesoria", { accion: "guardar", asesoria: { nombre: "Asesoría Secreta SL", nif: "b-12345678", direccion: "Plaza Escondida 3", ciudad: "Madrid",
  email: "hola@asesoria.example", iban: "es91 2100 0418 4502 0005 1332", serieFactura: "A", ivaPorDefecto: 21, irpfPorDefecto: 15, pieFactura: "PIE-SECRETO Registro Mercantil" } })).asesoria;
assert.deepEqual([as.nif, as.iban], ["B12345678", "ES91 2100 0418 4502 0005 1332"]);
assert.deepEqual((await pedir("facturas", { accion: "emitir", id: f1.id })).body.faltan, ["cliente.documento"]);
await ok("clientes", { accion: "guardar", cliente: { ...(await ok("clientes", { accion: "obtener", id: cf.id })).cliente, documento: { tipo: "NIE", numero: "Y7654321Z" } } });
f1 = (await ok("facturas", { accion: "emitir", id: f1.id })).factura;
assert.deepEqual([f1.estado, f1.serie, f1.numero, f1.codigo], ["emitida", "A", 1, "A-2026-0001"]);
assert.equal(f1.datosCliente.direccion, "Avenida Oculta 7, Sevilla"); assert.equal(f1.datosAsesoria.nif, "B12345678"); paso("emitir: exige NIF y documento (400 faltan) y numera A-2026-0001");

// numeración sin huecos, fecha no anterior, dos series
const borrador = async (fecha, extra = {}) => (await ok("facturas", { accion: "guardar", factura: { clienteId: cf.id, fecha, lineas: [{ concepto: "Consulta", precio: 5000 }], ...extra } })).factura;
const f2 = await borrador("2026-02-10", { procesoId: pf.id });
assert.deepEqual([f2.ivaPct, f2.irpfPct], [21, 15]);   // sin porcentajes: los de la asesoría
assert.equal((await ok("facturas", { accion: "emitir", id: f2.id })).factura.codigo, "A-2026-0002");
let f3 = await borrador("2026-02-05", { vencimiento: "2026-02-25" });
r = await pedir("facturas", { accion: "emitir", id: f3.id });
assert.equal(r.status, 409); assert.equal(r.body.error, "fecha_anterior"); assert.equal(r.body.ultima, "2026-02-10");
assert.equal((await ok("facturas", { accion: "obtener", id: f3.id })).factura.estado, "borrador");
f3 = (await ok("facturas", { accion: "guardar", factura: { ...(await ok("facturas", { accion: "obtener", id: f3.id })).factura, fecha: "2026-02-20" } })).factura;
assert.equal((await ok("facturas", { accion: "emitir", id: f3.id })).factura.codigo, "A-2026-0003");
await ok("asesoria", { accion: "guardar", asesoria: { ...as, serieFactura: "B" } });
const f4 = await borrador("2026-02-21");
assert.equal((await ok("facturas", { accion: "emitir", id: f4.id })).factura.codigo, "B-2026-0001");
assert.equal((await ok("facturas", { accion: "siguienteNumero" })).codigo, `B-${ANIO_HOY}-${ANIO_HOY === "2026" ? "0002" : "0001"}`);
assert.equal((await ok("facturas", { accion: "siguienteNumero", serie: "A" })).codigo, `A-${ANIO_HOY}-${ANIO_HOY === "2026" ? "0004" : "0001"}`);
await ok("asesoria", { accion: "guardar", asesoria: { ...as, serieFactura: "A" } });
const codigosA = (await ok("facturas", { accion: "listar", anio: 2026 })).facturas.filter(f => f.serie === "A").map(f => f.numero).sort();
assert.deepEqual(codigosA, [1, 2, 3]); paso("numeración sin huecos (un intento con fecha anterior -> 409 y no gasta número) y dos series A/B independientes");

// total <= 0 en serie normal: se guarda (líneas de descuento negativas), pero no se emite ni se paga; solo la serie R es negativa
const fNeg = await borrador("2026-02-21", { lineas: [{ concepto: "Consulta", precio: 5000 }, { concepto: "Descuento", precio: -8000 }], irpfPct: 0 });
assert.deepEqual([fNeg.estado, fNeg.base, fNeg.total], ["borrador", -3000, -3630]);
const fCero = await borrador("2026-02-21", { lineas: [{ concepto: "Consulta", precio: 5000 }, { concepto: "Descuento", precio: -5000 }] });
assert.equal(fCero.total, 0);
for (const fx of [fNeg, fCero]) {
  r = await pedir("facturas", { accion: "emitir", id: fx.id });
  assert.deepEqual([r.status, r.body.error, r.body.total], [400, "total_invalido", fx.total]);
  assert.equal((await ok("facturas", { accion: "obtener", id: fx.id })).factura.estado, "borrador");
  assert.equal((await pedir("facturas", { accion: "pagar", id: fx.id, fecha: "2026-02-22" })).status, 409);
}
for (const fx of [fNeg, fCero]) await ok("facturas", { accion: "borrar", id: fx.id, confirmado: true });
paso("total <= 0 en serie normal: el borrador con descuento se guarda, pero emitir -> 400 total_invalido (no numera) y no se paga");

// emitida: congelada, no se edita ni se borra
await ok("clientes", { accion: "guardar", cliente: { ...(await ok("clientes", { accion: "obtener", id: cf.id })).cliente, direccion: "Nueva Dirección 99", apellidos: "Rocha Lima" } });
const f1b = (await ok("facturas", { accion: "obtener", id: f1.id })).factura;
assert.equal(f1b.datosCliente.direccion, "Avenida Oculta 7, Sevilla"); assert.deepEqual(f1b.lineas, lineas);
let h = (await ok("facturas", { accion: "html", id: f1.id })).html;
assert.ok(h.includes("Avenida Oculta 7, Sevilla") && !h.includes("Nueva Dirección")); paso("emitir congela los datos del cliente y de la asesoría");
r = await pedir("facturas", { accion: "guardar", factura: { ...f1b, notas: "otra" } });
assert.deepEqual([r.status, r.body.error], [409, "no_editable"]);
assert.equal((await pedir("facturas", { accion: "borrar", id: f1.id, confirmado: true })).status, 409);
assert.equal((await pedir("facturas", { accion: "borrar", id: fMitad.id })).status, 428);
await ok("facturas", { accion: "borrar", id: fMitad.id, confirmado: true });
assert.equal((await pedir("facturas", { accion: "obtener", id: fMitad.id })).status, 404); paso("emitida no se edita ni se borra (409); borrador sí se borra (con confirmación)");

// HTML de la factura: escapado, sin scripts, CSP, IVA y retención
assert.ok(h.includes(`<meta http-equiv="Content-Security-Policy" content="default-src 'none'; style-src 'unsafe-inline'">`));
assert.ok(!/<script/i.test(h) && !/\son\w+=/i.test(h));
assert.ok(h.includes("A-2026-0001") && h.includes("IVA (21 %)") && h.includes("Retención IRPF (15 %)") && h.includes("416,91 €") && h.includes("PIE-SECRETO"));
assert.ok(!(await ok("facturas", { accion: "html", id: (await borrador("2026-03-01", { irpfPct: 0 })).id })).html.includes("Retención")); paso("html de la factura: CSP, sin scripts, IVA y retención solo si > 0");

// pagar (con proceso: crea el pago vinculado; sin proceso: solo la factura)
const f2p = (await ok("facturas", { accion: "pagar", id: f2.id, fecha: "2026-02-12", metodo: "transferencia" })).factura;
assert.equal(f2p.estado, "pagada"); assert.ok(f2p.pago.pagoId);
const pagoF2 = (await ok("pagos", { accion: "listar", clienteId: cf.id })).pagos;
assert.deepEqual(pagoF2.map(p => [p.id, p.concepto, p.importe, p.pagado]), [[f2p.pago.pagoId, "Factura A-2026-0002", 5300, true]]);
assert.equal((await ok("facturas", { accion: "pagar", id: f4.id, fecha: "2026-02-22", metodo: "efectivo" })).factura.pago.pagoId, null);
assert.equal((await pedir("facturas", { accion: "pagar", id: f2.id, fecha: "2026-02-12" })).status, 409); paso("pagar: estado pagada y pago vinculado en la tabla de pagos (si hay proceso)");

// anular: rectificativa negativa en la serie R
assert.equal((await pedir("facturas", { accion: "anular", id: f1.id, motivo: "MOTIVO-SECRETO" })).status, 428);
const an = await ok("facturas", { accion: "anular", id: f1.id, motivo: "MOTIVO-SECRETO error en el importe", confirmado: true });
assert.equal(an.factura.estado, "anulada"); assert.equal(an.factura.rectificativa, an.rectificativa.id);
const fr = an.rectificativa;
assert.deepEqual([fr.estado, fr.serie, fr.codigo, fr.rectificaA, fr.fecha], ["emitida", "R", `R-${ANIO_HOY}-0001`, f1.id, HOY]);
assert.deepEqual([fr.base, fr.iva, fr.irpf, fr.total], [-39332, -8259, -5900, -41691]);
assert.deepEqual(fr.lineas.map(l => l.cantidad), [-1, -3, -0.5]); assert.equal(fr.datosCliente.direccion, "Avenida Oculta 7, Sevilla");
assert.equal((await pedir("facturas", { accion: "anular", id: fr.id, motivo: "x", confirmado: true })).status, 409);
assert.equal((await pedir("facturas", { accion: "anular", id: f3.id, motivo: "x", confirmado: true })).status, 200);
h = (await ok("facturas", { accion: "html", id: fr.id })).html;
assert.ok(h.includes("Factura rectificativa") && h.includes("Rectifica la factura <strong>A-2026-0001</strong>") && h.includes("-416,91 €") && !/<script/i.test(h));
assert.deepEqual((await ok("facturas", { accion: "listar", estado: "anulada" })).facturas.map(f => f.codigo).sort(), ["A-2026-0001", "A-2026-0003"]);
assert.deepEqual((await ok("facturas", { accion: "listar", clienteId: cf.id })).facturas.filter(f => f.serie === "R").map(f => f.codigo).sort(), [`R-${ANIO_HOY}-0001`, `R-${ANIO_HOY}-0002`]);
paso("anular: crea la rectificativa R (negativa, ya emitida, rectificaA) y la original queda anulada; una rectificativa no se anula");

// borrar cliente con facturas emitidas -> 409 (retención legal); sin facturas emitidas borra también los borradores
r = await pedir("clientes", { accion: "borrar", id: cf.id, confirmado: true });
assert.deepEqual([r.status, r.body.error], [409, "tiene_facturas"]); assert.ok(r.body.facturas >= 5);
assert.equal((await ok("clientes", { accion: "obtener", id: cf.id })).cliente.nombre, "Valentina");
const cb = (await ok("clientes", { accion: "guardar", cliente: { nombre: "Borrable", apellidos: "Temporal" } })).cliente;
await ok("facturas", { accion: "guardar", factura: { clienteId: cb.id, fecha: "2026-05-01", lineas: [{ concepto: "BORRADOR-BORRABLE", precio: 100 }] } });
await ok("clientes", { accion: "borrar", id: cb.id, confirmado: true });
assert.equal((await ok("facturas", { accion: "listar", clienteId: cb.id })).facturas.length, 0);
assert.ok(exp && (await ok("clientes", { accion: "exportarCliente", id: cf.id })).facturas.length >= 6);
paso("borrar cliente: 409 tiene_facturas con facturas emitidas; sin ellas borra también los borradores; exportarCliente trae las facturas");

// modelos
let mods = (await ok("modelos", { accion: "listar" })).modelos;
assert.deepEqual(mods.map(m => [m.nombre, m.idioma, m.tipo]), [["Contrato de prestación de servicios", "es", "contrato"]]);
assert.equal((await ok("modelos", { accion: "listar" })).modelos.length, 1);
const vars = (await ok("modelos", { accion: "variables" })).variables.map(v => v.clave);
for (const k of ["cliente.nombre", "cliente.documento", "proceso.honorarios", "asesoria.nif", "fecha.hoy", "fecha.hoyLarga"]) assert.ok(vars.includes(k), k);
const inicial = (await ok("modelos", { accion: "obtener", id: mods[0].id })).modelo;
assert.ok(inicial.cuerpo.includes("{{cliente.nombre}}"));
paso("modelos: el inicial «Contrato de prestación de servicios» se crea una vez; variables");
const cInj = (await ok("clientes", { accion: "guardar", cliente: { nombre: "<script>alert(1)</script>Eva", apellidos: "\"><img src=x onerror=alert(2)>" } })).cliente;
const pInj = (await ok("procesos", { accion: "guardar", proceso: { clienteId: cInj.id, tipo: "arraigo social", honorarios: 120000 } })).proceso;
const mPt = (await ok("modelos", { accion: "guardar", modelo: { nombre: "Modelo-PT-SECRETO", idioma: "pt", tipo: "contrato",
  cuerpo: "CLAUSULA-SECRETA para {{cliente.nombre}} {{ cliente.apellidos }}\nDoc: {{cliente.documento}} — {{inventado.x}}\n\n<b>negrita</b> {{proceso.honorarios}} — {{fecha.hoyLarga}} — {{fecha.hoy}}" } })).modelo;
assert.equal((await pedir("modelos", { accion: "guardar", modelo: { nombre: "x", cuerpo: "x".repeat(100_001) } })).body.campo, "cuerpo");
const vp = await ok("modelos", { accion: "vistaPrevia", modeloId: mPt.id, procesoId: pInj.id });
assert.ok(!/<script|<img|<b>/i.test(vp.html), "HTML del usuario sin escapar");
assert.ok(vp.html.includes("&lt;script&gt;alert(1)&lt;/script&gt;Eva") && vp.html.includes("&quot;&gt;&lt;img src=x onerror=alert(2)&gt;") && vp.html.includes("&lt;b&gt;negrita&lt;/b&gt;"));
assert.ok(vp.html.includes(`<meta http-equiv="Content-Security-Policy" content="default-src 'none'; style-src 'unsafe-inline'">`) && vp.html.includes('lang="pt"'));
assert.ok(vp.html.includes("1.200,00 €") && vp.html.includes(` de ${["janeiro", "fevereiro", "março", "abril", "maio", "junho", "julho", "agosto", "setembro", "outubro", "novembro", "dezembro"][new Date().getMonth()]} de ${ANIO_HOY}`));
assert.ok(vp.html.includes(`${HOY.slice(8)}/${HOY.slice(5, 7)}/${HOY.slice(0, 4)}`));
assert.deepEqual(vp.faltan.sort(), ["cliente.documento", "inventado.x"]); assert.ok(vp.html.includes("______") && !vp.html.includes("{{"));
paso("vistaPrevia: <script> en el nombre del cliente sale escapado, CSP, marcadores faltantes (y desconocidos) como ______, honorarios y fecha larga en pt");
const gen = await ok("modelos", { accion: "generar", modeloId: inicial.id, procesoId: pf.id });
assert.match(gen.documento.nombre, /^contrato-nomada-digital-\d{4}-\d{2}-\d{2}\.html$/); assert.equal(gen.documento.tipo, "text/html");
assert.ok(gen.faltan.includes("asesoria.telefono") === false && Array.isArray(gen.faltan));
const genHtml = Buffer.from((await ok("documentos", { accion: "descargar", id: gen.documento.id })).b64, "base64").toString();
assert.ok(genHtml.includes("Valentina Rocha Lima") && genHtml.includes("Y7654321Z") && genHtml.includes("Asesoría Secreta SL") && !/<script/i.test(genHtml));
assert.ok(!fs.readFileSync(path.join(base, "docs", `${gen.documento.id}.bin`)).includes("Valentina"));
const genInj = await ok("modelos", { accion: "generar", modeloId: mPt.id, procesoId: pInj.id });
assert.deepEqual(genInj.faltan.sort(), ["cliente.documento", "inventado.x"]);
assert.ok(!/<script/i.test(Buffer.from((await ok("documentos", { accion: "descargar", id: genInj.documento.id })).b64, "base64").toString()));
assert.ok((await ok("clientes", { accion: "historial", clienteId: cf.id })).historial.some(x => x.resumen === "Documento generado desde un modelo"));
paso("generar: guarda el contrato como documento cifrado del proceso (contrato-<tipo>-<fecha>.html), escapado y con faltan");
assert.equal((await pedir("modelos", { accion: "borrar", id: inicial.id })).status, 428);
await ok("modelos", { accion: "borrar", id: inicial.id, confirmado: true });
assert.deepEqual((await ok("modelos", { accion: "listar" })).modelos.map(m => m.id), [mPt.id]); paso("borrar modelo (con confirmación); el inicial no vuelve a aparecer");

// informes
const todasF = (await ok("facturas", { accion: "listar" })).facturas.filter(f => f.estado !== "borrador");
const suma = (lista, k) => lista.reduce((s, f) => s + f[k], 0);
const t1 = await ok("informes", { accion: "trimestre", anio: 2026, trimestre: 1 });
const q1 = todasF.filter(f => f.fecha >= "2026-01-01" && f.fecha <= "2026-03-31");
assert.deepEqual([t1.baseImponible, t1.ivaRepercutido, t1.irpfRetenido, t1.facturas], [suma(q1, "base"), suma(q1, "iva"), suma(q1, "irpf"), q1.length]);
assert.deepEqual([t1.facturas, t1.baseImponible], [4, 39332 + 5000 + 5000 + 5000]); paso("trimestre: base, IVA repercutido e IRPF retenido de las facturas emitidas");
const f5 = await borrador("2026-03-02", { vencimiento: "2026-03-10" });
await ok("facturas", { accion: "emitir", id: f5.id });
const res2 = await ok("informes", { accion: "resumen", desde: "2026-01-01", hasta: "2026-03-31" });
assert.deepEqual(res2.facturado, { base: 59332, iva: 12459, irpf: 8900, total: 62891 });
assert.equal(res2.cobrado, 5300 + 5300); assert.equal(res2.pendiente, 5300); assert.equal(res2.vencidas, HOY > "2026-03-10" ? 1 : 0);
assert.deepEqual(res2.porMes.map(m => [m.mes, m.facturado, m.cobrado]), [["2026-01", 0, 0], ["2026-02", 57591, 10600], ["2026-03", 5300, 0]]);
assert.deepEqual(res2.procesos.porTipo, { "nómada digital": 1 }); assert.equal(typeof res2.plazosVencidos, "number"); assert.equal(typeof res2.clientesNuevos, "number");
assert.equal((await pedir("informes", { accion: "resumen", desde: "2026-03-01", hasta: "2026-01-01" })).status, 400);
paso("resumen: facturado, cobrado (pagos y facturas sin proceso), pendiente, vencidas, por mes y procesos");

// CSV: inyección de fórmulas, O_EXCL, 0600
const cCsv = (await ok("clientes", { accion: "guardar", cliente: { nombre: "=CMD()|' /C calc'!A0", apellidos: "@SUMA", documento: { tipo: "NIE", numero: "+X0000000T" } } })).cliente;
const pCsv = (await ok("procesos", { accion: "guardar", proceso: { clienteId: cCsv.id, tipo: "recurso", expediente: "-2+3+cmd|' /C calc'!A0", fechas: { inicio: "2026-03-01" } } })).proceso;
await ok("pagos", { accion: "guardar", pago: { procesoId: pCsv.id, concepto: "\t=1+1", importe: 100, fecha: "2026-03-03", metodo: "\rcmd", pagado: true } });
const fCsv = (await ok("facturas", { accion: "guardar", factura: { clienteId: cCsv.id, fecha: "2026-03-05", lineas: [{ concepto: "x", precio: 100 }] } })).factura;
await ok("facturas", { accion: "emitir", id: fCsv.id });
const carpetaCsv = fs.mkdtempSync("/tmp/crm-csv-"), elegir = { elegirCarpeta: async () => carpetaCsv };
const csv = {};
for (const tipo of ["facturas", "pagos", "procesos"]) {
  const x = await ok("informes", { accion: "exportarCsv", tipo, desde: "2026-01-01", hasta: "2026-12-31" }, elegir);
  assert.equal(x.carpeta, carpetaCsv); assert.equal(modo(path.join(carpetaCsv, x.archivo)), "600");
  csv[tipo] = fs.readFileSync(path.join(carpetaCsv, x.archivo), "utf8");
  assert.ok(csv[tipo].startsWith("﻿"));
  for (const linea of csv[tipo].split("\r\n")) for (const celda of linea.split(";")) assert.ok(!/^"?[=+\-@\t\r]/.test(celda) || /^"?-\d+,\d\d$/.test(celda), `${tipo}: celda peligrosa ${JSON.stringify(celda)}`);
}
assert.ok(csv.facturas.includes(`'=CMD()|' /C calc'!A0 @SUMA`) && csv.facturas.includes(";'+X0000000T;") && csv.facturas.includes(";-416,91;"));
assert.ok(csv.pagos.includes(";'=1+1;"));   // la API recorta los espacios; tabulador y CR al principio se prueban abajo con celdaCsv
assert.ok(csv.procesos.includes(`'-2+3+cmd|' /C calc'!A0`));
const otraVez = await ok("informes", { accion: "exportarCsv", tipo: "facturas", desde: "2026-01-01", hasta: "2026-12-31" }, elegir);
assert.equal(otraVez.archivo, "crm-facturas-2026-01-01_2026-12-31-2.csv");
assert.deepEqual(await ok("informes", { accion: "exportarCsv", tipo: "pagos", desde: "2026-01-01", hasta: "2026-12-31" }, { elegirCarpeta: async () => null }), { cancelado: true });
assert.equal((await pedir("informes", { accion: "exportarCsv", tipo: "otros", desde: "2026-01-01", hasta: "2026-12-31" }, elegir)).status, 400);
fs.rmSync(carpetaCsv, { recursive: true, force: true });
const { celdaCsv } = await import("./crm_informes.mjs");
assert.deepEqual(["\t=1+1", "\rcmd", " =A1", "-2+3", "+1", "@x", "normal", 'con "comillas";'].map(celdaCsv),
  ["'\t=1+1", "\"'\rcmd\"", "' =A1", "'-2+3", "'+1", "'@x", "normal", '"con ""comillas"";"']);
paso("exportarCsv: =CMD() y + - @ tab CR con apóstrofo, importes negativos como número, O_EXCL (no pisa: -2), 0600, cancelar");

// IA: solo 127.0.0.1, con consentimiento y seudonimizada (servidor falso, nunca el Ollama real)
const recibidas = [];
let modoFalso = "normal";
const falso = http.createServer((q, s) => {
  let cuerpo = ""; q.on("data", d => { cuerpo += d; }); q.on("end", () => {
    recibidas.push({ ruta: q.url, cuerpo });
    s.setHeader("content-type", "application/json");
    if (q.url === "/api/tags") {
      if (modoFalso === "cloud") return s.end(JSON.stringify({ models: [{ name: "gpt-oss:120b-cloud" }, { name: "deepseek-v3.1:671b-cloud" }, { name: "qwen3-coder:cloud" },
        { name: "llama3.1:8b", remote_host: "https://ollama.com:443", remote_model: "llama3.1:8b" }] }));
      if (modoFalso === "showRemoto") return s.end(JSON.stringify({ models: [{ name: "mistral:7b" }] }));
      return s.end(JSON.stringify({ models: [{ name: "gpt-oss:20b-cloud" }, { name: "qwen2.5-coder:1.5b-base" }, { name: "nomic-embed-text" }, { name: "llama3.1:8b" }] }));
    }
    if (q.url === "/api/show") return s.end(JSON.stringify(modoFalso === "showRemoto" ? { details: { family: "mistral" }, remote_host: "https://ollama.com:443", remote_model: "mistral" } : { details: { family: "llama" } }));
    if (modoFalso === "grande") return s.end(JSON.stringify({ response: "x".repeat(400_000) }));
    s.end(JSON.stringify({ response: "<think>pensando</think>Hola [CLIENTE]: tu NIE [DOC] y el expediente [EXPEDIENTE] están en trámite. Escríbenos a [EMAIL]." }));
  });
});
await new Promise(listo => falso.listen(0, "127.0.0.1", listo));
_pruebas.puertoIa(falso.address().port);
assert.deepEqual(await ok("ia", { accion: "estado" }), { disponible: true, modelo: "llama3.1:8b" });   // «gpt-oss:20b-cloud» va primero en la lista y se descarta
assert.ok(!recibidas.some(x => x.ruta === "/api/show" && x.cuerpo.includes("cloud")));
r = await pedir("ia", { accion: "pedir", clienteId: cf.id, procesoId: pf.id, tarea: "correo", idioma: "es" });
assert.deepEqual([r.status, r.body.error], [403, "sin_consentimiento"]);
assert.ok(!recibidas.some(x => x.ruta === "/api/generate")); paso("IA: sin consentimiento -> 403 y no se envía nada");
const cfIa = (await ok("clientes", { accion: "guardar", cliente: { ...(await ok("clientes", { accion: "obtener", id: cf.id })).cliente, consentimientoIa: true } })).cliente;
assert.deepEqual([cfIa.consentimientoIa, cfIa.consentimientoIaFecha], [true, HOY]);
const cfSin = (await ok("clientes", { accion: "guardar", cliente: { ...cfIa, consentimientoIa: undefined, observaciones: "otra" } })).cliente;
assert.equal(cfSin.consentimientoIa, true);   // si no viene, se mantiene
await ok("procesos", { accion: "guardar", proceso: { ...pf, notas: "Valentina ROCHA llamó desde el 611222333; NIE y-7654321-z; exp. EXP-LEVA2-55; vive en Nueva Dirección 99" } });
await ok("plazos", { accion: "guardar", plazo: { procesoId: pf.id, titulo: "Cita para Valentina", vence: "2026-12-20", tipo: "cita" } });
await ok("documentos", { accion: "subir", procesoId: pf.id, nombre: "nie_valentina_rocha.pdf", tipo: "application/pdf", b64: Buffer.from("x").toString("base64") });
const ia = await ok("ia", { accion: "pedir", clienteId: cf.id, procesoId: pf.id, tarea: "correo", idioma: "es", indicacion: "Menciona que Rocha Lima debe escribir a valen@example.com o al +34 611 222 333" });
assert.equal(ia.modelo, "llama3.1:8b");
assert.equal(ia.texto, "Hola Valentina Rocha Lima: tu NIE Y7654321Z y el expediente EXP-LEVA2-55 están en trámite. Escríbenos a valen@example.com.");
const enviado = recibidas.filter(x => x.ruta === "/api/generate").at(-1).cuerpo;
for (const s of ["Valentina", "valentina", "ROCHA", "Rocha", "Lima", "Y7654321Z", "y-7654321-z", "7654321", "611", "valen@", "Avenida Oculta", "Nueva Direcci", "EXP-LEVA2", "1990"])
  assert.ok(!enviado.includes(s), `enviado a la IA: ${s}`);
for (const s of ["[CLIENTE]", "[DOC]", "[TELEFONO]", "[EMAIL]", "[DIRECCION]", "[EXPEDIENTE]", "nómada digital"]) assert.ok(enviado.includes(s), `falta ${s}`);
const histIa = (await ok("clientes", { accion: "historial", clienteId: cf.id })).historial.find(x => x.entidad === "ia");
assert.deepEqual([histIa.resumen, histIa.accion, histIa.detalle, histIa.texto], ["Asistente de IA usado", "pedir", "IA: correo", undefined]);
paso("IA: con consentimiento envía todo seudonimizado (nombre, documento, teléfono, e-mail, dirección y expediente, también en notas y nombres) y restaura solo en la respuesta; historial «IA: correo» (cifrado) sin contenido");
// fecha de nacimiento del cliente escrita en las notas, en las observaciones o en la indicación: nunca llega en ningún formato
const FORMATOS_NAC = ["1990-03-07", "1990/03/07", "1990.3.7", "07/03/1990", "7/3/1990", "07-03-1990", "07.03.1990", "7/3/90", "07/03/90", "07 / 03 / 1990",
  "7 de marzo de 1990", "7 de março de 1990", "7 DE MARZO DEL 1990", "7 de Marco de 1990", "7º de março de 1990", "07 de marzo, 1990", "7 mar 1990", "7 março 1990"];
await ok("clientes", { accion: "guardar", cliente: { ...(await ok("clientes", { accion: "obtener", id: cf.id })).cliente, nacimiento: "1990-03-07",
  observaciones: `nació el ${FORMATOS_NAC.join("; ")}` } });
await ok("procesos", { accion: "guardar", proceso: { ...(await ok("procesos", { accion: "listar", clienteId: cf.id })).procesos.find(p => p.id === pf.id),
  notas: `Nacimiento: ${FORMATOS_NAC.join(" | ")}. Su madre nació el 02/11/1965.` } });
recibidas.length = 0;
await ok("ia", { accion: "pedir", clienteId: cf.id, procesoId: pf.id, tarea: "resumen", idioma: "pt", indicacion: `Confirma la edad (nació ${FORMATOS_NAC.join(", ")})` });
const enviadoNac = JSON.parse(recibidas.find(x => x.ruta === "/api/generate").cuerpo).prompt;
for (const s of [...FORMATOS_NAC, "1990", "/90", "marzo", "MARZO", "março", "Marco", "7/3", "07.03", "07-03"]) assert.ok(!enviadoNac.includes(s), `enviado a la IA: ${s}`);
assert.equal(enviadoNac.split("[NACIMIENTO]").length - 1, FORMATOS_NAC.length * 2);   // notas + indicación (las observaciones no se envían)
assert.ok(enviadoNac.includes("02/11/1965"));   // una fecha que no es la del cliente no se toca
const { crearSeudonimos } = await import("./crm_ia.mjs");
const sNac = crearSeudonimos({ nacimiento: "1990-03-07" }, null);
assert.equal(sNac.ocultar("17/03/1990 7/3/1991 1990-03-17 70/3/90"), "17/03/1990 7/3/1991 1990-03-17 70/3/90");   // otras fechas parecidas, intactas
assert.equal(sNac.restaurar("nació el [NACIMIENTO]"), "nació el 07/03/1990");
// palabras cortas del nombre (R6-4): seudonimizadas, pero solo como palabra entera; las partículas («de», «la») se quedan
const sCorto = crearSeudonimos({ nombre: "Li", apellidos: "de la Cruz-Wu" }, null);
assert.equal(sCorto.ocultar("Li llamó a WU; Lí firmó en Lima, comió limón y Cruz-Wu; de la ciudad; Liliana, Wuhan"),
  "[CLIENTE] llamó a [CLIENTE]; [CLIENTE] firmó en Lima, comió limón y [CLIENTE]; de la ciudad; Liliana, Wuhan");
assert.equal(crearSeudonimos({ nombre: "J", apellidos: "Ng" }, null).ocultar("J. Ng y Ngozi"), "[CLIENTE]. [CLIENTE] y Ngozi"); paso("IA: palabras cortas del nombre («Li», «Wu», «J») seudonimizadas solo como palabra entera; «Lima», «limón» y partículas intactas");
paso("IA: la fecha de nacimiento del cliente escrita en notas e indicación se cambia por [NACIMIENTO] en todos los formatos (ISO, DD/MM/AAAA, -, ., D/M/AA, «7 de marzo/março de 1990»); otras fechas no");
for (const tarea of ["resumen", "faltantes", "requerimiento"]) assert.ok((await ok("ia", { accion: "pedir", clienteId: cf.id, tarea, idioma: "pt" })).texto.length > 0);
assert.equal((await pedir("ia", { accion: "pedir", clienteId: cf.id, tarea: "poema", idioma: "pt" })).status, 400);
// modelos cloud/remotos: nunca se usan (Ollama los reenviaría a la nube)
for (const modo of ["cloud", "showRemoto"]) {
  modoFalso = modo; recibidas.length = 0;
  assert.deepEqual(await ok("ia", { accion: "estado" }), { disponible: false, modelo: null, motivo: "sin_modelo_local" }, modo);
  r = await pedir("ia", { accion: "pedir", clienteId: cf.id, procesoId: pf.id, tarea: "correo", idioma: "es" });
  assert.deepEqual([r.status, r.body.error], [503, "sin_modelo_local"], modo);
  assert.ok(!recibidas.some(x => x.ruta === "/api/generate"), `${modo}: se envió algo a la IA`);
}
paso("IA: solo modelos locales: con solo modelos cloud (-cloud, :cloud, remote_* en /api/tags o en /api/show) -> disponible:false «sin_modelo_local» y pedir 503 sin enviar nada");
modoFalso = "grande";
assert.equal((await pedir("ia", { accion: "pedir", clienteId: cf.id, tarea: "resumen", idioma: "pt" })).body.error, "ia_respuesta_grande");
await new Promise(listo => falso.close(listo));
assert.deepEqual(await ok("ia", { accion: "estado" }), { disponible: false, modelo: null, motivo: "sin_ollama" });
assert.equal((await pedir("ia", { accion: "pedir", clienteId: cf.id, tarea: "resumen", idioma: "pt" })).status, 503);
_pruebas.puertoIa(11434);
paso("IA: las 4 tareas, respuesta demasiado grande -> 502, sin Ollama -> disponible:false y 503");

// anular una factura PAGADA: reembolso automático (pago negativo) y cobrado líquido en los informes
// (va aquí, después de todo lo demás, porque emite facturas con fecha de hoy y la numeración no admite fechas anteriores)
const enHoy = () => ok("informes", { accion: "resumen", desde: HOY, hasta: HOY });
const antesR = await enHoy();
assert.deepEqual([antesR.cobrado, antesR.pendiente], [0, 0]);
const pagada = async (extra = {}) => {
  const fx = await borrador(HOY, { lineas: [{ concepto: "Consulta", precio: 10000 }], ivaPct: 21, irpfPct: 0, ...extra });
  await ok("facturas", { accion: "emitir", id: fx.id });
  return (await ok("facturas", { accion: "pagar", id: fx.id, fecha: HOY, metodo: "bizum" })).factura;
};
const fPag = await pagada({ procesoId: pf.id });
assert.equal(fPag.total, 12100);
assert.deepEqual([(await enHoy()).cobrado, (await enHoy()).pendiente], [12100, 0]);
const anP = await ok("facturas", { accion: "anular", id: fPag.id, motivo: "MOTIVO-SECRETO devolución", confirmado: true });
assert.deepEqual([anP.factura.estado, anP.factura.reembolso.fecha, anP.factura.reembolso.importe, anP.rectificativa.total], ["anulada", HOY, 12100, -12100]);
const pagoR = (await ok("pagos", { accion: "listar", procesoId: pf.id })).pagos.find(p => p.id === anP.factura.reembolso.pagoId);
assert.deepEqual([pagoR.concepto, pagoR.importe, pagoR.fecha, pagoR.pagado], [`Reembolso factura ${fPag.codigo}`, -12100, HOY, true]);
let resR = await enHoy();
assert.deepEqual([resR.cobrado, resR.pendiente], [0, 0]);
assert.equal(resR.facturado.total - antesR.facturado.total, 0);   // 121,00 de la original − 121,00 de la rectificativa
assert.ok((await ok("facturas", { accion: "listar" })).facturas.some(f => f.id === anP.rectificativa.id && f.total === -12100 && f.fecha === HOY));
assert.ok((await ok("clientes", { accion: "historial", clienteId: cf.id })).historial.some(x => x.resumen === "Reembolso registrado"));
// sin proceso: el cobro y el reembolso quedan en la factura (no hay pago en «pagos») y el informe los compensa
const fPagSin = await pagada();
assert.equal((await enHoy()).cobrado, 12100);
const anS = await ok("facturas", { accion: "anular", id: fPagSin.id, motivo: "x", confirmado: true });
assert.deepEqual([anS.factura.reembolso.importe, anS.factura.reembolso.pagoId], [12100, null]);
assert.deepEqual([(await enHoy()).cobrado, (await enHoy()).pendiente], [0, 0]);
// reembolso:false (el dinero se queda, p. ej. compensación): sin reembolso y el cobro sigue contando
const fComp = await pagada({ procesoId: pf.id });
assert.equal((await pedir("facturas", { accion: "anular", id: fComp.id, motivo: "x", confirmado: true, reembolso: "no" })).body.campo, "reembolso");
const anC = await ok("facturas", { accion: "anular", id: fComp.id, motivo: "compensación", confirmado: true, reembolso: false });
assert.equal(anC.factura.reembolso, null);
assert.equal((await ok("pagos", { accion: "listar", procesoId: pf.id })).pagos.filter(p => p.importe < 0).length, 1);
assert.deepEqual([(await enHoy()).cobrado, (await enHoy()).pendiente], [12100, 0]);
// la acción pagos:guardar sigue sin aceptar importes negativos
assert.equal((await pedir("pagos", { accion: "guardar", pago: { procesoId: pf.id, concepto: "x", importe: -1, fecha: HOY, pagado: true } })).body.campo, "importe");
paso("anular una factura pagada registra el reembolso (pago negativo «Reembolso factura <código>», hoy) y el cobrado queda en 0,00; sin proceso también; reembolso:false lo mantiene");

// con una línea de descuento y total > 0 sí se emite (al final: fecha de hoy, no altera la numeración ni los informes de arriba)
const fDesc = await borrador(HOY, { lineas: [{ concepto: "Consulta", precio: 5000 }, { concepto: "Descuento", precio: -1000 }], ivaPct: 21, irpfPct: 0 });
const fDescE = (await ok("facturas", { accion: "emitir", id: fDesc.id })).factura;
assert.deepEqual([fDescE.estado, fDescE.base, fDescE.total, !!fDescE.codigo], ["emitida", 4000, 4840, true]);
paso("factura con descuento (línea negativa) y total > 0 se emite");

// nada nuevo en claro en crm.db
sinClaro(path.join(base, "crm.db"), [...EN_CLARO, ...EN_CLARO_2], "leva 2:");
paso("crm.db sin nada de la leva 2 en claro (asesoría, modelos, facturas, contratos, consentimiento de IA)");

// copias .crmbak con las tablas nuevas
const copia2 = await ok("copia", { accion: "exportar" });
const bak2 = fs.readFileSync(path.join(base, "copias", copia2.archivo));
assert.ok(!bak2.includes("Valentina") && !bak2.includes("Asesoría Secreta"));
const fDespues = await borrador("2026-06-01");
await ok("modelos", { accion: "borrar", id: mPt.id, confirmado: true });
await ok("asesoria", { accion: "guardar", asesoria: { ...as, nombre: "Otra asesoría" } });
await ok("copia", { accion: "importar", archivo: copia2.archivo, clave: CLAVE, confirmado: true });
assert.equal((await pedir("facturas", { accion: "obtener", id: fDespues.id })).status, 404);
assert.equal((await ok("facturas", { accion: "obtener", id: fr.id })).factura.codigo, `R-${ANIO_HOY}-0001`);
assert.deepEqual((await ok("modelos", { accion: "listar" })).modelos.map(m => m.id), [mPt.id]);
assert.equal((await ok("asesoria", { accion: "obtener" })).asesoria.nombre, "Asesoría Secreta SL");
assert.equal((await ok("clientes", { accion: "obtener", id: cf.id })).cliente.consentimientoIa, true);
paso("copias .crmbak: llevan y restauran facturas, modelos, asesoría y consentimiento de IA (cifrados)");

// migración: un banco creado por la versión anterior (nombre, tipo, estado… en claro) se convierte al abrir el cofre
{
  let viejo = null;
  try { viejo = execFileSync("git", ["-C", AQUI, "show", "285279f:scripts/crm_local.mjs"], { stdio: ["ignore", "pipe", "ignore"] }).toString(); } catch {}
  if (!viejo) console.log("# sin git: se salta la prueba de migración");
  else {
    const homeViejo = fs.mkdtempSync("/tmp/crm-viejo-");
    fs.writeFileSync(path.join(homeViejo, "crm_viejo.mjs"), viejo);
    const enHome = (modulo, codigo) => JSON.parse(execFileSync(process.execPath, ["--input-type=module", "-e",
      `const { atenderCrm } = await import(${JSON.stringify(modulo)});
       const pedir = async (g, c) => { const d = Buffer.from(JSON.stringify(c)); let r; await atenderCrm({ req: { method: "POST", async *[Symbol.asyncIterator]() { yield d; } }, ruta: "/pc/crm/" + g, responder: (s, b) => { r = { s, b }; } }); if (r.s !== 200) throw new Error(g + "/" + c.accion + ": " + JSON.stringify(r.b)); return r.b; };
       const salida = await (async () => { ${codigo} })(); await new Promise(ok => setTimeout(ok, 200)); console.log(JSON.stringify(salida ?? {}));`],
      { env: { ...process.env, HOME: homeViejo, CLAVE }, stdio: ["ignore", "pipe", "inherit"] }).toString().trim().split("\n").pop());
    const ids = enHome(path.join(homeViejo, "crm_viejo.mjs"), `
      const clave = process.env.CLAVE;
      await pedir("cofre", { accion: "crear", clave });
      const c = (await pedir("clientes", { accion: "guardar", cliente: { nombre: "Lucía", apellidos: "Fernández Ortega", nacionalidad: "venezolana", idioma: "es",
        consentimiento: { fecha: "2026-12-01", finalidad: "gestión del expediente", version: "1" } } })).cliente;
      const p = (await pedir("procesos", { accion: "guardar", proceso: { clienteId: c.id, tipo: "reagrupación familiar", estado: "consulta", expediente: "EXP-VIEJO-7",
        oficina: "Oficina de Extranjería de Valencia", honorarios: 61000, fechas: { inicio: "2026-11-02" } } })).proceso;
      await pedir("procesos", { accion: "guardar", proceso: { ...p, estado: "requerimiento" } });
      await pedir("procesos", { accion: "requisitos", tipo: "reagrupación familiar", items: ["Libro de familia apostillado"] });
      await pedir("procesos", { accion: "tipos", tipos: ["reagrupación familiar", "arraigo laboral"] });
      const hoy = new Date().toISOString().slice(0, 10);
      const pl = (await pedir("plazos", { accion: "guardar", plazo: { procesoId: p.id, titulo: "Responder requerimiento", vence: hoy, tipo: "requerimiento" } })).plazo;
      await pedir("pagos", { accion: "guardar", pago: { procesoId: p.id, concepto: "Provisión de fondos", importe: 30000, fecha: hoy, metodo: "efectivo", pagado: true } });
      const pb = (await pedir("pagos", { accion: "guardar", pago: { procesoId: p.id, concepto: "Pago anulado", importe: 100, fecha: hoy, metodo: "bizum" } })).pago;
      await pedir("pagos", { accion: "borrar", id: pb.id });
      const d = (await pedir("documentos", { accion: "subir", procesoId: p.id, nombre: "libro_familia.pdf", tipo: "application/pdf", b64: Buffer.from("DOC-VIEJO").toString("base64") })).documento;
      await pedir("clientes", { accion: "nota", clienteId: c.id, texto: "Nota vieja" });
      return { c: c.id, p: p.id, d: d.id, pl: pl.id };`);
    const dbViejo = path.join(homeViejo, ".local/share/codestudio-crm/crm.db");
    const CLARO_VIEJO = ["Lucía", "lucia fernandez", "Fernández", "venezolana", "reagrupaci", "requerimiento", "EXP-VIEJO", "Oficina de Extranjería de Valencia",
      "Responder requerimiento", "Provisión", "efectivo", "Pago anulado", "libro_familia", "application/pdf", "Libro de familia", "arraigo laboral", "gestión del expediente"];
    const antes = fs.readFileSync(dbViejo);
    assert.ok(antes.includes("Lucía") && antes.includes("reagrupación familiar") && antes.includes("requerimiento")); paso("control: la versión anterior deja nombre, tipo y estado en claro");
    const r = enHome(path.join(AQUI, "crm_local.mjs"), `
      const clave = process.env.CLAVE, ids = ${JSON.stringify(ids)};
      await pedir("cofre", { accion: "abrir", clave });
      const cli = (await pedir("clientes", { accion: "obtener", id: ids.c })).cliente;
      const lista = (await pedir("clientes", { accion: "listar", buscar: "fernandez" })).clientes;
      const kanban = (await pedir("procesos", { accion: "listar", estado: "requerimiento" })).procesos;
      const prox = (await pedir("plazos", { accion: "proximos", dias: 3 })).plazos;
      const hist = (await pedir("clientes", { accion: "historial", clienteId: ids.c })).historial;
      const pagos = (await pedir("pagos", { accion: "resumen", mes: new Date().toISOString().slice(0, 7) }));
      const doc = await pedir("documentos", { accion: "descargar", id: ids.d });
      const req = await pedir("procesos", { accion: "requisitos", tipo: "reagrupación familiar" });
      const tipos = (await pedir("procesos", { accion: "tipos" })).tipos;
      const copias = (await pedir("copia", { accion: "listar" })).copias.map(c => c.archivo);
      // y otra vez: no se vuelve a migrar
      await pedir("cofre", { accion: "cerrar" }); await pedir("cofre", { accion: "abrir", clave });
      const copias2 = (await pedir("copia", { accion: "listar" })).copias.filter(c => c.archivo.includes("antes-migrar")).length;
      return { cli, lista: lista.map(c => [c.id, c.activos]), kanban: kanban.map(p => [p.id, p.tipo, p.oficina, p.honorarios, p.expediente, p.fechas.inicio, p.cliente.nombre]),
        prox: prox.map(p => [p.id, p.tipo, p.titulo, p.proceso.tipo, p.cliente.apellidos]), hist: hist.map(h => [h.resumen, h.detalle ?? null, h.texto ?? null]),
        pagos, doc: [doc.nombre, doc.tipo, Buffer.from(doc.b64, "base64").toString()], req, tipos, copias, copias2 };`);
    assert.deepEqual([r.cli.nombre, r.cli.apellidos, r.cli.nacionalidad, r.cli.idioma, r.cli.consentimiento.finalidad], ["Lucía", "Fernández Ortega", "venezolana", "es", "gestión del expediente"]);
    assert.deepEqual(r.lista, [[ids.c, 1]]);
    assert.deepEqual(r.kanban, [[ids.p, "reagrupación familiar", "Oficina de Extranjería de Valencia", 61000, "EXP-VIEJO-7", "2026-11-02", "Lucía"]]);
    assert.deepEqual(r.prox, [[ids.pl, "requerimiento", "Responder requerimiento", "reagrupación familiar", "Fernández Ortega"]]);
    assert.deepEqual([r.pagos.recibido, r.pagos.pendiente, r.pagos.pagos], [30000, 0, 1]);
    assert.deepEqual(r.doc, ["libro_familia.pdf", "application/pdf", "DOC-VIEJO"]);
    assert.deepEqual([r.req.items, r.req.editado], [["Libro de familia apostillado"], true]);
    assert.deepEqual(r.tipos, ["reagrupación familiar", "arraigo laboral"]);
    assert.ok(r.hist.some(([res, det]) => res === "Proceso actualizado" && det === "Proceso reagrupación familiar: consulta → requerimiento"));
    assert.ok(r.hist.some(([res, , txt]) => res === "Nota de atención" && txt === "Nota vieja"));
    assert.ok(r.hist.every(([res]) => !/reagrup|consulta|requerimiento|€|\d{4}-\d{2}/.test(res)), JSON.stringify(r.hist));
    assert.ok(r.copias.some(c => c.includes("antes-migrar"))); assert.equal(r.copias2, 1);
    paso("migración al abrir el cofre: datos, kanban, próximos, pagos, documentos, checklist e historial siguen iguales (y solo una vez)");
    sinClaro(dbViejo, CLARO_VIEJO, "tras migrar:");
    const tablas = execFileSync("python3", ["-c", `import sqlite3;c=sqlite3.connect(${JSON.stringify(dbViejo)});print(sorted(r[0] for r in c.execute("select name from sqlite_master where type='table'")));print(c.execute("pragma freelist_count").fetchone()[0])`]).toString();
    assert.match(tablas, /\['clientes', 'documentos', 'facturas', 'historial', 'meta', 'modelos', 'pagos', 'plazos', 'procesos'\]\n0\n/);
    assert.deepEqual(fs.readdirSync(path.dirname(dbViejo)).filter(f => f.endsWith("-journal")), []);
    paso("tras migrar: ningún nombre, tipo, estado, expediente ni concepto en claro (binario y strings), sin tabla requisitos y sin páginas libres (VACUUM)");
    // restaurar la copia «antes-migrar» (esquema 1) también la convierte
    const r2 = enHome(path.join(AQUI, "crm_local.mjs"), `
      await pedir("cofre", { accion: "abrir", clave: process.env.CLAVE });
      const archivo = (await pedir("copia", { accion: "listar" })).copias.find(c => c.archivo.includes("antes-migrar")).archivo;
      await pedir("copia", { accion: "importar", archivo, clave: process.env.CLAVE, confirmado: true });
      return { kanban: (await pedir("procesos", { accion: "listar", tipo: "reagrupación familiar" })).procesos.map(p => [p.estado, p.cliente.nombre]) };`);
    assert.deepEqual(r2.kanban, [["requerimiento", "Lucía"]]);
    sinClaro(dbViejo, CLARO_VIEJO, "tras importar copia vieja:"); paso("importar una copia de la versión anterior la convierte (nada en claro)");
    fs.rmSync(homeViejo, { recursive: true, force: true });
  }
}

// leva 1 (esquema 2, el banco que ya está en uso) -> leva 2 (esquema 3): abre sin cofre nuevo, gana tablas y columna, nada se pierde
{
  let leva1 = null;
  try { leva1 = execFileSync("git", ["-C", AQUI, "show", "d6cdfef:scripts/crm_local.mjs"], { stdio: ["ignore", "pipe", "ignore"] }).toString(); } catch {}
  if (!leva1) console.log("# sin git: se salta la prueba de migración de la leva 1");
  else {
    const homeL1 = fs.mkdtempSync("/tmp/crm-leva1-");
    fs.writeFileSync(path.join(homeL1, "crm_leva1.mjs"), leva1);
    const enHome = (modulo, codigo) => JSON.parse(execFileSync(process.execPath, ["--input-type=module", "-e",
      `const { atenderCrm } = await import(${JSON.stringify(modulo)});
       const pedir = async (g, c) => { const d = Buffer.from(JSON.stringify(c)); let r; await atenderCrm({ req: { method: "POST", async *[Symbol.asyncIterator]() { yield d; } }, ruta: "/pc/crm/" + g, responder: (s, b) => { r = { s, b }; } }); if (r.s !== 200) throw new Error(g + "/" + c.accion + ": " + JSON.stringify(r.b)); return r.b; };
       const salida = await (async () => { ${codigo} })(); await new Promise(ok => setTimeout(ok, 200)); console.log(JSON.stringify(salida ?? {}));`],
      { env: { ...process.env, HOME: homeL1, CLAVE }, stdio: ["ignore", "pipe", "inherit"] }).toString().trim().split("\n").pop());
    const dbL1 = path.join(homeL1, ".local/share/codestudio-crm/crm.db");
    const sql = consulta => execFileSync("python3", ["-c", `import sqlite3,json;c=sqlite3.connect(${JSON.stringify(dbL1)});print(json.dumps(${consulta}))`]).toString().trim();
    const ids = enHome(path.join(homeL1, "crm_leva1.mjs"), `
      const clave = process.env.CLAVE;
      await pedir("cofre", { accion: "crear", clave });
      const c = (await pedir("clientes", { accion: "guardar", cliente: { nombre: "Ismael", apellidos: "Benítez Duarte", nacionalidad: "paraguaya",
        documento: { tipo: "pasaporte", numero: "PY998877" }, direccion: "Calle Leva Uno 1" } })).cliente;
      const p = (await pedir("procesos", { accion: "guardar", proceso: { clienteId: c.id, tipo: "arraigo laboral", estado: "presentado", expediente: "EXP-LEVA1-3", honorarios: 50000 } })).proceso;
      await pedir("pagos", { accion: "guardar", pago: { procesoId: p.id, concepto: "Provisión leva uno", importe: 25000, fecha: "2026-11-20", metodo: "bizum", pagado: true } });
      const d = (await pedir("documentos", { accion: "subir", procesoId: p.id, nombre: "contrato_ismael.pdf", tipo: "application/pdf", b64: Buffer.from("DOC-LEVA1").toString("base64") })).documento;
      const copia = (await pedir("copia", { accion: "exportar" })).archivo;
      return { c: c.id, p: p.id, d: d.id, copia };`);
    assert.equal(sql(`[r[0] for r in c.execute("select name from sqlite_master where type='table' and name in ('facturas','modelos')")]`), "[]");
    assert.equal(sql(`c.execute("select valor from meta where clave='esquema'").fetchone()[0]`), '"2"');
    assert.ok(!sql(`[r[1] for r in c.execute("pragma table_info(clientes)")]`).includes("consentimiento_ia_c"));
    paso("control: el banco de la leva 1 (esquema 2) no tiene tablas de la leva 2");
    const r = enHome(path.join(AQUI, "crm_local.mjs"), `
      const clave = process.env.CLAVE, ids = ${JSON.stringify(ids)};
      await pedir("cofre", { accion: "abrir", clave });
      const antes = (await pedir("clientes", { accion: "obtener", id: ids.c })).cliente;
      const cli = (await pedir("clientes", { accion: "guardar", cliente: { ...antes, consentimientoIa: true } })).cliente;
      await pedir("asesoria", { accion: "guardar", asesoria: { nombre: "Asesoría Leva Uno", nif: "B87654321" } });
      const f = (await pedir("facturas", { accion: "guardar", factura: { clienteId: ids.c, procesoId: ids.p, fecha: "2026-12-01", lineas: [{ concepto: "Honorarios leva uno", precio: 50000 }], ivaPct: 21, irpfPct: 15 } })).factura;
      const e = (await pedir("facturas", { accion: "emitir", id: f.id })).factura;
      const modelos = (await pedir("modelos", { accion: "listar" })).modelos.length;
      const pagos = (await pedir("pagos", { accion: "resumen", mes: "2026-11" }));
      const doc = Buffer.from((await pedir("documentos", { accion: "descargar", id: ids.d })).b64, "base64").toString();
      const kanban = (await pedir("procesos", { accion: "listar", estado: "presentado" })).procesos.map(p => [p.id, p.tipo, p.expediente, p.cliente.nombre]);
      const copias = (await pedir("copia", { accion: "listar" })).copias.filter(c => c.archivo.includes("antes-migrar")).length;
      return { antes: [antes.nombre, antes.documento.numero, antes.consentimientoIa, antes.consentimientoIaFecha], ia: cli.consentimientoIa, codigo: e.codigo, total: e.total, modelos, recibido: pagos.recibido, doc, kanban, copias };`);
    assert.deepEqual(r.antes, ["Ismael", "PY998877", false, null]); assert.equal(r.ia, true);
    assert.deepEqual([r.codigo, r.total, r.modelos, r.recibido, r.doc, r.copias], ["A-2026-0001", 53000, 1, 25000, "DOC-LEVA1", 0]);
    assert.deepEqual(r.kanban, [[ids.p, "arraigo laboral", "EXP-LEVA1-3", "Ismael"]]);
    assert.equal(sql(`c.execute("select valor from meta where clave='esquema'").fetchone()[0]`), '"3"');
    assert.ok(sql(`[r[1] for r in c.execute("pragma table_info(clientes)")]`).includes("consentimiento_ia_c"));
    assert.equal(sql(`c.execute("pragma foreign_key_check").fetchall()`), "[]");
    paso("banco de la leva 1 abre con la leva 2: mismos datos, consentimientoIa=false, factura, modelos y pagos funcionan; esquema 3 sin copia «antes-migrar» (solo añade)");
    const r2 = enHome(path.join(AQUI, "crm_local.mjs"), `
      const clave = process.env.CLAVE, ids = ${JSON.stringify(ids)};
      await pedir("cofre", { accion: "abrir", clave });
      await pedir("copia", { accion: "importar", archivo: ids.copia, clave, confirmado: true });
      const facturas = (await pedir("facturas", { accion: "listar" })).facturas.length;
      const cli = (await pedir("clientes", { accion: "obtener", id: ids.c })).cliente;
      await pedir("asesoria", { accion: "guardar", asesoria: { nombre: "Asesoría Leva Uno", nif: "B87654321" } });
      const f = (await pedir("facturas", { accion: "guardar", factura: { clienteId: ids.c, fecha: "2026-12-02", lineas: [{ concepto: "Otra", precio: 100 }] } })).factura;
      const codigo = (await pedir("facturas", { accion: "emitir", id: f.id })).factura.codigo;
      return { facturas, ia: cli.consentimientoIa, codigo };`);
    assert.deepEqual(r2, { facturas: 0, ia: false, codigo: "A-2026-0001" });
    sinClaro(dbL1, ["Ismael", "Benítez", "paraguaya", "PY998877", "Calle Leva Uno", "arraigo laboral", "presentado", "EXP-LEVA1", "Provisión leva",
      "contrato_ismael", "Asesoría Leva Uno", "B87654321", "Honorarios leva uno", "A-2026-0001", "Contrato de prestación"], "leva 1 -> 2:");
    paso("restaurar una copia .crmbak de la leva 1 también funciona (tablas nuevas vacías); nada en claro en crm.db");
    fs.rmSync(homeL1, { recursive: true, force: true });
  }
}

// rutas
assert.equal((await pedir("nada", { accion: "x" })).status, 404);
assert.equal((await pedir("clientes", { accion: "__proto__" })).status, 400);
assert.equal((await pedir("clientes", { accion: "obtener", id: "../../etc" })).status, 400); paso("rutas y acciones desconocidas");
console.log(`\n${n} pruebas pasaron`);
