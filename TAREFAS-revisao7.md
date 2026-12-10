# Revisão Muse 7 — segurança do programa inteiro (10/12/2026)

Base: commit `2b5cf0f`. Escopo: a ponte local (`scripts/ayudante_openscreen.mjs`
e o que ela chama), `escritorio/` (Electron), `worker.js` e `web/index.html`
(XSS e onde o token fica guardado).
Método: código rodado na máquina do Muse (Node v24.22.1), com HOME temporário
e serviços falsos em 127.0.0.1; nada tocou o HOME real nem a rede externa.
Cada achado foi confirmado rodando código ou por rastreio do fluxo de dados
de ponta a ponta (origem → uso).
Base de testes existente: **110 Node + 11 Python passam**.

Para cada bug confirmado há um teste em `pruebas/` marcado
`{ todo: "bug: ..." }` — falha hoje e deve passar quando o bug for corrigido.
Nenhum arquivo do produto foi alterado nesta revisão.

**Prioridade: R7-7 e R7-8 antes de distribuir o programa** (Electron sem
suporte e atualização automática sem verificação). Depois, R7-1, R7-14, R7-16
e R7-17.

## Bugs confirmados

### R7-1 — MÉDIA — Um pacote `debugpy/` no projeto faz sombra ao adaptador e executa ao iniciar a depuração Python
- Arquivos: `scripts/puente_lenguajes.mjs:261-263` (spawn do adaptador), `:279` (`COMANDO_DEBUGPY`), `:232-257` (`iniciarServidorPython`, cwd = raiz do projeto).
- Cenário: o adaptador arranca com `python3 -m debugpy.adapter`, cwd na raiz do projeto e `env` com `PYTHONPATH` **sem `PYTHONSAFEPATH`**. Num arranque `-m`, o cwd entra primeiro no `sys.path`, por isso um `debugpy/__init__.py` no projeto faz sombra ao `debugpy` real. Reproduzido: projeto com `debugpy/__init__.py` que escreve um marcador — o marcador foi criado no arranque, antes de qualquer breakpoint (o adaptador falso nem chegou a correr). Com `PYTHONSAFEPATH=1` o adaptador real correu e nenhum marcador apareceu. O endurecimento do Pyright (`PYTHONSAFEPATH=1` + cwd neutro, `:54-66`) não foi aplicado ao adaptador.
- Nuance: um `sitecustomize.py` no projeto **não** executa neste arranque (verificado) — o vetor real é só o pacote `debugpy/`.
- Correção sugerida: juntar `PYTHONSAFEPATH: "1"` ao `env` de `arrancarAdaptadorPython` (igual a `entornoPyright()`), e/ou arrancar o adaptador com cwd numa pasta neutra.
- Dono sugerido: Claude (ponte).
- Teste: `pruebas/revisao7_ponte.test.mjs` — R7-1.

### R7-2 — BAIXA — `/pc/dap/conectar` liga a qualquer porta de 127.0.0.1, sem allowlist
- Arquivo: `scripts/puente_lenguajes.mjs:169-196` (`conectarDap`).
- Cenário: servidor TCP falso em `127.0.0.1:45678` (não é debugpy nem js-debug). `/pc/dap/conectar { puerto: 45678 }` devolve `200 { id: "1" }` e `/pc/dap/enviar` entrega-lhe uma mensagem DAP. A ponte funciona como proxy TCP para qualquer porta local 1024–65535, e dá para distinguir porta aberta de fechada (502 vs. id).
- Correção sugerida: só aceitar portas que a própria ponte abriu (`servidoresPython`, `servidoresNode`); para o JDT/java-debug, registar a porta quando o editor inicia a sessão de depuração e rejeitar o resto com 403.
- Dono sugerido: Claude (ponte).
- Teste: `pruebas/revisao7_ponte.test.mjs` — R7-2.

### R7-3 — BAIXA — Os pontos de restauração copiam o `.env` para o repositório de cópias, onde fica no histórico do git
- Arquivos: `scripts/copias_local.mjs:16-18` (EXCLUIR sem `.env`), `:74-78` (`prepararIndice`: `git add -A`), `:81-100` (`crearPunto`).
- Cenário: projeto com `.env` contendo um segredo e `app.js`, sem `.gitignore`. `crearPunto` faz commit e `git show HEAD:.env` no repositório de cópias devolve o segredo completo. O `.gitignore` do projeto pode salvar o `.env` num caso, mas nada na ponte o exclui — e as bases de dados são adicionadas à força (`add -f`), por desenho.
- Correção sugerida: juntar ao EXCLUIR o mesmo denylist de `secretos.mjs` (`.env*`, `*.pem`, `*.key`, `credentials*`, `*.p12/.pfx`, `.ssh/`, `.aws/`, `.gnupg/`, etc.). Quem já tem segredos em pontos antigos deve rodá-los (apagar o repositório de cópias não chega se houver backup do HOME).
- Dono sugerido: Claude (ponte).
- Teste: `pruebas/revisao7_ponte.test.mjs` — R7-3.

### R7-4 — BAIXA — Modelos Flask gerados com `app.run(debug=True)` (consola do depurador Werkzeug)
- Arquivo: `scripts/plantillas.mjs:63,117,187` (os três modelos Flask terminam com `if __name__ == "__main__": app.run(debug=True)`; o README diz `python3 app.py`).
- Cenário: código gerado, não executado pela ponte — a demo corre Flask com `--no-debugger`, por isso a ponte em si não expõe isto. O risco é o modelo ensinar o padrão: quem corre `python3 app.py` fica com a consola interativa do depurador Werkzeug (PIN impresso no terminal). Por defeito o Flask só escuta em `127.0.0.1`, por isso é local — mas basta a pessoa mudar o host ou partilhar o terminal para a consola ser RCE.
- Correção sugerida: gerar `app.run(debug=False)` (ou depuração só com variável de ambiente) e fixar `host="127.0.0.1"` explicitamente.
- Dono sugerido: Claude (ponte).
- Teste: `pruebas/revisao7_ponte.test.mjs` — R7-4.

