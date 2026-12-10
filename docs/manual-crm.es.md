# Manual del CRM de la asesoría — Codestudio

> **Basado solo en el código del commit 7d75b98.**
> Fuentes: `scripts/crm_local.mjs`, `scripts/crm_modelos.mjs`, `scripts/crm_facturas.mjs`,
> `scripts/crm_informes.mjs`, `scripts/crm_ia.mjs`, `scripts/pruebas_crm.mjs`
> (65 pruebas) y las pantallas del CRM en `web/index.html` (desde la línea 25556).
> Donde una función pedida no existe en el código, está escrito
> **“no encontrado en el código”** — no se ha inventado.
> Las referencias `archivo:línea` son del commit 7d75b98; las rutas son
> `POST /pc/crm/<grupo>` con `{accion, …}` (`scripts/crm_local.mjs:1033-1093`).

## Para qué sirve, en una frase

El CRM es la agenda de la asesoría de inmigración en España dentro de Codestudio:
clientes, procedimientos de extranjería, plazos, documentos, pagos, facturas
españolas, modelos de contrato, informes y un asistente de IA que solo corre
en este PC — todo guardado cifrado en el propio PC, sin ir a internet.

## Dónde está y cómo se entra

- **Solo en el programa de Codestudio para Linux.** Las pantallas del CRM solo
  existen en la vista nativa (`web/index.html:5496`, `25557-25805`): en la
  versión web el CRM no se abre — `pedirCrm` lanza `cancelado_crm` sin
  `window.codestudioNativo` (`web/index.html:25611-25612`).
- **Sin cuenta en la nube.** No hay inicio de sesión de usuario ni varios
  usuarios: quien abre el programa en este PC y sabe la clave maestra abre
  la caja fuerte.
- **Datos en el PC:** `~/.local/share/codestudio-crm/` (`scripts/crm_local.mjs:45-48`):
  `crm.db` (SQLite), `docs/<id>.bin` (documentos cifrados) y `copias/*.crmbak`.
  Carpeta 0700 y archivos 0600. Nada de esto va a Git ni a ningún proyecto.
- **Menú del CRM** (`web/index.html:25783-25805`): Clientes, Procesos (kanban),
  Plazos, Datos de la asesoría, Modelos, Facturas, Informes y Configuración
  del CRM (copias de seguridad). La ficha de cada cliente tiene las pestañas
  Datos, Procesos, Documentos, Pagos, Facturas e Historial
  (`web/index.html:26589-26610`).
- **Exige Node 22** para el SQLite integrado: sin `node:sqlite` el puente
  responde `503 sin_sqlite` (`scripts/crm_local.mjs:75-83`). En Electron/Node 20
  el CRM no se abre.

---

## 1. Caja fuerte y clave maestra

### 1.1 Qué es la caja fuerte

Todos los datos del CRM viven dentro de una caja fuerte cifrada. La clave
maestra pasa por **scrypt (N=2¹⁷, r=8, p=1, sal aleatoria de 16 bytes)** y da
una clave **AES-256-GCM** que existe **solo en la memoria** del proceso del
ayudante local (`scripts/crm_local.mjs:50`, `164-193`). La clave maestra nunca
se guarda ni se registra en ningún sitio.

### 1.2 Crear la caja fuerte — primer uso

1. Abra la vista del CRM. Como aún no hay caja fuerte, aparece “Criar cofre do CRM”
   (`web/index.html:25713-25728`).
2. Escriba la clave maestra **dos veces** (la pantalla exige que sean iguales).
3. **Mínimo de 12 caracteres** (`scripts/crm_local.mjs:51`, `209-212`;
   error `clave_corta`, 400). Máximo de 1024 caracteres.
4. La creación devuelve `sinRecuperacion: true` y el aviso
   “No hay recuperación de la clave maestra…” (`scripts/crm_local.mjs:56`).

> **No hay recuperación de clave. No existe “olvidé la clave”, pregunta
> secreta ni correo de recuperación — no encontrado en el código.**
> Si olvida la clave maestra, los datos del CRM no se pueden abrir.
> Guarde la clave en un gestor de claves, fuera de este PC, antes de crear
> ningún cliente. Crear la caja fuerte dos veces da error 409 `existe`.

### 1.3 Abrir y bloquear

- **Abrir:** escriba la clave maestra en la pantalla “Abrir cofre”. Con la
  clave correcta la caja fuerte se abre y la pantalla muestra el bloqueo
  automático (`web/index.html:25633-25645`).
- **Bloqueo automático tras 15 minutos sin uso** (`INACTIVIDAD`, `scripts/crm_local.mjs:52`;
  comprobado cada 30 s, línea 195). El botón “Bloquear agora” está en la barra
  de estado del programa (`web/index.html:25648-25660`, `27160-27163`).
- **Al reiniciar el ayudante/programa la caja fuerte se cierra** — la clave
  solo vive en memoria.
- **Sin la caja fuerte abierta, casi todo responde `423 cerrado`**
  (`scripts/crm_local.mjs:188-191`, `1077-1083`). Solo funcionan sin ella:
  ver el estado, crear, abrir, cerrar e importar una copia cuando aún no
  hay caja fuerte (`SIN_LLAVE`, línea 1085).

### 1.4 Clave errónea — espera creciente

Tras **5 errores seguidos**, la caja fuerte impone una espera: **30 s, luego
60 s, 120 s… hasta 1 hora** (`scripts/crm_local.mjs:230-245`). El conteo queda
guardado en la base de datos, así que **reiniciar no borra la espera**.
Errores posibles: `401 clave` (con `intentosAntesDeEspera`) y `429 espera`
(con `segundos`). No hay bloqueo permanente ni aviso por correo.

