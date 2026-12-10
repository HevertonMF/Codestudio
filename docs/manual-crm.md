# Manual do CRM da assessoria — Codestudio

> **Baseado só no código do commit 7d75b98.**
> Fontes: `scripts/crm_local.mjs`, `scripts/crm_modelos.mjs`, `scripts/crm_facturas.mjs`,
> `scripts/crm_informes.mjs`, `scripts/crm_ia.mjs`, `scripts/pruebas_crm.mjs`
> (65 testes) e as telas do CRM em `web/index.html` (a partir da linha 25556).
> Onde uma função pedida não existe no código, está escrito
> **“não encontrado no código”** — não foi inventada.
> As referências `ficheiro:linha` são do commit 7d75b98; as rotas são
> `POST /pc/crm/<grupo>` com `{accion, …}` (`scripts/crm_local.mjs:1033-1093`).

## Para que serve, em uma frase

O CRM é a agenda da assessoria de imigração em Espanha dentro do Codestudio:
clientes, processos de extranjería, prazos, documentos, pagamentos, faturas
espanholas, modelos de contrato, relatórios e um assistente de IA que só roda
neste PC — tudo guardado cifrado no próprio PC, sem ir para a internet.

## Onde fica e como se entra

- **Só no programa do Codestudio para Linux.** As telas do CRM só existem na
  vista nativa (`web/index.html:5496`, `25557-25805`): na versão web o CRM
  não abre — `pedirCrm` lança `cancelado_crm` sem `window.codestudioNativo`
  (`web/index.html:25611-25612`).
- **Sem conta na nuvem.** Não há login de utilizador nem vários utilizadores:
  quem abre o programa neste PC e sabe a senha mestra abre o cofre.
- **Dados no PC:** `~/.local/share/codestudio-crm/` (`scripts/crm_local.mjs:45-48`):
  `crm.db` (SQLite), `docs/<id>.bin` (documentos cifrados) e `copias/*.crmbak`.
  Pasta 0700 e ficheiros 0600. Nada disto vai para Git nem para nenhum projeto.
- **Menu do CRM** (`web/index.html:25783-25805`): Clientes, Processos (kanban),
  Prazos, Dados da assessoria, Modelos, Faturas, Relatórios e Configurações
  do CRM (cópias de segurança). A ficha de cada cliente tem as abas Dados,
  Processos, Documentos, Pagamentos, Faturas e Histórico
  (`web/index.html:26589-26610`).
- **Exige Node 22** para o SQLite embutido: sem `node:sqlite` a ponte responde
  `503 sin_sqlite` (`scripts/crm_local.mjs:75-83`). No Electron/Node 20 o CRM
  não abre.

---

## 1. Cofre e senha mestra

### 1.1 O que é o cofre

Todos os dados do CRM vivem dentro de um cofre cifrado. A chave mestra é
transformada com **scrypt (N=2¹⁷, r=8, p=1, sal aleatória de 16 bytes)**
numa chave **AES-256-GCM** que existe **só na memória** do processo do
ajudante local (`scripts/crm_local.mjs:50`, `164-193`). A senha mestra nunca
é guardada nem registada em lado nenhum.

### 1.2 Criar o cofre — primeiro uso

1. Abra a vista do CRM. Como ainda não há cofre, aparece “Criar cofre do CRM”
   (`web/index.html:25713-25728`).
2. Escreva a senha mestra **duas vezes** (a tela exige que sejam iguais).
3. **Mínimo de 12 caracteres** (`scripts/crm_local.mjs:51`, `209-212`;
   erro `clave_corta`, 400). Máximo de 1024 caracteres.
4. A criação devolve `sinRecuperacion: true` e o aviso
   “No hay recuperación de la clave maestra…” (`scripts/crm_local.mjs:56`).

> **Não há recuperação de senha. Não existe “esqueci a senha”, pergunta
> secreta nem e-mail de recuperação — não encontrado no código.**
> Se esquecer a senha mestra, os dados do CRM não se podem abrir.
> Guarde a senha num gestor de senhas, fora deste PC, antes de criar
> qualquer cliente. Criar o cofre duas vezes dá erro 409 `existe`.

### 1.3 Abrir e bloquear

- **Abrir:** escreva a senha mestra na tela “Abrir cofre”. Com a senha certa
  o cofre abre e a tela mostra o bloqueio automático (`web/index.html:25633-25645`).
- **Bloqueio automático após 15 minutos sem uso** (`INACTIVIDAD`, `scripts/crm_local.mjs:52`;
  verificado a cada 30 s, linha 195). O botão “Bloquear agora” está na barra
  de estado do programa (`web/index.html:25648-25660`, `27160-27163`).
- **Ao reiniciar o ajudante/programa o cofre fecha** — a chave só vive em memória.
- **Sem o cofre aberto, quase tudo responde `423 cerrado`**
  (`scripts/crm_local.mjs:188-191`, `1077-1083`). Só funcionam sem o cofre:
  ver o estado, criar, abrir, fechar e importar uma cópia quando ainda não
  há cofre (`SIN_LLAVE`, linha 1085).

### 1.4 Senha errada — espera crescente

Após **5 erros seguidos**, o cofre impõe uma espera: **30 s, depois 60 s,
120 s… até 1 hora** (`scripts/crm_local.mjs:230-245`). A contagem fica
guardada no banco, por isso **reiniciar não apaga a espera**.
Erros possíveis: `401 clave` (com `intentosAntesDeEspera`) e `429 espera`
(com `segundos`). Não há bloqueio permanente nem aviso por e-mail.

### 1.5 O que fica cifrado e o que fica em claro