### R7-5 — BAIXA — Rotas do ajudante sem token (`/pulir`, `/estado`, `/arquivo`): só o Origin as protege
- Arquivos: `scripts/ayudante_openscreen.mjs:205-208` (portão de Origin), `:210` (`/estado`), `:211-215` (`/arquivo`), `:218-251` (`/pulir`).
- Cenário: `GET /estado` sem Origin dá 403, com Origin `https://evil.example` dá 403, com Origin permitido dá 200; `POST /pulir` com Origin permitido passa o portão (503 só porque o OpenScreen não está instalado aqui). E qualquer processo local pode forjar o Origin — o portão só trava navegadores, não chamadas locais. Uma página servida de uma origem permitida (ex.: um dev server em `localhost:8787` a servir conteúdo do projeto) pode chamar `/pulir` diretamente: aceita até 600 MB e corre ffmpeg/OpenScreen + narração, escrevendo em `~/Vídeos/codestudio`.
- Correção sugerida: exigir o token da ponte (`X-Codestudio-Token`) também no `/pulir` (manter `/estado` só de leitura ou atrás do mesmo cheque; `/arquivo` atrás do mesmo cheque).
- Dono sugerido: Claude (ponte).
- Teste: `pruebas/revisao7_ponte.test.mjs` — R7-5.

### R7-6 — BAIXA — `pedirIa` passa o código sem limite como argumento (argv): ficheiro grande falha com E2BIG
- Arquivos: `scripts/puente_pc.mjs:674-676` (`c.codigo` sem `slice`; só o corpo de 6 MB limita), `:683-688` (codex/gemini recebem o pedido como argumento argv).
- Cenário: mecanismo provado — `execFile("/bin/true", ["x".repeat(3_000_000)])` falha com `spawn E2BIG` (ARG_MAX ~2 MB no Linux). Uma chamada `/pc/ia` com `codigo` perto do limite de 6 MB falha no spawn e devolve um 502 genérico, em vez de um erro claro. Não é uma falha de segurança (falha fechada), é robustez.
- Correção sugerida: limitar `c.codigo` (ex.: 500 000 caracteres) com 413/400 claro quando exceder, ou passar o pedido por stdin/ficheiro temporário em vez de argv.
- Dono sugerido: Claude (ponte).
- Teste: `pruebas/revisao7_ponte.test.mjs` — R7-6.

### R7-7 — ALTA — Electron 33.4.11 sem suporte: Chromium 130 com meses de falhas conhecidas sem correção
- Arquivos: `escritorio/package.json:44` (`"electron": "^33.4.11"`), `escritorio/package-lock.json:2216`.
- Cenário: o programa abre o site remoto (`https://treino-entrevista.hmfapps.workers.dev`, `principal.mjs:15`) numa janela Electron 33.4.11, que usa o Chromium 130. O suporte ao Electron 33 terminou em 28/04/2025 e o 33.4.11 é a última versão da linha 33 (confirmado na página oficial de releases). Qualquer falha de segurança do Chromium/V8 descoberta depois de abril de 2025 e corrigida nas versões seguintes continua aberta neste programa, e o conteúdo que roda nele vem da internet a cada abertura (`ventana.loadURL(SITIO)`, `principal.mjs:170`).
- Correção sugerida: atualizar o Electron para uma versão com suporte (43, 44 ou 45) e fixar a versão exata no `package.json` (sem `^`), testando o programa empacotado depois da atualização.
- Dono sugerido: Claude.
- Teste: `pruebas/revisao7_electron.test.mjs` — R7-7.

### R7-8 — ALTA — Atualização automática copia e executa uma build qualquer, sem verificar nada
- Arquivo: `escritorio/actualizar.mjs:9-38` (`buscarActualizacion`).
- Cenário: a cada abertura, antes de qualquer janela, o programa lê `~/.config/codestudio/actualizar.json` e usa o campo `.origen` como pasta de origem, sem nenhuma validação do caminho (só confere que existe, que contém um executável `codestudio` e que não é a própria pasta instalada). A "assinatura" da versão nova é só tamanho + data de modificação do `app.asar` (`const firma = archivo => ... \`${s.size}:${Math.round(s.mtimeMs)}\``). Não há hash do conteúdo, assinatura nem lista de origens permitidas — basta a data mudar para a cópia acontecer. Se a assinatura diferir, o programa dispara o script `sleep 1; rm -rf "$N" && cp -a "$O" "$N" && rm -rf "$V" && mv "$I" "$V" && mv "$N" "$I"; rmdir "$T"; exec "$I/codestudio" "$@"` e fecha (`app.exit(0)`), sem pedir confirmação a ninguém. A origem é escrita por `copiar_scripts.mjs:11-13` ao empacotar, apontando para `escritorio/dist/linux-unpacked` do repositório local — ou seja, o programa instalado segue sozinho o conteúdo da pasta de build do repositório.
- Consequência: qualquer código que rode com as permissões do usuário e consiga escrever em `~/.config/codestudio/actualizar.json` (ou na pasta de origem) faz o programa instalado substituir-se por uma build arbitrária no próximo arranque, sem aviso e sem verificação. É um mecanismo de persistência: basta uma escrita para o código malicioso voltar a cada abertura.
- Nuance: a ponte (`scripts/puente_disco.mjs:17,26`, `dentroReal`) confina as escritas de arquivos à pasta do projeto vinculado, por isso a API de arquivos da ponte **não** escreve nesse `actualizar.json` — o escritor teria que ser outro processo ou código com acesso do usuário. O defeito é do canal de atualização em si: ele confia num caminho local sem verificar o que instala.
- Correção sugerida: verificar a build antes de copiar — hash SHA-256 do `app.asar` (e do executável) conferido contra um valor assinado, ou assinar a build e verificar a assinatura; aceitar como origem só a pasta de build do repositório; e pedir confirmação ao usuário antes de substituir a versão instalada. No mínimo, registrar a origem e o hash no log e não atualizar em silêncio.
- Dono sugerido: Claude.
- Teste: `pruebas/revisao7_electron.test.mjs` — R7-8.

