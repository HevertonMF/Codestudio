-- Fotos y vídeos grandes de los proyectos: cada archivo se guarda en pedazos de 1 MB (una fila de D1 admite hasta 2 MB).
-- El proyecto solo guarda el id del archivo; el id es largo y al azar, y sirve de enlace para verlo.
CREATE TABLE IF NOT EXISTS medios (
  id TEXT PRIMARY KEY,
  usuario_id INTEGER NOT NULL REFERENCES usuarios(id) ON DELETE CASCADE,
  mime TEXT NOT NULL,
  tamano INTEGER NOT NULL,
  partes INTEGER NOT NULL,
  completo INTEGER NOT NULL DEFAULT 0,
  creado_en INTEGER NOT NULL
);
CREATE INDEX IF NOT EXISTS idx_medios_usuario ON medios(usuario_id);
CREATE TABLE IF NOT EXISTS medios_partes (
  medio_id TEXT NOT NULL REFERENCES medios(id) ON DELETE CASCADE,
  n INTEGER NOT NULL,
  datos BLOB NOT NULL,
  PRIMARY KEY (medio_id, n)
);