Cifrado campo a campo (AES-256-GCM, nonce aleatório de 12 bytes,
AAD `tabela:campo:id`, para um valor não poder ser movido para outra linha)
(`scripts/crm_local.mjs:167-186`): praticamente tudo o que diz algo do
cliente ou do caso — nome, apelidos, idioma, consentimento, documento,
nacionalidade, nascimento, telefone, e-mail, morada, observações; tipo,
estado, expediente, oficina, datas, honorários e notas do processo;
título e tipo do prazo; nome, tipo MIME e conteúdo do documento; conceito,
valor, data e método do pagamento; nota de atendimento e detalhe do
histórico; checklist, lista de tipos editados e dados da assessoria.

Em claro ficam só: ids aleatórios, datas técnicas (`creado`/`actualizado`,
data de cada evento do histórico), a data `vence` dos prazos (para ordenar
e filtrar em SQL), as marcas feito/pago, o tamanho dos documentos, o estado
da fatura e, no histórico, entidade/ação e um `resumen` genérico fixo
(“Cliente creado”, “Estado cambiado”, “Documento adjuntado”…), sem nenhum dado.
Os 65 testes de `scripts/pruebas_crm.mjs` verificam por leitura binária e
`strings` que nenhum desses dados aparece em claro em `crm.db`.

**Limite conhecido:** o jornal apagado de uma migração pode deixar páginas
antigas nos blocos livres do disco, fora do SQLite (nota em `TAREFAS.md`,
secção do cifrado ampliado). Apagar dentro do CRM usa `PRAGMA secure_delete = ON`
(`scripts/crm_local.mjs:141`), mas isso não apaga cópias `.crmbak` antigas
(ver capítulo 9).

Rotas: `POST /pc/crm/cofre` — `estado`, `crear`, `abrir`, `cerrar`
(`scripts/crm_local.mjs:1038-1043`).

---

## 2. Clientes e RGPD

### 2.1 Criar e editar um cliente

Menu Clientes → “Novo cliente” (`web/index.html:26468-26535`). Campos da ficha
(`scripts/crm_local.mjs:396-419`):

| Campo | Regra no código |
|---|---|
| Nome | obrigatório, até 120 caracteres |
| Apelidos | até 160 caracteres |
| Documento | tipo: passaporte, NIE, DNI ou outro; número até 40 caracteres |
| Nacionalidade | até 80 caracteres |
| Nascimento | data `AAAA-MM-DD` |
| Telefone | até 40 caracteres; tem de começar por `+` ou dígito |
| E-mail | até 254 caracteres; tem de ter formato de e-mail |
| Morada | até 400 caracteres |
| Idioma de atendimento | até 40 caracteres, texto livre |
| Observações | até 20 000 caracteres |
| Consentimento RGPD | **data, finalidade e versão — os três obrigatórios na tela** (`web/index.html:26561-26565`) |
| Consentimento para IA local | interruptor sim/não (ver capítulo 8) |

O cliente recebe um **id aleatório de 16 caracteres**
(`scripts/crm_local.mjs:259-260`). Não há número de cliente sequencial nem
campo de NIF próprio do cliente além do documento.

### 2.2 Procurar clientes

A lista mostra nome, quantos processos tem e quantos estão ativos
(`scripts/crm_local.mjs:444-468`). A busca (sem acentos, sem maiúsculas)
procura no nome e, também, no número do documento, telefone e e-mail.
Não há busca por expediente, oficina ou nacionalidade na lista de clientes —
o expediente procura-se dentro dos processos.

### 2.3 Histórico e notas de atendimento

Cada cliente tem a aba Histórico (`web/index.html:27120-27145`):
- **“Nova nota de atendimento”** — texto até 20 000 caracteres, cifrado.
- O histórico regista automaticamente criações, edições, mudanças de estado,
  documentos, pagamentos, faturas e uso da IA, com data e hora.
- O `resumen` visível em claro é sempre um texto genérico fixo; o detalhe
  concreto (por exemplo, “arraigo social: documentación → presentado”)
  fica cifrado (`scripts/crm_local.mjs:351-378`).

**Não encontrado no código:** enviar a nota ou o histórico por e-mail,
imprimir o histórico, ou filtrar o histórico por data/tipo.

### 2.4 Exportar os dados de um cliente (RGPD — acesso e portabilidade)

Na aba Dados da ficha há **“Exportar dados do cliente (RGPD)”**
(`web/index.html:26614-26617`). Descarrega um ficheiro `cliente-rgpd.json`
com tudo do cliente em JSON legível: ficha, processos, prazos, pagamentos,
documentos (metadados), faturas e histórico (`scripts/crm_local.mjs:502-515`,
`exportarCliente`). Use-o antes de apagar um cliente com faturas (ver 2.5)
e quando um cliente pedir uma cópia dos seus dados.

### 2.5 Apagar um cliente (RGPD — direito de supressão)

1. Na aba Dados, clique em “Apagar cliente”.
2. A tela pede para **escrever o nome completo do cliente** exatamente como
   está no cadastro e depois confirmar (`web/index.html:26618-26635`).
3. O servidor exige `confirmado: true` e apaga de verdade: cliente,
   processos, prazos, pagamentos, documentos (ficheiros `.bin` apagados
   depois de postos a zeros), rascunhos de fatura e histórico
   (`scripts/crm_local.mjs:479-500`). Fica só um evento anónimo
   “cliente borrado” para auditoria, sem nome nem dados.