### 1.5 Qué va cifrado y qué queda en claro

Cifrado campo a campo (AES-256-GCM, nonce aleatorio de 12 bytes,
AAD `tabla:campo:id`, para que un valor no se pueda mover a otra fila)
(`scripts/crm_local.mjs:167-186`): prácticamente todo lo que dice algo del
cliente o de su caso — nombre, apellidos, idioma, consentimiento, documento,
nacionalidad, nacimiento, teléfono, correo, dirección, observaciones; tipo,
estado, expediente, oficina, fechas, honorarios y notas del procedimiento;
título y tipo del plazo; nombre, tipo MIME y contenido del documento; concepto,
importe, fecha y método del pago; nota de atención y detalle del historial;
checklist, lista de tipos editados y datos de la asesoría.

En claro quedan solo: ids aleatorios, fechas técnicas (`creado`/`actualizado`,
fecha de cada evento del historial), la fecha `vence` de los plazos (para
ordenar y filtrar en SQL), las marcas hecho/pagado, el tamaño de los documentos,
el estado de la factura y, en el historial, entidad/acción y un `resumen`
genérico fijo (“Cliente creado”, “Estado cambiado”, “Documento adjuntado”…),
sin ningún dato. Las 65 pruebas de `scripts/pruebas_crm.mjs` comprueban por
lectura binaria y `strings` que ninguno de esos datos aparece en claro en `crm.db`.

**Límite conocido:** el journal borrado de una migración puede dejar páginas
antiguas en los bloques libres del disco, fuera de SQLite (nota en `TAREFAS.md`,
sección del cifrado ampliado). Borrar dentro del CRM usa `PRAGMA secure_delete = ON`
(`scripts/crm_local.mjs:141`), pero eso no borra las copias `.crmbak` antiguas
(ver capítulo 9).

Rutas: `POST /pc/crm/cofre` — `estado`, `crear`, `abrir`, `cerrar`
(`scripts/crm_local.mjs:1038-1043`).

---

## 2. Clientes y RGPD

### 2.1 Crear y editar un cliente

Menú Clientes → “Novo cliente” (`web/index.html:26468-26535`). Campos de la ficha
(`scripts/crm_local.mjs:396-419`):

| Campo | Regla en el código |
|---|---|
| Nombre | obligatorio, hasta 120 caracteres |
| Apellidos | hasta 160 caracteres |
| Documento | tipo: pasaporte, NIE, DNI u otro; número hasta 40 caracteres |
| Nacionalidad | hasta 80 caracteres |
| Nacimiento | fecha `AAAA-MM-DD` |
| Teléfono | hasta 40 caracteres; debe empezar por `+` o dígito |
| Correo | hasta 254 caracteres; debe tener formato de correo |
| Dirección | hasta 400 caracteres |
| Idioma de atención | hasta 40 caracteres, texto libre |
| Observaciones | hasta 20 000 caracteres |
| Consentimiento RGPD | **fecha, finalidad y versión — los tres obligatorios en pantalla** (`web/index.html:26561-26565`) |
| Consentimiento para IA local | interruptor sí/no (ver capítulo 8) |

El cliente recibe un **id aleatorio de 16 caracteres**
(`scripts/crm_local.mjs:259-260`). No hay número de cliente secuencial ni
campo de NIF propio del cliente más allá del documento.

### 2.2 Buscar clientes

La lista muestra el nombre, cuántos procedimientos tiene y cuántos están activos
(`scripts/crm_local.mjs:444-468`). La búsqueda (sin acentos, sin mayúsculas)
busca en el nombre y, también, en el número de documento, el teléfono y el
correo. No hay búsqueda por expediente, oficina o nacionalidad en la lista de
clientes — el expediente se busca dentro de los procedimientos.

### 2.3 Historial y notas de atención

Cada cliente tiene la pestaña Historial (`web/index.html:27120-27145`):
- **“Nova nota de atendimento”** — texto hasta 20 000 caracteres, cifrado.
- El historial registra automáticamente creaciones, ediciones, cambios de
  estado, documentos, pagos, facturas y uso de la IA, con fecha y hora.
- El `resumen` visible en claro es siempre un texto genérico fijo; el detalle
  concreto (por ejemplo, “arraigo social: documentación → presentado”)
  queda cifrado (`scripts/crm_local.mjs:351-378`).

**No encontrado en el código:** enviar la nota o el historial por correo,
imprimir el historial, o filtrar el historial por fecha/tipo.

### 2.4 Exportar los datos de un cliente (RGPD — acceso y portabilidad)

En la pestaña Datos de la ficha hay **“Exportar dados do cliente (RGPD)”**
(`web/index.html:26614-26617`). Descarga un archivo `cliente-rgpd.json`
con todo del cliente en JSON legible: ficha, procedimientos, plazos, pagos,
documentos (metadatos), facturas e historial (`scripts/crm_local.mjs:502-515`,
`exportarCliente`). Úselo antes de borrar un cliente con facturas (ver 2.5)
y cuando un cliente pida una copia de sus datos.

### 2.5 Borrar un cliente (RGPD — derecho de supresión)

1. En la pestaña Datos, pulse “Apagar cliente”.
2. La pantalla pide **escribir el nombre completo del cliente** exactamente
   como está en la ficha y luego confirmar (`web/index.html:26618-26635`).
