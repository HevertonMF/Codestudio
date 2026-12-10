# Manual do CRM da assessoria — Codestudio

Este manual é para usar o CRM no dia a dia. Ele mostra, passo a passo,
o que clicar em cada tarefa. Você não precisa saber programar para usar
nada daqui.

O CRM é a agenda da assessoria de imigração dentro do programa Codestudio:
clientes, processos, prazos, documentos, pagamentos, faturas espanholas,
modelos de contrato, relatórios e um assistente de IA. Tudo fica guardado
com senha **só neste computador** — não há conta na nuvem e nada vai para
a internet. O CRM só abre no programa Codestudio para Linux; na versão
web ele não abre.

## Antes de começar: 4 avisos importantes

1. **A senha mestra não tem recuperação.** Se você esquecer a senha,
   os dados do CRM não abrem mais. Não existe "esqueci a senha".
   Guarde a senha num gerenciador de senhas, fora deste computador,
   antes de cadastrar qualquer cliente.
2. **Fatura emitida não se apaga nem se edita.** Errou uma fatura
   emitida? Ela só se anula, e o programa cria uma fatura retificativa
   para compensar (capítulo 9).
3. **Restaurar uma cópia substitui os dados atuais.** Antes de restaurar,
   confira se a cópia é a certa e se você sabe a senha dela (capítulo 13).
4. **Os relatórios não entregam impostos.** Os números do trimestre
   são só informativos: confira os modelos 303 e 130 com a sua gestoria
   antes de apresentar (capítulo 11).

## 1. Criar o cofre (primeiro uso)

O cofre é onde todos os dados do CRM ficam guardados com senha.
Você só cria o cofre uma vez.

1. Abra a tela do CRM no programa. Como ainda não há cofre, aparece
   "Criar cofre do CRM".
2. Digite a senha mestra **duas vezes** (as duas precisam ser iguais).
3. Use uma senha com **no mínimo 12 caracteres**. Vale misturar letras,
   números e símbolos.
4. Pronto: o cofre é criado e abre na hora.

> **Guarde a senha antes de continuar.** Anote-a num gerenciador de
> senhas ou num lugar seguro fora deste computador. Sem ela, ninguém
> abre o CRM — nem o suporte, nem reinstalando o programa.

## 2. Abrir e bloquear o cofre

1. Abra a tela do CRM e digite a senha mestra na tela "Abrir cofre".
2. Para bloquear na hora, clique em **"Bloquear agora"** na barra de
   estado do programa.
3. O cofre **bloqueia sozinho após 15 minutos sem uso** e também
   quando você fecha ou reinicia o programa. Com o cofre bloqueado,
   quase nada no CRM funciona até você abrir de novo com a senha.

**Senha errada:** depois de **5 tentativas erradas seguidas**, o cofre
impõe uma espera — 30 segundos, depois 60, 120 e assim por diante,
até 1 hora. A espera fica registrada, por isso **fechar e abrir o
programa não adianta**: espere o tempo indicado na tela.

## 3. Cadastrar um cliente

1. No menu, clique em **Clientes** e depois em **"Novo cliente"**.
2. Preencha a ficha. O único campo obrigatório é o **nome**.
   Os outros campos: apelidos, documento (passaporte, NIE, DNI ou
   outro, com o número), nacionalidade, data de nascimento, telefone,
   e-mail, endereço, idioma de atendimento e observações.
3. Preencha o **consentimento RGPD**: data, finalidade e versão.
   Os três são obrigatórios.
4. Se o cliente permitir o uso do assistente de IA, ligue o
   interruptor **"Consentimento para IA local"** na ficha
   (capítulo 12). Sem ele, o assistente não funciona para esse cliente.
5. Clique em **Salvar**.

**Para encontrar um cliente:** na lista de clientes, busque pelo nome,
número do documento, telefone ou e-mail. A busca ignora acentos e
maiúsculas. Não dá para buscar por número do processo, escritório
ou nacionalidade nessa lista — o processo se busca dentro de
"Processos".

