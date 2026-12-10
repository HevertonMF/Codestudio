// CRM de la asesoría de inmigración (España) — leva 1: almacenamiento local cifrado, servido por la puente en /pc/crm/…
// Son datos personales sensibles (RGPD): todo queda en este PC, nada va a IAs ni a internet.
//
// Dónde: ~/.local/share/codestudio-crm/ (carpeta 0700, archivos 0600), fuera de cualquier proyecto y de Git.
//   crm.db            SQLite (node:sqlite, Node 22; sin él la ruta responde 503 «sin_sqlite»)
//   docs/<id>.bin     documentos adjuntos, cifrados
//   copias/*.crmbak   copias de seguridad cifradas (se guardan las 10 últimas)
//
// Cofre: la clave maestra pasa por scrypt (N=2^17, r=8, p=1, sal aleatoria de 16 bytes guardada en «meta») y da una clave
// AES-256-GCM que vive SOLO en la memoria de este proceso. Se cierra sola tras 15 min sin uso y al reiniciar el ayudante.
// La clave maestra nunca se guarda ni se registra. No hay recuperación: sin la clave los datos no se pueden abrir.
// 5 errores seguidos -> espera creciente (30 s, 60 s, 120 s… hasta 1 h), guardada en el banco para que reiniciar no la borre.
//
// Qué va cifrado (campo a campo, AES-256-GCM, nonce aleatorio de 12 bytes, AAD = «tabla:campo:id» para que un valor no se
// pueda mover a otra fila): documento (tipo y número), nacionalidad, nacimiento, teléfono, e-mail, dirección, observaciones,
// nº de expediente, notas del proceso, título del plazo, nombre del documento y su contenido, concepto del pago y las notas de
// atención. Qué queda en claro (hace falta para buscar, ordenar y filtrar en SQL): ids aleatorios, nombre y apellidos, idioma,
// consentimiento (fecha, finalidad, versión), tipo y estado del proceso, oficina, fechas, honorarios e importes, tipo/vence/hecho
// del plazo, tipo MIME y tamaño de los documentos, método y estado del pago, y el historial (que nunca lleva datos sensibles).
// Aun así, todas las rutas (menos el estado del cofre) exigen el cofre abierto.
import crypto from "node:crypto";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";

// ---- rutas (se calculan cada vez: las pruebas cambian HOME) ----
const base = () => path.join(os.homedir(), ".local", "share", "codestudio-crm");
const rutaDb = () => path.join(base(), "crm.db");
const carpetaDocs = () => path.join(base(), "docs");
const carpetaCopias = () => path.join(base(), "copias");

const KDF = { n: 2 ** 17, r: 8, p: 1 };
const MIN_CLAVE = 12, MAX_CLAVE = 1024;
const INACTIVIDAD = 15 * 60_000;
const MAX_DOC = 25 * 1024 * 1024, MAX_CUERPO_DOC = 36_000_000, MAX_CUERPO = 1_000_000;
const MAX_COPIAS = 10, CADA_COPIA = 24 * 3600_000;
const VERIFICADOR = "codestudio-crm-v1";
const AVISO_SIN_RECUPERACION = "No hay recuperación de la clave maestra: si la olvidas, los datos del CRM no se pueden abrir. Guárdala en un lugar seguro.";

const fallo = (mensaje, status, extra) => Object.assign(new Error(mensaje), { status, extra });

// ---- carpeta y permisos ----
function prepararCarpetas() {
  for (const c of [base(), carpetaDocs(), carpetaCopias()]) {
    fs.mkdirSync(c, { recursive: true, mode: 0o700 });
    fs.chmodSync(c, 0o700);
  }
}
function escribirPrivado(ruta, datos) {   // escritura atómica y 0600
  const tmp = `${ruta}.tmp-${process.pid}-${crypto.randomBytes(4).toString("hex")}`;
  fs.writeFileSync(tmp, datos, { mode: 0o600 });
  fs.renameSync(tmp, ruta);
}

// ---- banco ----
let sqlite = null, db = null;
async function cargarSqlite() {
  if (sqlite) return sqlite;
  // import dinámico: el Electron (Node 20) no trae node:sqlite y la puente entera no debe caer por eso
  const avisos = process.emitWarning;
  process.emitWarning = (w, ...r) => (String(w).includes("SQLite") ? undefined : avisos.call(process, w, ...r));
  try { sqlite = await import("node:sqlite"); } catch { throw fallo("sin_sqlite", 503); } finally { process.emitWarning = avisos; }
  return sqlite;
}
const ESQUEMA = `
CREATE TABLE IF NOT EXISTS meta (clave TEXT PRIMARY KEY, valor TEXT NOT NULL);
CREATE TABLE IF NOT EXISTS clientes (
  id TEXT PRIMARY KEY, nombre TEXT NOT NULL, apellidos TEXT NOT NULL DEFAULT '', busqueda TEXT NOT NULL DEFAULT '',
  idioma TEXT NOT NULL DEFAULT '', consentimiento TEXT NOT NULL DEFAULT '{}',
  documento_c TEXT, nacionalidad_c TEXT, nacimiento_c TEXT, telefono_c TEXT, email_c TEXT, direccion_c TEXT, observaciones_c TEXT,
  creado TEXT NOT NULL, actualizado TEXT NOT NULL);
CREATE TABLE IF NOT EXISTS procesos (
  id TEXT PRIMARY KEY, cliente_id TEXT NOT NULL REFERENCES clientes(id), tipo TEXT NOT NULL, estado TEXT NOT NULL,
  expediente_c TEXT, oficina TEXT NOT NULL DEFAULT '', inicio TEXT, presentacion TEXT, resolucion TEXT,
  honorarios INTEGER NOT NULL DEFAULT 0, notas_c TEXT, creado TEXT NOT NULL, actualizado TEXT NOT NULL);
CREATE INDEX IF NOT EXISTS procesos_cliente ON procesos(cliente_id);
CREATE TABLE IF NOT EXISTS plazos (
  id TEXT PRIMARY KEY, proceso_id TEXT NOT NULL REFERENCES procesos(id), titulo_c TEXT, vence TEXT NOT NULL, tipo TEXT NOT NULL,
  hecho INTEGER NOT NULL DEFAULT 0, creado TEXT NOT NULL, actualizado TEXT NOT NULL);
CREATE INDEX IF NOT EXISTS plazos_vence ON plazos(vence);
CREATE TABLE IF NOT EXISTS documentos (
  id TEXT PRIMARY KEY, proceso_id TEXT NOT NULL REFERENCES procesos(id), nombre_c TEXT, tipo TEXT NOT NULL, tamano INTEGER NOT NULL,
  creado TEXT NOT NULL);
CREATE TABLE IF NOT EXISTS pagos (
  id TEXT PRIMARY KEY, proceso_id TEXT NOT NULL REFERENCES procesos(id), concepto_c TEXT, importe INTEGER NOT NULL, fecha TEXT NOT NULL,
  metodo TEXT NOT NULL DEFAULT '', pagado INTEGER NOT NULL DEFAULT 0, creado TEXT NOT NULL, actualizado TEXT NOT NULL);
CREATE TABLE IF NOT EXISTS historial (
  id TEXT PRIMARY KEY, cliente_id TEXT, fecha TEXT NOT NULL, entidad TEXT NOT NULL, entidad_id TEXT NOT NULL, accion TEXT NOT NULL,
  resumen TEXT NOT NULL DEFAULT '', texto_c TEXT);
CREATE INDEX IF NOT EXISTS historial_cliente ON historial(cliente_id);
CREATE TABLE IF NOT EXISTS requisitos (tipo TEXT PRIMARY KEY, items TEXT NOT NULL);
`;
async function abrirDb() {
  if (db) return db;
  const { DatabaseSync } = await cargarSqlite();
  prepararCarpetas();
  const ruta = rutaDb();
  if (!fs.existsSync(ruta)) fs.closeSync(fs.openSync(ruta, "a", 0o600));
  fs.chmodSync(ruta, 0o600);
  db = new DatabaseSync(ruta);
  // secure_delete: lo borrado se sobrescribe con ceros (el «borrar» del RGPD no deja restos en el archivo)
  db.exec("PRAGMA foreign_keys = ON; PRAGMA secure_delete = ON; PRAGMA journal_mode = DELETE;");
  db.exec(ESQUEMA);
  return db;
}
function cerrarDb() { try { db?.close(); } catch {} db = null; }
const leerMeta = clave => db.prepare("SELECT valor FROM meta WHERE clave = ?").get(clave)?.valor ?? null;
const ponerMeta = (clave, valor) => db.prepare("INSERT INTO meta (clave, valor) VALUES (?, ?) ON CONFLICT(clave) DO UPDATE SET valor = excluded.valor").run(clave, String(valor));
function transaccion(fn) {
  db.exec("BEGIN IMMEDIATE");
  try { const r = fn(); db.exec("COMMIT"); return r; } catch (e) { try { db.exec("ROLLBACK"); } catch {} throw e; }
}

