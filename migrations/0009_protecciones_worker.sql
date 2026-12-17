-- Protecciones del Worker (Bloque 3): solo tablas e índices nuevos; no se borra ni renombra nada.
-- Uso de Groq por día UTC y modelo; «publicas» separa lo gastado sin sesión de la reserva con sesión.
CREATE TABLE IF NOT EXISTS uso_groq_modelo (
  dia TEXT NOT NULL,
  modelo TEXT NOT NULL,
  llamadas INTEGER NOT NULL DEFAULT 0,
  publicas INTEGER NOT NULL DEFAULT 0,
  PRIMARY KEY (dia, modelo)
);

-- Fallos de acceso por cuenta: la clave es el SHA-256 de tipo+identidad, nunca el correo/usuario en claro.
CREATE TABLE IF NOT EXISTS intentos_acceso (
  clave_hash TEXT PRIMARY KEY,
  fallos INTEGER NOT NULL DEFAULT 0,
  bloqueado_hasta INTEGER NOT NULL DEFAULT 0,
  actualizado_en INTEGER NOT NULL
);
CREATE INDEX IF NOT EXISTS idx_intentos_acceso_actualizado ON intentos_acceso (actualizado_en);

-- Sesiones de administración revocables: solo el SHA-256 del token, con caducidad corta.
CREATE TABLE IF NOT EXISTS sesiones_admin (
  token_hash TEXT PRIMARY KEY,
  creado_en INTEGER NOT NULL,
  expira_en INTEGER NOT NULL
);
CREATE INDEX IF NOT EXISTS idx_sesiones_admin_expira ON sesiones_admin (expira_en);
