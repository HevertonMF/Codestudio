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
// pueda mover a otra fila): TODO lo que dice algo del cliente o de su caso. Cliente: nombre, apellidos, idioma, consentimiento,
// documento, nacionalidad, nacimiento, teléfono, e-mail, dirección, observaciones. Proceso: tipo, estado, expediente, oficina,
// fechas, honorarios, notas. Plazo: título y tipo. Documento: nombre original, tipo MIME y contenido. Pago: concepto, importe,
// fecha y método. Historial: la nota de atención y el detalle de cada evento. También el checklist y la lista de tipos editados.
// Qué queda en claro: ids aleatorios, fechas técnicas (creado/actualizado y la fecha de cada evento del historial), el «vence»
// de los plazos (para ordenar y filtrar en SQL), las marcas hecho/pagado, el tamaño de los documentos y, en el historial,
// entidad/acción/resumen con textos genéricos fijos («Proceso actualizado», «Estado cambiado»…), sin ningún dato.
// Buscar, filtrar por estado/tipo, el kanban, «próximos» y los totales de pagos descifran en memoria (el volumen es pequeño).
// Bancos de la versión anterior (nombre, tipo, estado… en claro) se convierten al abrir el cofre: copia cifrada antes,
// conversión en una transacción, y VACUUM después para que no queden restos en las páginas libres.
// Aun así, todas las rutas (menos el estado del cofre) exigen el cofre abierto.
//
// Leva 2 (esquema 3): datos de la asesoría y modelos de contrato (crm_modelos.mjs), facturas (crm_facturas.mjs), informes y CSV
// (crm_informes.mjs) y asistente con IA local (crm_ia.mjs). Las mismas reglas: todo cifrado por campo; en claro solo ids, fechas
// técnicas y el estado de la factura. El cliente gana «consentimientoIa» (cifrado, columna consentimiento_ia_c).
// Migración 2 -> 3 al abrir el banco: tablas nuevas (CREATE IF NOT EXISTS) y la columna nueva (ALTER TABLE … ADD COLUMN, nula);
// no toca ningún dato, así que no necesita copia previa ni el cofre abierto. Un banco del esquema 1 pasa además por la conversión
// de siempre (con copia «antes-migrar»). Las copias .crmbak llevan el banco entero, también las tablas nuevas; al restaurar una
// copia vieja se convierte igual. Borrar un cliente borra también sus borradores de factura, pero nunca facturas emitidas
// (retención legal): con ellas responde 409 «tiene_facturas» y hay que exportar antes.
import crypto from "node:crypto";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { crearModelos } from "./crm_modelos.mjs";
import { crearFacturas } from "./crm_facturas.mjs";
import { crearInformes } from "./crm_informes.mjs";
import { crearIa, _puertoIa } from "./crm_ia.mjs";

// ---- rutas (se calculan cada vez: las pruebas cambian HOME) ----
const base = () => path.join(os.homedir(), ".local", "share", "codestudio-crm");
const rutaDb = () => path.join(base(), "crm.db");
const carpetaDocs = () => path.join(base(), "docs");
const carpetaCopias = () => path.join(base(), "copias");

