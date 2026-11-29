-- Modo prova guardado en la cuenta: sigue activo en cualquier dispositivo hasta que el usuario lo desactive.
ALTER TABLE usuarios ADD COLUMN modo_prova INTEGER NOT NULL DEFAULT 0;
