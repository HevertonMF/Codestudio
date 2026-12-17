// Puente con el PC, parte de los espacios de trabajo (layout del editor, L3/L4/L18): qué carpetas están abiertas juntas,
// los recientes, los espacios guardados con nombre, la búsqueda en varias carpetas y la rama de Git de cada una.
// Lo usa scripts/puente_pc.mjs, que ya comprobó el Host y el token. El navegador solo manda ids de carpetas ya vinculadas
// (nunca rutas): los ids que ya no existen (carpeta borrada, movida o desvinculada) se filtran en silencio.
//
// Guardado en ~/.config/codestudio/espacios.json (permiso 0600, escritura atómica):
//   { actual: { nombre: string|null, proyectos: [ids] }, recientes: [{ tipo, nombre, proyectos: [ids], usado }], guardados: [{ nombre, proyectos: [ids] }] }
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { IGNORAR, EXT_BINARIAS } from "./puente_disco.mjs";
import { ejecutarGit } from "./git_seguro.mjs";
import { esSensible, tipoSecreto } from "./secretos.mjs";

export const MAX_RECIENTES = 10, MAX_PROYECTOS_ESPACIO = 20, MAX_GUARDADOS = 50;
const MAX_NOMBRE = 80;
const error = (codigo, status, detalle) => Object.assign(new Error(codigo), { status, detalle });
// la ruta se calcula en cada llamada (las pruebas cambian el HOME)
export const rutaEspacios = () => path.join(os.homedir(), ".config", "codestudio", "espacios.json");

// ---- lectura y escritura ----
const vacio = () => ({ actual: { nombre: null, proyectos: [] }, recientes: [], guardados: [] });
const listaIds = v => (Array.isArray(v) ? [...new Set(v.filter(x => typeof x === "string" && x && x.length <= 64))] : []);
const nombreValido = v => (typeof v === "string" && v.trim() ? v.trim().slice(0, MAX_NOMBRE) : null);
function normalizar(d) {
  const e = vacio();
  if (d && typeof d === "object") {
    e.actual = { nombre: nombreValido(d.actual?.nombre), proyectos: listaIds(d.actual?.proyectos) };
    e.recientes = (Array.isArray(d.recientes) ? d.recientes : [])
      .filter(r => r && typeof r === "object")
      .map(r => ({ tipo: r.tipo === "espacio" ? "espacio" : "carpeta", nombre: nombreValido(r.nombre), proyectos: listaIds(r.proyectos), usado: Number(r.usado) || 0 }));
    e.guardados = (Array.isArray(d.guardados) ? d.guardados : [])
      .filter(g => g && nombreValido(g.nombre))
      .map(g => ({ nombre: nombreValido(g.nombre), proyectos: listaIds(g.proyectos) }));
  }
  return e;
}
// si el archivo está roto, se guarda una copia (.corrompido) y se empieza de cero, sin error
export function leerEspacios() {
  const archivo = rutaEspacios();
  let texto; try { texto = fs.readFileSync(archivo, "utf8"); } catch { return vacio(); }
  try { return normalizar(JSON.parse(texto)); }
  catch { try { if (!fs.existsSync(archivo + ".corrompido")) fs.copyFileSync(archivo, archivo + ".corrompido"); } catch {} return vacio(); }
}
function guardarEspacios(e) {
  const archivo = rutaEspacios();
  fs.mkdirSync(path.dirname(archivo), { recursive: true, mode: 0o700 });
  const tmp = `${archivo}.tmp-${process.pid}-${Date.now()}`;
  fs.writeFileSync(tmp, JSON.stringify(e, null, 1), { mode: 0o600 });
  fs.renameSync(tmp, archivo);
  try { fs.chmodSync(archivo, 0o600); } catch {}
}

// ---- carpetas: solo las vinculadas que siguen existiendo ----
function carpetaViva(p) { try { return !!p?.ruta && fs.statSync(p.ruta).isDirectory(); } catch { return false; } }
const vivos = (ids, proyectos) => ids.filter(id => Object.hasOwn(proyectos, id) && carpetaViva(proyectos[id]));
const detalle = (id, proyectos) => ({ id, nombre: proyectos[id].nombre, ruta: proyectos[id].ruta, existe: true });
// lo que ve la página: cada carpeta con { id, nombre, ruta, existe }; lo que se quedó vacío desaparece
export function vistaEspacios(e, proyectos) {
  const expandir = ids => vivos(ids, proyectos).map(id => detalle(id, proyectos));
  return {
    actual: { nombre: e.actual.nombre, proyectos: expandir(e.actual.proyectos) },
    recientes: e.recientes.map(r => ({ ...r, proyectos: expandir(r.proyectos) })).filter(r => r.proyectos.length).slice(0, MAX_RECIENTES),
    guardados: e.guardados.map(g => ({ ...g, proyectos: expandir(g.proyectos) })).filter(g => g.proyectos.length),
  };
}

