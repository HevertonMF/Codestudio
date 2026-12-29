import { test } from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { crearAtenderAnexos, copiarAnexosA, marcasAnexos, limpiarAnexos, nombreSeguro, tamanoLegible, MAX_ANEXO } from "../scripts/anexos_local.mjs";
import { prepararAnexosWorktree } from "../scripts/orquestracion_ejecutar.mjs";

// Anexos del pedido del orquestador: suben directo al disco (hasta 300 MB), el PDF pasa por pdftotext, se copian a la
// carpeta de trabajo de la IA y esa carpeta queda fuera del Git. Todo en carpetas temporales.
const tmp = () => fs.mkdtempSync(path.join(os.tmpdir(), "anexos-"));
const pedido = (trozos, { largo } = {}) => ({ method: "POST", headers: largo != null ? { "content-length": String(largo) } : {}, resume() {},
  async *[Symbol.asyncIterator]() { for (const t of trozos) yield Buffer.from(t); } });
async function llamar(atender, nombre, trozos, opciones) {
  let salida = null;
  const url = new URL("http://127.0.0.1/pc/anexos?" + new URLSearchParams({ nombre }));
  const atendido = await atender({ req: pedido(trozos, opciones), ruta: "/pc/anexos", url, responder: (estado, datos) => { salida = { estado, datos }; } });
  return { atendido, ...salida };
}

test("un archivo de texto sube en trozos y devuelve id, tamaño y extracto", async () => {
  const base = tmp(), atender = crearAtenderAnexos({ base });
  const r = await llamar(atender, "spec.md", ["# Spec\n", "Cores: azul\n"]);
  assert.equal(r.estado, 200);
  assert.match(r.datos.id, /^[a-f0-9]{12}$/);
  assert.deepEqual({ ...r.datos, id: "x" }, { id: "x", nombre: "spec.md", tam: 19, texto: true, extracto: "# Spec\nCores: azul\n" });
  assert.equal(fs.readFileSync(path.join(base, r.datos.id, "spec.md"), "utf8"), "# Spec\nCores: azul\n");
  assert.equal(fs.statSync(path.join(base, r.datos.id)).mode & 0o777, 0o700);
  // otra ruta no es suya
  assert.equal(await atender({ req: pedido([]), ruta: "/pc/otra", url: new URL("http://x/pc/otra"), responder() {} }), false);
});

test("PDF: cabecera %PDF- y texto con pdftotext; un falso PDF o binario como texto se rechaza y no queda nada", async () => {
  const base = tmp();
  const ejecutar = (cmd, args, _o, cb) => { assert.equal(cmd, "pdftotext"); assert.deepEqual(args.slice(0, 3), ["-enc", "UTF-8", "-q"]); cb(null, Buffer.from("Texto do PDF\nPágina 1")); };
  const atender = crearAtenderAnexos({ base, ejecutar });
  const r = await llamar(atender, "relatorio.pdf", ["%PDF-1.7\n", "conteudo binario"]);
  assert.equal(r.estado, 200);
  assert.equal(r.datos.texto, true);
  assert.equal(r.datos.extracto, "Texto do PDF\nPágina 1");
  assert.equal(fs.readFileSync(path.join(base, r.datos.id, "relatorio.pdf.txt"), "utf8"), "Texto do PDF\nPágina 1");
  const falso = await llamar(atender, "falso.pdf", ["nao sou pdf"]);
  assert.deepEqual([falso.estado, falso.datos], [400, { error: "tipo" }]);
  const binario = await llamar(atender, "codigo.js", ["abc\u0000def"]);
  assert.deepEqual([binario.estado, binario.datos], [400, { error: "tipo" }]);
  assert.equal(fs.readdirSync(base).length, 1, "solo el PDF bueno queda");
  // sin pdftotext: el PDF queda, sin texto
  const sinPdftotext = crearAtenderAnexos({ base, ejecutar: (_c, _a, _o, cb) => cb(new Error("ENOENT"), Buffer.alloc(0)) });
  const s = await llamar(sinPdftotext, "outro.pdf", ["%PDF-1.4"]);
  assert.deepEqual([s.estado, s.datos.texto, s.datos.extracto], [200, false, ""]);
});