3. El servidor exige `confirmado: true` y borra de verdad: cliente,
   procedimientos, plazos, pagos, documentos (archivos `.bin` borrados
   tras ponerlos a cero), borradores de factura e historial
   (`scripts/crm_local.mjs:479-500`). Queda solo un evento anónimo
   “cliente borrado” para auditoría, sin nombre ni datos.

**Retención legal — la excepción:** un cliente con **facturas emitidas, pagadas,
anuladas o rectificativas no se borra**: la respuesta es `409 tiene_facturas`
con `{facturas: n}` (`scripts/crm_local.mjs:479-500`). Exporte primero
(`exportarCliente` o el CSV de facturas, capítulo 7) y conserve las facturas
el plazo legal. Solo los borradores de factura se borran en cascada.

**Límite importante:** las copias `.crmbak` anteriores **todavía contienen al
cliente borrado** hasta que roten (solo quedan las 10 últimas) o se borren
en “Configuración del CRM” (capítulo 9). Borrar en el CRM no borra las copias.

### 2.6 Lo que el CRM no comprueba

- **No valida NIF/NIE/pasaporte español** (solo el formato general del
  documento y, en la asesoría, el NIF con 8–15 caracteres alfanuméricos).
- **No comprueba si el correo o el teléfono existen** — solo el formato.
- **No detecta clientes duplicados:** se pueden crear dos clientes con el
  mismo nombre y documento; no hay aviso de duplicado en el código.

---

## 3. Procedimientos y plazos

### 3.1 Tipos y estados de procedimiento

Tipos iniciales (`scripts/crm_local.mjs:301-303`, editables — ver 3.3):
arraigo social, arraigo laboral, arraigo familiar, arraigo sociolaboral,
arraigo socioformativo, reagrupación familiar, estancia por estudios,
residencia no lucrativa, nómada digital, tarjeta familiar UE,
nacionalidad española, homologación/equivalencia de títulos, renovación,
NIE/TIE, recurso, otro.

Estados (`scripts/crm_local.mjs:304`): consulta, documentación, presentado,
requerimiento, resuelto favorable, resuelto desfavorable, recurso, archivado.
Se consideran **cerrados** para el conteo de “activos”: archivado,
resuelto favorable y resuelto desfavorable (`scripts/crm_local.mjs:442`).

Campos del procedimiento (`scripts/crm_local.mjs:525-556`): tipo, estado,
expediente (hasta 80 caracteres), oficina (hasta 160), fechas de inicio,
presentación y resolución (`AAAA-MM-DD`), honorarios (en céntimos, entero)
y notas (hasta 20 000 caracteres). El procedimiento pertenece siempre a un
cliente; no se puede cambiar de cliente después de creado (da error 400).

### 3.2 Kanban y lista

La vista Procesos es un tablero kanban por estado (`web/index.html:26672-26735`):
arrastre un procedimiento de una columna a otra para cambiar el estado — el
cambio queda registrado en el historial. Se puede filtrar por estado y por tipo.
No hay ordenación manual ni límite de procedimientos por cliente en el código.

### 3.3 Editar los tipos de procedimiento

En Procesos, la acción `procesos:tipos` (`scripts/crm_local.mjs:589-596`)
permite sustituir la lista de tipos (hasta 100 tipos, hasta 80 caracteres cada
uno). La lista editada queda cifrada en `meta`. Atención: los procedimientos
ya creados mantienen el tipo antiguo como texto; cambiar la lista no renombra
procedimientos.

### 3.4 Plazos — “O meu dia”

Un plazo tiene título (obligatorio, hasta 300 caracteres), fecha y hora
(`AAAA-MM-DD` o `AAAA-MM-DDTHH:MM`; solo la fecha vale como fin del día),
tipo (requerimiento, cita, renovación, recurso, otro) y hecho/pendiente
(`scripts/crm_local.mjs:598-651`).

- **“O meu dia” / “Prazos da assessoria”:** en la vista inicial del programa,
  el panel muestra los plazos próximos (`web/index.html:26917-26948`) usando
  `plazos:proximos` — por defecto los próximos **14 días** y los ya vencidos
  sin hacer (`scripts/crm_local.mjs:633-638`; `dias` puede ir de 0 a 366).
- **Vista Plazos:** lista todos los plazos ordenados por la fecha de
  vencimiento, con filtros por procedimiento, período y hecho/pendiente
  (`scripts/crm_local.mjs:623-631`, `web/index.html:26888-26915`).
  Marcar un plazo como hecho (o volver a pendiente) queda en el historial.
- **No encontrado en el código:** recordatorios automáticos, notificaciones,
  envío de correo/SMS/WhatsApp al cliente o a la asesoría cuando un plazo
  se acerca, y sincronización con calendario (Google/Outlook). El CRM solo
  **muestra** los plazos; hay que abrir el programa para verlos.

### 3.5 Pagos de un procedimiento

En la pestaña Pagos de la ficha del cliente (`web/index.html:27060-27110`):
- Cada pago tiene concepto (obligatorio, hasta 300 caracteres), importe en
  euros (guardado en **céntimos, entero**), fecha (`AAAA-MM-DD`), método
  (texto libre hasta 60 caracteres, por ejemplo “transferencia”, “bizum”)
  y pagado/pendiente (`scripts/crm_local.mjs:711-746`).
- El resumen del mes muestra recibido, pendiente, número de pagos y total
  pendiente (`pagos:resumen`, `scripts/crm_local.mjs:746-758`; mes `AAAA-MM`,
  por defecto el mes actual).
- Los pagos de una factura con procedimiento también aparecen aquí (ver 5.5).
- **No encontrado en el código:** enlazar el pago con una cuenta bancaria,
  importar extractos, conciliación bancaria, recibos en PDF separados, o
  avisar de pagos atrasados.

