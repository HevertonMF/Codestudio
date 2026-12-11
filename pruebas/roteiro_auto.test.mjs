// Pruebas del roteiro automático (GET /pc/proyecto/roteiro-auto, scripts/demo_local.mjs):
// sitio con 3 páginas y un formulario, Flask con 2 rutas y un formulario, Python con 2 input(),
// Java con Scanner y menú, límites (30 pasos, 8 páginas), archivos sensibles y la IA (falsa).
// Un formulario es UN paso «escribir» en bloque ({"codestudioFormulario":1,"campos":[[selector, valor], …]}) con una sola
// leyenda; el envío va sin leyenda y, en Flask, la confirmación: esperar la carga, «html» (arriba) y 3 s con leyenda.
// Nunca se ejecuta código del proyecto: los proyectos de ejemplo dejan una marca si alguien los corre.
import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import os from "node:os";
import { execFileSync } from "node:child_process";
import { roteiroAuto, atenderDemo, _iaGuion, camposDeBloque } from "../scripts/demo_local.mjs";
import { dirTemporal } from "./ayuda.mjs";

function proyecto(t, archivos) {
  const raiz = dirTemporal(t, "codestudio-roteiro-");
  for (const [rel, contenido] of Object.entries(archivos)) {
    const abs = path.join(raiz, rel);
    fs.mkdirSync(path.dirname(abs), { recursive: true });
    fs.writeFileSync(abs, contenido);
  }
  return raiz;
}
function pedir(raiz, consulta = "ia=0") {
  let codigo = null, cuerpo = null;
  const rota = "/pc/proyecto/roteiro-auto";
  return atenderDemo({ req: { method: "GET" }, ruta: rota, url: new URL(`http://127.0.0.1${rota}?proyecto=p1&${consulta}`),
    responder: (c, b) => { codigo = c; cuerpo = b; }, leerCuerpo: async () => ({}),
    carpetaDe: id => { if (id !== "p1") throw Object.assign(new Error("proyecto"), { status: 404 }); return raiz; }, confiable: () => true })
    .then(() => ({ codigo, cuerpo }));
}
const TIPOS = new Set(["abrir", "clic", "escribir", "esperar", "rolar"]);
function guionValido(g) {
  assert.ok(Array.isArray(g.pasos) && g.pasos.length <= 30);
  for (const p of g.pasos) {
    assert.ok(TIPOS.has(p.tipo), p.tipo);
    if (p.tipo === "clic" || p.tipo === "escribir") assert.ok(p.selector);
    if (p.tipo === "escribir") assert.equal(typeof p.texto, "string");
    if (p.tipo === "abrir") assert.match(p.texto, /^\/(?![\/\\])[^\s]*$/);
    assert.ok(!p.leyenda || p.leyenda.length <= 300);
    if (p.tipo === "escribir") assert.ok(p.texto.length <= 2000);
  }
}
// campos escritos, con los bloques de formulario desplegados: [{ selector, texto, bloque }]
const camposEscritos = pasos => pasos.filter(p => p.tipo === "escribir").flatMap(p => {
  const campos = camposDeBloque(p);
  return campos ? campos.map(([selector, texto]) => ({ selector, texto, bloque: true })) : [{ selector: p.selector, texto: p.texto, bloque: false }];
});
const bloques = pasos => pasos.filter(p => p.tipo === "escribir" && camposDeBloque(p));

const SITIO = {
  "index.html": `<!doctype html><html><head><title>Loja da Ana</title></head><body>
<nav><a href="index.html">Início</a> <a href="sobre.html">Sobre</a> <a href="contato/">Contato</a> <a href="https://exemplo.com/fora.html">Fora</a>
<a href="#planos">Planos</a> <a href=".escondida.html">x</a> <a href="dados.html">dados</a> <a href="mailto:a@b.c">mail</a></nav>
<h1>Bem-vinda</h1><div class="tabs"><button data-tab="cafe">Café</button><button data-tab="cha">Chá</button><button>Comprar agora</button></div>
<!-- <a href="comentado.html">não</a> --><script>const x = '<a href="script.html">';</script>
<section id="planos"><h2>Planos</h2></section><footer>fim</footer></body></html>`,
  "sobre.html": `<html><head><title>Sobre nós</title></head><body><h1>Sobre</h1><h2>História</h2><h2>Equipe</h2><a href="contato/index.html">fale</a></body></html>`,
  "contato/index.html": `<html><head><title>Contato</title></head><body><form id="f" action="/enviar">
<label for="nome">Seu nome</label><input id="nome" name="nome" required>
<input type="email" name="email" placeholder="E-mail"><input type="tel" name="fone"><input type="hidden" name="segredo">
<input type="number" name="idade" min="30"><input type="date" name="quando"><input name="oculto" style="display:none">
<textarea name="mensagem"></textarea><button type="submit">Enviar mensagem</button></form>
<form><input type="text" name="usuario"><input type="password" name="senha"><button>Entrar</button></form><footer>rodapé</footer></body></html>`,
  ".escondida.html": "<html><body>oculta</body></html>",
  "comentado.html": "<html><body>c</body></html>",
  "script.html": "<html><body>s</body></html>",
  ".env": "GROQ=segredo",
};

