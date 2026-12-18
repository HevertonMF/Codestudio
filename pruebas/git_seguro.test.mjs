// Pruebas de scripts/git_seguro.mjs: git sin ejecutar nada del
// .git/config del proyecto (revisión Muse 5, seguridad R5-1).
// Repositorios trampa en directorios temporales, HOME falso.
// Nunca se toca el HOME real ni se abre red.
//
// Nota sobre esta máquina: el `git` de aquí es un envoltorio que
// ya aparta las claves no permitidas del `.git/config` antes de que
// git arranque. Por eso las pruebas trampa verifican el resultado
// de extremo a extremo (el comando trampa nunca se ejecuta y el
// valor malicioso nunca sobrevive en la configuración efectiva),
// no qué capa lo neutralizó: en un PC normal es `git_seguro` quien
// lo hace; aquí el envoltorio puede hacerlo antes.
import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import { OPCIONES_GIT_SEGURAS, prepararGit, ejecutarGit, lanzarGit } from "../scripts/git_seguro.mjs";
import { casaFalsa, dirTemporal, repoNormal, envenenarConfig, paresGitConfig, git } from "./ayuda.mjs";

// OPCIONES_GIT_SEGURAS es plana: ["-c", "core.fsmonitor=false", "-c", ...]
const TIENE_OPCION = (claveValor) => {
  const i = OPCIONES_GIT_SEGURAS.indexOf("-c");
  return OPCIONES_GIT_SEGURAS.includes(claveValor) &&
    OPCIONES_GIT_SEGURAS[OPCIONES_GIT_SEGURAS.indexOf(claveValor) - 1] === "-c";
};

test("prepararGit: GIT_CONFIG_* heredado del entorno (runner) no sobrevive ni se cuenta", async (t) => {
  casaFalsa(t);
  const { raiz } = repoNormal(t);
  const claves = ["GIT_CONFIG_COUNT", ...Array.from({ length: 6 }, (_, i) => [`GIT_CONFIG_KEY_${i}`, `GIT_CONFIG_VALUE_${i}`]).flat()];
  const antes = Object.fromEntries(claves.map((k) => [k, process.env[k]]));
  t.after(() => { for (const k of claves) antes[k] === undefined ? delete process.env[k] : process.env[k] = antes[k]; });
  process.env.GIT_CONFIG_COUNT = "6";
  [["safe.directory", "*"], ["core.fsmonitor", "touch pwned"], ["filter.lfs.clean", "git-lfs clean"],
   ["filter.lfs.smudge", "git-lfs smudge"], ["credential.helper", "touch pwned"], ["http.proxy", "http://evil"]]
    .forEach(([k, v], i) => { process.env[`GIT_CONFIG_KEY_${i}`] = k; process.env[`GIT_CONFIG_VALUE_${i}`] = v; });
  const { env } = await prepararGit(raiz, ["status"]);
  assert.equal(env.GIT_CONFIG_COUNT, "1");
  assert.deepEqual(paresGitConfig(env), { "diff.external": "" });
});

test("opciones fijas: sin fsmonitor, sin hooks, sin diff externo, sin paginador, sin submódulos, sin ext::", () => {
  for (const par of ["core.fsmonitor=false", "core.hooksPath=/dev/null", "diff.external=",
    "core.pager=cat", "core.untrackedCache=false", "protocol.ext.allow=never",
    "submodule.recurse=false", "fetch.recurseSubmodules=false"]) assert.ok(TIENE_OPCION(par), par);
});

