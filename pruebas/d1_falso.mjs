// D1 falso en memoria para las pruebas de worker.js.
// Implementa solo la parte de la API de D1 que usa el Worker en las
// rutas probadas: prepare(sql).bind(...).first() / .all() / .run(),
// con meta.last_row_id y meta.changes. No es un SQL general: cada
// consulta se reconoce por su forma y se ejecuta sobre tablas en
// memoria. Si llega una consulta no soportada, lanza, para que la
// prueba falle en voz alta en lugar de devolver datos inventados.
export class D1Falso {
  constructor() {
    this.usuarios = [];
    this.sesiones = [];
    this.progreso = [];
    this.ejercicios = [];
    this.medios = [];
    this.medios_partes = [];
    this.uso_groq = null; // tabla sin crear hasta crearUsoGroq() (migración 0008, R7-17)
    this.uso_groq_modelo = []; // migración 0009 aplicada en las pruebas normales
    this.intentos_acceso = [];
    this.sesiones_admin = [];
    this._seqUsuario = 1;
    this._seqEjercicio = 1;
  }

  // La tabla uso_groq solo existe tras la migración 0008 (R7-17):
  // sin ella, el upsert del contador falla como en un D1 real.
  crearUsoGroq() { this.uso_groq = []; this.uso_groq_modelo = []; }

  prepare(sql) {
    const db = this;
    return {
      bind(...args) {
        return {
          first: () => db._ejecutar(sql, args, "first"),
          all: () => db._ejecutar(sql, args, "all"),
          run: () => db._ejecutar(sql, args, "run"),
        };
      },
    };
  }

  _norm(sql) { return String(sql).replace(/\s+/g, " ").trim().toLowerCase(); }