// ---- acciones (POST /pc/espacios) ----
const claveConjunto = ids => [...ids].sort().join(",");
function registrarReciente(e, entrada) {
  const clave = claveConjunto(entrada.proyectos);
  e.recientes = [entrada, ...e.recientes.filter(r => claveConjunto(r.proyectos) !== clave || (r.nombre || null) !== (entrada.nombre || null))]
    .slice(0, MAX_RECIENTES);
}
export function accionEspacios(c, proyectos) {
  const e = leerEspacios();
  // los ids que ya no existen se limpian al escribir (en la lectura solo se ocultan)
  e.actual.proyectos = vivos(e.actual.proyectos, proyectos);
  switch (c?.accion) {
    case "abrir": {
      const ids = vivos(listaIds(c.proyectos), proyectos).slice(0, MAX_PROYECTOS_ESPACIO);
      if (!ids.length) throw error("datos", 400, "proyectos");
      const nombre = nombreValido(c.nombre);
      e.actual = { nombre, proyectos: ids };
      registrarReciente(e, { tipo: nombre || ids.length > 1 ? "espacio" : "carpeta", nombre, proyectos: ids, usado: Date.now() });
      break;
    }
    case "agregar": {
      const id = typeof c.proyecto === "string" ? c.proyecto : null;
      if (!id || !vivos([id], proyectos).length) throw error("proyecto", 404);
      if (!e.actual.proyectos.includes(id)) {
        if (e.actual.proyectos.length >= MAX_PROYECTOS_ESPACIO) throw error("datos", 400, "limite");
        e.actual.proyectos.push(id);
      }
      break;
    }
    case "quitar": {   // solo lo saca del espacio; nada del disco se toca
      e.actual.proyectos = e.actual.proyectos.filter(id => id !== c.proyecto);
      if (!e.actual.proyectos.length) e.actual.nombre = null;
      break;
    }
    case "guardar": {
      const nombre = nombreValido(c.nombre);
      if (!nombre) throw error("datos", 400, "nombre");
      if (!e.actual.proyectos.length) throw error("datos", 400, "vacio");
      const otros = e.guardados.filter(g => g.nombre !== nombre);
      if (otros.length >= MAX_GUARDADOS) throw error("datos", 400, "limite");
      e.guardados = [...otros, { nombre, proyectos: [...e.actual.proyectos] }].sort((a, b) => a.nombre.localeCompare(b.nombre));
      e.actual.nombre = nombre;
      break;
    }
    case "borrar": {
      const nombre = nombreValido(c.nombre);
      if (!nombre) throw error("datos", 400, "nombre");
      e.guardados = e.guardados.filter(g => g.nombre !== nombre);
      if (e.actual.nombre === nombre) e.actual.nombre = null;
      break;
    }
    default: throw error("datos", 400, "accion");
  }
  guardarEspacios(e);
  return vistaEspacios(e, proyectos);
}