// ---- cifrado ----
let llave = null, ultimoUso = 0, abriendo = false;
const derivar = (clave, kdf) => new Promise((ok, mal) =>
  crypto.scrypt(String(clave).normalize("NFC"), Buffer.from(kdf.sal, "base64"), 32, { N: kdf.n, r: kdf.r, p: kdf.p, maxmem: 512 * 1024 * 1024 },
    (e, k) => (e ? mal(e) : ok(k))));
function cifrarCon(k, texto, aad) {
  const nonce = crypto.randomBytes(12), c = crypto.createCipheriv("aes-256-gcm", k, nonce);
  c.setAAD(Buffer.from(aad));
  const datos = Buffer.concat([c.update(Buffer.isBuffer(texto) ? texto : Buffer.from(String(texto), "utf8")), c.final()]);
  return Buffer.concat([nonce, c.getAuthTag(), datos]);
}
function descifrarCon(k, caja, aad) {
  const d = crypto.createDecipheriv("aes-256-gcm", k, caja.subarray(0, 12));
  d.setAAD(Buffer.from(aad)); d.setAuthTag(caja.subarray(12, 28));
  return Buffer.concat([d.update(caja.subarray(28)), d.final()]);
}
// un campo: null/"" se guardan como NULL; lo demás como «v1.<base64>»
function cifrar(tabla, campo, id, valor) {
  if (valor == null || valor === "") return null;
  return "v1." + cifrarCon(usarLlave(), JSON.stringify(valor), `${tabla}:${campo}:${id}`).toString("base64");
}
function descifrar(tabla, campo, id, guardado) {
  if (guardado == null) return null;
  if (!String(guardado).startsWith("v1.")) throw fallo("corrupto", 500);
  return JSON.parse(descifrarCon(usarLlave(), Buffer.from(String(guardado).slice(3), "base64"), `${tabla}:${campo}:${id}`).toString("utf8"));
}
function usarLlave() {
  if (!llave || Date.now() - ultimoUso > INACTIVIDAD) { cerrarCofre(); throw fallo("cerrado", 423); }
  ultimoUso = Date.now();
  return llave;
}
function cerrarCofre() { if (llave) llave.fill(0); llave = null; ultimoUso = 0; }
setInterval(() => { if (llave && Date.now() - ultimoUso > INACTIVIDAD) cerrarCofre(); }, 30_000).unref();

// ---- cofre: estado / crear / abrir / cerrar ----
function leerKdf() { const t = leerMeta("kdf"); return t ? JSON.parse(t) : null; }
function esperaRestante() { return Math.max(0, Math.ceil((Number(leerMeta("espera_hasta") || 0) - Date.now()) / 1000)); }
function estadoCofre() {
  const creado = !!leerKdf(), abierto = !!llave && Date.now() - ultimoUso <= INACTIVIDAD;
  if (!abierto && llave) cerrarCofre();
  return { creado, abierto, bloqueaEn: abierto ? new Date(ultimoUso + INACTIVIDAD).toISOString() : null,
    esperaSegundos: esperaRestante(), ultimaCopia: leerMeta("ultima_copia") };
}
function validarClave(clave) {
  if (typeof clave !== "string" || clave.length > MAX_CLAVE) throw fallo("datos", 400, { campo: "clave" });
  return clave;
}
async function crearCofre(clave) {
  validarClave(clave);
  if ([...clave].length < MIN_CLAVE) throw fallo("clave_corta", 400, { minimo: MIN_CLAVE });
  if (leerKdf()) throw fallo("existe", 409);
  if (abriendo) throw fallo("ocupado", 409);
  abriendo = true;
  try {
    const kdf = { ...KDF, sal: crypto.randomBytes(16).toString("base64") }, k = await derivar(clave, kdf);
    if (leerKdf()) { k.fill(0); throw fallo("existe", 409); }
    transaccion(() => {
      ponerMeta("kdf", JSON.stringify(kdf));
      ponerMeta("verificador", cifrarCon(k, VERIFICADOR, "meta:verificador").toString("base64"));
      ponerMeta("version", 1);
      ponerMeta("fallos", 0);
    });
    llave = k; ultimoUso = Date.now();
    return { ok: true, sinRecuperacion: true, aviso: AVISO_SIN_RECUPERACION, ...estadoCofre() };
  } finally { abriendo = false; }
}
// comprueba una clave contra un kdf+verificador; cuenta los fallos (también al importar una copia)
async function comprobarClave(clave, kdf, verificador) {
  const espera = esperaRestante();
  if (espera > 0) throw fallo("espera", 429, { segundos: espera });
  if (abriendo) throw fallo("ocupado", 409);
  abriendo = true;
  try {
    const k = await derivar(clave, kdf);
    try { if (descifrarCon(k, Buffer.from(verificador, "base64"), "meta:verificador").toString() === VERIFICADOR) { ponerMeta("fallos", 0); ponerMeta("espera_hasta", 0); return k; } }
    catch {}
    k.fill(0);
    const fallos = Number(leerMeta("fallos") || 0) + 1;
    ponerMeta("fallos", fallos);
    if (fallos >= 5) ponerMeta("espera_hasta", Date.now() + Math.min(3600, 30 * 2 ** (fallos - 5)) * 1000);
    throw fallo("clave", 401, { intentosAntesDeEspera: Math.max(0, 5 - fallos), esperaSegundos: esperaRestante() });
  } finally { abriendo = false; }
}
async function abrirCofre(clave) {
  validarClave(clave);
  const kdf = leerKdf();
  if (!kdf) throw fallo("sin_cofre", 404);
  const k = await comprobarClave(clave, kdf, leerMeta("verificador"));
  cerrarCofre(); llave = k; ultimoUso = Date.now();
  setTimeout(() => { try { copiaAutomatica(); } catch {} }, 50).unref();   // copia diaria al abrir
  return { ok: true, ...estadoCofre() };
}

// ---- validación ----
const ID = /^[A-Za-z0-9_-]{16}$/;
const nuevoId = () => crypto.randomBytes(12).toString("base64url");
const ahora = () => new Date().toISOString();
function texto(v, campo, max, { requerido = false } = {}) {
  if (v == null || v === "") { if (requerido) throw fallo("datos", 400, { campo }); return ""; }
  if (typeof v !== "string" || v.length > max) throw fallo("datos", 400, { campo });
  return v.trim();
}
function id(v, campo = "id") { if (typeof v !== "string" || !ID.test(v)) throw fallo("datos", 400, { campo }); return v; }
function enumerado(v, campo, lista, { requerido = true } = {}) {
  if ((v == null || v === "") && !requerido) return "";
  if (!lista.includes(v)) throw fallo("datos", 400, { campo });
  return v;
}
function fecha(v, campo, { requerido = false } = {}) {   // AAAA-MM-DD
  if (v == null || v === "") { if (requerido) throw fallo("datos", 400, { campo }); return null; }
  if (typeof v !== "string" || !/^\d{4}-\d{2}-\d{2}$/.test(v) || Number.isNaN(Date.parse(v + "T00:00:00Z"))) throw fallo("datos", 400, { campo });
  return v;
}
function fechaHora(v, campo) {   // AAAA-MM-DD o AAAA-MM-DDTHH:MM (hora local); solo fecha = fin del día
  if (typeof v !== "string") throw fallo("datos", 400, { campo });
  if (/^\d{4}-\d{2}-\d{2}$/.test(v)) v += "T23:59";
  if (!/^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}$/.test(v) || Number.isNaN(Date.parse(v))) throw fallo("datos", 400, { campo });
  return v;
}
function entero(v, campo, { min = 0, max = 1e11 } = {}) {
  if (!Number.isSafeInteger(v) || v < min || v > max) throw fallo("datos", 400, { campo });
  return v;
}
function booleano(v, campo) { if (v == null) return false; if (typeof v !== "boolean") throw fallo("datos", 400, { campo }); return v; }
const normalizar = t => String(t).normalize("NFD").replace(/[̀-ͯ]/g, "").toLowerCase();
const horaLocal = (d = new Date()) => {
  const p = n => String(n).padStart(2, "0");
  return `${d.getFullYear()}-${p(d.getMonth() + 1)}-${p(d.getDate())}T${p(d.getHours())}:${p(d.getMinutes())}`;
};