test("web: 3 páginas, index primeiro, formulário preenchido e enviado, sem páginas ocultas/sensíveis", async t => {
  const raiz = proyecto(t, SITIO);
  fs.symlinkSync(path.join(raiz, ".env"), path.join(raiz, "dados.html"));   // um enlace para .env nunca é lido
  const { codigo, cuerpo: r } = await pedir(raiz);
  assert.equal(codigo, 200);
  assert.equal(r.tipo, "web");
  assert.equal(r.consola, null);
  assert.deepEqual(r.paginas, [{ ruta: "/", titulo: "Loja da Ana" }, { ruta: "/sobre.html", titulo: "Sobre nós" }, { ruta: "/contato/", titulo: "Contato" }]);
  guionValido(r.guion);
  assert.equal(r.guion.ruta, "/");
  const { pasos } = r.guion;
  assert.deepEqual(pasos.filter(p => p.tipo === "abrir").map(p => p.texto), ["/", "/sobre.html", "/contato/"]);
  // cada página: abrir, esperar ~800 e rolar até o fim
  for (const [i, p] of pasos.entries()) if (p.tipo === "abrir") { assert.equal(pasos[i + 1].tipo, "esperar"); assert.equal(pasos[i + 1].ms, 800); }
  const abrirIdx = pasos.map((p, i) => p.tipo === "abrir" ? i : -1).filter(i => i >= 0);
  for (const [n, ini] of abrirIdx.entries()) {
    const fim = n + 1 < abrirIdx.length ? abrirIdx[n + 1] : pasos.length;
    assert.equal(pasos[fim - 1].tipo, "rolar");
  }
  assert.equal(pasos.find(p => p.tipo === "rolar" && p.selector === "footer")?.leyenda, "Percorre a página até o fim");
  // formulário: dados de exemplo plausíveis e clique em enviar
  const escrito = Object.fromEntries(camposEscritos(pasos).map(p => [p.selector, p.texto]));
  assert.deepEqual(escrito, { "#nome": "Ana Souza", 'input[name="email"]': "ana.souza@exemplo.com", 'input[name="fone"]': "(11) 98765-4321",
    'input[name="idade"]': "30", 'input[name="quando"]': "2026-12-15", 'textarea[name="mensagem"]': "Olá! Gostaria de saber mais sobre este projeto." });
  // um bloco só, com uma legenda; o envio e a espera depois dele sem legenda
  assert.equal(bloques(pasos).length, 1);
  assert.equal(bloques(pasos)[0].leyenda, "Preenche o formulário de Contato");
  assert.equal(bloques(pasos)[0].selector, "#nome");
  const envio = pasos.findIndex(p => p.tipo === "clic" && p.selector === 'button >> texto="Enviar mensagem"');
  assert.ok(envio > 0 && pasos[envio - 1] === bloques(pasos)[0] && pasos[envio + 1].tipo === "esperar");
  assert.equal(pasos[envio].leyenda, undefined);
  assert.equal(pasos[envio + 1].leyenda, undefined);
  // abas e âncora do menu recebem clique; compra e login não
  const cliques = pasos.filter(p => p.tipo === "clic").map(p => p.selector);
  for (const s of ['button[data-tab="cafe"]', 'button[data-tab="cha"]', 'a[href="#planos"]']) assert.ok(cliques.includes(s), s);
  assert.ok(!cliques.some(s => /Comprar|Entrar/.test(s)));
  assert.ok(!pasos.some(p => /usuario|senha/.test(p.selector || "")));
  assert.ok(pasos.every((p, i) => p.tipo !== "esperar" || p.leyenda || !pasos[i - 1].leyenda), "esperar repete a legenda anterior");
  assert.match(r.explicacion, /3 páginas/);
  assert.match(r.explicacion, /6 campos preenchidos com dados de exemplo e 1 formulário enviado/);
  assert.ok(!JSON.stringify(r).includes("segredo"));
});

test("web: no máximo 8 páginas e 30 passos, com prioridade para o essencial de cada página", async t => {
  const arquivos = {};
  for (let i = 0; i < 12; i++) arquivos[i ? `p${i}.html` : "index.html"] = `<html><head><title>P${i}</title></head><body>
<a href="p${i + 1}.html">próxima</a><form><input name="a${i}"><input name="b${i}"><textarea name="c${i}"></textarea><button>Salvar</button></form>
<button id="x${i}">Mostrar</button><footer>f</footer></body></html>`;
  const r = await roteiroAuto(proyecto(t, arquivos), { ia: false });
  assert.equal(r.paginas.length, 8);
  guionValido(r.guion);
  assert.equal(r.guion.pasos.length, 30);
  assert.equal(r.guion.pasos.filter(p => p.tipo === "abrir").length, 8);
  assert.equal(r.guion.pasos.filter(p => p.tipo === "rolar").length, 8);
  // sobram 6 passos: os 2 primeiros formulários inteiros (bloco + envio + esperar), cada um com 3 campos
  assert.equal(bloques(r.guion.pasos).length, 2);
  assert.ok(bloques(r.guion.pasos).every(p => camposDeBloque(p).length === 3));
});

const FLASK = {
  "app.py": `from flask import Flask, render_template, request
open("EXECUTADO", "w").write("1")
app = Flask(__name__)

@app.route("/tarefas", methods=["GET", "POST"])
def tarefas():
    if request.method == "POST":
        pass
    return render_template("tarefas.html")

@app.route("/")
def inicio():
    return render_template("inicio.html")

@app.route("/tarefa/<int:id>")
def tarefa(id):
    return render_template("tarefas.html")

@app.post("/apagar")
def apagar():
    return ""

@app.route("/so-post", methods=["POST"])
def so_post():
    return ""
`,
  "templates/base.html": `<html><head><title>{% block title %}{% endblock %} - Tarefas</title></head><body>
<nav><a href="{{ url_for('inicio') }}">Início</a></nav>{% block conteudo %}{% endblock %}<footer>Feito com Flask</footer></body></html>`,
  "templates/inicio.html": `{% extends "base.html" %}{% block title %}Início{% endblock %}{% block conteudo %}<h1>Minhas tarefas</h1>{% endblock %}`,
  "templates/tarefas.html": `{% extends "base.html" %}{% block title %}Lista{% endblock %}{% block conteudo %}
<form method="post"><input name="titulo" placeholder="Nova tarefa"><input type="email" name="{{ campo }}"><input type="date" name="prazo"><button>Adicionar</button></form>{% endblock %}`,
  "dados.db": "SQLite format 3",
};

