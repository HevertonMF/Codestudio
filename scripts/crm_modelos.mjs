// CRM leva 2 — datos de la asesoría y modelos de contrato/cartas con marcadores {{…}}.
// Lo usa scripts/crm_local.mjs (que le pasa el «núcleo»: banco, cifrado, validación, historial).
//
// Datos de la asesoría: en «meta», cifrados (clave «asesoria_c»). Modelos: tabla «modelos», todo cifrado por campo
// (nombre, idioma, tipo y cuerpo; AAD «modelos:campo:id»). En claro solo el id y las fechas técnicas.
// El HTML que se genera (contratos, facturas) es SIEMPRE escapado: el texto del modelo y los datos del cliente nunca
// entran como HTML; no hay scripts y la página lleva una CSP que no deja cargar nada (solo estilos en línea).

// ---- HTML imprimible (también lo usan las facturas) ----
export const CSP = `<meta http-equiv="Content-Security-Policy" content="default-src 'none'; style-src 'unsafe-inline'">`;
const ESCAPES = { "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" };
export const escaparHtml = t => String(t ?? "").replace(/[&<>"']/g, c => ESCAPES[c]);
export const ESTILO_A4 = `
@page { size: A4; margin: 18mm 18mm 20mm; }
* { box-sizing: border-box; }
html { background: #fff; }
body { font: 10.5pt/1.55 Georgia, "Times New Roman", serif; color: #161616; margin: 0 auto; max-width: 174mm; }
@media screen { body { padding: 16mm 0; } }
h1 { font-size: 15pt; margin: 0 0 6mm; letter-spacing: .01em; }
p { margin: 0 0 3.2mm; text-align: justify; hyphens: auto; white-space: pre-wrap; }
.falta { background: #fff2b3; padding: 0 1mm; }
table { border-collapse: collapse; width: 100%; }
`;
export function paginaHtml({ titulo, idioma = "es", cuerpo, estilo = "" }) {
  return `<!doctype html>
<html lang="${idioma === "pt" ? "pt" : "es"}"><head><meta charset="utf-8">
${CSP}
<meta name="referrer" content="no-referrer">
<title>${escaparHtml(titulo)}</title>
<style>${ESTILO_A4}${estilo}</style>
</head><body>
${cuerpo}
</body></html>
`;
}
// importes en céntimos -> «1.200,00 €» (a mano: es-ES no agrupa los números de 4 cifras)
export function euros(centimos) {
  const n = Math.round(Number(centimos) || 0), a = Math.abs(n);
  const entero = String(Math.floor(a / 100)).replace(/\B(?=(\d{3})+(?!\d))/g, ".");
  return `${n < 0 ? "-" : ""}${entero},${String(a % 100).padStart(2, "0")} €`;
}
export const fechaCorta = f => (f ? `${f.slice(8, 10)}/${f.slice(5, 7)}/${f.slice(0, 4)}` : "");
const MESES = {
  es: ["enero", "febrero", "marzo", "abril", "mayo", "junio", "julio", "agosto", "septiembre", "octubre", "noviembre", "diciembre"],
  pt: ["janeiro", "fevereiro", "março", "abril", "maio", "junho", "julho", "agosto", "setembro", "outubro", "novembro", "dezembro"],
};
export const fechaLarga = (f, idioma = "es") => `${Number(f.slice(8, 10))} de ${MESES[idioma === "pt" ? "pt" : "es"][Number(f.slice(5, 7)) - 1]} de ${f.slice(0, 4)}`;
// texto plano (ya escapado) -> párrafos: línea en blanco = párrafo nuevo, salto simple = <br>; los espacios se respetan (firmas en columnas)
const parrafos = html => html.split(/\n[ \t]*\n+/).map(p => p.trim()).filter(Boolean).map(p => `<p>${p.replace(/\n/g, "<br>")}</p>`).join("\n");
const slug = t => String(t).normalize("NFD").replace(/[̀-ͯ]/g, "").toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/^-|-$/g, "").slice(0, 40) || "documento";

// ---- datos de la asesoría ----
export const ASESORIA_VACIA = { nombre: "", nif: "", direccion: "", ciudad: "", email: "", telefono: "", iban: "", colegiado: "",
  serieFactura: "A", ivaPorDefecto: 21, irpfPorDefecto: 0, pieFactura: "" };
function ibanValido(iban) {   // ISO 13616: mueve los 4 primeros al final, letras -> números, módulo 97 = 1
  if (!/^[A-Z]{2}\d{2}[A-Z0-9]{10,30}$/.test(iban)) return false;
  let r = 0;
  for (const c of iban.slice(4) + iban.slice(0, 4)) for (const d of /\d/.test(c) ? c : String(c.charCodeAt(0) - 55)) r = (r * 10 + Number(d)) % 97;
  return r === 1;
}

// ---- modelos ----
const TIPOS_MODELO = ["contrato", "carta", "otro"], IDIOMAS = ["es", "pt"];
const MAX_CUERPO_MODELO = 100_000;
export const VARIABLES = [
  ["cliente.nombre", "Nombre del cliente"], ["cliente.apellidos", "Apellidos del cliente"],
  ["cliente.documento", "Número del documento (pasaporte, NIE o DNI)"], ["cliente.tipoDocumento", "Tipo de documento (pasaporte, NIE, DNI…)"],
  ["cliente.nacionalidad", "Nacionalidad"], ["cliente.direccion", "Dirección"], ["cliente.email", "Correo electrónico"], ["cliente.telefono", "Teléfono"],
  ["proceso.tipo", "Tipo de proceso (p. ej. arraigo social)"], ["proceso.expediente", "Número de expediente"], ["proceso.oficina", "Oficina"],
  ["proceso.honorarios", "Honorarios, con formato «1.200,00 €»"],
  ["asesoria.nombre", "Nombre de la asesoría"], ["asesoria.nif", "NIF de la asesoría"], ["asesoria.direccion", "Dirección de la asesoría"],
  ["asesoria.ciudad", "Ciudad de la asesoría"], ["asesoria.email", "Correo de la asesoría"], ["asesoria.telefono", "Teléfono de la asesoría"],
  ["asesoria.iban", "IBAN para los pagos"], ["asesoria.colegiado", "Número de colegiado"],
  ["fecha.hoy", "Fecha de hoy (DD/MM/AAAA)"], ["fecha.hoyLarga", "Fecha de hoy por extenso («10 de diciembre de 2026»)"],
].map(([clave, descripcion]) => ({ clave, descripcion }));
const MARCADOR = /(\{\{\s*[A-Za-z][\w.]{0,60}\s*\}\})/;

const MODELO_INICIAL = {
  nombre: "Contrato de prestación de servicios", idioma: "es", tipo: "contrato",
  cuerpo: `CONTRATO DE PRESTACIÓN DE SERVICIOS PROFESIONALES

En {{asesoria.ciudad}}, a {{fecha.hoyLarga}}.

REUNIDOS

De una parte, {{asesoria.nombre}}, con NIF {{asesoria.nif}} y domicilio en {{asesoria.direccion}}, {{asesoria.ciudad}} (en adelante, «la asesoría»).

De otra parte, D./D.ª {{cliente.nombre}} {{cliente.apellidos}}, de nacionalidad {{cliente.nacionalidad}}, con {{cliente.tipoDocumento}} n.º {{cliente.documento}} y domicilio en {{cliente.direccion}} (en adelante, «el cliente»).

Ambas partes se reconocen capacidad para contratar y

ACUERDAN

PRIMERA. Objeto. La asesoría prestará al cliente el asesoramiento y la gestión del procedimiento de {{proceso.tipo}} ante {{proceso.oficina}}, incluida la preparación de la solicitud, la revisión de la documentación y el seguimiento del expediente {{proceso.expediente}}.

SEGUNDA. Honorarios. El cliente abonará unos honorarios de {{proceso.honorarios}}, impuestos aplicables aparte, en la forma acordada. Las tasas administrativas, traducciones, legalizaciones y demás gastos de terceros no están incluidos.

TERCERA. Obligaciones del cliente. El cliente aportará documentación veraz y completa en los plazos indicados y comunicará cualquier cambio en su situación.

CUARTA. Resultado. La asesoría se obliga a poner los medios profesionales adecuados; la resolución corresponde a la Administración y no se garantiza un resultado concreto.

QUINTA. Protección de datos. Los datos personales del cliente se tratarán solo para la gestión de este encargo, conforme al Reglamento (UE) 2016/679 y a la Ley Orgánica 3/2018. El cliente puede ejercer sus derechos de acceso, rectificación, supresión y portabilidad dirigiéndose a {{asesoria.email}}.

SEXTA. Duración. El contrato estará vigente hasta la resolución del procedimiento o hasta que cualquiera de las partes lo resuelva por escrito.

Y en prueba de conformidad, firman el presente contrato por duplicado.


La asesoría                                        El cliente
{{asesoria.nombre}}                                {{cliente.nombre}} {{cliente.apellidos}}
`,
};

export function crearModelos(n) {
  const q = sql => n.db().prepare(sql);

  function leerAsesoria() {
    const guardada = n.leerMetaCifrada("asesoria_c") ?? {};
    const r = { ...ASESORIA_VACIA };
    for (const k of Object.keys(ASESORIA_VACIA)) if (Object.hasOwn(guardada, k)) r[k] = guardada[k];
    return r;
  }
  function guardarAsesoria(a) {
    if (!a || typeof a !== "object" || Array.isArray(a)) throw n.fallo("datos", 400, { campo: "asesoria" });
    const email = n.texto(a.email, "email", 254);
    if (email && !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) throw n.fallo("datos", 400, { campo: "email" });
    const iban = n.texto(a.iban, "iban", 50).replace(/\s+/g, "").toUpperCase();
    if (iban && !ibanValido(iban)) throw n.fallo("datos", 400, { campo: "iban" });
    const serie = n.texto(a.serieFactura || "A", "serieFactura", 5).toUpperCase();
    // la serie «R» es la de las rectificativas
    if (!/^[A-Z0-9]{1,5}$/.test(serie) || serie === "R") throw n.fallo("datos", 400, { campo: "serieFactura" });
    const telefono = n.texto(a.telefono, "telefono", 40);
    if (telefono && !/^[+\d][\d\s().-]{3,39}$/.test(telefono)) throw n.fallo("datos", 400, { campo: "telefono" });
    const v = {
      nombre: n.texto(a.nombre, "nombre", 200), nif: n.texto(a.nif, "nif", 20).toUpperCase().replace(/[\s-]/g, ""),
      direccion: n.texto(a.direccion, "direccion", 400), ciudad: n.texto(a.ciudad, "ciudad", 120), email, telefono,
      iban: iban.replace(/(.{4})(?=.)/g, "$1 "), colegiado: n.texto(a.colegiado, "colegiado", 60), serieFactura: serie,
      ivaPorDefecto: n.porcentaje(a.ivaPorDefecto ?? 21, "ivaPorDefecto"), irpfPorDefecto: n.porcentaje(a.irpfPorDefecto ?? 0, "irpfPorDefecto"),
      pieFactura: n.texto(a.pieFactura, "pieFactura", 2000),
    };
    if (v.nif && !/^[A-Z0-9]{8,15}$/.test(v.nif)) throw n.fallo("datos", 400, { campo: "nif" });
    n.transaccion(() => {
      n.ponerMetaCifrada("asesoria_c", v);
      n.anotar(null, "asesoria", "datos", "guardar");
    });
    return { asesoria: leerAsesoria() };
  }

  // ---- modelos ----
  function filaAModelo(f, conCuerpo = false) {
    const d = c => n.descifrar("modelos", c, f.id, f[`${c}_c`]);
    const m = { id: f.id, nombre: d("nombre") ?? "", idioma: d("idioma") ?? "es", tipo: d("tipo") ?? "otro", actualizado: f.actualizado };
    if (conCuerpo) m.cuerpo = d("cuerpo") ?? "";
    return m;
  }
  function escribirModelo(mid, v, nuevo) {
    const t = n.ahora(), cols = ["nombre", "idioma", "tipo", "cuerpo"], valores = cols.map(k => n.cifrar("modelos", k, mid, v[k]));
    if (nuevo) q(`INSERT INTO modelos (id, ${cols.map(k => `${k}_c`).join(", ")}, creado, actualizado) VALUES (?, ?, ?, ?, ?, ?, ?)`).run(mid, ...valores, t, t);
    else q(`UPDATE modelos SET ${cols.map(k => `${k}_c = ?`).join(", ")}, actualizado = ? WHERE id = ?`).run(...valores, t, mid);
  }
  // el modelo de partida se crea una sola vez (si la persona lo borra, no vuelve)
  function asegurarInicial() {
    if (n.leerMeta("modelos_iniciados")) return;
    n.transaccion(() => {
      if (n.leerMeta("modelos_iniciados")) return;
      escribirModelo(n.nuevoId(), MODELO_INICIAL, true);
      n.ponerMeta("modelos_iniciados", 1);
    });
  }
  function listarModelos() {
    n.usarLlave();
    asegurarInicial();
    const modelos = q("SELECT * FROM modelos").all().map(f => filaAModelo(f));
    return { modelos: modelos.sort((a, b) => a.nombre.localeCompare(b.nombre, "es") || a.id.localeCompare(b.id)) };
  }
  function filaModelo(mid) {
    const f = q("SELECT * FROM modelos WHERE id = ?").get(n.id(mid, "id"));
    if (!f) throw n.fallo("no_existe", 404);
    return f;
  }
  const obtenerModelo = mid => ({ modelo: filaAModelo(filaModelo(mid), true) });
  function guardarModelo(m) {
    if (!m || typeof m !== "object" || Array.isArray(m)) throw n.fallo("datos", 400, { campo: "modelo" });
    const mid = m.id == null || m.id === "" ? null : n.id(m.id);
    if (typeof m.cuerpo !== "string" || m.cuerpo.length > MAX_CUERPO_MODELO) throw n.fallo("datos", 400, { campo: "cuerpo" });
    const v = { nombre: n.texto(m.nombre, "nombre", 200, { requerido: true }), idioma: n.enumerado(m.idioma ?? "es", "idioma", IDIOMAS),
      tipo: n.enumerado(m.tipo ?? "contrato", "tipo", TIPOS_MODELO), cuerpo: m.cuerpo.replace(/\r\n?/g, "\n") };
    return n.transaccion(() => {
      if (mid && !q("SELECT id FROM modelos WHERE id = ?").get(mid)) throw n.fallo("no_existe", 404);
      const nid = mid || n.nuevoId();
      escribirModelo(nid, v, !mid);
      n.anotar(null, "modelo", nid, mid ? "actualizar" : "crear");
      return obtenerModelo(nid);
    });
  }
  function borrarModelo(mid, confirmado) {
    n.id(mid);
    if (confirmado !== true) throw n.fallo("confirmar", 428);
    return n.transaccion(() => {
      filaModelo(mid);
      q("DELETE FROM modelos WHERE id = ?").run(mid);
      n.anotar(null, "modelo", mid, "borrar");
      return { ok: true };
    });
  }

  // valores de los marcadores para un proceso (texto plano; se escapa al montar el HTML)
  function valoresPara(procesoId, idioma) {
    const cid = n.exigirProceso(procesoId);
    const { cliente } = n.obtenerCliente(cid), proceso = n.obtenerProceso(procesoId), as = leerAsesoria(), hoy = n.horaLocal().slice(0, 10);
    const v = {
      "cliente.nombre": cliente.nombre, "cliente.apellidos": cliente.apellidos, "cliente.documento": cliente.documento?.numero ?? "",
      "cliente.tipoDocumento": cliente.documento?.tipo ?? "", "cliente.nacionalidad": cliente.nacionalidad, "cliente.direccion": cliente.direccion,
      "cliente.email": cliente.email, "cliente.telefono": cliente.telefono,
      "proceso.tipo": proceso.tipo, "proceso.expediente": proceso.expediente, "proceso.oficina": proceso.oficina,
      "proceso.honorarios": proceso.honorarios ? euros(proceso.honorarios) : "",
      "fecha.hoy": fechaCorta(hoy), "fecha.hoyLarga": fechaLarga(hoy, idioma),
    };
    for (const k of ["nombre", "nif", "direccion", "ciudad", "email", "telefono", "iban", "colegiado"]) v[`asesoria.${k}`] = as[k];
    return { valores: v, proceso, cliente, hoy };
  }
  // cuerpo con marcadores -> HTML: el texto se escapa por trozos; un marcador sin valor (o desconocido) queda «______»
  function montar(modelo, valores) {
    const faltan = new Set();
    const html = modelo.cuerpo.split(MARCADOR).map((trozo, i) => {
      if (i % 2 === 0) return escaparHtml(trozo);
      const clave = trozo.slice(2, -2).trim(), valor = Object.hasOwn(valores, clave) ? String(valores[clave] ?? "").trim() : "";
      if (!valor) { faltan.add(clave); return `<span class="falta">______</span>`; }
      return escaparHtml(valor);
    }).join("");
    return { html: paginaHtml({ titulo: modelo.nombre, idioma: modelo.idioma, cuerpo: `<main>\n${parrafos(html)}\n</main>` }), faltan: [...faltan] };
  }
  function vistaPrevia(c) {
    const modelo = obtenerModelo(c.modeloId).modelo;
    return montar(modelo, valoresPara(n.id(c.procesoId, "procesoId"), modelo.idioma).valores);
  }
  function generar(c) {
    const modelo = obtenerModelo(c.modeloId).modelo, procesoId = n.id(c.procesoId, "procesoId");
    const { valores, proceso, hoy } = valoresPara(procesoId, modelo.idioma);
    const { html, faltan } = montar(modelo, valores);
    const nombre = `${modelo.tipo}-${slug(proceso.tipo)}-${hoy}.html`;
    const { documento } = n.guardarDocumentoInterno(procesoId, nombre, "text/html", Buffer.from(html, "utf8"), { accion: "generar" });
    return { documento, faltan };
  }

  return {
    leerAsesoria,
    acciones: {
      asesoria: { obtener: () => (n.usarLlave(), { asesoria: leerAsesoria() }), guardar: c => guardarAsesoria(c.asesoria) },
      modelos: {
        listar: () => listarModelos(), obtener: c => obtenerModelo(c.id), guardar: c => guardarModelo(c.modelo),
        borrar: c => borrarModelo(c.id, c.confirmado), variables: () => ({ variables: VARIABLES }),
        generar: c => generar(c), vistaPrevia: c => vistaPrevia(c),
      },
    },
  };
}
