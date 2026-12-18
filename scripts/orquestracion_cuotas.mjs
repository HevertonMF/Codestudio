import { spawn } from "node:child_process";
import os from "node:os";
import { createInterface } from "node:readline";

const INTERVALO = 5 * 60_000;
const cuotasClaude = new Map();
const bloqueos = new Map();

export function pareceErrorDeCuota(error) {
  return /\b(?:usage_limit_reached|rate_limit_exceeded|resource_exhausted|quota_exceeded)\b|(?:you(?:'ve| have) (?:hit|reached)|you(?:'re| are) out of) (?:your )?(?:usage limit|quota|tokens|credits)|(?:quota|usage limit|rate limit) (?:exceeded|reached|exhausted)|limite de uso atingido/i.test(error || "");
}

export function registrarBloqueoCuota(agente, error) {
  if (pareceErrorDeCuota(error)) bloqueos.set(agente, Date.now() + INTERVALO);
}

export function bloqueoCuota(agente) {
  const renueva = bloqueos.get(agente);
  return renueva > Date.now() ? { restante: 0, minutos: null, renueva: null } : null;
}
let cuadroCodex = { ventanas: [], proximaConsulta: 0 };

function ventana(usado, minutos, renueva) {
  if (!Number.isFinite(usado) || usado < 0) return null;
  return {
    restante: Math.max(0, Math.round((100 - usado) * 10) / 10),
    minutos: Number.isSafeInteger(minutos) && minutos > 0 ? minutos : null,
    renueva: Number.isSafeInteger(renueva) && renueva > 0 && renueva < 10_000_000_000 ? renueva * 1000 : null,
  };
}

export function ventanasCodex(resultado) {
  const limite = resultado?.rateLimitsByLimitId?.codex ?? resultado?.rateLimits;
  return [limite?.primary, limite?.secondary].map(d =>
    ventana(d?.usedPercent, d?.windowDurationMins, d?.resetsAt)).filter(Boolean);
}

export function registrarCuotaClaude(evento) {
  if (evento?.type !== "rate_limit_event") return;
  const dato = evento.rate_limit_info;
  const minutos = { five_hour: 300, seven_day: 10080, seven_day_opus: 10080, seven_day_sonnet: 10080 };
  const tipo = dato?.rateLimitType;
  if (!Object.hasOwn(minutos, tipo)) return;
  const usado = Number.isFinite(dato.utilization) ? dato.utilization * 100 : dato.status === "rejected" ? 100 : null;
  const cuota = ventana(usado, minutos[tipo], dato.resetsAt);
  if (!cuota) return;
  const modelo = tipo === "seven_day_opus" ? "Opus" : tipo === "seven_day_sonnet" ? "Sonnet" : null;
  cuotasClaude.set(tipo, { ...cuota, modelo, observada: Date.now() });
}

function consultarCodex(ejecutable) {
  return new Promise(resolver => {
    const env = { ...process.env };
    delete env.NODE_OPTIONS;
    for (const clave of Object.keys(env)) if (clave.startsWith("ELECTRON_")) delete env[clave];
    const proceso = spawn(ejecutable, ["app-server", "--listen", "stdio://"], {
      cwd: os.homedir(), env, stdio: ["pipe", "pipe", "ignore"], windowsHide: true,
    });
    const lineas = createInterface({ input: proceso.stdout });
    let terminada = false;
    const reloj = setTimeout(() => terminar([]), 8000);
    function terminar(ventanas) {
      if (terminada) return;
      terminada = true;
      clearTimeout(reloj);
      lineas.close();
      proceso.stdin.destroy();
      proceso.stdout.destroy();
      proceso.kill();
      resolver(ventanas);
    }
    const enviar = dato => proceso.stdin.write(JSON.stringify(dato) + "\n");
    proceso.once("error", () => terminar([]));
    proceso.once("exit", () => terminar([]));
    proceso.stdin.on("error", () => terminar([]));
    lineas.on("line", linea => {
      let dato;
      try { dato = JSON.parse(linea); } catch { return; }
      if (dato?.id === 1 && dato.result) {
        enviar({ method: "initialized" });
        enviar({ id: 2, method: "account/rateLimits/read", params: {} });
      } else if (dato?.id === 2 || dato?.id === 1) {
        terminar(ventanasCodex(dato.result));
      }
    });
    enviar({ method: "initialize", id: 1, params: { clientInfo: { name: "codestudio", version: "1.0.0" } } });
  });
}

export function cuotasAgentes(ejecutableCodex) {
  const ahora = Date.now();
  if (ejecutableCodex && ahora >= cuadroCodex.proximaConsulta) {
    const turno = cuadroCodex = { ventanas: cuadroCodex.ventanas, proximaConsulta: ahora + INTERVALO };
    void consultarCodex(ejecutableCodex).then(cuotas => { turno.ventanas = cuotas; }, () => { turno.ventanas = []; });
  }
  const vigente = d => !d.renueva || d.renueva > ahora;
  return {
    codex: ejecutableCodex ? cuadroCodex.ventanas.filter(vigente) : [],
    claude: [...cuotasClaude.values()].filter(d => ahora - d.observada <= INTERVALO && vigente(d))
      .map(({ observada, ...d }) => d),
  };
}

// Cuota usada por una tarea: caída del restante mínimo entre el inicio y el fin,
// solo cuando las dos lecturas existen (sin fuente no se inventa ningún número).
export function restanteMinimo(ventanas) {
  const valores = (ventanas || []).map(v => v?.restante).filter(Number.isFinite);
  return valores.length ? Math.min(...valores) : null;
}
export function cuotaUsadaEntre(antes, despues) {
  if (!Number.isFinite(antes) || !Number.isFinite(despues)) return null;
  return Math.round(Math.max(0, antes - despues) * 10) / 10;
}