test("flask: rotas GET sem parâmetros ('/' primeiro), formulário do template, sem executar nada", async t => {
  const raiz = proyecto(t, FLASK);
  const { codigo, cuerpo: r } = await pedir(raiz);
  assert.equal(codigo, 200);
  assert.equal(r.tipo, "flask");
  assert.equal(r.consola, null);
  assert.deepEqual(r.paginas, [{ ruta: "/", titulo: "Início" }, { ruta: "/tarefas", titulo: "Lista" }]);
  guionValido(r.guion);
  const { pasos } = r.guion;
  assert.deepEqual(pasos.filter(p => p.tipo === "abrir").map(p => p.texto), ["/", "/tarefas"]);
  assert.deepEqual(camposEscritos(pasos).map(p => [p.selector, p.texto]),
    [['input[name="titulo"]', "Estudar para a prova"], ['input[name="prazo"]', "2026-12-15"]]);
  assert.equal(bloques(pasos)[0].leyenda, "Preenche o formulário de Lista");
  assert.ok(pasos.some(p => p.tipo === "clic" && p.selector === 'button >> texto="Adicionar"'));
  assert.ok(pasos.some(p => p.tipo === "rolar" && p.selector === "footer"));
  assert.ok(!fs.existsSync(path.join(raiz, "EXECUTADO")), "o código do projeto não pode rodar");
});

test("flask: url_prefix de Blueprint", async t => {
  const r = await roteiroAuto(proyecto(t, {
    "app.py": "from flask import Flask\nfrom painel import bp\napp = Flask(__name__)\napp.register_blueprint(bp, url_prefix='/painel')\n",
    "painel.py": "from flask import Blueprint, render_template\nbp = Blueprint('painel', __name__)\n\n@bp.get('/')\ndef inicio():\n    return render_template('p.html')\n\n@bp.route('/config')\ndef config():\n    return 'ok'\n",
    "templates/p.html": "<html><head><title>Painel</title></head><body><button id='atualizar'>Atualizar</button></body></html>",
  }), { ia: false });
  assert.deepEqual(r.paginas.map(p => p.ruta), ["/painel/", "/painel/config"]);
  assert.ok(r.guion.pasos.some(p => p.tipo === "clic" && p.selector === "#atualizar"));
});

test("python de console: guion mínimo e consola com o comando do Executar e respostas na ordem", async t => {
  const raiz = proyecto(t, { "main.py": `# input("comentado")
open("EXECUTADO", "w").write("1")
nome = input("Qual é o seu nome? ")
idade = int(input("Sua idade: "))
print(f"Olá {nome}, {idade}")
` });
  const { codigo, cuerpo: r } = await pedir(raiz);
  assert.equal(codigo, 200);
  assert.equal(r.tipo, "python");
  assert.deepEqual(r.paginas, []);
  guionValido(r.guion);
  assert.ok(r.guion.pasos.length >= 1 && r.guion.pasos.every(p => p.tipo === "esperar"));
  assert.deepEqual(r.consola, { comando: "python3 './main.py'", entradas: ["Ana", "25"] });
  assert.match(r.explicacion, /2 respostas de exemplo/);
  assert.ok(!fs.existsSync(path.join(raiz, "EXECUTADO")));
});

test("python: usa o .venv como o Executar e fecha o menu com a opção de sair", async t => {
  const raiz = proyecto(t, { "app.py": `while True:
    print("1 - Somar\\n0 - Sair")
    op = input("Escolha uma opção: ")
    if op == "0":
        break
    a = float(input("Primeiro valor: "))
    b = float(input())
` });
  fs.mkdirSync(path.join(raiz, ".venv/bin"), { recursive: true });
  fs.writeFileSync(path.join(raiz, ".venv/bin/python"), "#!/bin/sh\n", { mode: 0o755 });
  const r = await roteiroAuto(raiz, { ia: false });
  assert.deepEqual(r.consola, { comando: "'./.venv/bin/python' './app.py'", entradas: ["1", "100.50", "7.5", "0"] });
});

test("java de console: Scanner na ordem, comando com pacote", async t => {
  const raiz = proyecto(t, { "src/app/Main.java": `package app;
import java.util.Scanner;
public class Main {
  public static void main(String[] args) {
    Scanner sc = new Scanner(System.in);
    System.out.print("Digite seu nome: ");
    String nome = sc.nextLine();
    System.out.print("Quantos anos? Idade: ");
    int idade = sc.nextInt();
    System.out.println("Nota final:");
    double nota = sc.nextDouble();
  }
}
` });
  const r = await roteiroAuto(raiz, { ia: false });
  assert.equal(r.tipo, "java");
  assert.deepEqual(r.consola, { comando: "javac -d . './src/app/Main.java' && java -cp . 'app.Main'", entradas: ["Ana", "25", "8.5"] });
});