// ---- listas editables ----
export const TIPOS_PROCESO = ["arraigo social", "arraigo laboral", "arraigo familiar", "arraigo sociolaboral", "arraigo socioformativo",
  "reagrupación familiar", "estancia por estudios", "residencia no lucrativa", "nómada digital", "tarjeta familiar UE",
  "nacionalidad española", "homologación/equivalencia de títulos", "renovación", "NIE/TIE", "recurso", "otro"];
export const ESTADOS_PROCESO = ["consulta", "documentación", "presentado", "requerimiento", "resuelto favorable", "resuelto desfavorable", "recurso", "archivado"];
const TIPOS_DOCUMENTO = ["pasaporte", "NIE", "DNI", "otro"];
const TIPOS_PLAZO = ["requerimiento", "cita", "renovación", "recurso", "otro"];
// Lista de partida para el checklist (cada tipo se puede editar; conviene revisarla con la normativa vigente)
const COMUNES = ["Pasaporte completo en vigor (todas las páginas)", "Formulario oficial (modelo EX) firmado", "Justificante de la tasa (modelo 790)"];
const REQUISITOS_BASE = {
  "arraigo social": [...COMUNES, "Certificado de empadronamiento histórico", "Antecedentes penales del país de origen (apostillados y traducidos)", "Informe de inserción social o prueba de vínculos familiares", "Contrato de trabajo o medios económicos"],
  "arraigo laboral": [...COMUNES, "Certificado de empadronamiento histórico", "Antecedentes penales del país de origen (apostillados y traducidos)", "Prueba de la relación laboral"],
  "arraigo familiar": [...COMUNES, "Partida de nacimiento o libro de familia", "Documento del familiar español o residente", "Antecedentes penales del país de origen (apostillados y traducidos)"],
  "arraigo sociolaboral": [...COMUNES, "Certificado de empadronamiento histórico", "Antecedentes penales del país de origen (apostillados y traducidos)", "Contrato de trabajo firmado"],
  "arraigo socioformativo": [...COMUNES, "Certificado de empadronamiento histórico", "Antecedentes penales del país de origen (apostillados y traducidos)", "Matrícula en la formación"],
  "reagrupación familiar": [...COMUNES, "Documentos que prueban el parentesco", "Medios económicos del reagrupante", "Vivienda adecuada (informe)", "Seguro médico"],
  "estancia por estudios": [...COMUNES, "Carta de admisión del centro", "Seguro médico sin copagos", "Medios económicos"],
  "residencia no lucrativa": [...COMUNES, "Medios económicos suficientes", "Seguro médico sin copagos", "Certificado médico", "Antecedentes penales"],
  "nómada digital": [...COMUNES, "Contrato o relación con empresa extranjera", "Título o experiencia profesional", "Medios económicos", "Seguro médico"],
  "tarjeta familiar UE": [...COMUNES, "Documento del ciudadano UE", "Prueba del vínculo familiar", "Certificado de registro del ciudadano UE"],
  "nacionalidad española": ["Pasaporte en vigor", "Tarjeta de residencia", "Partida de nacimiento (apostillada y traducida)", "Antecedentes penales del país de origen y de España", "Certificado de empadronamiento", "DELE A2 y CCSE (si corresponde)", "Justificante de la tasa"],
  "homologación/equivalencia de títulos": ["Pasaporte o NIE", "Título (copia compulsada, apostillada y traducida)", "Certificado académico de notas", "Justificante de la tasa"],
  "renovación": ["Pasaporte en vigor", "TIE actual", "Formulario oficial (modelo EX) firmado", "Justificante de la tasa (modelo 790)", "Prueba de que se cumplen los requisitos"],
  "NIE/TIE": ["Pasaporte en vigor", "Formulario EX-15 o EX-17", "Justificante de la tasa (modelo 790)", "Fotografía", "Cita previa"],
  "recurso": ["Resolución recurrida", "Escrito de recurso", "Pruebas que se aportan"],
  "otro": [],
};
function tiposProceso() { const t = leerMeta("tipos_proceso"); return t ? JSON.parse(t) : TIPOS_PROCESO; }
function requisitos(tipo, items) {
  tipo = texto(tipo, "tipo", 80, { requerido: true });
  if (items !== undefined) {
    if (!Array.isArray(items) || items.length > 100) throw fallo("datos", 400, { campo: "items" });
    const limpios = items.map((x, i) => texto(x, `items.${i}`, 300, { requerido: true }));
    db.prepare("INSERT INTO requisitos (tipo, items) VALUES (?, ?) ON CONFLICT(tipo) DO UPDATE SET items = excluded.items").run(tipo, JSON.stringify(limpios));
    anotar(null, "requisitos", tipo.slice(0, 16), "guardar", `Checklist editado: ${tipo}`);
  }
  const fila = db.prepare("SELECT items FROM requisitos WHERE tipo = ?").get(tipo);
  return { tipo, items: fila ? JSON.parse(fila.items) : (REQUISITOS_BASE[tipo] || []), editado: !!fila };
}

// ---- historial (auditoría: nunca lleva datos sensibles en claro) ----
function anotar(clienteId, entidad, entidadId, accion, resumen, textoCifrable) {
  const hid = nuevoId();
  db.prepare("INSERT INTO historial (id, cliente_id, fecha, entidad, entidad_id, accion, resumen, texto_c) VALUES (?, ?, ?, ?, ?, ?, ?, ?)")
    .run(hid, clienteId, ahora(), entidad, entidadId, accion, String(resumen).slice(0, 300), textoCifrable ? cifrar("historial", "texto", hid, textoCifrable) : null);
  return hid;
}
const clienteDeProceso = pid => db.prepare("SELECT cliente_id FROM procesos WHERE id = ?").get(pid)?.cliente_id;
function exigirProceso(pid) { const c = clienteDeProceso(id(pid, "procesoId")); if (!c) throw fallo("no_existe", 404); return c; }

