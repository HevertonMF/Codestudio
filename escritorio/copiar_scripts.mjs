// Antes de empaquetar (sin argumentos): copia el ayudante y la puente de ../scripts dentro del programa (el original sigue en scripts/)
// y graba la origen de las actualizaciones. Después (--registrar): graba el sha256 de la compilación en actualizar.json
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { crearFirmas } from "./firmas.mjs";
const aqui = path.dirname(fileURLToPath(import.meta.url)), destino = path.join(aqui, "ayudante");
fs.mkdirSync(destino, { recursive: true });
const ARCHIVOS = ["ayudante_openscreen.mjs", "anexos_local.mjs", "puente_pc.mjs", "puente_disco.mjs", "puente_espacios.mjs", "orquestracion.mjs", "orquestracion_ejecutar.mjs", "orquestracion_muse.mjs", "orquestracion_chefe.mjs", "groq_local.mjs", "orquestracion_cuotas.mjs", "anotaciones.mjs", "puente_lenguajes.mjs", "claude_local.mjs", "puente_claude.mjs", "voz_local.mjs", "voz_transcribir.mjs", "narrar_voz.py", "copias_local.mjs", "sqlite_puente.py", "plantillas.mjs", "publicar_web.mjs", "secretos.mjs", "java_pruebas.mjs", "ia_completar.mjs", "venv_python.mjs", "migraciones.mjs", "requisitos_pc.mjs", "formatear.mjs", "video_local.mjs", "arreglar_video.mjs", "demo_local.mjs", "git_seguro.mjs", "entorno_agente.mjs", "orquestracion_esencial.mjs", "proyectos_local.mjs", "crm_local.mjs", "crm_modelos.mjs", "crm_facturas.mjs", "crm_informes.mjs", "crm_ia.mjs", "api_local.mjs"];
if (!process.argv.includes("--registrar")) {
  for (const nombre of ARCHIVOS) fs.copyFileSync(path.join(aqui, "..", "scripts", nombre), path.join(destino, nombre));
  console.log("copiado en", destino);
  // el worker.js del sitio y sus migraciones: el ayudante los corre en el PC para /api/* sin internet (api_local.mjs)
  const sitio = path.join(destino, "sitio");
  fs.rmSync(sitio, { recursive: true, force: true });
  fs.mkdirSync(path.join(sitio, "scripts"), { recursive: true });
  fs.copyFileSync(path.join(aqui, "..", "worker.js"), path.join(sitio, "worker.mjs"));   // .mjs: en el programa no hay "type": "module"
  fs.copyFileSync(path.join(aqui, "..", "scripts", "ia_completar.mjs"), path.join(sitio, "scripts", "ia_completar.mjs"));
  fs.copyFileSync(path.join(aqui, "..", "scripts", "soluciones.mjs"), path.join(sitio, "scripts", "soluciones.mjs"));
  fs.cpSync(path.join(aqui, "..", "migrations"), path.join(sitio, "migrations"), { recursive: true });
  console.log("worker local copiado en", sitio);
  // las telas de web/ que el programa abre siempre (telas_locales.mjs): copia nueva cada vez, sin restos de la anterior
  const telas = path.join(aqui, "web_local");
  fs.rmSync(telas, { recursive: true, force: true });
  fs.cpSync(path.join(aqui, "..", "web"), telas, { recursive: true });
  console.log("telas copiadas en", telas);
}
// el programa instalado se actualiza solo desde esta compilación (ver actualizar.mjs)
const compilacion = path.join(fs.realpathSync(aqui), "dist", "linux-unpacked");
if (!process.argv.includes("--registrar")) {
  // antes de compilar: la única origen que el programa aceptará queda grabada dentro de él
  fs.writeFileSync(path.join(aqui, "origen_actualizacion.json"), JSON.stringify({ origen: compilacion }, null, 1));
} else {
  // después de compilar: el hash esperado del app.asar y de la carpeta entera, para que el programa instalado
  // solo se actualice si la compilación es exactamente esta
  const { firma, firmaArbol } = crearFirmas(fs);
  const sha256 = firma(path.join(compilacion, "resources", "app.asar")), sha256Arbol = firmaArbol(compilacion);
  if (!sha256 || !sha256Arbol) { console.error("no hay compilación válida en", compilacion); process.exit(1); }
  const config = path.join(os.homedir(), ".config", "codestudio", "actualizar.json");
  fs.mkdirSync(path.dirname(config), { recursive: true });
  fs.writeFileSync(config, JSON.stringify({ origen: compilacion, sha256, sha256_arbol: sha256Arbol }, null, 1));
  console.log("registrado en", config, "app.asar sha256", sha256);
}
