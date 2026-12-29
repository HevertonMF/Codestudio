import { test } from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { crearAtenderAnexos, copiarAnexosA, marcasAnexos, limpiarAnexos, nombreSeguro, tamanoLegible, MAX_ANEXO, imagenesAnexosWorktree } from "../scripts/anexos_local.mjs";
import { prepararAnexosWorktree, comandoDirecto } from "../scripts/orquestracion_ejecutar.mjs";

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
  assert.deepEqual({ ...r.datos, id: "x" }, { id: "x", nombre: "spec.md", tam: 19, tipo: "texto", texto: true, paginas: 0, ocr: false, extracto: "# Spec\nCores: azul\n" });
  assert.equal(fs.readFileSync(path.join(base, r.datos.id, "spec.md"), "utf8"), "# Spec\nCores: azul\n");
  assert.equal(fs.statSync(path.join(base, r.datos.id)).mode & 0o777, 0o700);
  // otra ruta no es suya
  assert.equal(await atender({ req: pedido([]), ruta: "/pc/otra", url: new URL("http://x/pc/otra"), responder() {} }), false);
});

test("PDF: cabecera %PDF- y texto con pdftotext; un falso PDF o binario como texto se rechaza y no queda nada", async () => {
  const base = tmp();
  const ejecutar = (cmd, args, _o, cb) => {
    if (cmd !== "pdftotext") return cb(null, Buffer.alloc(0));   // pdftoppm sin páginas: sin imágenes ni OCR
    assert.deepEqual(args.slice(0, 3), ["-enc", "UTF-8", "-q"]); cb(null, Buffer.from("Texto do PDF\nPágina 1")); };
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

// ---- PDF con imágenes: páginas en PNG (pdftoppm), OCR (tesseract) y Codex con --image ----
function ejecutarFalso({ imagenes = 1, paginas = 2, ocr = "Texto da imagem", idiomas = "eng\npor\n" } = {}) {
  const llamadas = [];
  const ejecutar = (cmd, args, _o, cb) => {
    llamadas.push([cmd, ...args]);
    if (cmd === "pdftotext") return cb(null, Buffer.from("Texto do PDF"));
    if (cmd === "pdftoppm") { const prefijo = args.at(-1); for (let i = 1; i <= paginas; i++) fs.writeFileSync(`${prefijo}-${String(i).padStart(2, "0")}.png`, "png"); return cb(null, Buffer.alloc(0)); }
    if (cmd === "pdfimages") return cb(null, Buffer.from("page   num  type   width height\n--------------------------------\n" + Array.from({ length: imagenes }, (_, i) => `   1     ${i} image    100   100\n`).join("")));
    if (cmd === "tesseract" && args[0] === "--list-langs") return cb(null, Buffer.from('List of available languages in "/x" (2):\n' + idiomas));
    if (cmd === "tesseract") return cb(null, Buffer.from(ocr + "\n\f"));
    cb(new Error("?"), Buffer.alloc(0));
  };
  return { ejecutar, llamadas };
}

test("PDF con imágenes: páginas en PNG (hasta 20), OCR con los idiomas instalados y el texto leído en el .txt", async () => {
  const base = tmp(), { ejecutar, llamadas } = ejecutarFalso();
  const r = await llamar(crearAtenderAnexos({ base, ejecutar }), "design.pdf", ["%PDF-1.7 imagem"]);
  assert.equal(r.estado, 200);
  assert.deepEqual([r.datos.paginas, r.datos.ocr, r.datos.texto], [2, true, true]);
  const pdftoppm = llamadas.find(l => l[0] === "pdftoppm");
  assert.deepEqual(pdftoppm.slice(1, 7), ["-r", "110", "-png", "-l", "20", path.join(base, r.datos.id, "design.pdf")]);
  assert.deepEqual(llamadas.filter(l => l[0] === "tesseract" && l[1] !== "--list-langs").map(l => l.slice(-2)), [["-l", "por+eng"], ["-l", "por+eng"]]);
  const txt = fs.readFileSync(path.join(base, r.datos.id, "design.pdf.txt"), "utf8");
  assert.equal(txt, "Texto do PDF\n\n[Texto lido das imagens (OCR)]\n— Página 1 —\nTexto da imagem\n\n— Página 2 —\nTexto da imagem\n");
  assert.deepEqual(fs.readdirSync(path.join(base, r.datos.id, "paginas")), ["pagina-01.png", "pagina-02.png"]);
  // sin imágenes y con texto de sobra: páginas sí (para ver el layout), OCR no
  const largo = ejecutarFalso({ imagenes: 0 });
  const original = largo.ejecutar;
  const conTexto = (cmd, args, o, cb) => cmd === "pdftotext" ? cb(null, Buffer.from("x".repeat(500))) : original(cmd, args, o, cb);
  const s = await llamar(crearAtenderAnexos({ base, ejecutar: conTexto }), "texto.pdf", ["%PDF-1.7"]);
  assert.deepEqual([s.datos.paginas, s.datos.ocr], [2, false]);
  assert.ok(!largo.llamadas.some(l => l[0] === "tesseract"));
});

test("copia las páginas a <nombre>-paginas/, Codex recibe hasta 10 imágenes y la nota lo explica", async () => {
  const base = tmp(), { ejecutar } = ejecutarFalso({ paginas: 12 });
  const a = (await llamar(crearAtenderAnexos({ base, ejecutar }), "design.pdf", ["%PDF-1.7"])).datos;
  const texto = `Pedido\n[Anexo: design.pdf · 8 B · ${a.id}]`, worktree = tmp();
  const copiados = copiarAnexosA(worktree, texto, { base });
  assert.deepEqual(copiados.sort(), ["design.pdf", "design.pdf-paginas/ (12 páginas em imagem)", "design.pdf.txt"]);
  assert.equal(fs.readdirSync(path.join(worktree, ".codestudio", "anexos", "design.pdf-paginas")).length, 12);
  const imagenes = imagenesAnexosWorktree(worktree);
  assert.equal(imagenes.length, 10);
  assert.equal(path.basename(imagenes[0]), "pagina-01.png");
  const git = async () => ({ codigo: 0, stdout: ".git-comun\n" });
  const nota = await prepararAnexosWorktree(worktree, [texto], { copiar: (w, t) => copiarAnexosA(w, t, { base }), git });
  assert.match(nota, /Abra as imagens anexadas, as pastas «-paginas» \(cada página dos PDF\) e «-quadros» \(quadros dos vídeos\) para ver imagens, layout e cores/);
  assert.deepEqual(imagenesAnexosWorktree(tmp()), []);
});

test("el comando de Codex lleva las imágenes con --image= sin tocar el «-» del pedido; Claude y Gemini igual que antes", () => {
  const con = comandoDirecto("codex", "/w", "/f", ["/w/a.png", "/w/b.png"]), sin = comandoDirecto("codex", "/w", "/f");
  if (!con) return;   // sin codex instalado en esta máquina
  assert.deepEqual(con.args.filter(a => a.startsWith("--image")), ["--image=/w/a.png", "--image=/w/b.png"]);
  assert.equal(con.args.at(-1), "-");
  assert.deepEqual(sin.args, con.args.filter(a => !a.startsWith("--image")));
  for (const agente of ["claude", "gemini"]) {
    const c = comandoDirecto(agente, "/w", "/f", ["/w/a.png"]);
    if (c) assert.ok(!c.args.some(a => String(a).includes("a.png")));
  }
});

// ---- imágenes y vídeos ----
const PNG = Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a, 0, 0, 0, 13]);
const MP4 = Buffer.concat([Buffer.from([0, 0, 0, 24]), Buffer.from("ftypisom"), Buffer.alloc(16)]);
const pedidoBin = trozos => ({ method: "POST", headers: {}, resume() {}, async *[Symbol.asyncIterator]() { for (const t of trozos) yield t; } });
async function llamarBin(atender, nombre, datos) {
  let salida = null;
  await atender({ req: pedidoBin([datos]), ruta: "/pc/anexos", url: new URL("http://127.0.0.1/pc/anexos?" + new URLSearchParams({ nombre })), responder: (estado, d) => { salida = { estado, datos: d }; } });
  return salida;
}
function ejecutarVideo({ duracion = "750.4", cuadros = 12, audio = 4096 } = {}) {
  const llamadas = [];
  const ejecutar = (cmd, args, _o, cb) => {
    llamadas.push([cmd, ...args]);
    if (cmd === "ffprobe") return cb(null, Buffer.from(duracion + "\n"));
    if (cmd === "ffmpeg" && args.includes("-vf")) { const salida = args.at(-1); for (let i = 1; i <= cuadros; i++) fs.writeFileSync(salida.replace("%02d", String(i).padStart(2, "0")), "png"); return cb(null, Buffer.alloc(0)); }
    if (cmd === "ffmpeg" && args.includes("-vn")) { if (audio) fs.writeFileSync(args.at(-1), Buffer.alloc(audio)); return cb(null, Buffer.alloc(0)); }
    if (cmd === "tesseract" && args[0] === "--list-langs") return cb(null, Buffer.from("x\neng\n"));
    if (cmd === "tesseract") return cb(null, Buffer.from("TEXTO NA IMAGEM\n"));
    cb(new Error("?"), Buffer.alloc(0));
  };
  return { ejecutar, llamadas };
}

