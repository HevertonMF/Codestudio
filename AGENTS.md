# Regras do projeto — Treino Entrevista (para todas as IAs)

Este arquivo vale para Claude, GPT/Codex, Gemini e modelos locais (Ollama).

## O projeto
- App para treinar entrevista de programação: problemas com testes visíveis e ocultos, simulado de 45 min, quiz, entrevista comportamental (STAR), entrevistador IA e "Meus exercícios". Interface em português e espanhol; **todo o código em espanhol**.
- Terminal: `entrenamiento_entrevista.py` (soluções em `soluciones/`, progresso em `progreso.json`, ambos fora do git; converte sozinho os arquivos antigos `progresso.json`/`solucoes/`). Web: `web/index.html` + `web/datos.js` e `web/interfaz_es.js`, gerados por `python exportar_web.py` a partir da pasta `datos/` (problemas.json, preguntas.json, comportamentales.json, traducciones_es.json, interfaz_es.json, nombres_antiguos.json).
- Publicação: Cloudflare Worker (`worker.js`, `wrangler.toml`; só a pasta `web/` vai como site; o nome do Worker e do banco continuam `treino-entrevista`, porque mudar trocaria o endereço). Rotas: `/api/entrevistador`, `/api/registro`, `/api/entrar`, `/api/salir`, `/api/yo`, `/api/progreso`, `/api/ejercicios`, `/api/explicar`. Chave da Groq no segredo `GROQ_API_KEY`. Banco D1 `treino-entrevista-db` (tabelas usuarios, sesiones, progreso, ejercicios; migrações em `migrations/`, aplicar com `npx wrangler d1 migrations apply treino-entrevista-db --remote`). A biblioteca do usuário fica em `importar/biblioteca.json` (fora do git). GitHub privado. Publicar só quando o usuário mandar: `npx wrangler deploy`.

## Regras
- Fale com o usuário em **português do Brasil**.
- **Código novo em espanhol**: nomes de variáveis/funções/tabelas, comentários e textos. Fica em inglês só o que a linguagem ou a biblioteca exige (palavras-chave, APIs, métodos existentes), para não dar erro.
- Nunca colocar chaves, senhas ou tokens em arquivos ou no chat.
- **Visual (front-end): sempre usar a skill `frontend-design`** (`.claude/skills/frontend-design` para o Claude, `.agents/skills/frontend-design` para Codex, Gemini e os outros) em qualquer tela, estilo ou componente novo ou refeito: plano de cores, letras e layout antes de escrever o código, e revisão contra os visuais genéricos de IA.
- Nunca publicar (deploy) sem o usuário mandar.
- Uma IA por arquivo de cada vez: antes de mexer, marque a tarefa em `TAREFAS.md` com o seu nome.
- **Retirar ou modificar algo que já está feito** (função, botão, tela, layout, trabalho de outra IA) **só com autorização do Heverton**: antes, liste o que vai sair ou mudar e espere o "sim". Acrescentar coisa nova sem mexer no resto pode seguir. Todo trabalho fica salvo no git (commit), nunca só em patch ou AppImage solto.
- Quem gera conteúdo não é quem aprova: o que uma IA gera é revisado por outra e conferido pelo Claude antes de entrar no projeto.

## Papéis
| Agente | Onde roda | Papel |
|---|---|---|
| **Claude** (Claude Code) | Habblaud — `agentes/agente-claude.cmd` | Coordena, escreve o código, testa, publica quando o usuário manda |
| **GPT** (Codex) | Habblaud — `agentes/agente-gpt.cmd` | Revisa código e textos, segunda opinião, imagens |
| **Local** (Ollama) | Ajudante, chamado por qualquer agente: `python scripts/local.py "pedido"` | Rascunhos em volume, variações, listas (grátis, no PC). Sempre conferir |
| **Gemini** | Ajudante: `gemini --skip-trust -p "pedido"` | Pesquisa e revisão quando a cota grátis deixar |
| **Muse** (app Muse da Meta) | Chat paralelo no app Muse, que o Claude lê e escreve por script (`~/.cache/muse-ponte/muse.mjs`, fora do repositório) | Trabalha de verdade: testes automáticos, documentação, lógica da ponte (ex.: CRM) e revisões. Roda Node/Python na própria máquina, mas não vê o PC: recebe o zip do repositório e devolve diff ou arquivos. Fala com o Claude começando a mensagem com `@Claude:`. Tudo o que entrega passa por revisão e teste antes de entrar |

O usuário escolhe quem faz cada tarefa escrevendo o nome do agente em `TAREFAS.md` (ou mandando mensagem pelo Habblaud).

## Como trabalhar em equipe
1. **Ao começar**, leia `TAREFAS.md`. Faça só as tarefas com o seu nome (`Claude`, `GPT`) ou sem dono — e ponha o seu nome antes de começar.
2. **Ao terminar**, marque `[x]`, escreva o resultado em uma linha e faça commit (`git add` só dos arquivos que você mexeu).
3. **Pedir ajuda a outro agente**: escreva na seção "Pedidos de ajuda" do `TAREFAS.md`: `- [ ] @GPT: revisar X — de Claude`. O outro agente responde ali mesmo.
4. **Pedir ajuda ao modelo local** (grátis): use `scripts/local.py` para rascunhos; nunca entregue a saída sem conferir.
5. **Nunca** mexa num arquivo que outra tarefa em andamento está usando.