const KDF = { n: 2 ** 17, r: 8, p: 1 };
const MIN_CLAVE = 12, MAX_CLAVE = 1024;
const INACTIVIDAD = 15 * 60_000;
let MAX_EXPORTAR_DOCS = 50 * 1024 * 1024;   // exportarCliente: contenido de los documentos, en total (solo las pruebas lo cambian)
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
// Esquema 2: todo lo del cliente en columnas «_c» (cifradas). «sufijo» sirve para crear las tablas nuevas de la migración.
const ESQUEMA_VERSION = 3;
const TABLAS = ["clientes", "procesos", "plazos", "documentos", "pagos", "historial"];
const tablasDatos = (sufijo = "") => `
CREATE TABLE IF NOT EXISTS clientes${sufijo} (
  id TEXT PRIMARY KEY, nombre_c TEXT, apellidos_c TEXT, idioma_c TEXT, consentimiento_c TEXT,
  documento_c TEXT, nacionalidad_c TEXT, nacimiento_c TEXT, telefono_c TEXT, email_c TEXT, direccion_c TEXT, observaciones_c TEXT,
  creado TEXT NOT NULL, actualizado TEXT NOT NULL, consentimiento_ia_c TEXT);
CREATE TABLE IF NOT EXISTS procesos${sufijo} (
  id TEXT PRIMARY KEY, cliente_id TEXT NOT NULL REFERENCES clientes(id), tipo_c TEXT, estado_c TEXT, expediente_c TEXT, oficina_c TEXT,
  fechas_c TEXT, honorarios_c TEXT, notas_c TEXT, creado TEXT NOT NULL, actualizado TEXT NOT NULL);
CREATE TABLE IF NOT EXISTS plazos${sufijo} (
  id TEXT PRIMARY KEY, proceso_id TEXT NOT NULL REFERENCES procesos(id), titulo_c TEXT, tipo_c TEXT, vence TEXT NOT NULL,
  hecho INTEGER NOT NULL DEFAULT 0, creado TEXT NOT NULL, actualizado TEXT NOT NULL);
CREATE TABLE IF NOT EXISTS documentos${sufijo} (
  id TEXT PRIMARY KEY, proceso_id TEXT NOT NULL REFERENCES procesos(id), nombre_c TEXT, tipo_c TEXT, tamano INTEGER NOT NULL,
  creado TEXT NOT NULL);
CREATE TABLE IF NOT EXISTS pagos${sufijo} (
  id TEXT PRIMARY KEY, proceso_id TEXT NOT NULL REFERENCES procesos(id), concepto_c TEXT, importe_c TEXT, fecha_c TEXT, metodo_c TEXT,
  pagado INTEGER NOT NULL DEFAULT 0, creado TEXT NOT NULL, actualizado TEXT NOT NULL);
CREATE TABLE IF NOT EXISTS historial${sufijo} (
  id TEXT PRIMARY KEY, cliente_id TEXT, fecha TEXT NOT NULL, entidad TEXT NOT NULL, entidad_id TEXT NOT NULL, accion TEXT NOT NULL,
  resumen TEXT NOT NULL DEFAULT '', texto_c TEXT, detalle_c TEXT);
`;
const INDICES = `
CREATE INDEX IF NOT EXISTS procesos_cliente ON procesos(cliente_id);
CREATE INDEX IF NOT EXISTS plazos_proceso ON plazos(proceso_id);
CREATE INDEX IF NOT EXISTS plazos_vence ON plazos(vence);
CREATE INDEX IF NOT EXISTS documentos_proceso ON documentos(proceso_id);
CREATE INDEX IF NOT EXISTS pagos_proceso ON pagos(proceso_id);
CREATE INDEX IF NOT EXISTS historial_cliente ON historial(cliente_id);
`;
// Leva 2: tablas nuevas (fuera de «tablasDatos» para que la migración del esquema 1 no cree copias «_nuevo» de ellas).
// Todo cifrado por campo; en claro solo ids, fechas técnicas y el estado de la factura.
const TABLAS_LEVA2 = `
CREATE TABLE IF NOT EXISTS modelos (
  id TEXT PRIMARY KEY, nombre_c TEXT, idioma_c TEXT, tipo_c TEXT, cuerpo_c TEXT, creado TEXT NOT NULL, actualizado TEXT NOT NULL);
CREATE TABLE IF NOT EXISTS facturas (
  id TEXT PRIMARY KEY, cliente_id TEXT NOT NULL REFERENCES clientes(id), proceso_id TEXT REFERENCES procesos(id),
  estado TEXT NOT NULL, rectifica_a TEXT REFERENCES facturas(id),
  serie_c TEXT, numero_c TEXT, fecha_c TEXT, vencimiento_c TEXT, lineas_c TEXT, importes_c TEXT, notas_c TEXT,
  congelado_c TEXT, anulacion_c TEXT, pago_c TEXT, creado TEXT NOT NULL, actualizado TEXT NOT NULL);
CREATE INDEX IF NOT EXISTS facturas_cliente ON facturas(cliente_id);
CREATE INDEX IF NOT EXISTS facturas_proceso ON facturas(proceso_id);
`;
// en un banco viejo las tablas ya existen (CREATE … IF NOT EXISTS no hace nada) y los índices usan columnas que también existían
const ESQUEMA = `CREATE TABLE IF NOT EXISTS meta (clave TEXT PRIMARY KEY, valor TEXT NOT NULL);\n${tablasDatos()}\n${TABLAS_LEVA2}\n${INDICES}`;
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
  subirEsquema3();
  return db;
}
// esquema 2 -> 3: solo añade (tablas de la leva 2 ya creadas arriba y la columna del consentimiento de IA); los datos no cambian
function subirEsquema3() {
  if (!columnas("clientes").includes("consentimiento_ia_c")) db.exec("ALTER TABLE clientes ADD COLUMN consentimiento_ia_c TEXT");
  // un banco del esquema 1 sigue marcado así hasta su conversión (abrir el cofre); uno nuevo lo marca crearCofre
  if (leerMeta("esquema") === "2") ponerMeta("esquema", ESQUEMA_VERSION);
}
function cerrarDb() { try { db?.close(); } catch {} db = null; }
const leerMeta = clave => db.prepare("SELECT valor FROM meta WHERE clave = ?").get(clave)?.valor ?? null;
const ponerMeta = (clave, valor) => db.prepare("INSERT INTO meta (clave, valor) VALUES (?, ?) ON CONFLICT(clave) DO UPDATE SET valor = excluded.valor").run(clave, String(valor));
// anidable: dentro de otra transacción solo ejecuta (p. ej. pagar una factura crea un pago con guardarPago)
let enTransaccion = false;
function transaccion(fn) {
  if (enTransaccion) return fn();
  db.exec("BEGIN IMMEDIATE");
  enTransaccion = true;
  try { const r = fn(); db.exec("COMMIT"); return r; } catch (e) { try { db.exec("ROLLBACK"); } catch {} throw e; } finally { enTransaccion = false; }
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
    try { migrarEsquema(); } catch (e) { cerrarCofre(); throw e; }   // un banco viejo sin cofre todavía (tablas vacías)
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
  // banco de la versión anterior: primero una copia cifrada de cómo estaba, luego la conversión
  try { if (necesitaMigrar()) { exportarCopia("antes-migrar"); migrarEsquema(); } } catch (e) { cerrarCofre(); throw e; }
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
// porcentaje 0–100 con dos decimales como mucho (IVA 21, IRPF 15, 7…)
function porcentaje(v, campo) {
  if (typeof v !== "number" || !Number.isFinite(v) || v < 0 || v > 100 || Math.abs(Math.round(v * 100) - v * 100) > 1e-6) throw fallo("datos", 400, { campo });
  return Math.round(v * 100) / 100;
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
// la lista de tipos y el checklist editados también van cifrados (en «meta»): el nombre de un tipo no debe quedar en claro
const leerMetaCifrada = clave => { const t = leerMeta(clave); return t == null ? null : descifrar("meta", clave, "1", t); };
const ponerMetaCifrada = (clave, valor) => ponerMeta(clave, cifrar("meta", clave, "1", valor));
function tiposProceso() { return leerMetaCifrada("tipos_proceso_c") ?? TIPOS_PROCESO; }
function requisitos(tipo, items) {
  tipo = texto(tipo, "tipo", 80, { requerido: true });
  if (items !== undefined) {
    if (!Array.isArray(items) || items.length > 100) throw fallo("datos", 400, { campo: "items" });
    const limpios = items.map((x, i) => texto(x, `items.${i}`, 300, { requerido: true }));
    transaccion(() => {
      const todos = new Map(leerMetaCifrada("requisitos_c") ?? []);
      todos.set(tipo, limpios);
      ponerMetaCifrada("requisitos_c", [...todos]);
      anotar(null, "requisitos", "checklist", "guardar", { detalle: tipo });
    });
  }
  const editados = new Map(leerMetaCifrada("requisitos_c") ?? []);
  const items2 = editados.get(tipo) ?? (Object.hasOwn(REQUISITOS_BASE, tipo) ? REQUISITOS_BASE[tipo] : []);
  return { tipo, items: items2, editado: editados.has(tipo) };
}

// ---- historial (auditoría) ----
// El «resumen» en claro es siempre uno de estos textos fijos: no dice qué cliente, qué tipo de proceso, qué estado ni qué importe.
// Lo concreto (p. ej. «arraigo social: documentación → presentado») va cifrado en «detalle»; la nota de atención, en «texto».
const RESUMENES = {
  "cliente:crear": "Cliente creado", "cliente:actualizar": "Ficha del cliente actualizada", "cliente:borrar": "Cliente borrado con todos sus datos (RGPD)",
  "cliente:nota": "Nota de atención", "cliente:exportar": "Datos del cliente exportados (RGPD)",
  "proceso:crear": "Proceso abierto", "proceso:actualizar": "Proceso actualizado", "proceso:estado": "Estado cambiado", "proceso:borrar": "Proceso borrado",
  "plazo:crear": "Plazo creado", "plazo:actualizar": "Plazo actualizado", "plazo:hecho": "Plazo hecho", "plazo:pendiente": "Plazo pendiente otra vez",
  "plazo:borrar": "Plazo borrado",
  "documento:subir": "Documento adjuntado", "documento:descargar": "Documento abierto", "documento:borrar": "Documento borrado",
  "pago:crear": "Pago registrado", "pago:actualizar": "Pago actualizado", "pago:borrar": "Pago borrado",
  "requisitos:guardar": "Checklist editado", "copia:importar": "Copia de seguridad restaurada",
  // leva 2
  "documento:generar": "Documento generado desde un modelo",
  "asesoria:guardar": "Datos de la asesoría guardados",
  "modelo:crear": "Modelo creado", "modelo:actualizar": "Modelo actualizado", "modelo:borrar": "Modelo borrado",
  "factura:crear": "Factura en borrador", "factura:actualizar": "Borrador de factura actualizado", "factura:emitir": "Factura emitida",
  "factura:pagar": "Factura pagada", "factura:anular": "Factura anulada", "factura:reembolsar": "Reembolso registrado", "factura:rectificar": "Factura rectificativa emitida",
  "factura:borrar": "Borrador de factura borrado",
  "informe:exportar": "Informe exportado a CSV",
  // la tarea («requerimiento»…) diría algo del caso: va cifrada en «detalle» («IA: correo»); en claro solo esto
  "ia:pedir": "Asistente de IA usado",
};
const resumenDe = (entidad, accion) => RESUMENES[`${entidad}:${accion}`] ?? "Cambio registrado";
function anotar(clienteId, entidad, entidadId, accion, { texto: nota, detalle } = {}) {
  const hid = nuevoId();
  db.prepare("INSERT INTO historial (id, cliente_id, fecha, entidad, entidad_id, accion, resumen, texto_c, detalle_c) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)")
    .run(hid, clienteId, ahora(), entidad, entidadId, accion, resumenDe(entidad, accion),
      nota ? cifrar("historial", "texto", hid, nota) : null, detalle ? cifrar("historial", "detalle", hid, String(detalle).slice(0, 300)) : null);
  return hid;
}
const clienteDeProceso = pid => db.prepare("SELECT cliente_id FROM procesos WHERE id = ?").get(pid)?.cliente_id;
function exigirProceso(pid) { const c = clienteDeProceso(id(pid, "procesoId")); if (!c) throw fallo("no_existe", 404); return c; }

// ---- clientes ----
const CAMPOS_CLIENTE = ["documento", "nacionalidad", "nacimiento", "telefono", "email", "direccion", "observaciones"];
const consentimientoIaDe = f => descifrar("clientes", "consentimiento_ia", f.id, f.consentimiento_ia_c) ?? { si: false, fecha: null };
const nombreDe = f => ({ nombre: descifrar("clientes", "nombre", f.id, f.nombre_c) ?? "", apellidos: descifrar("clientes", "apellidos", f.id, f.apellidos_c) ?? "" });
function filaACliente(f, { completo = true } = {}) {
  const c = { id: f.id, ...nombreDe(f), idioma: descifrar("clientes", "idioma", f.id, f.idioma_c) ?? "",
    consentimiento: descifrar("clientes", "consentimiento", f.id, f.consentimiento_c) ?? {}, creado: f.creado, actualizado: f.actualizado };
  if (completo) {
    for (const k of CAMPOS_CLIENTE) c[k] = descifrar("clientes", k, f.id, f[`${k}_c`]) ?? (k === "documento" ? { tipo: "", numero: "" } : "");
    const ia = consentimientoIaDe(f);
    c.consentimientoIa = !!ia.si; c.consentimientoIaFecha = ia.si ? ia.fecha : null;
  }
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
    // consentimiento para el asistente de IA local (leva 2); si no viene, se mantiene el que había
    consentimientoIa: c.consentimientoIa === undefined ? undefined : booleano(c.consentimientoIa, "consentimientoIa"),
    consentimientoIaFecha: fecha(c.consentimientoIaFecha, "consentimientoIaFecha"),
  };
}
const COLUMNAS_CLIENTE = ["nombre", "apellidos", "idioma", "consentimiento", ...CAMPOS_CLIENTE];
function guardarCliente(entrada) {
  const c = validarCliente(entrada), t = ahora();
  return transaccion(() => {
    const existe = c.id && db.prepare("SELECT id FROM clientes WHERE id = ?").get(c.id);
    if (c.id && !existe) throw fallo("no_existe", 404);
    const cid = c.id || nuevoId();
    const antesIa = existe ? consentimientoIaDe(db.prepare("SELECT id, consentimiento_ia_c FROM clientes WHERE id = ?").get(cid)) : { si: false, fecha: null };
    const ia = c.consentimientoIa === undefined ? antesIa
      : c.consentimientoIa ? { si: true, fecha: c.consentimientoIaFecha ?? (antesIa.si && antesIa.fecha ? antesIa.fecha : horaLocal().slice(0, 10)) } : { si: false, fecha: null };
    const valores = COLUMNAS_CLIENTE.map(k => cifrar("clientes", k, cid, k === "documento" ? (c.documento.numero || c.documento.tipo ? c.documento : null) : c[k]));
    const colIa = cifrar("clientes", "consentimiento_ia", cid, ia);
    if (existe) {
      db.prepare(`UPDATE clientes SET ${COLUMNAS_CLIENTE.map(k => `${k}_c=?`).join(", ")}, consentimiento_ia_c=?, actualizado=? WHERE id=?`).run(...valores, colIa, t, cid);
      anotar(cid, "cliente", cid, "actualizar", antesIa.si !== ia.si ? { detalle: ia.si ? "Consentimiento de IA dado" : "Consentimiento de IA retirado" } : {});
    } else {
      db.prepare(`INSERT INTO clientes (id, ${COLUMNAS_CLIENTE.map(k => `${k}_c`).join(", ")}, consentimiento_ia_c, creado, actualizado) VALUES (?, ${COLUMNAS_CLIENTE.map(() => "?").join(", ")}, ?, ?, ?)`)
        .run(cid, ...valores, colIa, t, t);
      anotar(cid, "cliente", cid, "crear");
    }
    return { cliente: filaACliente(db.prepare("SELECT * FROM clientes WHERE id = ?").get(cid)) };
  });
}
const ESTADOS_CERRADOS = new Set(["archivado", "resuelto favorable", "resuelto desfavorable"]);
const porNombre = (a, b) => a.orden.localeCompare(b.orden) || a.id.localeCompare(b.id);
function listarClientes(buscar) {
  usarLlave();
  const q = buscar == null || buscar === "" ? "" : normalizar(texto(buscar, "buscar", 120));
  // cuántos procesos (y activos) tiene cada cliente: el estado está cifrado, se cuenta en memoria
  const cuentas = new Map();
  for (const p of db.prepare("SELECT id, cliente_id, estado_c FROM procesos").all()) {
    const n = cuentas.get(p.cliente_id) ?? { procesos: 0, activos: 0 };
    n.procesos++;
    if (!ESTADOS_CERRADOS.has(descifrar("procesos", "estado", p.id, p.estado_c))) n.activos++;
    cuentas.set(p.cliente_id, n);
  }
  const salida = [];
  for (const f of db.prepare("SELECT * FROM clientes").all()) {
    const c = filaACliente(f, { completo: false }), orden = normalizar(`${c.nombre} ${c.apellidos}`);
    if (q && !orden.includes(q)) {
      // también por nº de documento, teléfono o e-mail
      const extra = [descifrar("clientes", "documento", f.id, f.documento_c)?.numero, descifrar("clientes", "telefono", f.id, f.telefono_c),
        descifrar("clientes", "email", f.id, f.email_c)].filter(Boolean).map(normalizar);
      const qCompacto = q.replace(/[\s.-]/g, "");
      if (!extra.some(x => x.includes(q) || (qCompacto && x.replace(/[\s.-]/g, "").includes(qCompacto)))) continue;
    }
    salida.push({ ...c, ...(cuentas.get(f.id) ?? { procesos: 0, activos: 0 }), orden });
  }
  return { clientes: salida.sort(porNombre).map(({ orden, ...c }) => c) };
}
function obtenerCliente(cid) {
  const f = db.prepare("SELECT * FROM clientes WHERE id = ?").get(id(cid));
  if (!f) throw fallo("no_existe", 404);
  return { cliente: filaACliente(f) };
}
// RGPD (derecho de supresión): borra de verdad el cliente, sus procesos, plazos, pagos, documentos (y sus .bin), borradores de
// factura e historial. Queda solo un evento anónimo «cliente borrado» (sin nombre ni datos) para la auditoría. Las copias .crmbak
// anteriores todavía lo contienen hasta que roten (10) o se borren con /pc/crm/copia {accion:"borrar"}.
// Retención legal (leva 2): las facturas emitidas (también anuladas y rectificativas) hay que conservarlas, así que un cliente
// que las tenga NO se borra: 409 «tiene_facturas» con cuántas son. La persona exporta antes (exportarCliente / informes:exportarCsv).
function borrarCliente(cid, confirmado) {
  id(cid);
  if (confirmado !== true) throw fallo("confirmar", 428);
  const archivos = transaccion(() => {
    if (!db.prepare("SELECT id FROM clientes WHERE id = ?").get(cid)) throw fallo("no_existe", 404);
    const emitidas = db.prepare("SELECT count(*) AS n FROM facturas WHERE cliente_id = ? AND estado <> 'borrador'").get(cid).n;
    if (emitidas) throw fallo("tiene_facturas", 409, { facturas: emitidas });
    db.prepare("DELETE FROM facturas WHERE cliente_id = ?").run(cid);   // solo quedan borradores
    const docs = db.prepare("SELECT d.id FROM documentos d JOIN procesos p ON p.id = d.proceso_id WHERE p.cliente_id = ?").all(cid).map(x => x.id);
    const sub = "SELECT id FROM procesos WHERE cliente_id = ?";
    db.prepare(`DELETE FROM documentos WHERE proceso_id IN (${sub})`).run(cid);
    db.prepare(`DELETE FROM plazos WHERE proceso_id IN (${sub})`).run(cid);
    db.prepare(`DELETE FROM pagos WHERE proceso_id IN (${sub})`).run(cid);
    db.prepare("DELETE FROM historial WHERE cliente_id = ?").run(cid);
    db.prepare("DELETE FROM procesos WHERE cliente_id = ?").run(cid);
    db.prepare("DELETE FROM clientes WHERE id = ?").run(cid);
    anotar(null, "cliente", cid, "borrar");
    return docs;
  });
  for (const d of archivos) borrarBin(d);
  return { ok: true, documentosBorrados: archivos.length };
}
// RGPD (acceso y portabilidad): todo lo del cliente en un JSON legible
// RGPD (derecho de acceso y portabilidad): todo lo del cliente, también el CONTENIDO de los documentos, descifrado, en base64
// con nombre y tipo. Límite: MAX_EXPORTAR_DOCS (50 MB en total, sin contar el base64) para que la respuesta quepa en memoria.
// Los documentos van en orden de alta; el que ya no cabe sale sin contenido («b64: null, omitido: "limite"») y se cuenta en
// «documentosOmitidos»: la persona los descarga uno a uno (documentos:descargar). Un .bin que falta o no se descifra sale con
// «omitido: "no_existe" | "corrupto"». No se anota cada documento como «abierto»: la exportación entera ya queda en el historial.
function exportarCliente(cid) {
  const { cliente } = obtenerCliente(cid);
  transaccion(() => anotar(cid, "cliente", cid, "exportar"));
  const procesos = db.prepare("SELECT * FROM procesos WHERE cliente_id = ? ORDER BY creado").all(cid).map(filaAProceso);
  const ids = procesos.map(p => p.id);
  const porProceso = (tabla, conv) => ids.flatMap(pid => db.prepare(`SELECT * FROM ${tabla} WHERE proceso_id = ? ORDER BY creado`).all(pid).map(conv));
  return {
    exportado: ahora(), formato: "codestudio-crm/cliente-v1", cliente, procesos,
    plazos: porProceso("plazos", filaAPlazo), pagos: porProceso("pagos", filaAPago),
    ...documentosParaExportar(porProceso("documentos", filaADocumento)),
    facturas: db.prepare("SELECT * FROM facturas WHERE cliente_id = ? ORDER BY creado").all(cid).map(f => facturas.filaAFactura(f, true)),
    historial: historialCliente(cid).historial,
  };
}

function documentosParaExportar(lista) {
  let total = 0, omitidos = 0;
  const documentos = lista.map(doc => {
    if (total + doc.tamano > MAX_EXPORTAR_DOCS) { omitidos++; return { ...doc, b64: null, omitido: "limite" }; }
    let caja; try { caja = fs.readFileSync(rutaBin(doc.id)); } catch { omitidos++; return { ...doc, b64: null, omitido: "no_existe" }; }
    let datos; try { datos = descifrarCon(usarLlave(), caja, `doc:${doc.id}`); } catch { omitidos++; return { ...doc, b64: null, omitido: "corrupto" }; }
    total += datos.length;
    const b64 = datos.toString("base64");
    datos.fill(0);
    return { ...doc, b64 };
  });
  return { documentos, documentosOmitidos: omitidos, limiteDocumentos: MAX_EXPORTAR_DOCS };
}

// ---- procesos ----
const FECHAS_VACIAS = { inicio: null, presentacion: null, resolucion: null };
function filaAProceso(f) {
  const d = campo => descifrar("procesos", campo, f.id, f[`${campo}_c`]);
  return { id: f.id, clienteId: f.cliente_id, tipo: d("tipo") ?? "", estado: d("estado") ?? "", expediente: d("expediente") ?? "",
    oficina: d("oficina") ?? "", fechas: { ...FECHAS_VACIAS, ...(d("fechas") ?? {}) }, honorarios: d("honorarios") ?? 0,
    notas: d("notas") ?? "", creado: f.creado, actualizado: f.actualizado };
}
const COLUMNAS_PROCESO = ["tipo", "estado", "expediente", "oficina", "fechas", "honorarios", "notas"];
function guardarProceso(p) {
  if (!p || typeof p !== "object" || Array.isArray(p)) throw fallo("datos", 400, { campo: "proceso" });
  const pid = p.id == null || p.id === "" ? null : id(p.id), cid = id(p.clienteId, "clienteId");
  const fechas = p.fechas ?? {};
  if (typeof fechas !== "object" || Array.isArray(fechas)) throw fallo("datos", 400, { campo: "fechas" });
  const v = {
    tipo: enumerado(p.tipo, "tipo", tiposProceso()), estado: enumerado(p.estado ?? "consulta", "estado", ESTADOS_PROCESO),
    expediente: texto(p.expediente, "expediente", 80), oficina: texto(p.oficina, "oficina", 160),
    fechas: { inicio: fecha(fechas.inicio, "fechas.inicio"), presentacion: fecha(fechas.presentacion, "fechas.presentacion"), resolucion: fecha(fechas.resolucion, "fechas.resolucion") },
    honorarios: entero(p.honorarios ?? 0, "honorarios"), notas: texto(p.notas, "notas", 20_000),
  };
  const t = ahora();
  return transaccion(() => {
    if (!db.prepare("SELECT id FROM clientes WHERE id = ?").get(cid)) throw fallo("no_existe", 404, { campo: "clienteId" });
    const antes = pid && db.prepare("SELECT * FROM procesos WHERE id = ?").get(pid);
    if (pid && !antes) throw fallo("no_existe", 404);
    if (antes && antes.cliente_id !== cid) throw fallo("datos", 400, { campo: "clienteId" });
    const nid = pid || nuevoId();
    const valores = COLUMNAS_PROCESO.map(k => cifrar("procesos", k, nid, v[k]));
    if (antes) {
      const estadoAntes = descifrar("procesos", "estado", nid, antes.estado_c);
      db.prepare(`UPDATE procesos SET ${COLUMNAS_PROCESO.map(k => `${k}_c=?`).join(", ")}, actualizado=? WHERE id=?`).run(...valores, t, nid);
      if (estadoAntes !== v.estado) anotar(cid, "proceso", nid, "estado", { detalle: `${v.tipo}: ${estadoAntes} → ${v.estado}` });
      else anotar(cid, "proceso", nid, "actualizar", { detalle: v.tipo });
    } else {
      db.prepare(`INSERT INTO procesos (id, cliente_id, ${COLUMNAS_PROCESO.map(k => `${k}_c`).join(", ")}, creado, actualizado) VALUES (?, ?, ${COLUMNAS_PROCESO.map(() => "?").join(", ")}, ?, ?)`)
        .run(nid, cid, ...valores, t, t);
      anotar(cid, "proceso", nid, "crear", { detalle: `${v.tipo} (${v.estado})` });
    }
    return { proceso: filaAProceso(db.prepare("SELECT * FROM procesos WHERE id = ?").get(nid)) };
  });
}
// también el kanban: filtra por estado/tipo después de descifrar
function listarProcesos(c) {
  usarLlave();
  const donde = [], args = [];
  if (c.clienteId) { donde.push("p.cliente_id = ?"); args.push(id(c.clienteId, "clienteId")); }
  const estado = c.estado ? enumerado(c.estado, "estado", ESTADOS_PROCESO) : "", tipo = c.tipo ? texto(c.tipo, "tipo", 80) : "";
  const filas = db.prepare(`SELECT p.*, c.nombre_c AS cliente_nombre_c, c.apellidos_c AS cliente_apellidos_c FROM procesos p JOIN clientes c ON c.id = p.cliente_id
    ${donde.length ? "WHERE " + donde.join(" AND ") : ""} ORDER BY p.actualizado DESC, p.id`).all(...args);
  const procesos = [];
  for (const f of filas) {
    const p = filaAProceso(f);
    if ((estado && p.estado !== estado) || (tipo && p.tipo !== tipo)) continue;
    procesos.push({ ...p, cliente: nombreDe({ id: f.cliente_id, nombre_c: f.cliente_nombre_c, apellidos_c: f.cliente_apellidos_c }) });
  }
  return { procesos };
}
function borrarProceso(pid, confirmado) {
  id(pid);
  if (confirmado !== true) throw fallo("confirmar", 428);
  const docs = transaccion(() => {
    const p = db.prepare("SELECT cliente_id FROM procesos WHERE id = ?").get(pid);
    if (!p) throw fallo("no_existe", 404);
    const docs = db.prepare("SELECT id FROM documentos WHERE proceso_id = ?").all(pid).map(x => x.id);
    for (const t of ["documentos", "plazos", "pagos"]) db.prepare(`DELETE FROM ${t} WHERE proceso_id = ?`).run(pid);
    db.prepare("UPDATE facturas SET proceso_id = NULL WHERE proceso_id = ?").run(pid);   // las facturas son del cliente: se quedan
    db.prepare("DELETE FROM procesos WHERE id = ?").run(pid);
    anotar(p.cliente_id, "proceso", pid, "borrar");
    return docs;
  });
  for (const d of docs) borrarBin(d);
  return { ok: true };
}
function cambiarTipos(tipos) {
  if (tipos === undefined) return { tipos: tiposProceso(), estados: ESTADOS_PROCESO };
  if (!Array.isArray(tipos) || !tipos.length || tipos.length > 100) throw fallo("datos", 400, { campo: "tipos" });
  const limpios = [...new Set(tipos.map((x, i) => texto(x, `tipos.${i}`, 80, { requerido: true })))];
  ponerMetaCifrada("tipos_proceso_c", limpios);
  return { tipos: limpios, estados: ESTADOS_PROCESO };
}

// ---- plazos ----
function filaAPlazo(f) {
  return { id: f.id, procesoId: f.proceso_id, titulo: descifrar("plazos", "titulo", f.id, f.titulo_c) ?? "", vence: f.vence,
    tipo: descifrar("plazos", "tipo", f.id, f.tipo_c) ?? "otro", hecho: !!f.hecho, creado: f.creado, actualizado: f.actualizado };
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
    const nid = pid || nuevoId(), titulo = cifrar("plazos", "titulo", nid, v.titulo), tipo = cifrar("plazos", "tipo", nid, v.tipo);
    if (antes) db.prepare("UPDATE plazos SET proceso_id=?, titulo_c=?, tipo_c=?, vence=?, hecho=?, actualizado=? WHERE id=?").run(v.procesoId, titulo, tipo, v.vence, v.hecho ? 1 : 0, t, nid);
    else db.prepare("INSERT INTO plazos (id, proceso_id, titulo_c, tipo_c, vence, hecho, creado, actualizado) VALUES (?,?,?,?,?,?,?,?)").run(nid, v.procesoId, titulo, tipo, v.vence, v.hecho ? 1 : 0, t, t);
    anotar(cid, "plazo", nid, antes ? "actualizar" : "crear", { detalle: `${v.tipo} para ${v.vence.slice(0, 10)}` });
    return { plazo: filaAPlazo(db.prepare("SELECT * FROM plazos WHERE id = ?").get(nid)) };
  });
}
const SELECT_PLAZO = `SELECT pl.*, p.tipo_c AS proceso_tipo_c, p.cliente_id, c.nombre_c AS cliente_nombre_c, c.apellidos_c AS cliente_apellidos_c
  FROM plazos pl JOIN procesos p ON p.id = pl.proceso_id JOIN clientes c ON c.id = p.cliente_id`;