test("imagen: se comprueba el formato real y el texto escrito en ella va al .txt (OCR)", async () => {
  const base = tmp(), { ejecutar } = ejecutarVideo();
  const atender = crearAtenderAnexos({ base, ejecutar });
  const r = await llamarBin(atender, "tela.png", PNG);
  assert.equal(r.estado, 200);
  assert.deepEqual([r.datos.tipo, r.datos.ocr, r.datos.extracto], ["imagen", true, "[Texto lido da imagem (OCR)]\nTEXTO NA IMAGEM\n"]);
  assert.deepEqual((await llamarBin(atender, "falsa.png", Buffer.from("<html>nao sou png</html>"))).datos, { error: "tipo" });
  assert.deepEqual((await llamarBin(atender, "video.png", MP4)).datos, { error: "tipo" }, "un vídeo con nombre de imagen no pasa");
  const sinTexto = crearAtenderAnexos({ base, ejecutar: (cmd, args, o, cb) => cmd === "tesseract" && args[0] !== "--list-langs" ? cb(null, Buffer.from("\n")) : ejecutar(cmd, args, o, cb) });
  const s = await llamarBin(sinTexto, "foto.png", PNG);
  assert.deepEqual([s.datos.texto, s.datos.ocr, s.datos.extracto], [false, false, ""]);
});