**Retenção legal — a exceção:** um cliente com **faturas emitidas, pagas,
anuladas ou retificativas não se apaga**: a resposta é `409 tiene_facturas`
com `{facturas: n}` (`scripts/crm_local.mjs:479-500`). Exporte primeiro
(`exportarCliente` ou o CSV de faturas, capítulo 7) e conserve as faturas
pelo prazo legal. Só os rascunhos de fatura são apagados em cascata.

**Limite importante:** as cópias `.crmbak` anteriores **ainda contêm o
cliente apagado** até rodarem (só ficam as 10 últimas) ou serem apagadas
em “Configurações do CRM” (capítulo 9). Apagar no CRM não apaga as cópias.

### 2.6 O que o CRM não verifica

- **Não valida NIF/NIE/passaporte espanhol** (só o formato geral do
  documento e, na assessoria, o NIF com 8–15 caracteres alfanuméricos).
- **Não verifica se o e-mail ou o telefone existem** — só o formato.
- **Não deteta clientes duplicados:** pode criar dois clientes com o mesmo
  nome e documento; não há aviso de duplicado no código.

---

## 3. Processos e prazos

### 3.1 Tipos e estados de processo

Tipos iniciais (`scripts/crm_local.mjs:301-303`, editáveis — ver 3.3):
arraigo social, arraigo laboral, arraigo familiar, arraigo sociolaboral,
arraigo socioformativo, reagrupación familiar, estancia por estudios,
residencia no lucrativa, nómada digital, tarjeta familiar UE,
nacionalidad española, homologación/equivalencia de títulos, renovación,
NIE/TIE, recurso, outro.

Estados (`scripts/crm_local.mjs:304`): consulta, documentación, presentado,
requerimiento, resuelto favorable, resuelto desfavorable, recurso, archivado.
Consideram-se **fechados** para a contagem de “ativos”: archivado,
resuelto favorable e resuelto desfavorable (`scripts/crm_local.mjs:442`).

Campos do processo (`scripts/crm_local.mjs:525-556`): tipo, estado,
expediente (até 80 caracteres), oficina (até 160), datas de início,
apresentação e resolução (`AAAA-MM-DD`), honorários (em cêntimos, inteiro)
e notas (até 20 000 caracteres). O processo pertence sempre a um cliente;
não se pode mudar o processo de cliente depois de criado (dá erro 400).

### 3.2 Kanban e lista

A vista Processos é um quadro kanban por estado (`web/index.html:26672-26735`):
arraste um processo de uma coluna para outra para mudar o estado — a
mudança fica registada no histórico. Pode filtrar por estado e por tipo.
Não há ordenação manual nem limite de processos por cliente no código.

### 3.3 Editar os tipos de processo

Em Processos, a ação `procesos:tipos` (`scripts/crm_local.mjs:589-596`)
permite substituir a lista de tipos (até 100 tipos, até 80 caracteres cada).
A lista editada fica cifrada em `meta`. Atenção: os processos já criados
mantêm o tipo antigo como texto; mudar a lista não renomeia processos.

### 3.4 Prazos — “O meu dia”

Um prazo tem título (obrigatório, até 300 caracteres), data e hora
(`AAAA-MM-DD` ou `AAAA-MM-DDTHH:MM`; só a data vale como fim do dia),
tipo (requerimiento, cita, renovación, recurso, outro) e feito/pendente
(`scripts/crm_local.mjs:598-651`).

- **“O meu dia” / “Prazos da assessoria”:** na vista inicial do programa,
  o painel mostra os prazos próximos (`web/index.html:26917-26948`) usando
  `plazos:proximos` — por defeito os próximos **14 dias** e os já vencidos
  sem fazer (`scripts/crm_local.mjs:633-638`; `dias` pode ir de 0 a 366).
- **Vista Prazos:** lista todos os prazos ordenados pela data de vencimento,
  com filtros por processo, período e feito/pendente
  (`scripts/crm_local.mjs:623-631`, `web/index.html:26888-26915`).
  Marcar um prazo como feito (ou voltar a pendente) fica no histórico.
- **Não encontrado no código:** lembretes automáticos, notificações,
  envio de e-mail/SMS/WhatsApp ao cliente ou à assessoria quando um prazo
  se aproxima, e sincronização com calendário (Google/Outlook). O CRM só
  **mostra** os prazos; é preciso abrir o programa para os ver.

### 3.5 Pagamentos de um processo

Na aba Pagamentos da ficha do cliente (`web/index.html:27060-27110`):
- Cada pagamento tem conceito (obrigatório, até 300 caracteres), valor em
  euros (guardado em **cêntimos, inteiro**), data (`AAAA-MM-DD`), método
  (texto livre até 60 caracteres, por exemplo “transferencia”, “bizum”)
  e pago/pendente (`scripts/crm_local.mjs:711-746`).
- O resumo do mês mostra recebido, pendente, número de pagamentos e total
  pendente (`pagos:resumen`, `scripts/crm_local.mjs:746-758`; mês `AAAA-MM`,
  por defeito o mês atual).
- Os pagamentos de uma fatura com processo também aparecem aqui (ver 5.5).
- **Não encontrado no código:** ligar o pagamento a uma conta bancária,
  importar extratos, conciliação bancária, recibos em PDF separados, ou
  lembrar pagamentos em atraso.

### 3.6 Checklist de documentos por tipo de processo

Cada tipo de processo tem uma lista de partida de documentos exigidos
(`scripts/crm_local.mjs:308-327`) — por exemplo, para arraigo social:
passaporte completo em vigor, formulário oficial (modelo EX) assinado,
justificante da taxa (modelo 790), certificado de empadronamiento
histórico, antecedentes penais apostilados e traduzidos, informe de
inserção social e contrato de trabalho ou meios económicos.
A lista pode ser editada por tipo (`procesos:requisitos`,
`scripts/crm_local.mjs:331-349`; até 100 itens, até 300 caracteres cada).
O código avisa no comentário que convém rever a lista com a normativa vigente
— **os requisitos não são atualizados automaticamente**.