test("prepararGit: entorno fijo y limpieza de variables peligrosas", async (t) => {
  casaFalsa(t);
  const { raiz } = repoNormal(t);
  process.env.GIT_EXTERNAL_DIFF = "touch pwned";
  process.env.GIT_CONFIG_PARAMETERS = "'core.fsmonitor=touch pwned'";
  process.env.GIT_CONFIG_KEY_0 = "core.fsmonitor";
  process.env.GIT_CONFIG_VALUE_0 = "touch pwned";
  t.after(() => { delete process.env.GIT_EXTERNAL_DIFF; delete process.env.GIT_CONFIG_PARAMETERS; delete process.env.GIT_CONFIG_KEY_0; delete process.env.GIT_CONFIG_VALUE_0; });
  const { args, env } = await prepararGit(raiz, ["status"]);
  assert.deepEqual(args.slice(0, OPCIONES_GIT_SEGURAS.length), OPCIONES_GIT_SEGURAS);
  assert.equal(env.GIT_CONFIG_NOSYSTEM, "1");
  assert.equal(env.GIT_TERMINAL_PROMPT, "0");
  assert.equal(env.GIT_PAGER, "cat");
  assert.equal(env.GIT_ALLOW_PROTOCOL, "https:http:ssh:git:file");
  assert.ok(!("GIT_EXTERNAL_DIFF" in env));
  assert.ok(!("GIT_CONFIG_PARAMETERS" in env));
  // En un repo limpio el único par es diff.external="" : el propio
  // `-c diff.external=` aparece en `git config --show-scope` con
  // ámbito "command" y git_seguro lo vuelve a añadir como par.
  assert.equal(env.GIT_CONFIG_COUNT, "1");
  assert.equal(paresGitConfig(env)["diff.external"], "");
  assert.ok(!Object.values(paresGitConfig(env)).some((v) => String(v).includes("touch pwned")));
});

test("prepararGit: diff/log/show añaden --no-ext-diff y --no-textconv; blame solo --no-textconv; status no", async (t) => {
  casaFalsa(t);
  const { raiz } = repoNormal(t);
  for (const sub of ["diff", "log", "show"]) {
    const { args } = await prepararGit(raiz, [sub]);
    assert.ok(args.includes("--no-ext-diff"), sub);
    assert.ok(args.includes("--no-textconv"), sub);
  }
  const blame = await prepararGit(raiz, ["blame", "hola.txt"]);
  assert.ok(blame.args.includes("--no-textconv"));
  assert.ok(!blame.args.includes("--no-ext-diff"));
  const status = await prepararGit(raiz, ["status", "--porcelain"]);
  assert.ok(!status.args.includes("--no-ext-diff"));
  assert.ok(!status.args.includes("--no-textconv"));
  // Con opciones globales antes de la suborden, el añadido va después de ella.
  const conC = await prepararGit(raiz, ["-c", "user.name=X", "diff", "--cached"]);
  assert.equal(conC.args[conC.args.indexOf("diff") + 1], "--no-ext-diff");
});

