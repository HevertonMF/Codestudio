// Puente con el PC, parte 3: servidores de lenguaje (los mismos «motores» del VS Code) y cliente de MySQL.
// Lo usa scripts/puente_pc.mjs, que ya comprobó el token.
//  - LSP: el servidor corre en el PC sobre la carpeta vinculada; el editor habla JSON-RPC con él (POST para enviar, SSE para recibir).
//  - MySQL: cada consulta usa el cliente «mysql» del sistema; la contraseña va por la variable MYSQL_PWD (nunca en la línea de órdenes)
//    y no se guarda: el editor la manda en cada petición.
import { spawn, execFile } from "node:child_process";
import crypto from "node:crypto";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";

const BIN_LSP = path.join(os.homedir(), ".local/share/codestudio-lsp/node_modules/.bin");
const error = (codigo, status, detalle) => Object.assign(new Error(codigo), { status, detalle });
const existe = ruta => { try { fs.accessSync(ruta, fs.constants.X_OK); return true; } catch { return false; } };
const PATH_COMPLETO = [BIN_LSP, path.join(os.homedir(), ".local/bin"), "/usr/local/bin", "/usr/bin", "/bin"].join(":");

// ---- qué servidor usar para cada lenguaje ----
function comandoLsp(lenguaje, raiz) {
  const bin = n => path.join(BIN_LSP, n);
  switch (lenguaje) {
    case "python": return [bin("pyright-langserver"), ["--stdio"]];
    case "javascript": case "typescript": return [bin("typescript-language-server"), ["--stdio"]];
    case "html": return [bin("vscode-html-language-server"), ["--stdio"]];
    case "css": return [bin("vscode-css-language-server"), ["--stdio"]];
    case "json": return [bin("vscode-json-language-server"), ["--stdio"]];
    case "java": {   // Eclipse JDT LS: necesita el JDK y la carpeta de jdtls en ~/.local/share/codestudio-lsp/jdtls
      const jdtls = path.join(os.homedir(), ".local/share/codestudio-lsp/jdtls/bin/jdtls");
      const datos = path.join(os.homedir(), ".cache/codestudio/jdtls", crypto.createHash("sha1").update(raiz).digest("hex").slice(0, 12));
      return [jdtls, ["-data", datos]];
    }
    default: return null;
  }
}
function lenguajesDisponibles() {
  const r = {};
  for (const l of ["python", "javascript", "typescript", "html", "css", "json", "java"]) { const c = comandoLsp(l, "/"); r[l] = !!c && existe(c[0]); }
  return r;
}

// ---- sesiones LSP: mensajes con cabecera Content-Length en los dos sentidos ----
const sesiones = new Map(); let siguiente = 1;
function abrirLsp(raiz, lenguaje) {
  const c = comandoLsp(String(lenguaje), raiz);
  if (!c || !existe(c[0])) throw error("lenguaje", 404);
  if ([...sesiones.values()].filter(s => !s.fin).length >= 8) throw error("ocupado", 409);
  const hijo = spawn(c[0], c[1], { cwd: raiz, env: { ...process.env, PATH: PATH_COMPLETO } });
  const id = String(siguiente++), s = { hijo, cola: [], oyentes: new Set(), fin: false, buf: Buffer.alloc(0), raiz };
  const emitir = ev => { s.cola.push(ev); if (s.cola.length > 2000) s.cola.splice(0, 500); for (const o of s.oyentes) o(ev); };
  hijo.stdout.on("data", d => {
    s.buf = Buffer.concat([s.buf, d]);
    for (;;) {
      const fin = s.buf.indexOf("\r\n\r\n"); if (fin < 0) break;
      const m = /Content-Length:\s*(\d+)/i.exec(s.buf.subarray(0, fin).toString("ascii"));
      if (!m) { s.buf = s.buf.subarray(fin + 4); continue; }
      const largo = Number(m[1]); if (s.buf.length < fin + 4 + largo) break;
      const cuerpo = s.buf.subarray(fin + 4, fin + 4 + largo).toString("utf8"); s.buf = s.buf.subarray(fin + 4 + largo);
      try { emitir({ t: "msg", m: JSON.parse(cuerpo) }); } catch {}
    }
  });
  hijo.stderr.on("data", d => emitir({ t: "log", d: d.toString("utf8").slice(0, 2000) }));
  hijo.on("error", e => emitir({ t: "log", d: String(e.message) }));
  hijo.on("close", codigo => { s.fin = true; emitir({ t: "fin", codigo }); setTimeout(() => sesiones.delete(id), 60_000); });
  sesiones.set(id, s);
  return { id, raiz: "file://" + raiz };   // el editor arma las URIs de los archivos con esta raíz
}
function enviarLsp(id, mensaje) {
  const s = sesiones.get(String(id || "")); if (!s || s.fin) throw error("sesion", 404);
  const texto = JSON.stringify(mensaje); s.hijo.stdin.write(`Content-Length: ${Buffer.byteLength(texto, "utf8")}\r\n\r\n${texto}`);
  return { ok: true };
}

