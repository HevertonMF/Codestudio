// Codestudio se actualiza solo al abrir: si en la carpeta del proyecto hay una versión compilada más nueva
// (escritorio/dist/linux-unpacked, la deja «npm run empaquetar»), la copia encima de la instalada y vuelve a abrir.
// ~/.config/codestudio/actualizar.json (lo escribe copiar_scripts.mjs --registrar después de compilar) dice
// { origen, sha256 (del app.asar), sha256_arbol (de todos los archivos de la compilación) }.
// Seguridad (Revisión Muse 7, R7-8):
// - la única origen aceptada es la que quedó grabada DENTRO del programa al compilarlo (origen_actualizacion.json,
//   escritorio/dist/linux-unpacked de este repositorio); el actualizar.json no puede llevar a otra carpeta;
// - la origen se compara con realpath: nada de enlaces simbólicos, ni en el camino ni dentro de la compilación;
// - la build se compara por SHA-256 del contenido (no por tamaño y fecha): se copia primero a una carpeta aparte y
//   se verifica la COPIA (app.asar y el árbol entero) antes de cambiarla por la instalada;
// - cada intento queda en ~/.config/codestudio/actualizar.log con la origen y el hash.
import { spawn, spawnSync } from "node:child_process";
import fs from "original-fs";   // el fs normal de Electron trata los .asar como carpetas
import fsAsar from "node:fs";    // solo para leer dentro del propio app.asar
import os from "node:os";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { crearFirmas } from "./firmas.mjs";

const CARPETA_CONFIG = path.join(os.homedir(), ".config", "codestudio");
const CONFIG = path.join(CARPETA_CONFIG, "actualizar.json");
const REGISTRO = path.join(CARPETA_CONFIG, "actualizar.log");
const AQUI = path.dirname(fileURLToPath(import.meta.url));
const HASH_VALIDO = /^[0-9a-f]{64}$/;

// SHA-256 del contenido (firmas.mjs), no tamaño y fecha
const { firma, firmaArbol } = crearFirmas(fs);

function anotar(texto) {
  const linea = `${new Date().toISOString()} ${texto}`;
  console.log("actualizar:", linea);
  try { fs.mkdirSync(CARPETA_CONFIG, { recursive: true }); fs.appendFileSync(REGISTRO, linea + "\n", { mode: 0o600 }); } catch {}
}

// la origen grabada en el propio programa al compilarlo (copiar_scripts.mjs); sin ella no hay actualización
function origenPermitida() {
  try { const o = JSON.parse(fsAsar.readFileSync(path.join(AQUI, "origen_actualizacion.json"), "utf8")).origen; return typeof o === "string" && path.isAbsolute(o) ? path.resolve(o) : null; }
  catch { return null; }
}

// la carpeta de origen tal cual, sin enlaces simbólicos en el camino ni en lo que se va a ejecutar
// el mismo disco puede estar montado dos veces (~/SSD y /run/media/...): misma carpeta si el ejecutable
// tiene el mismo inodo, tamaño y fecha en los dos caminos. Lo que se copia y se verifica es siempre la permitida.
function mismaCarpeta(origen, permitida) {
  if (path.resolve(origen) === permitida) return true;
  try {
    const a = fs.lstatSync(path.join(origen, "codestudio")), b = fs.lstatSync(path.join(permitida, "codestudio"));
    return a.isFile() && b.isFile() && a.ino === b.ino && a.size === b.size && a.mtimeMs === b.mtimeMs;
  } catch { return false; }
}

function origenSegura(origen, permitida) {
  if (typeof origen !== "string" || !path.isAbsolute(origen) || !mismaCarpeta(origen, permitida)) return false;
  if (!permitida.endsWith(path.join("escritorio", "dist", "linux-unpacked"))) return false;
  try {
    if (fs.realpathSync(permitida) !== permitida || !fs.lstatSync(permitida).isDirectory()) return false;
    for (const rel of ["codestudio", path.join("resources", "app.asar")]) {
      const f = path.join(permitida, rel);
      if (!fs.lstatSync(f).isFile() || fs.realpathSync(f) !== f) return false;
    }
    return true;
  } catch { return false; }
}