// ---- clientes ----
const CAMPOS_CLIENTE = ["documento", "nacionalidad", "nacimiento", "telefono", "email", "direccion", "observaciones"];
function filaACliente(f, { completo = true } = {}) {
  const c = { id: f.id, nombre: f.nombre, apellidos: f.apellidos, idioma: f.idioma, consentimiento: JSON.parse(f.consentimiento || "{}"), creado: f.creado, actualizado: f.actualizado };
  if (completo) for (const k of CAMPOS_CLIENTE) c[k] = descifrar("clientes", k, f.id, f[`${k}_c`]) ?? (k === "documento" ? { tipo: "", numero: "" } : "");
  return c;
}
function validarCliente(c) {
  if (!c || typeof c !== "object" || Array.isArray(c)) throw fallo("datos", 400, { campo: "cliente" });
  const doc = c.documento ?? {};
  if (typeof doc !== "object" || Array.isArray(doc)) throw fallo("datos", 400, { campo: "documento" });
  const cons = c.consentimiento ?? {};
  if (typeof cons !== "object" || Array.isArray(cons)) throw fallo("datos", 400, { campo: "consentimiento" });
  const email = texto(c.email, "email", 254);
  if (email && !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) throw fallo("datos", 400, { campo: "email" });
  const telefono = texto(c.telefono, "telefono", 40);
  if (telefono && !/^[+\d][\d\s().-]{3,39}$/.test(telefono)) throw fallo("datos", 400, { campo: "telefono" });
  return {
    id: c.id == null || c.id === "" ? null : id(c.id),
    nombre: texto(c.nombre, "nombre", 120, { requerido: true }), apellidos: texto(c.apellidos, "apellidos", 160),
    documento: { tipo: enumerado(doc.tipo, "documento.tipo", TIPOS_DOCUMENTO, { requerido: false }), numero: texto(doc.numero, "documento.numero", 40) },
    nacionalidad: texto(c.nacionalidad, "nacionalidad", 80), nacimiento: fecha(c.nacimiento, "nacimiento") ?? "",
    telefono, email, direccion: texto(c.direccion, "direccion", 400), idioma: texto(c.idioma, "idioma", 40),
    consentimiento: { fecha: fecha(cons.fecha, "consentimiento.fecha"), finalidad: texto(cons.finalidad, "consentimiento.finalidad", 300), version: texto(cons.version, "consentimiento.version", 40) },
    observaciones: texto(c.observaciones, "observaciones", 20_000),
  };
}
function guardarCliente(entrada) {
  const c = validarCliente(entrada), t = ahora();
  return transaccion(() => {
    const existe = c.id && db.prepare("SELECT id FROM clientes WHERE id = ?").get(c.id);
    if (c.id && !existe) throw fallo("no_existe", 404);
    const cid = c.id || nuevoId();
    const cif = Object.fromEntries(CAMPOS_CLIENTE.map(k => [k, cifrar("clientes", k, cid, k === "documento" ? (c.documento.numero || c.documento.tipo ? c.documento : null) : c[k])]));
    const busqueda = normalizar(`${c.nombre} ${c.apellidos}`);
    if (existe) {
      db.prepare(`UPDATE clientes SET nombre=?, apellidos=?, busqueda=?, idioma=?, consentimiento=?, documento_c=?, nacionalidad_c=?, nacimiento_c=?,
        telefono_c=?, email_c=?, direccion_c=?, observaciones_c=?, actualizado=? WHERE id=?`)
        .run(c.nombre, c.apellidos, busqueda, c.idioma, JSON.stringify(c.consentimiento), cif.documento, cif.nacionalidad, cif.nacimiento,
          cif.telefono, cif.email, cif.direccion, cif.observaciones, t, cid);
      anotar(cid, "cliente", cid, "actualizar", "Ficha del cliente actualizada");
    } else {
      db.prepare(`INSERT INTO clientes (id, nombre, apellidos, busqueda, idioma, consentimiento, documento_c, nacionalidad_c, nacimiento_c, telefono_c,
        email_c, direccion_c, observaciones_c, creado, actualizado) VALUES (?,?,?,?,?,?,?,?,?,?,?,?,?,?,?)`)
        .run(cid, c.nombre, c.apellidos, busqueda, c.idioma, JSON.stringify(c.consentimiento), cif.documento, cif.nacionalidad, cif.nacimiento,
          cif.telefono, cif.email, cif.direccion, cif.observaciones, t, t);
      anotar(cid, "cliente", cid, "crear", "Cliente creado");
    }
    return { cliente: filaACliente(db.prepare("SELECT * FROM clientes WHERE id = ?").get(cid)) };
  });
}
function listarClientes(buscar) {
  usarLlave();
  const q = buscar == null || buscar === "" ? "" : normalizar(texto(buscar, "buscar", 120));
  const filas = db.prepare(`SELECT c.*, (SELECT COUNT(*) FROM procesos p WHERE p.cliente_id = c.id) AS procesos,
    (SELECT COUNT(*) FROM procesos p WHERE p.cliente_id = c.id AND p.estado NOT IN ('archivado','resuelto favorable','resuelto desfavorable')) AS activos
    FROM clientes c ORDER BY c.busqueda`).all();
  const salida = [];
  for (const f of filas) {
    if (q && !f.busqueda.includes(q)) {
      // también por nº de documento, teléfono o e-mail: se descifran en memoria (nunca hay índice en claro de esos datos)
      const extra = [descifrar("clientes", "documento", f.id, f.documento_c)?.numero, descifrar("clientes", "telefono", f.id, f.telefono_c),
        descifrar("clientes", "email", f.id, f.email_c)].filter(Boolean).map(normalizar);
      const qCompacto = q.replace(/[\s.-]/g, "");
      if (!extra.some(x => x.includes(q) || (qCompacto && x.replace(/[\s.-]/g, "").includes(qCompacto)))) continue;
    }
    salida.push({ ...filaACliente(f, { completo: false }), procesos: f.procesos, activos: f.activos });
  }
  return { clientes: salida };
}
function obtenerCliente(cid) {
  const f = db.prepare("SELECT * FROM clientes WHERE id = ?").get(id(cid));
  if (!f) throw fallo("no_existe", 404);
  return { cliente: filaACliente(f) };
}
// RGPD (derecho de supresión): borra de verdad el cliente, sus procesos, plazos, pagos, documentos (y sus .bin) e historial.
// Queda solo un evento anónimo «cliente borrado» (sin nombre ni datos) para la auditoría. Las copias .crmbak anteriores
// todavía lo contienen hasta que roten (10) o se borren con /pc/crm/copia {accion:"borrar"}.
function borrarCliente(cid, confirmado) {
  id(cid);
  if (confirmado !== true) throw fallo("confirmar", 428);
  const archivos = transaccion(() => {
    if (!db.prepare("SELECT id FROM clientes WHERE id = ?").get(cid)) throw fallo("no_existe", 404);
    const docs = db.prepare("SELECT d.id FROM documentos d JOIN procesos p ON p.id = d.proceso_id WHERE p.cliente_id = ?").all(cid).map(x => x.id);
    const sub = "SELECT id FROM procesos WHERE cliente_id = ?";
    db.prepare(`DELETE FROM documentos WHERE proceso_id IN (${sub})`).run(cid);
    db.prepare(`DELETE FROM plazos WHERE proceso_id IN (${sub})`).run(cid);
    db.prepare(`DELETE FROM pagos WHERE proceso_id IN (${sub})`).run(cid);
    db.prepare("DELETE FROM historial WHERE cliente_id = ?").run(cid);
    db.prepare("DELETE FROM procesos WHERE cliente_id = ?").run(cid);
    db.prepare("DELETE FROM clientes WHERE id = ?").run(cid);
    anotar(null, "cliente", cid, "borrar", "Cliente borrado con todos sus datos (RGPD)");
    return docs;
  });
  for (const d of archivos) borrarBin(d);
  return { ok: true, documentosBorrados: archivos.length };
}
// RGPD (acceso y portabilidad): todo lo del cliente en un JSON legible
function exportarCliente(cid) {
  const { cliente } = obtenerCliente(cid);
  const procesos = db.prepare("SELECT * FROM procesos WHERE cliente_id = ? ORDER BY creado").all(cid).map(filaAProceso);
  const ids = procesos.map(p => p.id);
  const porProceso = (tabla, conv) => ids.flatMap(pid => db.prepare(`SELECT * FROM ${tabla} WHERE proceso_id = ? ORDER BY creado`).all(pid).map(conv));
  return {
    exportado: ahora(), formato: "codestudio-crm/cliente-v1", cliente, procesos,
    plazos: porProceso("plazos", filaAPlazo), pagos: porProceso("pagos", filaAPago),
    documentos: porProceso("documentos", filaADocumento),
    historial: historialCliente(cid).historial,
  };
}