// ---- MySQL ----
function ejecutarMysql(c, sql, { tabla = true } = {}) {
  const args = ["--batch", "--raw", "--column-names", "--default-character-set=utf8mb4", "--connect-timeout=5",
    "-h", String(c.host || "127.0.0.1"), "-P", String(Number(c.puerto) || 3306), "-u", String(c.usuario || "root")];
  if (c.base) args.push("-D", String(c.base));
  if (!/^[\w.@-]{1,80}$/.test(String(c.usuario || "root")) || !/^[\w.-]{1,255}$/.test(String(c.host || "127.0.0.1")) || (c.base && !/^[\w$-]{1,64}$/.test(String(c.base))))
    return Promise.reject(error("datos", 400));
  return new Promise((ok, mal) => {
    const hijo = execFile("mysql", args, { timeout: 30_000, maxBuffer: 30_000_000, env: { ...process.env, MYSQL_PWD: String(c.clave ?? "") } }, (e, stdout, stderr) => {
      if (e) return mal(error("mysql", 422, String(stderr || e.message).replace(/^mysql: \[Warning\].*\n?/m, "").trim().slice(0, 1000)));
      ok(stdout);
    });
    hijo.stdin.end(String(sql));
  });
}
function leerTsv(texto) {   // salida --batch: columnas separadas por tab; \n \t \\ escapados; NULL literal
  const des = v => v === "NULL" ? null : v.replace(/\\(.)/g, (m, x) => (x === "n" ? "\n" : x === "t" ? "\t" : x === "0" ? "\0" : x));
  const lineas = texto.split("\n").filter((l, i, a) => !(i === a.length - 1 && l === ""));
  if (!lineas.length) return { columnas: [], filas: [] };
  const columnas = lineas[0].split("\t"), filas = lineas.slice(1).map(l => l.split("\t").map(des));
  return { columnas, filas };
}
async function consultaMysql(c) {
  const sql = String(c.sql || "").trim();
  if (!sql) throw error("datos", 400);
  const inicio = Date.now(), salida = await ejecutarMysql(c, sql);
  const { columnas, filas } = leerTsv(salida);
  return { columnas, filas: filas.slice(0, 1000), total: filas.length, truncado: filas.length > 1000, ms: Date.now() - inicio };
}
async function esquemaMysql(c) {
  const sql = c.base
    ? `SELECT TABLE_NAME, COLUMN_NAME, COLUMN_TYPE, COLUMN_KEY FROM information_schema.COLUMNS WHERE TABLE_SCHEMA = DATABASE() ORDER BY TABLE_NAME, ORDINAL_POSITION;`
    : `SELECT SCHEMA_NAME FROM information_schema.SCHEMATA WHERE SCHEMA_NAME NOT IN ('information_schema','performance_schema','mysql','sys') ORDER BY 1;`;
  const { filas } = leerTsv(await ejecutarMysql(c, sql));
  if (!c.base) return { bases: filas.map(f => f[0]) };
  const tablas = {};
  for (const [tabla, col, tipo, clave] of filas) (tablas[tabla] ||= []).push({ nombre: col, tipo, clave });
  return { tablas };
}

// ---- rutas /pc/lsp/… y /pc/mysql/… ----
export async function atenderLenguajes({ req, res, ruta, url, responder, leerCuerpo, carpetaDe, cabeceras }) {
  if (!ruta.startsWith("/pc/lsp/") && !ruta.startsWith("/pc/mysql/")) return false;
  if (req.method === "GET" && ruta === "/pc/lsp/lenguajes") return responder(200, { lenguajes: lenguajesDisponibles(), java: !!(await new Promise(ok => execFile("bash", ["-lc", "command -v java"], e => ok(!e)))) }), true;
  if (req.method === "GET" && ruta === "/pc/lsp/salida") {
    const s = sesiones.get(url.searchParams.get("id") || ""); if (!s) return responder(404, { error: "sesion" }), true;
    res.writeHead(200, { ...cabeceras, "Content-Type": "text/event-stream", "Cache-Control": "no-cache", Connection: "keep-alive" });
    const enviar = ev => res.write(`data: ${JSON.stringify(ev)}\n\n`);
    for (const ev of s.cola) enviar(ev);
    if (s.fin) return res.end(), true;
    const oyente = ev => { enviar(ev); if (ev.t === "fin") res.end(); };
    s.oyentes.add(oyente); req.on("close", () => s.oyentes.delete(oyente));
    return true;
  }
  if (req.method !== "POST") return false;
  const c = await leerCuerpo(req);
  switch (ruta) {
    case "/pc/lsp/abrir": return responder(200, abrirLsp(fs.realpathSync(carpetaDe(c.proyecto)), c.lenguaje)), true;
    case "/pc/lsp/enviar": return responder(200, enviarLsp(c.id, c.mensaje)), true;
    case "/pc/lsp/cerrar": { const s = sesiones.get(String(c.id || "")); if (s && !s.fin) s.hijo.kill("SIGTERM"); return responder(200, { ok: true }), true; }
    case "/pc/mysql/consulta": return responder(200, await consultaMysql(c)), true;
    case "/pc/mysql/esquema": return responder(200, await esquemaMysql(c)), true;
  }
  return false;
}