test("IA: reordena páginas e troca legendas; resposta inválida é ignorada; ia=0 não chama", async t => {
  const raiz = proyecto(t, SITIO);
  let chamadas = 0, pedido = "";
  const antes = _iaGuion(async (sistema, texto) => {
    chamadas++; pedido = texto;
    return JSON.stringify({ orden: [0, 2, 1], leyendas: { 0: "A vitrine da loja", 1: 123, 2: "<script>x</script>".repeat(10) } });
  });
  t.after(() => _iaGuion(antes));
  const { cuerpo: r } = await pedir(raiz, "ia=1");
  assert.equal(chamadas, 1);
  assert.ok(!pedido.includes("<!doctype"), "a IA não recebe o HTML, só os passos");
  assert.deepEqual(r.paginas.map(p => p.ruta), ["/", "/contato/", "/sobre.html"]);
  assert.deepEqual(r.guion.pasos.filter(p => p.tipo === "abrir").map(p => p.texto), ["/", "/contato/", "/sobre.html"]);
  assert.equal(r.guion.pasos[0].leyenda, "A vitrine da loja");
  guionValido(r.guion);
  assert.match(r.explicacion, /IA do PC/);
  assert.equal(r.ia, "ok");

  _iaGuion(async () => "isto não é json");
  const { cuerpo: sem } = await pedir(raiz, "ia=1");
  assert.deepEqual(sem.paginas.map(p => p.ruta), ["/", "/sobre.html", "/contato/"]);
  assert.doesNotMatch(sem.explicacion, /IA/);
  assert.equal(sem.ia, "sem_ia");

  _iaGuion(async () => JSON.stringify({ orden: [0, 0, 1] }));   // repetido: ignora
  assert.deepEqual((await pedir(raiz, "ia=1")).cuerpo.paginas.map(p => p.ruta), ["/", "/sobre.html", "/contato/"]);

  chamadas = 0;
  _iaGuion(async () => { chamadas++; return null; });
  assert.equal((await pedir(raiz, "ia=0")).cuerpo.ia, "sem_ia");
  assert.equal(chamadas, 0);
});

test("IA lenta: em menos de 25 s volta o roteiro heurístico com ia «tempo» e a IA é cancelada", { timeout: 40_000 }, async t => {
  const raiz = proyecto(t, SITIO);
  let cancelada = false;
  const antes = _iaGuion((sistema, texto, senal) => new Promise(ok => {
    const reloj = setTimeout(() => ok(JSON.stringify({ orden: [2, 1, 0], leyendas: { 0: "Tarde demais" } })), 60_000);
    senal?.addEventListener("abort", () => { cancelada = true; clearTimeout(reloj); ok(null); }, { once: true });
  }));
  t.after(() => _iaGuion(antes));
  const inicio = Date.now();
  const { codigo, cuerpo: r } = await pedir(raiz, "ia=1");
  const ms = Date.now() - inicio;
  assert.equal(codigo, 200);
  assert.ok(ms < 25_000, `demorou ${ms} ms`);
  assert.ok(ms >= 19_000, `cortou cedo demais: ${ms} ms`);
  assert.equal(r.ia, "tempo");
  assert.ok(cancelada, "a IA recebe o aviso de cancelamento");
  assert.deepEqual(r.paginas.map(p => p.ruta), ["/", "/sobre.html", "/contato/"]);
  assert.notEqual(r.guion.pasos[0].leyenda, "Tarde demais");
  assert.doesNotMatch(r.explicacion, /IA/);
  guionValido(r.guion);
});

test("node sem build e projeto desconhecido: roteiro vazio com explicação; proyecto inexistente dá 404", async t => {
  const node = await roteiroAuto(proyecto(t, { "package.json": JSON.stringify({ scripts: { start: "node x.js" } }) }), { ia: false });
  assert.equal(node.tipo, "node");
  assert.deepEqual(node.guion, { pasos: [] });
  assert.match(node.explicacion, /build/);
  const comBuild = await roteiroAuto(proyecto(t, { "package.json": JSON.stringify({ scripts: { start: "vite" } }),
    "dist/index.html": "<html><head><title>App</title></head><body><button id='mais'>+</button></body></html>" }), { ia: false });
  assert.deepEqual(comBuild.paginas, [{ ruta: "/", titulo: "App" }]);
  const nada = await roteiroAuto(proyecto(t, { "notas.txt": "oi" }), { ia: false });
  assert.equal(nada.tipo, "desconocido");
  assert.deepEqual(nada.guion, { pasos: [] });
  let codigo;
  await atenderDemo({ req: { method: "GET" }, ruta: "/pc/proyecto/roteiro-auto", url: new URL("http://127.0.0.1/pc/proyecto/roteiro-auto?proyecto=x"),
    responder: c => { codigo = c; }, leerCuerpo: async () => ({}), carpetaDe: () => { throw Object.assign(new Error("proyecto"), { status: 404 }); },
    confiable: () => true }).catch(e => { codigo = e.status; });
  assert.equal(codigo, 404);
});

