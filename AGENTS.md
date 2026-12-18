# Regras do projeto — Codestudio (para todas as IAs)

Este arquivo vale para Code (Muse), Claude, GPT/Codex, Gemini e o modelo
local (Ollama). Em caso de conflito, manda o Heverton; depois, este arquivo.

## O projeto

- O Codestudio é o IDE/escritório pessoal do Heverton no Linux (Electron em
  `escritorio/`), usado em vez do VS Code: projetos, editor, terminal,
  depuração, Git, publicação e criação de aplicações web/mobile. A parte de
  treino de entrevistas continua no mesmo repositório (site + Worker), mas o
  foco do programa é projetos e editor — não acrescentar partes de
  entrevista/estudante/exame ao IDE sem pedido dele.
- Interface em português e espanhol; **todo o código novo em espanhol**
  (nomes, comentários e textos do projeto). Conversa com o Heverton em
  **português do Brasil**.
- Peças principais: `web/index.html` (telas do site e do programa),
  `scripts/` (ponte local/ajudante, agentes, publicação), `escritorio/`
  (Electron), `worker.js` + `wrangler.toml` (Cloudflare Worker e D1),
  `datos/` → `exportar_web.py` → `web/datos.js` e `web/interfaz_es.js`
  (gerados: não editar à mão; o exportador também gera
  `scripts/soluciones.mjs`, só servidor, nunca parte pública), `pruebas/`
  (suite), `migrations/` (D1).
- O nome do Worker e do banco continuam `treino-entrevista` /
  `treino-entrevista-db`, porque mudar trocaria o endereço. Segredos só nos
  segredos do Worker/ambiente: nunca em arquivos nem no chat.
- `DESIGN.md`, na raiz do repositório, é a fonte visual escolhida
  (azul-marinho `#080E19`, violeta e verde-água só como sinal, letra grande
  e alto contraste). Ao inovar ou polir, não mudar cor nem letra do modelo
  escolhido e respeitar esquema, posições e tamanhos atuais. Divergências
  conhecidas — alvos de 44 px vs. tamanhos de hoje — são **decisão
  pendente do Heverton**: não as resolver em código nem em docs sem o sim
  dele. (Cores Executar/Publicar: decididas em 14/12 — como no modelo do
  Muse, Executar verde-água e Publicar violeta.)
- **Visual (front-end): sempre usar a skill `frontend-design`**
  (`.claude/skills/frontend-design` para o Claude, `.agents/skills/frontend-design`
  para Codex, Gemini e os outros) em qualquer tela, estilo ou componente novo
  ou refeito, seguindo o `DESIGN.md`.

## Regra principal do Heverton

- **Não mudar o que já tem; só melhorar/acrescentar por cima.**
- Antes de qualquer acrescento ou melhoria, **mostrar exatamente o que vai
  acrescentar/mudar e pedir autorização**. Sem o "sim" dele, não aplicar.
- **Retirar ou modificar algo que já está feito** (função, botão, tela,
  layout, trabalho de outra IA) só com autorização dele: antes, listar o
  que vai sair ou mudar e esperar o "sim".
- Nada sobe para o GitHub (branch, PR, push), nada se publica e nenhum
  deploy acontece sem autorização explícita dele para esse passo. Trabalho
  local em cópia/patch/zip é o caminho normal quando ele mandar juntar tudo
  depois; mostrar antes o que vai dentro do zip.
- Quem gera conteúdo não é quem aprova: o que uma IA gera é revisto por
  outra e conferido antes de entrar no projeto.

## Papéis

| Agente | Papel |
|---|---|
| **Code** (Muse) | Orquestrador: recebe o pedido do Heverton, faz a sua parte e delega o resto; revisões, testes, documentação e verificação |
| **Claude** (Claude Code) | Ponte local e programa (scripts/, escritorio/, Worker) |
| **GPT** (Codex) | Telas e revisão de código/textos |
| **Gemini** | Segunda opinião |
| **Ollama** (local) | IA local/privada: rascunhos e revisão sem sair do PC; sempre conferir |

- O Heverton pede ao Code; o Code distribui. Pedidos também podem nascer no
  orquestrador do próprio Codestudio — só esses despacham agentes; texto
  solto no chat não despacha nada.
- Cota é limite duro: agente abaixo de 15% fica em reserva para editar
  arquivos ou verificar; cota desconhecida não conta como disponível;
  "o que X disse?" responde-se do registo, sem gastar agente pago.
- Uma IA por arquivo de cada vez. Antes de mexer, confirmar a base real
  (GitHub `HevertonMF/treino-entrevista`, privado, ou a cópia local que o
  Heverton indicar) — nunca reaplicar patches antigos às cegas.

## Segurança que já existe (não desfazer)

- Projeto não confiável não executa código: venv/instalar, testes,
  build/publicar, depuração, LSP Java/TS e orquestração passam pelo
  diálogo "Confiar neste projeto". Agentes correm isolados da configuração
  do projeto, com ambiente mínimo; Git é fail-closed e commits da ponte
  passam por varredura de segredos (só `arquivo:linha:tipo`, nunca valores).
- A ponte impõe as proteções, não só a tela: MySQL com confirmação/TLS,
  `/pc/http` sem token da ponte, bilhete SSE ligado ao recurso, scanner
  fail-closed, ambiente mínimo por processo, disco/busca sem symlink nem
  sensíveis, navegador interno sem localhost livre por defeito.
- Worker: rate limit antes do trabalho pesado, cota Groq por modelo com
  reserva para sessão, mídia privada sem cache longo, headers de segurança
  (CSP em report-only), atraso progressivo por conta e sessão admin
  revogável. Antes de um futuro deploy, aplicar a migração
  `migrations/0009_protecciones_worker.sql` ao D1.

## Como trabalhar

1. Ler este arquivo, o `DESIGN.md` (se a tarefa tocar telas) e o estado em
   `TAREFAS.md` (o resto do arquivo é histórico; não apagar nem mover).
2. Mostrar o âmbito exato e esperar autorização, conforme a regra acima.
3. Implementar só o âmbito autorizado, acrescentando por cima; código em
   espanhol, conversa em português do Brasil.
4. Testes: `npm test` corre a suite completa (Node + Python) com resumo de
   omitidas; `node pruebas/correr.mjs --node` / `--python` corre uma parte.
   Ver `pruebas/LEEME.md`. O CI (`.github/workflows/pruebas.yml`, Node 24 +
   Python 3.12, só leitura) corre o mesmo quando o código subir — subir
   continua a precisar do sim do Heverton. Reportar números reais: nunca
   afirmar suite verde se não estiver.
5. Em `web/index.html`, nunca escrever literais `<!--`, `<script` nem
   `</script` dentro do script grande: usar `\x3C`. Tetos atuais:
   4 / 11 / 0, e não podem aumentar. Testes de tela executam
   pintar/render **duas vezes seguidas** em DOM falso, além das checagens
   de texto. Manter **Ctrl+Enter = Executar** no editor.
6. Entregar com resumo concreto: o que foi acrescentado, arquivos, testes
   e resultados, limites. Commit/push/publicação só quando o Heverton
   mandar, e só com a suite completa verde — senão, reportar o que falhou.
