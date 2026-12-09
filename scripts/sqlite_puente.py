#!/usr/bin/env python3
# Bancos SQLite de los proyectos (visor del editor de Codestudio). Recibe un JSON por stdin y responde un JSON por stdout.
# Lo llama scripts/puente_pc.mjs (POST /pc/sqlite) con la ruta ya comprobada dentro de la carpeta del proyecto.
#   esquema                      -> tablas (columnas, claves, filas) y vistas
#   filas {tabla, limite, desplazamiento, orden, desc, filtro}
#   consulta {sql}               -> solo lectura (la conexión se abre en modo ro)
#   exportar · importar {sql}   -> importar en una transacción (como una migración), sin ATTACH/DETACH, SAVEPOINT ni PRAGMA
#                                 que cambien la base (salvo foreign_keys y afines, que se aplican antes del BEGIN)
#   migrar {paso, migraciones:[{id, up, down}], seed} -> estado · aplicar · revertir · seed (tabla _migraciones; mismo
#                                 autorizador que importar: sin ATTACH/DETACH; cada migración en su propia transacción;
#                                 el BEGIN/COMMIT del comienzo y del final del .sql se quita, y uno en el medio se rechaza;
#                                 SAVEPOINT/RELEASE/ROLLBACK TO se rechazan; PRAGMA foreign_keys se aplica antes del BEGIN)
#   actualizar {tabla, rowid, columna, valor} · insertar {tabla, valores} · borrar {tabla, rowid}
import datetime, json, pathlib, re, sqlite3, sys

MAX_FILAS, MAX_CONSULTA, MAX_TEXTO = 500, 1000, 2000
SQLITE_SAVEPOINT = getattr(sqlite3, "SQLITE_SAVEPOINT", 32)


def celda(v):
    if isinstance(v, (bytes, bytearray, memoryview)):
        return {"blob": len(bytes(v))}
    if isinstance(v, str) and len(v) > MAX_TEXTO:
        return {"texto": v[:MAX_TEXTO], "cortado": len(v)}
    return v


def q(nombre):  # identificador entre comillas dobles
    return '"' + str(nombre).replace('"', '""') + '"'


def esquema(con):
    tablas, vistas = [], []
    for nombre, tipo in con.execute("SELECT name, type FROM sqlite_master WHERE type IN ('table','view') AND name NOT LIKE 'sqlite_%' ORDER BY name"):
        if tipo == "view":
            vistas.append(nombre)
            continue
        columnas = [{"nombre": c[1], "tipo": c[2], "notnull": bool(c[3]), "defecto": c[4], "pk": c[5]} for c in con.execute(f"PRAGMA table_info({q(nombre)})")]
        claves = [{"desde": f[3], "tabla": f[2], "hacia": f[4]} for f in con.execute(f"PRAGMA foreign_key_list({q(nombre)})")]
        try:
            total = con.execute(f"SELECT COUNT(*) FROM {q(nombre)}").fetchone()[0]
        except sqlite3.Error:
            total = None
        sin_rowid = False
        try:
            con.execute(f"SELECT rowid FROM {q(nombre)} LIMIT 1")
        except sqlite3.Error:
            sin_rowid = True
        tablas.append({"nombre": nombre, "columnas": columnas, "claves": claves, "total": total, "editable": not sin_rowid})
    return {"tablas": tablas, "vistas": vistas}


def relaciones(con):
    """claves foráneas de todas las tablas, para que el constructor de consultas sugiera JOINs"""
    lista = []
    for (nombre,) in con.execute("SELECT name FROM sqlite_master WHERE type = 'table' AND name NOT LIKE 'sqlite_%' ORDER BY name"):
        for f in con.execute(f"PRAGMA foreign_key_list({q(nombre)})"):
            # f: id, seq, tabla destino, columna origen, columna destino (None = la clave primaria de la tabla destino)
            ref_columna = f[4]
            if ref_columna is None:
                pk = [c[1] for c in sorted(con.execute(f"PRAGMA table_info({q(f[2])})"), key=lambda c: c[5]) if c[5]]
                ref_columna = pk[f[1]] if f[1] < len(pk) else None
            lista.append({"tabla": nombre, "columna": f[3], "refTabla": f[2], "refColumna": ref_columna})
    return {"relaciones": lista}


