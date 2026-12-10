# Layout do Editor — Tarefas para aplicar o protótipo

Aplicar no Codestudio de verdade (`web/index.html` e, onde precisar, ponte e programa) o layout aprovado no protótipo interativo. Não é um redesign novo: é a lista de tarefas, em ordem, para o protótipo virar o editor real, sem refazer o que já existe — editor dividido, minimapa, paleta de comandos e painel com Terminal / Saída / Problemas já estão lá e ficam. São 18 tarefas (L1–L18).


## Ajuste do Heverton (10/12/2026) — vale acima do resto

- **Todas as funções ficam.** O que sair da vista vai para a paleta de comandos (`Ctrl+Shift+P`); nada é removido do programa.
- **Sem botão de maximizar / "Tela cheia".** Como o editor já abre ocupando a tela inteira (L6), o botão grande "Tela cheia" da L7 e das "Regras que não podem regredir" **não entra**; o comando de esconder lateral/atividade/modos continua existindo só na paleta (e por atalho), não como botão na barra.

## Resultado final esperado

- Abrir o Codestudio cai **direto no Editor**, sem página anterior, com um arquivo aberto e o código em tela cheia.
- No topo do Editor, uma **barra de pasta de trabalho (workspace) sempre visível**, igual ao VS Code: pasta aberta, caminho, selo de aberta e botões para trocar de pasta e abrir recentes.
- Barra de cima fina em 3 grupos, barra de atividade de 50px à esquerda, breadcrumb, painel de baixo arrastável e rodapé com branch do Git e botão Publicar.
- Fonte do código grande por padrão, alto contraste e um botão grande de tela cheia — porque o editor precisa ser legível sem esforço.

```text
┌──────────────────────────────────────────────────────────┐
│ Projeto ▾   branch main   ● salvo        [Buscar]        │
│ Pasta de trabalho: meu-crm  ~/projetos/meu-crm  [Abrir…] │
│                                       [Recentes ▾]       │
├────┬──────────┬────────────────────────────┬─────────────┤
│ ▦  │ Arquivos │ app.py ●   banco.py ×    │             │
│ 🔍 │ (árvore  │ src › app.py › run()     │  código…    │
│ ⎇  │  da      │ ──────────────────────── │             │
│ 📁 │  pasta)  │  código em 19px          │             │
├────┴──────────┴────────────────────────────┴─────────────┤
│ Terminal / Saída / Problemas / Prévia                    │
├──────────────────────────────────────────────────────────┤
│ main ⎇   0 erros   Python 3.12   .venv        [Publicar] │
└──────────────────────────────────────────────────────────┘
```

## Regras que não podem regredir

Estas regras valem para todas as tarefas abaixo. Se uma tarefa quebrá-las, a tarefa não está pronta.

- **Tela cheia por padrão:** o editor usa todo o espaço disponível (`100dvh`, layout em flex). Nada de altura fixa de `440px` no editor nem `max-height: 560px` na lateral.
- **Fonte grande:** código em **19px por padrão**, com zoom A− / A+ sempre visível acima do código, de 14px a 28px, também por `Ctrl` + `+` / `Ctrl` + `−`. A preferência de zoom fica salva.
- **Alto contraste:** texto do código e dos botões legível no tema escuro e no claro, sem texto miúdo de 11px nas áreas de trabalho do editor.
- **Um clique para focar:** botão grande **“Tela cheia”** esconde lateral, barra de atividade e modos e deixa só o editor; o mesmo botão vira “Sair da tela cheia”.
- **Nada some:** o que sair da barra de cima vai para a paleta de comandos (`Ctrl+Shift+P`), não desaparece do programa.

## Bloco 1 — Editor abre direto e pasta de trabalho

Prioridade máxima. É o pedido novo e muda o fluxo de entrada do programa.

### L1 — A aba Editor abre direto o editor · Dono: Codex (`web/index.html`)

- Remover qualquer página, tela de boas-vindas ou passo anterior entre clicar na aba Editor (modo “Código”, renomeado para **Editor**) e ver o código.
- Ao abrir, o editor já aparece com arquivo aberto, lateral no estado salvo e painel no estado salvo.
- Se não houver pasta de trabalho nem arquivo, o aviso aparece **dentro da própria área do editor** — mensagem grande com o botão “Abrir pasta de trabalho…” — e não como uma página separada antes do editor.