---

## 4. Documentos

### 4.1 Anexar, ver e apagar

Na aba Documentos da ficha (`web/index.html:26963-27058`):
- **Anexar:** escolha o processo e o ficheiro. O conteúdo é cifrado e
  guardado em `docs/<id>.bin`; o nome original e o tipo MIME ficam
  cifrados no banco (`scripts/crm_local.mjs:672-693`).
- **Limite: 25 MB por documento** (`MAX_DOC`, `scripts/crm_local.mjs:53`;
  erro `413 grande`). Não há limite total de documentos no código.
- **Abrir/descarregar:** o ficheiro é decifrado na hora e descarregado;
  a abertura fica registada no histórico (“Documento abierto”).
- **Apagar:** o ficheiro `.bin` é posto a zeros e apagado, e o registo some
  do banco (`scripts/crm_local.mjs:664-666`, `704-709`).

### 4.2 Checklist e documentos em falta

Por processo, a vista mostra o checklist do tipo com os documentos já
anexados assinalados (`web/index.html:26823-26853`). Um documento conta
como anexado quando o nome é igual ao item do checklist ou começa por
`"<item> — "` (`web/index.html:26959-26961`). O assistente de IA (capítulo 8,
tarefa `faltantes`) usa esta mesma comparação.

### 4.3 O que os documentos não fazem

- **Não encontrado no código:** pré-visualização de PDF/imagem dentro do
  CRM, OCR, assinatura eletrónica, envio de documentos ao cliente ou à
  administração, controlo de versões do mesmo documento, nem pastas/
  subpastas — os documentos são uma lista plana por processo.

---

## 5. Faturas espanholas com IVA/IRPF e retificativas

### 5.1 Antes de faturar: dados da assessoria

Menu “Dados da assessoria” (`web/index.html:25853-25892`):
nome, NIF, morada, cidade, e-mail, telefone, IBAN, número de colegiado,
**série da fatura** (por defeito `A`), **IVA por defeito 21 %** e
**IRPF por defeito 0 %**, e rodapé da fatura. Os dados ficam cifrados em
`meta` (`scripts/crm_modelos.mjs:117-149`).

Validações: e-mail com formato válido; **IBAN validado pela norma
ISO 13616 (módulo 97)**; NIF com 8–15 caracteres alfanuméricos;
série com 1–5 caracteres (letras e números) e **nunca `R`** — a série `R`
é reservada às retificativas; IVA/IRPF entre 0 e 100 %, com no máximo
2 casas decimais.

### 5.2 Criar um rascunho de fatura

Menu Faturas → “Nova fatura” (`web/index.html:26073-26239`):
- Cliente (obrigatório), processo (opcional, mas tem de ser desse cliente),
  data da fatura (obrigatória), vencimento (se houver, igual ou posterior
  à data da fatura).
- **Itens (1 a 100):** conceito (obrigatório, até 500 caracteres),
  quantidade (até 3 casas decimais, diferente de zero, até 100 000) e
  preço unitário em cêntimos (pode ser negativo). Ao criar a partir de um
  processo, a tela sugere um item com os honorários do processo
  (`web/index.html:26122`).
- **IVA e IRPF da fatura:** por defeito os da assessoria; podem mudar-se
  por fatura. São percentagens com no máximo 2 casas decimais.
- Enquanto é **rascunho**, a fatura não tem número nem código, edita-se e
  apaga-se livremente, e o HTML mostra “Borrador — sin validez como factura”.

### 5.3 Como se calculam os valores

Importes em **cêntimos (inteiros)**. Por linha (`scripts/crm_facturas.mjs:28-39`):
`importe = quantidade × preço`, arredondado ao cêntimo; o IVA e a retenção
de IRPF calculam-se **por linha** (arredondamento de metade para longe de
zero, em BigInt) e somam-se; `total = base + IVA − IRPF`.
Exemplo: honorários de 1 000,00 € com IVA 21 % e sem IRPF → base 100 000,
IVA 21 000, total 121 000 cêntimos (1 210,00 €).

### 5.4 Emitir — o número só nasce aqui

1. Para emitir, a fatura tem de ser um rascunho.
2. **Faltam dados?** Emitir exige o **nome e o NIF da assessoria** e o
   **documento do cliente**: se faltar algum, erro `400 faltan` com a lista
   (`scripts/crm_facturas.mjs:158-173`).
3. **Numeração correlativa sem buracos, por série e ano:**
   `A-2026-0001`, `A-2026-0002`… (`scripts/crm_facturas.mjs:19`, `86-106`).
   O número só é atribuído ao emitir; os rascunhos não gastam número.
4. **A data de uma fatura nunca pode ser anterior à última emitida da
   mesma série:** erro `409 fecha_anterior` com `{ultima}` — e o número
   não é gasto.
5. **Ao emitir, os dados do cliente e da assessoria ficam congelados**
   na fatura: se depois mudar a ficha do cliente ou os dados da assessoria,
   a fatura emitida não muda (`scripts/crm_facturas.mjs:108-117`, `158-173`).
6. A fatura emitida **não se edita nem se apaga** (erro `409 no_editable`).

Para saber o próximo número sem emitir, há a ação `facturas:siguienteNumero`
(`scripts/crm_facturas.mjs:98-106`) — é só uma previsão para hoje; o número
definitivo é o do momento da emissão.

### 5.5 Marcar como paga