def columnas_de(con, tabla):
    cols = [c[1] for c in con.execute(f"PRAGMA table_info({q(tabla)})")]
    if not cols:
        raise ValueError("tabla")
    return cols


def valor(v):  # lo que llega del editor: número, texto o null (sin BLOB)
    if v is None or isinstance(v, (int, float, str)):
        return v
    raise ValueError("valor")


# PRAGMA que se pueden cambiar al importar (los volcados los usan) y los de consulta que llevan argumento
PRAGMA_PERMITIDOS = {"foreign_keys", "defer_foreign_keys", "user_version", "application_id",
                     "table_info", "table_xinfo", "index_list", "index_info", "index_xinfo", "foreign_key_list",
                     "foreign_key_check", "integrity_check", "quick_check"}


def autorizar_importar(accion_sql, arg1, arg2, *_):
    if accion_sql in (sqlite3.SQLITE_ATTACH, sqlite3.SQLITE_DETACH):
        return sqlite3.SQLITE_DENY
    if accion_sql == sqlite3.SQLITE_PRAGMA:   # leer un PRAGMA vale; cambiarlo, solo los de la lista
        return sqlite3.SQLITE_OK if arg2 is None or str(arg1).lower() in PRAGMA_PERMITIDOS else sqlite3.SQLITE_DENY
    return sqlite3.SQLITE_OK


def exportar_importar(con, accion, pedido):
    if accion == "exportar":   # volcado .sql (CREATE + INSERT) de toda la base
        return {"sql": "\n".join(con.iterdump()) + "\n"}
    # importar: ejecuta el .sql del proyecto en esta base en una sola transacción (como una migración), pero sin abrir
    # ni crear otros archivos (ATTACH, DETACH y VACUUM INTO, que pasa por ATTACH), sin SAVEPOINT y sin cambiar PRAGMA
    # peligrosos; el PRAGMA foreign_keys del volcado se aplica antes del BEGIN, donde sí vale
    con.isolation_level = None
    try:
        en_transaccion(con, "importar", str(pedido.get("sql", "")), "")
    except ErrorMigracion as e:
        raise ValueError(e.detalle) from e
    return {"ok": True, "tablas": [r[0] for r in con.execute("SELECT name FROM sqlite_master WHERE type='table' AND name NOT LIKE 'sqlite_%'")]}


# ---- migraciones (migraciones/NNN_nombre.up.sql / .down.sql y seed.sql del proyecto; el texto llega de la puente) ----
class ErrorMigracion(Exception):
    def __init__(self, id_, detalle):
        super().__init__(detalle)
        self.id, self.detalle = id_, detalle


def aplicadas(con):
    if not con.execute("SELECT 1 FROM sqlite_master WHERE type='table' AND name='_migraciones'").fetchone():
        return {}
    return {i: f for i, f in con.execute("SELECT id, fecha FROM _migraciones")}


def saltar(sql, i):
    """si en «i» empieza un texto/identificador entre comillas o un comentario, devuelve (tipo, posición después de él);
    si no, None. Es el único lugar que sabe dónde terminan («sentencias» y «sin_comentarios_en» lo usan)"""
    n, ch = len(sql), sql[i]
    if ch in "'\"`[":
        fin = "]" if ch == "[" else ch
        i += 1
        while i < n:
            if sql[i] == fin:
                if fin != "]" and i + 1 < n and sql[i + 1] == fin:   # comilla doble dentro del texto
                    i += 2
                    continue
                return "texto", i + 1
            i += 1
        return "texto", n
    if sql.startswith("--", i):
        j = sql.find("\n", i)
        return "comentario", n if j < 0 else j
    if sql.startswith("/*", i):
        j = sql.find("*/", i + 2)
        return "comentario", n if j < 0 else j + 2
    return None