// ---- projetos numerados: o ARQUIVO FINAL (maior número) é o único que entra no vídeo ----
const ANTIGO_FLASK = `from flask import Flask, render_template
app = Flask(__name__)

@app.route("/")
def inicio():
    return render_template("index.html")

@app.route("/antiga")
def antiga():
    return render_template("antiga.html")
`;
const FINAL_FLASK = `import sqlite3
from flask import Flask, render_template, request, jsonify
app = Flask(__name__)
BANCO = "videojuegos20261125.db"

@app.route("/")
def inicio():
    return render_template("index.html")

@app.route("/formulario")
def formulario():
    return render_template("formulario.html")

@app.route("/recibedatos", methods=["POST"])
def recibedatos():
    con = sqlite3.connect(BANCO)
    con.execute("INSERT INTO juegos (titulo) VALUES (?)", (request.form.get("titulo", ""),))
    con.commit()
    con.close()
    return render_template("confirmacion.html", titulo=request.form.get("titulo"))

@app.route("/consultar", methods=["POST"])
def consultar():
    return jsonify([])
`;
const NUMERADO = {
  "001-Hola mundo.py": "print('hola')\n",
  "002-Pagina.html": "<html><body><h1>dos</h1></body></html>",
  "010-Flask anterior.py": ANTIGO_FLASK,
  "011-Buscador de videojuegos.py": FINAL_FLASK,
  "videojuegos20261125.db": "SQLite format 3\0",
  "static/estilo.css": "body{}",
  "templates/base.html": `<html><head><title>{% block title %}{% endblock %}</title></head><body>
<nav><a href="/">Inicio</a> <a href="/formulario">Añadir juego</a></nav>{% block contenido %}{% endblock %}<footer>Videojuegos</footer></body></html>`,
  "templates/index.html": `{% extends "base.html" %}{% block title %}Buscador{% endblock %}{% block contenido %}
<h1>Buscador de videojuegos</h1><input id="busqueda" placeholder="Ej: Zelda"><button id="buscar" onclick="consultar()">Buscar</button>
<section id="resultados"><h2>Resultados</h2></section>{% endblock %}`,
  "templates/formulario.html": `{% extends "base.html" %}{% block title %}Nuevo juego{% endblock %}{% block contenido %}
<form action="/recibedatos" method="post"><label for="titulo">Título</label><input id="titulo" name="titulo">
<input type="number" name="anio" placeholder="Año"><input type="email" name="correo"><button type="submit">Guardar</button></form>{% endblock %}`,
  "templates/confirmacion.html": `{% extends "base.html" %}{% block title %}Confirmación{% endblock %}{% block contenido %}
<h1>Juego guardado</h1><h2 id="detalle">Detalle</h2>{% endblock %}`,
  "templates/antiga.html": "<html><body><form><input name='velho'><button>Velho</button></form></body></html>",
};

test("numerados: resumen e roteiro usam o arquivo de maior número (011) e passam por tudo o que ele oferece", async t => {
  const raiz = proyecto(t, NUMERADO);
  const { resumenProyecto } = await import("../scripts/demo_local.mjs");
  const res = resumenProyecto(raiz);
  assert.equal(res.entrada, "011-Buscador de videojuegos.py");
  assert.equal(res.tipo, "flask");
  assert.equal(res.origenEntrada, "numerado");
  assert.deepEqual(res.candidatos, ["011-Buscador de videojuegos.py", "010-Flask anterior.py", "002-Pagina.html", "001-Hola mundo.py"]);

  const { cuerpo: r } = await pedir(raiz);
  assert.equal(r.entrada, "011-Buscador de videojuegos.py");
  assert.equal(r.banco, "videojuegos20261125.db");
  assert.deepEqual(r.paginas, [{ ruta: "/", titulo: "Buscador" }, { ruta: "/formulario", titulo: "Nuevo juego" }]);   // sem /antiga do 010
  guionValido(r.guion);
  const { pasos } = r.guion;
  // busca por JavaScript: campo solto preenchido e botão clicado; o placeholder «Ej: Zelda» não é copiado
  assert.ok(pasos.some(p => p.tipo === "escribir" && p.selector === "#busqueda" && p.texto === "exemplo" && !camposDeBloque(p)), "campo solto: passo normal");
  assert.ok(!JSON.stringify(pasos).includes("Zelda"));
  assert.ok(pasos.some(p => p.tipo === "clic" && p.selector === "#buscar"));
  // formulário: preenche, envia e mostra a confirmação; o rolar da própria página vem antes do envio
  const envio = pasos.findIndex(p => p.tipo === "clic" && p.selector === 'button >> texto="Guardar"');
  assert.ok(envio > 0);
  assert.deepEqual(pasos.slice(envio - 2, envio).map(p => p.tipo), ["rolar", "escribir"]);
  assert.equal(pasos[envio - 2].selector, "footer");
  assert.deepEqual(camposDeBloque(pasos[envio - 1]), [["#titulo", "Exemplo de título"], ['input[name="anio"]', "2023"], ['input[name="correo"]', "ana.souza@exemplo.com"]]);
  assert.equal(pasos[envio - 1].leyenda, "Preenche o formulário de Nuevo juego");
  // depois do envio: esperar a página nova carregar, rolar ao topo e 3 s com a legenda da confirmação
  assert.deepEqual(pasos.slice(envio), [{ tipo: "clic", selector: 'button >> texto="Guardar"' }, { tipo: "esperar", ms: 1000 },
    { tipo: "rolar", selector: "html" }, { tipo: "esperar", ms: 3000, leyenda: "Confirmação: Confirmación" }]);
  assert.ok(!pasos.some(p => /velho|Velho/.test(p.selector || "")));
  assert.match(r.explicacion, /arquivo final: 011-Buscador de videojuegos\.py/);
  assert.match(r.explicacion, /cópia temporária de videojuegos20261125\.db/);
});

