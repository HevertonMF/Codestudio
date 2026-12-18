# DESIGN.md — Codestudio

> Estado: **dirección elegida por Heverton el 2026-12-14** («prefiro esse»),
> sobre el modelo visual del editor profundizado el mismo día.
> Esta es la única fuente visual del proyecto. Ningún agente (Claude Code,
> Codex, Gemini, Ollama) introduce colores, fuentes, radios ni efectos
> fuera de este archivo. Al innovar no se cambia ni el color ni la letra:
> la base es esta, tal cual.
>
> Ojo: este archivo **no autoriza aplicar parches**. El trabajo de parches
> está parado tras la decisión de rollback del 2026-12-14; se aplica solo
> cuando se reacuerde y se confirme el punto de retorno en el PC.

## La dirección

Azul marino casi negro (`#080E19`), violeta y verde agua **solo como
señal**, letra grande y alto contraste. Sin gradiente decorativo, sin
vidrio fosco, sin brillo: jerarquía por contraste y espaciado, profundidad
por capas y líneas finas de 1px, alineación a la izquierda. Nada de
«cara de IA».

## Tokens (copiar tal cual en `:root`)

```css
/* Codestudio — modelo azul-marinho, violeta e verde-água como sinal */
:root {
  --fundo: #080E19;            /* tela do editor e página */
  --painel: #0D1628;           /* barras, lateral, terminal */
  --painel-elevado: #14213C;   /* aba ativa, linha atual, cartões */
  --linha: #26365A;            /* separadores e bordas */
  --texto: #F4F7FC;            /* texto principal e código */
  --texto-secundario: #B9C6DD; /* apoio, caminho, comentários */
  --violeta: #6B5EFF;          /* ação principal */
  --verde-agua: #3DFFC0;       /* estado bom, Publicar, foco */
  --ambar: #FFC24B;            /* aviso e não salvo */
  --vermelho: #FF7A7A;         /* só erro de verdade */
  --palavra-chave: #B3A8FF;    /* def, return, import, tags */
  --funcao: #8FD8FF;           /* funções e atributos no código */
  --sobre-violeta: #FFFFFF;    /* texto sobre o violeta */
  --sobre-verde: #04241A;      /* texto sobre verde-água e âmbar */
  --codigo-tamanho: 17px;      /* ajustável no A−/A+ */
  --fonte-titulo: "Space Grotesk", system-ui, sans-serif;
  --fonte-texto: system-ui, -apple-system, "Segoe UI", sans-serif;
  --fonte-codigo: "JetBrains Mono", ui-monospace, monospace;
}
```

**Ningún hex fuera de las variables.** Si un color no está aquí, se añade
aquí primero, con nombre y motivo. Cambiar la paleta es cambiar esta lista
solo. (Motivo: la auditoría de la v5 encontró 229 hex sueltos.)

Significado fijo del color, nunca decoración:

- **Violeta** = acción principal (Executar, pestaña activa, visión elegida).
- **Verde agua** = estado bueno (Publicar, cursor, éxito, foco de teclado).
- **Ámbar** = aviso y archivo sin guardar; también los números en el código.
- **Rojo** = solo error de verdad. Si no hay error, casi no aparece.

## Tipografía

- 44px — título de sección, Space Grotesk.
- 22px — título de panel y de tarjeta.
- 19px — interfaz y texto de lectura (base).
- 17px — código, JetBrains Mono, ajustable con A−/A+ en la barra superior.
- 15,5px — barra de estado y ruta del archivo.
- 15px — mínimo absoluto, solo apoyo, nunca lectura.

Texto de lectura nunca por debajo de 15px.

## Espaciado y radios

Una sola rejilla, en pasos de 4: 4 (dentro de sellos y etiquetas),
8 (entre icono y texto), 12 (entre botones vecinos), 16 (margen interno
de paneles), 24 (dentro de tarjetas y diálogos), 32 (entre bloques de la
misma sección), 48 (entre secciones).

Radios pequeños y distintos por elemento, nada de todo igual y redondo:
4px sellos de tipo, 6px botones, 8px pestañas y campos, 10px tarjetas y
diálogos, 999px etiquetas e interruptor.

## Componentes

- **Botones:** principal para la acción del momento, secundario para el
  resto, peligro solo para borrar. Un principal por pantalla. El botón
  desactivado se apaga y no clica (p. ej. Publicar espera a que el archivo
  se guarde).
- **Pestañas:** activa con raya violeta, previa en itálica, sin guardar
  con punto ámbar. Clic para cambiar; doble clic en la previa para fijarla.
  Tres estados legibles sin depender solo del color: raya, itálica, punto.