def sentencias(sql):
    """parte el .sql en sentencias completas: los «;» dentro de textos, comentarios o del cuerpo de un TRIGGER no cortan"""
    partes, inicio, i, n = [], 0, 0, len(sql)
    while i < n:
        salto = saltar(sql, i)
        if salto:
            i = salto[1]
            continue
        if sql[i] == ";" and sqlite3.complete_statement(sql[inicio:i + 1]):
            partes.append(sql[inicio:i + 1])
            inicio = i + 1
        i += 1
    if sql[inicio:].strip():
        partes.append(sql[inicio:])
    return partes


def sin_comentarios_en(sentencia):
    """la sentencia con cada comentario (/* */ o --) fuera de textos cambiado por un espacio, como lo lee SQLite"""
    trozos, i, n = [], 0, len(sentencia)
    while i < n:
        salto = saltar(sentencia, i)
        if salto:
            trozos.append(" " if salto[0] == "comentario" else sentencia[i:salto[1]])
            i = salto[1]
        else:
            trozos.append(sentencia[i])
            i += 1
    return "".join(trozos)


def sin_comentarios(sentencia):
    """el comienzo de la sentencia sin espacios ni comentarios delante (para saber qué es)"""
    t = sentencia
    while True:
        t = t.lstrip()
        if t.startswith("--"):
            j = t.find("\n")
            t = "" if j < 0 else t[j:]
        elif t.startswith("/*"):
            j = t.find("*/")
            t = "" if j < 0 else t[j + 2:]
        else:
            return t


CONTROL = re.compile(r"(BEGIN|COMMIT|END|ROLLBACK)\b", re.I)
# SAVEPOINT, RELEASE y ROLLBACK TO (también ROLLBACK TRANSACTION TO) deshacen o confirman partes de la transacción
# de la migración: nunca se permiten
PUNTO = re.compile(r"(SAVEPOINT|RELEASE|ROLLBACK(?:\s+TRANSACTION)?\s+TO)\b", re.I)
# PRAGMA que no valen dentro de una transacción (foreign_keys es un no-op ahí): se sacan del texto y se aplican antes del BEGIN
PRAGMA_FUERA = re.compile(r"PRAGMA\s+(?:main\s*\.\s*)?(foreign_keys|defer_foreign_keys)\s*(?:=\s*(.+?)|\(\s*(.+?)\s*\))\s*;?\s*$", re.I | re.S)
VALORES_PRAGMA = {"on": 1, "off": 0, "true": 1, "false": 0, "yes": 1, "no": 0, "1": 1, "0": 0}


def tipo_sentencia(sentencia):
    t = sin_comentarios(sentencia)
    if not t or t == ";":
        return "vacia"
    if PUNTO.match(t):
        return "punto"
    m = CONTROL.match(t)
    if m:
        return "abrir" if m.group(1).upper() == "BEGIN" else "rollback" if m.group(1).upper() == "ROLLBACK" else "cerrar"
    return "pragma" if re.match(r"PRAGMA\b", t, re.I) else "otra"


def pragma_fuera(sentencia):
    """(nombre, 0|1) si la sentencia es PRAGMA foreign_keys/defer_foreign_keys con valor; si no, None"""
    m = PRAGMA_FUERA.match(sin_comentarios_en(sentencia).strip())   # comentarios en cualquier sitio, no solo delante
    if not m:
        return None
    crudo = (m.group(2) or m.group(3) or "").strip().strip("'\"").lower()
    if crudo not in VALORES_PRAGMA:
        raise ValueError(f"PRAGMA {m.group(1)} com valor inválido: {crudo[:40]}")
    return m.group(1).lower(), VALORES_PRAGMA[crudo]