// ---- procesos ----
function filaAProceso(f) {
  return { id: f.id, clienteId: f.cliente_id, tipo: f.tipo, estado: f.estado, expediente: descifrar("procesos", "expediente", f.id, f.expediente_c) ?? "",
    oficina: f.oficina, fechas: { inicio: f.inicio, presentacion: f.presentacion, resolucion: f.resolucion }, honorarios: f.honorarios,
    notas: descifrar("procesos", "notas", f.id, f.notas_c) ?? "", creado: f.creado, actualizado: f.actualizado };
}
function guardarProceso(p) {
  if (!p || typeof p !== "object" || Array.isArray(p)) throw fallo("datos", 400, { campo: "proceso" });
  const pid = p.id == null || p.id === "" ? null : id(p.id), cid = id(p.clienteId, "clienteId");
  const fechas = p.fechas ?? {};
  if (typeof fechas !== "object" || Array.isArray(fechas)) throw fallo("datos", 400, { campo: "fechas" });
  const v = {
    tipo: enumerado(p.tipo, "tipo", tiposProceso()), estado: enumerado(p.estado ?? "consulta", "estado", ESTADOS_PROCESO),
    expediente: texto(p.expediente, "expediente", 80), oficina: texto(p.oficina, "oficina", 160),
    inicio: fecha(fechas.inicio, "fechas.inicio"), presentacion: fecha(fechas.presentacion, "fechas.presentacion"), resolucion: fecha(fechas.resolucion, "fechas.resolucion"),
    honorarios: entero(p.honorarios ?? 0, "honorarios"), notas: texto(p.notas, "notas", 20_000),
  };
  const t = ahora();
  return transaccion(() => {
    if (!db.prepare("SELECT id FROM clientes WHERE id = ?").get(cid)) throw fallo("no_existe", 404, { campo: "clienteId" });
    const antes = pid && db.prepare("SELECT * FROM procesos WHERE id = ?").get(pid);
    if (pid && !antes) throw fallo("no_existe", 404);
    if (antes && antes.cliente_id !== cid) throw fallo("datos", 400, { campo: "clienteId" });
    const nid = pid || nuevoId();
    const exp = cifrar("procesos", "expediente", nid, v.expediente), notas = cifrar("procesos", "notas", nid, v.notas);
    if (antes) {
      db.prepare("UPDATE procesos SET tipo=?, estado=?, expediente_c=?, oficina=?, inicio=?, presentacion=?, resolucion=?, honorarios=?, notas_c=?, actualizado=? WHERE id=?")
        .run(v.tipo, v.estado, exp, v.oficina, v.inicio, v.presentacion, v.resolucion, v.honorarios, notas, t, nid);
      anotar(cid, "proceso", nid, "actualizar", antes.estado !== v.estado ? `Proceso ${v.tipo}: ${antes.estado} → ${v.estado}` : `Proceso ${v.tipo} actualizado`);
    } else {
      db.prepare("INSERT INTO procesos (id, cliente_id, tipo, estado, expediente_c, oficina, inicio, presentacion, resolucion, honorarios, notas_c, creado, actualizado) VALUES (?,?,?,?,?,?,?,?,?,?,?,?,?)")
        .run(nid, cid, v.tipo, v.estado, exp, v.oficina, v.inicio, v.presentacion, v.resolucion, v.honorarios, notas, t, t);
      anotar(cid, "proceso", nid, "crear", `Proceso ${v.tipo} abierto (${v.estado})`);
    }
    return { proceso: filaAProceso(db.prepare("SELECT * FROM procesos WHERE id = ?").get(nid)) };
  });
}
function listarProcesos(c) {
  usarLlave();
  const donde = [], args = [];
  if (c.clienteId) { donde.push("p.cliente_id = ?"); args.push(id(c.clienteId, "clienteId")); }
  if (c.estado) { donde.push("p.estado = ?"); args.push(enumerado(c.estado, "estado", ESTADOS_PROCESO)); }
  if (c.tipo) { donde.push("p.tipo = ?"); args.push(texto(c.tipo, "tipo", 80)); }
  const filas = db.prepare(`SELECT p.*, c.nombre AS cliente_nombre, c.apellidos AS cliente_apellidos FROM procesos p JOIN clientes c ON c.id = p.cliente_id
    ${donde.length ? "WHERE " + donde.join(" AND ") : ""} ORDER BY p.actualizado DESC`).all(...args);
  return { procesos: filas.map(f => ({ ...filaAProceso(f), cliente: { nombre: f.cliente_nombre, apellidos: f.cliente_apellidos } })) };
}
function borrarProceso(pid, confirmado) {
  id(pid);
  if (confirmado !== true) throw fallo("confirmar", 428);
  const docs = transaccion(() => {
    const p = db.prepare("SELECT cliente_id, tipo FROM procesos WHERE id = ?").get(pid);
    if (!p) throw fallo("no_existe", 404);
    const docs = db.prepare("SELECT id FROM documentos WHERE proceso_id = ?").all(pid).map(x => x.id);
    for (const t of ["documentos", "plazos", "pagos"]) db.prepare(`DELETE FROM ${t} WHERE proceso_id = ?`).run(pid);
    db.prepare("DELETE FROM procesos WHERE id = ?").run(pid);
    anotar(p.cliente_id, "proceso", pid, "borrar", `Proceso ${p.tipo} borrado`);
    return docs;
  });
  for (const d of docs) borrarBin(d);
  return { ok: true };
}
function cambiarTipos(tipos) {
  if (tipos === undefined) return { tipos: tiposProceso(), estados: ESTADOS_PROCESO };
  if (!Array.isArray(tipos) || !tipos.length || tipos.length > 100) throw fallo("datos", 400, { campo: "tipos" });
  const limpios = [...new Set(tipos.map((x, i) => texto(x, `tipos.${i}`, 80, { requerido: true })))];
  ponerMeta("tipos_proceso", JSON.stringify(limpios));
  return { tipos: limpios, estados: ESTADOS_PROCESO };
}

// ---- plazos ----
function filaAPlazo(f) {
  return { id: f.id, procesoId: f.proceso_id, titulo: descifrar("plazos", "titulo", f.id, f.titulo_c) ?? "", vence: f.vence, tipo: f.tipo, hecho: !!f.hecho, creado: f.creado, actualizado: f.actualizado };
}
function guardarPlazo(p) {
  if (!p || typeof p !== "object" || Array.isArray(p)) throw fallo("datos", 400, { campo: "plazo" });
  const pid = p.id == null || p.id === "" ? null : id(p.id);
  const v = { procesoId: id(p.procesoId, "procesoId"), titulo: texto(p.titulo, "titulo", 300, { requerido: true }), vence: fechaHora(p.vence, "vence"),
    tipo: enumerado(p.tipo ?? "otro", "tipo", TIPOS_PLAZO), hecho: booleano(p.hecho, "hecho") };
  const t = ahora();
  return transaccion(() => {
    const cid = exigirProceso(v.procesoId);
    const antes = pid && db.prepare("SELECT * FROM plazos WHERE id = ?").get(pid);
    if (pid && !antes) throw fallo("no_existe", 404);
    const nid = pid || nuevoId(), titulo = cifrar("plazos", "titulo", nid, v.titulo);
    if (antes) db.prepare("UPDATE plazos SET proceso_id=?, titulo_c=?, vence=?, tipo=?, hecho=?, actualizado=? WHERE id=?").run(v.procesoId, titulo, v.vence, v.tipo, v.hecho ? 1 : 0, t, nid);
    else db.prepare("INSERT INTO plazos (id, proceso_id, titulo_c, vence, tipo, hecho, creado, actualizado) VALUES (?,?,?,?,?,?,?,?)").run(nid, v.procesoId, titulo, v.vence, v.tipo, v.hecho ? 1 : 0, t, t);
    anotar(cid, "plazo", nid, antes ? "actualizar" : "crear", `Plazo (${v.tipo}) para ${v.vence.slice(0, 10)}`);
    return { plazo: filaAPlazo(db.prepare("SELECT * FROM plazos WHERE id = ?").get(nid)) };
  });
}
const SELECT_PLAZO = `SELECT pl.*, p.tipo AS proceso_tipo, p.cliente_id, c.nombre AS cliente_nombre, c.apellidos AS cliente_apellidos
  FROM plazos pl JOIN procesos p ON p.id = pl.proceso_id JOIN clientes c ON c.id = p.cliente_id`;
const conContexto = f => ({ ...filaAPlazo(f), proceso: { tipo: f.proceso_tipo }, cliente: { id: f.cliente_id, nombre: f.cliente_nombre, apellidos: f.cliente_apellidos } });
function listarPlazos(c) {
  usarLlave();
  const donde = [], args = [];
  if (c.procesoId) { donde.push("pl.proceso_id = ?"); args.push(id(c.procesoId, "procesoId")); }
  if (c.desde) { donde.push("pl.vence >= ?"); args.push(fechaHora(c.desde, "desde").slice(0, 10)); }
  if (c.hasta) { donde.push("pl.vence <= ?"); args.push(fechaHora(c.hasta, "hasta")); }
  if (c.hecho !== undefined) { donde.push("pl.hecho = ?"); args.push(booleano(c.hecho, "hecho") ? 1 : 0); }
  return { plazos: db.prepare(`${SELECT_PLAZO} ${donde.length ? "WHERE " + donde.join(" AND ") : ""} ORDER BY pl.vence`).all(...args).map(conContexto) };
}
// «O meu dia»: lo que vence en los próximos N días y lo que ya venció sin hacer
function plazosProximos(dias) {
  usarLlave();
  dias = entero(dias ?? 14, "dias", { min: 0, max: 366 });
  const hoy = horaLocal(), limite = horaLocal(new Date(Date.now() + dias * 86_400_000)).slice(0, 10) + "T23:59";
  const filas = db.prepare(`${SELECT_PLAZO} WHERE pl.hecho = 0 AND pl.vence <= ? ORDER BY pl.vence`).all(limite);
  return { ahora: hoy, plazos: filas.map(f => ({ ...conContexto(f), vencido: f.vence < hoy })) };
}
function plazoHecho(pid, hecho) {
  id(pid);
  const valor = hecho === undefined ? true : booleano(hecho, "hecho");
  return transaccion(() => {
    const f = db.prepare("SELECT * FROM plazos WHERE id = ?").get(pid);
    if (!f) throw fallo("no_existe", 404);
    db.prepare("UPDATE plazos SET hecho = ?, actualizado = ? WHERE id = ?").run(valor ? 1 : 0, ahora(), pid);
    anotar(clienteDeProceso(f.proceso_id), "plazo", pid, valor ? "hecho" : "pendiente", valor ? `Plazo (${f.tipo}) hecho` : `Plazo (${f.tipo}) pendiente otra vez`);
    return { plazo: filaAPlazo(db.prepare("SELECT * FROM plazos WHERE id = ?").get(pid)) };
  });
}
function borrarSimple(tabla, entidad, pid) {
  id(pid);
  return transaccion(() => {
    const f = db.prepare(`SELECT proceso_id FROM ${tabla} WHERE id = ?`).get(pid);
    if (!f) throw fallo("no_existe", 404);
    db.prepare(`DELETE FROM ${tabla} WHERE id = ?`).run(pid);
    anotar(clienteDeProceso(f.proceso_id), entidad, pid, "borrar", `${entidad[0].toUpperCase()}${entidad.slice(1)} borrado`);
    return { ok: true };
  });
}

