# Manual del CRM de la asesoría — Codestudio

Este manual es para usar el CRM en el día a día. Muestra, paso a paso,
qué pulsar en cada tarea. No hace falta saber programar para usar nada
de lo que aparece aquí.

El CRM es la agenda de la asesoría de inmigración dentro del programa
Codestudio: clientes, procesos, plazos, documentos, pagos, facturas
españolas, modelos de contrato, informes y un asistente de IA. Todo
queda guardado con clave **solo en este ordenador** — no hay cuenta en
la nube y nada va a internet. El CRM solo se abre en el programa
Codestudio para Linux; en la versión web no se abre.

## Antes de empezar: 4 avisos importantes

1. **La clave maestra no se puede recuperar.** Si la olvida, los
   datos del CRM no se vuelven a abrir. No existe "he olvidado la
   clave". Guarde la clave en un gestor de contraseñas, fuera de
   este ordenador, antes de dar de alta a ningún cliente.
2. **Una factura emitida no se borra ni se edita.** ¿Se equivocó en
   una factura emitida? Solo se anula, y el programa crea una factura
   rectificativa para compensarla (capítulo 9).
3. **Restaurar una copia sustituye los datos actuales.** Antes de
   restaurar, compruebe que la copia es la correcta y que conoce
   su clave (capítulo 13).
4. **Los informes no presentan impuestos.** Las cifras del trimestre
   son solo informativas: revise los modelos 303 y 130 con su
   gestoría antes de presentarlos (capítulo 11).

## 1. Crear el cofre (primer uso)

El cofre es donde quedan guardados con clave todos los datos del CRM.
Solo se crea una vez.

1. Abra la pantalla del CRM en el programa. Como aún no hay cofre,
   aparece "Crear cofre del CRM".
2. Escriba la clave maestra **dos veces** (las dos tienen que ser
   iguales).
3. Use una clave de **al menos 12 caracteres**. Puede mezclar letras,
   números y símbolos.
4. Listo: el cofre se crea y se abre en ese momento.

> **Guarde la clave antes de seguir.** Anótela en un gestor de
> contraseñas o en un lugar seguro fuera de este ordenador. Sin
> ella, nadie abre el CRM — ni el soporte, ni reinstalando el
> programa.

## 2. Abrir y bloquear el cofre

1. Abra la pantalla del CRM y escriba la clave maestra en la
   pantalla "Abrir cofre".
2. Para bloquearlo en ese momento, pulse **"Bloquear ahora"** en
   la barra de estado del programa.
3. El cofre **se bloquea solo tras 15 minutos sin uso** y también
   al cerrar o reiniciar el programa. Con el cofre bloqueado, casi
   nada del CRM funciona hasta volver a abrirlo con la clave.

**Clave incorrecta:** después de **5 intentos incorrectos seguidos**,
el cofre impone una espera — 30 segundos, luego 60, 120 y así
sucesivamente, hasta 1 hora. La espera queda registrada, así que
**cerrar y abrir el programa no sirve de nada**: espere el tiempo
que indica la pantalla.

## 3. Crear un cliente

1. En el menú, pulse **Clientes** y luego **"Nuevo cliente"**.
2. Rellene la ficha. El único campo obligatorio es el **nombre**.
   Los demás campos: apellidos, documento (pasaporte, NIE, DNI u
   otro, con el número), nacionalidad, fecha de nacimiento, teléfono,
   correo, dirección, idioma de atención y observaciones.
3. Rellene el **consentimiento RGPD**: fecha, finalidad y versión.
   Los tres son obligatorios.
4. Si el cliente permite el uso del asistente de IA, active el
   interruptor **"Consentimiento para IA local"** en la ficha
   (capítulo 12). Sin él, el asistente no funciona para ese cliente.
5. Pulse **Guardar**.

**Para encontrar un cliente:** en la lista de clientes, busque por
nombre, número de documento, teléfono o correo. La búsqueda ignora
acentos y mayúsculas. No se puede buscar por número de expediente,
oficina o nacionalidad en esa lista: el expediente se busca dentro
de "Procesos".