test("límites: 300 MB, tipo, nombre y vacío", async () => {
  const base = tmp(), atender = crearAtenderAnexos({ base });
  assert.deepEqual((await llamar(atender, "grande.pdf", ["x"], { largo: MAX_ANEXO + 1 })).datos, { error: "grande" });
  assert.deepEqual((await llamar(atender, "video.mp4", ["x"])).datos, { error: "tipo" });
  assert.deepEqual((await llamar(atender, ".env", ["x"])).datos, { error: "tipo" });
  assert.deepEqual((await llamar(atender, "vazio.txt", [])).datos, { error: "vacio" });
  assert.equal(nombreSeguro("../../etc/passwd.txt"), "passwd.txt");
  assert.equal(tamanoLegible(12 * 1048576), "12,0 MB");
  assert.equal(fs.readdirSync(base).length, 0);
});

test("copia los anexos citados a .codestudio/anexos/ y el exclude del Git los deja fuera", async () => {
  const base = tmp(), atender = crearAtenderAnexos({ base, ejecutar: (_c, _a, _o, cb) => cb(null, Buffer.from("texto")) });
  const a = (await llamar(atender, "spec.pdf", ["%PDF-1.7 x"])).datos, b = (await llamar(atender, "notas.md", ["oi"])).datos;
  const texto = `Faça o site.\n[Anexo: spec.pdf · 10 B · ${a.id}]\ntrecho\n[Fim do anexo]\n[Anexo: notas.md · 2 B · ${b.id}]\n[Anexo: falso.md · 2 B · ffffffffffff]`;
  assert.deepEqual(marcasAnexos(texto).map(m => m.nombre), ["spec.pdf", "notas.md", "falso.md"]);
  const worktree = tmp();
  assert.deepEqual(copiarAnexosA(worktree, texto, { base }).sort(), ["notas.md", "spec.pdf", "spec.pdf.txt"]);
  assert.equal(fs.readFileSync(path.join(worktree, ".codestudio", "anexos", "notas.md"), "utf8"), "oi");
  // prepararAnexosWorktree: exclude en el directorio común del Git (una sola vez, aunque se llame dos veces) y la nota
  const comun = path.join(worktree, ".git-comun");
  const git = async (_dir, args) => { assert.deepEqual(args, ["rev-parse", "--git-common-dir"]); return { codigo: 0, stdout: ".git-comun\n" }; };
  for (let vez = 0; vez < 2; vez++) {
    const nota = await prepararAnexosWorktree(worktree, ["Sua parte", texto], { copiar: (w, t) => copiarAnexosA(w, t, { base }), git });
    assert.match(nota, /^\n\nAnexos do pedido \(só leitura, fora do Git\) em \.codestudio\/anexos\/: .*spec\.pdf\.txt.*não os altere nem os inclua em commits\.$/);
  }
  assert.equal(fs.readFileSync(path.join(comun, "info", "exclude"), "utf8"), "/.codestudio/anexos/\n");
  // sin anexos en el texto: nada que hacer
  assert.equal(await prepararAnexosWorktree(worktree, ["Só texto"], { copiar: (w, t) => copiarAnexosA(w, t, { base }), git }), "");
});

test("los anexos con más de 30 días se borran solos", () => {
  const base = tmp();
  for (const id of ["aaaaaaaaaaaa", "bbbbbbbbbbbb"]) fs.mkdirSync(path.join(base, id));
  fs.mkdirSync(path.join(base, "nao-e-anexo"));
  const viejo = new Date(Date.now() - 31 * 86_400_000);
  fs.utimesSync(path.join(base, "aaaaaaaaaaaa"), viejo, viejo);
  assert.equal(limpiarAnexos(base), 1);
  assert.deepEqual(fs.readdirSync(base).sort(), ["bbbbbbbbbbbb", "nao-e-anexo"]);
});
