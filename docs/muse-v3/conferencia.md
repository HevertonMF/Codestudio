# Conferência do Muse v3 no Linux

**25 passam e 16 não passam.** Critérios fora do escopo ou sem verificação completa contam como não passa. Base 57c6282. Cópia isolada em Xvfb com HOME temporário e ponte 8857. Suíte com outro HOME temporário.

[Editor](editor.png) · [Navegador](navegador.png) · [Barra](barra.png)

Referência à esquerda e Electron à direita em escala original. No navegador foi usada uma nova aba com favoritos de teste. Na comparação da barra, o recorte de código foi colocado abaixo da captura da janela nativa. A barra é uma página separada, sem classe es-programa.

## Cores e tokens

- **1. Passa** — Fundo `#080E19`, painéis `#0D1628`, painel elevado `#14213C`, linhas `#26365A` — exatos, sem "parecido".

  Fundo, painel, elevação e linha coincidem.

- **2. Passa** — Texto `#F4F7FC`, texto secundário `#B9C6DD`.

  Texto e apoio coincidem.

- **3. Não passa** — Violeta `#6B5EFF` só na ação principal; verde-água `#3DFFC0` só em estado bom, Publicar, cursor e foco; âmbar `#FFC24B` só em aviso/não salvo; vermelho `#FF7A7A` só em erro de verdade.

  A mostra usa cores por tipo, inclusive JS âmbar e HTML vermelho. PY violeta e CSS azul-claro seguem a paleta disponível. Executar violeta e Publicar verde seguem DESIGN.md.

- **4. Passa** — Código: palavras-chave `#B3A8FF`, funções `#8FD8FF`.

  CodeMirror usa os tokens de palavras-chave e funções.

- **5. Passa** — **Nenhum hex solto fora das variáveis.**

  Zero hex fora de variáveis nas linhas CSS adicionadas. O grep integral ainda encontra hex preexistentes em outros escopos do arquivo compartilhado.

- **6. Passa** — Sem gradiente decorativo, sem glassmorphism, sem brilho/glow, sem sombra suave em cartões. Profundidade só por camadas e linhas finas de 1px.

  Camadas sólidas e linhas internas sem desfoque nos componentes comparados.

## Composição (igual ao modelo, não "inspirada")

- **7. Passa** — Barra superior fina com Executar, Depurar, Salvar e A−/A+.

  Comandos originais preservados nos dois grupos superiores.

- **8. Passa** — Barra de atividades fina à esquerda; lateral de arquivos com selos de tipo; abas; breadcrumb; editor em altura total.

  Breadcrumb oculto conforme decisão expressa. Mantidos ícones de pasta e aba com tipo e nome.

- **9. Passa** — Painel inferior Terminal/Saída/Problemas; barra de estado com branch do Git, estado de salvo e Publicar.

  Painel inferior preservado, recolhido na captura. O projeto de teste sem Git mostra o estado correspondente.

- **10. Não passa** — Posições, proporções e hierarquia batem com o modelo lado a lado. Alinhamento à esquerda, nada de tudo centrado.

  A moldura real tem mais controles, minimapa e duas colunas à esquerda. Igualar a mostra exigiria retirar ou mover controles.

- **11. Passa** — **Esquema de hoje intacto** (contra o `codestudio-hoje-como-esta.html`): barrinha do Foco/música com 42px de altura e largura da janela, reprodutor dentro dela (botões 30×30px, ícones 17px, lista `clamp(110px,16vw,220px)`, volume 64px, janela 42×40px), sem painel separado; favoritos em menu de até 420px, sem faixa esticada. Só o acabamento melhorou — nada mudou de lugar nem de tamanho.

  Barra de 1440 × 42, Foco ativo com 68,45 px, botões de 30, SVG de 17, lista de 220, volume de 64 e janela de 42 × 40. Menu medido em 420. Os alvos do editor cresceram para o mínimo solicitado.

## Polimento visível (depois, não antes)

- **12. Passa** — **A diferença vê-se de imediato** ao comparar a tela real com o "antes" da mostra: se parecer igual, não passa — polimento invisível foi rejeitado pelo Heverton.

  Selos preenchidos e seleção com contorno e faixa se distinguem do antes.

- **13. Passa** — Contraste e hierarquia fortes: títulos/ações em off-white forte, secundário legível mas recuado, sem letra pequena cinzenta.

  Ações fortes, texto secundário legível e campos escuros.

- **14. Passa** — Estado ativo inconfundível: aba ativa e arquivo selecionado em violeta, Foco ligado com sinal claro, hover/ativo/foco de 3px evidentes.

  Seleção, aba, temporizador, hover de favoritos e foco verificados.

- **15. Não passa** — Alinhamento à grelha: espaçamentos consistentes, respiro entre grupos, ícones do mesmo tamanho/peso/alinhamento, selos de tipo numa coluna, ponto de não salvo na mesma coluna.

  Mesmo recuo por nível, sem alinhar arquivos de níveis distintos. A árvore real mantém recuos e ícones diferentes da mostra.

- **16. Passa** — Código legível: sintaxe clara, linha atual marcada, cursor em bloco verde-água bem visível.

  Linha 11 marcada e cursor em bloco verificados.

- **17. Passa** — Zonas separadas com clareza por linhas finas e tons de painel, cantos consistentes — sem gradiente, sem brilho, sem elementos novos inventados.

  Bordas e painéis distintos.

## Componentes

- **18. Passa** — Botões: um principal por tela, secundário para o resto, perigo só para apagar, desligado apagado e sem clique.

  Executar em destaque e secundários preservados. Navegação indisponível desabilitada.

