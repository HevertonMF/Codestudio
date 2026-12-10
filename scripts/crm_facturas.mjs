// CRM leva 2 — facturas con las reglas españolas (Reglamento de facturación, RD 1619/2012):
//   · numeración correlativa SIN HUECOS por serie y año (A-2026-0001…), asignada solo al emitir;
//   · la fecha de una factura nunca es anterior a la última emitida de la misma serie (409 «fecha_anterior»);
//   · emitir congela los datos del cliente y de la asesoría tal como estaban (la factura ya no cambia si cambia la ficha);
//   · una factura emitida o pagada no se edita ni se borra: se anula con una RECTIFICATIVA (serie «R», importes negativos,
//     «rectificaA» apunta a la original), que ya nace emitida; la original queda «anulada»;
//   · al anular una factura PAGADA se registra a la vez un reembolso (pago negativo del mismo total, «Reembolso factura <código>»,
//     fecha de hoy): en «pagos» si el cobro está allí (factura con proceso), si no dentro de la propia factura. Con
//     «reembolso:false» (el dinero se queda, p. ej. compensación) no se registra;
//   · las líneas admiten precios negativos (descuentos), pero solo se emite con total > 0 (400 «total_invalido»);
//   · solo los borradores se editan y se borran;
//   · retención legal: un cliente con facturas emitidas no se puede borrar (409 «tiene_facturas»): exportar antes
//     (clientes:exportarCliente o informes:exportarCsv) y conservar las facturas el plazo legal.
// Importes en céntimos (enteros). Cada línea: importe = cantidad × precio, redondeado al céntimo; el IVA y la retención IRPF
// se calculan POR LÍNEA (redondeo a la mitad lejos de cero, en BigInt) y se suman; total = base + IVA − IRPF.
// Cifrado: tabla «facturas» con todo en columnas «_c» (AAD «facturas:campo:id»); en claro solo ids (cliente, proceso,
// rectificada), el estado y las fechas técnicas. Numeración, filtros y totales se calculan descifrando en memoria.
import { escaparHtml, euros, fechaCorta, paginaHtml } from "./crm_modelos.mjs";

export const ESTADOS_FACTURA = ["borrador", "emitida", "pagada", "anulada"];
const SERIE_RECTIFICATIVA = "R";
const COLUMNAS = ["serie", "numero", "fecha", "vencimiento", "lineas", "importes", "notas", "congelado", "anulacion", "pago"];
export const codigoFactura = (serie, fecha, numero) => `${serie}-${fecha.slice(0, 4)}-${String(numero).padStart(4, "0")}`;

// a/b redondeado a la mitad lejos de cero (BigInt: cantidad × precio puede pasar de 2^53)
function dividir(a, b) {
  const negativo = (a < 0n) !== (b < 0n), x = a < 0n ? -a : a, y = b < 0n ? -b : b;
  const r = (2n * x + y) / (2n * y);
  return Number(negativo ? -r : r);
}
// lineas: [{concepto, cantidad (hasta 3 decimales), precio (céntimos)}]; porcentajes con hasta 2 decimales
export function calcularImportes(lineas, ivaPct, irpfPct) {
  const pIva = BigInt(Math.round(ivaPct * 100)), pIrpf = BigInt(Math.round(irpfPct * 100));
  let base = 0, iva = 0, irpf = 0;
  for (const l of lineas) {
    const importe = dividir(BigInt(Math.round(l.cantidad * 1000)) * BigInt(l.precio), 1000n);
    base += importe;
    iva += dividir(BigInt(importe) * pIva, 10000n);
    irpf += dividir(BigInt(importe) * pIrpf, 10000n);
  }
  return { base, iva, irpf, total: base + iva - irpf, ivaPct, irpfPct };
}
const importeLinea = l => dividir(BigInt(Math.round(l.cantidad * 1000)) * BigInt(l.precio), 1000n);