### 3.6 Checklist de documentos por tipo de procedimiento

Cada tipo de procedimiento tiene una lista de partida de documentos exigidos
(`scripts/crm_local.mjs:308-327`) — por ejemplo, para arraigo social:
pasaporte completo en vigor, formulario oficial (modelo EX) firmado,
justificante de la tasa (modelo 790), certificado de empadronamiento
histórico, antecedentes penales apostillados y traducidos, informe de
inserción social y contrato de trabajo o medios económicos.
La lista se puede editar por tipo (`procesos:requisitos`,
`scripts/crm_local.mjs:331-349`; hasta 100 ítems, hasta 300 caracteres cada uno).
El código avisa en el comentario que conviene revisar la lista con la normativa
vigente — **los requisitos no se actualizan automáticamente**.

---

## 4. Documentos

### 4.1 Adjuntar, ver y borrar

En la pestaña Documentos de la ficha (`web/index.html:26963-27058`):
- **Adjuntar:** elija el procedimiento y el archivo. El contenido se cifra y
  se guarda en `docs/<id>.bin`; el nombre original y el tipo MIME quedan
  cifrados en la base de datos (`scripts/crm_local.mjs:672-693`).
- **Límite: 25 MB por documento** (`MAX_DOC`, `scripts/crm_local.mjs:53`;
  error `413 grande`). No hay límite total de documentos en el código.
- **Abrir/descargar:** el archivo se descifra en el momento y se descarga;
  la apertura queda registrada en el historial (“Documento abierto”).
- **Borrar:** el archivo `.bin` se pone a ceros y se borra, y el registro
  desaparece de la base de datos (`scripts/crm_local.mjs:664-666`, `704-709`).

### 4.2 Checklist y documentos que faltan

Por procedimiento, la vista muestra el checklist del tipo con los documentos
ya adjuntados marcados (`web/index.html:26823-26853`). Un documento cuenta
como adjuntado cuando el nombre es igual al ítem del checklist o empieza por
`"<ítem> — "` (`web/index.html:26959-26961`). El asistente de IA (capítulo 8,
tarea `faltantes`) usa esta misma comparación.

### 4.3 Lo que los documentos no hacen

- **No encontrado en el código:** vista previa de PDF/imagen dentro del
  CRM, OCR, firma electrónica, envío de documentos al cliente o a la
  administración, control de versiones del mismo documento, ni carpetas/
  subcarpetas — los documentos son una lista plana por procedimiento.

---

## 5. Facturas españolas con IVA/IRPF y rectificativas

### 5.1 Antes de facturar: datos de la asesoría

Menú “Dados da assessoria” (`web/index.html:25853-25892`):
nombre, NIF, dirección, ciudad, correo, teléfono, IBAN, número de colegiado,
**serie de la factura** (por defecto `A`), **IVA por defecto 21 %** e
**IRPF por defecto 0 %**, y pie de la factura. Los datos quedan cifrados en
`meta` (`scripts/crm_modelos.mjs:117-149`).

Validaciones: correo con formato válido; **IBAN validado por la norma
ISO 13616 (módulo 97)**; NIF con 8–15 caracteres alfanuméricos;
serie con 1–5 caracteres (letras y números) y **nunca `R`** — la serie `R`
está reservada a las rectificativas; IVA/IRPF entre 0 y 100 %, con como
máximo 2 decimales.

### 5.2 Crear un borrador de factura

Menú Facturas → “Nova fatura” (`web/index.html:26073-26239`):
- Cliente (obligatorio), procedimiento (opcional, pero debe ser de ese cliente),
  fecha de la factura (obligatoria), vencimiento (si lo hay, igual o posterior
  a la fecha de la factura).
- **Líneas (1 a 100):** concepto (obligatorio, hasta 500 caracteres),
  cantidad (hasta 3 decimales, distinta de cero, hasta 100 000) y
  precio unitario en céntimos (puede ser negativo). Al crear desde un
  procedimiento, la pantalla sugiere una línea con los honorarios del
  procedimiento (`web/index.html:26122`).
- **IVA e IRPF de la factura:** por defecto los de la asesoría; se pueden
  cambiar por factura. Son porcentajes con como máximo 2 decimales.
- Mientras es **borrador**, la factura no tiene número ni código, se edita y
  se borra libremente, y el HTML muestra “Borrador — sin validez como factura”.

### 5.3 Cómo se calculan los importes

Importes en **céntimos (enteros)**. Por línea (`scripts/crm_facturas.mjs:28-39`):
`importe = cantidad × precio`, redondeado al céntimo; el IVA y la retención
de IRPF se calculan **por línea** (redondeo de la mitad lejos de cero, en BigInt)
y se suman; `total = base + IVA − IRPF`.
Ejemplo: honorarios de 1 000,00 € con IVA 21 % y sin IRPF → base 100 000,
IVA 21 000, total 121 000 céntimos (1 210,00 €).

### 5.4 Emitir — el número solo nace aquí

1. Para emitir, la factura debe ser un borrador.
2. **¿Faltan datos?** Emitir exige el **nombre y el NIF de la asesoría** y el
   **documento del cliente**: si falta alguno, error `400 faltan` con la lista
   (`scripts/crm_facturas.mjs:158-173`).
3. **Numeración correlativa sin huecos, por serie y año:**
   `A-2026-0001`, `A-2026-0002`… (`scripts/crm_facturas.mjs:19`, `86-106`).
   El número solo se asigna al emitir; los borradores no gastan número.
