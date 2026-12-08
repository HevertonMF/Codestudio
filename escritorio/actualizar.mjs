// Codestudio se actualiza solo al abrir: si en la carpeta del proyecto hay una versión compilada más nueva
// (escritorio/dist/linux-unpacked, la deja «npm run empaquetar»), la copia encima de la instalada y vuelve a abrir.
// La carpeta de origen está en ~/.config/codestudio/actualizar.json (la escribe copiar_scripts.mjs al empaquetar).
import { spawn } from "node:child_process";
import fs from "original-fs";   // el fs normal de Electron trata los .asar como carpetas
import os from "node:os";
import path from "node:path";

const CONFIG = path.join(os.homedir(), ".config", "codestudio", "actualizar.json");
const firma = archivo => { try { const s = fs.statSync(archivo); return `${s.size}:${Math.round(s.mtimeMs)}`; } catch { return null; } };

// true si se está actualizando (el programa se cierra y la versión nueva se abre sola)
export function buscarActualizacion(app, argumentos = []) {
  if (!app.isPackaged) return false;
  let origen;
  try { origen = JSON.parse(fs.readFileSync(CONFIG, "utf8")).origen; } catch { return false; }
  const instalado = path.dirname(process.execPath);
  if (!origen || path.resolve(origen) === instalado || !fs.existsSync(path.join(origen, "codestudio"))) return false;
  const nueva = firma(path.join(origen, "resources", "app.asar")), actual = firma(path.join(instalado, "resources", "app.asar"));
  if (!nueva || nueva === actual) return false;
  // un solo actualizador a la vez (dos ventanas abiertas a la vez no copian encima la una de la otra); el guion la quita al terminar
  const traba = instalado + ".actualizando";
  try { if (Date.now() - fs.statSync(traba).mtimeMs > 5 * 60_000) fs.rmSync(traba, { recursive: true, force: true }); } catch {}
  try { fs.mkdirSync(traba); } catch { app.exit(0); return true; }   // ya se está actualizando: esta ventana se cierra y abre la nueva
  // se copia con el programa ya cerrado; si algo falla, queda la versión de antes
  const guion = `sleep 1
rm -rf "$N" && cp -a "$O" "$N" && rm -rf "$V" && mv "$I" "$V" && mv "$N" "$I"
rmdir "$T" 2>/dev/null
exec "$I/codestudio" "$@"`;
  const hijo = spawn("sh", ["-c", guion, "actualizar", ...argumentos], {
    detached: true, stdio: "ignore",
    env: { ...process.env, O: origen, I: instalado, N: instalado + ".nuevo", V: instalado + ".viejo", T: traba },
  });
  hijo.unref();
  console.log("actualizando Codestudio desde", origen);
  app.exit(0);
  return true;
}