export function crearFacturas(n, { leerAsesoria }) {
  const q = sql => n.db().prepare(sql);
  const d = (f, campo) => n.descifrar("facturas", campo, f.id, f[`${campo}_c`]);

  function filaAFactura(f, completo = false) {
    const imp = d(f, "importes") ?? { base: 0, iva: 0, irpf: 0, total: 0, ivaPct: 0, irpfPct: 0 };
    const serie = d(f, "serie"), numero = d(f, "numero"), fecha = d(f, "fecha") ?? "";
    const r = { id: f.id, serie: serie ?? null, numero: numero ?? null, codigo: serie && numero ? codigoFactura(serie, fecha, numero) : null,
      estado: f.estado, clienteId: f.cliente_id, procesoId: f.proceso_id ?? null, fecha, vencimiento: d(f, "vencimiento") ?? null,
      base: imp.base, iva: imp.iva, irpf: imp.irpf, total: imp.total, rectificaA: f.rectifica_a ?? null, creado: f.creado, actualizado: f.actualizado };
    if (completo) {
      const congelado = d(f, "congelado"), anulacion = d(f, "anulacion"), pago = d(f, "pago");
      Object.assign(r, { lineas: d(f, "lineas") ?? [], ivaPct: imp.ivaPct, irpfPct: imp.irpfPct, notas: d(f, "notas") ?? "",
        datosCliente: congelado?.cliente ?? null, datosAsesoria: congelado?.asesoria ?? null,
        motivo: anulacion?.motivo ?? null, rectificativa: anulacion?.rectificativa ?? null, pago: pago ?? null,
        reembolso: anulacion?.reembolso ?? null });
    }
    return r;
  }
  function filaFactura(fid) {
    const f = q("SELECT * FROM facturas WHERE id = ?").get(n.id(fid));
    if (!f) throw n.fallo("no_existe", 404);
    return f;
  }
  const obtener = fid => ({ factura: filaAFactura(filaFactura(fid), true) });
  function todas(completo = false) { n.usarLlave(); return q("SELECT * FROM facturas").all().map(f => filaAFactura(f, completo)); }
  function escribir(fid, valores) {   // valores: {columna: valor en claro} (solo las que cambian)
    const k = Object.keys(valores);
    q(`UPDATE facturas SET ${k.map(c => `${c}_c = ?`).join(", ")}, actualizado = ? WHERE id = ?`)
      .run(...k.map(c => n.cifrar("facturas", c, fid, valores[c])), n.ahora(), fid);
  }

  // ---- validación ----
  function validarLineas(lineas) {
    if (!Array.isArray(lineas) || !lineas.length || lineas.length > 100) throw n.fallo("datos", 400, { campo: "lineas" });
    return lineas.map((l, i) => {
      if (!l || typeof l !== "object" || Array.isArray(l)) throw n.fallo("datos", 400, { campo: `lineas.${i}` });
      const cantidad = l.cantidad ?? 1;
      if (typeof cantidad !== "number" || !Number.isFinite(cantidad) || cantidad === 0 || Math.abs(cantidad) > 100_000
        || Math.abs(Math.round(cantidad * 1000) - cantidad * 1000) > 1e-6) throw n.fallo("datos", 400, { campo: `lineas.${i}.cantidad` });
      return { concepto: n.texto(l.concepto, `lineas.${i}.concepto`, 500, { requerido: true }), cantidad,
        precio: n.entero(l.precio, `lineas.${i}.precio`, { min: -1e9, max: 1e9 }) };
    });
  }

  // ---- numeración ----
  function emitidasDeSerie(serie) {
    return q("SELECT * FROM facturas WHERE estado <> 'borrador'").all()
      .map(f => ({ serie: d(f, "serie"), numero: d(f, "numero"), fecha: d(f, "fecha") })).filter(x => x.serie === serie);
  }
  // siguiente número de la serie en el año de «fecha»; la fecha no puede ser anterior a la última emitida de la serie
  function numerar(serie, fechaFactura) {
    const emitidas = emitidasDeSerie(serie);
    const ultima = emitidas.reduce((m, x) => (x.fecha > m ? x.fecha : m), "");
    if (ultima && fechaFactura < ultima) throw n.fallo("fecha_anterior", 409, { ultima });
    const anio = fechaFactura.slice(0, 4);
    return 1 + emitidas.filter(x => x.fecha.startsWith(anio)).reduce((m, x) => Math.max(m, x.numero), 0);
  }
  function siguienteNumero(serie) {
    n.usarLlave();
    serie = serie == null || serie === "" ? leerAsesoria().serieFactura : n.texto(serie, "serie", 5).toUpperCase();
    if (!/^[A-Z0-9]{1,5}$/.test(serie)) throw n.fallo("datos", 400, { campo: "serie" });
    const hoy = n.horaLocal().slice(0, 10), anio = hoy.slice(0, 4);
    const numero = 1 + emitidasDeSerie(serie).filter(x => x.fecha.startsWith(anio)).reduce((m, x) => Math.max(m, x.numero), 0);
    return { codigo: codigoFactura(serie, hoy, numero) };
  }

  // ---- datos congelados al emitir ----
  function datosCliente(cid) {
    const { cliente: c } = n.obtenerCliente(cid);
    return { nombre: c.nombre, apellidos: c.apellidos, documento: { tipo: c.documento?.tipo ?? "", numero: c.documento?.numero ?? "" },
      direccion: c.direccion, email: c.email };
  }
  function datosAsesoria(as = leerAsesoria()) {
    const { nombre, nif, direccion, ciudad, email, telefono, iban, colegiado, pieFactura } = as;
    return { nombre, nif, direccion, ciudad, email, telefono, iban, colegiado, pieFactura };
  }

  // ---- acciones ----
  function listar(c) {
    n.usarLlave();
    const donde = [], args = [];
    if (c.clienteId) { donde.push("cliente_id = ?"); args.push(n.id(c.clienteId, "clienteId")); }
    if (c.estado) { donde.push("estado = ?"); args.push(n.enumerado(c.estado, "estado", ESTADOS_FACTURA)); }
    const anio = c.anio == null || c.anio === "" ? null : String(n.entero(c.anio, "anio", { min: 2000, max: 2100 }));
    const facturas = q(`SELECT * FROM facturas ${donde.length ? "WHERE " + donde.join(" AND ") : ""}`).all(...args).map(f => filaAFactura(f))
      .filter(f => !anio || f.fecha.startsWith(anio + "-"));
    // las más recientes primero; dentro de la misma fecha, por código
    return { facturas: facturas.sort((a, b) => b.fecha.localeCompare(a.fecha) || (b.codigo ?? "").localeCompare(a.codigo ?? "") || a.id.localeCompare(b.id)) };
  }
  function guardar(e) {
    if (!e || typeof e !== "object" || Array.isArray(e)) throw n.fallo("datos", 400, { campo: "factura" });
    const fid = e.id == null || e.id === "" ? null : n.id(e.id);
    const as = leerAsesoria();
    const v = {
      clienteId: n.id(e.clienteId, "clienteId"), procesoId: e.procesoId == null || e.procesoId === "" ? null : n.id(e.procesoId, "procesoId"),
      fecha: n.fecha(e.fecha, "fecha", { requerido: true }), vencimiento: n.fecha(e.vencimiento, "vencimiento"),
      lineas: validarLineas(e.lineas), ivaPct: n.porcentaje(e.ivaPct ?? as.ivaPorDefecto, "ivaPct"),
      irpfPct: n.porcentaje(e.irpfPct ?? as.irpfPorDefecto, "irpfPct"), notas: n.texto(e.notas, "notas", 2000),
    };
    if (v.vencimiento && v.vencimiento < v.fecha) throw n.fallo("datos", 400, { campo: "vencimiento" });
    return n.transaccion(() => {
      if (!q("SELECT id FROM clientes WHERE id = ?").get(v.clienteId)) throw n.fallo("no_existe", 404, { campo: "clienteId" });
      if (v.procesoId) {
        const p = q("SELECT cliente_id FROM procesos WHERE id = ?").get(v.procesoId);
        if (!p) throw n.fallo("no_existe", 404, { campo: "procesoId" });
        if (p.cliente_id !== v.clienteId) throw n.fallo("datos", 400, { campo: "procesoId" });
      }
      const antes = fid && filaFactura(fid);
      if (antes && antes.estado !== "borrador") throw n.fallo("no_editable", 409);
      const nid = fid || n.nuevoId(), t = n.ahora();
      if (!antes) q("INSERT INTO facturas (id, cliente_id, proceso_id, estado, creado, actualizado) VALUES (?, ?, ?, 'borrador', ?, ?)").run(nid, v.clienteId, v.procesoId, t, t);
      else q("UPDATE facturas SET cliente_id = ?, proceso_id = ? WHERE id = ?").run(v.clienteId, v.procesoId, nid);
      escribir(nid, { fecha: v.fecha, vencimiento: v.vencimiento, lineas: v.lineas, importes: calcularImportes(v.lineas, v.ivaPct, v.irpfPct), notas: v.notas });
      n.anotar(v.clienteId, "factura", nid, antes ? "actualizar" : "crear");
      return obtener(nid);
    });
  }
  function emitir(fid) {
    n.id(fid);
    return n.transaccion(() => {
      const f = filaFactura(fid);
      if (f.estado !== "borrador") throw n.fallo("no_editable", 409);
      // las líneas pueden ser negativas (descuentos), pero una factura de serie normal no se emite con total <= 0:
      // solo las rectificativas (serie R, al anular) son negativas
      const total = d(f, "importes")?.total ?? 0;
      if (!(total > 0)) throw n.fallo("total_invalido", 400, { total });
      const as = leerAsesoria(), cli = datosCliente(f.cliente_id), faltan = [];
      if (!as.nombre) faltan.push("asesoria.nombre");
      if (!as.nif) faltan.push("asesoria.nif");
      if (!cli.documento.numero) faltan.push("cliente.documento");
      if (faltan.length) throw n.fallo("faltan", 400, { faltan });
      const fecha = d(f, "fecha"), numero = numerar(as.serieFactura, fecha);
      escribir(fid, { serie: as.serieFactura, numero, congelado: { cliente: cli, asesoria: datosAsesoria(as) } });
      q("UPDATE facturas SET estado = 'emitida' WHERE id = ?").run(fid);
      n.anotar(f.cliente_id, "factura", fid, "emitir", { detalle: codigoFactura(as.serieFactura, fecha, numero) });
      return obtener(fid);
    });
  }
  function pagar(c) {
    const fid = n.id(c.id), fechaPago = n.fecha(c.fecha, "fecha", { requerido: true }), metodo = n.texto(c.metodo, "metodo", 60);
    return n.transaccion(() => {
      const f = filaFactura(fid);
      if (f.estado !== "emitida" || f.rectifica_a) throw n.fallo("estado", 409, { estado: f.estado });
      const factura = filaAFactura(f);
      let pagoId = null;
      // el pago queda también en la tabla «pagos» de la leva 1 (que va por proceso) si la factura tiene proceso
      if (f.proceso_id) pagoId = n.guardarPago({ procesoId: f.proceso_id, concepto: `Factura ${factura.codigo}`, importe: factura.total,
        fecha: fechaPago, metodo, pagado: true }).pago.id;
      escribir(fid, { pago: { fecha: fechaPago, metodo, pagoId } });
      q("UPDATE facturas SET estado = 'pagada' WHERE id = ?").run(fid);
      n.anotar(f.cliente_id, "factura", fid, "pagar", { detalle: `${factura.codigo}: ${euros(factura.total)}` });
      return obtener(fid);
    });
  }
  function anular(c) {
    const fid = n.id(c.id);
    if (c.confirmado !== true) throw n.fallo("confirmar", 428);
    const motivo = n.texto(c.motivo, "motivo", 500, { requerido: true });
    return n.transaccion(() => {
      const f = filaFactura(fid);
      if (!["emitida", "pagada"].includes(f.estado) || f.rectifica_a) throw n.fallo("estado", 409, { estado: f.estado });
      if (c.reembolso != null && typeof c.reembolso !== "boolean") throw n.fallo("datos", 400, { campo: "reembolso" });
      const original = filaAFactura(f, true), hoy = n.horaLocal().slice(0, 10);
      const fecha = hoy < original.fecha ? original.fecha : hoy;
      const numero = numerar(SERIE_RECTIFICATIVA, fecha), rid = n.nuevoId(), t = n.ahora();
      const lineas = original.lineas.map(l => ({ ...l, cantidad: -l.cantidad }));
      q("INSERT INTO facturas (id, cliente_id, proceso_id, estado, rectifica_a, creado, actualizado) VALUES (?, ?, ?, 'emitida', ?, ?, ?)")
        .run(rid, f.cliente_id, f.proceso_id, fid, t, t);
      escribir(rid, { serie: SERIE_RECTIFICATIVA, numero, fecha, vencimiento: null, lineas,
        importes: calcularImportes(lineas, original.ivaPct, original.irpfPct), notas: "",
        congelado: { cliente: original.datosCliente, asesoria: datosAsesoria() }, anulacion: { motivo, rectifica: original.codigo } });
      // factura pagada: el dinero vuelve al cliente (salvo «reembolso:false»), en la misma transacción
      let reembolso = null;
      if (f.estado === "pagada" && c.reembolso !== false) {
        const concepto = `Reembolso factura ${original.codigo}`;
        reembolso = { fecha: hoy, importe: original.total, concepto, pagoId: null };
        if (f.proceso_id && original.pago?.pagoId) reembolso.pagoId = n.guardarPago({ procesoId: f.proceso_id, concepto, importe: -original.total,
          fecha: hoy, metodo: original.pago.metodo ?? "", pagado: true }, { negativo: true }).pago.id;
        n.anotar(f.cliente_id, "factura", fid, "reembolsar", { detalle: `${original.codigo}: ${euros(-original.total)}` });
      }
      escribir(fid, { anulacion: { motivo, rectificativa: rid, fecha, reembolso } });
      q("UPDATE facturas SET estado = 'anulada' WHERE id = ?").run(fid);
      const codigoR = codigoFactura(SERIE_RECTIFICATIVA, fecha, numero);
      n.anotar(f.cliente_id, "factura", fid, "anular", { detalle: `${original.codigo} → ${codigoR}` });
      n.anotar(f.cliente_id, "factura", rid, "rectificar", { detalle: codigoR });
      return { factura: obtener(fid).factura, rectificativa: obtener(rid).factura };
    });
  }
  function borrar(fid, confirmado) {
    n.id(fid);
    if (confirmado !== true) throw n.fallo("confirmar", 428);
    return n.transaccion(() => {
      const f = filaFactura(fid);
      if (f.estado !== "borrador") throw n.fallo("no_editable", 409);
      q("DELETE FROM facturas WHERE id = ?").run(fid);
      n.anotar(f.cliente_id, "factura", fid, "borrar");
      return { ok: true };
    });
  }

  // ---- HTML imprimible (A4) ----
  const ESTILO = `
.cab { display: flex; justify-content: space-between; gap: 10mm; margin-bottom: 8mm; }
.cab div { width: 50%; }
.emisor { font-size: 9.5pt; }
.titulo { text-align: right; }
.titulo h1 { margin: 0 0 2mm; }
.codigo { font: 600 12pt/1.3 ui-monospace, Menlo, monospace; }
.borrador { color: #a40000; font-weight: 600; text-transform: uppercase; letter-spacing: .08em; }
.partes { display: flex; gap: 10mm; margin-bottom: 7mm; font-size: 9.5pt; }
.partes section { flex: 1; border-top: .4mm solid #161616; padding-top: 2mm; }
.partes h2, .notas h2 { font-size: 8pt; text-transform: uppercase; letter-spacing: .08em; margin: 0 0 1mm; color: #555; }
.lineas th { text-align: left; font-size: 8pt; text-transform: uppercase; letter-spacing: .06em; color: #555; border-bottom: .4mm solid #161616; padding: 1.5mm 2mm; }
.lineas td { padding: 1.8mm 2mm; border-bottom: .2mm solid #ccc; vertical-align: top; }
.num { text-align: right; white-space: nowrap; font-variant-numeric: tabular-nums; }
.totales { width: 80mm; margin: 5mm 0 0 auto; }
.totales td { padding: 1.2mm 2mm; }
.totales .total td { border-top: .4mm solid #161616; font-weight: 700; font-size: 11.5pt; }
.rectifica { border-left: 1mm solid #161616; padding: 2mm 3mm; margin-bottom: 6mm; font-size: 9.5pt; }
.notas { margin-top: 8mm; font-size: 9.5pt; white-space: pre-wrap; }
.pie { margin-top: 12mm; font-size: 8pt; color: #555; white-space: pre-wrap; }
`;
  const cantidadTexto = c => String(c).replace(".", ",");
  const porcentajeTexto = p => `${String(p).replace(".", ",")} %`;
  function html(fid) {
    const f = filaAFactura(filaFactura(fid), true);
    // un borrador todavía no tiene datos congelados: se muestran los de ahora
    const cli = f.datosCliente ?? datosCliente(f.clienteId), as = f.datosAsesoria ?? datosAsesoria();
    const rectificativa = !!f.rectificaA, e = escaparHtml;
    const original = rectificativa ? filaAFactura(filaFactura(f.rectificaA)) : null;
    const titulo = rectificativa ? "Factura rectificativa" : "Factura";
    const lineas = f.lineas.map(l => `<tr><td>${e(l.concepto)}</td><td class="num">${e(cantidadTexto(l.cantidad))}</td><td class="num">${e(euros(l.precio))}</td><td class="num">${e(euros(importeLinea(l)))}</td></tr>`).join("\n");
    const filasTotales = [`<tr><td>Base imponible</td><td class="num">${e(euros(f.base))}</td></tr>`];
    if (f.ivaPct > 0) filasTotales.push(`<tr><td>IVA (${e(porcentajeTexto(f.ivaPct))})</td><td class="num">${e(euros(f.iva))}</td></tr>`);
    if (f.irpfPct > 0) filasTotales.push(`<tr><td>Retención IRPF (${e(porcentajeTexto(f.irpfPct))})</td><td class="num">${e(euros(-f.irpf))}</td></tr>`);
    filasTotales.push(`<tr class="total"><td>Total</td><td class="num">${e(euros(f.total))}</td></tr>`);
    const linea = (...xs) => xs.filter(Boolean).map(e).join("<br>");
    const cuerpo = `
<header class="cab">
  <div class="emisor"><strong>${e(as.nombre)}</strong><br>${linea(as.nif && `NIF ${as.nif}`, as.direccion, as.ciudad, as.telefono, as.email, as.colegiado && `N.º de colegiado ${as.colegiado}`)}</div>
  <div class="titulo"><h1>${e(titulo)}</h1>
    ${f.codigo ? `<div class="codigo">${e(f.codigo)}</div>` : `<div class="borrador">Borrador — sin validez como factura</div>`}
    <div>Fecha: ${e(fechaCorta(f.fecha))}</div>${f.vencimiento ? `<div>Vencimiento: ${e(fechaCorta(f.vencimiento))}</div>` : ""}
    ${f.estado === "anulada" ? `<div class="borrador">Anulada</div>` : ""}
  </div>
</header>
${rectificativa ? `<p class="rectifica">Rectifica la factura <strong>${e(original?.codigo ?? "")}</strong> de ${e(fechaCorta(original?.fecha ?? ""))}.${f.motivo ? ` Motivo: ${e(f.motivo)}` : ""}</p>` : ""}
<div class="partes">
  <section><h2>Cliente</h2><strong>${e(`${cli.nombre} ${cli.apellidos}`.trim())}</strong><br>${linea(cli.documento?.numero && `${cli.documento.tipo || "Documento"} ${cli.documento.numero}`, cli.direccion, cli.email)}</section>
</div>
<table class="lineas"><thead><tr><th>Concepto</th><th class="num">Cantidad</th><th class="num">Precio</th><th class="num">Importe</th></tr></thead>
<tbody>
${lineas}
</tbody></table>
<table class="totales"><tbody>
${filasTotales.join("\n")}
</tbody></table>
${f.notas ? `<section class="notas"><h2>Notas</h2>${e(f.notas)}</section>` : ""}
${as.iban && !rectificativa ? `<p class="notas">Forma de pago: transferencia a ${e(as.iban)}</p>` : ""}
${as.pieFactura ? `<footer class="pie">${e(as.pieFactura)}</footer>` : ""}`;
    return { html: paginaHtml({ titulo: `${titulo} ${f.codigo ?? "(borrador)"}`, idioma: "es", cuerpo, estilo: ESTILO }) };
  }

  return {
    todas, filaAFactura,
    acciones: {
      facturas: {
        listar: c => listar(c), obtener: c => obtener(c.id), guardar: c => guardar(c.factura), emitir: c => emitir(c.id),
        pagar: c => pagar(c), anular: c => anular(c), borrar: c => borrar(c.id, c.confirmado), html: c => html(c.id),
        siguienteNumero: c => siguienteNumero(c.serie),
      },
    },
  };
}
