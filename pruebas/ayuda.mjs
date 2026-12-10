// Ayuda compartida por las pruebas de `pruebas/`.
// Nunca toca el HOME real: cada prueba crea su propio HOME temporal
// (y XDG_CONFIG_HOME temporal) y lo restaura al terminar.
// Nunca abre red fuera de 127.0.0.1 y nunca llama a zenity/Electron.
import { execFileSync } from "node:child_process";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";

// Crea un directorio temporal y registra su borrado al final de la prueba.
export function dirTemporal(t, prefijo = "codestudio-prueba-") {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), prefijo));
  t.after(() => { try { fs.rmSync(dir, { recursive: true, force: true }); } catch {} });
  return dir;
}

// HOME falso para una prueba. Devuelve { casa, restaurar }.
// Uso: const { casa, restaurar } = casaFalsa(t); process.env.HOME = casa; ...
// El `t.after` de dirTemporal ya borra la carpeta; restaurar() devuelve
// HOME/XDG_CONFIG_HOME a sus valores anteriores.
export function casaFalsa(t) {
  const casa = dirTemporal(t, "codestudio-casa-");
  const xdg = path.join(casa, ".config");
  fs.mkdirSync(xdg, { recursive: true });
  const antes = { HOME: process.env.HOME, XDG_CONFIG_HOME: process.env.XDG_CONFIG_HOME };
  process.env.HOME = casa;
  process.env.XDG_CONFIG_HOME = xdg;
  t.after(() => {
    if (antes.HOME === undefined) delete process.env.HOME; else process.env.HOME = antes.HOME;
    if (antes.XDG_CONFIG_HOME === undefined) delete process.env.XDG_CONFIG_HOME; else process.env.XDG_CONFIG_HOME = antes.XDG_CONFIG_HOME;
  });
  return { casa, xdg, restaurar: () => {
    if (antes.HOME === undefined) delete process.env.HOME; else process.env.HOME = antes.HOME;
    if (antes.XDG_CONFIG_HOME === undefined) delete process.env.XDG_CONFIG_HOME; else process.env.XDG_CONFIG_HOME = antes.XDG_CONFIG_HOME;
  } };
}

// Entorno mínimo para llamar a `git` dentro de una prueba: sin
// configuración global real, sin terminal y sin paginador.
export function entornoGit(casa) {
  return {
    ...process.env,
    HOME: casa,
    XDG_CONFIG_HOME: path.join(casa, ".config"),
    GIT_CONFIG_NOSYSTEM: "1",
    GIT_TERMINAL_PROMPT: "0",
    GIT_PAGER: "cat",
    PAGER: "cat",
  };
}

// Ejecuta `git` de forma síncrona en `cwd` (solo para preparar
// repositorios de prueba, nunca es el código bajo prueba).
export function git(cwd, args, casa) {
  return execFileSync("git", args, { cwd, env: entornoGit(casa), encoding: "utf8", stdio: ["ignore", "pipe", "pipe"] });
}

// Crea un repositorio git normal en un directorio temporal, con un
// commit inicial, y devuelve { raiz, casa, pwn }.
// `pwn` es la ruta de un archivo marcador: los comandos trampa de las
// pruebas intentan crearlo con `touch`; si existe, la protección falló.
export function repoNormal(t) {
  const { casa } = casaFalsa(t);
  const raiz = dirTemporal(t, "codestudio-repo-");
  const pwn = path.join(raiz, "pwned");
  git(raiz, ["init", "-b", "main"], casa);
  git(raiz, ["-c", "user.email=prueba@local", "-c", "user.name=Prueba", "config", "user.email", "prueba@local"], casa);
  git(raiz, ["-c", "user.email=prueba@local", "-c", "user.name=Prueba", "config", "user.name", "Prueba"], casa);
  fs.writeFileSync(path.join(raiz, "hola.txt"), "hola\n");
  git(raiz, ["add", "hola.txt"], casa);
  git(raiz, ["-c", "user.email=prueba@local", "-c", "user.name=Prueba", "commit", "-m", "inicial"], casa);
  return { raiz, casa, pwn };
}

// Añade líneas tal cual al `.git/config` del repositorio (como haría
// un proyecto bajado de internet) y devuelve la ruta del marcador.
export function envenenarConfig(repo, lineas, pwn) {
  const config = path.join(repo, ".git", "config");
  fs.appendFileSync(config, "\n" + lineas.replaceAll("__PWN__", pwn) + "\n");
}

// Lee los pares GIT_CONFIG_KEY_n / GIT_CONFIG_VALUE_n de un `env`
// devuelto por `prepararGit`, como objeto { clave: valor } (la última
// gana, como hace git).
export function paresGitConfig(env) {
  const pares = {};
  const n = Number(env.GIT_CONFIG_COUNT || 0);
  for (let i = 0; i < n; i++) pares[env[`GIT_CONFIG_KEY_${i}`]] = env[`GIT_CONFIG_VALUE_${i}`];
  return pares;
}