- **Menú pequeño (⋯):** un único botón ⋯ por fila del árbol, a la derecha
  y sin empujar el nombre; nada de iconos sueltos. El mismo menú aparece
  con clic derecho en la fila. (Carpeta: Novo arquivo / Nova pasta /
  Renomear / Apagar; archivo: Renomear / Apagar, a la papelera del
  proyecto con Deshacer.)
- **Diálogo de confirmación:** antes de cualquier cosa sin vuelta atrás,
  dice qué va a pasar en portugués claro, con Cancelar siempre a mano.
  El botón de peligro va lleno aquí dentro.
- **Etiqueta de pendientes:** sin pendientes, solo la etiqueta quieta
  «Pendências: 0», ningún panel tapando la pantalla. Con pendientes, llama
  en ámbar y cada una lleva su acción clara.
- **Tarjeta de agente:** quién es, su papel y el estado en palabras, nunca
  solo una bolita de color.
- **Campo de búsqueda:** letra grande, borde visible, foco verde agua al
  escribir; los resultados filtran mientras se escribe.
- **Interruptor:** la posición de la bola y la palabra dicen el estado;
  el color solo no basta.
- **Aviso de error en portugués simple:** qué pasó, por qué y qué hacer,
  sin código de error crudo. Rojo solo aquí.

## Estados

Cada estado lleva **señal + texto siempre juntos**: el dibujo cambia, la
palabra cambia, el color solo refuerza.

- ◐ **A trabalhar** — «Codex a trabalhar — item 3 de 6» (tarjeta del
  agente y barra de estado, mientras la tarea corre).
- ○ **À espera** — «Gemini à espera da sua vez» (fila de orquestación,
  sin color de alarma).
- ✓ **Terminou** — «Claude Code terminou — entrega pronta para revisar».
- ✕ **Falhou** — «Falhou: o servidor não ligou na porta 5000», siempre
  con el motivo en portugués simple.
- ⇄ **Conflito** — «Conflito em app.py — duas versões da mesma linha».
- ● **Não salvo** — «TAREFAS.md por salvar» + punto ámbar en la pestaña;
  pestaña, árbol y barra de estado a la vez.
- ✓ **Salvo** — «Tudo salvo» en la barra de estado, confirmación quieta
  tras Ctrl+S, sin ventana en medio.

## Accesibilidad (no negociable)

Heverton no ve bien: letra grande, contraste alto, foco visible y
objetivos grandes, siempre. Editor a pantalla completa usando toda la
altura disponible, barras finas arriba y abajo, lateral que se esconde
en un clic.

- **Foco visible:** contorno verde agua de 3px, separado del control, en
  botones, pestañas e ítems del árbol.
- **Contraste medido en los hex exactos:** texto sobre fondo 18,0:1;
  verde agua sobre fondo 15,0:1; secundario sobre panel 10,5:1; blanco
  sobre violeta 4,5:1. Texto de lectura siempre por encima de 7:1; el
  mínimo 4,5:1 solo en el botón violeta.
- **Objetivos grandes:** nada clicable por debajo de 44px de altura
  (botón, pestaña, fila del árbol); el ⋯ mide 44 × 44px. Objetivo grande
  es lo que evita el clic en el icono equivocado de la fila.
- **Excepción (decisión de Heverton, 2026-12-17):** los tamaños actuales
  del Editor se quedan como están hoy (objetivos de 22–36px, p. ej.
  Publicar 22px y la barra de ejecución 30px); no se agrandan a 44px.
  Los 44px siguen siendo la meta en pantallas nuevas, salvo la excepción
  ya existente de la barrita Foco/música de 42px con botones de 30px.
- El estado nunca se comunica solo por color: texto o icono además.
- Movimiento solo si comunica estado (carga, cambio, error); nada de
  animación decorativa.

## Hacer y no hacer

- Violeta solo en la acción y verde agua solo en el estado bueno; no
  gradiente decorativo ni brillo.
- 19px en blanco suave sobre azul marino; no letra pequeña y grisácea.
- Un único ⋯ de 44px por fila; no iconos sueltos y apretados.
- Estado con dibujo + palabra + color; no bolitas de color sin texto.
- Sin glassmorphism, sin tarjetas todas iguales con el mismo radio y
  sombra, sin todo centrado, sin iconos genéricos (chispa, cohete) en
  círculos de colores.

## Pendiente de veredicto (no forma parte de la base todavía)

El concepto innovador — modos **Foco**, **Órbita** y **Mapa** sobre esta
misma base visual exacta — está corregido y esperando el veredicto de
Heverton. Hasta que él diga cuáles modos entran, ningún agente los da
por decididos ni cambia color o letra al probarlos.

## Primera tarea cuando se retome (con cuota confirmada)

Sustituir los hex sueltos de los componentes por estas variables, sin
cambiar el aspecto, y verificar con la suite completa en verde antes de
publicar. Solo tras reacordar el trabajo de parches y confirmar el punto
de retorno en el PC.