Só uma fatura **emitida** pode ser marcada como paga
(`scripts/crm_facturas.mjs:175-190`): data do pagamento (obrigatória) e
método (texto livre). Se a fatura tiver processo, o pagamento também é
criado na tabela de pagamentos desse processo (capítulo 3.5) com o conceito
`Factura A-2026-0001` e o total da fatura. Uma fatura retificativa não se
pode marcar como paga por aqui (dá erro 409 `estado`).

### 5.6 Anular — sempre com retificativa

Uma fatura emitida ou paga **não se apaga nem se corrige**: anula-se
(`scripts/crm_facturas.mjs:191-214`):

1. Na fatura, “Anular fatura”, escreva o **motivo (obrigatório)** e confirme.
2. O CRM cria uma **fatura retificativa na série `R`**, com os mesmos itens
   em quantidades negativas (importes negativos), **já emitida**, com o
   número seguinte da série R no ano; a data é a de hoje (ou a da fatura
   original, se hoje for anterior a ela).
3. A original fica com o estado **anulada** e guarda o motivo e o id da
   retificativa; a retificativa aponta para a original (`rectificaA`).
4. Nos relatórios, a anulada e a retificativa compensam-se (capítulo 7).

**Não encontrado no código:** corrigir uma fatura emitida sem retificativa,
apagar uma fatura emitida, ou emitir uma retificativa manual sem anular
uma original.

### 5.7 Imprimir / guardar em PDF

Na fatura emitida, “Imprimir / salvar PDF” (`web/index.html:26240-26277`)
pede o HTML à ponte (`facturas:html`) e abre a impressão do navegador.
O HTML é A4, com CSP `default-src 'none'` e sem scripts; todos os textos
são escapados (`scripts/crm_modelos.mjs:10-35`, `crm_facturas.mjs:251-300`).
O ficheiro PDF em si é gerado pelo navegador/sistema — **o CRM não gera
PDF diretamente, não encontrado no código** — e o rodapé e o IBAN para
transferência vêm dos dados da assessoria.

### 5.8 Listar e filtrar faturas

A lista (`scripts/crm_facturas.mjs:119-128`) filtra por cliente, estado
(borrador, emitida, pagada, anulada) e ano, ordenada pela data mais recente
e depois pelo código. **Não há** filtro por série, por processo ou por
intervalo de valores, nem pesquisa por código — não encontrado no código.

---

## 6. Modelos de contrato e marcadores

### 6.1 Dados da assessoria (ver 5.1)

Os modelos usam os dados da assessoria (nome, NIF, morada, cidade,
e-mail, telefone, IBAN, colegiado). Sem NIF, a tela avisa que é preciso
preenchê-lo para emitir faturas — mas os contratos podem gerar-se na mesma,
com os marcadores em falta assinalados (ver 6.4).

### 6.2 O modelo inicial

Ao listar os modelos pela primeira vez, o CRM cria **uma única vez** o
modelo “Contrato de prestación de servicios” (`scripts/crm_modelos.mjs:162-169`).
O texto está em espanhol e inclui objeto, honorários, obrigações do cliente,
resultado (sem garantia de resultado), proteção de dados (RGPD e Lei
Orgânica 3/2018), duração e assinaturas. **Se apagar este modelo, ele não
volta** — teria de o recriar à mão.

### 6.3 Criar e editar modelos

Menu Modelos (`web/index.html:25935-26008`):
- Cada modelo tem nome (obrigatório, até 200 caracteres), idioma
  (**es ou pt**), tipo (**contrato, carta ou outro**) e corpo (texto,
  até **100 000 caracteres**).
- O editor mostra a lista de marcadores disponíveis e um botão por marcador
  para o inserir no texto; ao lado, a pré-visualização é atualizada.
- Apagar um modelo exige confirmação (`modelos:borrar`,
  `scripts/crm_modelos.mjs:196-206`).

### 6.4 Marcadores `{{…}}`

Os 22 marcadores (`VARIABLES`, `scripts/crm_modelos.mjs:65-83`):

| Marcador | Valor |
|---|---|
| `{{cliente.nombre}}`, `{{cliente.apellidos}}` | Nome e apelidos |
| `{{cliente.documento}}`, `{{cliente.tipoDocumento}}` | Número e tipo do documento |
| `{{cliente.nacionalidad}}`, `{{cliente.direccion}}`, `{{cliente.email}}`, `{{cliente.telefono}}` | Dados do cliente |
| `{{proceso.tipo}}`, `{{proceso.expediente}}`, `{{proceso.oficina}}` | Dados do processo |
| `{{proceso.honorarios}}` | Honorários formatados, ex. `1.200,00 €` |
| `{{asesoria.nombre}}`, `{{asesoria.nif}}`, `{{asesoria.direccion}}`, `{{asesoria.ciudad}}`, `{{asesoria.email}}`, `{{asesoria.telefono}}`, `{{asesoria.iban}}`, `{{asesoria.colegiado}}` | Dados da assessoria |
| `{{fecha.hoy}}`, `{{fecha.hoyLarga}}` | Data de hoje (`10/12/2026`, `10 de diciembre de 2026` / em pt, `10 de dezembro de 2026`) |

Regras (`scripts/crm_modelos.mjs:223-245`):
- Um marcador **sem valor ou desconhecido** aparece no documento como
  `______` com fundo amarelo, e o seu nome vai para a lista `faltan`
  que a tela mostra (“Campos faltantes: …”).
- O texto do modelo e os dados **nunca entram como HTML**: tudo é escapado;
  o HTML gerado não tem scripts e leva uma CSP que não deixa carregar nada.
