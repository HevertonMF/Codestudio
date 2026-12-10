# Revisão Muse 6 — CRM leva 2 (10/12/2026)

Base: commit `7d75b98`. Escopo: `scripts/crm_modelos.mjs`, `crm_facturas.mjs`,
`crm_informes.mjs`, `crm_ia.mjs` e as telas do CRM em `web/index.html`.
Método: código rodado na máquina do Muse (Node v24.22.1), com HOME falso
e Ollama falso em 127.0.0.1; nada tocou o HOME real nem a rede externa.

Base de testes existente: `scripts/pruebas_crm.mjs` — **58 passam, 0 falham**
em HOME fresco (os 2 blocos de migração por `git show` são pulados sem
histórico git; o TAREFAS.md fala em 65, mas a contagem observada é de
58 passos registados). Suíte `pruebas/`: 99 Node + 11 Python passam.

Para cada bug confirmado há um teste em `pruebas/` marcado
`{ todo: "bug: ..." }` — falha hoje e deve passar quando o bug for corrigido.
Nenhum arquivo do produto foi alterado nesta revisão.

**Prioridade: R6-1 e R6-2 antes de usar o CRM com clientes pagantes.**

## Bugs confirmados

### R6-1 — ALTA — Anular uma fatura PAGA deixa o pagamento contado como recebido para sempre
- Arquivos: `scripts/crm_facturas.mjs:191` (`anular`), `scripts/crm_informes.mjs:59` (`resumen`).
- Cenário: fatura de €100 + 21% IVA = €121,00, emitida (`A-2026-0001`),
  paga e depois anulada com motivo. A retificativa `R-2026-0001` negativa
  é emitida e a original fica `anulada`, mas o pago ligado não é tocado.
  `resumen` passa a `facturado.total = 0` e continua com `cobrado = 12100`
  (e `pagos.resumen.recibido = 12100`). Não há fluxo de reembolso:
  pagar a retificativa dá 409 e `guardarPago` rejeita importe negativo.
- Nuance: só afeta faturas **com processo** (o pago também vai para a
  tabela `pagos` via `guardarPago` em `pagar`). Sem processo, o cobrado
  para de contar após a anulação porque o estado deixa de ser `pagada`.
- Correção sugerida: ao anular uma fatura paga, marcar o pago como
  reembolsado/devolvido (ou exigir a confirmação do reembolso no diálogo)
  e excluir pagos reembolsados do `resumen` e de `pagos.resumen`.
  A tela de anulação deve avisar que há um pagamento ligado.
- Dono sugerido: Claude (ponte); GPT (texto do diálogo).
- Teste: `pruebas/crm_facturas.test.mjs` — R6-1 (anular paga → cobrado 0).

### R6-2 — MÉDIA — IA: a data de nascimento vaza quando está nas notas do processo
- Arquivo: `scripts/crm_ia.mjs:84` (`crearSeudonimos`), `:147` (`contexto`).
- Cenário: cliente com `nacimiento: 1985-03-15` e notas do processo com
  "Ana nasceu em 1985-03-15. Contactar Li em ana.li@example.com...".
  O prompt enviado ao Ollama local contém `1985-03-15` em claro.
  O comentário da linha 13 promete que nascimento/observações não são
  enviados — isso só vale para os campos em si; a data vaza quando
  aparece no texto das notas (ou da indicação), porque `contexto()`
  inclui `Notas: ${p.notas}` inteiro e `ocultar()` não tem regra para ela.
- Correção sugerida: acrescentar a data de nascimento (e as observações
  do cliente, quando existirem) como regra de `crearSeudonimos`, ou
  remover/mascarar datas no `contexto()` antes de enviar.
- Dono sugerido: Claude (ponte).
- Teste: `pruebas/crm_ia.test.mjs` — R6-2 (Ollama falso em 127.0.0.1;
  o prompt não contém a data).