Aceite: abrir o Codestudio e clicar em Editor mostra código (ou o aviso dentro do editor) em 1 clique, sem tela intermediária.

### L2 — Barra de pasta de trabalho sempre visível · Dono: Codex (`web/index.html`)

- Barra permanente no topo do Editor mostrando: nome da pasta, caminho completo, selo **“Aberta — pronta para trabalhar”**, botão grande **“Abrir pasta de trabalho…”** e botão **“Recentes”**.
- A barra não some ao recolher a lateral, ao entrar em tela cheia nem ao trocar de modo e voltar ao Editor.
- Sem pasta aberta, a barra mostra “Nenhuma pasta aberta” e o mesmo botão de abrir, no mesmo lugar.

Aceite: com qualquer pasta aberta, nome e caminho na barra batem com a pasta da árvore de arquivos.

### L3 — Abrir e trocar de pasta de trabalho · Dono: Claude (ponte/programa) + Codex (tela)

- “Abrir pasta de trabalho…” usa o seletor nativo de pastas do sistema (via ponte/Electron); na web, cai para o seletor já existente de abrir pasta, sem tela nova.
- Ao trocar de pasta, muda **tudo junto, de uma vez**: nome e caminho na barra, cabeçalho da lateral (“Pasta de trabalho”, no lugar de “Meus projetos”), árvore de arquivos, raiz do breadcrumb, caminho de trabalho do terminal e listas de arquivos recentes do projeto.
- Arquivos abertos de outra pasta não ficam misturados: as abas da pasta anterior fecham ou ficam marcadas como de outra pasta — nunca silenciosamente erradas.

Aceite: trocar de `meu-crm` para outra pasta e abrir o terminal mostra o `pwd` já na pasta nova.

### L4 — Recentes e última pasta lembrada · Dono: Codex (`web/index.html`)

- Menu **Recentes** com as últimas 5 pastas abertas; 1 clique troca a pasta de trabalho inteira (mesmo comportamento da L3).
- A última pasta usada fica salva e reabre automaticamente na próxima abertura do Codestudio, direto no Editor.
- Se a pasta salva não existir mais (apagada ou movida), o editor abre com o aviso da L1 dentro do editor e a pasta some dos recentes — sem erro e sem travar a abertura.

Aceite: fechar e reabrir o Codestudio volta na mesma pasta, no Editor, sem precisar escolher de novo.

### L5 — Comandos de workspace na paleta · Dono: Codex (`web/index.html`)

- Na paleta (`Ctrl+Shift+P`): “Abrir pasta de trabalho…”, “Trocar de pasta de trabalho” e uma entrada por pasta recente.
- O painel da barra de atividade correspondente mostra a pasta de trabalho e os seus arquivos, não uma lista genérica de projetos.

Aceite: dá para trocar de pasta sem o mouse, só pela paleta.

### L18 — Várias pastas na mesma workspace (multi-root) · Dono: Claude (ponte/programa) + Codex (tela)

- Além de trocar de pasta (L3), dá para **adicionar outra pasta à workspace atual** sem fechar a que já está aberta: “Adicionar pasta à workspace…” na barra de pasta de trabalho, na lateral e na paleta.
- Na lateral, cada pasta aparece como uma raiz separada, com o nome dela — por exemplo `meu-crm`, `site-pessoal`, `api-flask` — cada uma com a sua árvore, recolhível separadamente, e com opção de remover só aquela pasta da workspace (sem apagar nada do disco).
- A busca no projeto procura em **todas** as pastas da workspace; o resultado diz de qual pasta veio. O terminal deixa escolher em qual pasta rodar, e o Git mostra cada pasta separadamente, com a sua branch.
- O breadcrumb e as abas mostram sempre de qual pasta é o arquivo aberto, para não confundir dois `app.py` de pastas diferentes.
- Dá para **guardar o conjunto com um nome** (“Salvar workspace como…”) e reabrir todas as pastas juntas depois; os Recentes passam a guardar workspaces inteiras, além de pastas avulsas.

Aceite: com `meu-crm` e `site-pessoal` na mesma workspace, a lateral mostra as duas raízes, a busca acha arquivo nas duas, e fechar e reabrir o Codestudio volta com as duas abertas.

## Bloco 2 — Layout base em tela cheia

### L6 — Editor ocupa a tela toda · Dono: Codex (`web/index.html`)