  async _ejecutar(sql, args, modo) {
    const s = this._norm(sql);
    const primero = (fila) => (modo === "first" ? (fila ?? null) : modo === "all" ? { results: fila ?? [] } : { meta: { changes: fila ? 1 : 0 } });
    const correr = (meta) => (modo === "run" ? { meta } : modo === "first" ? null : { results: [] });

    // ---- usuarios / sesiones ----
    if (s.startsWith("select 1 from usuarios where email")) {
      return primero(this.usuarios.find((u) => u.email === args[0]) ? { 1: 1 } : null);
    }
    if (s.startsWith("insert into usuarios")) {
      if (this.usuarios.some((u) => u.email === args[0])) throw new Error("UNIQUE constraint failed: usuarios.email");
      const id = this._seqUsuario++;
      this.usuarios.push({ id, email: args[0], contrasena_hash: args[1], sal: args[2], iteraciones: args[3], creado_en: args[4], nombre: args[5], foto: null, modo_prova: 0 });
      return modo === "run" ? { meta: { last_row_id: id, changes: 1 } } : primero(null);
    }
    if (s.startsWith("select id, email, nombre, foto, modo_prova, contrasena_hash, sal, iteraciones from usuarios where email")) {
      return primero(this.usuarios.find((u) => u.email === args[0]) ?? null);
    }
    if (s.startsWith("select contrasena_hash, sal, iteraciones from usuarios where id")) {
      return primero(this.usuarios.find((u) => u.id === args[0]) ?? null);
    }
    if (s.startsWith("update usuarios set nombre")) {
      const u = this.usuarios.find((x) => x.id === args[3]);
      if (u) { u.nombre = args[0]; u.foto = args[1]; u.modo_prova = args[2]; }
      return correr({ changes: u ? 1 : 0 });
    }
    if (s.startsWith("delete from sesiones where usuario_id") && s.includes("expira_en <=")) {
      const antes = this.sesiones.length;
      this.sesiones = this.sesiones.filter((x) => !(x.usuario_id === args[0] && x.expira_en <= args[1]));
      return correr({ changes: antes - this.sesiones.length });
    }
    if (s.startsWith("insert into sesiones (")) {
      this.sesiones.push({ token_hash: args[0], usuario_id: args[1], expira_en: args[2] });
      return correr({ changes: 1 });
    }
    if (s.startsWith("delete from sesiones where token_hash")) {
      const antes = this.sesiones.length;
      this.sesiones = this.sesiones.filter((x) => x.token_hash !== args[0]);
      return correr({ changes: antes - this.sesiones.length });
    }
    if (s.includes("from sesiones s join usuarios u")) {
      const ses = this.sesiones.find((x) => x.token_hash === args[0] && x.expira_en > args[1]);
      if (!ses) return primero(null);
      const u = this.usuarios.find((x) => x.id === ses.usuario_id);
      return primero(u ? { id: u.id, email: u.email, nombre: u.nombre, foto: u.foto, modo_prova: u.modo_prova } : null);
    }

    // ---- progreso ----
    if (s.startsWith("select datos from progreso where usuario_id")) {
      return primero(this.progreso.find((p) => p.usuario_id === args[0]) ?? null);
    }
    if (s.startsWith("insert into progreso")) {
      const ex = this.progreso.find((p) => p.usuario_id === args[0]);
      if (ex) { ex.datos = args[1]; ex.actualizado_en = args[2]; }
      else this.progreso.push({ usuario_id: args[0], datos: args[1], actualizado_en: args[2] });
      return correr({ changes: 1 });
    }

    // ---- ejercicios ----
    if (s.startsWith("select id, json_extract(datos, '$.slug') as slug from ejercicios where usuario_id")) {
      const limite = args[1] ?? 500, desplazamiento = args[2] ?? 0;
      return { results: this.ejercicios.filter((e) => e.usuario_id === args[0])
        .sort((a, b) => b.actualizado_en - a.actualizado_en || b.id - a.id).slice(desplazamiento, desplazamiento + limite)
        .map((e) => ({ id: e.id, slug: (() => { try { return JSON.parse(e.datos).slug ?? null; } catch { return null; } })() })) };
    }
    if (s.startsWith("select coalesce(sum(length(datos)), 0) as total from ejercicios where usuario_id")) {
      const total = this.ejercicios.filter((e) => e.usuario_id === args[0] && e.id !== args[1]).reduce((n, e) => n + e.datos.length, 0);
      return primero({ total });
    }
    if (s.startsWith("select coalesce(sum(tamano), 0) as total from medios where usuario_id")) {
      return primero({ total: 0 });
    }
    if (s.startsWith("select 1 from ejercicios where usuario_id") && s.includes("instr(datos")) {
      return primero(null); // ningún medio en uso en estas pruebas
    }
    if (s.startsWith("select id, titulo, etiquetas, substr(datos, 1, 200000) as datos from ejercicios where usuario_id")) {
      return { results: this.ejercicios.filter((e) => e.usuario_id === args[0]).sort((a, b) => b.actualizado_en - a.actualizado_en || b.id - a.id).map((e) => ({ id: e.id, titulo: e.titulo, etiquetas: e.etiquetas, datos: e.datos.slice(0, 200000) })) };
    }
    if (s.startsWith("select id, datos, creado_en, actualizado_en from ejercicios where id")) {
      const e = this.ejercicios.find((x) => x.id === args[0] && x.usuario_id === args[1]);
      return primero(e ? { id: e.id, datos: e.datos, creado_en: e.creado_en, actualizado_en: e.actualizado_en } : null);
    }
    if (s.startsWith("select") && s.includes("from ejercicios where usuario_id") && s.includes("order by actualizado_en desc")) {
      const completo = s.includes("id, datos, favorito");
      let lista = this.ejercicios.filter((e) => e.usuario_id === args[0]);
      if (args.length > 1 && typeof args[1] === "string" && args[1].startsWith("%")) {
        const q = args[1].slice(1, -1).replace(/\\([\\%_])/g, "$1").toLowerCase();
        lista = lista.filter((e) => (e.titulo + " " + e.etiquetas + " " + e.resumen + " " + e.datos).toLowerCase().includes(q));
      }
      lista = lista.sort((a, b) => b.actualizado_en - a.actualizado_en || b.id - a.id);
      const limite = args.at(-2) ?? 500, desplazamiento = args.at(-1) ?? 0;
      lista = lista.slice(desplazamiento, desplazamiento + limite);
      const filas = lista.map((e) => completo
        ? { id: e.id, datos: e.datos, favorito: e.favorito, creado_en: e.creado_en, actualizado_en: e.actualizado_en }
        : { id: e.id, titulo: e.titulo, lenguajes: e.lenguajes, etiquetas: e.etiquetas, resumen: e.resumen, favorito: e.favorito, ida_vuelta: 0, creado_en: e.creado_en, actualizado_en: e.actualizado_en });
      return { results: filas };
    }
    if (s.startsWith("insert into ejercicios")) {
      const max = args[args.length - 1];
      const n = this.ejercicios.filter((e) => e.usuario_id === args[8]).length;
      if (n >= max) return correr({ changes: 0, last_row_id: 0 });
      const id = this._seqEjercicio++;
      // columnas: usuario_id, titulo, lenguajes, etiquetas, resumen, datos, creado_en, actualizado_en
      this.ejercicios.push({ id, usuario_id: args[0], titulo: args[1], lenguajes: args[2], etiquetas: args[3], resumen: args[4], datos: args[5], favorito: 0, creado_en: args[6], actualizado_en: args[7] });
      return modo === "run" ? { meta: { last_row_id: id, changes: 1 } } : primero(null);
    }
    if (s.startsWith("update ejercicios set titulo")) {
      const e = this.ejercicios.find((x) => x.id === args[6] && x.usuario_id === args[7]);
      if (e) { e.titulo = args[0]; e.lenguajes = args[1]; e.etiquetas = args[2]; e.resumen = args[3]; e.datos = args[4]; e.actualizado_en = args[5]; }
      return correr({ changes: e ? 1 : 0 });
    }
    if (s.startsWith("update ejercicios set favorito")) {
      const e = this.ejercicios.find((x) => x.id === args[1] && x.usuario_id === args[2]);
      if (e) e.favorito = args[0];
      return correr({ changes: e ? 1 : 0 });
    }
    if (s.startsWith("update ejercicios set datos = json_set")) {
      const e = this.ejercicios.find((x) => x.id === args[1] && x.usuario_id === args[2]);
      if (e) { const d = JSON.parse(e.datos); d.presentacion = JSON.parse(args[0]); e.datos = JSON.stringify(d); }
      return correr({ changes: e ? 1 : 0 });
    }
    if (s.startsWith("delete from ejercicios where id")) {
      const antes = this.ejercicios.length;
      this.ejercicios = this.ejercicios.filter((x) => !(x.id === args[0] && x.usuario_id === args[1]));
      return correr({ changes: antes - this.ejercicios.length });
    }
    // ---- medios (lo justo para abrir una subida y mandar un pedazo) ----
    if (s.startsWith("insert into medios ")) {
      this.medios.push({ id: args[0], usuario_id: args[1], mime: args[2], tamano: args[3], partes: args[4], completo: 0, creado_en: args[5] });
      return correr({ changes: 1 });
    }
    if (s.startsWith("select mime, tamano, partes from medios where id = ? and usuario_id = ?")) {
      const m = this.medios.find((x) => x.id === args[0] && x.usuario_id === args[1] && x.completo === 1);
      return primero(m ? { mime: m.mime, tamano: m.tamano, partes: m.partes } : null);
    }
    if (s.startsWith("select datos from medios_partes where medio_id")) {
      const f = this.medios_partes.find((x) => x.medio_id === args[0] && x.n === args[1]);
      return primero(f ? { datos: f.datos } : null);
    }
    if (s.startsWith("select tamano, partes, completo from medios where id = ? and usuario_id = ?")) {
      const m = this.medios.find((x) => x.id === args[0] && x.usuario_id === args[1]);
      return primero(m ? { tamano: m.tamano, partes: m.partes, completo: m.completo } : null);
    }
    if (s.startsWith("insert or replace into medios_partes")) {
      this.medios_partes = this.medios_partes.filter((x) => !(x.medio_id === args[0] && x.n === args[1]));
      this.medios_partes.push({ medio_id: args[0], n: args[1], datos: args[2] });
      return correr({ changes: 1 });
    }
    if (s.startsWith("select count(*) as n from medios_partes")) {
      return primero({ n: 0 });
    }
    if (s.startsWith("select id, completo from medios where usuario_id")) {
      return { results: [] };
    }
    // ---- Bloque 3: intentos, sesiones admin y Groq por modelo ----
    if (s.startsWith("select fallos, bloqueado_hasta, actualizado_en from intentos_acceso")) {
      return primero(this.intentos_acceso.find((x) => x.clave_hash === args[0]) ?? null);
    }
    if (s.startsWith("select fallos, actualizado_en from intentos_acceso")) {
      return primero(this.intentos_acceso.find((x) => x.clave_hash === args[0]) ?? null);
    }
    if (s.startsWith("delete from intentos_acceso where actualizado_en")) {
      const antes = this.intentos_acceso.length;
      this.intentos_acceso = this.intentos_acceso.filter((x) => !(x.actualizado_en < args[0] && x.bloqueado_hasta <= args[1]));
      return correr({ changes: antes - this.intentos_acceso.length });
    }
    if (s.startsWith("delete from intentos_acceso where clave_hash")) {
      const antes = this.intentos_acceso.length;
      this.intentos_acceso = this.intentos_acceso.filter((x) => x.clave_hash !== args[0]);
      return correr({ changes: antes - this.intentos_acceso.length });
    }
    if (s.startsWith("insert into intentos_acceso")) {
      const ex = this.intentos_acceso.find((x) => x.clave_hash === args[0]);
      if (ex) Object.assign(ex, { fallos: args[1], bloqueado_hasta: args[2], actualizado_en: args[3] });
      else this.intentos_acceso.push({ clave_hash: args[0], fallos: args[1], bloqueado_hasta: args[2], actualizado_en: args[3] });
      return correr({ changes: 1 });
    }
    if (s.startsWith("delete from sesiones_admin where expira_en")) {
      const antes = this.sesiones_admin.length;
      this.sesiones_admin = this.sesiones_admin.filter((x) => x.expira_en > args[0]);
      return correr({ changes: antes - this.sesiones_admin.length });
    }
    if (s.startsWith("insert into sesiones_admin")) {
      this.sesiones_admin.push({ token_hash: args[0], creado_en: args[1], expira_en: args[2] });
      return correr({ changes: 1 });
    }
    if (s.startsWith("select 1 from sesiones_admin")) {
      return primero(this.sesiones_admin.find((x) => x.token_hash === args[0] && x.expira_en > args[1]) ? { 1: 1 } : null);
    }
    if (s.startsWith("delete from sesiones_admin where token_hash")) {
      const antes = this.sesiones_admin.length;
      this.sesiones_admin = this.sesiones_admin.filter((x) => x.token_hash !== args[0]);
      return correr({ changes: antes - this.sesiones_admin.length });
    }
    if (s.startsWith("insert or ignore into uso_groq_modelo")) {
      if (!this.uso_groq_modelo) throw new Error("no such table: uso_groq_modelo");
      if (!this.uso_groq_modelo.some((x) => x.dia === args[0] && x.modelo === args[1]))
        this.uso_groq_modelo.push({ dia: args[0], modelo: args[1], llamadas: 0, publicas: 0 });
      return correr({ changes: 1 });
    }
    if (s.startsWith("update uso_groq_modelo")) {
      if (!this.uso_groq_modelo) throw new Error("no such table: uso_groq_modelo");
      const fila = this.uso_groq_modelo.find((x) => x.dia === args[1] && x.modelo === args[2]);
      if (!fila || fila.llamadas >= args[3] || (args[4] !== 1 && fila.publicas >= args[5])) return primero(null);
      fila.llamadas += 1; fila.publicas += args[0];
      return primero({ llamadas: fila.llamadas, publicas: fila.publicas });
    }
    // ---- tope diario de Groq (R7-17): una fila por día UTC ----
    // INSERT INTO uso_groq (dia, llamadas) VALUES (?, 1)
    //   ON CONFLICT(dia) DO UPDATE SET llamadas = llamadas + 1
    //   RETURNING llamadas
    if (s.startsWith("insert into uso_groq")) {
      if (!this.uso_groq) throw new Error("no such table: uso_groq");
      const dia = args[0];
      let fila = this.uso_groq.find((x) => x.dia === dia);
      if (fila) fila.llamadas += 1;
      else { fila = { dia, llamadas: 1 }; this.uso_groq.push(fila); }
      return primero({ llamadas: fila.llamadas });
    }
    throw new Error(`D1 falso: SQL no soportado: ${sql}`);
  }
}

