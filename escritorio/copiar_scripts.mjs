// Copia el ayudante y la puente de ../scripts dentro del programa antes de empaquetar (el original sigue en scripts/)
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
const aqui = path.dirname(fileURLToPath(import.meta.url)), destino = path.join(aqui, "ayudante");
fs.mkdirSync(destino, { recursive: true });
for (const nombre of ["ayudante_openscreen.mjs", "puente_pc.mjs", "puente_disco.mjs", "puente_lenguajes.mjs", "claude_local.mjs", "puente_claude.mjs", "voz_local.mjs", "narrar_voz.py", "ia_completar.mjs"]) fs.copyFileSync(path.join(aqui, "..", "scripts", nombre), path.join(destino, nombre));
console.log("copiado en", destino);