def quitar_control(sql):
    """devuelve (sentencias del .sql para ejecutar una a una, PRAGMA para aplicar antes del BEGIN).
    Quita el BEGIN del comienzo (antes solo puede haber PRAGMA, como en el volcado del exportar) y el COMMIT/END del final;
    BEGIN, COMMIT, END o ROLLBACK en cualquier otro sitio partirían la transacción de la migración, y SAVEPOINT, RELEASE
    o ROLLBACK TO en cualquier sitio: error claro y no se aplica nada. Los PRAGMA foreign_keys/defer_foreign_keys se sacan
    del texto (solo sentencias enteras, nunca dentro de textos o comentarios) y se devuelven aparte, en orden (vale el último)"""
    partes = sentencias(sql)
    tipos = [tipo_sentencia(p) for p in partes]
    for i, t in enumerate(tipos):
        if t == "punto":
            orden = " ".join(sin_comentarios(partes[i]).split()[:2]).rstrip(";").upper()
            raise ValueError(f"O .sql usa {orden} (sentença {i + 1}): SAVEPOINT, RELEASE e ROLLBACK TO não são permitidos; "
                             "a migração já roda numa transação só (nada foi aplicado)")
    reales = [i for i, t in enumerate(tipos) if t in ("otra", "pragma")]
    primera_otra = next((i for i, t in enumerate(tipos) if t == "otra"), len(partes))
    ultima_real = reales[-1] if reales else -1
    quitar = set()
    abrir = next((i for i, t in enumerate(tipos) if t == "abrir" and i < primera_otra), None)   # el primero, antes de todo
    cerrar = next((i for i in range(len(tipos) - 1, ultima_real, -1) if tipos[i] == "cerrar"), None)   # el último, después de todo
    quitar.update(i for i in (abrir, cerrar) if i is not None)
    for i, t in enumerate(tipos):
        if t in ("abrir", "cerrar", "rollback") and i not in quitar:
            orden = sin_comentarios(partes[i]).split(None, 1)[0].rstrip(";").upper()
            raise ValueError(f"O .sql tem {orden} no meio (sentença {i + 1}): a migração já roda numa transação só; "
                             "tire o BEGIN/COMMIT/ROLLBACK do meio do arquivo")
    previos = {}
    for i, t in enumerate(tipos):
        if t == "pragma":
            par = pragma_fuera(partes[i])
            if par:
                previos[par[0]] = par[1]
                quitar.add(i)
    return [p for i, p in enumerate(partes) if i not in quitar and tipos[i] != "vacia"], previos


def en_transaccion(con, id_, sql, despues):
    """ejecuta el .sql y la anotación en _migraciones en una sola transacción; si algo falla, ROLLBACK.
    El BEGIN/COMMIT que ya traiga el .sql (p. ej. el volcado del exportar) se quita; uno en el medio se rechaza sin aplicar nada"""
    try:
        cuerpo, previos = quitar_control(sql)
    except ValueError as e:
        raise ErrorMigracion(id_, str(e)) from e
    negado = []

    def autorizar(accion_sql, *args):
        # además del texto, el autorizador corta cualquier BEGIN/COMMIT/ROLLBACK que se escape (la transacción es de este script)
        if accion_sql == sqlite3.SQLITE_TRANSACTION:
            negado.append("transaccion")
            return sqlite3.SQLITE_DENY
        if accion_sql == SQLITE_SAVEPOINT:   # SAVEPOINT, RELEASE y ROLLBACK TO
            negado.append("punto")
            return sqlite3.SQLITE_DENY
        r = autorizar_importar(accion_sql, *args)
        if r == sqlite3.SQLITE_DENY:
            negado.append("importar")
        return r

    # foreign_keys solo cambia fuera de una transacción: se aplica antes del BEGIN, en esta misma conexión, y al final
    # vuelve al valor de antes (defer_foreign_keys se apaga solo en el COMMIT/ROLLBACK)
    fk_antes = con.execute("PRAGMA foreign_keys").fetchone()[0]
    try:
        for nombre, v in previos.items():
            con.execute(f"PRAGMA {nombre} = {int(v)}")
        # una a una con execute: executescript confirma antes la transacción abierta (también con isolation_level None)
        con.execute("BEGIN")
        try:
            con.set_authorizer(autorizar)
            try:
                for sentencia in cuerpo + ([despues] if despues.strip() else []):
                    con.execute(sentencia)
            finally:
                con.set_authorizer(None)
            con.execute("COMMIT")
        except sqlite3.DatabaseError as e:
            if con.in_transaction:
                con.execute("ROLLBACK")
            texto = str(e)
            if "not authorized" in texto or "authorization denied" in texto:
                ultimo = negado[-1] if negado else ""
                texto = ("O .sql tem BEGIN/COMMIT/ROLLBACK no meio: a migração já roda numa transação só" if ultimo == "transaccion"
                         else "O .sql usa SAVEPOINT, RELEASE ou ROLLBACK TO, que não são permitidos (nada foi aplicado)" if ultimo == "punto"
                         else "O .sql usa ATTACH, DETACH, VACUUM INTO ou um PRAGMA que não é permitido")
            raise ErrorMigracion(id_, texto[:1000]) from e
    finally:
        if con.in_transaction:
            con.execute("ROLLBACK")
        con.execute(f"PRAGMA foreign_keys = {int(fk_antes)}")
        con.execute("PRAGMA defer_foreign_keys = 0")