- A pré-visualização (`modelos:vistaPrevia`) **não guarda nada**; gerar
  (`modelos:generar`) guarda o HTML como documento cifrado do processo,
  com o nome `contrato-<tipo>-<data>.html` (por exemplo,
  `contrato-arraigo-social-2026-12-10.html`) e regista “Documento generado
  desde un modelo” no histórico.

**Não encontrado no código:** marcadores de prazos, pagamentos, faturas ou
de campos personalizados; condições (`{{se …}}`) ou repetições nos modelos;
assinatura eletrónica; envio do contrato ao cliente.

---

## 7. Relatórios e trimestre 303/130

### 7.1 Resumo de um período

Menu Relatórios (`web/index.html:26317-26400`): escolha `desde` e `hasta`
(inclusive) e carregue. O resumo (`informes:resumen`,
`scripts/crm_informes.mjs:43-72`) mostra:

- **Faturado:** base, IVA, IRPF e total das faturas emitidas, pagas,
  anuladas e retificativas no período (a anulada e a retificativa
  compensam-se). Por mês, faturado e recebido, com gráfico.
- **Recebido (cobrado):** pagamentos marcados como recebidos na tabela
  de pagamentos **mais** as faturas pagas sem processo (cujo pagamento
  não está nessa tabela).
- **Pendente:** total das faturas emitidas ainda por pagar; **vencidas:**
  dessas, as que já passaram do vencimento.
- **Processos:** iniciados no período por tipo e por estado; favoráveis e
  desfavoráveis resolvidos no período.
- **Prazos vencidos** sem fazer dentro do período e **clientes novos**
  no período.

Critério das datas: pela data da fatura ou do pagamento; os processos contam
pela data de início (ou de alta, se não houver). Tudo é calculado
decifrando em memória.

### 7.2 Trimestre — modelos 303 e 130 (só informativo)

No mesmo ecrã, escolha o ano (2000–2100) e o trimestre (1–4).
`informes:trimestre` (`scripts/crm_informes.mjs:74-85`) devolve, para o
trimestre: **base imponible, IVA repercutido, IRPF retenido e número de
faturas** — somando base, IVA e IRPF de **todas** as faturas emitidas no
trimestre, incluindo anuladas e retificativas (que se compensam).

> **Aviso que o próprio CRM mostra:** “Solo informativo: revisa los
> modelos 303 y 130 con tu gestor antes de presentarlos.”
> **O CRM não preenche nem apresenta os modelos 303/130 à AEAT — não
> encontrado no código.** Não calcula deduções, pagamentos fracionados do
> 130 além do IRPF retido nas faturas, nem o IVA dedutível de despesas
> (não há registo de despesas de fornecedores — ver capítulo 10).

### 7.3 Exportar CSV

No ecrã de Relatórios, “Exportar CSV” (`scripts/crm_informes.mjs:92-140`):
- Tipos: **facturas, pagos ou procesos**; sempre dentro do período
  escolhido (`desde`–`hasta`).
- Formato: **separador `;`** (Excel em espanhol), **UTF-8 com BOM**,
  linhas CRLF. Valores em euros com vírgula decimal (ex. `-416,89`).
- Contra injeção de fórmulas: qualquer célula de texto que comece por
  `= + - @`, tabulador ou retorno de carro leva um apóstrofo à frente
  (os importes, escritos pelo módulo como números, não passam por esse filtro).
- O ficheiro chama-se `crm-<tipo>-<desde>_<hasta>.csv` (com `-2`, `-3`…
  se já existir) e é criado com `O_EXCL` (nunca pisa nem segue um link)
  e permissões **0600**, **na pasta que escolher no PC** (a janela de
  escolha de pasta abre no PC). Se cancelar, a resposta é `{cancelado: true}`.
- Se o programa não conseguir abrir o seletor de pasta, erro
  `503 sin_selector`.

Conteúdo de cada CSV: faturas — código, estado, data, vencimento, cliente,
documento, base, % IVA, IVA, % IRPF, retenção, total, “rectifica a” e motivo;
pagamentos — data, cliente, processo, conceito, importe, método, recebido;
processos — cliente, tipo, estado, expediente, oficina, datas e honorários.

**Não encontrado no código:** exportar em Excel (.xlsx), PDF de relatórios,
exportar clientes ou prazos em CSV, nem agendar exportações automáticas.

---

## 8. Assistente de IA local

### 8.1 Só local, só com consentimento

O assistente corre **só neste PC, com o Ollama** (`scripts/crm_ia.mjs:1-27`):
- Destino fixo: `http://127.0.0.1:11434` — escrito no código, sem
  configuração nem variável que o mude; não segue redirecionamentos.
- **Só modelos locais:** modelos “cloud” do Ollama (nome terminado em
  `-cloud` ou `:cloud`, ou campos `remote_*` em `/api/tags` ou `/api/show`)
  são sempre descartados; antes de usar um modelo, confirma-se em
  `/api/show` que não é remoto. Sem modelo local, o estado é
  `{disponible: false, motivo: "sin_modelo_local"}` (sem Ollama:
  `motivo: "sin_ollama"`) e o pedido dá `503`.
- **Consentimento obrigatório:** o cliente tem de ter o interruptor
  “Consentimento para IA local” ligado na ficha (capítulo 2.1). Sem ele,
  erro `403 sin_consentimiento` **e não se faz nenhuma chamada**
  (`scripts/crm_ia.mjs:157-160`). Retirar o consentimento desliga o
  assistente para esse cliente; a data do consentimento fica guardada.