4. **La fecha de una factura nunca puede ser anterior a la última emitida de
   la misma serie:** error `409 fecha_anterior` con `{ultima}` — y el número
   no se gasta.
5. **Al emitir, los datos del cliente y de la asesoría quedan congelados**
   en la factura: si luego cambia la ficha del cliente o los datos de la
   asesoría, la factura emitida no cambia (`scripts/crm_facturas.mjs:108-117`, `158-173`).
6. La factura emitida **no se edita ni se borra** (error `409 no_editable`).

Para saber el próximo número sin emitir, existe la acción `facturas:siguienteNumero`
(`scripts/crm_facturas.mjs:98-106`) — es solo una previsión para hoy; el número
definitivo es el del momento de la emisión.

### 5.5 Marcar como pagada

Solo una factura **emitida** se puede marcar como pagada
(`scripts/crm_facturas.mjs:175-190`): fecha del pago (obligatoria) y
método (texto libre). Si la factura tiene procedimiento, el pago también se
crea en la tabla de pagos de ese procedimiento (capítulo 3.5) con el concepto
`Factura A-2026-0001` y el total de la factura. Una factura rectificativa no
se puede marcar como pagada por aquí (da error 409 `estado`).

### 5.6 Anular — siempre con rectificativa

Una factura emitida o pagada **no se borra ni se corrige**: se anula
(`scripts/crm_facturas.mjs:191-214`):

1. En la factura, “Anular fatura”, escriba el **motivo (obligatorio)** y confirme.
2. El CRM crea una **factura rectificativa en la serie `R`**, con las mismas líneas
   en cantidades negativas (importes negativos), **ya emitida**, con el
   número siguiente de la serie R en el año; la fecha es la de hoy (o la de la
   factura original, si hoy fuera anterior a ella).
3. La original queda con el estado **anulada** y guarda el motivo y el id de
   la rectificativa; la rectificativa apunta a la original (`rectificaA`).
4. En los informes, la anulada y la rectificativa se compensan (capítulo 7).

**No encontrado en el código:** corregir una factura emitida sin rectificativa,
borrar una factura emitida, o emitir una rectificativa manual sin anular
una original.

### 5.7 Imprimir / guardar en PDF

En la factura emitida, “Imprimir / salvar PDF” (`web/index.html:26240-26277`)
pide el HTML al puente (`facturas:html`) y abre la impresión del navegador.
El HTML es A4, con CSP `default-src 'none'` y sin scripts; todos los textos
están escapados (`scripts/crm_modelos.mjs:10-35`, `crm_facturas.mjs:251-300`).
El archivo PDF en sí lo genera el navegador/sistema — **el CRM no genera
PDF directamente, no encontrado en el código** — y el pie y el IBAN para
la transferencia vienen de los datos de la asesoría.

### 5.8 Listar y filtrar facturas

La lista (`scripts/crm_facturas.mjs:119-128`) filtra por cliente, estado
(borrador, emitida, pagada, anulada) y año, ordenada por la fecha más reciente
y luego por el código. **No hay** filtro por serie, por procedimiento o por
intervalo de importes, ni búsqueda por código — no encontrado en el código.

---

## 6. Modelos de contrato y marcadores

### 6.1 Datos de la asesoría (ver 5.1)

Los modelos usan los datos de la asesoría (nombre, NIF, dirección, ciudad,
correo, teléfono, IBAN, colegiado). Sin NIF, la pantalla avisa de que hay que
rellenarlo para emitir facturas — pero los contratos se pueden generar igual,
con los marcadores que faltan señalados (ver 6.4).

### 6.2 El modelo inicial

Al listar los modelos por primera vez, el CRM crea **una sola vez** el
modelo “Contrato de prestación de servicios” (`scripts/crm_modelos.mjs:162-169`).
El texto está en español e incluye objeto, honorarios, obligaciones del cliente,
resultado (sin garantía de resultado), protección de datos (RGPD y Ley
Orgánica 3/2018), duración y firmas. **Si borra este modelo, no vuelve** —
tendría que recrearlo a mano.

### 6.3 Crear y editar modelos

Menú Modelos (`web/index.html:25935-26008`):
- Cada modelo tiene nombre (obligatorio, hasta 200 caracteres), idioma
  (**es o pt**), tipo (**contrato, carta u otro**) y cuerpo (texto,
  hasta **100 000 caracteres**).
- El editor muestra la lista de marcadores disponibles y un botón por marcador
  para insertarlo en el texto; al lado, la vista previa se actualiza.
- Borrar un modelo exige confirmación (`modelos:borrar`,
  `scripts/crm_modelos.mjs:196-206`).

### 6.4 Marcadores `{{…}}`

Los 22 marcadores (`VARIABLES`, `scripts/crm_modelos.mjs:65-83`):

| Marcador | Valor |
|---|---|
| `{{cliente.nombre}}`, `{{cliente.apellidos}}` | Nombre y apellidos |
| `{{cliente.documento}}`, `{{cliente.tipoDocumento}}` | Número y tipo del documento |
| `{{cliente.nacionalidad}}`, `{{cliente.direccion}}`, `{{cliente.email}}`, `{{cliente.telefono}}` | Datos del cliente |
| `{{proceso.tipo}}`, `{{proceso.expediente}}`, `{{proceso.oficina}}` | Datos del procedimiento |
| `{{proceso.honorarios}}` | Honorarios con formato, p. ej. `1.200,00 €` |
| `{{asesoria.nombre}}`, `{{asesoria.nif}}`, `{{asesoria.direccion}}`, `{{asesoria.ciudad}}`, `{{asesoria.email}}`, `{{asesoria.telefono}}`, `{{asesoria.iban}}`, `{{asesoria.colegiado}}` | Datos de la asesoría |
| `{{fecha.hoy}}`, `{{fecha.hoyLarga}}` | Fecha de hoy (`10/12/2026`, `10 de diciembre de 2026` / en pt, `10 de dezembro de 2026`) |