### R6-3 — MÉDIA — Dá para emitir e "pagar" uma fatura de total negativo
- Arquivos: `scripts/crm_facturas.mjs:158` (`emitir`), `:175` (`pagar`).
- Cenário: linha com preço `-5000` (IVA 21%) → emitida como
  `A-2026-0002` com total `-6050` → `pagar` devolve 200 e a fatura fica
  `pagada`. `emitir` não valida `total > 0` e `pagar` só exige estado
  `emitida`. Com processo, o mesmo caminho falha com um 400 confuso
  porque `guardarPago` rejeita importe negativo (`entero` com `min = 0`,
  `scripts/crm_local.mjs:720`) — comportamento inconsistente entre os
  dois casos.
- Correção sugerida: `emitir` rejeita total ≤ 0 (400 `datos`) e `pagar`
  rejeita total ≤ 0 (409), com mensagem própria.
- Dono sugerido: Claude (ponte).
- Teste: `pruebas/crm_facturas.test.mjs` — R6-3 (emitir e pagar).

### R6-4 — BAIXA — IA: palavra de 2 letras do nome vaza quando está sozinha
- Arquivo: `scripts/crm_ia.mjs:94` (`crearSeudonimos`).
- Cenário: cliente "Ana Li Bo", notas com "Contactar Li em ...".
  O nome completo é substituído por `[CLIENTE]`, mas a regra de
  palavras só cobre `length >= 3`, por isso o "Li" isolado fica em
  claro no prompt (o `agregar()` em si aceita a partir de 2 letras).
- Correção sugerida: baixar o limite da regra de palavras para 2
  letras, com cuidado para não mascarar palavras comuns de 2 letras
  (ex.: avaliar falso positivo antes de aplicar em nomes curtos).
- Dono sugerido: Claude (ponte).
- Teste: `pruebas/crm_ia.test.mjs` — R6-4.

### R6-5 — BAIXA — A ficha da fatura emitida não mostra motivo, retificativa nem pagamento
- Arquivo: `web/index.html:26240` (`mostrarFacturaEmitidaCrm`).
- Cenário: a tela mostra código, estado, data, cliente, linhas e
  importes, mas ignora `factura.motivo`, `factura.rectificativa` e
  `factura.pago`, que `facturas:obtener` já devolve (`filaAFactura`
  com `completo = true`, `scripts/crm_facturas.mjs:51-55`). Uma fatura
  anulada não mostra por que foi anulada nem a sua retificativa.
- Correção sugerida: mostrar motivo, código da retificativa e
  data/método do pagamento na ficha.
- Dono sugerido: GPT (telas).
- Teste: `pruebas/crm_telas.test.mjs` — R6-5 (checa o código da tela).

### R6-6 — BAIXA — O histórico não mostra o detalhe (a auditoria da IA é invisível)
- Arquivo: `web/index.html:27122` (`mostrarHistorialCrm`).
- Cenário: a tela só usa `evento.resumen` e `evento.texto`;
  `evento.detalle` nunca é exibido, embora a ponte o guarde cifrado
  e devolva (ex.: `IA: resumen`, mudanças de estado do processo).
- Correção sugerida: mostrar `evento.detalle` abaixo do resumo.
- Dono sugerido: GPT (telas).
- Teste: `pruebas/crm_telas.test.mjs` — R6-6 (checa o código da tela).

### R6-7 — BAIXA — Os erros da IA na tela são todos genéricos
- Arquivo: `web/index.html:25595` (`avisoCrm`).
- Cenário: `avisoCrm` traduz `sin_consentimiento`, mas
  `ia_no_disponible` (503), `ia_tiempo` (504), `ia_respuesta_grande`
  (502) e `sin_modelo_local` (503) — códigos que a ponte já devolve
  (`scripts/crm_ia.mjs`) — caem no genérico "Não foi possível concluir
  a operação no CRM.". A pessoa não sabe se o Ollama está fora do ar,
  lento ou sem modelo local.
- Correção sugerida: traduzir cada código da IA com uma mensagem própria
  (Ollama indisponível / tempo esgotado / resposta grande demais /
  sem modelo local).
- Dono sugerido: GPT (telas).
- Teste: `pruebas/crm_telas.test.mjs` — R6-7 (checa o código da tela).