- Modelos preferidos para redigir, se estiverem instalados
  (`scripts/crm_ia.mjs:25`): `qwen2.5:7b`, `qwen2.5:14b`, `llama3.1:8b`,
  `mistral`, `gemma2`, `qwen2.5-coder:7b`, `qwen2.5`; se não, o primeiro
  modelo local que não seja só de autocompletar (`-base`) nem de embeddings.

### 8.2 As 4 tarefas

No processo, secção “Assistente” (`web/index.html:26402-26460`): escolha a
tarefa e o idioma da resposta (**pt ou es**), escreva uma orientação
adicional (opcional, até 2000 caracteres) e clique em “Gerar com IA local”.

| Tarefa | O que pede |
|---|---|
| `resumen` | Resumo do caso: em que ponto está, o que falta, próximos passos e prazos |
| `faltantes` | Compara o checklist com os documentos anexados e diz o que falta ou convém rever, e o que pedir ao cliente |
| `correo` | Rascunho de e-mail ao cliente sobre o ponto do processo e o que tem de entregar |
| `requerimiento` | Rascunho de resposta a um requerimento da Oficina de Extranjería para o expediente, com a documentação indicada (em pt, o texto final é pedido em espanhol) |

O assistente **não envia nada sozinho**: devolve um texto numa caixa
editável para rever antes de usar. **Não encontrado no código:** enviar o
e-mail gerado, guardar o texto gerado como documento ou nota, nem
reutilizar o texto sem revisão humana.

### 8.3 O que é enviado — pseudonimização

Antes de enviar, os dados pessoais são substituídos por marcadores
(`scripts/crm_ia.mjs:84-129`): nome e apelidos (completos e cada palavra),
documento, telefone (também sem o prefixo do país), e-mail, morada e
expediente passam a `[CLIENTE]`, `[DOC]`, `[TELEFONO]`, `[EMAIL]`,
`[DIRECCION]` e `[EXPEDIENTE]` — em todo o texto enviado, incluindo notas,
nomes de documentos e a orientação escrita, sem distinguir maiúsculas nem
acentos e com separadores variáveis nos números. **Não se enviam a data de
nascimento nem as observações.** Na resposta, os marcadores voltam a ser
os dados reais, só na resposta mostrada na tela.

**Limite:** um dado de outra pessoa escrito nas notas (outro nome, outro
telefone) não é reconhecido nem pseudonimizado.

O contexto enviado inclui: nacionalidade e idioma do cliente, tipo e estado
dos processos, oficina, datas, prazos, checklist, nomes dos documentos
anexados e notas do processo — até **24 000 caracteres**.

### 8.4 Limites e erros

- Ver o Ollama: **1,5 s**; resposta: **120 s**; resposta máxima:
  **256 KB** (e 20 000 caracteres de texto); temperatura 0,3.
- Erros (`scripts/crm_ia.mjs:29-52`): `503 ia_no_disponible` (Ollama fora),
  `504 ia_tiempo` (demorou mais de 120 s), `502 ia_error` (resposta inválida
  ou vazia), `502 ia_respuesta_grande` (mais de 256 KB).
- **O conteúdo nunca é registado:** nem na consola nem no histórico. O
  histórico anota só “Asistente de IA usado” e, cifrado no `detalle`,
  `IA: <tarefa>` — a tarefa “requerimiento” nunca fica em claro.
- A tela verifica o estado ao abrir a secção e desativa os botões se não
  houver modelo local (`web/index.html:26439-26462`).

---

## 9. Cópias de segurança

### 9.1 O que é uma cópia `.crmbak`

Formato (`scripts/crm_local.mjs:860-868`): ficheiro `crm-AAAAMMDD-HHMMSS[-motivo].crmbak`
com o banco inteiro (instantâneo com `VACUUM INTO`) e os `docs/*.bin`,
cifrados com AES-256-GCM com a chave do cofre. A cópia **não se abre sem
a senha mestra de quando foi feita** — guardar a cópia sem a senha não serve.

### 9.2 Cópia automática e manual

- **Automática diária ao abrir o cofre:** se a última cópia tiver mais de
  24 horas, faz-se uma cópia `…-auto` ao abrir (`scripts/crm_local.mjs:921-923`).
- **Manual:** em Configurações do CRM → “Fazer cópia agora”
  (`web/index.html:27152-27160`), ou `copia:exportar`. Também se pode pedir
  uma cópia extra numa pasta escolhida no PC (por exemplo, um pen drive):
  `copia:exportar` com `destino: "elegir"` (`scripts/crm_local.mjs:1065-1075`).
- **Só ficam as 10 cópias mais recentes** (`MAX_COPIAS`, linha 54); as mais
  antigas são apagadas ao criar uma nova. As cópias `antes-importar` e
  `antes-migrar` contam para o limite de 10.

### 9.3 Restaurar uma cópia

1. Em Configurações do CRM, ao lado da cópia, “Restaurar cópia…”.
2. A tela pede para **escrever `RESTAURAR`** exatamente como aparece e
   confirmar que restaurar **substitui os dados atuais**
   (`web/index.html:27174-27202`).
3. Escreva a **senha mestra da cópia** (pode ser diferente da atual).
4. Antes de substituir, o programa faz uma cópia dos dados atuais
   (`…-antes-importar`). Depois, substitui o banco e os documentos e abre
   o cofre com a chave da cópia (`scripts/crm_local.mjs:941-1010`).
5. Uma cópia de uma versão anterior é convertida ao restaurar (migração
   do esquema 1 → 2/3).

**Restaurar é destrutivo:** os dados atuais só sobrevivem na cópia
`antes-importar`. Confirme que a cópia a restaurar é a certa e que sabe a
senha dela antes de começar.

### 9.4 Apagar uma cópia

