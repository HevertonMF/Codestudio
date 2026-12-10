// Migraciones del banco versionadas por proyecto: migraciones/NNN_nombre.up.sql, migraciones/NNN_nombre.down.sql y migraciones/seed.sql.
//  POST /pc/migraciones {proyecto, motor:"sqlite", ruta:"<.db relativo>", accion}
//                       {proyecto, motor:"mysql", host, puerto, usuario, clave, base, accion}
//   estado   -> { migraciones:[{id, aplicada, fecha?, tieneDown}], seed }
//   aplicar  -> { aplicadas:[ids] } · para en el primer error con 422 { error:"sql", id, detalle }
//   revertir -> { revertida:id } · sin .down.sql: 409 { error:"sin_down" }
//   seed     -> { ok }
// Con motor mysql, aplicar/revertir/seed exigen confirmado: true; si falta, 428 { error:"confirmar", host, base, local }.
// Lo aplicado queda en la tabla _migraciones (id, fecha) del propio banco.
// SQLite va por scripts/sqlite_puente.py (accion «migrar», sin ATTACH/DETACH); MySQL por el cliente «mysql» (contraseña en MYSQL_PWD).
import fs from "node:fs";
import path from "node:path";
import { dentroReal } from "./puente_disco.mjs";
import { ejecutarMysql, exigirConfirmacion, leerTsv, validarConexion } from "./puente_lenguajes.mjs";

const error = (codigo, status, extra = {}) => Object.assign(new Error(codigo), { status, ...extra });
const NOMBRE = /^(\d{3}_[\w-]{1,80})\.(up|down)\.sql$/;
const MAX_SQL = 20_000_000;

// los .sql de migraciones/ (solo archivos normales dentro del proyecto), en orden por id
export function leerMigraciones(raiz) {
  let carpeta;
  try { carpeta = dentroReal(raiz, "migraciones", { debeExistir: true }); } catch { return { migraciones: [], seed: null }; }
  const leer = nombre => {
    const abs = dentroReal(raiz, path.join("migraciones", nombre), { debeExistir: true });
    const st = fs.statSync(abs);
    if (!st.isFile() || st.size > MAX_SQL) throw error("datos", 400, { detalle: `migraciones/${nombre}` });
    return fs.readFileSync(abs, "utf8");
  };
  const porId = new Map();
  let seed = null;
  for (const nombre of fs.readdirSync(carpeta).sort()) {
    if (nombre === "seed.sql") { seed = leer(nombre); continue; }
    const m = NOMBRE.exec(nombre); if (!m) continue;
    const x = porId.get(m[1]) || { id: m[1], up: null, down: null };
    x[m[2]] = leer(nombre); porId.set(m[1], x);
  }
  // una migración sin .up.sql no se puede aplicar: no entra en la lista
  return { migraciones: [...porId.values()].filter(x => x.up != null).sort((a, b) => a.id.localeCompare(b.id)), seed };
}