// Entorno falso para worker.fetch: D1 en memoria, sin GROQ_API_KEY
// (las rutas de IA solo se prueban por su camino de error), sin
// limitadores y con ASSETS que devuelve 404. ENTORNO = "pruebas" es lo
// que deja a limitar() aceptar que falten los limitadores (R7-19); en
// producción no existe y la falta de un limitador niega el pedido.
export function entornoFalso(db = new D1Falso()) {
  return {
    ENTORNO: "pruebas",
    DB: db,
    ASSETS: { fetch: async () => new Response("no encontrado", { status: 404 }) },
  };
}

// Pide al Worker y devuelve { status, cuerpo, cookie }.
// `origen` por defecto es el origen de la URL, como manda el navegador.
export async function pedir(worker, metodo, ruta, { cuerpo, cookie, origen, cabeceras } = {}) {
  const url = `https://codestudio.test${ruta}`;
  const headers = { ...(cabeceras || {}) };
  if (origen !== null) headers.Origin = origen ?? new URL(url).origin;
  if (cookie) headers.Cookie = cookie;
  if (cuerpo !== undefined) headers["Content-Type"] = "application/json";
  const req = new Request(url, { method: metodo, headers, body: cuerpo === undefined ? undefined : (typeof cuerpo === "string" ? cuerpo : JSON.stringify(cuerpo)) });
  const res = await worker.fetch(req, pedir.entorno);
  let texto = "";
  try { texto = await res.text(); } catch {}
  let json = null;
  try { json = JSON.parse(texto); } catch {}
  const setCookie = res.headers.get("Set-Cookie") || "";
  const m = setCookie.match(/sesion=([^;]*)/);
  return { status: res.status, cuerpo: json ?? texto, texto, cookie: m ? `sesion=${m[1]}` : null, setCookie, cabeceras: res.headers };
}
// El entorno se fija por prueba con `pedir.entorno = entornoFalso(db)`.
pedir.entorno = entornoFalso();