Apagar uma cópia existe na ponte (`copia:borrar`, exige
`confirmado: true`; `scripts/crm_local.mjs:1055-1062`), mas **não há
botão para apagar na tela**: a tela de Configurações
(`web/index.html:27147-27172`) mostra só “Restaurar cópia…”. Para apagar
uma cópia sem a ponte, apague o ficheiro `.crmbak` no disco, com o cofre
fechado e o programa parado.

### 9.5 Regra de ouro

Uma cópia só protege se estiver **fora deste PC** (pen drive, disco externo)
e se a senha mestra estiver guardada noutro lugar seguro. Uma cópia na
mesma pasta do banco não protege contra roubo, incêndio ou falha do disco.
**Não encontrado no código:** cópia automática para a nuvem, para outro PC
ou por e-mail — a cópia extra é sempre manual, para uma pasta escolhida.

---

## 10. O que o CRM não faz (não encontrado no código)

Esta lista é tão importante como as funções: nada disto existe no commit
7d75b98, por isso não deve contar com isso.

- Enviar e-mails, SMS ou WhatsApp (nem faturas, nem contratos, nem lembretes).
- Lembretes/notificações automáticas de prazos; sincronização com calendários.
- Apresentar os modelos 303/130 (ou outro modelo fiscal) à AEAT; preencher
  declarações; calcular IVA dedutível ou despesas de fornecedores.
- Registar despesas da assessoria ou fornecedores; conciliação bancária;
  importar extratos; ligação a bancos ou a Stripe/PayPal.
- Assinatura eletrónica; envio de documentos ao cliente ou à administração;
  portal do cliente para acompanhar o processo.
- Vários utilizadores, papéis/permissões ou registo de quem fez o quê
  além do histórico interno do cofre.
- Deteção de clientes duplicados; validação de NIE/NIF/passaporte espanhol.
- Exportar em Excel (.xlsx) ou PDF de relatórios; agendar exportações.
- Cópia automática para a nuvem; recuperação da senha mestra.
- Tradução automática de documentos; OCR; pré-visualização de PDF no CRM.
- Campos personalizados nos clientes/processos, marcadores de prazos ou
  faturas nos modelos, ou condições nos modelos de contrato.

---

## 11. Erros mais comuns

| Erro | O que significa | O que fazer |
|---|---|---|
| `423 cerrado` | Cofre fechado ou bloqueado por inatividade | Abra o cofre com a senha mestra |
| `401 clave` | Senha errada | Tente de novo; depois de 5 erros há espera |
| `429 espera` | Espera por demasiados erros | Espere os segundos indicados; reiniciar não ajuda |
| `400 datos` (+ `campo`) | Campo inválido ou em falta | Corrija o campo indicado |
| `400 faltan` | Faltam dados para emitir a fatura | Preencha nome/NIF da assessoria e documento do cliente |
| `404 no_existe` | Cliente/processo/fatura não existe | Verifique se não foi apagado noutra vista |
| `409 existe` | O cofre já existe | Abra-o em vez de o criar |
| `409 fecha_anterior` | Data da fatura anterior à última emitida da série | Use uma data igual ou posterior |
| `409 no_editable` | Tentou editar/apagar uma fatura emitida | Anule-a com retificativa (5.6) |
| `409 tiene_facturas` | Cliente com faturas emitidas não se apaga | Exporte primeiro (2.5) |
| `428 confirmar` | Falta a confirmação | Confirme a ação destrutiva na tela |
| `503 sin_sqlite` | Node sem `node:sqlite` (Electron/Node 20) | Use o programa com Node 22 |
| `503 sin_modelo_local` / `sin_ollama` | Sem modelo local do Ollama | Instale um modelo local no Ollama (cap. 8) |
| `503 sin_selector` | Sem seletor de pasta para o CSV | Escolha a pasta no PC quando pedida |
| `413 grande` | Documento com mais de 25 MB | Divida ou comprima o documento |

## Anexo — rotas `POST /pc/crm/<grupo>`

`scripts/crm_local.mjs:1033-1093`. Todas exigem o cofre aberto, exceto
`cofre:estado/crear/abrir/cerrar` e `copia:importar` sem cofre.

| Grupo | Ações |
|---|---|
| `cofre` | `estado`, `crear`, `abrir`, `cerrar` |
| `clientes` | `listar`, `obtener`, `guardar`, `borrar`, `exportarCliente`, `historial`, `nota` |
| `procesos` | `listar`, `guardar`, `borrar`, `tipos`, `requisitos` |
| `plazos` | `listar`, `guardar`, `hecho`, `borrar`, `proximos` |
| `documentos` | `subir`, `listar`, `descargar`, `borrar`, `requisitos` |
| `pagos` | `listar`, `guardar`, `borrar`, `resumen` |
| `historial` | `listar`, `historial`, `nota` |
| `copia` | `listar`, `exportar`, `importar`, `borrar` |
| `asesoria` | `obtener`, `guardar` |
| `modelos` | `listar`, `obtener`, `guardar`, `borrar`, `variables`, `generar`, `vistaPrevia` |
| `facturas` | `listar`, `obtener`, `guardar`, `emitir`, `pagar`, `anular`, `borrar`, `html`, `siguienteNumero` |
| `informes` | `resumen`, `trimestre`, `exportarCsv` |
| `ia` | `estado`, `pedir` |

Limites globais da ponte: corpo de 1 000 000 caracteres por pedido
(36 000 000 para documentos e cópias); documento de 25 MB; modelo de
100 000 caracteres; observação/nota de 20 000 caracteres.

*Fim do rascunho. Revise com o código antes de publicar: os números de
linha e os limites acima são do commit 7d75b98.*
