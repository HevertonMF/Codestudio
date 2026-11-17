-- Cuentas, sesiones y progreso (Cloudflare D1). Los nombres en portugués se pasan al español en 0003.
CREATE TABLE IF NOT EXISTS usuarios (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  email TEXT NOT NULL UNIQUE,
  senha_hash TEXT NOT NULL,      -- PBKDF2-SHA256, base64
  sal TEXT NOT NULL,             -- base64, 16 bytes aleatorios
  iteracoes INTEGER NOT NULL,
  criado_em INTEGER NOT NULL
);
CREATE TABLE IF NOT EXISTS sessoes (
  token_hash TEXT PRIMARY KEY,   -- SHA-256 del token de la cookie (el token nunca se guarda)
  usuario_id INTEGER NOT NULL REFERENCES usuarios(id) ON DELETE CASCADE,
  expira_em INTEGER NOT NULL
);
CREATE INDEX IF NOT EXISTS idx_sessoes_usuario ON sessoes(usuario_id);
CREATE TABLE IF NOT EXISTS progresso (
  usuario_id INTEGER PRIMARY KEY REFERENCES usuarios(id) ON DELETE CASCADE,
  dados TEXT NOT NULL,           -- JSON del progreso de la app
  atualizado_em INTEGER NOT NULL
);