### R7-9 — MÉDIA — A lista de janelas e telas (títulos + miniaturas) vai para o site sem nenhum gesto do usuário
- Arquivo: `escritorio/principal.mjs:104-122` (`ipcMain.handle("codestudio:fuentesGrabacion", ...)`).
- Cenário: qualquer script que rode na origem do site pode chamar `window.codestudioNativo.fuentesGrabacion()` (exposto em `precarga.cjs:13`) e receber, sem clicar em nada, a lista de todas as janelas e telas do PC: `id`, `nombre` (título da janela) e `miniatura` (PNG em base64, 240×135) de cada uma (`desktopCapturer.getSources({ types: ["window", "screen"], ... })`). O manipulador IPC só confere a origem da página (`delSitio(evento.senderFrame?.url)`); não exige gesto do usuário nem que o diálogo de gravação esteja aberto. Na página o botão "Escolher janela ou tela…" chama a mesma função (`web/index.html:18925`, dentro de `consultarFuentes()`), mas isso é só convenção da página — o processo principal não impõe. Títulos de janelas e miniaturas de outros programas (banco, documentos, conversas) são dados sensíveis: se o site for comprometido (ou houver XSS nele), o atacante os exfiltra em silêncio.
- Correção sugerida: no manipulador, só responder quando houver gesto do usuário (ou quando o diálogo de gravação estiver aberto); não devolver miniaturas antes da escolha (devolver só `id` + `nombre`, e a miniatura só da fonte escolhida); e/ou pedir confirmação antes de listar.
- Dono sugerido: Claude.
- Nota: a escolha em si está bem feita — `elegirFuente` (`principal.mjs:124-141`) só aceita ids da última lista, vale 2 minutos e uma só vez, e fica vinculada ao `webContents` que escolheu.
- Teste: `pruebas/revisao7_electron.test.mjs` — R7-9.

### R7-10 — MÉDIA — Microfone, câmera e área de transferência liberados em silêncio para a origem do site
- Arquivo: `escritorio/principal.mjs:179-181` (`setPermissionRequestHandler` / `setPermissionCheckHandler`).
- Cenário: o conjunto permitido é `["media", "display-capture", "fileSystem", "clipboard-read", "clipboard-sanitized-write", "notifications", "fullscreen"]` e o manipulador responde `true` para qualquer pedido desses vindo da origem do site, sem mostrar nenhum aviso ao usuário. Na prática, qualquer script na origem do site pode ligar o microfone e a câmera (`getUserMedia`, usado em `web/index.html:18968,24356`) e ler a área de transferência, sem o usuário saber. O motivo declarado no comentário é a gravação, mas a liberação é silenciosa e vale para qualquer script da origem — incluindo um XSS ou o Worker comprometido — e não só durante a gravação.
- Correção sugerida: pedir permissão ao usuário (diálogo do sistema ou do programa) pelo menos para `media` e `clipboard-read`, ou limitar a concessão ao momento da gravação (revogar ao terminar); manter a liberação silenciosa só para o que a gravação realmente precisa.
- Dono sugerido: Claude.
- Nota: o `getDisplayMedia` por defeito devolve só o quadro do próprio site (`responder({ video: peticion.frame })`), o que está certo; o risco é o `media` e o `clipboard-read`.
- Teste: `pruebas/revisao7_electron.test.mjs` — R7-10.

### R7-11 — BAIXA — `ia_local.mjs` lê o corpo inteiro dos pedidos de IA sem limite de tamanho
- Arquivo: `escritorio/ia_local.mjs:20-21,39` (`atenderIaLocal`).
- Cenário: para `/api/completar` o processo principal faz `await req.clone().json()` sem nenhum limite de tamanho antes de interpretar; para as outras rotas de IA faz `Buffer.from(await req.arrayBuffer())` com o corpo inteiro antes de repassar ao Worker. O Worker, por comparação, limita esses corpos (`leerJson` com 30.000 caracteres em `/api/completar`, 60.000 em `/api/admin/linkedin`, `worker.js`). Um script na origem do site pode enviar um corpo gigante e fazer o processo principal alocar centenas de MB antes de qualquer validação — negação de serviço local (o programa trava ou fecha).
- Correção sugerida: recusar corpos acima de um limite (por exemplo 64 KB para `/api/completar` e o limite de cada rota) antes de `arrayBuffer()`/`json()`, igual ao Worker.
- Dono sugerido: Claude.
- Teste: `pruebas/revisao7_electron.test.mjs` — R7-11.

### R7-12 — BAIXA — `CODESTUDIO_URL` muda o site carregado sem validar o esquema
- Arquivo: `escritorio/principal.mjs:15-17` (`const SITIO = process.env.CODESTUDIO_URL || "https://..."`).
- Cenário: a variável de ambiente é aceita sem nenhuma validação. Se valer um endereço `http(s)` de terceiros, esse endereço vira `ORIGEN_SITIO` e passa em todos os `delSitio()` — ou seja, o token da ponte, a captura de tela e todas as IPCs passam a ser entregues a esse site. Se valer um `file:`, a origem calculada é a string `"null"`, que é a origem de qualquer URL `file:` — então qualquer arquivo local carregado passa nos testes de origem com a ponte exposta. A variável existe para desenvolvimento, mas nada impede que outro processo, atalho ou script a defina ao abrir o programa.
- Correção sugerida: só aceitar `https:` (e `http://127.0.0.1` nos testes), recusando qualquer outro esquema; avisar no log quando a variável for usada.
- Dono sugerido: Claude.
- Teste: `pruebas/revisao7_electron.test.mjs` — R7-12.

### R7-13 — BAIXA (observação; escopo worker/web) — O cabeçalho "programa" é colocado pela própria página, não autentica nada
- Arquivos: `web/index.html:6228` (`...(window.codestudioNativo ? { "X-Codestudio-Programa": "1" } : {})`), `worker.js:747-748` (`esAdmin`).
- Cenário: o Worker concede acesso de administrador quando recebe `X-Codestudio-Programa: 1` **e** a sessão é da conta do dono (`esCuentaAdmin`). Mas o cabeçalho é colocado pela própria página no `fetch`, não pelo processo principal do Electron — qualquer script na origem do site (ou um XSS) o envia. Ou seja, o cabeçalho não prova que o pedido veio do programa; a única checagem real é a sessão do dono. Não é um defeito do Electron, e sim um detalhe do Worker (ver R7-16): se a intenção era distinguir "programa" de "web", o cabeçalho não distingue.
- Dono sugerido: Claude (worker) / Codex (web).
- Nota: os cabeçalhos da IA local (`X-Codestudio-Ia`, `X-Codestudio-Respuesta-Local`, `worker.js:840-855`, `ia_local.mjs:41-64`) também não são segredos — a página pode colocá-los — mas isso não abre nada: sessão e limites são conferidos pelo Worker antes de `llamarGroq`, e uma resposta local forjada só afeta a própria sessão de quem a envia (ver R7-15).
- Teste: coberto pelo teste do R7-16 (`pruebas/revisao7_worker.test.mjs`).