test("numerados: a escolha da tela (publicacion.json ou ?entrada=) troca o arquivo final; inválida dá 400", async t => {
  const raiz = proyecto(t, NUMERADO);
  const pub = corpo => atenderDemo({ req: { method: "POST" }, ruta: "/pc/proyecto/publicacion", url: new URL("http://127.0.0.1/pc/proyecto/publicacion"),
    responder: () => {}, leerCuerpo: async () => ({ proyecto: "p1", ...corpo }), carpetaDe: () => raiz, confiable: () => true }).then(() => 200, e => e.status);
  assert.equal((await pedir(raiz, "ia=0&entrada=" + encodeURIComponent("010-Flask anterior.py"))).cuerpo.paginas.map(p => p.ruta).join(), "/,/antiga");
  assert.equal(await pub({ entrada: "010-Flask anterior.py" }), 200);
  let r = (await pedir(raiz)).cuerpo;
  assert.equal(r.entrada, "010-Flask anterior.py");
  assert.equal(r.origenEntrada, "elegida");
  for (const ruim of ["videojuegos20261125.db", "../fora.py", "nao-existe.py", ".codestudio/publicacion.json", 7]) assert.equal(await pub({ entrada: ruim }), 400, String(ruim));
  assert.equal(await pub({ entrada: null }), 200);
  r = (await pedir(raiz)).cuerpo;
  assert.equal(r.entrada, "011-Buscador de videojuegos.py");
  assert.equal(r.origenEntrada, "numerado");
});

test("numerados: site com 001…003 percorre só o 003 (os anteriores são estudo)", async t => {
  const raiz = proyecto(t, {
    "001-Primera.html": "<html><body>1</body></html>",
    "002-Segunda.html": "<html><body>2</body></html>",
    "003-Final.html": "<html><head><title>Final</title></head><body><a href='001-Primera.html'>a</a><a href='contacto.html'>c</a><footer>f</footer></body></html>",
    "contacto.html": "<html><head><title>Contacto</title></head><body>c</body></html>",
  });
  const r = await roteiroAuto(raiz, { ia: false });
  assert.equal(r.entrada, "003-Final.html");
  assert.deepEqual(r.paginas.map(p => p.ruta), ["/003-Final.html", "/contacto.html"]);
});

test("numerados: python de console usa o 011 e não os anteriores", async t => {
  const raiz = proyecto(t, { "001-a.py": "x = input('Nome: ')\n", "011-calc.py": "a = int(input('Primeiro número: '))\nb = int(input('Segundo número: '))\n" });
  const r = await roteiroAuto(raiz, { ia: false });
  assert.deepEqual(r.consola, { comando: "python3 './011-calc.py'", entradas: ["10", "10"] });
});

// ---- demo Flask de verdade sobre uma CÓPIA: o .db original não muda ----
const temFlask = (() => { try { execFileSync("python3", ["-c", "import flask"], { stdio: "ignore" }); return true; } catch { return false; } })();
test("demo flask: roda sobre cópia temporária; enviar o formulário não altera o .db original", { skip: !temFlask && "sem Flask no python3" }, async t => {
  const http = await import("node:http"), crypto = await import("node:crypto");
  const raiz = proyecto(t, Object.fromEntries(Object.entries(NUMERADO).filter(([k]) => !k.endsWith(".db"))));
  execFileSync("python3", ["-c", "import sqlite3; c = sqlite3.connect('videojuegos20261125.db'); c.execute('CREATE TABLE juegos (titulo TEXT)'); c.commit()"], { cwd: raiz });
  const hash = () => crypto.createHash("sha256").update(fs.readFileSync(path.join(raiz, "videojuegos20261125.db"))).digest("hex");
  const antes = hash();
  const chamar = (rota, corpo) => { let codigo, cuerpo; return atenderDemo({ req: { method: "POST" }, ruta: rota, url: new URL("http://127.0.0.1" + rota),
    responder: (c, b) => { codigo = c; cuerpo = b; }, leerCuerpo: async () => corpo, carpetaDe: () => raiz, confiable: () => true }).then(() => ({ codigo, cuerpo })); };
  const pedirHttp = (url, { metodo = "GET", cookie, origin, corpo } = {}) => new Promise((ok, mal) => {
    const u = new URL(url);
    const req = http.request({ host: u.hostname, port: u.port, path: u.pathname + u.search, method: metodo, headers: { ...(cookie ? { Cookie: cookie } : {}),
      ...(origin ? { Origin: origin } : {}), ...(corpo ? { "Content-Type": "application/x-www-form-urlencoded", "Content-Length": Buffer.byteLength(corpo) } : {}) } },
    res => { const t = []; res.on("data", d => t.push(d)); res.on("end", () => ok({ status: res.statusCode, cabeceras: res.headers, texto: Buffer.concat(t).toString() })); });
    req.on("error", mal); req.end(corpo);
  });
  const { codigo, cuerpo: demo } = await chamar("/pc/demo/iniciar", { proyecto: "p1", origenPadre: "http://127.0.0.1:8790" });
  assert.equal(codigo, 200, JSON.stringify(demo));
  t.after(() => chamar("/pc/demo/parar", { id: demo.id }));
  const primeira = await pedirHttp(demo.url);
  const cookie = (primeira.cabeceras["set-cookie"] || []).map(c => c.split(";")[0]).join("; ");
  const base = new URL(demo.url).origin;
  const js = await pedirHttp(base + "/__codestudio_demo.js", { cookie });
  assert.match(js.texto, /\("http:\/\/127\.0\.0\.1:8790", true\);\s*$/, "flask: o ajudante deixa enviar formulários");
  const conf = await pedirHttp(base + "/recibedatos", { metodo: "POST", cookie, origin: base, corpo: "titulo=Zelda" });
  assert.equal(conf.status, 200);
  assert.match(conf.texto, /Juego guardado/);
  assert.equal(hash(), antes, "o banco original não muda");
  assert.ok(!fs.existsSync(path.join(raiz, "__pycache__")), "nada é escrito no projeto");
  // a cópia em uso recebeu o INSERT
  const copia = fs.readdirSync(os.tmpdir()).filter(n => n.startsWith("codestudio-demo-")).map(n => path.join(os.tmpdir(), n))
    .find(c => fs.existsSync(path.join(c, "011-Buscador de videojuegos.py")) && fs.realpathSync(c) !== fs.realpathSync(raiz));
  assert.ok(copia, "cópia temporária existe enquanto a demo roda");
  assert.equal((fs.statSync(copia).mode & 0o777), 0o700);
  assert.equal(execFileSync("python3", ["-c", "import sqlite3; print(sqlite3.connect('videojuegos20261125.db').execute('select titulo from juegos').fetchall())"], { cwd: copia }).toString().trim(), "[('Zelda',)]");
  await chamar("/pc/demo/parar", { id: demo.id });
  await new Promise(r => setTimeout(r, 4000));
  assert.ok(!fs.existsSync(copia), "a cópia é apagada ao parar");
});