**Fique atento:** o CRM não verifica se o e-mail ou o telefone
existem de verdade (só o formato), não valida NIE/NIF/passaporte
espanhol e **não avisa se você cadastrar o mesmo cliente duas vezes**.
Confira antes de cadastrar.

### Ver o histórico e escrever uma nota de atendimento

Na ficha do cliente, abra a aba **Histórico**. Lá você vê tudo o que
aconteceu com o cliente (cadastro, edições, mudanças de estado,
documentos, pagamentos, faturas e uso da IA), com data e hora. Para
escrever uma nota, clique em **"Nova nota de atendimento"** e escreva
o texto (até 20.000 caracteres).

## 4. Abrir um processo

1. Na ficha do cliente, abra a aba **Processos** e clique em
   **"Novo processo"**.
2. Escolha o **tipo**: arraigo social, arraigo laboral, arraigo
   familiar, arraigo sociolaboral, arraigo socioformativo,
   reagrupación familiar, estancia por estudios, residencia
   no lucrativa, nómada digital, tarjeta familiar UE,
   nacionalidad española, homologación/equivalência de títulos,
   renovação, NIE/TIE, recurso ou outro.
3. Escolha o **estado**: consulta, documentação, apresentado,
   requerimento, resuelto favorable, resuelto desfavorable,
   recurso ou arquivado.
4. Preencha, se souber: número do processo (expediente), escritório
   (oficina), datas de início, apresentação e resolução, honorários
   e notas.
5. Clique em **Salvar**.

**Para acompanhar os processos:** a tela **Processos** mostra um
quadro por estado. Arraste um processo de uma coluna para outra para
mudar o estado — a mudança fica registrada no histórico. Dá para
filtrar por estado e por tipo.

**Tipos de processo:** a lista de tipos pode ser editada em
"Processos". Atenção: os processos já criados mantêm o tipo antigo
como texto; mudar a lista não renomeia processos.

**Checklist de documentos:** cada tipo de processo já vem com uma
lista de documentos que costumam ser exigidos (por exemplo, para
arraigo social: passaporte completo em vigor, formulário oficial
assinado, comprovante da taxa, certificado de empadronamiento,
antecedentes penais apostilados e traduzidos, informe de inserção
social e contrato de trabalho ou meios econômicos). A lista pode ser
editada por tipo. **Ela não é atualizada sozinha:** confira a lista
com a norma vigente antes de usar.

## 5. Registrar um prazo

1. Na ficha do cliente ou na tela **Prazos**, clique em
   **"Novo prazo"**.
2. Escreva o **título** (obrigatório) e escolha o **tipo**:
   requerimento, cita, renovação, recurso ou outro.
3. Informe a **data** (e a hora, se quiser). Só a data já vale
   como fim do dia.
4. Clique em **Salvar**.

**Para ver o que vence:** a tela inicial do programa mostra
**"O meu dia"** com os prazos dos próximos **14 dias** e os já
vencidos que ainda não foram feitos. Na tela **Prazos** você vê
todos, ordenados pela data de vencimento, e pode filtrar por
processo, período e feito/pendente. Para marcar um prazo como
feito (ou voltar para pendente), clique nele — fica registrado
no histórico.

**Importante:** o CRM só **mostra** os prazos. Ele **não** manda
lembretes, notificações, e-mail, SMS ou WhatsApp, e não sincroniza
com calendário (Google/Outlook). Você precisa abrir o programa
para ver os prazos.

## 6. Anexar um documento

1. Na ficha do cliente, abra a aba **Documentos**.
2. Escolha o processo e o arquivo no computador.
3. Clique em **Anexar**.

Cada documento pode ter até **25 MB**. O conteúdo fica guardado
com senha; o nome original também. Para baixar um documento,
clique nele — o arquivo é aberto na hora e fica registrado no
histórico. Para apagar, clique em apagar: o arquivo é apagado
de verdade.