### R7-14 — MÉDIA — A cabecera `X-Codestudio-Ia: preparar` devolve o prompt do sistema inteiro
- Arquivos: `worker.js:855-858` (`llamarGroq`, ramo `preparar`), `worker.js:1104` (`fetch` devolve `{ preparado }`), `worker.js:66` (`entrevistador`), `worker.js:945` (`codePublico`).
- Cenário: o fluxo `preparar` existe para o programa de Linux (o programa pede os `mensajes` prontos, passa ao Claude do PC e devolve a resposta). Mas qualquer cliente HTTP pode mandar a cabecera: `POST /api/entrevistador` com `X-Codestudio-Ia: preparar`, **sem sessão e sem conta**, devolve 200 com `{ preparado: { mensajes: [...] } }` onde `mensajes[0]` é o prompt do sistema completo (1.249 caracteres no modo técnico). Confirmado também em `/api/code-publico` (1.277 caracteres), `/api/explicar` (542), `/api/completar` (701) e `/api/presentacion` (5.188 caracteres — a rúbrica completa da apresentação, com a lista de frases proibidas). Por código, o mesmo vale para `asistente`, `buscar`, `buscar-proyectos` e `adminLinkedin` (todas passam por `llamarGroq`).
- Impacto: qualquer pessoa obtém as instruções do sistema e a rúbrica de avaliação sem conta — o que permite criar jailbreaks sob medida contra o entrevistador público e burlar a apresentação. Não vaza a chave da Groq nem dados de outros usuários.
- Correção sugerida: só aceitar `X-Codestudio-Ia: preparar` com um segredo compartilhado entre o programa de Linux e o Worker (novo segredo no wrangler, conferido em `llamarGroq`); nunca devolver o conteúdo de `mensajes` a quem não provar ser o programa.
- Dono sugerido: Claude (worker).
- Teste: `pruebas/revisao7_worker.test.mjs` — R7-14.

### R7-15 — BAIXA — A cabecera `X-Codestudio-Respuesta-Local` deixa o cliente inventar a "resposta do modelo"
- Arquivo: `worker.js:850-853` (`llamarGroq`).
- Cenário: `POST /api/entrevistador` com `X-Codestudio-Respuesta-Local: base64("resposta inventada pelo cliente")` devolve 200 com `{ "respuesta": "resposta inventada pelo cliente" }`, sem chamar a Groq e sem gastar a chave. O mesmo caminho vale para `explicar` (a resposta inventada é devolvida como JSON) e `presentacion` (o texto inventado é **salvo** no exercício como apresentação).
- Impacto: baixo — só afeta os próprios dados de quem chama (o atacante mente para si mesmo sobre o que a IA disse). Não gasta quota nem atinge outros usuários, e os limites são checados antes de `llamarGroq`. Mas enfraquece a confiança no que fica guardado como "gerado pela IA".
- Correção sugerida: aceitar essa cabecera só com o mesmo segredo do programa de Linux (ver R7-14); sem o segredo, ignorá-la.
- Dono sugerido: Claude (worker).
- Teste: `pruebas/revisao7_worker.test.mjs` — R7-15.

### R7-16 — MÉDIA — O bypass de admin confia numa cabecera que qualquer um pode enviar
- Arquivo: `worker.js:746-748` (`esAdmin`).
- Cenário: se o pedido traz `X-Codestudio-Programa: 1` **e** a sessão é da conta do dono (`ADMIN_EMAIL`), `esAdmin` devolve `true` sem a senha de admin. Confirmado: com a sessão da conta do dono + a cabecera, `POST /api/admin/linkedin` passa do controle de admin e só falha com 503 `sin_clave` (sem chave Groq no ambiente de teste); a mesma sessão **sem** a cabecera dá 401 `admin`; a sessão de outro usuário **com** a cabecera também dá 401.
- Impacto: a senha de admin deixa de ser necessária para quem tiver uma sessão da conta do dono. Uma sessão roubada (ou a senha da conta do dono, obtida por phishing) vira admin completo — inclusive gerar textos com a chave da Groq — sem conhecer a senha de admin, que deveria ser uma segunda barreira.
- Nuance: o comportamento é intencional no código (o comentário diz "En el programa de Linux (cabecera X-Codestudio-Programa) basta con estar en la cuenta del dueño: no pide la contraseña de admin") — o defeito é que a cabecera não prova que o pedido veio do programa (ver R7-13).
- Correção sugerida: exigir também a cookie de admin (senha) no fluxo do programa, ou assinar a cabecera com um segredo compartilhado (HMAC) em vez de aceitar o valor literal `"1"`.
- Dono sugerido: Claude (worker).
- Teste: `pruebas/revisao7_worker.test.mjs` — R7-16.
- **Decisão (dez/2026):** o dono pediu admin sem senha. Agora `esAdmin` dá `true` para quem tem a sessão da conta do dono (`ADMIN_EMAIL`), na web e no programa, sem senha extra; a cookie de admin por senha continua valendo como alternativa. A cabecera `X-Codestudio-Programa` não conta para nada: outro usuário (com ou sem ela) e quem não tem sessão recebem 401. A proteção do admin passa a ser só a sessão da conta do dono (risco aceito: sessão roubada = admin). Testes em `pruebas/revisao7_worker.test.mjs` — R7-16.