Reglas (`scripts/crm_modelos.mjs:223-245`):
- Un marcador **sin valor o desconocido** aparece en el documento como
  `______` con fondo amarillo, y su nombre va a la lista `faltan`
  que la pantalla muestra (“Campos faltantes: …”).
- El texto del modelo y los datos **nunca entran como HTML**: todo se escapa;
  el HTML generado no tiene scripts y lleva una CSP que no deja cargar nada.
- La vista previa (`modelos:vistaPrevia`) **no guarda nada**; generar
  (`modelos:generar`) guarda el HTML como documento cifrado del procedimiento,
  con el nombre `contrato-<tipo>-<fecha>.html` (por ejemplo,
  `contrato-arraigo-social-2026-12-10.html`) y registra “Documento generado
  desde un modelo” en el historial.

**No encontrado en el código:** marcadores de plazos, pagos, facturas o
de campos personalizados; condiciones (`{{si …}}`) o repeticiones en los modelos;
firma electrónica; envío del contrato al cliente.

---

## 7. Informes y trimestre 303/130

### 7.1 Resumen de un período

Menú Informes (`web/index.html:26317-26400`): elija `desde` y `hasta`
(inclusive) y cargue. El resumen (`informes:resumen`,
`scripts/crm_informes.mjs:43-72`) muestra:

- **Facturado:** base, IVA, IRPF y total de las facturas emitidas, pagadas,
  anuladas y rectificativas en el período (la anulada y la rectificativa
  se compensan). Por mes, facturado y cobrado, con gráfico.
- **Cobrado:** pagos marcados como recibidos en la tabla de pagos **más**
  las facturas pagadas sin procedimiento (cuyo pago no está en esa tabla).
- **Pendiente:** total de las facturas emitidas todavía sin pagar; **vencidas:**
  de ellas, las que ya pasaron el vencimiento.
- **Procedimientos:** iniciados en el período por tipo y por estado; favorables y
  desfavorables resueltos en el período.
- **Plazos vencidos** sin hacer dentro del período y **clientes nuevos**
  en el período.

Criterio de las fechas: por la fecha de la factura o del pago; los procedimientos
cuentan por la fecha de inicio (o de alta, si no la hay). Todo se calcula
descifrando en memoria.

### 7.2 Trimestre — modelos 303 y 130 (solo informativo)

En la misma pantalla, elija el año (2000–2100) y el trimestre (1–4).
`informes:trimestre` (`scripts/crm_informes.mjs:74-85`) devuelve, para el
trimestre: **base imponible, IVA repercutido, IRPF retenido y número de
facturas** — sumando base, IVA e IRPF de **todas** las facturas emitidas en
el trimestre, incluidas anuladas y rectificativas (que se compensan).

> **Aviso que el propio CRM muestra:** “Solo informativo: revisa los
> modelos 303 y 130 con tu gestor antes de presentarlos.”
> **El CRM no rellena ni presenta los modelos 303/130 a la AEAT — no
> encontrado en el código.** No calcula deducciones, pagos fraccionados del
> 130 más allá del IRPF retenido en las facturas, ni el IVA deducible de gastos
> (no hay registro de gastos de proveedores — ver capítulo 10).

### 7.3 Exportar CSV

En la pantalla de Informes, “Exportar CSV” (`scripts/crm_informes.mjs:92-140`):
- Tipos: **facturas, pagos o procesos**; siempre dentro del período
  elegido (`desde`–`hasta`).
- Formato: **separador `;`** (Excel en español), **UTF-8 con BOM**,
  líneas CRLF. Importes en euros con coma decimal (p. ej. `-416,89`).
- Contra la inyección de fórmulas: cualquier celda de texto que empiece por
  `= + - @`, tabulador o retorno de carro lleva un apóstrofo delante
  (los importes, escritos por el módulo como números, no pasan por ese filtro).
- El archivo se llama `crm-<tipo>-<desde>_<hasta>.csv` (con `-2`, `-3`…
  si ya existe) y se crea con `O_EXCL` (nunca pisa ni sigue un enlace)
  y permisos **0600**, **en la carpeta que elija en el PC** (la ventana de
  elección de carpeta se abre en el PC). Si cancela, la respuesta es `{cancelado: true}`.
- Si el programa no puede abrir el selector de carpeta, error
  `503 sin_selector`.

Contenido de cada CSV: facturas — código, estado, fecha, vencimiento, cliente,
documento, base, % IVA, IVA, % IRPF, retención, total, “rectifica a” y motivo;
pagos — fecha, cliente, procedimiento, concepto, importe, método, recibido;
procedimientos — cliente, tipo, estado, expediente, oficina, fechas y honorarios.

**No encontrado en el código:** exportar en Excel (.xlsx), PDF de informes,
exportar clientes o plazos en CSV, ni programar exportaciones automáticas.

---

## 8. Asistente de IA local

### 8.1 Solo local, solo con consentimiento

El asistente corre **solo en este PC, con Ollama** (`scripts/crm_ia.mjs:1-27`):
- Destino fijo: `http://127.0.0.1:11434` — escrito en el código, sin
  configuración ni variable que lo cambie; no sigue redirecciones.