- Trocar as alturas fixas (`.ide-editor .CodeMirror` em `440px`, lateral com `max-height: 560px`) por estrutura em flex com `100dvh`: barra de cima + corpo + painel + rodapé.
- O editor cresce e encolhe com a janela; em monitor grande não sobra faixa vazia, em tela pequena o código não fica espremido numa altura fixa.
- A lateral abre recolhida por padrão, para o editor já nascer em tela cheia.

Aceite: redimensionar a janela redimensiona o código junto, sem barra de rolagem da página.

### L7 — Zoom e tela cheia do editor · Dono: Codex (`web/index.html`)

- Controles A− / A+ visíveis acima do código, faixa de 14px a 28px, atalhos `Ctrl` + `+` / `Ctrl` + `−`, valor salvo entre sessões.
- Botão grande **“Tela cheia”**: esconde lateral, barra de atividade e barra de modos, deixa só o editor; vira “Sair da tela cheia” para voltar ao estado anterior exato (lateral e painel como estavam).

Aceite: A+ aumenta o código na hora e, depois de fechar e reabrir, o tamanho escolhido continua.

## Bloco 3 — Barra de cima, atividade, breadcrumb e rodapé

### L8 — Barra de cima em 3 grupos · Dono: Codex (`web/index.html`)

- Grupo 1: projeto e branch. Grupo 2: Executar / Depurar / Parar. Grupo 3: ferramentas, Code e Tela cheia.
- Os cerca de 17 controles atuais que não couberem vão para a paleta de comandos — acessíveis, mas fora da vista.
- A barra não quebra em duas linhas nem esconde botão no meio em janela estreita.

Aceite: em janela estreita, nenhum controle da barra de cima some sem estar na paleta.

### L9 — Barra de atividade de 50px · Dono: Codex (`web/index.html`)

- Coluna fina à esquerda, só ícones: Arquivos, Git, Busca e Pasta de trabalho/Projetos.
- Clicar num ícone troca o conteúdo da lateral sem fechar o editor; clicar de novo no mesmo ícone recolhe a lateral.

Aceite: dá para ir de Arquivos para Git e voltar sem perder o arquivo nem a posição do código.

### L10 — Breadcrumb sobre o editor · Dono: Codex (`web/index.html`)

- Linha acima do código: `pasta de trabalho › pasta › arquivo.py › função`, cada parte clicável (pasta abre a árvore nela, função rola até ela).
- A raiz do breadcrumb é a pasta de trabalho atual e muda junto na troca de pasta (L3).

Aceite: com `src/app.py` aberto na função `run()`, o breadcrumb mostra os 4 níveis certos.

### L11 — Rodapé completo · Dono: Codex (`web/index.html`)

- Rodapé de 28px, fonte legível (não 11px apertado, sem `overflow: hidden` cortando conteúdo): branch do Git clicável, erros e avisos clicáveis (abrem Problemas), linguagem, indentação, ambiente Python / `.venv` ativo e, à direita, botão **Publicar**.

Aceite: clicar no número de erros abre o painel em Problemas; clicar na branch abre o painel do Git.

## Bloco 4 — Modos, painel e abas

### L12 — Três modos salvos · Dono: Codex (`web/index.html`)

- Modos **Editor (Código) / Execução / Publicar**, substituindo o conjunto confuso de `solo-editor`, `solo-panel`, `solo-app` e afins.
- Cada modo lembra o seu estado: lateral aberta ou recolhida, painel aberto ou fechado, chat aberto ou fechado. O estado fica salvo e volta na próxima abertura.
- Execução recolhe a lateral e abre o Terminal com a saída do programa; Publicar abre a checklist do rascunho, a prévia do post e o histórico (ver L15).

Aceite: deixar Execução com painel aberto, ir ao Editor e voltar — o painel continua como foi deixado.

### L13 — Painel de baixo arrastável · Dono: Codex (`web/index.html`)

- Painel com Terminal / Saída / Problemas / Prévia, altura arrastável pela borda de cima e altura lembrada entre sessões e entre modos.

Aceite: arrastar o painel para mais alto, fechar e reabrir o Codestudio — a altura é a mesma.

### L14 — Abas legíveis · Dono: Codex (`web/index.html`)

- Aba com ponto bem visível quando o arquivo não está salvo e ✕ para fechar; o arquivo sujo continua identificável mesmo com muitas abas abertas.
- Ícone por linguagem em cada aba (Py, JS, HTML, SQL, Java), não um ícone genérico por família.