// ---- búsqueda en varias carpetas (GET /pc/buscar) ----
// Texto literal (sin expresiones regulares), por nombre de archivo y por contenido. Mismas carpetas ignoradas que el árbol.
const MAX_RESULTADOS = 500, MAX_ARCHIVO = 2_000_000, MAX_ARCHIVOS = 20_000, MAX_LINEA = 300, TIEMPO_MAX = 8000;
export function buscarEnProyectos(lista, q, { mayusculas = false } = {}) {
  const aguja = mayusculas ? q : q.toLowerCase(), comparar = t => (mayusculas ? t : t.toLowerCase());
  const archivos = [], coincidencias = [], limite = Date.now() + TIEMPO_MAX;
  let truncado = false, vistos = 0;
  for (const { id, nombre, ruta } of lista) {
    let raiz; try { raiz = fs.realpathSync(ruta); } catch { continue; }
    const pila = [""];
    while (pila.length && !truncado) {
      const rel = pila.pop();
      let entradas; try { entradas = fs.readdirSync(path.join(raiz, rel), { withFileTypes: true }); } catch { continue; }
      for (const ent of entradas) {
        const r = rel ? rel + "/" + ent.name : ent.name;
        if (IGNORAR.test(r)) continue;
        // Bloco 4 (SEC-14): la búsqueda no entra en archivos sensibles (.env, claves…) ni devuelve sus líneas
        if (esSensible(r)) continue;
        if (ent.isDirectory()) { pila.push(r); continue; }
        if (!ent.isFile()) continue;   // enlaces simbólicos fuera: podrían apuntar fuera de la carpeta
        if (++vistos > MAX_ARCHIVOS || Date.now() > limite) { truncado = true; break; }
        const origen = { proyecto: id, nombreProyecto: nombre };
        if (comparar(ent.name).includes(aguja)) archivos.push({ ...origen, ruta: r });
        if (EXT_BINARIAS.test(r)) continue;
        let buf; try { const abs = path.join(raiz, r); if (fs.statSync(abs).size > MAX_ARCHIVO) continue; buf = fs.readFileSync(abs); } catch { continue; }
        if (buf.subarray(0, 8000).includes(0)) continue;
        const lineas = buf.toString("utf8").split("\n");
        for (let i = 0; i < lineas.length; i++) {
          const col = comparar(lineas[i]).indexOf(aguja);
          if (col === -1) continue;
          if (coincidencias.length >= MAX_RESULTADOS) { truncado = true; break; }
          // una línea que parece llevar una clave se devuelve tapada: se sabe dónde está, no su valor
          const texto = tipoSecreto(lineas[i]) ? "••• (linha com possível segredo)" : lineas[i].replace(/\r$/, "").slice(0, MAX_LINEA);
          coincidencias.push({ ...origen, ruta: r, linea: i + 1, columna: col + 1, texto });
        }
        if (truncado) break;
      }
    }
  }
  const orden = (a, b) => a.nombreProyecto.localeCompare(b.nombreProyecto) || a.ruta.localeCompare(b.ruta) || (a.linea || 0) - (b.linea || 0);
  return { archivos: archivos.sort(orden).slice(0, MAX_RESULTADOS), coincidencias: coincidencias.sort(orden), truncado };
}

// ---- rama actual de varias carpetas a la vez (GET /pc/git/ramas) ----
async function ramaDe(ruta) {
  const r = await ejecutarGit(ruta, ["rev-parse", "--abbrev-ref", "HEAD"], { timeout: 5000 });
  if (r.codigo === 0) {
    const rama = r.stdout.trim();
    if (rama && rama !== "HEAD") return rama;
    const corto = await ejecutarGit(ruta, ["rev-parse", "--short", "HEAD"], { timeout: 5000 });
    return corto.codigo === 0 ? `(${corto.stdout.trim()})` : null;   // HEAD suelto: el commit entre paréntesis
  }
  // repositorio sin commits todavía: la rama existe solo en HEAD
  const s = await ejecutarGit(ruta, ["symbolic-ref", "--short", "HEAD"], { timeout: 5000 });
  return s.codigo === 0 ? s.stdout.trim() || null : null;
}

// ids de ?proyectos=a,b (o ?proyecto=a, el parámetro de siempre)
const idsDeUrl = url => listaIds([...String(url.searchParams.get("proyectos") || "").split(","), url.searchParams.get("proyecto") || ""].map(s => s.trim()));

// ---- rutas: /pc/espacios, /pc/buscar, /pc/git/ramas ----
export async function atenderEspacios({ req, ruta, url, responder, leerCuerpo, proyectos }) {
  if (ruta === "/pc/espacios") {
    if (req.method === "GET") return responder(200, vistaEspacios(leerEspacios(), proyectos())), true;
    if (req.method === "POST") return responder(200, accionEspacios(await leerCuerpo(req), proyectos())), true;
    return false;
  }
  if (req.method === "GET" && ruta === "/pc/buscar") {
    const q = String(url.searchParams.get("q") || "");
    if (!q.trim() || q.length > 200) throw error("datos", 400, "q");
    const todos = proyectos(), ids = idsDeUrl(url);
    if (!ids.length) throw error("datos", 400, "proyectos");
    const lista = vivos(ids, todos).map(id => detalle(id, todos));
    if (!lista.length) throw error("proyecto", 404);
    return responder(200, { proyectos: lista, ...buscarEnProyectos(lista, q, { mayusculas: url.searchParams.get("mayusculas") === "1" }) }), true;
  }
  if (req.method === "GET" && ruta === "/pc/git/ramas") {
    const todos = proyectos(), ids = vivos(idsDeUrl(url), todos);
    const ramas = await Promise.all(ids.map(async id => ({ id, nombre: todos[id].nombre, rama: await ramaDe(todos[id].ruta) })));
    return responder(200, { ramas }), true;
  }
  return false;
}
