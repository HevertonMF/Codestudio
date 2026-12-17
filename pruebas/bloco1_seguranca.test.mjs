// Bloco 1 de seguridad (SEC-01/SEC-04): portón de confianza en las rutas de la puente que ejecutan código del
// proyecto (venv, pytest, JUnit) y varredura de segredos en el commit manual. HOME temporal, sin red.
import { test, before, after } from "node:test";
import assert from "node:assert/strict";
import crypto from "node:crypto";
import { execFileSync } from "node:child_process";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";

const sha256 = (t) => crypto.createHash("sha256").update(t).digest("hex");
let casa, repo, token, puente;
const antes = {};
const git = (cwd, ...args) => execFileSync("git",
  ["-c", "user.name=Prueba", "-c", "user.email=prueba@ejemplo.invalid", "-c", "commit.gpgsign=false", ...args],
  { cwd, encoding: "utf8" });

function peticion(rota, corpo) {
  return {
    method: corpo === undefined ? "GET" : "POST", url: rota,
    headers: { host: "127.0.0.1:8790", "x-codestudio-token": token }, on: () => {},
    async *[Symbol.asyncIterator]() { if (corpo !== undefined) yield Buffer.from(JSON.stringify(corpo)); },
  };
}
async function llamar(rota, corpo) {
  const res = { status: null, corpo: "", writeHead(c) { this.status = c; }, write(d) { this.corpo += d; }, end(d) { if (d) this.corpo += d; } };
  await puente.atenderPuente(peticion(rota, corpo), res, {});
  return { status: res.status, cuerpo: JSON.parse(res.corpo) };
}

before(async () => {
  for (const k of ["HOME", "XDG_CONFIG_HOME", "GIT_CONFIG_GLOBAL"]) antes[k] = process.env[k];
  casa = fs.mkdtempSync(path.join(os.tmpdir(), "codestudio-bloco1-casa-"));
  process.env.HOME = casa;
  process.env.XDG_CONFIG_HOME = path.join(casa, ".config");
  process.env.GIT_CONFIG_GLOBAL = path.join(casa, ".gitconfig");
  fs.writeFileSync(process.env.GIT_CONFIG_GLOBAL, "[user]\n\tname = Prueba\n\temail = prueba@ejemplo.invalid\n[init]\n\tdefaultBranch = main\n");
  repo = path.join(casa, "proyecto"); fs.mkdirSync(repo);
  git(repo, "init", "-q", "-b", "main");
  fs.writeFileSync(path.join(repo, "app.py"), "print('hola')\n");
  fs.writeFileSync(path.join(repo, "requirements.txt"), "");
  git(repo, "add", "."); git(repo, "commit", "-q", "-m", "inicio");
  token = crypto.randomBytes(32).toString("base64url");
  const config = path.join(casa, ".config", "codestudio", "puente.json");
  fs.mkdirSync(path.dirname(config), { recursive: true });
  fs.writeFileSync(config, JSON.stringify({ tokens: [{ h: sha256(token), creado: Date.now() }],
    proyectos: { p1: { nombre: "Proyecto", ruta: repo } } }), { mode: 0o600 });
  puente = await import("../scripts/puente_pc.mjs");
});

after(() => {
  for (const [k, v] of Object.entries(antes)) if (v === undefined) delete process.env[k]; else process.env[k] = v;
  fs.rmSync(casa, { recursive: true, force: true });
});

test("SEC-01: sin confianza, venv/pytest/junit dan 409 no_confiable y no ejecutan", async () => {
  for (const [rota, corpo] of [
    ["/pc/venv", { proyecto: "p1", accion: "instalar" }],
    ["/pc/venv", { proyecto: "p1", accion: "crear" }],
    ["/pc/pytest", { proyecto: "p1" }],
    ["/pc/junit", { proyecto: "p1", archivo: "PruebaTest.java" }],
  ]) {
    const r = await llamar(rota, corpo);
    assert.equal(r.status, 409, rota + " " + JSON.stringify(r.cuerpo));
    assert.equal(r.cuerpo.error, "no_confiable", rota);
  }
  assert.equal(fs.existsSync(path.join(repo, ".venv")), false, "no se creó el .venv");
  // «estado» del venv solo lee: sigue libre
  const estado = await llamar("/pc/venv", { proyecto: "p1", accion: "estado" });
  assert.equal(estado.status, 200, JSON.stringify(estado.cuerpo));
});

test("SEC-01: confiar y cambiar app.py vuelve a cerrar el portón (huella nueva)", async () => {
  const t = await llamar("/pc/tareas?proyecto=p1");
  assert.equal(t.cuerpo.confiable, false);
  const ok = await llamar("/pc/tareas/confiar", { proyecto: "p1", huella: t.cuerpo.huella });
  assert.equal(ok.status, 200, JSON.stringify(ok.cuerpo));
  assert.equal((await llamar("/pc/tareas?proyecto=p1")).cuerpo.confiable, true);
  fs.writeFileSync(path.join(repo, "app.py"), "print('cambiado')\n");
  assert.equal((await llamar("/pc/tareas?proyecto=p1")).cuerpo.confiable, false);
  const r = await llamar("/pc/pytest", { proyecto: "p1" });
  assert.equal(r.status, 409);
  fs.writeFileSync(path.join(repo, "app.py"), "print('hola')\n");
});

test("SEC-04: commit manual con clave en el código se bloquea sin mostrar el valor", async () => {
  const clave = "sk-" + "B".repeat(30);
  fs.writeFileSync(path.join(repo, "clave.js"), `const k = "${clave}";\n`);
  await assert.rejects(puente.accionGit(repo, { accion: "commit", archivos: ["clave.js"], mensaje: "x" }),
    (e) => e.message === "segredos" && e.status === 422 && /clave\.js:1/.test(e.detalle) && !e.detalle.includes(clave));
  assert.equal(git(repo, "log", "-1", "--format=%s").trim(), "inicio", "sin commit nuevo");
  fs.rmSync(path.join(repo, "clave.js"));
  // limpio sigue como hoy
  fs.writeFileSync(path.join(repo, "limpio.txt"), "hola\n");
  await puente.accionGit(repo, { accion: "commit", archivos: ["limpio.txt"], mensaje: "limpio" });
  assert.equal(git(repo, "log", "-1", "--format=%s").trim(), "limpio");
});