// ---- MySQL ----
// quita las líneas finales vacías o de comentario y termina con «;» (el cliente da error con un «;» suelto)
function cerrarSql(sql) {
  const lineas = String(sql).split("\n");
  while (lineas.length && /^\s*(--.*|#.*)?$/.test(lineas.at(-1))) lineas.pop();
  const texto = lineas.join("\n").trimEnd();
  return !texto ? "" : texto.endsWith(";") ? texto : texto + ";";
}
const textoSql = t => "'" + String(t).replace(/\\/g, "\\\\").replace(/'/g, "''") + "'";
async function aplicadasMysql(c) {
  const hay = leerTsv(await ejecutarMysql(c, "SELECT COUNT(*) FROM information_schema.TABLES WHERE TABLE_SCHEMA = DATABASE() AND TABLE_NAME = '_migraciones';"));
  if (Number(hay.filas[0]?.[0] || 0) === 0) return {};
  return Object.fromEntries(leerTsv(await ejecutarMysql(c, "SELECT id, fecha FROM _migraciones;")).filas.map(([id, fecha]) => [id, fecha]));
}
// el .sql y su anotación en una transacción (el DDL de MySQL confirma solo, así que en ese caso no se puede deshacer)
async function enTransaccionMysql(c, id, sql, despues) {
  try { await ejecutarMysql(c, `START TRANSACTION;\n${cerrarSql(sql)}\n${despues}\nCOMMIT;`); }
  catch (e) { throw error("sql", 422, { id, detalle: e.detalle || e.message }); }
}
async function migrarMysql(c, paso, { migraciones, seed }) {
  validarConexion(c);
  const hechas = await aplicadasMysql(c);
  if (paso === "estado") return estadoDe(migraciones, seed, hechas);
  if (paso === "aplicar") {
    await ejecutarMysql(c, "CREATE TABLE IF NOT EXISTS _migraciones (id VARCHAR(100) PRIMARY KEY, fecha VARCHAR(40) NOT NULL);");
    const aplicadas = [];
    for (const m of migraciones) {
      if (m.id in hechas) continue;
      const fecha = new Date().toISOString().replace(/\.\d+Z$/, "Z");
      try { await enTransaccionMysql(c, m.id, m.up, `INSERT INTO _migraciones (id, fecha) VALUES (${textoSql(m.id)}, ${textoSql(fecha)});`); }
      catch (e) { e.aplicadas = aplicadas; throw e; }
      aplicadas.push(m.id);
    }
    return { aplicadas };
  }
  if (paso === "revertir") {
    const ultima = Object.keys(hechas).sort().at(-1);
    if (!ultima) throw error("sin_aplicadas", 409);
    const m = migraciones.find(x => x.id === ultima);
    if (!m || m.down == null) throw error("sin_down", 409, { id: ultima });
    await enTransaccionMysql(c, ultima, m.down, `DELETE FROM _migraciones WHERE id = ${textoSql(ultima)};`);
    return { revertida: ultima };
  }
  if (paso === "seed") {
    if (seed == null) throw error("sin_seed", 404);
    try { await ejecutarMysql(c, cerrarSql(seed)); } catch (e) { throw error("sql", 422, { id: "seed", detalle: e.detalle || e.message }); }
    return { ok: true };
  }
  throw error("datos", 400);
}
function estadoDe(migraciones, seed, hechas) {
  return { migraciones: migraciones.map(m => ({ id: m.id, aplicada: m.id in hechas, ...(m.id in hechas ? { fecha: hechas[m.id] } : {}), tieneDown: m.down != null })), seed: seed != null };
}

// ---- SQLite ----
async function migrarSqlite(raiz, c, paso, { migraciones, seed }, ejecutarSqlite) {
  const archivo = dentroReal(raiz, String(c.ruta || ""));
  if (!/\.(db|sqlite|sqlite3)$/i.test(archivo)) throw error("ruta", 400);
  if (paso !== "aplicar" && paso !== "estado" && !fs.existsSync(archivo)) throw error("no_existe", 404);
  const r = await ejecutarSqlite({ accion: "migrar", paso, ruta: archivo, migraciones, seed }, 120_000);
  if (r.error === "sql") throw error("sql", 422, { id: r.id, detalle: r.detalle, aplicadas: r.aplicadas });
  if (r.error === "sin_down") throw error("sin_down", 409, { id: r.id });
  if (r.error === "sin_aplicadas") throw error("sin_aplicadas", 409);
  if (r.error === "sin_seed") throw error("sin_seed", 404);
  if (r.error) throw error("sqlite", 400, { detalle: r.detalle });
  return r;
}

let ocupado = false;
export async function accionMigraciones(raiz, c, ejecutarSqlite) {
  const paso = String(c.accion || "");
  if (!["estado", "aplicar", "revertir", "seed"].includes(paso) || !["sqlite", "mysql", undefined].includes(c.motor)) throw error("datos", 400);
  const datos = leerMigraciones(raiz);
  if (paso === "estado") return c.motor === "mysql" ? migrarMysql(c, paso, datos) : migrarSqlite(raiz, c, paso, datos, ejecutarSqlite);
  if (c.motor === "mysql") { validarConexion(c); exigirConfirmacion(c); }   // cambia una base MySQL: la persona confirma host y base
  // SQLite también (R4-4): aplicar/revertir/seed cambian el .db del proyecto, solo con confirmado:true (si no, 428 «confirmar»)
  else if (c.confirmado !== true) throw error("confirmar", 428, { local: true });
  if (ocupado) throw error("ocupado", 409);   // aplicar/revertir/seed: uno a la vez
  ocupado = true;
  try {
    if (c.motor === "mysql") return await migrarMysql(c, paso, datos);
    return await migrarSqlite(raiz, c, paso, datos, ejecutarSqlite);
  } finally { ocupado = false; }
}
