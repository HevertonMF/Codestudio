-- Tope diario de llamadas a Groq para todo el sitio (Revisión Muse 7, R7-17): una fila por día UTC ("2026-12-10")
CREATE TABLE IF NOT EXISTS uso_groq (
  dia TEXT PRIMARY KEY,
  llamadas INTEGER NOT NULL DEFAULT 0
);