test("formulário grande: todos os campos (até 25), envio garantido; chip em vez do placeholder; nada oculto recebe clique", async t => {
  const campos = Array.from({ length: 25 }, (_, i) => `<input id="c${i}" name="c${i}"${i === 20 ? " required" : ""}>`).join("");
  const r = await roteiroAuto(proyecto(t, { "index.html": `<html><head><title>T</title></head><body>
<textarea id="pregunta" placeholder="Ej.: Los 5 juegos más caros"></textarea>
<button class="chip">Uno</button><button class="chip">Dos</button><button class="btn" id="enviar">Generar y ejecutar</button>
<div class="card hidden"><button id="copiar">Copiar</button></div><button id="x" style="display:none">X</button>
<form>${campos}<button>Guardar</button></form><footer>f</footer></body></html>` }), { ia: false });
  const { pasos } = r.guion;
  const escritos = camposEscritos(pasos).map(p => p.selector);
  assert.deepEqual(escritos, Array.from({ length: 25 }, (_, i) => `#c${i}`));   // a pergunta não: quem a preenche é o chip
  assert.equal(pasos.filter(p => p.tipo === "escribir").length, 1, "os 25 campos são um passo só");
  assert.ok(!JSON.stringify(pasos).includes("Los 5 juegos"), "o placeholder «Ej.:» nunca é copiado");
  const cliques = pasos.filter(p => p.tipo === "clic").map(p => p.selector);
  assert.deepEqual(cliques, ['button >> texto="Uno"', "#enviar", 'button >> texto="Guardar"']);   // um chip só; nada oculto
  assert.equal(pasos[pasos.findIndex(p => p.selector === "#enviar") + 1].ms, 4000);
});

// ---- prueba real del vídeo automático (011-Buscador de videojuegos): formulario de ~24 campos y chips de ejemplo ----
const CAMPOS_JUEGO = ["titulo", "desarrollador", "distribuidor", "genero", "descripcion", ["anio_lanzamiento", "number"], "fecha_lanzamiento",
  "plataforma", "pais", "idioma", "clasificacion_edades", "presupuesto", "ingresos", "valoracion_media", ["numero_valoraciones", "number"],
  ["unidades_vendidas", "number"], "disponible", "multijugador", "favorito", "imagen_portada", "url_trailer", ["precio_original", "number"],
  ["precio_rebajado", "number"], ["espacio_requerido", "number"], "compras_integradas"];

