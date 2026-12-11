// «Modo anotação» (escritorio/principal.mjs, IPC codestudio:capturarArea): valida el rect que pide la página y lo pasa
// de píxeles CSS de la ventana a los DIP de capturePage, recortado a la ventana. Sin Electron: se prueba con node --test.
export const MAX_AREA = 4000, MAX_PNG_DATA_URL = 6 * 1024 * 1024;
export function rectArea(rect, zoom, ventana) {
  if (!rect || typeof rect !== "object" || !["x", "y", "width", "height"].every(k => typeof rect[k] === "number" && Number.isFinite(rect[k]))) return null;
  if (rect.width < 1 || rect.height < 1 || rect.width > MAX_AREA || rect.height > MAX_AREA) return null;
  const z = Number.isFinite(zoom) && zoom > 0 ? zoom : 1;
  const x0 = Math.max(0, Math.floor(rect.x * z)), y0 = Math.max(0, Math.floor(rect.y * z));
  const x1 = Math.min(ventana.width, Math.ceil((rect.x + rect.width) * z)), y1 = Math.min(ventana.height, Math.ceil((rect.y + rect.height) * z));
  return x1 - x0 >= 1 && y1 - y0 >= 1 ? { x: x0, y: y0, width: x1 - x0, height: y1 - y0 } : null;   // fuera de la ventana: null
}