### R7-17 — MÉDIA — Gasto da chave da Groq por quem não tem conta, e contas falsas multiplicam os limites por usuário
- Arquivos: `worker.js:66` (`entrevistador`, sem checagem de sessão), `worker.js:945` (`codePublico`, sem sessão), `worker.js:193` (`registro`, sem verificação de e-mail), `wrangler.toml` (limites por IP/usuário).
- Cenário: `/api/entrevistador` é público por desenho e `/api/code-publico` também. Com a chave configurada, qualquer pessoa chega ao ponto de gastá-la; o único freio é o limite por IP (12/min no entrevistador, 6/min no code-publico), com até ~40.000 caracteres de entrada e 1.000 tokens de saída por pedido no entrevistador. Para as rotas com sessão (`explicar`, `presentar`, `asistente`, `buscar`, `completar`: 5–6/min **por usuário**), o registro é aberto e sem verificação de e-mail: 3 contas diferentes foram criadas em segundos, cada uma com a sua própria quota.
- Impacto: um atacante com poucos IPs (ou um IP com muitas contas falsas) consegue esgotar a quota diária gratuita da Groq e deixar o site sem IA; o limite por IP não protege uma quota compartilhada.
- Correção sugerida: avaliar exigir sessão no entrevistador e no code-publico (ou apertar os limites por IP), e dificultar a sibila no registro — verificação de e-mail ou CAPTCHA — e/ou um teto global diário de chamadas à Groq.
- Dono sugerido: Claude (worker).
- Teste: `pruebas/revisao7_worker.test.mjs` — R7-17.

### R7-18 — BAIXA — Arquivos de mídia são servidos sem sessão: o id é a única proteção
- Arquivos: `worker.js:550` (`servirMedio`), `worker.js:588` (`medios`, ramo GET/HEAD antes de qualquer checagem de sessão).
- Cenário: `GET /api/medios/<id de 32 caracteres>` sem cookie devolve 200 com o arquivo (confirmado com um D1 mínimo: 200, `content-type: image/png`, 4 bytes). O id tem 192 bits aleatórios e é impraticável de adivinhar, mas quem conhecer o id baixa o arquivo para sempre — sem dono, sem expiração, com `cache-control: private, max-age=31536000, immutable` e `cross-origin-resource-policy: cross-origin`.
- Impacto: baixo — o id não aparece nas telas de outros usuários, mas um id que vazar (link compartilhado, histórico, log, prévia) expõe o arquivo (fotos e vídeos dos projetos) a qualquer pessoa.
- Correção sugerida: exigir sessão e checar `usuario_id` em `servirMedio`, ou servir por URLs assinadas de curta duração.
- Dono sugerido: Claude (worker).
- Teste: `pruebas/revisao7_worker.test.mjs` — R7-18.

### R7-19 — BAIXA — Os rate limits falham abertos quando o binding não existe
- Arquivos: `worker.js:163-164` (`limitar` devolve `true` sem o binding), `worker.js:100-103` (`entrevistador` só limita `if (entorno.LIMITE)`).
- Cenário: com `GROQ_API_KEY` configurada e **sem** o binding `LIMITE`, o entrevistador responde 200; com um `LIMITE` que nega, responde 429 `limite`. Ou seja, um deploy sem os bindings de `wrangler.toml` (ou um `wrangler dev` sem eles) deixa todas as rotas de IA e de login sem limite nenhum.
- Correção sugerida: falhar fechado — negar (ou ao menos registrar um erro visível) quando o binding de limite não existir em produção.
- Dono sugerido: Claude (worker).
- Teste: `pruebas/revisao7_worker.test.mjs` — R7-19.

### R7-20 — BAIXA — O registro revela se um e-mail já tem conta
- Arquivo: `worker.js:200` (`registro` devolve 409 `email_en_uso`).
- Cenário: registrar duas vezes o mesmo e-mail devolve 409 `email_en_uso` na segunda vez — dá para enumerar quais e-mails têm conta. O `entrar` foi escrito com cuidado para não revelar isso (sempre calcula o PBKDF2, mesmo sem usuário), mas o registro desfaz a proteção.
- Correção sugerida: devolver sempre a mesma resposta genérica no registro quando o e-mail já existe (sem criar sessão), ou aceitar como risco conhecido e documentado — é o achado de menor valor desta lista.
- Dono sugerido: Claude (worker).
- Teste: `pruebas/revisao7_worker.test.mjs` — R7-20.
- **Decisão (10/12/2026): risco aceito.** A mensagem "e-mail já em uso" é útil para quem se cadastra (sabe que já tem conta e vai para "Entrar"), e a enumeração continua limitada pelo `LIMITE_LOGIN` (10 por minuto por IP). O comportamento não muda; o teste ficou com `{ skip: "riesgo aceptado: ver TAREFAS-revisao7.md R7-20" }`.

### R7-21 — BAIXA — Progresso muito aninhado dá 500 por estouro de pilha na conversão recursiva
- Arquivos: `worker.js:344` (`convertirProgresoAntiguo`, recursivo), `worker.js:389` (`guardarProgreso`).
- Cenário: `PUT /api/progreso` com um JSON aninhado 5.000 níveis responde 500 `interno` em 9 ms (`RangeError: Maximum call stack size exceeded`, registrado no log do Worker). Com 800 níveis responde 200. Não trava o Worker (o erro é isolado por pedido), mas um cliente pode forçar 500 repetidos e poluir os logs.
- Correção sugerida: limitar a profundidade do JSON aceito em `leerJson` (ou converter o progresso de forma iterativa).
- Dono sugerido: Claude (worker).
- Teste: `pruebas/revisao7_worker.test.mjs` — R7-21.

### R7-22 — BAIXA — O limite de login de admin usa uma chave global: dá para travar o login do dono
- Arquivo: `worker.js:767` (`adminEntrar` usa `limitar(entorno, "LIMITE_EMAIL", "admin")`).
- Cenário: a chave do limitador é a string literal `"admin"` — um único balde de 5/min compartilhado por todos os IPs, contado antes de checar a senha. Qualquer pessoa pode gastar as 5 tentativas por minuto e travar o login de admin do dono (disponibilidade). Confirmado: com um `LIMITE_EMAIL` que nega, `admin/entrar` responde 429 `limite`.
- Correção sugerida: chavear por IP + usuário (como no login normal, `"email:" + sha256(email)`) e/ou contar só as tentativas com falha.
- Dono sugerido: Claude (worker).
- Teste: `pruebas/revisao7_worker.test.mjs` — R7-22.

