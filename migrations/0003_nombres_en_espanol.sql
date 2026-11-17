-- Pasa las tablas y columnas al español sin perder datos.
-- (Las migraciones 0001 y 0002 conservan su nombre: D1 las registra por nombre de archivo.)
ALTER TABLE sessoes RENAME TO sesiones;
ALTER TABLE progresso RENAME TO progreso;
ALTER TABLE exercicios RENAME TO ejercicios;

ALTER TABLE usuarios RENAME COLUMN senha_hash TO contrasena_hash;
ALTER TABLE usuarios RENAME COLUMN iteracoes TO iteraciones;
ALTER TABLE usuarios RENAME COLUMN criado_em TO creado_en;

ALTER TABLE sesiones RENAME COLUMN expira_em TO expira_en;

ALTER TABLE progreso RENAME COLUMN dados TO datos;
ALTER TABLE progreso RENAME COLUMN atualizado_em TO actualizado_en;

ALTER TABLE ejercicios RENAME COLUMN linguagens TO lenguajes;
ALTER TABLE ejercicios RENAME COLUMN tags TO etiquetas;
ALTER TABLE ejercicios RENAME COLUMN resumo TO resumen;
ALTER TABLE ejercicios RENAME COLUMN dados TO datos;
ALTER TABLE ejercicios RENAME COLUMN criado_em TO creado_en;
ALTER TABLE ejercicios RENAME COLUMN atualizado_em TO actualizado_en;

DROP INDEX IF EXISTS idx_sessoes_usuario;
CREATE INDEX IF NOT EXISTS idx_sesiones_usuario ON sesiones(usuario_id);
DROP INDEX IF EXISTS idx_exercicios_usuario;
CREATE INDEX IF NOT EXISTS idx_ejercicios_usuario ON ejercicios(usuario_id, actualizado_en);