- **Solo modelos locales:** los modelos “cloud” de Ollama (nombre terminado en
  `-cloud` o `:cloud`, o campos `remote_*` en `/api/tags` o `/api/show`)
  se descartan siempre; antes de usar un modelo, se confirma en
  `/api/show` que no es remoto. Sin modelo local, el estado es
  `{disponible: false, motivo: "sin_modelo_local"}` (sin Ollama:
  `motivo: "sin_ollama"`) y el pedido da `503`.
- **Consentimiento obligatorio:** el cliente debe tener el interruptor
  “Consentimento para IA local” activado en la ficha (capítulo 2.1). Sin él,
  error `403 sin_consentimiento` **y no se hace ninguna llamada**
  (`scripts/crm_ia.mjs:157-160`). Retirar el consentimiento apaga el
  asistente para ese cliente; la fecha del consentimiento queda guardada.
- Modelos preferidos para redactar, si están instalados
  (`scripts/crm_ia.mjs:25`): `qwen2.5:7b`, `qwen2.5:14b`, `llama3.1:8b`,
  `mistral`, `gemma2`, `qwen2.5-coder:7b`, `qwen2.5`; si no, el primer
  modelo local que no sea solo de autocompletar (`-base`) ni de embeddings.

### 8.2 Las 4 tareas

En el procedimiento, sección “Assistente” (`web/index.html:26402-26460`): elija
la tarea y el idioma de la respuesta (**pt o es**), escriba una indicación
adicional (opcional, hasta 2000 caracteres) y pulse “Gerar com IA local”.

| Tarea | Qué pide |
|---|---|
| `resumen` | Resumen del caso: en qué punto está, qué falta, próximos pasos y plazos |
| `faltantes` | Compara el checklist con los documentos adjuntos y dice qué falta o conviene revisar, y qué pedir al cliente |
| `correo` | Borrador de correo al cliente sobre el punto del procedimiento y lo que debe aportar |
| `requerimiento` | Borrador de respuesta a un requerimiento de la Oficina de Extranjería para el expediente, con la documentación indicada (en pt, el texto final se pide en español) |

El asistente **no envía nada por sí solo**: devuelve un texto en una caja
editable para revisarlo antes de usarlo. **No encontrado en el código:** enviar
el correo generado, guardar el texto generado como documento o nota, ni
reutilizar el texto sin revisión humana.

### 8.3 Qué se envía — seudonimización

Antes de enviar, los datos personales se sustituyen por marcadores
(`scripts/crm_ia.mjs:84-129`): nombre y apellidos (completos y cada palabra),
documento, teléfono (también sin el prefijo del país), correo, dirección y
expediente pasan a `[CLIENTE]`, `[DOC]`, `[TELEFONO]`, `[EMAIL]`,
`[DIRECCION]` y `[EXPEDIENTE]` — en todo el texto enviado, incluidas notas,
nombres de documentos y la indicación escrita, sin distinguir mayúsculas ni
acentos y con separadores variables en los números. **No se envían la fecha de
nacimiento ni las observaciones.** En la respuesta, los marcadores vuelven a ser
los datos reales, solo en la respuesta mostrada en pantalla.

**Límite:** un dato de otra persona escrito en las notas (otro nombre, otro
teléfono) no se reconoce ni se seudonimiza.

El contexto enviado incluye: nacionalidad e idioma del cliente, tipo y estado
de los procedimientos, oficina, fechas, plazos, checklist, nombres de los
documentos adjuntos y notas del procedimiento — hasta **24 000 caracteres**.

### 8.4 Límites y errores

- Ver Ollama: **1,5 s**; respuesta: **120 s**; respuesta máxima:
  **256 KB** (y 20 000 caracteres de texto); temperatura 0,3.
- Errores (`scripts/crm_ia.mjs:29-52`): `503 ia_no_disponible` (Ollama fuera),
  `504 ia_tiempo` (tardó más de 120 s), `502 ia_error` (respuesta inválida
  o vacía), `502 ia_respuesta_grande` (más de 256 KB).
- **El contenido nunca se registra:** ni en consola ni en el historial. El
  historial anota solo “Asistente de IA usado” y, cifrado en `detalle`,
  `IA: <tarea>` — la tarea “requerimiento” nunca queda en claro.
- La pantalla comprueba el estado al abrir la sección y desactiva los botones
  si no hay modelo local (`web/index.html:26439-26462`).

---

## 9. Copias de seguridad

### 9.1 Qué es una copia `.crmbak`

Formato (`scripts/crm_local.mjs:860-868`): archivo `crm-AAAAMMDD-HHMMSS[-motivo].crmbak`
con la base de datos entera (instantánea con `VACUUM INTO`) y los `docs/*.bin`,
cifrados con AES-256-GCM con la clave de la caja fuerte. La copia **no se abre sin
la clave maestra de cuando se hizo** — guardar la copia sin la clave no sirve.

### 9.2 Copia automática y manual

- **Automática diaria al abrir la caja fuerte:** si la última copia tiene más de
  24 horas, se hace una copia `…-auto` al abrir (`scripts/crm_local.mjs:921-923`).
- **Manual:** en Configuración del CRM → “Fazer cópia agora”
  (`web/index.html:27152-27160`), o `copia:exportar`. También se puede pedir
  una copia extra en una carpeta elegida en el PC (por ejemplo, un pendrive):
  `copia:exportar` con `destino: "elegir"` (`scripts/crm_local.mjs:1065-1075`).
- **Solo quedan las 10 copias más recientes** (`MAX_COPIAS`, línea 54); las más
  antiguas se borran al crear una nueva. Las copias `antes-importar` y
  `antes-migrar` cuentan para el límite de 10.

