#!/usr/bin/env python3
"""Pruebas de scripts/sqlite_puente.py (unittest, sin dependencias).

Se ejecuta el script como subproceso con un JSON por stdin y se lee
el JSON por stdout. Solo bases temporales; nunca toca el HOME real.
"""
import json
import pathlib
import sqlite3
import subprocess
import sys
import tempfile
import unittest

RAIZ = pathlib.Path(__file__).resolve().parent.parent
SCRIPT = RAIZ / "scripts" / "sqlite_puente.py"


def pedir(ruta, pedido):
    """Corre el puente con un pedido y devuelve el JSON de respuesta."""
    entrada = json.dumps({"ruta": str(ruta), **pedido})
    r = subprocess.run([sys.executable, str(SCRIPT)], input=entrada,
                       capture_output=True, text=True, timeout=30)
    assert r.returncode == 0, r.stderr
    return json.loads(r.stdout)


class PuenteTest(unittest.TestCase):
    def setUp(self):
        self.tmp = tempfile.TemporaryDirectory()
        self.addCleanup(self.tmp.cleanup)
        self.db = pathlib.Path(self.tmp.name) / "app.db"
        con = sqlite3.connect(self.db)
        con.execute("CREATE TABLE clientes (id INTEGER PRIMARY KEY, nome TEXT NOT NULL, email TEXT)")
        con.execute("CREATE TABLE facturas (id INTEGER PRIMARY KEY, cliente_id INTEGER REFERENCES clientes(id), total INTEGER)")
        con.executemany("INSERT INTO clientes (nome, email) VALUES (?, ?)",
                        [("Ana", "ana@teste.com"), ("Beto", None)])
        con.commit()
        con.close()

    def test_esquema(self):
        r = pedir(self.db, {"accion": "esquema"})
        self.assertEqual([t["nombre"] for t in r["tablas"]], ["clientes", "facturas"])
        clientes = r["tablas"][0]
        self.assertEqual([c["nombre"] for c in clientes["columnas"]], ["id", "nome", "email"])
        self.assertTrue(clientes["editable"])
        self.assertEqual(r["tablas"][1]["claves"][0]["tabla"], "clientes")

    def test_filas_con_filtro_y_orden(self):
        r = pedir(self.db, {"accion": "filas", "tabla": "clientes", "limite": 100})
        self.assertEqual(r["total"], 2)
        self.assertEqual(r["filas"][0][2], "Ana")
        filtrado = pedir(self.db, {"accion": "filas", "tabla": "clientes", "filtro": "beto"})
        self.assertEqual(filtrado["total"], 1)
        ordenado = pedir(self.db, {"accion": "filas", "tabla": "clientes", "orden": "nome", "desc": True})
        self.assertEqual(ordenado["filas"][0][2], "Beto")
        # Orden por columna que no existe: se ignora, no rompe.
        self.assertEqual(pedir(self.db, {"accion": "filas", "tabla": "clientes", "orden": "no_existe"})["total"], 2)

    def test_consulta_solo_lectura(self):
        r = pedir(self.db, {"accion": "consulta", "sql": "SELECT nome FROM clientes ORDER BY id"})
        self.assertEqual(r["columnas"], ["nome"])
        self.assertEqual(r["filas"], [["Ana"], ["Beto"]])
        self.assertFalse(r["mas"])
        # Escritura por consulta: denegada por el autorizador.
        r2 = pedir(self.db, {"accion": "consulta", "sql": "DELETE FROM clientes"})
        self.assertIn("error", r2)
        self.assertEqual(pedir(self.db, {"accion": "filas", "tabla": "clientes"})["total"], 2)
        # ATTACH por consulta: denegado (no abre otros archivos).
        r3 = pedir(self.db, {"accion": "consulta", "sql": "ATTACH 'outro.db' AS outro"})
        self.assertIn("error", r3)

    def test_actualizar_insertar_borrar(self):
        r = pedir(self.db, {"accion": "actualizar", "tabla": "clientes", "rowid": 1, "columna": "email", "valor": "nova@teste.com"})
        self.assertEqual(r["cambiadas"], 1)
        ins = pedir(self.db, {"accion": "insertar", "tabla": "clientes", "valores": {"nome": "Cid", "email": "cid@teste.com"}})
        self.assertIn("rowid", ins)
        bor = pedir(self.db, {"accion": "borrar", "tabla": "clientes", "rowid": ins["rowid"]})
        self.assertEqual(bor["cambiadas"], 1)
        # Columna que no existe y valor con tipo no permitido: error, no SQL.
        self.assertIn("error", pedir(self.db, {"accion": "actualizar", "tabla": "clientes", "rowid": 1, "columna": "no_existe", "valor": "x"}))
        self.assertIn("error", pedir(self.db, {"accion": "actualizar", "tabla": "clientes", "rowid": 1, "columna": "nome", "valor": ["lista"]}))

    def test_exportar_importar(self):
        r = pedir(self.db, {"accion": "exportar"})
        self.assertIn("CREATE TABLE clientes", r["sql"])
        self.assertIn("INSERT INTO \"clientes\"", r["sql"])
        outro = pathlib.Path(self.tmp.name) / "outro.db"
        sqlite3.connect(outro).close()
        r2 = pedir(outro, {"accion": "importar", "sql": r["sql"]})
        self.assertTrue(r2["ok"])
        self.assertIn("clientes", r2["tablas"])
        # Importar con ATTACH: denegado, y la base no cambia.
        r3 = pedir(outro, {"accion": "importar", "sql": "ATTACH 'x.db' AS x; CREATE TABLE t2 (a);"})
        self.assertIn("error", r3)
        self.assertNotIn("t2", pedir(outro, {"accion": "exportar"})["sql"])

    def test_migrar_estado_aplicar_revertir_seed(self):
        migs = [{"id": "001_criar", "up": "CREATE TABLE t1 (a INTEGER);", "down": "DROP TABLE t1;"},
                {"id": "002_mais", "up": "CREATE TABLE t2 (b TEXT);", "down": "DROP TABLE t2;"}]
        estado = pedir(self.db, {"accion": "migrar", "paso": "estado", "migraciones": migs})
        self.assertEqual([m["aplicada"] for m in estado["migraciones"]], [False, False])
        self.assertTrue(estado["migraciones"][0]["tieneDown"])
        aplicado = pedir(self.db, {"accion": "migrar", "paso": "aplicar", "migraciones": migs})
        self.assertEqual(aplicado["aplicadas"], ["001_criar", "002_mais"])
        # Aplicar otra vez: nada nuevo (idempotente).
        self.assertEqual(pedir(self.db, {"accion": "migrar", "paso": "aplicar", "migraciones": migs})["aplicadas"], [])
        revertido = pedir(self.db, {"accion": "migrar", "paso": "revertir", "migraciones": migs})
        self.assertEqual(revertido["revertida"], "002_mais")
        seed = pedir(self.db, {"accion": "migrar", "paso": "seed", "migraciones": migs, "seed": "INSERT INTO clientes (nome) VALUES ('Seed');"})
        self.assertTrue(seed["ok"])
        self.assertEqual(pedir(self.db, {"accion": "filas", "tabla": "clientes"})["total"], 3)

    def test_migrar_begin_commit_quitado_y_sin_down(self):
        migs = [{"id": "001_x", "up": "BEGIN; CREATE TABLE t1 (a); COMMIT;", "down": None}]
        r = pedir(self.db, {"accion": "migrar", "paso": "aplicar", "migraciones": migs})
        self.assertEqual(r["aplicadas"], ["001_x"])
        # Revertir sin .down: 409 sin_down, nada se borra.
        self.assertEqual(pedir(self.db, {"accion": "migrar", "paso": "revertir", "migraciones": migs})["error"], "sin_down")
        self.assertEqual(pedir(self.db, {"accion": "migrar", "paso": "estado", "migraciones": migs})["migraciones"][0]["aplicada"], True)
        # Sin migraciones aplicadas: sin_aplicadas.
        db2 = pathlib.Path(self.tmp.name) / "vazio.db"
        sqlite3.connect(db2).close()
        self.assertEqual(pedir(db2, {"accion": "migrar", "paso": "revertir", "migraciones": migs})["error"], "sin_aplicadas")
        self.assertEqual(pedir(db2, {"accion": "migrar", "paso": "seed", "migraciones": migs})["error"], "sin_seed")

    def test_migrar_rechaza_savepoint_y_begin_en_medio(self):
        # SAVEPOINT: nada se aplica.
        migs = [{"id": "001_malo", "up": "SAVEPOINT s; CREATE TABLE t1 (a); RELEASE s;", "down": "DROP TABLE t1;"}]
        r = pedir(self.db, {"accion": "migrar", "paso": "aplicar", "migraciones": migs})
        self.assertEqual(r["error"], "sql")
        self.assertEqual(r["aplicadas"], [])
        self.assertNotIn("t1", pedir(self.db, {"accion": "exportar"})["sql"])
        # BEGIN en el medio: nada se aplica.
        migs2 = [{"id": "001_malo2", "up": "CREATE TABLE t1 (a); BEGIN; CREATE TABLE t2 (b);", "down": "DROP TABLE t1;"}]
        r2 = pedir(self.db, {"accion": "migrar", "paso": "aplicar", "migraciones": migs2})
        self.assertEqual(r2["error"], "sql")
        self.assertNotIn("t1", pedir(self.db, {"accion": "exportar"})["sql"])
        # Un .sql con error de sintaxis: para en esa migración, las anteriores quedan.
        migs3 = [{"id": "001_ok", "up": "CREATE TABLE t1 (a);", "down": "DROP TABLE t1;"},
                 {"id": "002_roto", "up": "CREATE TABL t2 (b);", "down": None}]
        r3 = pedir(self.db, {"accion": "migrar", "paso": "aplicar", "migraciones": migs3})
        self.assertEqual(r3["error"], "sql")
        self.assertEqual(r3["id"], "002_roto")
        self.assertEqual(r3["aplicadas"], ["001_ok"])

    def test_migrar_punto_y_coma_dentro_de_texto_no_corta(self):
        migs = [{"id": "001_txt", "up": "CREATE TABLE t1 (a TEXT); INSERT INTO t1 VALUES ('a;b; c');", "down": "DROP TABLE t1;"}]
        r = pedir(self.db, {"accion": "migrar", "paso": "aplicar", "migraciones": migs})
        self.assertEqual(r["aplicadas"], ["001_txt"])
        filas = pedir(self.db, {"accion": "consulta", "sql": "SELECT a FROM t1"})
        self.assertEqual(filas["filas"], [["a;b; c"]])

    def test_relaciones(self):
        r = pedir(self.db, {"accion": "relaciones"})
        self.assertEqual(r["relaciones"][0]["tabla"], "facturas")
        self.assertEqual(r["relaciones"][0]["refTabla"], "clientes")
        self.assertEqual(r["relaciones"][0]["columna"], "cliente_id")

    def test_texto_largo_cortado_y_blob(self):
        con = sqlite3.connect(self.db)
        con.execute("CREATE TABLE docs (id INTEGER PRIMARY KEY, contenido TEXT, datos BLOB)")
        con.execute("INSERT INTO docs VALUES (1, ?, ?)", ("x" * 3000, b"\x00\x01\x02"))
        con.commit()
        con.close()
        r = pedir(self.db, {"accion": "filas", "tabla": "docs"})
        self.assertEqual(r["filas"][0][2]["cortado"], 3000)
        self.assertEqual(r["filas"][0][3], {"blob": 3})


if __name__ == "__main__":
    unittest.main(verbosity=2)
