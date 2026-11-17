-- Biblioteca pessoal "Meus exercícios": projetos e exercícios de aula de cada usuário (privados)
CREATE TABLE IF NOT EXISTS exercicios (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  usuario_id INTEGER NOT NULL REFERENCES usuarios(id) ON DELETE CASCADE,
  titulo TEXT NOT NULL,
  linguagens TEXT NOT NULL DEFAULT '',   -- separadas por vírgula, para filtrar
  tags TEXT NOT NULL DEFAULT '',         -- separadas por vírgula, para buscar
  resumo TEXT NOT NULL DEFAULT '',
  dados TEXT NOT NULL,                   -- JSON completo: explicação pt/es, arquivos, testes, como executar
  criado_em INTEGER NOT NULL,
  atualizado_em INTEGER NOT NULL
);
CREATE INDEX IF NOT EXISTS idx_exercicios_usuario ON exercicios(usuario_id, atualizado_em);
