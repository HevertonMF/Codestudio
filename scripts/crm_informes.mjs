// CRM leva 2 — informes: resumen de un período, ayuda trimestral (modelos 303 y 130, solo informativa) y exportación CSV.
// Todo se calcula descifrando en memoria (el volumen de una asesoría es pequeño). Importes en céntimos.
//
// Criterios del resumen (desde/hasta inclusive, por la fecha de la factura o del pago):
//   facturado  = facturas emitidas, pagadas, anuladas y rectificativas (la anulada y su rectificativa se compensan)
//   cobrado    = LÍQUIDO: pagos marcados como recibidos (tabla «pagos» de la leva 1, donde también van los de las facturas con
//                proceso y sus reembolsos, en negativo) + facturas pagadas sin proceso (su pago no está en «pagos»; sigue contando
//                aunque después se anule) − el reembolso de esas facturas si se anularon con reembolso (por su fecha)
//   pendiente  = total de las facturas emitidas todavía sin pagar; vencidas = de ellas, las que tienen el vencimiento pasado
//   procesos   = los iniciados en el período (fecha de inicio, o de alta si no hay) por tipo y por estado;
//                favorables/desfavorables = resueltos con fecha de resolución en el período
//   plazosVencidos = plazos sin hacer que vencieron dentro del período; clientesNuevos = altas en el período
//
// CSV: separador «;» (Excel en español), UTF-8 con BOM, CRLF. Contra la inyección de fórmulas, toda celda de texto que empiece
// (también tras espacios) por = + - @ tabulador o retorno de carro lleva delante un apóstrofo. Los importes los escribe este
// módulo a partir de enteros («-416,89») y no pasan por ese filtro. El archivo se crea con O_EXCL (nunca pisa ni sigue un
// enlace) y permisos 0600 en la carpeta que la persona elige en el PC.
import fs from "node:fs";
import path from "node:path";

const TIPOS_CSV = ["facturas", "pagos", "procesos"];
const ESTADOS_RESUELTOS = { "resuelto favorable": "favorables", "resuelto desfavorable": "desfavorables" };