def migrar(con, pedido):
    paso = pedido.get("paso")
    lista = [m for m in (pedido.get("migraciones") or []) if re.fullmatch(r"\d{3}_[\w-]{1,80}", str(m.get("id", "")))]
    lista.sort(key=lambda m: m["id"])
    hechas = aplicadas(con)
    if paso == "estado":
        return {"migraciones": [{"id": m["id"], "aplicada": m["id"] in hechas, **({"fecha": hechas[m["id"]]} if m["id"] in hechas else {}),
                                 "tieneDown": m.get("down") is not None} for m in lista], "seed": pedido.get("seed") is not None}
    con.isolation_level = None   # las transacciones las abre y cierra este script (BEGIN/COMMIT)
    if paso == "aplicar":
        con.execute("CREATE TABLE IF NOT EXISTS _migraciones (id TEXT PRIMARY KEY, fecha TEXT NOT NULL)")
        hechas_ahora = []
        for m in lista:
            if m["id"] in hechas:
                continue
            fecha = datetime.datetime.now(datetime.timezone.utc).isoformat(timespec="seconds")
            try:
                en_transaccion(con, m["id"], str(m.get("up") or ""), f"INSERT INTO _migraciones (id, fecha) VALUES ('{m['id']}', '{fecha}');")
            except ErrorMigracion as e:
                return {"error": "sql", "id": e.id, "detalle": e.detalle, "aplicadas": hechas_ahora}
            hechas_ahora.append(m["id"])
        return {"aplicadas": hechas_ahora}
    if paso == "revertir":
        if not hechas:
            return {"error": "sin_aplicadas"}
        ultima = max(hechas)
        m = next((x for x in lista if x["id"] == ultima), None)
        if not m or m.get("down") is None:
            return {"error": "sin_down", "id": ultima}
        try:
            en_transaccion(con, ultima, str(m["down"]), f"DELETE FROM _migraciones WHERE id = '{ultima}';")
        except ErrorMigracion as e:
            return {"error": "sql", "id": e.id, "detalle": e.detalle}
        return {"revertida": ultima}
    if paso == "seed":
        if pedido.get("seed") is None:
            return {"error": "sin_seed"}
        try:
            en_transaccion(con, "seed", str(pedido["seed"]), "")
        except ErrorMigracion as e:
            return {"error": "sql", "id": e.id, "detalle": e.detalle}
        return {"ok": True}
    raise ValueError("paso")