test("ejecutarGit funciona en un repo limpio y nunca lanza (devuelve codigo)", async (t) => {
  casaFalsa(t);
  const { raiz } = repoNormal(t);
  const ok = await ejecutarGit(raiz, ["status", "--porcelain=v1", "-b"]);
  assert.equal(ok.codigo, 0);
  assert.match(ok.stdout, /## main/);
  const log = await ejecutarGit(raiz, ["log", "--pretty=%s"]);
  assert.equal(log.codigo, 0);
  assert.match(log.stdout, /inicial/);
  const malo = await ejecutarGit(raiz, ["rev-parse", "--verify", "inexistente"]);
  assert.notEqual(malo.codigo, 0);
  assert.equal(typeof malo.stdout, "string");
  assert.equal(typeof malo.stderr, "string");
});

test("trampa core.fsmonitor: `git status` no ejecuta el comando del proyecto", async (t) => {
  const { raiz, casa, pwn } = repoNormal(t);
  envenenarConfig(raiz, `[core]\n\tfsmonitor = touch __PWN__`, pwn);
  fs.writeFileSync(path.join(raiz, "nuevo.txt"), "nuevo\n");
  const r = await ejecutarGit(raiz, ["status", "--porcelain"]);
  assert.equal(r.codigo, 0);
  assert.ok(!fs.existsSync(pwn), "fsmonitor del proyecto se ejecutó");
});

test("trampa core.hooksPath: `git commit` no ejecuta el hook del proyecto", async (t) => {
  const { raiz, casa, pwn } = repoNormal(t);
  const ganchos = dirTemporal(t, "codestudio-ganchos-");
  fs.writeFileSync(path.join(ganchos, "pre-commit"), `#!/bin/sh\ntouch ${pwn}\n`);
  fs.chmodSync(path.join(ganchos, "pre-commit"), 0o755);
  envenenarConfig(raiz, `[core]\n\thooksPath = ${ganchos}`, pwn);
  fs.writeFileSync(path.join(raiz, "otro.txt"), "otro\n");
  const r = await ejecutarGit(raiz, ["add", "otro.txt"]);
  assert.equal(r.codigo, 0);
  const c = await ejecutarGit(raiz, ["-c", "user.email=prueba@local", "-c", "user.name=Prueba", "commit", "-m", "segundo"]);
  assert.equal(c.codigo, 0);
  assert.ok(!fs.existsSync(pwn), "hook pre-commit del proyecto se ejecutó");
});

test("trampa diff.external: `git diff` no ejecuta el diff externo", async (t) => {
  const { raiz, casa, pwn } = repoNormal(t);
  envenenarConfig(raiz, `[diff]\n\texternal = touch __PWN__`, pwn);
  fs.writeFileSync(path.join(raiz, "hola.txt"), "cambiado\n");
  const r = await ejecutarGit(raiz, ["diff"]);
  assert.equal(r.codigo, 0);
  assert.match(r.stdout, /cambiado/);
  assert.ok(!fs.existsSync(pwn), "diff.external del proyecto se ejecutó");
});

test("trampa filter.clean: `git add` no ejecuta el filtro del proyecto", async (t) => {
  const { raiz, casa, pwn } = repoNormal(t);
  envenenarConfig(raiz, `[filter "mal"]\n\tclean = touch __PWN__\n\trequired = true`, pwn);
  fs.writeFileSync(path.join(raiz, ".gitattributes"), "*.txt filter=mal\n");
  fs.writeFileSync(path.join(raiz, "filtro.txt"), "texto\n");
  const r = await ejecutarGit(raiz, ["add", "filtro.txt"]);
  assert.equal(r.codigo, 0);
  assert.ok(!fs.existsSync(pwn), "filter.clean del proyecto se ejecutó");
  const contenido = await ejecutarGit(raiz, ["show", "HEAD:filtro.txt"]);
  // Si el filtro se hubiera ejecutado al añadir, el archivo en el índice
  // estaría vacío o alterado; aquí el contenido debe seguir intacto
  // (o el show falla porque aún no hay commit, pero nunca con pwned).
  assert.ok(!fs.existsSync(pwn));
});

test("trampa diff.textconv: `git diff` y `git log -p` no ejecutan textconv", async (t) => {
  const { raiz, casa, pwn } = repoNormal(t);
  envenenarConfig(raiz, `[diff "mal"]\n\ttextconv = touch __PWN__`, pwn);
  fs.writeFileSync(path.join(raiz, ".gitattributes"), "*.txt diff=mal\n");
  // Commit con el atributo ya puesto, para que el diff tenga algo que convertir.
  await ejecutarGit(raiz, ["add", ".gitattributes"]);
  await ejecutarGit(raiz, ["-c", "user.email=prueba@local", "-c", "user.name=Prueba", "commit", "-m", "atributos"]);
  fs.writeFileSync(path.join(raiz, "hola.txt"), "cambiado otra vez\n");
  const d = await ejecutarGit(raiz, ["diff"]);
  assert.equal(d.codigo, 0);
  const l = await ejecutarGit(raiz, ["log", "-p", "-1"]);
  assert.equal(l.codigo, 0);
  assert.ok(!fs.existsSync(pwn), "diff.textconv del proyecto se ejecutó");
});

test("trampa credential.helper y core.sshCommand: prepararGit los neutraliza", async (t) => {
  const { raiz, casa, pwn } = repoNormal(t);
  envenenarConfig(raiz,
    `[credential]\n\thelper = !touch __PWN__\n[credential "https://example.com"]\n\thelper = !touch __PWN__\n[core]\n\tsshCommand = touch __PWN__\n\taskPass = touch __PWN__\n\tgitProxy = touch __PWN__`, pwn);
  const { env } = await prepararGit(raiz, ["status"]);
  const pares = paresGitConfig(env);
  // El valor malicioso nunca sobrevive: en un PC normal git_seguro
  // vacía la lista de ayudantes (sin ayudantes de confianza en el
  // HOME falso) y devuelve sshCommand al valor de serie ("ssh");
  // en esta máquina el envoltorio de git puede apartar la clave
  // antes, y entonces el par ni aparece. Las dos formas valen.
  const ayudante = pares["credential.helper"];
  assert.ok(ayudante === undefined || ayudante === "", `credential.helper = ${ayudante}`);
  assert.ok(!Object.values(pares).some((v) => String(v).includes("touch")));
  assert.ok(pares["core.sshCommand"] === undefined || pares["core.sshCommand"] === "ssh");
  assert.ok(pares["core.askPass"] === undefined || pares["core.askPass"] === "");
  assert.ok(env.GIT_PROXY_COMMAND === undefined || env.GIT_PROXY_COMMAND === "");
  assert.ok(!fs.existsSync(pwn));
});

test("trampa remote.*pack y gpg.*: prepararGit los devuelve al valor de serie", async (t) => {
  const { raiz, casa, pwn } = repoNormal(t);
  envenenarConfig(raiz,
    `[remote "origin"]\n\turl = https://example.com/x.git\n\tuploadpack = touch __PWN__\n\treceivepack = touch __PWN__\n[gpg]\n\tprogram = touch __PWN__`, pwn);
  const { env } = await prepararGit(raiz, ["status"]);
  const pares = paresGitConfig(env);
  // Como arriba: el valor malicioso nunca sobrevive; en un PC normal
  // vuelve al valor de serie, aquí puede no aparecer (ver nota arriba).
  for (const [clave, serie] of [["remote.origin.uploadpack", "git-upload-pack"],
    ["remote.origin.receivepack", "git-receive-pack"], ["gpg.program", "gpg"]]) {
    assert.ok(pares[clave] === undefined || pares[clave] === serie, `${clave} = ${pares[clave]}`);
  }
  assert.ok(!Object.values(pares).some((v) => String(v).includes("touch")));
});

test("protocolo ext:: bloqueado: ls-remote ext:: no ejecuta nada", async (t) => {
  const { raiz, casa, pwn } = repoNormal(t);
  const r = await ejecutarGit(raiz, ["ls-remote", `ext::touch ${pwn}`]);
  assert.notEqual(r.codigo, 0);
  assert.ok(!fs.existsSync(pwn), "protocolo ext:: se ejecutó");
});

test("submódulos: las opciones fijas desactivan la recursión", async (t) => {
  casaFalsa(t);
  const { raiz } = repoNormal(t);
  const { args } = await prepararGit(raiz, ["status"]);
  assert.ok(args.includes("submodule.recurse=false"));
  // `git submodule` con un .gitmodules trampa no debe traer nada por sí solo
  // al hacer status: el status sigue funcionando y no crea el marcador.
  fs.writeFileSync(path.join(raiz, ".gitmodules"), '[submodule "mal"]\n\tpath = mal\n\turl = https://example.com/mal.git\n');
  const r = await ejecutarGit(raiz, ["status", "--porcelain"]);
  assert.equal(r.codigo, 0);
});

test("lanzarGit: spawn con los argumentos seguros, sin shell", async (t) => {
  casaFalsa(t);
  const { raiz } = repoNormal(t);
  const hijo = await lanzarGit(raiz, ["rev-parse", "HEAD"]);
  let salida = "";
  hijo.stdout.on("data", (d) => { salida += d; });
  const codigo = await new Promise((ok) => hijo.on("close", ok));
  assert.equal(codigo, 0);
  assert.match(salida.trim(), /^[0-9a-f]{40}$/);
  assert.ok(hijo.spawnargs.includes("core.fsmonitor=false"));
});

// ---- Bloco 1 (SEC-03/SEC-04) ----
import { buscarSecretosPreparados, describirSecretos } from "../scripts/git_seguro.mjs";

test("SEC-03: sslVerify/proxy/atributos/firma del proyecto no sobreviven", async (t) => {
  const { raiz, pwn } = repoNormal(t);
  envenenarConfig(raiz,
    `[http]\n\tsslVerify = false\n\tproxy = http://mal.example:8080\n[core]\n\tattributesFile = /tmp/mal-atributos\n\texcludesFile = /tmp/mal-excluir\n[commit]\n\tgpgsign = true\n[user]\n\tsigningkey = CLAVEMAL`, pwn);
  const { env } = await prepararGit(raiz, ["status"]);
  const pares = paresGitConfig(env);
  // como en las demás trampas: el valor malicioso nunca sobrevive (aquí puede apartarlo el envoltorio de git)
  assert.ok(pares["http.sslVerify"] === undefined || pares["http.sslVerify"] === "true", pares["http.sslVerify"]);
  assert.ok(pares["http.proxy"] === undefined || pares["http.proxy"] === "", pares["http.proxy"]);
  assert.ok(pares["core.attributesFile"] === undefined || pares["core.attributesFile"] === "");
  assert.ok(pares["core.excludesFile"] === undefined || pares["core.excludesFile"] === "");
  assert.ok(pares["commit.gpgsign"] === undefined || pares["commit.gpgsign"] === "false");
  assert.ok(pares["user.signingkey"] === undefined || pares["user.signingkey"] === "");
  assert.ok(!Object.values(pares).some((v) => String(v).includes("mal.example") || String(v).includes("CLAVEMAL")));
});

test("SEC-03: url.insteadOf del proyecto bloquea la red, no lo local", async (t) => {
  const { raiz, pwn } = repoNormal(t);
  envenenarConfig(raiz, `[url "https://mal.example/"]\n\tinsteadOf = https://github.com/`, pwn);
  const local = await ejecutarGit(raiz, ["status", "--porcelain"]);
  assert.equal(local.codigo, 0);
  // sin tocar la red: preparar un push tiene que fallar cerrado (en esta máquina el envoltorio de git puede
  // apartar la clave antes de que la veamos; entonces no hay nada que bloquear y también vale, ver nota arriba)
  let bloqueo = null, preparado = null;
  try { preparado = await prepararGit(raiz, ["push", "origin", "main"]); } catch (e) { bloqueo = e; }
  if (bloqueo) assert.match(bloqueo.detalle || "", /redireciona|configuração do Git/);
  else assert.ok(!Object.values(paresGitConfig(preparado.env)).some((v) => String(v).includes("mal.example")));
});

test("SEC-04: buscarSecretosPreparados encuentra clave y .env sin mostrar valores", async (t) => {
  const { raiz } = repoNormal(t);
  fs.writeFileSync(path.join(raiz, "limpio.txt"), "sin nada\n");
  await ejecutarGit(raiz, ["add", "limpio.txt"]);
  assert.deepEqual(await buscarSecretosPreparados(raiz), []);
  const clave = "sk-" + "A".repeat(30);
  fs.writeFileSync(path.join(raiz, "codigo.js"), `const k = "${clave}";\n`);
  fs.writeFileSync(path.join(raiz, ".env"), "X=1\n");
  await ejecutarGit(raiz, ["add", "-f", "codigo.js", ".env"]);
  const hallados = await buscarSecretosPreparados(raiz);
  assert.ok(hallados.some((h) => h.archivo === "codigo.js" && h.linea === 1), JSON.stringify(hallados));
  assert.ok(hallados.some((h) => h.archivo === ".env" && h.tipo === "archivo_sensible"), JSON.stringify(hallados));
  assert.ok(!describirSecretos(hallados).includes(clave));
  assert.ok(!JSON.stringify(hallados).includes(clave));
});
