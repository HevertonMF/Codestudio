-- Perfil de la cuenta: nombre para mostrar y foto (data URL pequeña, ya recortada en el navegador).
ALTER TABLE usuarios ADD COLUMN nombre TEXT;
ALTER TABLE usuarios ADD COLUMN foto TEXT;