### 9.3 Restaurar una copia

1. En Configuración del CRM, junto a la copia, “Restaurar cópia…”.
2. La pantalla pide **escribir `RESTAURAR`** exactamente como aparece y
   confirmar que restaurar **sustituye los datos actuales**
   (`web/index.html:27174-27202`).
3. Escriba la **clave maestra de la copia** (puede ser distinta de la actual).
4. Antes de sustituir, el programa hace una copia de los datos actuales
   (`…-antes-importar`). Después, sustituye la base de datos y los documentos
   y abre la caja fuerte con la clave de la copia (`scripts/crm_local.mjs:941-1010`).
5. Una copia de una versión anterior se convierte al restaurar (migración
   del esquema 1 → 2/3).

**Restaurar es destructivo:** los datos actuales solo sobreviven en la copia
`antes-importar`. Confirme que la copia a restaurar es la correcta y que sabe
su clave antes de empezar.

### 9.4 Borrar una copia

Borrar una copia existe en el puente (`copia:borrar`, exige
`confirmado: true`; `scripts/crm_local.mjs:1055-1062`), pero **no hay
botón para borrar en pantalla**: la pantalla de Configuración
(`web/index.html:27147-27172`) muestra solo “Restaurar cópia…”. Para borrar
una copia sin el puente, borre el archivo `.crmbak` en el disco, con la
caja fuerte cerrada y el programa parado.

### 9.5 Regla de oro

Una copia solo protege si está **fuera de este PC** (pendrive, disco externo)
y si la clave maestra está guardada en otro lugar seguro. Una copia en la
misma carpeta de la base de datos no protege contra robo, incendio o fallo
del disco. **No encontrado en el código:** copia automática a la nube, a otro PC
o por correo — la copia extra es siempre manual, a una carpeta elegida.

---

## 10. Lo que el CRM no hace (no encontrado en el código)

Esta lista es tan importante como las funciones: nada de esto existe en el commit
7d75b98, así que no debe contar con ello.

- Enviar correos, SMS o WhatsApp (ni facturas, ni contratos, ni recordatorios).
- Recordatorios/notificaciones automáticas de plazos; sincronización con calendarios.
- Presentar los modelos 303/130 (u otro modelo fiscal) a la AEAT; rellenar
  declaraciones; calcular IVA deducible o gastos de proveedores.
- Registrar gastos de la asesoría o proveedores; conciliación bancaria;
  importar extractos; conexión con bancos o con Stripe/PayPal.
- Firma electrónica; envío de documentos al cliente o a la administración;
  portal del cliente para seguir el procedimiento.
- Varios usuarios, roles/permisos o registro de quién hizo qué
  más allá del historial interno de la caja fuerte.
- Detección de clientes duplicados; validación de NIE/NIF/pasaporte español.
- Exportar en Excel (.xlsx) o PDF de informes; programar exportaciones.
- Copia automática a la nube; recuperación de la clave maestra.
- Traducción automática de documentos; OCR; vista previa de PDF en el CRM.
- Campos personalizados en clientes/procedimientos, marcadores de plazos o
  facturas en los modelos, o condiciones en los modelos de contrato.

---

## 11. Errores más comunes

| Error | Qué significa | Qué hacer |
|---|---|---|
| `423 cerrado` | Caja fuerte cerrada o bloqueada por inactividad | Abra la caja fuerte con la clave maestra |
| `401 clave` | Clave errónea | Intente de nuevo; tras 5 errores hay espera |
| `429 espera` | Espera por demasiados errores | Espere los segundos indicados; reiniciar no ayuda |
| `400 datos` (+ `campo`) | Campo inválido o que falta | Corrija el campo indicado |
| `400 faltan` | Faltan datos para emitir la factura | Rellene nombre/NIF de la asesoría y documento del cliente |
| `404 no_existe` | Cliente/procedimiento/factura no existe | Compruebe si no se borró en otra vista |
| `409 existe` | La caja fuerte ya existe | Ábrala en lugar de crearla |
| `409 fecha_anterior` | Fecha de la factura anterior a la última emitida de la serie | Use una fecha igual o posterior |
| `409 no_editable` | Intentó editar/borrar una factura emitida | Anúlela con rectificativa (5.6) |
| `409 tiene_facturas` | Cliente con facturas emitidas no se borra | Exporte primero (2.5) |
| `428 confirmar` | Falta la confirmación | Confirme la acción destructiva en pantalla |
| `503 sin_sqlite` | Node sin `node:sqlite` (Electron/Node 20) | Use el programa con Node 22 |
| `503 sin_modelo_local` / `sin_ollama` | Sin modelo local de Ollama | Instale un modelo local en Ollama (cap. 8) |
| `503 sin_selector` | Sin selector de carpeta para el CSV | Elija la carpeta en el PC cuando se pida |
| `413 grande` | Documento de más de 25 MB | Divida o comprima el documento |

## Anexo — rutas `POST /pc/crm/<grupo>`

`scripts/crm_local.mjs:1033-1093`. Todas exigen la caja fuerte abierta, excepto
`cofre:estado/crear/abrir/cerrar` y `copia:importar` sin caja fuerte.

| Grupo | Acciones |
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

Límites globales del puente: cuerpo de 1 000 000 caracteres por pedido
(36 000 000 para documentos y copias); documento de 25 MB; modelo de
100 000 caracteres; observación/nota de 20 000 caracteres.

*Fin del borrador. Revise con el código antes de publicar: los números de
línea y los límites anteriores son del commit 7d75b98.*