test("vídeo: duración, 12 cuadros repartidos, audio comprimido y transcrito; sin transcripción sigue con los cuadros", async () => {
  const base = tmp(), { ejecutar, llamadas } = ejecutarVideo();
  const transcritos = [];
  const atender = crearAtenderAnexos({ base, ejecutar, transcribir: async audio => { transcritos.push(fs.statSync(audio).size); return "Olá, nesta aula vamos montar o formulário."; } });
  const r = await llamarBin(atender, "aula.mp4", MP4);
  assert.equal(r.estado, 200);
  assert.deepEqual([r.datos.tipo, r.datos.duracion, r.datos.quadros, r.datos.transcrito], ["video", 750, 12, true]);
  assert.equal(r.datos.extracto, "Vídeo de 12:30 com 12 quadros em imagem (pasta «aula.mp4-quadros»).\n\n[Transcrição do áudio]\nOlá, nesta aula vamos montar o formulário.\n");
  const quadros = llamadas.find(l => l[0] === "ffmpeg" && l.includes("-vf"));
  assert.equal(quadros[quadros.indexOf("-vf") + 1], "fps=0.015991,scale='min(1280,iw)':-2");
  assert.deepEqual(quadros.slice(quadros.indexOf("-frames:v"), quadros.indexOf("-frames:v") + 2), ["-frames:v", "12"]);
  const audio = llamadas.find(l => l[0] === "ffmpeg" && l.includes("-vn"));
  assert.deepEqual(audio.slice(audio.indexOf("-ac"), audio.indexOf("-t") + 2), ["-ac", "1", "-ar", "16000", "-c:a", "libopus", "-b:a", "24k", "-t", "6000"]);
  assert.deepEqual(transcritos, [4096]);
  assert.ok(!fs.existsSync(path.join(base, r.datos.id, ".audio.ogg")), "el audio temporal no queda");
  assert.equal(fs.readdirSync(path.join(base, r.datos.id, "quadros")).length, 12);
  // sin audio (o sin clave del Groq): solo cuadros y aviso en el texto
  const mudo = crearAtenderAnexos({ base, ejecutar: ejecutarVideo({ audio: 0 }).ejecutar, transcribir: async () => { throw new Error("no debía"); } });
  const m = await llamarBin(mudo, "mudo.webm", Buffer.concat([Buffer.from([0x1a, 0x45, 0xdf, 0xa3]), Buffer.alloc(20)]));
  assert.deepEqual([m.datos.tipo, m.datos.transcrito, m.datos.quadros], ["video", false, 12]);
  assert.match(m.datos.extracto, /\[Sem transcrição do áudio\]/);
});

test("Codex recibe primero las imágenes anexadas, después cuadros de vídeo y después páginas de PDF (hasta 10)", () => {
  const worktree = tmp(), anexos = path.join(worktree, ".codestudio", "anexos");
  fs.mkdirSync(path.join(anexos, "aula.mp4-quadros"), { recursive: true });
  fs.mkdirSync(path.join(anexos, "spec.pdf-paginas"), { recursive: true });
  fs.writeFileSync(path.join(anexos, "tela.png"), "x");
  fs.writeFileSync(path.join(anexos, "tela.png.txt"), "x");
  for (let i = 1; i <= 6; i++) fs.writeFileSync(path.join(anexos, "aula.mp4-quadros", `quadro-${String(i).padStart(2, "0")}.png`), "x");
  for (let i = 1; i <= 6; i++) fs.writeFileSync(path.join(anexos, "spec.pdf-paginas", `pagina-${i}.png`), "x");
  const lista = imagenesAnexosWorktree(worktree).map(i => path.relative(anexos, i));
  assert.equal(lista.length, 10);
  assert.deepEqual(lista.slice(0, 2), ["tela.png", path.join("aula.mp4-quadros", "quadro-01.png")]);
  assert.deepEqual(lista.slice(7), [path.join("spec.pdf-paginas", "pagina-1.png"), path.join("spec.pdf-paginas", "pagina-2.png"), path.join("spec.pdf-paginas", "pagina-3.png")]);
});