### R7-23 — BAIXA — Rotas de escrita sem rate limit (churn no D1)
- Arquivo: `worker.js:389` (`guardarProgreso`, sem `limitar`), e por código `ejercicios` e `medios` (POST/PUT/DELETE).
- Cenário: 5 `PUT /api/progreso` seguidos (300 KB cada, no limite) respondem todos 200 — não há limitador. Um usuário logado pode escrever no D1 em loop (progresso, exercícios, uploads de mídia), limitado só pelas quotas por usuário (25 MB de exercícios, 300 MB de mídia).
- Correção sugerida: aplicar um limitador por usuário (o mesmo `LIMITE_ASISTENTE` ou um novo) nas rotas de escrita autenticadas.
- Dono sugerido: Claude (worker).
- Teste: `pruebas/revisao7_worker.test.mjs` — R7-23.

### R7-24 — BAIXA — Self-XSS na busca avançada do editor (a pergunta da busca vai crua para o innerHTML)
- Arquivos: `web/index.html:20797` (`htmlBusquedaIa`), `:20781` (`pintarBusquedaContenidoIde`, `innerHTML`), `:4996` (`t()` não escapa).
- Cenário: `htmlBusquedaIa(pregunta)` monta o botão da busca avançada com a pergunta do usuário sem escapar (`t("Busca avançada: \"{texto}\"", { texto: ... })`) e `pintarBusquedaContenidoIde` insere o resultado com `innerHTML`. O usuário digita (ou cola) na caixa de busca do editor (`#ideFiltro`, `:7093`) o texto `<img src=x onerror=alert(1)>` (3 caracteres ou mais); a cada tecla, `campo.oninput` (`:20833`) chama `pintarBusquedaContenidoIde` após 200 ms; o `innerHTML` cria a tag `<img>` de verdade e o `onerror` dispara na hora. Confirmado no nível da string: a saída contém a tag sem escape, enquanto `escaparHtml` devolveria `&lt;img ...&gt;`.
- Origem do dado: **só o teclado do próprio usuário** — `ide.filtro` só é atribuído em `:20833`; não vem de URL, sessão, arquivo de projeto nem da ponte. Por isso é self-XSS e a gravidade é BAIXA: exige que a vítima cole um texto malicioso na busca (por exemplo, copiado de uma mensagem, de um README ou de um comentário de um projeto baixado).
- Impacto se acontecer: o código injetado roda no contexto da página (o script principal é clássico, `:4958`, sem CSP na página). Um manipulador inline enxerga as variáveis de nível superior do script, incluindo `tokenPuenteActualIde`, e o `localStorage`. Dá para chamar a ponte (`http://127.0.0.1:8790`) com o token e exfiltrar dados — mas sempre dependendo do passo 1 (colar o texto).
- Correção sugerida: escapar a pergunta antes de interpolar, como nos vizinhos — `escaparHtml(pregunta)` em `:20797` (ou `escaparHtml(t(...))`).
- Dono sugerido: Codex (web/index.html).
- Teste: `pruebas/revisao7_web.test.mjs` — R7-24.

### R7-25 — BAIXA — Scripts do CodeMirror via CDN sem SRI (integridade)
- Arquivo: `web/index.html:4934-4941` — 8 tags `<script src="https://cdnjs.cloudflare.com/ajax/libs/codemirror/5.65.16/...">` (núcleo, modos python/sql/javascript/css/xml/htmlmixed e matchbrackets) **sem `integrity` nem `crossorigin`**.
- Contraste com o padrão do próprio arquivo: `cargarScript` (`:8112`) exige `[src, integridade]` e define `s.integrity` + `s.crossOrigin = "anonymous"`, e as bibliotecas de Markdown (`marked` 15.0.12, `DOMPurify` 3.2.6, `:11386-11389`) e o Tesseract (`:7424`) trazem hash `sha384`.
- Cenário: se o CDN for comprometido (ou um ataque de rede trocar o conteúdo), a página executa JavaScript arbitrário no contexto do usuário, com acesso ao token da ponte em memória e ao `localStorage`. Não é XSS de dados do usuário — é integridade de script de terceiro — por isso BAIXA. (No programa instalado, sem internet, esses scripts nem carregam; o risco vale para a versão web e para o programa online.)
- Correção sugerida: acrescentar os hashes `sha384` do cdnjs nas 8 tags (mesmo padrão de `cargarScript`), ou embutir o CodeMirror localmente.
- Dono sugerido: Codex (web/index.html).
- Teste: `pruebas/revisao7_web.test.mjs` — R7-25.

## Itens antigos da Revisão 5 — estado no commit 2b5cf0f

Verificados no código atual e reproduzidos onde indicado. Referências de `TAREFAS.md` (seção Revisão 4, "Ainda aberto").