def main():
    pedido = json.load(sys.stdin)
    ruta, accion = pedido["ruta"], pedido.get("accion")
    solo_lectura = accion in ("esquema", "filas", "consulta", "exportar", "relaciones")
    if accion == "migrar":   # «estado» de una base que aún no existe: todo pendiente, sin crear el archivo
        if pedido.get("paso") == "estado" and not pathlib.Path(ruta).exists():
            return migrar(sqlite3.connect(":memory:"), pedido)
        modo = "?mode=ro" if pedido.get("paso") == "estado" else "?mode=rwc" if pedido.get("paso") == "aplicar" else "?mode=rw"
    else:
        modo = "?mode=ro" if solo_lectura else "?mode=rw"
    con = sqlite3.connect(pathlib.Path(ruta).as_uri() + modo, uri=True, timeout=5)
    try:
        if accion == "migrar":
            return migrar(con, pedido)
        if accion == "esquema":
            return esquema(con)
        if accion == "relaciones":
            return relaciones(con)
        if accion == "consulta":
            # solo SELECT de este banco: nada de ATTACH (abrir otros archivos), PRAGMA ni escritura
            permitidos = {sqlite3.SQLITE_SELECT, sqlite3.SQLITE_READ, sqlite3.SQLITE_FUNCTION, getattr(sqlite3, "SQLITE_RECURSIVE", 33)}
            con.set_authorizer(lambda accion_sql, *_: sqlite3.SQLITE_OK if accion_sql in permitidos else sqlite3.SQLITE_DENY)
            cur = con.execute(str(pedido.get("sql", "")))
            nombres = [d[0] for d in cur.description or []]
            filas = [[celda(v) for v in f] for f in cur.fetchmany(MAX_CONSULTA)]
            return {"columnas": nombres, "filas": filas, "mas": cur.fetchone() is not None}
        if accion in ("exportar", "importar"):
            return exportar_importar(con, accion, pedido)
        tabla = str(pedido.get("tabla", ""))
        cols = columnas_de(con, tabla)
        if accion == "filas":
            limite = max(1, min(MAX_FILAS, int(pedido.get("limite", 100))))
            desp = max(0, int(pedido.get("desplazamiento", 0)))
            donde, params = "", []
            filtro = str(pedido.get("filtro", "")).strip()
            if filtro:
                donde = " WHERE " + " OR ".join(f"CAST({q(c)} AS TEXT) LIKE ?" for c in cols)
                params = [f"%{filtro}%"] * len(cols)
            orden = pedido.get("orden")
            orden_sql = f" ORDER BY {q(orden)} {'DESC' if pedido.get('desc') else 'ASC'}" if orden in cols else ""
            try:
                cur = con.execute(f"SELECT rowid, * FROM {q(tabla)}{donde}{orden_sql} LIMIT ? OFFSET ?", params + [limite, desp])
                con_rowid = True
            except sqlite3.Error:
                cur = con.execute(f"SELECT * FROM {q(tabla)}{donde}{orden_sql} LIMIT ? OFFSET ?", params + [limite, desp])
                con_rowid = False
            filas = [[celda(v) for v in f] for f in cur.fetchall()]
            total = con.execute(f"SELECT COUNT(*) FROM {q(tabla)}{donde}", params).fetchone()[0]
            return {"columnas": cols, "rowid": con_rowid, "filas": filas, "total": total}
        if accion == "actualizar":
            columna = pedido.get("columna")
            if columna not in cols:
                raise ValueError("columna")
            cur = con.execute(f"UPDATE {q(tabla)} SET {q(columna)} = ? WHERE rowid = ?", (valor(pedido.get("valor")), int(pedido["rowid"])))
            con.commit()
            return {"cambiadas": cur.rowcount}
        if accion == "insertar":
            valores = {k: valor(v) for k, v in (pedido.get("valores") or {}).items() if k in cols}
            if valores:
                cur = con.execute(f"INSERT INTO {q(tabla)} ({', '.join(q(k) for k in valores)}) VALUES ({', '.join('?' for _ in valores)})", list(valores.values()))
            else:
                cur = con.execute(f"INSERT INTO {q(tabla)} DEFAULT VALUES")
            con.commit()
            return {"rowid": cur.lastrowid}
        if accion == "borrar":
            cur = con.execute(f"DELETE FROM {q(tabla)} WHERE rowid = ?", (int(pedido["rowid"]),))
            con.commit()
            return {"cambiadas": cur.rowcount}
        raise ValueError("accion")
    finally:
        con.close()


if __name__ == "__main__":
    try:
        print(json.dumps(main(), ensure_ascii=False, default=str))
    except (sqlite3.Error, ValueError, KeyError, TypeError) as e:
        print(json.dumps({"error": "sqlite", "detalle": str(e)[:400]}, ensure_ascii=False))
