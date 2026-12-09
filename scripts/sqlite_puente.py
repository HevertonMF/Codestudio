#!/usr/bin/env python3
# Bancos SQLite de los proyectos (visor del editor de Codestudio). Recibe un JSON por stdin y responde un JSON por stdout.
# Lo llama scripts/puente_pc.mjs (POST /pc/sqlite) con la ruta ya comprobada dentro de la carpeta del proyecto.
#   esquema                      -> tablas (columnas, claves, filas) y vistas
#   filas {tabla, limite, desplazamiento, orden, desc, filtro}
#   consulta {sql}               -> solo lectura (la conexión se abre en modo ro)
#   exportar · importar {sql}   -> importar sin ATTACH/DETACH ni PRAGMA que cambien la base (salvo foreign_keys y afines)
#   actualizar {tabla, rowid, columna, valor} · insertar {tabla, valores} · borrar {tabla, rowid}
import json, pathlib, sqlite3, sys

MAX_FILAS, MAX_CONSULTA, MAX_TEXTO = 500, 1000, 2000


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
    # importar: ejecuta el .sql del proyecto en esta base, pero sin abrir ni crear otros archivos (ATTACH, DETACH y
    # VACUUM INTO, que pasa por ATTACH) ni cambiar PRAGMA peligrosos; los volcados del propio editor siguen entrando
    con.set_authorizer(autorizar_importar)
    try:
        con.executescript(str(pedido.get("sql", "")))
    except sqlite3.DatabaseError as e:
        if "not authorized" in str(e) or "authorization denied" in str(e):
            raise ValueError("El .sql usa ATTACH, DETACH, VACUUM INTO o un PRAGMA que no se permite al importar") from e
        raise
    finally:
        con.set_authorizer(None)
    con.commit()
    return {"ok": True, "tablas": [r[0] for r in con.execute("SELECT name FROM sqlite_master WHERE type='table' AND name NOT LIKE 'sqlite_%'")]}


def main():
    pedido = json.load(sys.stdin)
    ruta, accion = pedido["ruta"], pedido.get("accion")
    solo_lectura = accion in ("esquema", "filas", "consulta", "exportar")
    con = sqlite3.connect(pathlib.Path(ruta).as_uri() + ("?mode=ro" if solo_lectura else "?mode=rw"), uri=True, timeout=5)
    try:
        if accion == "esquema":
            return esquema(con)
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
