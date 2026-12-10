// Ayuda compartida por las pruebas del CRM (leva 1 y 2).
// HOME falso (mkdtemp bajo /tmp) antes del import dinámico de
// scripts/crm_local.mjs: las rutas del CRM se calculan cada vez
// desde os.homedir(), así que el HOME real nunca se toca.
// Cada prueba empieza con reiniciarCrm(): cierra cofre y base,
// borra ~/.local/share/codestudio-crm del HOME falso y crea un
// cofre nuevo, así ninguna prueba contamina a otra.
// Nunca abre red fuera de 127.0.0.1, nunca llama a zenity/Electron.
import { after } from "node:test";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";

export const HOY = new Date().toISOString().slice(0, 10);
const CLAVE = "ClaveMaestra123!";
const ASESORIA = { nombre: "Asesoría Prueba SL", nif: "B12345678", telefono: "+34 600 111 222", email: "a@b.es", direccion: "Calle 1", serie: "A" };

// Prepara el CRM de prueba (HOME falso + import dinámico + cofre y
// asesoría ficticios). Llamar una vez por archivo, con await en el
// nivel superior, antes de los tests.
export async function prepararCrm() {
  const casa = fs.mkdtempSync(path.join(os.tmpdir(), "codestudio-crm-"));
  const xdg = path.join(casa, ".config");
  fs.mkdirSync(xdg, { recursive: true });
  const antes = { HOME: process.env.HOME, XDG_CONFIG_HOME: process.env.XDG_CONFIG_HOME };
  process.env.HOME = casa;
  process.env.XDG_CONFIG_HOME = xdg;
  const { atenderCrm, _pruebas } = await import("../scripts/crm_local.mjs");
  after(() => {
    try { _pruebas.cerrarCofre(); } catch {}
    try { _pruebas.cerrarDb(); } catch {}
    if (antes.HOME === undefined) delete process.env.HOME; else process.env.HOME = antes.HOME;
    if (antes.XDG_CONFIG_HOME === undefined) delete process.env.XDG_CONFIG_HOME; else process.env.XDG_CONFIG_HOME = antes.XDG_CONFIG_HOME;
    fs.rmSync(casa, { recursive: true, force: true });
  });
  const pedir = async (grupo, cuerpo) => {
    const d = Buffer.from(JSON.stringify(cuerpo));
    let r;
    await atenderCrm({ req: { method: "POST", async *[Symbol.asyncIterator]() { yield d; } }, ruta: "/pc/crm/" + grupo, responder: (s, b) => { r = { s, b }; } });
    return r;
  };
  const ok = async (grupo, cuerpo) => {
    const r = await pedir(grupo, cuerpo);
    if (r.s !== 200) throw new Error(`${grupo} ${JSON.stringify(cuerpo)} -> ${r.s} ${JSON.stringify(r.b)}`);
    return r.b;
  };
  return { casa, pedir, ok, _pruebas };
}

// Borra el banco del HOME falso y crea cofre y asesoría de nuevo.
export async function reiniciarCrm(ok, _pruebas) {
  try { _pruebas.cerrarCofre(); } catch {}
  try { _pruebas.cerrarDb(); } catch {}
  // seguridad: solo se borra dentro de un HOME temporal; nunca el HOME real de la persona
  const casa = fs.realpathSync(process.env.HOME || "/");
  if (casa === fs.realpathSync(os.userInfo().homedir) || !casa.startsWith(fs.realpathSync(os.tmpdir()) + path.sep)) throw new Error("reiniciarCrm: HOME no es temporal, no se borra nada");
  fs.rmSync(path.join(casa, ".local", "share", "codestudio-crm"), { recursive: true, force: true });
  await ok("cofre", { accion: "crear", clave: CLAVE });
  await ok("asesoria", { accion: "guardar", asesoria: ASESORIA });
}

export async function nuevoCliente(ok, extra = {}) {
  return (await ok("clientes", { accion: "guardar", cliente: {
    nombre: "Ana", apellidos: "Pérez", idioma: "es",
    documento: { tipo: "DNI", numero: "12345678Z" },
    consentimiento: { fecha: "2026-01-01", finalidad: "prueba", version: "1" },
    ...extra } })).cliente;
}

export async function nuevoProceso(ok, clienteId, extra = {}) {
  return (await ok("procesos", { accion: "guardar", proceso: {
    clienteId, tipo: "arraigo social", estado: "consulta", honorarios: 0, ...extra } })).proceso;
}

export async function nuevaFactura(ok, clienteId, procesoId, lineas) {
  return (await ok("facturas", { accion: "guardar", factura: {
    clienteId, ...(procesoId ? { procesoId } : {}), fecha: HOY,
    lineas: lineas ?? [{ concepto: "Honorarios", cantidad: 1, precio: 10000, ivaPct: 21, irpfPct: 0 }],
    formaPago: "transferencia", vencimiento: HOY } })).factura;
}