**Tenga en cuenta:** el CRM no comprueba si el correo o el teléfono
existen de verdad (solo el formato), no valida NIE/NIF/pasaporte
español y **no avisa si da de alta al mismo cliente dos veces**.
Compruébelo antes de crear la ficha.

### Ver el historial y escribir una nota de atención

En la ficha del cliente, abra la pestaña **Historial**. Allí se ve
todo lo ocurrido con el cliente (alta, ediciones, cambios de estado,
documentos, pagos, facturas y uso de la IA), con fecha y hora. Para
escribir una nota, pulse **"Nueva nota de atención"** y escriba el
texto (hasta 20.000 caracteres).

## 4. Abrir un proceso

1. En la ficha del cliente, abra la pestaña **Procesos** y pulse
   **"Nuevo proceso"**.
2. Elija el **tipo**: arraigo social, arraigo laboral, arraigo
   familiar, arraigo sociolaboral, arraigo socioformativo,
   reagrupación familiar, estancia por estudios, residencia
   no lucrativa, nómada digital, tarjeta familiar UE,
   nacionalidad española, homologación/equivalencia de títulos,
   renovación, NIE/TIE, recurso u otro.
3. Elija el **estado**: consulta, documentación, presentado,
   requerimiento, resuelto favorable, resuelto desfavorable,
   recurso o archivado.
4. Rellene, si lo conoce: número de expediente, oficina, fechas
   de inicio, presentación y resolución, honorarios y notas.
5. Pulse **Guardar**.

**Para seguir los procesos:** la pantalla **Procesos** muestra un
tablero por estado. Arrastre un proceso de una columna a otra para
cambiar el estado; el cambio queda registrado en el historial.
Se puede filtrar por estado y por tipo.

**Tipos de proceso:** la lista de tipos se puede editar en
"Procesos". Tenga en cuenta que los procesos ya creados mantienen
el tipo antiguo como texto; cambiar la lista no renombra procesos.

**Lista de documentos:** cada tipo de proceso trae una lista de los
documentos que suelen exigirse (por ejemplo, para el arraigo social:
pasaporte completo en vigor, formulario oficial firmado, justificante
de la tasa, certificado de empadronamiento histórico, antecedentes
penales apostillados y traducidos, informe de inserción social y
contrato de trabajo o medios económicos). La lista se puede editar
por tipo. **No se actualiza sola:** revísela con la normativa
vigente antes de usarla.

## 5. Registrar un plazo

1. En la ficha del cliente o en la pantalla **Plazos**, pulse
   **"Nuevo plazo"**.
2. Escriba el **título** (obligatorio) y elija el **tipo**:
   requerimiento, cita, renovación, recurso u otro.
3. Indique la **fecha** (y la hora, si quiere). Solo la fecha ya
   vale como fin del día.
4. Pulse **Guardar**.

**Para ver qué vence:** la pantalla inicial del programa muestra
los plazos de los próximos **14 días** y los ya vencidos que aún
no se han hecho. En la pantalla **Plazos** se ven todos, ordenados
por fecha de vencimiento, y se puede filtrar por proceso, periodo
y hecho/pendiente. Para marcar un plazo como hecho (o volver a
pendiente), pulse sobre él; queda registrado en el historial.

**Importante:** el CRM solo **muestra** los plazos. **No** envía
recordatorios, notificaciones, correo, SMS ni WhatsApp, y no se
sincroniza con el calendario (Google/Outlook). Hay que abrir el
programa para ver los plazos.

## 6. Adjuntar un documento

1. En la ficha del cliente, abra la pestaña **Documentos**.
2. Elija el proceso y el archivo en el ordenador.
3. Pulse **Adjuntar**.

Cada documento puede tener hasta **25 MB**. El contenido queda
guardado con clave; el nombre original también. Para descargar un
documento, pulse sobre él: el archivo se abre en ese momento y
queda registrado en el historial. Para borrarlo, pulse borrar:
el archivo se borra de verdad.

