// Instalación desde GitHub Releases (Linux y Windows, completo y solo
// Orquestrador): los nombres de assets tienen que coincidir entre la
// configuración de electron-builder, instalar.sh, instalar.ps1, el
// workflow de release y el README. Si uno cambia sin los demás, el comando
// de instalación de los amigos se rompe: esta prueba lo caza sin red.
import { test } from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import { execFileSync } from "node:child_process";
import { fileURLToPath } from "node:url";

const raiz = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const leer = (rel) => fs.readFileSync(path.join(raiz, rel), "utf8");
const pkg = JSON.parse(leer("escritorio/package.json"));
const orq = JSON.parse(leer("escritorio/electron-builder.orquestrador.json"));

const ASSETS = [
  "Codestudio-Linux.AppImage",
  "Codestudio-Windows.exe",
  "Codestudio-Windows-Portable.exe",
  "Codestudio-Orquestrador-Linux.AppImage",
  "Codestudio-Orquestrador-Windows.exe",
  "Codestudio-Orquestrador-Windows-Portable.exe",
];

test("build Windows: nsis + portable, icono y nombres de assets fijos", () => {
  assert.deepEqual(pkg.build.win.target, ["nsis", "portable"]);
  assert.equal(pkg.build.win.icon, "build/icon.png");
  assert.equal(pkg.build.linux.artifactName, "Codestudio-Linux.${ext}");
  assert.equal(pkg.build.nsis.artifactName, "Codestudio-Windows.${ext}");
  assert.equal(pkg.build.portable.artifactName, "Codestudio-Windows-Portable.${ext}");
  assert.equal(pkg.build.nsis.perMachine, false);
  assert.match(pkg.scripts.empaquetar, /--linux AppImage/);
  assert.match(pkg.scripts["empaquetar:win"], /--win nsis portable/);
  assert.doesNotMatch(pkg.scripts["empaquetar:win"], /--registrar/);
});

test("variante Orquestrador: otro producto, mismos archivos, modo.json", () => {
  assert.equal(orq.productName, "Codestudio Orquestrador");
  assert.notEqual(orq.appId, pkg.build.appId);
  assert.deepEqual(orq.files, pkg.build.files);
  assert.deepEqual(orq.extraResources, [{ from: "modo-orquestrador.json", to: "modo.json" }]);
  assert.equal(JSON.parse(leer("escritorio/modo-orquestrador.json")).soloOrquestacion, true);
  assert.equal(orq.linux.artifactName, "Codestudio-Orquestrador-Linux.${ext}");
  assert.equal(orq.nsis.artifactName, "Codestudio-Orquestrador-Windows.${ext}");
  assert.equal(orq.portable.artifactName, "Codestudio-Orquestrador-Windows-Portable.${ext}");
  assert.match(pkg.scripts["empaquetar:orquestrador:linux"], /electron-builder\.orquestrador\.json/);
  assert.match(pkg.scripts["empaquetar:orquestrador:win"], /electron-builder\.orquestrador\.json/);
});

test("instalar.sh e instalar.ps1 descargan de Releases y verifican SHA-256", () => {
  const sh = leer("instalar.sh");
  const ps1 = leer("instalar.ps1");
  execFileSync("sh", ["-n", path.join(raiz, "instalar.sh")]);
  for (const texto of [sh, ps1]) {
    assert.match(texto, /HevertonMF\/treino-entrevista/);
    assert.match(texto, /releases\/latest\/download/);
    assert.match(texto, /SHA256SUMS\.txt/);
    assert.match(texto, /CODESTUDIO_VARIANTE/);
    assert.doesNotMatch(texto, /http:\/\/(?!localhost)/);
  }
  assert.match(sh, /Codestudio-Linux\.AppImage/);
  assert.match(sh, /Codestudio-Orquestrador-Linux\.AppImage/);
  assert.match(sh, /chmod \+x/);
  assert.doesNotMatch(sh, /\bsudo\b/);
  assert.match(ps1, /Codestudio-Windows\.exe/);
  assert.match(ps1, /Codestudio-Orquestrador-Windows\.exe/);
  assert.match(ps1, /Get-FileHash/);
  assert.match(ps1, /SmartScreen/);
});

test("workflow de release construye los 4 y publica assets + SHA256SUMS", () => {
  const wf = leer(".github/workflows/release.yml");
  for (const asset of ASSETS) assert.ok(wf.includes(asset), `release.yml no publica ${asset}`);
  assert.match(wf, /windows-latest/);
  assert.match(wf, /ubuntu-latest/);
  assert.match(wf, /SHA256SUMS\.txt/);
  assert.match(wf, /workflow_dispatch/);
  assert.match(wf, /contents: write/);
});

test("README trae los 4 comandos y las notas honestas", () => {
  const readme = leer("README.md");
  assert.match(readme, /curl -fsSL https:\/\/raw\.githubusercontent\.com\/HevertonMF\/treino-entrevista\/main\/instalar\.sh \| sh/);
  assert.match(readme, /CODESTUDIO_VARIANTE=orquestrador sh/);
  assert.match(readme, /irm https:\/\/raw\.githubusercontent\.com\/HevertonMF\/treino-entrevista\/main\/instalar\.ps1 \| iex/);
  assert.match(readme, /\$env:CODESTUDIO_VARIANTE='orquestrador'/);
  assert.match(readme, /SmartScreen/);
  assert.match(readme, /gasta su cuota/);
});

test("solo Orquestación arranca en la Orquestación y esconde el resto", () => {
  const html = leer("web/index.html");
  assert.match(html, /const SOLO_ORQUESTACION = !!window\.codestudioNativo\?\.soloOrquestacion/);
  assert.match(html, /if \(SOLO_ORQUESTACION && vista !== "cuenta"\) vista = "orquestacion"/);
  assert.match(html, /if \(SOLO_ORQUESTACION\) cambiarVista\("orquestacion"\)/);
  const principal = leer("escritorio/principal.mjs");
  assert.match(principal, /modo\.json/);
  assert.match(principal, /--codestudio-solo-orquestacion/);
  const precarga = leer("escritorio/precarga.cjs");
  assert.match(precarga, /plataforma: process\.platform/);
  assert.match(precarga, /soloOrquestacion: process\.argv\.includes\("--codestudio-solo-orquestacion"\)/);
});

test("abrir carpeta y entorno de agentes por plataforma", async () => {
  const { comandoAbrirCarpeta } = await import("../scripts/proyectos_local.mjs");
  assert.equal(comandoAbrirCarpeta("linux"), "xdg-open");
  assert.equal(comandoAbrirCarpeta("win32"), "explorer.exe");
  assert.equal(comandoAbrirCarpeta("darwin"), "open");
  const entorno = leer("scripts/entorno_agente.mjs");
  assert.match(entorno, /"USERPROFILE", "APPDATA", "LOCALAPPDATA", "SystemRoot", "COMSPEC", "PATHEXT"/);
  assert.match(entorno, /if \(process\.platform !== "win32"\) e\.SHELL = "\/bin\/bash"/);
  const actualizar = leer("escritorio/actualizar.mjs");
  assert.match(actualizar, /if \(process\.platform !== "linux" \|\| !app\.isPackaged\) return false/);
});