// true si se está actualizando (el programa se cierra y la versión nueva se abre sola)
export function buscarActualizacion(app, argumentos = []) {
  // la auto-actualización copia una build de Linux (linux-unpacked + sh): en Windows/macOS no se intenta
  if (process.platform !== "linux" || !app.isPackaged) return false;
  let config;
  try { config = JSON.parse(fs.readFileSync(CONFIG, "utf8")); } catch { return false; }
  const { origen, sha256, sha256_arbol: sha256Arbol } = config || {};
  const instalado = path.dirname(process.execPath);
  if (!origen || path.resolve(origen) === instalado) return false;
  const actual = firma(path.join(instalado, "resources", "app.asar"));
  if (sha256 === actual) return false;   // ya es la versión compilada: lo normal en cada apertura
  if (!HASH_VALIDO.test(String(sha256)) || !HASH_VALIDO.test(String(sha256Arbol))) { anotar(`rechazada: actualizar.json sin sha256 válido (origen ${origen})`); return false; }
  const permitida = origenPermitida();
  if (!permitida || !origenSegura(origen, permitida)) { anotar(`rechazada: origen no permitida ${origen} (permitida: ${permitida})`); return false; }
  const nueva = firma(path.join(permitida, "resources", "app.asar"));
  if (nueva !== sha256) { anotar(`rechazada: el app.asar de ${permitida} tiene sha256 ${nueva}, se esperaba ${sha256}`); return false; }
  // un solo actualizador a la vez (dos ventanas abiertas a la vez no copian encima la una de la otra); el guion la quita al terminar
  const traba = instalado + ".actualizando";
  try { if (Date.now() - fs.statSync(traba).mtimeMs > 5 * 60_000) fs.rmSync(traba, { recursive: true, force: true }); } catch {}
  try { fs.mkdirSync(traba); } catch { app.exit(0); return true; }   // ya se está actualizando: esta ventana se cierra y abre la nueva
  // se copia aquí y se verifica la copia (no la origen, que podría cambiar entre la verificación y la copia)
  const copia = instalado + ".nuevo";
  const soltar = motivo => { anotar(motivo); fs.rmSync(copia, { recursive: true, force: true }); try { fs.rmdirSync(traba); } catch {} return false; };
  try { fs.rmSync(copia, { recursive: true, force: true }); } catch {}
  const cp = spawnSync("cp", ["-a", "--", permitida, copia], { stdio: "ignore", timeout: 120_000 });
  if (cp.status !== 0) return soltar(`rechazada: no se pudo copiar ${permitida}`);
  const asarCopia = firma(path.join(copia, "resources", "app.asar")), arbolCopia = firmaArbol(copia);
  if (asarCopia !== sha256 || arbolCopia !== sha256Arbol) return soltar(`rechazada: la copia de ${permitida} no coincide (app.asar ${asarCopia}, árbol ${arbolCopia}; se esperaba ${sha256}, ${sha256Arbol})`);
  // se cambia con el programa ya cerrado; si algo falla, queda la versión de antes
  const guion = `sleep 1
rm -rf "$V" && mv "$I" "$V" && mv "$N" "$I"
rmdir "$T" 2>/dev/null
exec "$I/codestudio" "$@"`;
  const hijo = spawn("sh", ["-c", guion, "actualizar", ...argumentos], {
    detached: true, stdio: "ignore",
    env: { ...process.env, I: instalado, N: copia, V: instalado + ".viejo", T: traba },
  });
  hijo.unref();
  anotar(`actualizando Codestudio desde ${permitida}: app.asar sha256 ${actual} -> ${sha256} (árbol ${sha256Arbol})`);
  app.exit(0);
  return true;
}
