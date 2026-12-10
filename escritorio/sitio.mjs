// Qué sitio abre el programa. CODESTUDIO_URL existe para desarrollo, pero cualquiera que abra el programa puede
// ponerla: el sitio elegido recibe el token de la puente, la captura de pantalla y todas las IPC (R7-12).
// Solo se acepta https: y, con CODESTUDIO_PRUEBA=1, http://127.0.0.1 o http://localhost. Lo demás (file:, data:,
// http de otro host, texto que no es una URL) se ignora: se abre el sitio de siempre y queda en el registro.
export const SITIO_PREDETERMINADO = "https://treino-entrevista.hmfapps.workers.dev";

export function elegirSitio(valor, { prueba = false, registrar = console.log } = {}) {
  if (!valor) return SITIO_PREDETERMINADO;
  let u = null; try { u = new URL(String(valor)); } catch {}
  const local = u && u.protocol === "http:" && (u.hostname === "127.0.0.1" || u.hostname === "localhost");
  if (u && !u.username && !u.password && (u.protocol === "https:" || (prueba && local))) {
    registrar(`CODESTUDIO_URL: abriendo ${u.origin} en vez del sitio de siempre`);
    return u.href;
  }
  registrar(`CODESTUDIO_URL rechazada (solo https:${prueba ? " o http://127.0.0.1 / http://localhost" : ""}); se abre ${SITIO_PREDETERMINADO}`);
  return SITIO_PREDETERMINADO;
}