**Checklist:** na tela do processo você vê o checklist do tipo
com os documentos já anexados marcados. Um documento conta como
anexado quando o nome é igual ao item do checklist ou começa com
`"<item> — "`.

**O que não dá para fazer:** ver PDF ou imagem dentro do CRM,
reconhecer texto (OCR), assinar eletronicamente, enviar o
documento ao cliente ou à administração, nem organizar em pastas —
os documentos são uma lista por processo.

## 7. Registrar um pagamento

1. Na ficha do cliente, abra a aba **Pagamentos** e clique em
   **"Novo pagamento"**.
2. Escreva o **conceito** (obrigatório, por exemplo "Honorários
   arraigo social"), o **valor** em euros, a **data** e o **método**
   (texto livre, por exemplo "transferência" ou "bizum").
3. Marque se já foi **pago** ou se está **pendente**.
4. Clique em **Salvar**.

O resumo do mês mostra quanto foi recebido, quanto está pendente,
quantos pagamentos há e o total pendente. Os pagamentos de uma
fatura que tem processo também aparecem aqui (capítulo 8).

**O que não dá para fazer:** ligar o pagamento a uma conta
bancária, importar extrato, conciliar com o banco, nem gerar
recibo em PDF separado.

## 8. Emitir uma fatura

### Primeiro: os dados da assessoria

Antes da primeira fatura, preencha **"Dados da assessoria"** no menu:
nome, NIF, endereço, cidade, e-mail, telefone, IBAN, número de
colegiado, **série da fatura** (o padrão é `A`), **IVA padrão 21%**,
**IRPF padrão 0%** e o rodapé da fatura. O IBAN é conferido
automaticamente. A série nunca pode ser `R` — essa é reservada
para as retificativas. Esses dados ficam guardados com senha.

### Criar o rascunho

1. No menu, clique em **Faturas** e depois em **"Nova fatura"**.
2. Escolha o **cliente** (obrigatório) e, se houver, o **processo**
   (tem que ser desse cliente). A partir de um processo, a tela já
   sugere um item com os honorários do processo.
3. Informe a **data da fatura** (obrigatória) e o **vencimento**,
   se houver (igual ou posterior à data da fatura).
4. Adicione os **itens** (de 1 a 100): conceito, quantidade e preço
   unitário. O preço pode ser negativo (desconto, por exemplo).
5. Confira o **IVA e o IRPF** da fatura: começam com os da assessoria,
   mas você pode mudar por fatura.
6. Clique em **Salvar**.

Enquanto é **rascunho**, a fatura não tem número, pode ser editada
e apagada livremente.

### Como o valor é calculado

Os valores são calculados **por item**: valor do item = quantidade
× preço; o IVA e a retenção de IRPF são calculados por item e
somados. Total = base + IVA − IRPF. Exemplo: honorários de
1.000,00 € com IVA 21% e sem IRPF → base 1.000,00 €, IVA 210,00 €,
total 1.210,00 €.

### Emitir

1. Abra o rascunho e clique em **"Emitir"**.
2. Para emitir, precisam estar preenchidos o **nome e o NIF da
   assessoria** e o **documento do cliente**. Se faltar algum, a
   tela avisa o que falta.
3. Pronto: a fatura ganha o número — por exemplo `A-2026-0001`.
   A numeração é seguida, sem buracos, por série e ano, e o número
   só nasce na hora de emitir: rascunhos não gastam número.

**Regras da emissão:**
- Uma fatura com total zero ou negativo não é emitida: só a
  retificativa pode ter valores negativos. Se o total der zero
  ou negativo, confira os itens antes de emitir.
- A data da fatura nunca pode ser anterior à da última fatura
  emitida da mesma série. Se tentar, a tela avisa e o número não
  é gasto.
- Ao emitir, os dados do cliente e da assessoria ficam
  **congelados** na fatura: se você depois mudar a ficha do cliente
  ou os dados da assessoria, a fatura emitida não muda.
- A fatura emitida **não pode ser editada nem apagada**.

### Marcar como paga

1. Abra a fatura emitida e clique em **"Marcar como paga"**.
2. Informe a **data do pagamento** e o **método**.
3. Clique em **Salvar**.

Se a fatura tiver processo, o pagamento também é criado na aba
de pagamentos desse processo. Uma fatura retificativa não pode
ser marcada como paga por aqui.

### Imprimir ou salvar em PDF

Na fatura emitida, clique em **"Imprimir / salvar PDF"**. O PDF é
gerado pelo navegador/sistema — o CRM prepara a página em formato
A4 com os dados da fatura, o rodapé e o IBAN para transferência.

## 9. Anular uma fatura

Uma fatura emitida ou paga **não se apaga nem se corrige**: ela se
anula, e o programa cria uma fatura retificativa para compensar.

1. Abra a fatura e clique em **"Anular fatura"**.
2. Escreva o **motivo** (obrigatório) e confirme.
3. Pronto: o programa cria uma **fatura retificativa na série `R`**,
   com os mesmos itens em quantidades negativas, **já emitida**,
   com o próximo número da série R no ano. A data é a de hoje (ou
   a da fatura original, se hoje for anterior a ela).
4. A fatura original fica com o estado **anulada**, guardando o
   motivo e a retificativa. Nos relatórios, a anulada e a
   retificativa se compensam.

**E se a fatura já estava paga?** Ao anular uma fatura paga, o
programa **registra o reembolso automaticamente**: o pagamento
deixa de contar como recebido nos relatórios, e a retificativa
negativa compensa o valor. Você não precisa fazer mais nada —
só conferir no relatório se o total recebido voltou a zero.

**O que não dá para fazer:** corrigir uma fatura emitida sem
retificativa, apagar uma fatura emitida, ou emitir uma retificativa
manual sem anular uma fatura original.

## 10. Gerar um contrato

### O modelo inicial

Na primeira vez que você abre **Modelos**, o CRM cria o modelo
**"Contrato de prestación de servicios"** (em espanhol). **Se você
apagar esse modelo, ele não volta** — teria que recriá-lo à mão.

### Criar ou editar um modelo

1. No menu, clique em **Modelos** e depois em **"Novo modelo"**
   (ou abra um modelo para editar).
2. Dê um **nome** ao modelo, escolha o **idioma** (espanhol ou
   português) e o **tipo** (contrato, carta ou outro).
3. Escreva o texto do modelo. A tela mostra a lista de marcadores
   disponíveis e um botão para cada um: clique no marcador para
   inseri-lo no texto. Ao lado, a pré-visualização vai atualizando.
4. Clique em **Salvar**.

### Marcadores `{{...}}`

Os marcadores são preenchidos sozinhos com os dados do cliente,
do processo, da assessoria e da data de hoje. Os principais:

| Marcador | O que aparece |
|---|---|
| `{{cliente.nombre}}`, `{{cliente.apellidos}}` | Nome e apelidos do cliente |
| `{{cliente.documento}}`, `{{cliente.tipoDocumento}}` | Número e tipo do documento |
| `{{cliente.nacionalidad}}`, `{{cliente.direccion}}`, `{{cliente.email}}`, `{{cliente.telefono}}` | Dados do cliente |
| `{{proceso.tipo}}`, `{{proceso.expediente}}`, `{{proceso.oficina}}` | Dados do processo |
| `{{proceso.honorarios}}` | Honorários formatados, por exemplo `1.200,00 €` |
| `{{asesoria.nombre}}`, `{{asesoria.nif}}`, `{{asesoria.direccion}}`, `{{asesoria.ciudad}}`, `{{asesoria.email}}`, `{{asesoria.telefono}}`, `{{asesoria.iban}}`, `{{asesoria.colegiado}}` | Dados da assessoria |
| `{{fecha.hoy}}`, `{{fecha.hoyLarga}}` | Data de hoje |

**Se um marcador não tiver valor** (por exemplo, o cliente não tem
telefone cadastrado), ele aparece no documento como `______` com
fundo amarelo, e a tela mostra a lista de campos faltantes.
Confira essa lista antes de gerar.

### Gerar o contrato

1. Abra o modelo e escolha o cliente e o processo.
2. Clique em **"Gerar"**.
3. Pronto: o contrato é salvo como **documento do processo**
   (com o nome `contrato-<tipo>-<data>.html`) e fica registrado
   no histórico.

A pré-visualização **não salva nada**: só o botão "Gerar" salva.
Os modelos não têm marcadores de prazos, pagamentos ou faturas,
nem assinatura eletrônica, nem envio ao cliente.

## 11. Relatório do trimestre (modelos 303 e 130)

1. No menu, clique em **Relatórios**.
2. Escolha o período (**de** e **até**, incluídos) e clique em
   **"Consultar"**. O resumo mostra: total faturado (base, IVA,
   IRPF e total), total recebido, total pendente e vencidas,
   processos iniciados no período por tipo e estado, prazos
   vencidos sem fazer e clientes novos.
3. Para o trimestre, escolha o **ano** e o **trimestre (1–4)**.
   O programa mostra a base, o IVA, o IRPF retido e o número de
   faturas do trimestre.

> **Só informativo.** A própria tela avisa: confira os modelos
> 303 e 130 com a sua gestoria antes de apresentar. **O CRM não
> preenche nem apresenta os modelos à Fazenda espanhola (AEAT).**
> Ele também não calcula deduções, nem o IVA dedutível de
> despesas — o CRM não registra despesas de fornecedores.

### Exportar CSV

Na tela de Relatórios, clique em **"Exportar CSV"** e escolha o
tipo: **faturas, pagamentos ou processos**, sempre dentro do
período escolhido. O arquivo é salvo na pasta que você escolher,
com o nome `crm-<tipo>-<de>_<até>.csv`, em formato que abre
direto no Excel em espanhol (separador `;`, valores em euros
com vírgula decimal).

**O que não dá para fazer:** exportar em Excel (.xlsx) ou PDF de
relatórios, exportar clientes ou prazos em CSV, nem agendar
exportações automáticas.

## 12. Usar o assistente de IA

O assistente funciona **só neste computador**, com o programa
Ollama instalado nele. Nada é enviado para a internet nem para
nenhuma empresa de IA — e só funcionam modelos instalados
localmente no Ollama.

1. **Ligue o consentimento:** na ficha do cliente, o interruptor
   **"Consentimento para IA local"** precisa estar ligado. Sem
   ele, o assistente não funciona para esse cliente.
2. Abra o processo e vá até a seção **"Assistente"**.
3. Escolha a **tarefa**:
   - **Resumo do caso:** em que ponto está, o que falta, próximos
     passos e prazos.
   - **O que falta:** compara o checklist com os documentos
     anexados e diz o que falta ou convém revisar, e o que pedir
     ao cliente.
   - **E-mail:** rascunho de e-mail ao cliente sobre o ponto do
     processo e o que ele precisa entregar.
   - **Resposta a requerimento:** rascunho de resposta a um
     requerimento da Oficina de Extranjería (em espanhol).
4. Escolha o **idioma da resposta** (português ou espanhol) e, se
   quiser, escreva uma orientação adicional (até 2.000 caracteres).
5. Clique em **"Gerar com IA local"**.

**Antes de enviar, o programa esconde os dados pessoais:**
nome e apelidos, documento, telefone, e-mail, endereço, número do
processo e **data de nascimento** são trocados por marcadores
antes de chegar ao modelo — inclusive as palavras curtas do nome
e quando aparecem no texto das notas. A nacionalidade e o idioma do cliente, o tipo e o
estado dos processos, o escritório, as datas, os prazos, o
checklist e os nomes dos documentos anexados vão no contexto.
Na resposta, os marcadores voltam a ser os dados reais, só na
tela.

**O assistente não envia nada sozinho:** ele devolve um texto
numa caixa editável para você revisar antes de usar. Ele não
envia o e-mail, não salva o texto como documento nem como nota.

**Se não funcionar:** se o Ollama estiver desligado ou sem nenhum
modelo local instalado, a tela avisa e os botões ficam desativados.
O uso da IA fica registrado no histórico só como "Assistente de IA
usado", sem guardar o conteúdo.

## 13. Fazer e restaurar uma cópia de segurança

### Fazer uma cópia

- **Automática:** ao abrir o cofre, se a última cópia tiver mais
  de 24 horas, o programa faz uma cópia sozinho.
- **Manual:** em **Configurações do CRM**, clique em **"Fazer
  cópia agora"**. Você também pode salvar uma cópia extra numa
  pasta à sua escolha (por exemplo, num pendrive).

**Só ficam as 10 cópias mais recentes** — as mais antigas são
apagadas sozinhas quando uma nova é criada. Uma cópia só abre com
a **senha mestra da época em que foi feita**: guardar a cópia sem
a senha não serve.

### Apagar uma cópia

1. Em **Configurações do CRM**, ao lado da cópia, clique em
   **"Apagar cópia"**.
2. Confirme na tela.
3. Pronto: a cópia é apagada. **Não dá para desfazer** — só apague
   uma cópia se tiver certeza de que não vai precisar dela.

### Restaurar uma cópia

1. Em **Configurações do CRM**, ao lado da cópia, clique em
   **"Restaurar cópia…"**.
2. Escreva **`RESTAURAR`** exatamente como aparece e confirme.
   **Restaurar substitui os dados atuais** — antes de substituir,
   o programa faz uma cópia dos dados atuais, por segurança.
3. Digite a **senha mestra da cópia** (pode ser diferente da atual).
4. Pronto: o banco e os documentos são substituídos e o cofre abre
   com a senha da cópia.

**Regra de ouro:** uma cópia só protege se estiver **fora deste
computador** (pendrive, disco externo) e se a senha mestra estiver
guardada em outro lugar seguro. Uma cópia na mesma pasta dos dados
não protege contra roubo, incêndio ou falha do disco. Não existe
cópia automática para a nuvem — a cópia extra é sempre manual.

## 14. Exportar os dados de um cliente (RGPD)

1. Na ficha do cliente, abra a aba **Dados**.
2. Clique em **"Exportar dados do cliente (RGPD)"**.
3. Pronto: baixa um arquivo `cliente-rgpd.json` com a ficha, os
   processos, os prazos, os pagamentos, os documentos, as faturas
   e o histórico do cliente.

Use a exportação antes de apagar um cliente com faturas e quando
um cliente pedir uma cópia dos dados dele. **A exportação inclui
o conteúdo dos documentos**, até 50 MB no total.

## 15. Apagar um cliente (RGPD)

1. Na ficha do cliente, abra a aba **Dados** e clique em
   **"Apagar cliente"**.
2. A tela pede para **escrever o nome completo do cliente**
   exatamente como está no cadastro. Digite e confirme.
3. Pronto: o cliente é apagado de verdade — processos, prazos,
   pagamentos, documentos, rascunhos de fatura e histórico.
   Fica só um registro anônimo de auditoria, sem nome nem dados.

**Exceção — retenção legal:** um cliente com **faturas emitidas,
pagas, anuladas ou retificativas não pode ser apagado**. Exporte
os dados primeiro (capítulo 14) e guarde as faturas pelo prazo
legal. Só os rascunhos de fatura são apagados junto.

**Atenção:** as cópias de segurança antigas **ainda contêm o
cliente apagado** até saírem sozinhas (só ficam as 10 mais
recentes). Apagar no CRM não apaga as cópias.

## 16. O que o CRM não faz

Para não contar com o que não existe:

- Enviar e-mails, SMS ou WhatsApp (nem faturas, nem contratos,
  nem lembretes).
- Lembretes ou notificações automáticas de prazos; sincronização
  com calendários.
- Apresentar os modelos 303/130 ou outra declaração à AEAT;
  calcular IVA dedutível ou despesas de fornecedores.
- Registrar despesas da assessoria; conciliação bancária;
  importar extratos; ligação a bancos, Stripe ou PayPal.
- Assinatura eletrônica; portal do cliente; vários usuários
  ou controle de quem fez o quê.
- Detectar clientes duplicados; validar NIE/NIF/passaporte espanhol.
- Exportar em Excel (.xlsx) ou PDF de relatórios; agendar exportações.
- Cópia automática para a nuvem; recuperação da senha mestra.
- Tradução de documentos; reconhecer texto (OCR); ver PDF dentro
  do CRM; campos personalizados nos cadastros.

## Se algo der errado

- **"Cofre fechado" ou o CRM não deixa fazer nada:** abra o cofre
  com a senha mestra (capítulo 2).
- **"Senha errada":** tente de novo com calma. Depois de 5 erros
  seguidos há uma espera — fechar o programa não adianta, espere
  o tempo indicado (capítulo 2).
- **"Faltam dados" ao emitir uma fatura:** preencha o nome e o
  NIF da assessoria e o documento do cliente (capítulo 8).
- **"Data anterior à última emitida":** use uma data igual ou
  posterior à da última fatura da série (capítulo 8).
- **"Fatura já emitida, não pode ser editada":** não dá para
  editar — anule com retificativa (capítulo 9).
- **"Cliente com faturas não pode ser apagado":** exporte os
  dados primeiro e guarde as faturas (capítulos 14 e 15).
- **O assistente de IA não gera nada:** confira se o consentimento
  para IA local está ligado na ficha do cliente e se o Ollama
  está rodando com um modelo local instalado (capítulo 12).

---

## Apêndice — Para quem programa

Base: código do commit `7d75b98`. Fontes: `scripts/crm_local.mjs`
(ponte, cofre, clientes, processos, prazos, documentos, pagamentos,
cópias), `scripts/crm_modelos.mjs` (assessoria, modelos e HTML),
`scripts/crm_facturas.mjs` (faturas), `scripts/crm_informes.mjs`
(relatórios e CSV), `scripts/crm_ia.mjs` (assistente local) e as
telas do CRM em `web/index.html` (a partir da linha 25556).

Dados em `~/.local/share/codestudio-crm/`: `crm.db` (SQLite via
`node:sqlite`, exige Node 22), `docs/<id>.bin` (documentos cifrados)
e `copias/*.crmbak`. Cifrado por campo, AES-256-GCM com AAD
`tabela:campo:id`; a chave mestra passa por scrypt (N=2¹⁷) e vive
só na memória; bloqueio após 15 minutos sem uso; 5 erros seguidos
→ espera crescente (30 s, 60 s, 120 s… até 1 h). Rotas:
`POST /pc/crm/<grupo>` (`cofre`, `clientes`, `procesos`, `plazos`,
`documentos`, `pagos`, `historial`, `copia`, `asesoria`, `modelos`,
`facturas`, `informes`, `ia`).

Notas da Revisão Muse 6 (10/12/2026): anular uma fatura paga
registra o reembolso automaticamente (R6-1); a data de nascimento
passou a ser escondida mesmo quando está nas notas do processo
(R6-2); fatura com total zero ou negativo é recusada ao emitir —
só a retificativa é negativa (R6-3); as palavras curtas do nome
também são escondidas da IA (R6-4); a exportação RGPD inclui o
conteúdo dos documentos, até 50 MB no total (R6-8); cada cópia
tem o botão "Apagar cópia" na tela (R6-9). As telas R6-5, R6-6
e R6-7 estavam em correção na última confirmação do coordenador.
