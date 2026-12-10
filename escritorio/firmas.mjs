// Hashes SHA-256 de la compilación, los mismos al compilar (copiar_scripts.mjs, Node normal) y al actualizar
// (actualizar.mjs, dentro de Electron). Recibe el fs a usar: dentro de Electron tiene que ser "original-fs",
// porque el fs normal trata los .asar como carpetas.
import crypto from "node:crypto";
import path from "node:path";

export function crearFirmas(fs) {
  // SHA-256 del contenido de un archivo (null si no existe o no es un archivo normal, p. ej. un enlace simbólico)
  const firma = archivo => {
    try { if (!fs.lstatSync(archivo).isFile()) return null; return crypto.createHash("sha256").update(fs.readFileSync(archivo)).digest("hex"); }
    catch { return null; }
  };
  // SHA-256 de una carpeta entera: ruta relativa, si es ejecutable y hash de cada archivo, en orden.
  // null si hay algo que no sea carpeta o archivo normal (enlaces simbólicos, dispositivos…).
  const firmaArbol = raiz => {
    const lineas = [];
    const recorrer = rel => {
      for (const nombre of fs.readdirSync(path.join(raiz, rel)).sort()) {
        const r = rel ? rel + "/" + nombre : nombre, s = fs.lstatSync(path.join(raiz, r));
        if (s.isDirectory()) recorrer(r);
        else if (s.isFile()) lineas.push(`${r}\0${s.mode & 0o111 ? "x" : "-"}\0${firma(path.join(raiz, r))}`);
        else throw new Error("no es un archivo normal: " + r);
      }
    };
    try { if (!fs.lstatSync(raiz).isDirectory()) return null; recorrer(""); } catch { return null; }
    return crypto.createHash("sha256").update(lineas.join("\n")).digest("hex");
  };
  return { firma, firmaArbol };
}