### R6-8 — BAIXA — A exportação RGPD do cliente não inclui o conteúdo dos documentos
- Arquivos: `scripts/crm_local.mjs:502` (`exportarCliente`), `:668`
  (`filaADocumento`).
- Cenário: `exportarCliente` devolve os documentos só com metadados
  (`id`, `procesoId`, `nombre`, `tipo`, `tamano`, `creado`), embora o
  comentário prometa "todo lo del cliente en un JSON legible". Para
  levar os arquivos, a pessoa precisa baixar um a um.
- Correção sugerida: incluir o conteúdo decifrado (base64) na
  exportação, ou avisar na tela que a exportação não inclui os arquivos.
- Dono sugerido: Claude (ponte); GPT (aviso na tela, se for essa a via).
- Teste: `pruebas/crm_rgpd.test.mjs` — R6-8.

### R6-9 — BAIXA — A lista de cópias não tem botão para apagar uma cópia
- Arquivos: `web/index.html:27147` (`mostrarCopiasCrm`),
  `scripts/crm_local.mjs:1055` (`copia:borrar`).
- Cenário: a tela de Configurações lista as cópias `.crmbak` e só
  oferece "Restaurar cópia…" em cada uma. A ponte já tem
  `copia:borrar` (exige `confirmado:true`), mas não há botão que a
  chame — uma cópia antiga só sai apagando o arquivo à mão. O
  coordenador confirmou em 10/12 que a falta do botão não é intencional.
- Correção sugerida: botão "Apagar cópia" por cópia, com confirmação
  (o apagar é destrutivo; a restauração já pede `RESTAURAR`).
- Dono sugerido: GPT (telas).
- Teste: `pruebas/crm_telas.test.mjs` — R6-9 (checa o código da tela).


## Verificado e sem problema

- Numeração sem buracos por série e ano (`BEGIN IMMEDIATE` + número
  calculado); `fecha_anterior` 409 sem gastar número.
- IVA/IRPF por linha em centavos (BigInt, meio arredonda para longe de zero).
- CSV com `;` + BOM, `O_EXCL` 0600, `= + - @ tab CR` com apóstrofo
  (anti-fórmula); importes escritos pelo próprio módulo saem como número.
- Retificativa: anular/pagar bloqueados com 409; série `R` reservada.
- Retenção legal: apagar cliente com fatura emitida/paga/anulada/
  retificativa dá 409 `tiene_facturas`; rascunhos são apagados em cascata.
- IA só local (`127.0.0.1:11434`, fixo no código), consentimento antes de
  qualquer chamada, sem modelo local → 503 `sin_modelo_local` sem enviar
  nada; pseudonimização de nome, documento, telefone, e-mail, endereço
  e expediente em todo o texto (notas, nomes de arquivo, indicação).
- Trimestre: a tela já mostra o aviso informativo mesmo que a ponte
  não o devolva; os valores são só informativos (não entregam 303/130).
- Esquema 3: migração idempotente; bancos e cópias `.crmbak` das levas
  1 e 2 abrem e convertem.
- Cifrado por campo com AAD `tabela:campo:id`; nada em claro no `crm.db`
  nos testes existentes (leitura binária + `strings`); nacionalidade
  vai para o modelo local por desenho (não é fuga para fora do PC).

## Observações (não são bugs confirmados)

- `esModeloRemoto` só apanha `-cloud`/`:cloud` no fim do nome; um modelo
  como `x-cloud:8b` pode passar como local, a menos que `/api/show`
  devolva campos `remote_*`. Não confirmado contra um Ollama real;
  endurecer a checagem seria prudente.
- Cancelar o seletor de pasta em "Exportar CSV" não mostra nada na tela
  (`web/index.html:26338`: se `cancelado`, o texto fica vazio). Cosmético.
- `trimestre` monta a data final como dia 31 em todos os meses
  (`scripts/crm_informes.mjs:74-85`); como a comparação é por string e
  nenhum mês tem dia > 31, o filtro não erra — parece intencional.