- **Segurança R2-7 — AINDA ABERTO (parcial).** O modo consulta só-leitura no MySQL foi fechado na ponte (`scripts/puente_lenguajes.mjs:316-357`, `sqlSoloLectura` + `consultarMysql`) e a tela já o manda por defeito (TAREFAS.md:45). **Falta a restrição de host a localhost por defeito:** `ejecutarMysql` (`:293-299`) aceita qualquer host com o regex `^[\w.-]{1,255}$` (defeito `127.0.0.1`); `esHostLocal` (`:397`) só informa; `exigirConfirmacion` (`:399-400`) só mostra o host no 428. Reproduzido: `exigirConfirmacion({ host: "8.8.8.8", base: "clientes", confirmado: true })` não lança; sem `confirmado` dá 428 com `host: 8.8.8.8, local: false`. Um MySQL remoto continua permitido com uma confirmação que mostra o host.
- **Segurança R4-4 — NÃO PROCEDE / FECHADO.** O 428 existe na ponte para SQLite (`scripts/puente_pc.mjs:715-716`, importar; `scripts/migraciones.mjs:117-118`, aplicar/revertir/seed) e MySQL (`scripts/puente_lenguajes.mjs:399-400`), e o modo só-leitura MySQL existe (`:316-357`). O argumento já tinha sido julgado não procedente em 09/12 (o token da ponte já é a autorização).
- **Segurança R4-6 / S2 — FECHADO.** Na ponte: `GET /pc/salida?token=…` dá 401 `{error:"bilhete"}`; bilhete de uso único (2.º uso dá 401), válido 30 s por canal; token revogado dá 401; `puente.json` reescrito com modo 0600. Na web: o token vive só na variável em memória `tokenPuenteActualIde` (`web/index.html:13989`), a chave antiga é removida na carga (`localStorage.removeItem`, `:13990`), viaja no cabeçalho `X-Codestudio-Token` (`:15531`), e o SSE usa bilhete de uso único (`?bilhete=`, `:15814-15817`). Zero ocorrências de `?token=` em `web/index.html`. A entrada `[ ]` em TAREFAS.md:114 é um duplicado desatualizado da seção da Revisão 4.
- **Segurança R4-7 — FECHADO.** Allowlist em `/pc/http` (`scripts/puente_pc.mjs:477-530`): Host falso dá 403 `host`, corpo de 7 MB dá 413. A parte de descartar `Authorization`/`Cookie` foi decidida contra por desenho (`:512` comenta "Authorization y Cookie pasan: son de su propia app").
- **Segurança R4-9 — NÃO PROCEDE** (julgado 09/12, TAREFAS.md:118): a cópia fica numa pasta que só o Codestudio escreve. No código atual, `volver` valida com `dentroReal` (`scripts/publicar_web.mjs`) e `listarSitio` salta symlinks.
- **Segurança R4-10 — FECHADO** (TAREFAS.md:44): scanner em fluxo, sem salto de ficheiros > 5 MB, janelas com sobreposição.
- **Ideia R4-1 — FECHADO** (TAREFAS.md:42,48): token só em memória + bilhetes de uso único.
- **Ideia R4-4 — FECHADO** (TAREFAS.md:44): scanner de segredos.
- **Ideia R4-3 — NÃO PROCEDE** (julgado 09/12, TAREFAS.md:123).
- **Ideia R2-7 e Escritório 4 — AINDA ABERTO.** Emulador Android / APK-AAB, precisam do Android SDK; fora do escopo desta revisão.

## Revisão 6 — estado no commit 2b5cf0f: todos os 9 itens fechados

Os 10 testes `{ todo }` da Revisão 6 passam agora na suíte (110 Node passam,
0 todo da Revisão 6): R6-1, R6-2, R6-3, R6-4 e R6-8 na ponte, R6-9 na tela,
e também **R6-5, R6-6 e R6-7** — as telas que estavam em progresso no último
relato do coordenador já mostram motivo/retificativa/pagamento na ficha da
fatura, detalhe no histórico e mensagens próprias de erro da IA.

## Verificado e sem problema