Aceite: editar sem salvar deixa o ponto visível de longe, e um `.sql` não tem o mesmo ícone de um `.py`.

## Bloco 5 — Publicar, tema e design system

### L15 — Modo Publicar numa tela só · Dono: Codex (`web/index.html`)

- Checklist do rascunho dizendo o que falta para publicar, prévia do site e prévia do post do X lado a lado, e histórico único com deploy do site e posts sociais juntos.
- A publicação em si continua automática como é hoje; a gravação continua focada no arquivo final da página ou do app pronto e funcionando, não em imagens aleatórias.

Aceite: um rascunho incompleto diz exatamente o que falta antes de o botão de publicar liberar.

### L16 — Cores nas variáveis e tema único · Dono: Codex (`web/index.html`)

- Trocar os hexadecimais soltos fora das variáveis (mais de 200 no código conferido) por `--bg`, `--surface`, `--primary` e as demais variáveis já existentes.
- Tema do editor e tema da interface passam a ser o mesmo: trocar claro/escuro/contraste muda os dois juntos.

Aceite: trocar o tema muda editor, lateral, painel e rodapé ao mesmo tempo, sem pedaço que fica na cor antiga.

### L17 — Densidade compacta / confortável · Dono: Codex (`web/index.html`)

- Alternância de densidade para lateral, abas e rodapé. O padrão é **confortável** (fonte e espaçamento grandes); compacta é opção, nunca o padrão.

Aceite: a densidade escolhida fica salva e não altera o tamanho da fonte do código (esse é o zoom da L7).

## Ordem de execução

| Ordem | Tarefas | Porquê primeiro |
| --- | --- | --- |
| 1 | L1–L5 + L18 — editor direto, workspace e várias pastas | Pedido novo; muda a entrada e o trabalho diário |
| 2 | L6–L7 — tela cheia e zoom | Acessibilidade; sustenta todo o resto do layout |
| 3 | L8, L11 — barra de cima e rodapé | Maior sensação de IDE com menos risco |
| 4 | L9–L10 — atividade e breadcrumb | Depende da lateral e da raiz do workspace prontas |
| 5 | L12–L14 — modos, painel e abas | Refino sobre a base já estável |
| 6 | L15–L17 — publicar, tema e densidade | Acabamento; não bloqueia o uso do editor |

Donos, como nas revisões anteriores: **Codex** faz as telas em `web/index.html`; **Claude** faz a parte de ponte e programa (seletor nativo de pastas da L3 e qualquer persistência fora da página). Item que toca os dois começa pelo Claude e termina no Codex.

## Verificação final

Checklist manual, na ordem, antes de considerar o layout aplicado:

- [ ] Abrir o Codestudio cai direto no Editor, com arquivo aberto e sem tela anterior
- [ ] Barra de pasta de trabalho visível, com nome, caminho e selo de aberta corretos
- [ ] “Abrir pasta de trabalho…” troca pasta, árvore, breadcrumb, terminal e lateral de uma vez
- [ ] Recentes troca de pasta em 1 clique e a última pasta reabre sozinha na próxima abertura
- [ ] Várias pastas na mesma workspace: lateral mostra cada raiz separada, busca acha nas duas, e reabrir volta com as duas abertas
- [ ] Pasta salva apagada não trava a abertura nem mostra erro — cai no aviso dentro do editor
- [ ] Editor em tela cheia por padrão; zoom A+ / A− funciona e fica salvo; Tela cheia esconde e restaura tudo
- [ ] Barra de cima em 3 grupos, sem botão sumido que não esteja na paleta
- [ ] Breadcrumb com pasta de trabalho › pasta › arquivo › função, clicável
- [ ] Rodapé com branch clicável, erros clicáveis, Python/`.venv` e botão Publicar
- [ ] Modos Editor / Execução / Publicar lembram o estado de cada um
- [ ] Painel arrastável com a altura lembrada; abas com ponto de não salvo e ícone por linguagem
- [ ] Tema claro/escuro muda a interface inteira de uma vez

## Fora deste escopo

- Entrevistas e partes de aluno/exame — fora do Codestudio atual, não entram neste layout.
- Refazer o que já funciona: editor dividido, minimapa, paleta de comandos e as abas do painel já existentes.
- Novos recursos de publicação além da tela única da L15 — a postagem automática continua como está hoje.