// ---- documentos (contenido cifrado en docs/<id>.bin) ----
const rutaBin = did => path.join(carpetaDocs(), `${id(did)}.bin`);
function borrarBin(did) {
  const r = rutaBin(did);
  try { const fd = fs.openSync(r, "r+"); const n = fs.fstatSync(fd).size; fs.writeSync(fd, Buffer.alloc(n)); fs.closeSync(fd); fs.unlinkSync(r); } catch {}
}
function filaADocumento(f) {
  return { id: f.id, procesoId: f.proceso_id, nombre: descifrar("documentos", "nombre", f.id, f.nombre_c) ?? "", tipo: f.tipo, tamano: f.tamano, creado: f.creado };
}
function subirDocumento(c) {
  const procesoId = id(c.procesoId, "procesoId"), nombre = texto(c.nombre, "nombre", 200, { requerido: true });
  const tipo = texto(c.tipo || "application/octet-stream", "tipo", 120);
  if (!/^[\w.+-]+\/[\w.+-]+$/.test(tipo)) throw fallo("datos", 400, { campo: "tipo" });
  if (typeof c.b64 !== "string" || c.b64.length > Math.ceil(MAX_DOC / 3) * 4 + 4 || !/^[A-Za-z0-9+/]*={0,2}$/.test(c.b64)) throw fallo("datos", 400, { campo: "b64" });
  const datos = Buffer.from(c.b64, "base64");
  if (datos.length > MAX_DOC) throw fallo("grande", 413);
  const did = nuevoId(), cid = exigirProceso(procesoId);
  escribirPrivado(rutaBin(did), cifrarCon(usarLlave(), datos, `doc:${did}`));
  datos.fill(0);
  try {
    transaccion(() => {
      db.prepare("INSERT INTO documentos (id, proceso_id, nombre_c, tipo, tamano, creado) VALUES (?,?,?,?,?,?)").run(did, procesoId, cifrar("documentos", "nombre", did, nombre), tipo, Buffer.byteLength(c.b64, "base64"), ahora());
      anotar(cid, "documento", did, "subir", `Documento adjuntado (${tipo}, ${Math.ceil(Buffer.byteLength(c.b64, "base64") / 1024)} KB)`);
    });
  } catch (e) { borrarBin(did); throw e; }
  return { documento: filaADocumento(db.prepare("SELECT * FROM documentos WHERE id = ?").get(did)) };
}
function descargarDocumento(did) {
  const f = db.prepare("SELECT * FROM documentos WHERE id = ?").get(id(did));
  if (!f) throw fallo("no_existe", 404);
  let caja; try { caja = fs.readFileSync(rutaBin(did)); } catch { throw fallo("no_existe", 404, { campo: "archivo" }); }
  let datos; try { datos = descifrarCon(usarLlave(), caja, `doc:${did}`); } catch (e) { if (e.status) throw e; throw fallo("corrupto", 500); }
  anotar(clienteDeProceso(f.proceso_id), "documento", did, "descargar", "Documento abierto");
  return { nombre: descifrar("documentos", "nombre", did, f.nombre_c) ?? "", tipo: f.tipo, b64: datos.toString("base64") };
}
function borrarDocumento(did) {
  const r = borrarSimple("documentos", "documento", did);
  borrarBin(did);
  return r;
}

// ---- pagos (importes en céntimos, enteros) ----
function filaAPago(f) {
  return { id: f.id, procesoId: f.proceso_id, concepto: descifrar("pagos", "concepto", f.id, f.concepto_c) ?? "", importe: f.importe, fecha: f.fecha,
    metodo: f.metodo, pagado: !!f.pagado, creado: f.creado, actualizado: f.actualizado };
}
function guardarPago(p) {
  if (!p || typeof p !== "object" || Array.isArray(p)) throw fallo("datos", 400, { campo: "pago" });
  const pid = p.id == null || p.id === "" ? null : id(p.id);
  const v = { procesoId: id(p.procesoId, "procesoId"), concepto: texto(p.concepto, "concepto", 300, { requerido: true }), importe: entero(p.importe, "importe"),
    fecha: fecha(p.fecha, "fecha", { requerido: true }), metodo: texto(p.metodo, "metodo", 60), pagado: booleano(p.pagado, "pagado") };
  const t = ahora();
  return transaccion(() => {
    const cid = exigirProceso(v.procesoId);
    const antes = pid && db.prepare("SELECT id FROM pagos WHERE id = ?").get(pid);
    if (pid && !antes) throw fallo("no_existe", 404);
    const nid = pid || nuevoId(), concepto = cifrar("pagos", "concepto", nid, v.concepto);
    if (antes) db.prepare("UPDATE pagos SET proceso_id=?, concepto_c=?, importe=?, fecha=?, metodo=?, pagado=?, actualizado=? WHERE id=?").run(v.procesoId, concepto, v.importe, v.fecha, v.metodo, v.pagado ? 1 : 0, t, nid);
    else db.prepare("INSERT INTO pagos (id, proceso_id, concepto_c, importe, fecha, metodo, pagado, creado, actualizado) VALUES (?,?,?,?,?,?,?,?,?)").run(nid, v.procesoId, concepto, v.importe, v.fecha, v.metodo, v.pagado ? 1 : 0, t, t);
    anotar(cid, "pago", nid, antes ? "actualizar" : "crear", `Pago de ${(v.importe / 100).toFixed(2)} € ${v.pagado ? "recibido" : "pendiente"}`);
    return { pago: filaAPago(db.prepare("SELECT * FROM pagos WHERE id = ?").get(nid)) };
  });
}
function listarPagos(c) {
  usarLlave();
  const donde = [], args = [];
  if (c.procesoId) { donde.push("pa.proceso_id = ?"); args.push(id(c.procesoId, "procesoId")); }
  if (c.clienteId) { donde.push("p.cliente_id = ?"); args.push(id(c.clienteId, "clienteId")); }
  if (c.mes) { donde.push("substr(pa.fecha, 1, 7) = ?"); args.push(mes(c.mes)); }
  return { pagos: db.prepare(`SELECT pa.* FROM pagos pa JOIN procesos p ON p.id = pa.proceso_id ${donde.length ? "WHERE " + donde.join(" AND ") : ""} ORDER BY pa.fecha DESC`).all(...args).map(filaAPago) };
}
function mes(v) { if (typeof v !== "string" || !/^\d{4}-(0[1-9]|1[0-2])$/.test(v)) throw fallo("datos", 400, { campo: "mes" }); return v; }
function resumenPagos(m) {
  usarLlave();
  m = mes(m ?? horaLocal().slice(0, 7));
  const s = db.prepare(`SELECT COALESCE(SUM(CASE WHEN pagado = 1 THEN importe END), 0) AS recibido, COALESCE(SUM(CASE WHEN pagado = 0 THEN importe END), 0) AS pendiente,
    COUNT(*) AS pagos FROM pagos WHERE substr(fecha, 1, 7) = ?`).get(m);
  const total = db.prepare("SELECT COALESCE(SUM(importe), 0) AS pendiente FROM pagos WHERE pagado = 0").get();
  return { mes: m, recibido: s.recibido, pendiente: s.pendiente, pagos: s.pagos, pendienteTotal: total.pendiente };
}