const conContexto = f => ({ ...filaAPlazo(f), proceso: { tipo: descifrar("procesos", "tipo", f.proceso_id, f.proceso_tipo_c) ?? "" },
  cliente: { id: f.cliente_id, ...nombreDe({ id: f.cliente_id, nombre_c: f.cliente_nombre_c, apellidos_c: f.cliente_apellidos_c }) } });
function listarPlazos(c) {
  usarLlave();
  const donde = [], args = [];
  if (c.procesoId) { donde.push("pl.proceso_id = ?"); args.push(id(c.procesoId, "procesoId")); }
  if (c.desde) { donde.push("pl.vence >= ?"); args.push(fechaHora(c.desde, "desde").slice(0, 10)); }
  if (c.hasta) { donde.push("pl.vence <= ?"); args.push(fechaHora(c.hasta, "hasta")); }
  if (c.hecho !== undefined) { donde.push("pl.hecho = ?"); args.push(booleano(c.hecho, "hecho") ? 1 : 0); }
  return { plazos: db.prepare(`${SELECT_PLAZO} ${donde.length ? "WHERE " + donde.join(" AND ") : ""} ORDER BY pl.vence, pl.id`).all(...args).map(conContexto) };
}
// «O meu dia»: lo que vence en los próximos N días y lo que ya venció sin hacer
function plazosProximos(dias) {
  usarLlave();
  dias = entero(dias ?? 14, "dias", { min: 0, max: 366 });
  const hoy = horaLocal(), limite = horaLocal(new Date(Date.now() + dias * 86_400_000)).slice(0, 10) + "T23:59";
  const filas = db.prepare(`${SELECT_PLAZO} WHERE pl.hecho = 0 AND pl.vence <= ? ORDER BY pl.vence, pl.id`).all(limite);
  return { ahora: hoy, plazos: filas.map(f => ({ ...conContexto(f), vencido: f.vence < hoy })) };
}
function plazoHecho(pid, hecho) {
  id(pid);
  const valor = hecho === undefined ? true : booleano(hecho, "hecho");
  return transaccion(() => {
    const f = db.prepare("SELECT * FROM plazos WHERE id = ?").get(pid);
    if (!f) throw fallo("no_existe", 404);
    db.prepare("UPDATE plazos SET hecho = ?, actualizado = ? WHERE id = ?").run(valor ? 1 : 0, ahora(), pid);
    anotar(clienteDeProceso(f.proceso_id), "plazo", pid, valor ? "hecho" : "pendiente");
    return { plazo: filaAPlazo(db.prepare("SELECT * FROM plazos WHERE id = ?").get(pid)) };
  });
}
function borrarSimple(tabla, entidad, pid) {
  id(pid);
  return transaccion(() => {
    const f = db.prepare(`SELECT proceso_id FROM ${tabla} WHERE id = ?`).get(pid);
    if (!f) throw fallo("no_existe", 404);
    db.prepare(`DELETE FROM ${tabla} WHERE id = ?`).run(pid);
    anotar(clienteDeProceso(f.proceso_id), entidad, pid, "borrar");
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
  return { id: f.id, procesoId: f.proceso_id, nombre: descifrar("documentos", "nombre", f.id, f.nombre_c) ?? "",
    tipo: descifrar("documentos", "tipo", f.id, f.tipo_c) ?? "application/octet-stream", tamano: f.tamano, creado: f.creado };
}
function subirDocumento(c) {
  const procesoId = id(c.procesoId, "procesoId"), nombre = texto(c.nombre, "nombre", 200, { requerido: true });
  const tipo = texto(c.tipo || "application/octet-stream", "tipo", 120);
  if (!/^[\w.+-]+\/[\w.+-]+$/.test(tipo)) throw fallo("datos", 400, { campo: "tipo" });
  if (typeof c.b64 !== "string" || c.b64.length > Math.ceil(MAX_DOC / 3) * 4 + 4 || !/^[A-Za-z0-9+/]*={0,2}$/.test(c.b64)) throw fallo("datos", 400, { campo: "b64" });
  const datos = Buffer.from(c.b64, "base64");
  if (datos.length > MAX_DOC) throw fallo("grande", 413);
  return guardarDocumentoInterno(procesoId, nombre, tipo, datos);
}
// también para los contratos generados desde un modelo (leva 2): el contenido se cifra en docs/<id>.bin y se pone a cero en memoria
function guardarDocumentoInterno(procesoId, nombre, tipo, datos, { accion = "subir" } = {}) {
  const did = nuevoId(), cid = exigirProceso(procesoId), tamano = datos.length;
  escribirPrivado(rutaBin(did), cifrarCon(usarLlave(), datos, `doc:${did}`));
  datos.fill(0);
  try {
    transaccion(() => {
      db.prepare("INSERT INTO documentos (id, proceso_id, nombre_c, tipo_c, tamano, creado) VALUES (?,?,?,?,?,?)")
        .run(did, procesoId, cifrar("documentos", "nombre", did, nombre), cifrar("documentos", "tipo", did, tipo), tamano, ahora());
      anotar(cid, "documento", did, accion, { detalle: `${tipo}, ${Math.ceil(tamano / 1024)} KB` });
    });
  } catch (e) { borrarBin(did); throw e; }
  return { documento: filaADocumento(db.prepare("SELECT * FROM documentos WHERE id = ?").get(did)) };
}
function descargarDocumento(did) {
  const f = db.prepare("SELECT * FROM documentos WHERE id = ?").get(id(did));
  if (!f) throw fallo("no_existe", 404);
  let caja; try { caja = fs.readFileSync(rutaBin(did)); } catch { throw fallo("no_existe", 404, { campo: "archivo" }); }
  let datos; try { datos = descifrarCon(usarLlave(), caja, `doc:${did}`); } catch (e) { if (e.status) throw e; throw fallo("corrupto", 500); }
  anotar(clienteDeProceso(f.proceso_id), "documento", did, "descargar");
  const { nombre, tipo } = filaADocumento(f);
  return { nombre, tipo, b64: datos.toString("base64") };
}
function borrarDocumento(did) {
  const r = borrarSimple("documentos", "documento", did);
  borrarBin(did);
  return r;
}

// ---- pagos (importes en céntimos, enteros; todo cifrado, se suma en memoria) ----
function filaAPago(f) {
  const d = campo => descifrar("pagos", campo, f.id, f[`${campo}_c`]);
  return { id: f.id, procesoId: f.proceso_id, concepto: d("concepto") ?? "", importe: d("importe") ?? 0, fecha: d("fecha") ?? "",
    metodo: d("metodo") ?? "", pagado: !!f.pagado, creado: f.creado, actualizado: f.actualizado };
}
const COLUMNAS_PAGO = ["concepto", "importe", "fecha", "metodo"];
// «negativo» solo lo usan otros módulos (el reembolso al anular una factura pagada); la acción «pagos:guardar» no lo permite
function guardarPago(p, { negativo = false } = {}) {
  if (!p || typeof p !== "object" || Array.isArray(p)) throw fallo("datos", 400, { campo: "pago" });
  const pid = p.id == null || p.id === "" ? null : id(p.id);
  const v = { procesoId: id(p.procesoId, "procesoId"), concepto: texto(p.concepto, "concepto", 300, { requerido: true }), importe: entero(p.importe, "importe", { min: negativo ? -1e11 : 0 }),
    fecha: fecha(p.fecha, "fecha", { requerido: true }), metodo: texto(p.metodo, "metodo", 60), pagado: booleano(p.pagado, "pagado") };
  const t = ahora();
  return transaccion(() => {
    const cid = exigirProceso(v.procesoId);
    const antes = pid && db.prepare("SELECT id FROM pagos WHERE id = ?").get(pid);
    if (pid && !antes) throw fallo("no_existe", 404);
    const nid = pid || nuevoId(), valores = COLUMNAS_PAGO.map(k => cifrar("pagos", k, nid, v[k]));
    if (antes) db.prepare(`UPDATE pagos SET proceso_id=?, ${COLUMNAS_PAGO.map(k => `${k}_c=?`).join(", ")}, pagado=?, actualizado=? WHERE id=?`).run(v.procesoId, ...valores, v.pagado ? 1 : 0, t, nid);
    else db.prepare(`INSERT INTO pagos (id, proceso_id, ${COLUMNAS_PAGO.map(k => `${k}_c`).join(", ")}, pagado, creado, actualizado) VALUES (?,?,?,?,?,?,?,?,?)`).run(nid, v.procesoId, ...valores, v.pagado ? 1 : 0, t, t);
    anotar(cid, "pago", nid, antes ? "actualizar" : "crear", { detalle: `${(v.importe / 100).toFixed(2)} € ${v.pagado ? "recibido" : "pendiente"}` });
    return { pago: filaAPago(db.prepare("SELECT * FROM pagos WHERE id = ?").get(nid)) };
  });
}
const porFechaDesc = (a, b) => b.fecha.localeCompare(a.fecha) || b.creado.localeCompare(a.creado) || a.id.localeCompare(b.id);
function listarPagos(c) {
  usarLlave();
  const donde = [], args = [];
  if (c.procesoId) { donde.push("pa.proceso_id = ?"); args.push(id(c.procesoId, "procesoId")); }
  if (c.clienteId) { donde.push("p.cliente_id = ?"); args.push(id(c.clienteId, "clienteId")); }
  const m = c.mes ? mes(c.mes) : "";
  const pagos = db.prepare(`SELECT pa.* FROM pagos pa JOIN procesos p ON p.id = pa.proceso_id ${donde.length ? "WHERE " + donde.join(" AND ") : ""}`).all(...args)
    .map(filaAPago).filter(x => !m || x.fecha.startsWith(m + "-"));
  return { pagos: pagos.sort(porFechaDesc) };
}
function mes(v) { if (typeof v !== "string" || !/^\d{4}-(0[1-9]|1[0-2])$/.test(v)) throw fallo("datos", 400, { campo: "mes" }); return v; }
function resumenPagos(m) {
  usarLlave();
  m = mes(m ?? horaLocal().slice(0, 7));
  const r = { mes: m, recibido: 0, pendiente: 0, pagos: 0, pendienteTotal: 0 };
  for (const p of db.prepare("SELECT * FROM pagos").all().map(filaAPago)) {
    if (!p.pagado) r.pendienteTotal += p.importe;
    if (!p.fecha.startsWith(m + "-")) continue;
    r.pagos++;
    r[p.pagado ? "recibido" : "pendiente"] += p.importe;
  }
  return r;
}

// ---- historial y notas de atención ----
function historialCliente(cid) {
  id(cid, "clienteId");
  if (!db.prepare("SELECT id FROM clientes WHERE id = ?").get(cid)) throw fallo("no_existe", 404);
  usarLlave();
  return { historial: db.prepare("SELECT * FROM historial WHERE cliente_id = ? ORDER BY fecha DESC, rowid DESC").all(cid).map(f => ({
    id: f.id, fecha: f.fecha, entidad: f.entidad, entidadId: f.entidad_id, accion: f.accion, resumen: f.resumen,
    ...(f.texto_c ? { texto: descifrar("historial", "texto", f.id, f.texto_c) } : {}),
    ...(f.detalle_c ? { detalle: descifrar("historial", "detalle", f.id, f.detalle_c) } : {}) })) };
}
function notaAtencion(cid, t) {
  id(cid, "clienteId");
  const nota = texto(t, "texto", 20_000, { requerido: true });
  return transaccion(() => {
    if (!db.prepare("SELECT id FROM clientes WHERE id = ?").get(cid)) throw fallo("no_existe", 404);
    return { id: anotar(cid, "cliente", cid, "nota", { texto: nota }) };
  });
}

// ---- migración del esquema 1 (nombre, tipo, estado… en claro) al 2 (todo cifrado) ----
const columnas = tabla => db.prepare(`PRAGMA table_info(${tabla})`).all().map(c => c.name);
function necesitaMigrar() {
  const tablas = new Set(db.prepare("SELECT name FROM sqlite_master WHERE type = 'table'").all().map(t => t.name));
  return tablas.has("requisitos") || leerMeta("tipos_proceso") != null || columnas("clientes").includes("nombre") || !columnas("historial").includes("detalle_c");
}
// Con el cofre abierto. Todo en una transacción: tablas nuevas con los valores cifrados, se borran las viejas y se renombran.
// Si algo falla, ROLLBACK y el banco queda como estaba. Después, VACUUM reescribe el archivo entero: no quedan restos en
// claro en las páginas libres (secure_delete ya pone a cero lo que se borra, VACUUM además compacta).
function migrarEsquema() {
  if (!necesitaMigrar()) { if (Number(leerMeta("esquema") || 0) < ESQUEMA_VERSION) ponerMeta("esquema", ESQUEMA_VERSION); return false; }
  usarLlave();
  const viejas = {};
  for (const t of TABLAS) viejas[t] = new Set(columnas(t));
  const de = (t, f, campo) => (viejas[t].has(campo) ? f[campo] : undefined);
  // columnas «_c» que ya estaban cifradas en el esquema 1 pasan tal cual (mismo id, misma AAD)
  const ya = (t, f, campo) => (viejas[t].has(`${campo}_c`) ? f[`${campo}_c`] ?? null : undefined);
  const nuevo = (t, campo, idFila, valor) => cifrar(t, campo, idFila, valor);
  const insertar = (tabla, fila) => {
    const k = Object.keys(fila);
    db.prepare(`INSERT INTO ${tabla}_nuevo (${k.join(", ")}) VALUES (${k.map(() => "?").join(", ")})`).run(...k.map(x => fila[x] ?? null));
  };
  db.exec("PRAGMA foreign_keys = OFF");   // no se puede cambiar dentro de la transacción
  try {
    transaccion(() => {
      for (const t of TABLAS) db.exec(`DROP TABLE IF EXISTS ${t}_nuevo`);
      db.exec(tablasDatos("_nuevo"));
      for (const f of db.prepare("SELECT * FROM clientes").all()) {
        const consentimiento = viejas.clientes.has("consentimiento") ? JSON.parse(f.consentimiento || "{}") : null;
        insertar("clientes", {
          id: f.id, creado: f.creado, actualizado: f.actualizado,
          nombre_c: ya("clientes", f, "nombre") ?? nuevo("clientes", "nombre", f.id, de("clientes", f, "nombre")),
          apellidos_c: ya("clientes", f, "apellidos") ?? nuevo("clientes", "apellidos", f.id, de("clientes", f, "apellidos")),
          idioma_c: ya("clientes", f, "idioma") ?? nuevo("clientes", "idioma", f.id, de("clientes", f, "idioma")),
          consentimiento_c: ya("clientes", f, "consentimiento") ?? nuevo("clientes", "consentimiento", f.id, consentimiento),
          ...Object.fromEntries(CAMPOS_CLIENTE.map(k => [`${k}_c`, f[`${k}_c`]])),
        });
      }
      for (const f of db.prepare("SELECT * FROM procesos").all()) {
        const fechas = viejas.procesos.has("inicio") ? { inicio: f.inicio ?? null, presentacion: f.presentacion ?? null, resolucion: f.resolucion ?? null } : null;
        insertar("procesos", {
          id: f.id, cliente_id: f.cliente_id, creado: f.creado, actualizado: f.actualizado, expediente_c: f.expediente_c, notas_c: f.notas_c,
          ...Object.fromEntries(["tipo", "estado", "oficina", "honorarios"].map(k => [`${k}_c`, ya("procesos", f, k) ?? nuevo("procesos", k, f.id, de("procesos", f, k))])),
          fechas_c: ya("procesos", f, "fechas") ?? nuevo("procesos", "fechas", f.id, fechas),
        });
      }
      for (const f of db.prepare("SELECT * FROM plazos").all())
        insertar("plazos", { id: f.id, proceso_id: f.proceso_id, titulo_c: f.titulo_c, vence: f.vence, hecho: f.hecho, creado: f.creado, actualizado: f.actualizado,
          tipo_c: ya("plazos", f, "tipo") ?? nuevo("plazos", "tipo", f.id, de("plazos", f, "tipo")) });
      for (const f of db.prepare("SELECT * FROM documentos").all())
        insertar("documentos", { id: f.id, proceso_id: f.proceso_id, nombre_c: f.nombre_c, tamano: f.tamano, creado: f.creado,
          tipo_c: ya("documentos", f, "tipo") ?? nuevo("documentos", "tipo", f.id, de("documentos", f, "tipo")) });
      for (const f of db.prepare("SELECT * FROM pagos").all())
        insertar("pagos", { id: f.id, proceso_id: f.proceso_id, concepto_c: f.concepto_c, pagado: f.pagado, creado: f.creado, actualizado: f.actualizado,
          ...Object.fromEntries(["importe", "fecha", "metodo"].map(k => [`${k}_c`, ya("pagos", f, k) ?? nuevo("pagos", k, f.id, de("pagos", f, k))])) });
      // historial: el resumen viejo podía llevar tipo, estado, fechas o importes -> pasa cifrado a «detalle» y queda el texto genérico
      for (const f of db.prepare("SELECT * FROM historial").all()) {
        const generico = resumenDe(f.entidad, f.accion), viejo = f.resumen || "";
        insertar("historial", { id: f.id, cliente_id: f.cliente_id, fecha: f.fecha, entidad: f.entidad, accion: f.accion, resumen: generico, texto_c: f.texto_c,
          entidad_id: f.entidad === "requisitos" ? "checklist" : f.entidad_id,
          detalle_c: ya("historial", f, "detalle") ?? (viejo && viejo !== generico ? nuevo("historial", "detalle", f.id, viejo.slice(0, 300)) : null) });
      }
      // checklist y tipos editados: de la tabla/meta en claro a «meta» cifrada
      if (new Set(db.prepare("SELECT name FROM sqlite_master WHERE type = 'table'").all().map(t => t.name)).has("requisitos")) {
        const editados = new Map(leerMetaCifrada("requisitos_c") ?? []);
        for (const r of db.prepare("SELECT tipo, items FROM requisitos").all()) editados.set(r.tipo, JSON.parse(r.items));
        if (editados.size) ponerMetaCifrada("requisitos_c", [...editados]);
        db.exec("DROP TABLE requisitos");
      }
      const tiposViejos = leerMeta("tipos_proceso");
      if (tiposViejos != null) { ponerMetaCifrada("tipos_proceso_c", JSON.parse(tiposViejos)); db.prepare("DELETE FROM meta WHERE clave = 'tipos_proceso'").run(); }
      for (const t of TABLAS) db.exec(`DROP TABLE ${t}`);
      for (const t of TABLAS) db.exec(`ALTER TABLE ${t}_nuevo RENAME TO ${t}`);
      db.exec(INDICES);
      if (db.prepare("PRAGMA foreign_key_check").all().length) throw fallo("corrupto", 500);
      ponerMeta("esquema", ESQUEMA_VERSION);
    });
  } finally { db.exec("PRAGMA foreign_keys = ON"); }
  db.exec("VACUUM");
  return true;
}

// ---- copias de seguridad .crmbak ----
// Formato: «CRMBAK01» | u32 BE largo de la cabecera | cabecera JSON {version, kdf, verificador, nonce, creado} | datos cifrados | etiqueta GCM (16).
// Los datos (AES-256-GCM con la misma llave del cofre; AAD = la cabecera) son entradas [u16 largo del nombre | nombre | u64 largo | bytes]:
// «crm.db» (instantánea con VACUUM INTO) y «docs/<id>.bin» (ya cifrados). Para importar basta la clave maestra de cuando se hizo.
const MAGIA = Buffer.from("CRMBAK01");
const NOMBRE_COPIA = /^crm-\d{8}-\d{6}(-[\w-]{1,20})?\.crmbak$/;   // «-antes-importar», «-antes-migrar»…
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
    migrarEsquema();   // una copia de la versión anterior se convierte al restaurarla
    anotar(null, "copia", "importar", "importar");
    return { ok: true, copiaAnterior: anterior, ...estadoCofre() };
  } catch (e) { if (llave === k) cerrarCofre(); else k.fill(0); throw e; }
  finally { fs.rmSync(trabajo, { recursive: true, force: true }); }
}