// ---- CSV ----
class Importe { constructor(c) { this.c = Math.round(Number(c) || 0); } }
const importeCsv = c => { const a = Math.abs(c); return `${c < 0 ? "-" : ""}${Math.floor(a / 100)},${String(a % 100).padStart(2, "0")}`; };
export function celdaCsv(v) {
  if (v instanceof Importe) return importeCsv(v.c);
  let s = String(v ?? "");
  if (/^[=+\-@\t\r]/.test(s) || /^[=+\-@]/.test(s.trimStart())) s = "'" + s;
  return /[";\r\n]/.test(s) || s !== s.trim() ? `"${s.replace(/"/g, '""')}"` : s;
}
export const filasCsv = filas => "﻿" + filas.map(f => f.map(celdaCsv).join(";")).join("\r\n") + "\r\n";

export function crearInformes(n, { facturas }) {
  const q = sql => n.db().prepare(sql);
  function rango(c) {
    const desde = n.fecha(c.desde, "desde", { requerido: true }), hasta = n.fecha(c.hasta, "hasta", { requerido: true });
    if (hasta < desde) throw n.fallo("datos", 400, { campo: "hasta" });
    return { desde, hasta, dentro: f => !!f && f >= desde && f <= hasta };
  }
  const emitidas = () => facturas.todas(true).filter(f => f.estado !== "borrador");

  function resumen(c) {
    n.usarLlave();
    const { desde, hasta, dentro } = rango(c), hoy = n.horaLocal().slice(0, 10);
    const meses = new Map();
    for (let [a, m] = [Number(desde.slice(0, 4)), Number(desde.slice(5, 7))]; `${a}-${String(m).padStart(2, "0")}` <= hasta.slice(0, 7) && meses.size < 240; m === 12 ? (a++, m = 1) : m++)
      meses.set(`${a}-${String(m).padStart(2, "0")}`, { mes: `${a}-${String(m).padStart(2, "0")}`, facturado: 0, cobrado: 0 });
    const r = { facturado: { base: 0, iva: 0, irpf: 0, total: 0 }, cobrado: 0, pendiente: 0, vencidas: 0 };
    const cobro = (fecha, importe) => { if (!dentro(fecha)) return; r.cobrado += importe; const m = meses.get(fecha.slice(0, 7)); if (m) m.cobrado += importe; };
    for (const f of emitidas()) {
      if (dentro(f.fecha)) {
        for (const k of ["base", "iva", "irpf", "total"]) r.facturado[k] += f[k];
        const m = meses.get(f.fecha.slice(0, 7)); if (m) m.facturado += f.total;
        if (f.estado === "emitida" && !f.rectificaA) { r.pendiente += f.total; if (f.vencimiento && f.vencimiento < hoy) r.vencidas++; }
      }
      if (f.pago && !f.pago.pagoId) {   // cobro fuera de «pagos» (pagada, o anulada después de pagada)
        cobro(f.pago.fecha, f.total);
        if (f.reembolso && !f.reembolso.pagoId) cobro(f.reembolso.fecha, -f.reembolso.importe);
      }
    }
    for (const p of n.listarPagos({}).pagos) if (p.pagado) cobro(p.fecha, p.importe);
    const procesos = { porTipo: {}, porEstado: {}, favorables: 0, desfavorables: 0 };
    for (const p of n.listarProcesos({}).procesos) {
      if (dentro(p.fechas.inicio || p.creado.slice(0, 10))) {
        procesos.porTipo[p.tipo] = (procesos.porTipo[p.tipo] ?? 0) + 1;
        procesos.porEstado[p.estado] = (procesos.porEstado[p.estado] ?? 0) + 1;
      }
      if (Object.hasOwn(ESTADOS_RESUELTOS, p.estado) && dentro(p.fechas.resolucion || p.actualizado.slice(0, 10))) procesos[ESTADOS_RESUELTOS[p.estado]]++;
    }
    const ahora = n.horaLocal();
    const plazosVencidos = q("SELECT vence FROM plazos WHERE hecho = 0").all().filter(p => p.vence < ahora && dentro(p.vence.slice(0, 10))).length;
    const clientesNuevos = q("SELECT creado FROM clientes").all().filter(x => dentro(x.creado.slice(0, 10))).length;
    return { desde, hasta, ...r, porMes: [...meses.values()], procesos, plazosVencidos, clientesNuevos };
  }

  function trimestre(c) {
    n.usarLlave();
    const anio = n.entero(c.anio, "anio", { min: 2000, max: 2100 }), t = n.entero(c.trimestre, "trimestre", { min: 1, max: 4 });
    const desde = `${anio}-${String(t * 3 - 2).padStart(2, "0")}-01`, hasta = `${anio}-${String(t * 3).padStart(2, "0")}-31`;
    const r = { anio, trimestre: t, baseImponible: 0, ivaRepercutido: 0, irpfRetenido: 0, facturas: 0 };
    for (const f of emitidas()) {
      if (f.fecha < desde || f.fecha > hasta) continue;
      r.baseImponible += f.base; r.ivaRepercutido += f.iva; r.irpfRetenido += f.irpf; r.facturas++;
    }
    return { ...r, aviso: "Solo informativo: revisa los modelos 303 y 130 con tu gestor antes de presentarlos." };
  }

  // ---- CSV ----
  function nombresClientes() {
    const m = new Map();
    for (const f of q("SELECT id FROM clientes").all()) { const { cliente } = n.obtenerCliente(f.id); m.set(f.id, cliente); }
    return m;
  }
  function filasDe(tipo, { dentro }) {
    if (tipo === "facturas") {
      const clientes = nombresClientes(), todas = facturas.todas(true), porId = new Map(todas.map(f => [f.id, f]));
      return [["Código", "Estado", "Fecha", "Vencimiento", "Cliente", "Documento", "Base imponible", "IVA %", "IVA", "IRPF %", "Retención IRPF", "Total", "Rectifica a", "Motivo"],
        ...todas.filter(f => dentro(f.fecha)).sort((a, b) => a.fecha.localeCompare(b.fecha) || (a.codigo ?? "").localeCompare(b.codigo ?? "")).map(f => {
          const cli = f.datosCliente ?? clientes.get(f.clienteId) ?? {};
          return [f.codigo ?? "(borrador)", f.estado, f.fecha, f.vencimiento ?? "", `${cli.nombre ?? ""} ${cli.apellidos ?? ""}`.trim(), cli.documento?.numero ?? "",
            new Importe(f.base), String(f.ivaPct).replace(".", ","), new Importe(f.iva), String(f.irpfPct).replace(".", ","), new Importe(f.irpf), new Importe(f.total),
            f.rectificaA ? porId.get(f.rectificaA)?.codigo ?? "" : "", f.motivo ?? ""];
        })];
    }
    const procesos = n.listarProcesos({}).procesos;
    if (tipo === "pagos") {
      const porProceso = new Map(procesos.map(p => [p.id, p]));
      return [["Fecha", "Cliente", "Proceso", "Concepto", "Importe", "Método", "Recibido"],
        ...n.listarPagos({}).pagos.filter(p => dentro(p.fecha)).reverse().map(p => {
          const pr = porProceso.get(p.procesoId);
          return [p.fecha, pr ? `${pr.cliente.nombre} ${pr.cliente.apellidos}`.trim() : "", pr?.tipo ?? "", p.concepto, new Importe(p.importe), p.metodo, p.pagado ? "sí" : "no"];
        })];
    }
    return [["Cliente", "Tipo", "Estado", "Expediente", "Oficina", "Inicio", "Presentación", "Resolución", "Honorarios"],
      ...procesos.filter(p => dentro(p.fechas.inicio || p.creado.slice(0, 10))).reverse().map(p => [`${p.cliente.nombre} ${p.cliente.apellidos}`.trim(),
        p.tipo, p.estado, p.expediente, p.oficina, p.fechas.inicio ?? "", p.fechas.presentacion ?? "", p.fechas.resolucion ?? "", new Importe(p.honorarios)])];
  }
  async function exportarCsv(c, ctx) {
    n.usarLlave();
    const tipo = n.enumerado(c.tipo, "tipo", TIPOS_CSV), r = rango(c);
    const contenido = Buffer.from(filasCsv(filasDe(tipo, r)), "utf8");   // se prepara antes de abrir la ventana
    if (typeof ctx?.elegirCarpeta !== "function") throw n.fallo("sin_selector", 503);
    const carpeta = await ctx.elegirCarpeta(`CSV de ${tipo} do CRM`);
    if (!carpeta) { contenido.fill(0); return { cancelado: true }; }
    let archivo = null, fd = null;
    for (let i = 1; i < 100 && fd == null; i++) {
      archivo = `crm-${tipo}-${r.desde}_${r.hasta}${i > 1 ? `-${i}` : ""}.csv`;
      try { fd = fs.openSync(path.join(carpeta, archivo), "wx", 0o600); }   // O_CREAT|O_EXCL
      catch (e) { if (e.code !== "EEXIST") throw n.fallo("no_se_pudo_escribir", 500); }
    }
    if (fd == null) throw n.fallo("existe", 409);
    try { fs.writeSync(fd, contenido); fs.fsyncSync(fd); } finally { fs.closeSync(fd); contenido.fill(0); }
    n.transaccion(() => n.anotar(null, "informe", tipo, "exportar"));
    return { archivo, carpeta };
  }

  return {
    acciones: {
      informes: { resumen: c => resumen(c), trimestre: c => trimestre(c), exportarCsv: (c, ctx) => exportarCsv(c, ctx) },
    },
  };
}
