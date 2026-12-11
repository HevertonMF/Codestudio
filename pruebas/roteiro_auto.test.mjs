// Pruebas del roteiro automático (GET /pc/proyecto/roteiro-auto, scripts/demo_local.mjs):
// sitio con 3 páginas y un formulario, Flask con 2 rutas y un formulario, Python con 2 input(),
// Java con Scanner y menú, límites (30 pasos, 8 páginas), archivos sensibles y la IA (falsa).
// Nunca se ejecuta código del proyecto: los proyectos de ejemplo dejan una marca si alguien los corre.
import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import { roteiroAuto, atenderDemo, _iaGuion } from "../scripts/demo_local.mjs";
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
  }
}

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
  const escrito = Object.fromEntries(pasos.filter(p => p.tipo === "escribir").map(p => [p.selector, p.texto]));
  assert.deepEqual(escrito, { "#nome": "Ana Souza", 'input[name="email"]': "ana.souza@exemplo.com", 'input[name="fone"]': "(11) 98765-4321",
    'input[name="idade"]': "30", 'input[name="quando"]': "2026-12-15", 'textarea[name="mensagem"]': "Olá! Gostaria de saber mais sobre este projeto." });
  const envio = pasos.findIndex(p => p.tipo === "clic" && p.selector === 'button >> texto="Enviar mensagem"');
  assert.ok(envio > 0 && pasos[envio - 1].tipo === "escribir" && pasos[envio + 1].tipo === "esperar");
  // abas e âncora do menu recebem clique; compra e login não
  const cliques = pasos.filter(p => p.tipo === "clic").map(p => p.selector);
  for (const s of ['button[data-tab="cafe"]', 'button[data-tab="cha"]', 'a[href="#planos"]']) assert.ok(cliques.includes(s), s);
  assert.ok(!cliques.some(s => /Comprar|Entrar/.test(s)));
  assert.ok(!pasos.some(p => /usuario|senha/.test(p.selector || "")));
  assert.ok(pasos.every(p => p.tipo !== "esperar" || p.leyenda), "esperar repete a legenda anterior");
  assert.match(r.explicacion, /3 páginas/);
  assert.match(r.explicacion, /formulário enviado/);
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
  assert.deepEqual(pasos.filter(p => p.tipo === "escribir").map(p => [p.selector, p.texto]),
    [['input[name="titulo"]', "Estudar para a prova"], ['input[name="prazo"]', "2026-12-15"]]);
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

  _iaGuion(async () => "isto não é json");
  const { cuerpo: sem } = await pedir(raiz, "ia=1");
  assert.deepEqual(sem.paginas.map(p => p.ruta), ["/", "/sobre.html", "/contato/"]);
  assert.doesNotMatch(sem.explicacion, /IA/);

  _iaGuion(async () => JSON.stringify({ orden: [0, 0, 1] }));   // repetido: ignora
  assert.deepEqual((await pedir(raiz, "ia=1")).cuerpo.paginas.map(p => p.ruta), ["/", "/sobre.html", "/contato/"]);

  chamadas = 0;
  _iaGuion(async () => { chamadas++; return null; });
  await pedir(raiz, "ia=0");
  assert.equal(chamadas, 0);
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