// ---- leva 2: lo que los módulos nuevos necesitan del núcleo ----
function obtenerProceso(pid) {
  const f = db.prepare("SELECT * FROM procesos WHERE id = ?").get(id(pid, "procesoId"));
  if (!f) throw fallo("no_existe", 404);
  return filaAProceso(f);
}
const nucleo = {
  db: () => db, fallo, transaccion, cifrar, descifrar, usarLlave, leerMeta, ponerMeta, leerMetaCifrada, ponerMetaCifrada, anotar,
  nuevoId, ahora, horaLocal, normalizar, texto, id, enumerado, fecha, entero, booleano, porcentaje,
  obtenerCliente, exigirProceso, obtenerProceso, guardarDocumentoInterno, requisitos, filaADocumento, guardarPago,
  listarPagos, listarProcesos, listarPlazos,
  listarDocumentos: pid => db.prepare("SELECT * FROM documentos WHERE proceso_id = ? ORDER BY creado").all(pid).map(filaADocumento),
};
const modelos = crearModelos(nucleo);
const facturas = crearFacturas(nucleo, modelos);
const informes = crearInformes(nucleo, { facturas });
const ia = crearIa(nucleo);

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
  ...modelos.acciones,
  ...facturas.acciones,
  ...informes.acciones,
  ...ia.acciones,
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
export const _pruebas = { cerrarCofre, cerrarDb, forzarInactividad: () => { ultimoUso = Date.now() - INACTIVIDAD - 1; }, rutaDb, carpetaDocs, carpetaCopias,
  puertoIa: _puertoIa, limiteExportar: b => { MAX_EXPORTAR_DOCS = b; } };
