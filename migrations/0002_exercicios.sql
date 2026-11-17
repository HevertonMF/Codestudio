-- Biblioteca personal "Mis ejercicios": proyectos y ejercicios de clase de cada usuario (privados). Nombres al español en 0003.
CREATE TABLE IF NOT EXISTS exercicios (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  usuario_id INTEGER NOT NULL REFERENCES usuarios(id) ON DELETE CASCADE,
  titulo TEXT NOT NULL,
  linguagens TEXT NOT NULL DEFAULT '',   -- separados por comas, para filtrar
  tags TEXT NOT NULL DEFAULT '',         -- separadas por comas, para buscar
  resumo TEXT NOT NULL DEFAULT '',
  dados TEXT NOT NULL,                   -- JSON completo: explicación pt/es, archivos, pruebas, cómo ejecutar
  criado_em INTEGER NOT NULL,
  atualizado_em INTEGER NOT NULL
);
CREATE INDEX IF NOT EXISTS idx_exercicios_usuario ON exercicios(usuario_id, atualizado_em);