// ---- historial y notas de atención ----
function historialCliente(cid) {
  id(cid, "clienteId");
  if (!db.prepare("SELECT id FROM clientes WHERE id = ?").get(cid)) throw fallo("no_existe", 404);
  usarLlave();
  return { historial: db.prepare("SELECT * FROM historial WHERE cliente_id = ? ORDER BY fecha DESC, rowid DESC").all(cid).map(f => ({
    id: f.id, fecha: f.fecha, entidad: f.entidad, entidadId: f.entidad_id, accion: f.accion, resumen: f.resumen,
    ...(f.texto_c ? { texto: descifrar("historial", "texto", f.id, f.texto_c) } : {}) })) };
}
function notaAtencion(cid, t) {
  id(cid, "clienteId");
  const nota = texto(t, "texto", 20_000, { requerido: true });
  return transaccion(() => {
    if (!db.prepare("SELECT id FROM clientes WHERE id = ?").get(cid)) throw fallo("no_existe", 404);
    return { id: anotar(cid, "cliente", cid, "nota", "Nota de atención", nota) };
  });
}

// ---- copias de seguridad .crmbak ----
// Formato: «CRMBAK01» | u32 BE largo de la cabecera | cabecera JSON {version, kdf, verificador, nonce, creado} | datos cifrados | etiqueta GCM (16).
// Los datos (AES-256-GCM con la misma llave del cofre; AAD = la cabecera) son entradas [u16 largo del nombre | nombre | u64 largo | bytes]:
// «crm.db» (instantánea con VACUUM INTO) y «docs/<id>.bin» (ya cifrados). Para importar basta la clave maestra de cuando se hizo.
const MAGIA = Buffer.from("CRMBAK01");
const NOMBRE_COPIA = /^crm-\d{8}-\d{6}(-[\w]{1,20})?\.crmbak$/;
function nombreCopia(motivo) {
  const d = new Date(), p = n => String(n).padStart(2, "0");
  return `crm-${d.getFullYear()}${p(d.getMonth() + 1)}${p(d.getDate())}-${p(d.getHours())}${p(d.getMinutes())}${p(d.getSeconds())}${motivo ? "-" + motivo : ""}.crmbak`;
}
function exportarCopia(motivo = "") {
  const k = usarLlave();
  prepararCarpetas();
  let nombre = nombreCopia(motivo);
  for (let i = 1; fs.existsSync(path.join(carpetaCopias(), nombre)); i++) nombre = nombreCopia(`${motivo || "copia"}${i}`.slice(0, 20));
  const destino = path.join(carpetaCopias(), nombre), tmp = `${destino}.tmp-${process.pid}`;
  const instantanea = path.join(base(), `instantanea-${process.pid}-${crypto.randomBytes(4).toString("hex")}.db`);
  db.exec(`VACUUM INTO '${instantanea.replace(/'/g, "''")}'`);
  let fd;
  try {
    fs.chmodSync(instantanea, 0o600);
    const nonce = crypto.randomBytes(12);
    const cabecera = Buffer.from(JSON.stringify({ version: 1, kdf: leerKdf(), verificador: leerMeta("verificador"), nonce: nonce.toString("base64"), creado: ahora() }));
    const largo = Buffer.alloc(4); largo.writeUInt32BE(cabecera.length);
    const c = crypto.createCipheriv("aes-256-gcm", k, nonce); c.setAAD(cabecera);
    fd = fs.openSync(tmp, "w", 0o600);
    fs.writeSync(fd, Buffer.concat([MAGIA, largo, cabecera]));
    const entrada = (nombreEntrada, ruta) => {
      const n = Buffer.from(nombreEntrada), tam = fs.statSync(ruta).size, cab = Buffer.alloc(2 + n.length + 8);
      cab.writeUInt16BE(n.length); n.copy(cab, 2); cab.writeBigUInt64BE(BigInt(tam), 2 + n.length);
      fs.writeSync(fd, c.update(cab));
      const lector = fs.openSync(ruta, "r"), trozo = Buffer.alloc(1 << 20);
      try { for (let leido; (leido = fs.readSync(lector, trozo, 0, trozo.length, null)) > 0;) fs.writeSync(fd, c.update(trozo.subarray(0, leido))); }
      finally { fs.closeSync(lector); trozo.fill(0); }
    };
    entrada("crm.db", instantanea);
    for (const f of fs.readdirSync(carpetaDocs())) if (/^[\w-]{16}\.bin$/.test(f)) entrada(`docs/${f}`, path.join(carpetaDocs(), f));
    fs.writeSync(fd, c.update(Buffer.alloc(2)));   // fin
    fs.writeSync(fd, c.final()); fs.writeSync(fd, c.getAuthTag());
    fs.fsyncSync(fd); fs.closeSync(fd); fd = null;
    fs.renameSync(tmp, destino);
  } finally {
    if (fd != null) { try { fs.closeSync(fd); } catch {} try { fs.unlinkSync(tmp); } catch {} }
    try { fs.unlinkSync(instantanea); } catch {}
  }
  ponerMeta("ultima_copia", ahora());
  const tamano = fs.statSync(destino).size;
  podarCopias(nombre);
  return { archivo: nombre, tamano };
}
function podarCopias(nueva) {   // quedan las 10 más recientes (la recién hecha nunca se borra)
  const viejas = listarCopias().copias.filter(c => c.archivo !== nueva).slice(MAX_COPIAS - 1);
  for (const c of viejas) try { fs.unlinkSync(path.join(carpetaCopias(), c.archivo)); } catch {}
}
function listarCopias() {
  prepararCarpetas();
  return { copias: fs.readdirSync(carpetaCopias()).filter(f => NOMBRE_COPIA.test(f)).map(f => {
    const s = fs.statSync(path.join(carpetaCopias(), f)); return { archivo: f, tamano: s.size, fecha: s.mtime.toISOString(), ms: s.mtimeMs };
  }).sort((a, b) => b.ms - a.ms || b.archivo.localeCompare(a.archivo)).map(({ ms, ...c }) => c) };
}
function copiaAutomatica() {
  const ultima = Date.parse(leerMeta("ultima_copia") || "") || 0;
  if (llave && Date.now() - ultima > CADA_COPIA) exportarCopia("auto");
}
function leerCabeceraCopia(buf) {
  if (buf.length < 12 + 16 || !buf.subarray(0, 8).equals(MAGIA)) throw fallo("copia_invalida", 400);
  const largo = buf.readUInt32BE(8);
  if (largo > 10_000 || 12 + largo + 16 > buf.length) throw fallo("copia_invalida", 400);
  const crudo = buf.subarray(12, 12 + largo);
  let cab; try { cab = JSON.parse(crudo.toString("utf8")); } catch { throw fallo("copia_invalida", 400); }
  if (cab.version !== 1 || !cab.kdf?.sal || typeof cab.verificador !== "string" || typeof cab.nonce !== "string") throw fallo("copia_invalida", 400);
  // parámetros de scrypt razonables (una copia manipulada no debe poder colgar el ayudante)
  if (![2 ** 15, 2 ** 16, 2 ** 17, 2 ** 18].includes(cab.kdf.n) || cab.kdf.r !== 8 || cab.kdf.p !== 1) throw fallo("copia_invalida", 400);
  return { cab, crudo, inicio: 12 + largo };
}
async function importarCopia(c) {
  if (c.confirmado !== true) throw fallo("confirmar", 428);
  const clave = validarClave(c.clave);
  if (leerKdf()) usarLlave();   // con cofre creado hay que tenerlo abierto (para guardar antes una copia de lo actual)
  let buf;
  if (typeof c.archivo === "string" && c.archivo) {
    if (!NOMBRE_COPIA.test(c.archivo)) throw fallo("datos", 400, { campo: "archivo" });   // solo un nombre de copias/, nunca una ruta
    try { buf = fs.readFileSync(path.join(carpetaCopias(), c.archivo)); } catch { throw fallo("no_existe", 404); }
  } else if (typeof c.b64 === "string" && c.b64) {
    if (!/^[A-Za-z0-9+/]*={0,2}$/.test(c.b64)) throw fallo("datos", 400, { campo: "b64" });
    buf = Buffer.from(c.b64, "base64");
  } else throw fallo("datos", 400, { campo: "archivo" });
  const { cab, crudo, inicio } = leerCabeceraCopia(buf);
  const k = await comprobarClave(clave, cab.kdf, cab.verificador);
  const trabajo = path.join(base(), `restaurando-${crypto.randomBytes(4).toString("hex")}`);
  try {
    let plano;
    try {
      const d = crypto.createDecipheriv("aes-256-gcm", k, Buffer.from(cab.nonce, "base64"));
      d.setAAD(crudo); d.setAuthTag(buf.subarray(buf.length - 16));
      plano = Buffer.concat([d.update(buf.subarray(inicio, buf.length - 16)), d.final()]);
    } catch { throw fallo("copia_invalida", 400); }
    fs.mkdirSync(path.join(trabajo, "docs"), { recursive: true, mode: 0o700 });
    let pos = 0, tieneDb = false;
    for (;;) {
      const n = plano.readUInt16BE(pos); pos += 2;
      if (!n) break;
      const nombre = plano.subarray(pos, pos + n).toString(); pos += n;
      const tam = Number(plano.readBigUInt64BE(pos)); pos += 8;
      if (nombre !== "crm.db" && !/^docs\/[\w-]{16}\.bin$/.test(nombre)) throw fallo("copia_invalida", 400);
      fs.writeFileSync(path.join(trabajo, nombre), plano.subarray(pos, pos + tam), { mode: 0o600 }); pos += tam;
      if (nombre === "crm.db") tieneDb = true;
    }
    plano.fill(0);
    if (!tieneDb) throw fallo("copia_invalida", 400);
    // antes de sustituir: copia de lo que hay ahora (si hay cofre)
    let anterior = null;
    if (leerKdf()) anterior = exportarCopia("antes-importar").archivo;
    cerrarCofre(); cerrarDb();
    const docsViejos = path.join(base(), `docs-viejo-${crypto.randomBytes(4).toString("hex")}`);
    fs.renameSync(carpetaDocs(), docsViejos);
    fs.renameSync(path.join(trabajo, "docs"), carpetaDocs());
    fs.renameSync(path.join(trabajo, "crm.db"), rutaDb());
    fs.rmSync(docsViejos, { recursive: true, force: true });
    await abrirDb();
    const kdf = leerKdf();
    if (!kdf || kdf.sal !== cab.kdf.sal) throw fallo("copia_invalida", 500);
    ponerMeta("fallos", 0); ponerMeta("espera_hasta", 0);
    llave = k; ultimoUso = Date.now();
    anotar(null, "copia", "importar", "importar", "Copia de seguridad restaurada");
    return { ok: true, copiaAnterior: anterior, ...estadoCofre() };
  } catch (e) { k.fill(0); throw e; }
  finally { fs.rmSync(trabajo, { recursive: true, force: true }); }
}

