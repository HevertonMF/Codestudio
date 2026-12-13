// Utilidad compartida (no es una prueba): saca de web/index.html el código real de la carga de archivos del PC
// del Editor (de prepararArchivoPcIde hasta antes de quitarRutaPcIde: leerArchivoPcIde, la carga en masa, los lotes…)
// y lo corre en un contexto de node:vm, con lo demás de la pantalla imitado. Las pruebas y pruebas/medir_editor.mjs
// le pasan pedir(ruta, datos), que hace de solicitarPuenteIde contra un puente de verdad o falso.
import fs from "node:fs";
import vm from "node:vm";

const INDEX = new URL("../web/index.html", import.meta.url);

// html: otra versión de la pantalla (p. ej. la de un commit anterior, para medir antes y después)
export function codigoCargaPc(html = fs.readFileSync(INDEX, "utf8")) {
  html = html.replace(/\r\n/g, "\n");
  const inicio = html.indexOf("      function prepararArchivoPcIde(");
  const fin = html.indexOf("      function quitarRutaPcIde(");
  if (inicio < 0 || fin < inicio) throw new Error("no se encontró el código de la carga del PC en web/index.html");
  return html.slice(inicio, fin);
}

// pedir(ruta, datos) -> respuesta JSON; si falla, lanza un Error con message = código (y rutaAusente como la pantalla)
// requestIdleCallback: opcional, como el del navegador (sin él, la pantalla espera 30 ms)
export function cargarEditorPc({ pedir, requestIdleCallback, html } = {}) {
  const contexto = {
    console, performance, setTimeout, clearTimeout, Promise, Map, Set, WeakMap, Object, Array, Math, Error,
    LIMITE_TEXTO_PC: 2_000_000, lecturasPcIde: new WeakMap(),
    LENGUAJE_POR_EXT: {}, MIME_POR_EXT: {}, ext: ruta => (ruta.match(/\.([^.\/]+)$/)?.[1] || "").toLowerCase(),
    PYTHON_IDE: () => false, esDapPcIde: () => false, cargarPuntosIde() {},
    espacioPcVivo: est => !est.cerrado, espacioPcVisible: () => false,
    pintarPestanasIde() {}, mostrarArchivoIde() {}, pintarDivisionIde() {}, estadoIde() {}, pintarBusquedaContenidoIde() {},
    mensajePuenteIde: e => "error: " + e.message, t: (texto, v = {}) => texto.replace(/\{(\w+)\}/g, (_, k) => v[k]),
    $: () => ({ textContent: "" }),
    solicitarPuenteIde: (ruta, { datos } = {}) => pedir(ruta, datos),
  };
  contexto.discoPcIde = (est, accion, datos) => pedir("/fs/" + accion, { proyecto: est.ej.pc.id, ...datos });
  if (requestIdleCallback) contexto.requestIdleCallback = requestIdleCallback;
  vm.createContext(contexto);
  return vm.runInContext(codigoCargaPc(html) + "\n;({ prepararArchivoPcIde, leerArchivoPcIde, cargarTextosPcIde, cargarBinariosPcIde," +
    " lecturasInteractivasPcIde: typeof lecturasInteractivasPcIde === \"undefined\" ? null : lecturasInteractivasPcIde })", contexto);
}

// un espacio del Editor como el de la pantalla, a partir de la respuesta de /pc/fs/arbol
export function espacioPc(editor, id, arbol, { activo = null } = {}) {
  return {
    ej: { pc: { id }, archivo_principal: "" }, archivos: arbol.archivos.map(editor.prepararArchivoPcIde),
    sucios: new Set(), docs: new Map(), pc: { conflictos: new Set(), carpetas: new Set(arbol.carpetas) },
    activo, derecha: null, abiertos: activo ? [activo] : [], panel: "", filtro: "",
  };
}