test("videojuegos: o formulário de 25 campos é preenchido inteiro, cada um com dado do seu tipo, e enviado", async t => {
  const form = CAMPOS_JUEGO.map(c => Array.isArray(c) ? c : [c, null]).map(([n, tipo]) =>
    `<label for="${n}">${n.replace(/_/g, " ")}</label><input id="${n}" name="${n}"${tipo ? ` type="${tipo}" step="any"` : ""}>`).join("\n");
  const r = await roteiroAuto(proyecto(t, { "index.html": `<html><head><title>videojuegos</title></head><body>
<form method="post" action="/recibedatos" class="formulario">${form}<button type="submit">Guardar</button></form><footer>f</footer></body></html>` }), { ia: false });
  guionValido(r.guion);
  const escritos = Object.fromEntries(camposEscritos(r.guion.pasos).map(p => [p.selector.slice(1), p.texto]));
  assert.deepEqual(Object.keys(escritos), CAMPOS_JUEGO.map(c => Array.isArray(c) ? c[0] : c));
  // ritmo: o formulário inteiro é bloco + envio + esperar, com uma legenda só
  const { pasos } = r.guion, i = pasos.indexOf(bloques(pasos)[0]);
  assert.deepEqual(pasos.slice(i).map(p => p.tipo), ["escribir", "clic", "esperar", "rolar"]);
  assert.deepEqual(pasos.slice(i, i + 3).filter(p => p.leyenda).map(p => p.leyenda), ["Preenche o formulário de videojuegos"]);
  for (const n of ["anio_lanzamiento", "numero_valoraciones", "unidades_vendidas", "precio_original", "precio_rebajado", "espacio_requerido",
    "presupuesto", "ingresos", "valoracion_media", "clasificacion_edades"]) assert.ok(Number.isFinite(Number(escritos[n])), `${n}: ${escritos[n]}`);
  assert.equal(escritos.anio_lanzamiento, "2023");
  assert.match(escritos.url_trailer, /^https:\/\//);
  assert.match(escritos.imagen_portada, /^https:\/\/.+\.png$/);
  for (const n of ["disponible", "multijugador", "favorito", "compras_integradas"]) assert.equal(escritos[n], "1", n);
  assert.ok(Number(escritos.precio_rebajado) < Number(escritos.precio_original));
  assert.ok(r.guion.pasos.some(p => p.tipo === "clic" && p.selector === 'button >> texto="Guardar"'));
});

test("formulário: select escolhe a 1ª opção válida, checkbox marca, radio só o 1º do grupo, required além dos 25 entra", async t => {
  const extra = Array.from({ length: 26 }, (_, i) => `<input name="e${i}"${i === 25 ? " required" : ""}>`).join("");
  const r = await roteiroAuto(proyecto(t, { "index.html": `<html><head><title>T</title></head><body><form>
<select name="genero"><option value="">Selecciona…</option><option value="x" disabled>X</option><option value="rpg">RPG</option><option value="acc">Acción</option></select>
<select name="vazio"><option value="">--</option></select>
<select name="pais"><option>Elige un país</option><option>España</option></select>
<input type="checkbox" name="disponible" id="disponible"><label for="disponible">Disponible</label>
<input type="radio" name="tipo" value="a"><input type="radio" name="tipo" value="b">
<input type="url" name="web"><input type="email" name="correo"><input type="date" name="cuando"><input type="number" name="cantidad" min="5" required>
${extra}<button>Guardar</button></form></body></html>` }), { ia: false });
  guionValido(r.guion);
  const escritos = camposEscritos(r.guion.pasos);
  const de = s => escritos.find(p => p.selector === s);
  assert.equal(de('select[name="genero"]').texto, "rpg");
  assert.equal(de('select[name="vazio"]'), undefined, "sem opção válida não há passo");
  assert.equal(de('select[name="pais"]').texto, "España");
  assert.deepEqual(de("#disponible"), { selector: "#disponible", texto: "marcar", bloque: true });
  assert.equal(escritos.filter(p => p.selector.includes('name="tipo"')).length, 1);
  assert.equal(de('input[name="web"]').texto, "https://exemplo.com");
  assert.equal(de('input[name="correo"]').texto, "ana.souza@exemplo.com");
  assert.equal(de('input[name="cuando"]').texto, "2026-12-15");
  assert.equal(de('input[name="cantidad"]').texto, "5");
  // 25 no total: os 2 required (cantidad, e25) + os 23 primeiros opcionais (até e15); o select sem opção não ocupa vaga
  assert.equal(escritos.length, 25);
  assert.ok(de('input[name="e25"]') && de('input[name="e15"]'));
  assert.equal(de('input[name="e16"]'), undefined);
});

test("chips de exemplo: clica um exemplo e depois enviar, sem escrever o placeholder «Ej.:» de outro assunto", async t => {
  const r = await roteiroAuto(proyecto(t, { "index.html": `<html><head><title>Consultor SQL</title></head><body>
<h2>Tu pregunta</h2><textarea id="pregunta" placeholder="Ej.: Dame todos las peliculas de Christopher Nolan"></textarea>
<div class="chips"><button class="chip">Muéstrame todos las videojuegos</button><button class="chip">¿Cuántos videojuegos hay por desarrollador?</button></div>
<button class="btn" id="enviar"><span id="btn-text">Generar y ejecutar</span></button>
<label class="toggle"><input type="checkbox" id="permitir"> Permitir modificar datos</label>
<div class="card hidden" id="card-sql"><button class="copy" id="copiar">Copiar</button></div><footer>(C) 2026</footer></body></html>` }), { ia: false });
  guionValido(r.guion);
  const { pasos } = r.guion;
  assert.ok(!JSON.stringify(pasos).includes("Nolan"));
  assert.ok(!pasos.some(p => p.tipo === "escribir" && p.selector === "#pregunta"));
  const cliques = pasos.filter(p => p.tipo === "clic").map(p => p.selector);
  assert.deepEqual(cliques, ['button >> texto="Muéstrame todos las videojuegos"', "#enviar"]);
  const chip = pasos.findIndex(p => p.tipo === "clic");
  assert.equal(pasos[chip].leyenda, "Escolhe o exemplo «Muéstrame todos las videojuegos»");
  assert.equal(pasos[pasos.findIndex(p => p.selector === "#enviar") + 1].ms, 4000);
});

test("sem exemplos: escreve um texto próprio, nunca o placeholder que começa com «Ej.:»/«Ex.:»", async t => {
  const r = await roteiroAuto(proyecto(t, { "index.html": `<html><head><title>Consultor</title></head><body>
<textarea id="pregunta" placeholder="Ej.: Dame todos las peliculas de Christopher Nolan"></textarea>
<input id="filtro" placeholder="Ex.: Maria"><input id="cidade" placeholder="p. ex. Recife">
<button id="enviar">Generar y ejecutar</button><footer>f</footer></body></html>` }), { ia: false });
  const escritos = Object.fromEntries(r.guion.pasos.filter(p => p.tipo === "escribir").map(p => [p.selector, p]));
  assert.equal(escritos["#pregunta"].texto, "Mostre todos os registros");
  assert.equal(escritos["#pregunta"].leyenda, "Preenche o campo pregunta");
  assert.equal(escritos["#filtro"].texto, "exemplo");
  assert.equal(escritos["#cidade"].texto, "Recife", "«p. ex.» continua valendo");
  assert.ok(!/Nolan|Maria/.test(JSON.stringify(r.guion.pasos)));
});