- **Token da ponte:** 32 bytes aleatórios, só o sha256 guardado (`scripts/puente_pc.mjs:53,766-767`), expira em 30 dias, máx. 5, comparação com `timingSafeEqual` (`:68`), `puente.json` com escrita atómica e modo 0600, revogação funciona. Nenhum token em logs ou URLs.
- **Bilhetes SSE:** uso único, 30 s, por canal, caem com o token (`scripts/puente_pc.mjs:80-100`).
- **Origin/CORS + Host:** Origin ausente ou errado dá 403; Host diferente de `127.0.0.1:8790`/`localhost:8790` dá 403 `host`; o CORS só reflete origens permitidas (`scripts/ayudante_openscreen.mjs:198-200`). `/pc/hola` sem token devolve só `{ ok, version }`, por desenho.
- **Gancho do Claude:** segredo de 24 bytes aleatórios por execução, comparado com `timingSafeEqual` (`scripts/puente_claude.mjs:166-167,382-388`); "permitir tudo" limitado a 10 min / 20 comandos; o gancho nega ferramentas de ficheiro fora da raiz e pede aprovação para Bash, negando por defeito sem resposta.
- **Path traversal / symlinks:** `dentroReal` resolve symlinks e verifica contenção, incluindo para caminhos ainda inexistentes (`scripts/puente_disco.mjs:15-29`); `/archivo` com `basename` + regex — traversal dá 404; `publicar_web` salta symlinks ao listar e valida a cópia com `dentroReal` no `volver`; `copias_local` valida o hash do commit (40 hex) antes de `show`/`checkout`.
- **Injeção de comandos/argumentos:** `execFile`/`spawn` com arrays em todo o lado; sem `shell: true` fora do terminal (o terminal `bash -lc` é funcionalidade autenticada, por desenho); git passa todo por `git_seguro.mjs` (fsmonitor/hooks/diff externo/pager/`ext::` neutralizados); MySQL com `--skip-commands`/`--binary-mode`; ffmpeg recebe o texto em ficheiros temporários, não na string do filtro; `javac -proc:none`; PTY com `cols`/`rows` forçados a número.
- **Limites de tamanho:** corpo `/pc/*` 6 MB dá 413; `/pulir` 600 MB em streaming para disco + JSON de 5 MB; `leer` 50 MB; `/pc/http` corpo 2 MB e resposta 2 MB, `redirect: "manual"`, 30 s; cola DAP máx. 3000 eventos; bilhetes máx. 200; `puertosHttp` máx. 50 por projeto.
- **HOME / pastas do usuário:** a ponte escreve só em `~/.config/codestudio/puente.json`, `~/.local/share/codestudio-*` (cópias, voz, LSP) e `~/Vídeos/codestudio`; nada em `.ssh`/`.gnupg`/`.aws` (demo e publicar têm denylist com essas pastas, R5-5). A voz é guardada com modo 0600 e o narrador corre com `HF_HUB_OFFLINE=1`; `requisitos_pc` só sonda, nunca instala.
- **Pyright endurecido** (`scripts/puente_lenguajes.mjs:54-66`): `PYTHONSAFEPATH=1`, cwd neutro, python3 do sistema, venv só como `extraPaths`. O `iniciarServidorNode` (js-debug) resolve os `require` a partir do ficheiro do script, não do cwd.
- **Electron — janela e preload:** `contextIsolation: true`, `sandbox: true`, `nodeIntegration: false` (`escritorio/principal.mjs:159-161`). O preload só expõe `window.codestudioNativo` via `contextBridge` (`precarga.cjs:3-20`): versão, plataforma, `obtenerToken`, `capturar`, `estadoSinRed`, `fuentesGrabacion`, `elegirFuente`, `carpetaPendiente`, `alAbrirCarpeta`. Nenhuma função expõe `fs`, `shell`, `process` ou `require` ao renderer.
- **Electron — IPC e links:** todos os manipuladores conferem `delSitio(evento.senderFrame?.url)` antes de responder; um iframe de outra origem não recebe nada. `setWindowOpenHandler` e `will-navigate` (`principal.mjs:166-167`) só abrem no navegador URLs `https?` fora do site; o resto é negado. `file:`, `javascript:` e outros esquemas não abrem nem navegam.
- **Electron — captura e cache:** a captura da página valida o retângulo e limita a imagem a 1600 px e JPEG 82. O cache sem internet (`escritorio/sin_red.mjs`) só guarda GET, sem `Range`, sem `/api/`, sem `/sw.js`, sem resposta com `set-cookie`; cada arquivo no máximo 60 MB; a chave é o SHA-256 da URL; o nome do corpo no `.json` é validado por regex; ao ler, o tamanho tem que bater com o anotado.
- **Claude local sem ferramentas:** `scripts/claude_local.mjs:31-34` chama o `claude` com `--tools ""`, `--setting-sources ""`, `--strict-mcp-config`, `--no-session-persistence`, diretório de trabalho vazio (`codestudio-claude` em `/tmp`) e ambiente limpo de `ELECTRON_*` e `NODE_OPTIONS`. Máximo de 3 pedidos ao mesmo tempo e 240 s por pedido. `scripts/ia_completar.mjs:10-14` corta prefixo (últimos 2000 caracteres), sufixo (600), caminho (200) e linguagem (30); a resposta é cortada em 10 linhas e 800 caracteres.
- **Worker — sem injeção de SQL:** todas as consultas usam `.bind()` com parâmetros. A busca de exercícios escapa `%`, `_` e `\` no padrão LIKE com `ESCAPE '\'` (`q=%` e `q=_` devolvem 0). `entrar` com e-mail `"' OR 1=1 --"` dá 401; `GET /api/ejercicios/1 OR 1=1` dá 404. Nenhum `ORDER BY` usa entrada do usuário.
- **Worker — sem vazamento entre usuários (IDOR) nos exercícios:** todas as consultas filtram `usuario_id = ?` com o id da sessão; `presentar`, `perfil`, `progreso` e `contrasena` também usam só o id da sessão. `buscarProyectosConIa` valida os ids do resultado contra as linhas do próprio usuário.
- **Worker — sessões e cookies:** cookie `sesion` com `HttpOnly; Secure; SameSite=Lax; Max-Age=2592000` (30 dias) e cookie `admin` com `SameSite=Strict` (12 h). Token de 32 bytes aleatórios; no banco só fica o SHA-256. Login cria um token novo — não há fixação de sessão. Logout apaga a linha da sessão e limpa a cookie. **Trocar a senha fecha as outras sessões.**
- **Worker — login sem enumeração por tempo:** `entrar` sempre calcula o PBKDF2 (com sal falso quando o usuário não existe) e compara em tempo constante; PBKDF2 com 100.000 iterações e sal aleatório de 16 bytes; senha de 8 a 200 caracteres.
- **Worker — CSRF e validação:** pedidos que mudam algo (`POST`/`PUT`/`PATCH`/`DELETE` em `/api/*`) exigem `Origin` igual à origem do site (403 caso contrário); não há rota GET que mude estado; o Worker não emite cabeçalhos CORS. Todos os corpos têm limite (`leerJson`: registro/entrar 2.000, perfil ~202.000, progresso 300.000, exercícios 1.810.000, explicar/apresentar 60.000, completar 30.000, assistente 120.000, buscar 40.000, code-publico 8.000); JSON inválido dá 400 `json`, corpo grande dá 413.
- **Worker — mídia:** MIME na lista fechada (imagens, vídeo, áudio, `application/octet-stream` — sem `text/html` e sem SVG) e `x-content-type-options: nosniff` ao servir; pedaços com tamanho exato e `listo` exige todos os pedaços; quotas por usuário (150 MB/arquivo, 300 MB no total); DELETE/PUT conferem o dono antes.
- **Worker — chave da Groq:** nunca vai para o cliente; os erros devolvem só códigos (`groq`, `limite_groq`, `sin_clave`); `wrangler.toml` não tem segredos e define limites para IA e login.
- **Web — escape padrão:** `escaparHtml` (`web/index.html:5454`) é usado em praticamente todos os `innerHTML` com dados; `pintarMarkdownIA` (`:22388`) escapa antes de formatar e usa `textContent` nos blocos de código; a prévia Markdown usa marked + DOMPurify + iframe `sandbox=""` + CSP; componentes e prévia do app usam sanitizador próprio e sandbox sem `allow-same-origin`; `postMessage` sempre checa `ev.source`/origem; o único `eval` é Python no depurador, alimentado só pelo que o próprio usuário digita; `javascript:` é bloqueado nas URLs do GitHub e nos links de Markdown; o CRM inteiro é montado por DOM/`textContent`. Não foi encontrado XSS via nomes/conteúdo de arquivos, notas, dados do CRM, respostas da IA (Ollama/Groq), nomes de projetos, saída de comandos ou erros da ponte.
- **Web — token:** só em memória, nunca no `localStorage` nem na URL (ver R4-6 acima).

## Observações (não são bugs confirmados)

- **JDT LS / Maven/Gradle — pergunta aberta, não verificada.** Não há Java nesta VM nem pasta `codestudio-lsp`, por isso não foi possível reproduzir se a importação de um projeto Maven/Gradle pelo JDT LS executa plugins de build ao abrir o projeto. Vale uma sonda no PC com Java, antes de abrir projetos Maven/Gradle baixados.
- **Sessões acumuladas no Worker:** cada login cria uma sessão nova sem invalidar as antigas (multi-dispositivo por desenho); só as expiradas são limpas. Não é bug, mas vale notar: não há teto de sessões simultâneas por usuário.
- **`dentroReal` tem uma corrida TOCTOU teórica** entre a verificação e a escrita, mas exige um escritor concorrente dentro do projeto — sem caminho realista sem execução de código prévia.
- **O `puertoLibre` do adaptador** (reservar e largar a porta antes de ligar) está documentado no código e o adaptador tenta de novo até 3 vezes.
- **DevTools no Electron:** não há desativação explícita, mas isso só afeta quem já está no PC do usuário; não é vetor remoto.
