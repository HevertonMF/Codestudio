# Quadro de tarefas — Treino Entrevista

Você (usuário) escolhe quem faz o quê trocando o nome do responsável: `Claude`, `GPT`, `Local` (Ollama) ou `usuário`.
Formato: `- [ ] tarefa — responsável — observação`. Quem termina marca `[x]` e escreve o resultado.

## Em andamento

## A fazer

## Pedidos de ajuda
<!-- Exemplo: - [ ] @GPT: revisar o texto da tela inicial — de Claude -->

## Feito
- [x] Executar o app completo como no VS Code — Claude fez o servidor Flask virtual (Flask roda no Pyodide; navegador embutido com endereço, voltar, recarregar, links, formulários, fetch e arquivos static/), MySQL simulado sobre SQLite (cria a base com os .sql do projeto e dos exercícios da unidade) e parar o servidor traz o .db alterado ao editor; GPT revisou segurança e funcionamento em 2 conversas paralelas (10 correções aplicadas: senha por página na ponte do iframe, sem rede além dos CDN, fila limitada, Flask em qualquer .py, parar na fila, multi=True, chaves estrangeiras...); Claude testou médicos (SQLite), currículo e psicólogos (MySQL)
- [x] Editor estilo VS Code na aba "Código" dos exercícios — Claude fez árvore de pastas, pestanas, editar/salvar (Ctrl+S), novo/renomear/apagar/enviar arquivo, baixar .zip e executar (.py com .db e input(), .sql, .html com imagens, .js); biblioteca com 33 binários (.db e imagens) e importação que atualiza em vez de duplicar; GPT revisou (7 correções aplicadas: caminhos inseguros, corridas ao salvar/executar, estado por exercício, SRI do JSZip...) e traduziu 32 textos; Claude testou no navegador
- [x] Novidades da pasta local DAM 1 (ainda não no GitHub) na biblioteca — Base de Dados 5 (6 temas + projeto) e Simulacro Exame (3 aplicações); GPT explicou e recolocou acentos; Claude validou e trocou a senha CEAC123$ → importar/biblioteca.json com 104 entradas
- [x] Exercícios de aula (1-Ejercicios do CEAC2627DAM1) na biblioteca — GPT explicou 77 temas em 20 lotes paralelos e recolocou os acentos; Claude validou (rodou os testes, trocou a senha Encuentrame123$, refez 2 lotes com JSON/resposta vazia, só aceitou acentos que não mudavam o texto) → importar/biblioteca.json com 94 entradas (77 exercícios + 13 projetos de aula + 4 repos)
- [x] Código do app todo em espanhol — GPT propôs os mapas de nomes (código, HTML/CSS, 52 problemas, soluções) e traduziu 72 comentários em 6 conversas; Claude revisou (60 nomes faltando, colisões, chaves de interface), aplicou com acorn/tokenize, traduziu também os nomes em inglês criados pelo app, migrou banco (0003) e progresso/soluções antigos, e testou tudo (52 problemas no terminal e no navegador, Worker, conta, exercícios, celular)
- [x] Página de login antes do app + aba "Meus exercícios" — Claude fez banco, rotas, tela (ver/rodar/testar/editar, importar/exportar) e adaptação MySQL→SQLite; GPT explicou e escreveu testes para 17 projetos do GitHub (13 unidades da aula + 4 repositórios) em 6 conversas paralelas — Claude rodou cada teste (descartou os errados), corrigiu acentos corrompidos e trocou 3 senhas reais por SUA_SENHA_AQUI; GPT revisou a segurança (6 correções) e traduziu os textos
- [x] Login com e-mail e senha + progresso no banco (D1) — Claude fez rotas, tela e sincronização (convidado continua funcionando e é juntado à conta); GPT revisou a segurança (6 correções aplicadas: junção no servidor contra corridas, sair só com confirmação, origem obrigatória, limite por e-mail, tamanho) e traduziu 25 textos
- [x] Entrevistador IA (Groq, openai/gpt-oss-120b) — GPT escreveu os prompts dos entrevistadores técnico e comportamental, traduziu os textos e revisou a segurança; Claude fez o Worker (worker.js) e o chat, aplicou 3 correções da revisão e testou (18 testes do Worker, chat simulado em pt/es)
- [x] Idioma espanhol/português — GPT traduziu em 12 conversas paralelas (52 problemas, 30 perguntas, 16 comportamentais, 172 textos de interface) → traducoes_es.json e ui_es.json; Claude validou (código das soluções idêntico e testes passando, notação do quiz, marcadores) e corrigiu: vogal removida de uma solução, 4 caracteres corrompidos, 5 chaves com símbolo trocado e uma concordância. Botão 🌐 no menu; abas embaixo também no tablet
- [x] Rodada 2, GPT em 12 conversas paralelas: +21 problemas (dois ponteiros, janela, busca binária, heap, árvore, backtracking, pilha monotônica) → 52; 166 testes ocultos (ocultos.json); 16 perguntas comportamentais com STAR (comportamentais.json). Claude validou com soluções independentes: corrigiu 3 esperados errados, 1 enunciado ambíguo, 1 variável em bengali, 2 JSON quebrados (refeitos) e 1 labirinto. Nova aba Soft skills e barra do celular com 6 abas
- [x] Revisão de visual/celular/fluxo — GPT em 3 conversas paralelas (Gemini sem cota) — 21 sugestões, Claude aplicou todas (juntou 2 repetidas, melhorou o "próximo problema") e corrigiu a rolagem lateral no celular que uma delas causou
- [x] +12 problemas em 4 lotes paralelos — GPT — validados contra soluções independentes do Claude; corrigido formato do labirinto, níveis com maiúscula e nomes em inglês → 31 problemas
- [x] Versão web (web/index.html) — GPT gerou, Claude corrigiu o motor de execução (código não rodava), trapaça da solução, dicas, simulado e menu no celular; testado no navegador
- [x] 15 perguntas novas — Local (Qwen) — Claude corrigiu 4, descartou 2, embaralhou respostas → 13 em banco_extra.json
- [x] 6 problemas novos em 2 lotes paralelos — GPT — Claude corrigiu formato e um esperado errado (ilhas) → banco_extra.json