- **19. Não passa** — Abas: ativa com risca violeta, prévia em itálico, não salva com ponto âmbar — legível sem depender só da cor.

  Sem estado de prévia identificável na aba de arquivo. Risca e ponto funcionam.

- **20. Não passa** — Um único botão ⋯ por linha da árvore, à direita, sem empurrar o nome; nenhum ícone solto na linha; mesmo menu no clique direito (pasta: Novo arquivo/Nova pasta/Renomear/Apagar; arquivo: Renomear/Apagar para a lixeira do projeto, com Desfazer).

  Um botão por linha, com menu de renomear e apagar. Clique direito não abriu o mesmo menu.

- **21. Passa** — Diálogo de confirmação em português claro antes de coisa sem volta, com Cancelar sempre à mão.

  Ao apagar app.py apareceu aviso da lixeira com Cancelar e Confirmar. Teste cancelado.

- **22. Não passa** — Etiqueta de pendências: "Pendências: 0" quieta sem pendências (nenhum painel tapando a tela); com pendências, âmbar e cada uma com ação clara.

  Etiqueta e ações de orquestração fora do escopo.

- **23. Não passa** — Cartão de agente: nome, papel e estado em palavras.

  Cartão de agente fora do escopo.

- **24. Passa** — Busca com letra grande, borda visível e foco verde-água.

  Busca de 19 px, altura 44 e foco verde-água de 3 px.

- **25. Não passa** — Interruptor: posição + palavra dizem o estado.

  Preferências usam caixas de seleção e listas. O interruptor da galeria exigiria outro controle.

- **26. Não passa** — Erro em português simples: o que aconteceu, por quê, o que fazer; sem código de erro cru.

  CSS não garante o conteúdo das mensagens de erro.

## Estados (sinal + texto, nunca só cor)

- **27. Não passa** — ◐ A trabalhar, ○ À espera, ✓ Terminou, ✕ Falhou com motivo em português simples, ⇄ Conflito.

  Os cinco estados de agente e conflito exigem dados e texto da aplicação.

- **28. Passa** — ● Não salvo: ponto âmbar na aba, na árvore e na barra de estado ao mesmo tempo. ✓ Salvo: "Tudo salvo" quieto, sem janela no meio.

  Alteração em rotas.py mostrou três pontos. Ctrl+S exibiu ✓ Tudo salvo.

## Tipografia e espaçamento

- **29. Não passa** — 44px título de seção (Space Grotesk), 22px título de painel, 19px interface/leitura, 17px código (JetBrains Mono, A−/A+ funciona), 15,5px barra de estado, nada de leitura abaixo de 15px.

  Código 17 → 18 → 17. Selos com 15,015 px por padrão. A interface mantém controles de 16,5 px e tamanhos menores configuráveis.

- **30. Não passa** — Espaçamentos só da grade 4/8/12/16/24/32/48.

  Espaçamentos herdados e proporcionais não seguem exclusivamente a grade.

- **31. Não passa** — Raios: 4px selos, 6px botões, 8px abas/campos, 10px cartões/diálogos, 999px etiquetas/interruptor.

  Selos de 4 e abas de 8. Permanecem raios herdados, inclusive na árvore.

## Acessibilidade

- **32. Passa** — Foco visível: contorno verde-água de 3px, separado do controle, em botões, abas e linhas da árvore (testar com Tab).

  Tab mostrou 3 px verde-água em ações, árvore e aba. Contorno interno nas áreas com rolagem.

- **33. Não passa** — Nada clicável abaixo de 44px de altura; ⋯ com 44×44px. **Exceção:** a barrinha de 42px e os botões de 30px dentro dela ficam como estão hoje — não é "não passa", é o pedido.

  Botões e summaries visíveis no editor e no menu testados com mínimo 44. Reticências 44 × 44. Sem certificação de todos os controles secundários e diálogos.

- **34. Não passa** — Contraste: texto sobre fundo 18,0:1; verde-água sobre fundo 15,0:1; secundário sobre painel 10,5:1; branco sobre violeta 4,5:1 (só no botão violeta).

  Ratios calculados de 17,9884, 14,9594, 10,4812 e 4,4966. Arredondam para os números do modelo, mas branco sobre violeta fica abaixo de 4,5 sem arredondar.

- **35. Não passa** — Estado nunca comunicado só por cor.

  O aleatório do reprodutor mantém o mesmo ícone nos dois estados. Há aria-pressed e título, mas não palavra visível.

## O que não podia mudar

- **36. Passa** — Site intacto (só o programa de Linux mudou).

  Estilos limitados ao programa e à janela nativa. Conteúdo após o style idêntico à main.

- **37. Passa** — Tema claro e alto contraste intactos.

  Comparação de fonte, cor, fundo, borda, padding, altura, largura e sombra de 327 elementos por tema sem divergências.

- **38. Passa** — Nada já feito foi retirado ou modificado sem autorização do Heverton, com a lista do que sai apresentada antes.

  Nenhuma remoção ou reordenação. Tamanhos mínimos aplicados conforme instrução.

- **39. Passa** — `DESIGN.md` guardado na raiz do projeto.

  Arquivo equivalente ao pacote após normalização de fim de linha.

- **40. Passa** — Trabalho em commits git, um por passo.

  Commits por etapa no branch design-v3.

- **41. Passa** — Suite completa de testes verde (ou só as falhas antigas já conhecidas, listadas por nome).

  Node 546 passaram, 16 pulados e 3 falhas antigas. Python 42 de 42. Falhas em anotaciones_telas.test.mjs linha 13 e layout_programa_telas.test.mjs linhas 38 e 51.