// ---- rutas: POST /pc/crm/<grupo> {accion, …} ----
async function leerJson(req, limite) {
  let total = 0; const trozos = [];
  for await (const t of req) { total += t.length; if (total > limite) throw fallo("grande", 413); trozos.push(t); }
  if (!total) return {};
  try { const c = JSON.parse(Buffer.concat(trozos).toString("utf8")); if (!c || typeof c !== "object" || Array.isArray(c)) throw 0; return c; }
  catch { throw fallo("json", 400); }
}
const ACCIONES = {
  cofre: {
    estado: () => estadoCofre(),
    crear: c => crearCofre(c.clave),
    abrir: c => abrirCofre(c.clave),
    cerrar: () => (cerrarCofre(), { ok: true, ...estadoCofre() }),
  },
  clientes: {
    listar: c => listarClientes(c.buscar), obtener: c => obtenerCliente(c.id), guardar: c => guardarCliente(c.cliente),
    borrar: c => borrarCliente(c.id, c.confirmado), exportarCliente: c => exportarCliente(c.id),
    historial: c => historialCliente(c.clienteId ?? c.id), nota: c => notaAtencion(c.clienteId ?? c.id, c.texto),
  },
  procesos: {
    listar: c => listarProcesos(c), guardar: c => guardarProceso(c.proceso), borrar: c => borrarProceso(c.id, c.confirmado),
    tipos: c => cambiarTipos(c.tipos), requisitos: c => requisitos(c.tipo, c.items),
  },
  plazos: {
    listar: c => listarPlazos(c), guardar: c => guardarPlazo(c.plazo), hecho: c => plazoHecho(c.id, c.hecho),
    borrar: c => borrarSimple("plazos", "plazo", c.id), proximos: c => plazosProximos(c.dias),
  },
  documentos: {
    subir: c => subirDocumento(c), listar: c => (exigirProceso(c.procesoId), usarLlave(),
      { documentos: db.prepare("SELECT * FROM documentos WHERE proceso_id = ? ORDER BY creado").all(c.procesoId).map(filaADocumento) }),
    descargar: c => descargarDocumento(c.id), borrar: c => borrarDocumento(c.id), requisitos: c => requisitos(c.tipo, c.items),
  },
  pagos: { listar: c => listarPagos(c), guardar: c => guardarPago(c.pago), borrar: c => borrarSimple("pagos", "pago", c.id), resumen: c => resumenPagos(c.mes) },
  historial: { listar: c => historialCliente(c.clienteId), historial: c => historialCliente(c.clienteId), nota: c => notaAtencion(c.clienteId, c.texto) },
  copia: {
    listar: () => (usarLlave(), listarCopias()),
    exportar: async (c, ctx) => {
      const r = exportarCopia("manual");
      if (c.destino === "elegir" && ctx.elegirCarpeta) {   // copia extra en una carpeta que la persona elige en el PC (p. ej. un pendrive)
        const carpeta = await ctx.elegirCarpeta("cópia do CRM");
        if (carpeta) { fs.copyFileSync(path.join(carpetaCopias(), r.archivo), path.join(carpeta, r.archivo), fs.constants.COPYFILE_EXCL); r.copiadaEn = carpeta; }
      } else if (c.destino != null && c.destino !== "") throw fallo("datos", 400, { campo: "destino" });
      return r;
    },
    importar: c => importarCopia(c),
    borrar: c => {
      usarLlave();
      if (c.confirmado !== true) throw fallo("confirmar", 428);
      if (typeof c.archivo !== "string" || !NOMBRE_COPIA.test(c.archivo)) throw fallo("datos", 400, { campo: "archivo" });
      try { fs.unlinkSync(path.join(carpetaCopias(), c.archivo)); } catch { throw fallo("no_existe", 404); }
      return { ok: true };
    },
  },
};
// sin cofre abierto solo se puede: ver el estado, crear, abrir, cerrar, e importar una copia cuando aún no hay cofre
const SIN_LLAVE = new Set(["cofre:estado", "cofre:crear", "cofre:abrir", "cofre:cerrar", "copia:importar"]);

export async function atenderCrm({ req, ruta, responder, elegirCarpeta }) {
  if (!ruta.startsWith("/pc/crm/")) return false;
  try {
    if (req.method !== "POST") throw fallo("ruta", 404);
    const grupo = ruta.slice("/pc/crm/".length), acciones = Object.hasOwn(ACCIONES, grupo) ? ACCIONES[grupo] : null;
    if (!acciones) throw fallo("ruta", 404);
    const c = await leerJson(req, grupo === "documentos" || grupo === "copia" ? MAX_CUERPO_DOC : MAX_CUERPO);
    const accion = typeof c.accion === "string" && Object.hasOwn(acciones, c.accion) ? c.accion : null;
    if (!accion) throw fallo("accion", 400);
    await abrirDb();
    if (!SIN_LLAVE.has(`${grupo}:${accion}`)) usarLlave();
    else if (grupo === "copia" && leerKdf()) usarLlave();
    return responder(200, await acciones[accion](c, { elegirCarpeta })), true;
  } catch (e) {
    const status = e.status || 500;
    // nunca se devuelven ni registran datos del pedido (pueden llevar la clave o datos personales)
    if (status === 500 && !["corrupto", "copia_invalida"].includes(e.message)) console.error("crm:", e.code || e.name || "error");
    return responder(status, { error: e.status ? e.message : "error", ...(e.extra || {}) }), true;
  }
}

// para las pruebas
export const _pruebas = { cerrarCofre, cerrarDb, forzarInactividad: () => { ultimoUso = Date.now() - INACTIVIDAD - 1; }, rutaDb, carpetaDocs, carpetaCopias };
