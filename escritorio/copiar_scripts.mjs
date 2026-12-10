// Copia el ayudante y la puente de ../scripts dentro del programa antes de empaquetar (el original sigue en scripts/)
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { fileURLToPath } from "node:url";
const aqui = path.dirname(fileURLToPath(import.meta.url)), destino = path.join(aqui, "ayudante");
fs.mkdirSync(destino, { recursive: true });
for (const nombre of ["ayudante_openscreen.mjs", "puente_pc.mjs", "puente_disco.mjs", "puente_lenguajes.mjs", "claude_local.mjs", "puente_claude.mjs", "voz_local.mjs", "narrar_voz.py", "copias_local.mjs", "sqlite_puente.py", "plantillas.mjs", "publicar_web.mjs", "secretos.mjs", "java_pruebas.mjs", "ia_completar.mjs", "venv_python.mjs", "migraciones.mjs", "requisitos_pc.mjs", "formatear.mjs", "video_local.mjs", "demo_local.mjs", "git_seguro.mjs", "crm_local.mjs", "crm_modelos.mjs", "crm_facturas.mjs", "crm_informes.mjs", "crm_ia.mjs"]) fs.copyFileSync(path.join(aqui, "..", "scripts", nombre), path.join(destino, nombre));
console.log("copiado en", destino);
// el programa instalado se actualiza solo desde esta compilación (ver actualizar.mjs)
const config = path.join(os.homedir(), ".config", "codestudio", "actualizar.json");
fs.mkdirSync(path.dirname(config), { recursive: true });
fs.writeFileSync(config, JSON.stringify({ origen: path.join(aqui, "dist", "linux-unpacked") }, null, 1));