**Lista de documentos:** en la pantalla del proceso se ve la lista
del tipo con los documentos ya adjuntados marcados. Un documento
cuenta como adjuntado cuando el nombre es igual al elemento de la
lista o empieza por `"<elemento> — "`.

**Lo que no se puede hacer:** ver PDF o imágenes dentro del CRM,
reconocer texto (OCR), firmar electrónicamente, enviar el
documento al cliente o a la Administración, ni organizar en
carpetas: los documentos son una lista por proceso.

## 7. Registrar un pago

1. En la ficha del cliente, abra la pestaña **Pagos** y pulse
   **"Nuevo pago"**.
2. Escriba el **concepto** (obligatorio, por ejemplo "Honorarios
   arraigo social"), el **importe** en euros, la **fecha** y el
   **método** (texto libre, por ejemplo "transferencia" o "bizum").
3. Marque si ya está **pagado** o si está **pendiente**.
4. Pulse **Guardar**.

El resumen del mes muestra cuánto se ha recibido, cuánto está
pendiente, cuántos pagos hay y el total pendiente. Los pagos de
una factura que tiene proceso también aparecen aquí (capítulo 8).

**Lo que no se puede hacer:** enlazar el pago con una cuenta
bancaria, importar extractos, conciliar con el banco, ni generar
un recibo en PDF aparte.

## 8. Emitir una factura

### Primero: los datos de la asesoría

Antes de la primera factura, rellene **"Datos de la asesoría"** en
el menú: nombre, NIF, dirección, ciudad, correo, teléfono, IBAN,
número de colegiado, **serie de la factura** (por defecto `A`),
**IVA por defecto 21 %**, **IRPF por defecto 0 %** y el pie de la
factura. El IBAN se comprueba automáticamente. La serie nunca puede
ser `R`: esa está reservada a las rectificativas. Estos datos
quedan guardados con clave.

### Crear el borrador

1. En el menú, pulse **Facturas** y luego **"Nueva factura"**.
2. Elija el **cliente** (obligatorio) y, si lo hay, el **proceso**
   (tiene que ser de ese cliente). Desde un proceso, la pantalla ya
   sugiere una línea con los honorarios del proceso.
3. Indique la **fecha de la factura** (obligatoria) y el
   **vencimiento**, si lo hay (igual o posterior a la fecha de la
   factura).
4. Añada las **líneas** (de 1 a 100): concepto, cantidad y precio
   unitario. El precio puede ser negativo (un descuento, por ejemplo).
5. Compruebe el **IVA y el IRPF** de la factura: empiezan con los
   de la asesoría, pero se pueden cambiar por factura.
6. Pulse **Guardar**.

Mientras es **borrador**, la factura no tiene número, se puede
editar y borrar libremente.

### Cómo se calcula el importe

Los importes se calculan **por línea**: importe de la línea =
cantidad × precio; el IVA y la retención de IRPF se calculan por
línea y se suman. Total = base + IVA − IRPF. Ejemplo: honorarios
de 1.000,00 € con IVA 21 % y sin IRPF → base 1.000,00 €, IVA
210,00 €, total 1.210,00 €.

### Emitir

1. Abra el borrador y pulse **"Emitir"**.
2. Para emitir, tienen que estar rellenos el **nombre y el NIF de
   la asesoría** y el **documento del cliente**. Si falta alguno,
   la pantalla avisa de qué falta.
3. Listo: la factura recibe su número — por ejemplo `A-2026-0001`.
   La numeración es correlativa, sin huecos, por serie y año, y el
   número solo nace al emitir: los borradores no gastan número.

**Reglas de la emisión:**
- Una factura con total cero o negativo no se emite: solo la
  rectificativa puede tener valores negativos. Si el total sale
  cero o negativo, revise las líneas antes de emitir.
- La fecha de la factura nunca puede ser anterior a la de la última
  factura emitida de la misma serie. Si lo intenta, la pantalla
  avisa y el número no se gasta.
- Al emitir, los datos del cliente y de la asesoría quedan
  **congelados** en la factura: si luego cambia la ficha del cliente
  o los datos de la asesoría, la factura emitida no cambia.
- La factura emitida **no se puede editar ni borrar**.

### Marcar como pagada

1. Abra la factura emitida y pulse **"Marcar como pagada"**.
2. Indique la **fecha del pago** y el **método**.
3. Pulse **Guardar**.

Si la factura tiene proceso, el pago también se crea en la pestaña
de pagos de ese proceso. Una factura rectificativa no se puede
marcar como pagada por aquí.

### Imprimir o guardar en PDF

En la factura emitida, pulse **"Imprimir / guardar PDF"**. El PDF
lo genera el navegador o el sistema: el CRM prepara la página en
formato A4 con los datos de la factura, el pie y el IBAN para la
transferencia.

## 9. Anular una factura

Una factura emitida o pagada **no se borra ni se corrige**: se anula,
y el programa crea una factura rectificativa para compensarla.

1. Abra la factura y pulse **"Anular factura"**.
2. Escriba el **motivo** (obligatorio) y confirme.
3. Listo: el programa crea una **factura rectificativa en la serie
   `R`**, con las mismas líneas en cantidades negativas, **ya
   emitida**, con el siguiente número de la serie R en el año. La
   fecha es la de hoy (o la de la factura original, si hoy fuera
   anterior a ella).
4. La factura original queda con el estado **anulada**, guardando
   el motivo y la rectificativa. En los informes, la anulada y la
   rectificativa se compensan.

**¿Y si la factura ya estaba pagada?** Al anular una factura pagada,
el programa **registra la devolución automáticamente**: el pago
deja de contar como recibido en los informes, y la rectificativa
negativa compensa el importe. No hay que hacer nada más: solo
compruebe en el informe que el total recibido ha vuelto a cero.

**Lo que no se puede hacer:** corregir una factura emitida sin
rectificativa, borrar una factura emitida, o emitir una rectificativa
manual sin anular una factura original.

## 10. Generar un contrato

### El modelo inicial

La primera vez que abre **Modelos**, el CRM crea el modelo
**"Contrato de prestación de servicios"** (en español). **Si borra
este modelo, no vuelve**: habría que volver a crearlo a mano.

### Crear o editar un modelo

1. En el menú, pulse **Modelos** y luego **"Nuevo modelo"**
   (o abra un modelo para editarlo).
2. Dele un **nombre** al modelo, elija el **idioma** (español o
   portugués) y el **tipo** (contrato, carta u otro).
3. Escriba el texto del modelo. La pantalla muestra la lista de
   marcadores disponibles y un botón por cada uno: pulse el marcador
   para insertarlo en el texto. Al lado, la vista previa se va
   actualizando.
4. Pulse **Guardar**.

### Marcadores `{{...}}`

Los marcadores se rellenan solos con los datos del cliente, del
proceso, de la asesoría y la fecha de hoy. Los principales:

| Marcador | Qué aparece |
|---|---|
| `{{cliente.nombre}}`, `{{cliente.apellidos}}` | Nombre y apellidos del cliente |
| `{{cliente.documento}}`, `{{cliente.tipoDocumento}}` | Número y tipo del documento |
| `{{cliente.nacionalidad}}`, `{{cliente.direccion}}`, `{{cliente.email}}`, `{{cliente.telefono}}` | Datos del cliente |
| `{{proceso.tipo}}`, `{{proceso.expediente}}`, `{{proceso.oficina}}` | Datos del proceso |
| `{{proceso.honorarios}}` | Honorarios con formato, por ejemplo `1.200,00 €` |
| `{{asesoria.nombre}}`, `{{asesoria.nif}}`, `{{asesoria.direccion}}`, `{{asesoria.ciudad}}`, `{{asesoria.email}}`, `{{asesoria.telefono}}`, `{{asesoria.iban}}`, `{{asesoria.colegiado}}` | Datos de la asesoría |
| `{{fecha.hoy}}`, `{{fecha.hoyLarga}}` | Fecha de hoy |

**Si un marcador no tiene valor** (por ejemplo, el cliente no tiene
teléfono registrado), aparece en el documento como `______` con
fondo amarillo, y la pantalla muestra la lista de campos que faltan.
Revise esa lista antes de generar.

### Generar el contrato

1. Abra el modelo y elija el cliente y el proceso.
2. Pulse **"Generar"**.
3. Listo: el contrato se guarda como **documento del proceso**
   (con el nombre `contrato-<tipo>-<fecha>.html`) y queda
   registrado en el historial.

La vista previa **no guarda nada**: solo el botón "Generar" guarda.
Los modelos no tienen marcadores de plazos, pagos o facturas, ni
firma electrónica, ni envío al cliente.

## 11. Informe del trimestre (modelos 303 y 130)

1. En el menú, pulse **Informes**.
2. Elija el periodo (**desde** y **hasta**, incluidos) y pulse
   **"Consultar"**. El resumen muestra: total facturado (base, IVA,
   IRPF y total), total recibido, total pendiente y vencidas,
   procesos iniciados en el periodo por tipo y estado, plazos
   vencidos sin hacer y clientes nuevos.
3. Para el trimestre, elija el **año** y el **trimestre (1–4)**.
   El programa muestra la base, el IVA, el IRPF retenido y el
   número de facturas del trimestre.

> **Solo informativo.** La propia pantalla avisa: revise los
> modelos 303 y 130 con su gestoría antes de presentarlos. **El CRM
> no rellena ni presenta los modelos a la Agencia Tributaria (AEAT).**
> Tampoco calcula deducciones ni el IVA deducible de gastos: el CRM
> no registra gastos de proveedores.

### Exportar CSV

En la pantalla de Informes, pulse **"Exportar CSV"** y elija el
tipo: **facturas, pagos o procesos**, siempre dentro del periodo
elegido. El archivo se guarda en la carpeta que elija, con el nombre
`crm-<tipo>-<desde>_<hasta>.csv`, en formato que se abre directamente
en Excel en español (separador `;`, importes en euros con coma decimal).

**Lo que no se puede hacer:** exportar en Excel (.xlsx) o PDF de
informes, exportar clientes o plazos en CSV, ni programar
exportaciones automáticas.

## 12. Usar el asistente de IA

El asistente funciona **solo en este ordenador**, con el programa
Ollama instalado en él. Nada se envía a internet ni a ninguna empresa
de IA, y solo funcionan modelos instalados localmente en Ollama.

1. **Active el consentimiento:** en la ficha del cliente, el
   interruptor **"Consentimiento para IA local"** tiene que estar
   activado. Sin él, el asistente no funciona para ese cliente.
2. Abra el proceso y vaya a la sección **"Asistente"**.
3. Elija la **tarea**:
   - **Resumen del caso:** en qué punto está, qué falta, próximos
     pasos y plazos.
   - **Qué falta:** compara la lista de documentos con los
     adjuntados y dice qué falta o conviene revisar, y qué pedir
     al cliente.
   - **Correo:** borrador de correo al cliente sobre el punto del
     proceso y lo que tiene que entregar.
   - **Respuesta a un requerimiento:** borrador de respuesta a un
     requerimiento de la Oficina de Extranjería (en español).
4. Elija el **idioma de la respuesta** (portugués o español) y, si
   quiere, escriba una indicación adicional (hasta 2.000 caracteres).
5. Pulse **"Generar con IA local"**.

**Antes de enviar, el programa oculta los datos personales:**
nombre y apellidos, documento, teléfono, correo, dirección, número
de expediente y **fecha de nacimiento** se sustituyen por marcadores
antes de llegar al modelo, incluso las palabras cortas del nombre
y cuando aparecen en el texto de las notas. La nacionalidad y el idioma del cliente, el tipo y el
estado de los procesos, la oficina, las fechas, los plazos, la lista
de documentos y los nombres de los documentos adjuntados van en el
contexto. En la respuesta, los marcadores vuelven a ser los datos
reales, solo en la pantalla.

**El asistente no envía nada solo:** devuelve un texto en una caja
editable para revisarlo antes de usarlo. No envía el correo, no
guarda el texto como documento ni como nota.

**Si no funciona:** si Ollama está apagado o no tiene ningún modelo
local instalado, la pantalla avisa y los botones quedan desactivados.
El uso de la IA queda registrado en el historial solo como
"Asistente de IA usado", sin guardar el contenido.

## 13. Hacer y restaurar una copia de seguridad

### Hacer una copia

- **Automática:** al abrir el cofre, si la última copia tiene más
  de 24 horas, el programa hace una copia solo.
- **Manual:** en **Configuración del CRM**, pulse **"Hacer copia
  ahora"**. También puede guardar una copia extra en una carpeta
  a su elección (por ejemplo, en un pendrive).

**Solo quedan las 10 copias más recientes**: las más antiguas se
borran solas cuando se crea una nueva. Una copia solo se abre con
la **clave maestra de la época en que se hizo**: guardar la copia
sin la clave no sirve.

### Borrar una copia

1. En **Configuración del CRM**, junto a la copia, pulse
   **"Borrar copia"**.
2. Confirme en la pantalla.
3. Listo: la copia se borra. **No se puede deshacer**: borre una
   copia solo si está seguro de que no la va a necesitar.

### Restaurar una copia

1. En **Configuración del CRM**, junto a la copia, pulse
   **"Restaurar copia…"**.
2. Escriba **`RESTAURAR`** exactamente como aparece y confirme.
   **Restaurar sustituye los datos actuales**: antes de sustituir,
   el programa hace una copia de los datos actuales, por seguridad.
3. Escriba la **clave maestra de la copia** (puede ser distinta de
   la actual).
4. Listo: la base de datos y los documentos se sustituyen y el cofre
   se abre con la clave de la copia.

**Regla de oro:** una copia solo protege si está **fuera de este
ordenador** (pendrive, disco externo) y si la clave maestra está
guardada en otro lugar seguro. Una copia en la misma carpeta que los
datos no protege contra robo, incendio o fallo del disco. No existe
copia automática a la nube: la copia extra siempre es manual.

## 14. Exportar los datos de un cliente (RGPD)

1. En la ficha del cliente, abra la pestaña **Datos**.
2. Pulse **"Exportar datos del cliente (RGPD)"**.
3. Listo: se descarga un archivo `cliente-rgpd.json` con la ficha,
   los procesos, los plazos, los pagos, los documentos, las facturas
   y el historial del cliente.

Use la exportación antes de borrar un cliente con facturas y cuando
un cliente pida una copia de sus datos. **La exportación incluye
el contenido de los documentos**, hasta 50 MB en total.

## 15. Borrar un cliente (RGPD)

1. En la ficha del cliente, abra la pestaña **Datos** y pulse
   **"Borrar cliente"**.
2. La pantalla pide **escribir el nombre completo del cliente**
   exactamente como está en la ficha. Escríbalo y confirme.
3. Listo: el cliente se borra de verdad: procesos, plazos, pagos,
   documentos, borradores de factura e historial. Solo queda un
   registro anónimo de auditoría, sin nombre ni datos.

**Excepción — retención legal:** un cliente con **facturas emitidas,
pagadas, anuladas o rectificativas no se puede borrar**. Exporte
primero los datos (capítulo 14) y conserve las facturas durante
el plazo legal. Solo los borradores de factura se borran con él.

**Tenga en cuenta:** las copias de seguridad antiguas **todavía
contienen al cliente borrado** hasta que salgan solas (solo quedan
las 10 más recientes). Borrar en el CRM no borra las copias.

## 16. Lo que el CRM no hace

Para no contar con lo que no existe:

- Enviar correos, SMS o WhatsApp (ni facturas, ni contratos,
  ni recordatorios).
- Recordatorios o notificaciones automáticas de plazos;
  sincronización con calendarios.
- Presentar los modelos 303/130 u otra declaración a la AEAT;
  calcular IVA deducible o gastos de proveedores.
- Registrar gastos de la asesoría; conciliación bancaria;
  importar extractos; conexión con bancos, Stripe o PayPal.
- Firma electrónica; portal del cliente; varios usuarios
  o control de quién hizo qué.
- Detectar clientes duplicados; validar NIE/NIF/pasaporte español.
- Exportar en Excel (.xlsx) o PDF de informes; programar exportaciones.
- Copia automática a la nube; recuperación de la clave maestra.
- Traducción de documentos; reconocer texto (OCR); ver PDF dentro
  del CRM; campos personalizados en las fichas.

## Si algo sale mal

- **"Cofre cerrado" o el CRM no deja hacer nada:** abra el cofre
  con la clave maestra (capítulo 2).
- **"Clave incorrecta":** inténtelo de nuevo con calma. Después de
  5 errores seguidos hay una espera: cerrar el programa no sirve,
  espere el tiempo indicado (capítulo 2).
- **"Faltan datos" al emitir una factura:** rellene el nombre y el
  NIF de la asesoría y el documento del cliente (capítulo 8).
- **"Fecha anterior a la última emitida":** use una fecha igual o
  posterior a la de la última factura de la serie (capítulo 8).
- **"Factura ya emitida, no se puede editar":** no se puede editar:
  anúlela con rectificativa (capítulo 9).
- **"Cliente con facturas no se puede borrar":** exporte primero
  los datos y conserve las facturas (capítulos 14 y 15).
- **El asistente de IA no genera nada:** compruebe que el
  consentimiento para IA local está activado en la ficha del cliente
  y que Ollama está en marcha con un modelo local instalado
  (capítulo 12).

---

## Apéndice — Para quien programa

Base: código del commit `7d75b98`. Fuentes: `scripts/crm_local.mjs`
(puente, cofre, clientes, procesos, plazos, documentos, pagos,
copias), `scripts/crm_modelos.mjs` (asesoría, modelos y HTML),
`scripts/crm_facturas.mjs` (facturas), `scripts/crm_informes.mjs`
(informes y CSV), `scripts/crm_ia.mjs` (asistente local) y las
pantallas del CRM en `web/index.html` (desde la línea 25556).

Datos en `~/.local/share/codestudio-crm/`: `crm.db` (SQLite con
`node:sqlite`, exige Node 22), `docs/<id>.bin` (documentos cifrados)
y `copias/*.crmbak`. Cifrado por campo, AES-256-GCM con AAD
`tabla:campo:id`; la clave maestra pasa por scrypt (N=2¹⁷) y vive
solo en memoria; bloqueo tras 15 minutos sin uso; 5 errores seguidos
→ espera creciente (30 s, 60 s, 120 s… hasta 1 h). Rutas:
`POST /pc/crm/<grupo>` (`cofre`, `clientes`, `procesos`, `plazos`,
`documentos`, `pagos`, `historial`, `copia`, `asesoria`, `modelos`,
`facturas`, `informes`, `ia`).

Notas de la Revisión Muse 6 (10/12/2026): anular una factura pagada
registra la devolución automáticamente (R6-1); la fecha de nacimiento
pasó a ocultarse incluso cuando está en las notas del proceso (R6-2);
una factura con total cero o negativo se rechaza al emitir: solo la
rectificativa es negativa (R6-3); las palabras cortas del nombre
también se ocultan a la IA (R6-4); la exportación RGPD incluye el
contenido de los documentos, hasta 50 MB en total (R6-8); cada copia
tiene el botón "Borrar copia" en la pantalla (R6-9). Las pantallas
R6-5, R6-6 y R6-7 estaban en corrección en la última confirmación
del coordinador.
