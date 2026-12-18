import { readFileSync } from "node:fs";
import assert from "node:assert/strict";
import { test } from "node:test";
import { runInNewContext } from "node:vm";

const html = readFileSync(new URL("../web/index.html", import.meta.url), "utf8").replace(/\r\n/g, "\n");
const panel = html.slice(html.indexOf("      function crearOrquestacion("), html.indexOf("      let sincronizarOrquestacion;"));

test("aviso ao terminar: só na transição, sem repetir e sem avisar quem está a ver", () => {
  const [codigo] = panel.match(/        function avisosTransicionOrquestacion\([\s\S]*?\n        }\n/);
  assert.ok(codigo, "falta avisosTransicionOrquestacion");
  const f = runInNewContext(`
    const t = (texto, valores = {}) => texto.replace(/\\{(\\w+)\\}/g, (_, k) => valores[k] ?? "");
    const nombreAgente = id => ({ codex: "Codex" })[id] || id;
    ${codigo}
    avisosTransicionOrquestacion`);
  const antes = new Map([["1", "trabajando"], ["2", "trabajando"], ["3", "trabajando"], ["4", "terminado"]]);
  const agora = [
    { id: "1", agente: "codex", titulo: "Uno", estado: "terminado" },
    { id: "2", agente: "codex", titulo: "Dos", estado: "error" },
    { id: "3", agente: "codex", titulo: "Tres", estado: "esperando_confirmacion" },
    { id: "4", agente: "codex", titulo: "Cuatro", estado: "terminado" },
    { id: "5", agente: "codex", titulo: "Cinco", estado: "terminado" },
  ];
  for (let vez = 0; vez < 2; vez++) {
    const avisos = f(antes, agora, "");
    assert.deepEqual(Array.from(avisos, a => a.id), ["1", "2", "3"]);
    assert.match(avisos[0].texto, /terminou/);
    assert.match(avisos[2].texto, /confirmação/);
  }
  assert.deepEqual(Array.from(f(antes, agora, "1"), a => a.id), ["2", "3"]);
  assert.match(panel, /avisarEscritorio\(aviso\.texto\)/);
  assert.match(panel, /Notification\.permission === "granted"/);
  const local = JSON.parse(readFileSync(new URL("../datos/interfaz_es.json", import.meta.url), "utf8"));
  assert.match(local["{agente} terminou: {titulo}"], /terminó/);
});

test("diff completo: linhas classificadas e botão Ver alterações só leitura", () => {
  const codigo = html.match(/^      (function lineasDiffOrq\([\s\S]*?^      })/m);
  assert.ok(codigo, "Falta lineasDiffOrq");
  const lineasDiffOrq = runInNewContext(`(${codigo[1]})`, {});
  const parche = "diff --git a/a.js b/a.js\n@@ -1 +1 @@\n-velho\n+novo\n igual";
  const primera = lineasDiffOrq(parche).map(l => l.clase);
  assert.deepEqual([...primera], ["cabecera", "cabecera", "menos", "mas", ""]);
  assert.deepEqual([...lineasDiffOrq(parche).map(l => l.clase)], [...primera]);
  assert.match(panel, /data-orq-ver-diff|orqVerDiff/);
  assert.match(panel, /"\/diff\?" \+ new URLSearchParams/);
  assert.match(panel, /Esconder alterações/);
});

test("Orquestación se instala en la barra y la paleta del programa", () => {
  assert.match(html, /if \(window\.codestudioNativo\) iniciarEntornoEscritorio\(\)/);
  assert.match(html, /\["orquestacion", "Orquestração", iconoLucide\("orquestacion"\)\]/);
  assert.match(html, /vista === "orquestacion"\) && !window\.codestudioNativo\) return/);
  assert.match(html, /window\.codestudioNativo \? \[\s*\.\.\.destinosPrograma\(\)\.flat\(\)\.map\(\(\[vista, rotulo\]\) => \[t\(rotulo\), "", \(\) => abrirDestinoPrograma\(vista\)\]/);
  assert.doesNotMatch(html, /<section[^>]*id="orquestacion"/);
});

test("El editor usa un plano SVG con conexiones del orquestador a los agentes", () => {
  assert.match(panel, /<svg class="orq-conexiones"/);
  assert.match(panel, /\[\["inicio", "code"\], \.\.\.trabajadores.map\(id => \["code", id\]\)\]/);
  assert.match(panel, /const trabajadores = \["claude", "codex", "gemini", "ollama", .*\["muse"\]/);
  assert.match(panel, /M \$\{x1\} \$\{y1\} C /);
  assert.match(panel, /toggleAttribute\("data-activa", activa\)/);
  assert.doesNotMatch(panel, /marco-orbita|orq-esfera|<canvas|React/);
});

test("El lienzo se encuadra, admite zoom y pan y dibuja el minimapa", () => {
  assert.match(html, /#app #orquestacion\.view \{[^}]*height:100%; overflow:hidden/);
  assert.match(html, /background-image:radial-gradient\(circle,#aaa6/);
  assert.match(panel, /addEventListener\("wheel"[^]*?\{ passive: false \}/);
  assert.match(panel, /if \(punteros.size === 2\) \{[^}]*zoom\(distancia/s);
  assert.match(panel, /camara\.x = arrastre\.camaraX \+ dx/);
  assert.match(panel, /rectangulo\(ventanaMapa, vx, vy, ancho, alto\)/);
  assert.match(panel, /mapa.onclick = evento => \{[^]*?centrar\(/);
});

test("El arrastre y las flechas guardan coordenadas del plano en el puente", () => {
  assert.match(panel, /arrastre.original.x \+ dx \/ camara.escala/);
  assert.match(panel, /principal.onkeydown[^]*?guardarPosicion\(id, \{ x: x \+ dx, y: y \+ dy \}\)/);
  assert.match(panel, /accion: "posiciones", posiciones: \{ \.\.\.datos.posiciones, \[id\]: nueva \}/);
  assert.match(panel, /guardada.x >= 0 && guardada.x <= 1 && guardada.y >= 0 && guardada.y <= 1/);
  assert.match(panel, /if \(bloqueado \|\| operando \|\| !datos/);
});

test("Los paneles permiten buscar agentes, soltar un agente y filtrar tareas por fase", () => {
  assert.match(panel, /type="search" data-orq-busqueda/);
  assert.match(panel, /boton.ondragstart[^]*?escena.ondrop[^]*?abrirCreacion\(id, control\("agregar"\)\)/);
  assert.match(panel, /formulario.elements.agente.value = id/);
  assert.match(panel, /actuar\(\{ accion: "crear", titulo, agente \}\)/);
  assert.match(panel, /\(!filtroFase \|\| tarea.fase === filtroFase\)/);
  assert.match(panel, /actuales.slice\(0, 3\)/);
  assert.match(panel, /actuales.length - 3/);
});

test("Los valores del puente se insertan como texto", () => {
  assert.match(html, /function textoFaseIde\([^)]*\) \{\s+const nodo = document\.createElement\(etiqueta\);\s+nodo\.className = clase;\s+nodo\.textContent = texto;/);
  assert.match(panel, /nodo\("strong", tarea.titulo\)/);
  assert.match(panel, /nodo\("span", tarea.titulo\)/);
  assert.match(panel, /nodo\("p", tarea.detalle,/);
  assert.match(panel, /nodo\("p", entrada.texto,/);
  assert.match(panel, /nodo\(clase \? "span" : "small", papel,/);
  assert.equal((panel.match(/innerHTML/g) || []).length, 1);
});

test("El puente se consulta cada cinco segundos y conserva las acciones de tareas", () => {
  assert.match(panel, /clearInterval\(reloj\);\s+clearInterval\(relojEjecuciones\);\s+if \(!visible\(\)\) return;/);
  assert.match(panel, /setInterval\(consultar, 5000\)/);
  assert.match(panel, /solicitarPuenteIde\("\/orquestacion"\)/);
  assert.match(panel, /solicitarPuenteIde\("\/orquestacion", \{ datos: cambio \}\)/);
  assert.match(panel, /if \(tarea.origen === "manual"\) acciones.append[^]*?accion: "borrar", id: tarea.id/);
  assert.match(panel, /actuar\(\{ accion: "crear", titulo: tarea.titulo, agente \}, tarea.id\)/);
  assert.match(panel, /accion: "mover", id: idAnterior, fase: "resuelto"/);
  assert.match(panel, /tarea_id: tarea.id, titulo: tarea.titulo/);
  assert.match(panel, /prompt: agente \? \[prompt, tarea.detalle\]/);
  assert.doesNotMatch(panel, /Copiar prompt/);
});

test("El vidrio tiene reflejos y las aristas respetan el movimiento reducido", () => {
  assert.match(html, /backdrop-filter:blur\(12px\) saturate\(120%\)/);
  assert.match(html, /#orquestacion \.orq-vidrio::before \{[^}]*linear-gradient/);
  assert.match(html, /#orquestacion :focus-visible \{[^}]*outline:2px solid/);
  assert.match(html, /@media \(prefers-reduced-motion:reduce\) \{\s+#orquestacion \.orq-curva\[data-activa\] \{ animation:none/);
});

test("La ejecución usa el proyecto del editor y el puente autenticado", () => {
  assert.match(panel, /const actual = vinculoPuenteIde\(ide\)/);
  assert.match(panel, /solicitarPuenteIde\("\/proyectos"\)/);
  assert.match(panel, /pedirPuente\("\/ejecutar"[^]*?proyecto: proyecto.value[^]*?tarea_id: configuracion.tarea_id/);
  assert.match(panel, /return solicitarPuenteIde\("\/orquestacion" \+ ruta, opciones\)/);
  assert.match(html, /cabeceras\["X-Codestudio-Token"\] = token/);
  assert.match(html, /rutaAusente \|\|= resultado.error === "ruta"/);
  assert.match(panel, /if \(error.rutaAusente\).*ainda não está disponível/);
  assert.match(panel, /error.estado === 404\)\s+return t\("A pasta desse projeto não existe mais\./);
  assert.match(panel, /proyectos.filter\(p => !rutaInstalada\(p.ruta\) && \(p.existe \?\? existencia.get\(p.id\)\) !== false\)/);
  assert.match(panel, /llenarProyectos\(continuacion\?\.proyecto \|\| vinculado\?\.id\)/);
  assert.match(panel, /branch nova .*Nada é publicado/);
  assert.match(panel, /setInterval\(\(\) => void consultarEjecuciones\(\), 3000\)/);
  assert.match(panel, /pedirPuente\("\/ejecucion\?" \+ new URLSearchParams\(\{ id \}\)\)/);
  assert.match(panel, /pedirPuente\("\/cancelar", \{ datos: \{ id: item.id \} \}\)/);
  assert.match(panel, /salidaViva.textContent = salida/);
  assert.match(panel, /item.diff/);
});

test("El chat conserva conversaciones por agente y limita el contexto enviado", () => {
  assert.match(panel, /agenteChat = "ollama"/);
  assert.match(panel, /evento.key === "Enter" && !evento.shiftKey && !evento.isComposing/);
  assert.match(panel, /sesion.mensajes, nuevo\]\.slice\(-20\)/);
  assert.match(panel, /m.content.length, 0\) > 40000/);
  assert.match(panel, /pedirPuente\("\/chat", \{ datos: \{ agente: id, mensajes \}, espera: id === "muse" \? 255000 : 125000 \}\)/);
  assert.match(panel, /nodo\("div", m.content, "orq-burbuja"\)/);
  assert.match(panel, /sesion.error = errorOrquestacion\(error, id\)/);
  assert.match(panel, /codigo === "tiempo" \|\| error.estado === 504.*O agente demorou demais/);
  assert.match(panel, /t\("Erro: \{codigo\} \{detalle\}", \{ codigo, detalle \}\)/);
});

test("Las conexiones manuales forman una cadena de hasta seis pasos", () => {
  assert.match(panel, /puerto.setPointerCapture\(evento.pointerId\)/);
  assert.match(panel, /elementFromPoint\(evento.clientX, evento.clientY\)\?\.closest\('\[data-puerto="entrada"\]'\)/);
  assert.match(panel, /trazarEnlace\(curva, inicio, fin\)/);
  assert.match(panel, /stroke: agentes\[origen\].color/);
  assert.match(panel, /evento.key === "Delete"[^]*?quitarEnlace\(enlace\)/);
  assert.match(panel, /enlaces.get\("code"\)\?\.destino/);
  assert.match(panel, /enlaces.size >= 6/);
  assert.match(panel, /pasos.length !== enlaces.size/);
  assert.match(panel, /entrada.maxLength = 4000/);
  assert.match(panel, /accion: "guardar", id: anterior, nombre, pasos/);
  assert.match(panel, /accion: "borrar", id: flujo.id/);
  assert.match(panel, /ejecutarFlujoDialogo\(configuracion.flujo, configuracion.nombre, proyecto.value, pedido,/);
  assert.match(panel, /pedirPuente\("\/flujos\/ejecutar", \{ espera: 75000, datos: \{\s*id, proyecto, tarea, encolar: true, prioridade: prioridade \|\| "normal",\s*\.\.\.\(proyecto === "nuevo" \? \{ nombre_proyecto: nombreProyecto/);
  assert.match(panel, /pasosActuales.has\(id\).*completo \? "✓"/);
});

test("El historial reúne ejecuciones y flujos y el encuadre reserva el minimapa", () => {
  assert.match(panel, /pedirPuente\("\/ejecuciones"\), pedirPuente\("\/flujos\/ejecuciones"\)/);
  assert.match(panel, /\[\.\.\.ejecuciones.values\(\), \.\.\.grupos\].filter/);
  assert.match(panel, /filtroAgente.value/);
  assert.match(panel, /e.estado === filtroEstado.value/);
  assert.match(panel, /sort\(\(a, b\) => b.inicio - a.inicio\)/);
  assert.match(panel, /margenInferior = mapa.offsetHeight \+ 28/);
  assert.match(panel, /if \(!herramienta.hidden\) cerrarHerramienta\(\)/);
  assert.match(html, /\.orq-nodo\[data-activo\], #orquestacion \.orq-spin \{ animation:none/);
});

test("Los textos de ejecución están en el diccionario y en la exportación", () => {
  const local = JSON.parse(readFileSync(new URL("../datos/interfaz_es.json", import.meta.url), "utf8"));
  const exportado = readFileSync(new URL("../web/interfaz_es.js", import.meta.url), "utf8");
  for (const texto of ["Chat de teste", "Executar fluxo", "Salvar fluxo", "Saída da execução",
    "Esta função ainda não está disponível na ponte.", "O tempo de resposta se esgotou."]) {
    assert.ok(local[texto], texto);
    assert.ok(exportado.includes(JSON.stringify(local[texto])), texto);
  }
});

test("Inicio y Ejecutar usan Muse por defecto y conservan la elección manual de Code", () => {
  assert.match(panel, /id === "inicio"\) \{\s*void pedirEjecucion\(\{ desdeInicio: true \}, origen\)/);
  assert.match(panel, /t\("Clique para pedir uma tarefa"\)/);
  assert.match(panel, /"O que você quer fazer\?"/);
  assert.match(panel, /\["muse-plan", t\("Deixar o Muse orquestrar"\)\][^]*?\["", t\("Deixar o Code escolher"\)\][^]*?permiteMuse \? "muse-plan" : ""/);
  assert.match(panel, /if \(desdeInicio \|\| permiteMuse\) prompt.oninput = actualizarAgente/);
  assert.match(panel, /pedirMuse\("planear", \{ pedido, proyecto: proyecto.value,[^]*?mostrarPlanMuse\(dialogo, formulario, plan, pedido, proyecto.value/);
  assert.match(panel, /editor.onsubmit = async evento => \{[^]*?pedirPuente\("\/flujos", \{ datos: \{ accion: "guardar", id: guardado, nombre, pasos: definicion, proyecto \} \}\)[^]*?ejecutarFlujoDialogo\(guardado, nombre, proyecto, pedido,/);
  assert.match(panel, /pedirMuse\("revisar", \{ ejecucion_flujo: item.id \}\)/);
  assert.match(panel, /t\("Code escolheu \{agente\}\. \{motivo\}"/);
  assert.match(panel, /grupo\("Projeto aberto",[^]*?llenarProyectos\(continuacion\?\.proyecto \|\| vinculado\?\.id\)/);
  assert.match(panel, /agenteEnInicio = agente;[^]*?dibujar\(\);[^]*?pedirPuente\("\/ejecutar"/);
  assert.match(panel, /trabajadores.some\(agente => agenteEnInicio === agente \|\| agenteActivo\(agente\)\)/);
});

test("La elección por palabras clave respeta los acentos, los límites y la prioridad", () => {
  const [codigo] = html.match(/^      function elegirAgenteOrquestacion\([\s\S]*?^      }/m);
  const elegir = runInNewContext(`(${codigo})`);
  for (const [prompt, agente] of [
    ["Revisão do botão", "codex"], ["Ajustar el layout", "codex"],
    ["Pedir uma segunda opinião", "gemini"], ["Faça um resumo rápido", "ollama"],
    ["Explica este error", "ollama"], ["Corrigir o backend", "claude"],
    ["Corrigir a localização", "claude"]
  ]) {
    const resultado = elegir(prompt);
    assert.equal(resultado.agente, agente, prompt);
    assert.ok(resultado.motivo, prompt);
  }
});

test("Muse se puede añadir varias veces y participa como agente en el flujo", () => {
  assert.match(panel, /if \(esAgenteMuse\) agregarNodoMuse\(\)/);
  assert.match(panel, /escena.ondrop[^]*?if \(id === "muse"\) agregarNodoMuse\(puntoPlano\(evento\)\)/);
  assert.match(panel, /function montarMuse\(x, y, canal = .+crypto.randomUUID\(\)/);
  assert.match(panel, /guardarAjusteIde\(claveNodosMuse, nodos, true\)/);
  assert.match(panel, /const pasosParaGuardar = \(\) => cadena\(\).map[^]*?canal_muse: agentes\[id\].canal/);
  assert.match(panel, /const ejecucionAgente = \(agente, canal\)[^]*?e.canal_muse === canal/);
});

test("el selector agrupa proyectos, permite buscar y conserva la selección al abrir una carpeta", () => {
  assert.match(panel, /grupo\("Projeto aberto",/);
  assert.match(panel, /grupo\("Recentes",/);
  assert.match(panel, /grupo\("Projetos vinculados",/);
  assert.match(panel, /buscarProyecto.oninput[^]*?llenarProyectos\(proyecto.value\)/);
  assert.match(panel, /await window.codestudioNativo.abrirCarpeta\(\)[^]*?elegirProyecto\(nuevo\)/);
  assert.match(panel, /solicitarPuenteIde\(`\/git\/ramas\?proyecto=/);
});

test("la recomendación automática evita cuota agotada sin mandar tareas locales a la nube", () => {
  const [codigo] = html.match(/^      function elegirAgenteOrquestacion\([\s\S]*?^      }/m);
  const elegir = runInNewContext(`(${codigo})`);
  const estados = [
    { id: "codex", estado: "espera", cuotas: [{ restante: 0 }] },
    { id: "claude", estado: "espera" },
    { id: "gemini", estado: "espera", cuotas: [{ restante: 70 }] },
    { id: "ollama", estado: "inactivo" },
  ];
  assert.equal(elegir("Melhorar CSS", estados).agente, "gemini");
  assert.equal(elegir("Fazer um resumo local", estados).agente, "");
});

test("conectar un nodo Muse conserva las conexiones de los demás agentes", () => {
  const [dibujarAristas] = panel.match(/for \(const \{ origen, destino, curva \} of aristas\) \{[\s\S]*?^          \}/m);
  const ejecutar = runInNewContext(`
    (destinoManual, agenteActivo) => {
      const agentes = Object.fromEntries(["inicio", "code", "claude", "codex", "gemini", "ollama", "muse"].map(
        id => [id, { tipo: id, actual: { x: 0, y: 0 }, boton: { offsetWidth: 10, offsetHeight: 10 } }]
      ));
      const trabajadores = ["claude", "codex", "gemini", "ollama", "muse"];
      const agenteEnInicio = undefined, editandoFlujo = true;
      const enlaces = new Map([["code", { destino: destinoManual }]]);
      const estados = {};
      const aristas = [["inicio", "code"], ...trabajadores.slice(0, 4).map(destino => ["code", destino])]
        .map(([origen, destino]) => ({ origen, destino, curva: {
          toggleAttribute: (atributo, valor) => { (estados[destino] ??= {})[atributo] = valor; },
          setAttribute: () => {},
        } }));
      ${dibujarAristas}
      return estados;
    }`);
  const conMuse = ejecutar("muse", id => id === "gemini");
  for (const id of ["code", "claude", "codex", "gemini", "ollama"]) assert.equal(conMuse[id].hidden, false);
  assert.equal(conMuse.claude["data-referencia"], true);
  assert.equal(conMuse.gemini["data-activa"], true);
  const conCodex = ejecutar("codex", () => false);
  assert.equal(conCodex.codex.hidden, true, "la línea manual ya dibuja esa conexión");
  assert.equal(conCodex.claude.hidden, false);
});

test("el plan alternativo evita Codex bloqueado y distribuye una lista entre agentes distintos", () => {
  const [elegir] = html.match(/^      function elegirAgenteOrquestacion\([\s\S]*?^      }/m);
  const [plan] = html.match(/^      function planoLocalOrquestacion\([\s\S]*?^      }/m);
  const planear = runInNewContext(`${elegir}\n${plan}\nplanoLocalOrquestacion`);
  const estados = [
    { id: "codex", cuotas: [{ restante: 0 }] },
    { id: "claude", cuotas: [{ restante: 42 }] },
    { id: "gemini", cuotas: [{ restante: 80 }] },
  ];
  const resultado = planear("- Melhorar o visual\n- Revisar acessibilidade", estados);
  assert.equal(resultado.pasos[0].agente, "claude");
  assert.equal(resultado.pasos[1].agente, "gemini");
  assert.match(panel, /"sin_muse", "ocupado", "agentes_indisponibles"[^]*?await mostrarPlanAlternativo\(pedido\)/);
  assert.match(panel, /if \(paralelo.checked\) \{\s*const \{ grupo, resultados \} = await pedirPuente\("\/delegar"/);
});

test("el diálogo ofrece la raíz del código cuando la instalación estaba seleccionada", () => {
  assert.match(panel, /Usar código-fonte do CodeStudio/);
  assert.match(panel, /solicitarPuenteIde\("\/proyectos\/fuente-codestudio"[^]*?elegirProyecto\(nuevo\)/);
  assert.match(panel, /vinculado = disponibles.find\(p => p.id === fuente.id/);
  assert.match(panel, /agente === "muse" && error.message === "sin_muse"[^]*?await mostrarPlanAlternativo\(pedido\)/);
});

test("el programa muestra el escritorio mientras la comprobación de cuenta sigue pendiente", async () => {
  const [codigo] = html.match(/^      async function iniciarCuenta\(\) \{[\s\S]*?^      }/m);
  const ejecutar = runInNewContext(`
    let visible = false, peticion, responderCuenta;
    const escritorio = {};
    const window = { codestudioNativo: escritorio };
    const vista = {};
    const $ = selector => selector === "#avisoSinRed" ? null : vista;
    const ocultarEntrada = () => { visible = true; };
    const turnoCarpetaNativaIde = 0, lugarGuardado = () => null;
    const fetch = (_url, opciones) => {
      peticion = opciones;
      return new Promise(resolver => { responderCuenta = resolver; });
    };
    const localStorage = { removeItem() {} };
    const actualizarCuenta = () => {}, decidirEntrada = () => {}, volverAlLugar = () => {}, vigilarApertura = () => {}, pasoApertura = () => {};
    ${codigo}
    () => {
      const consulta = iniciarCuenta();
      return { visible, peticion, consulta, seguir: () => responderCuenta({ ok: true, json: async () => ({}) }) };
    }
  `, { AbortSignal });
  const apertura = ejecutar();
  assert.equal(apertura.visible, true);
  assert.ok(apertura.peticion.signal instanceof AbortSignal);
  apertura.seguir();
  await apertura.consulta;
});

test("el orquestador abre directamente el formulario de petición", () => {
  assert.match(panel, /if \(esMuse\(id\)\) boton.append\(botonPanel\(t\("Pedir tarefa"\)/);
  assert.match(panel, /Cole ou escreva o pedido para a equipe/);
  assert.match(panel, /evento.ctrlKey \|\| evento.metaKey[^]*?formulario.requestSubmit\(\)/);
  assert.match(panel, /sin_muse.*Verifique se o aplicativo está aberto/);
});

test("Muse tiene un puesto fijo distinto del orquestador y conserva su canal en flujos", () => {
  assert.match(panel, /agentes.muse = \{ \.\.\.plantillaMuse, fijo: true/);
  assert.match(panel, /const fijo = leerAjusteIde\(claveMuseFijo, null\) \|\| guardadosMuse.shift\(\)/);
  assert.match(panel, /if \(!agente.fijo\) boton.append\(botonPanel\(t\("Remover nó"\)/);
  assert.match(panel, /guardarAjusteIde\(claveMuseFijo, \{ canal, x, y \}, true\)/);
  assert.match(panel, /agentes\[id\]\.canal === paso.canal_muse/);
  assert.match(panel, /esMuse\(id\).*?[\s\S]*?Pedir tarefa/);
});

test("la conversación del equipo muestra peticiones, entregas y a quién se pasó cada paso", () => {
  assert.match(panel, /botonIcono\("equipo", "equipo", "Conversa da equipe"\)/);
  assert.match(panel, /if \(origenEquipe\) abrirEquipe\(origen, ejecucionFlujo.id\)/);
  assert.match(panel, /const \{ conversas, conversa \} = await pedirPuente\("\/equipo" \+ query\)/);
  assert.match(panel, /"Pedido para \{agente\}"[^]*?paso.instruccion[^]*?"Entrega de \{agente\}"[^]*?paso.entrega/);
  assert.match(panel, /paso.repasse.relevo \? "\{agente\} assumiu o trabalho" : "Trabalho repassado para \{agente\}"/);
  assert.match(panel, /abrirEjecucion\(paso.id, false, evento.currentTarget, conversa.id\)/);
});

test("la conversación mantiene el proyecto y la rama al pedir un ajuste", () => {
  assert.match(panel, /botonPanel\(t\("Pedir ajuste"\)[^]*?continuar: conversa.continuar/);
  assert.match(panel, /continuacion \? disponibles.filter\(p => p.id === continuacion.proyecto\)/);
  assert.match(panel, /Branch da entrega anterior: \{rama\}/);
  assert.match(panel, /anterior_equipo: anteriorEquipe/);
  assert.match(panel, /Ver pedido anterior/);
});

test("La conversación muestra el plan editable antes del botón que inicia la ejecución", () => {
  assert.match(panel, /planoPendente = \{ config, editor: montarPlanoEquipe\(config\) \};[^]*?abrirEquipe\(origen, "", true\)/);
  assert.match(panel, /if \(mostrarPlano && planoPendente\) \{[^]*?cuerpo.append\([^]*?planoPendente.editor\)/);
  assert.match(panel, /botonEnviar\("Começar trabalho"\)/);
  assert.match(panel, /pedirMuse\("planear", \{ pedido: atualizado, proyecto,[^]*?plano_anterior:[^]*?editor.onsubmit/);
});

test("fila e revisão cruzada na tela: pintar duas vezes sem duplicar", async () => {
  const [codigo] = panel.match(/        function pintarColaPedidos\([\s\S]*?\n        function pintarHistorial/);
  const f = runInNewContext(`
    const nodo = (etiqueta, texto, clase) => ({ etiqueta, texto, clase, dataset: {}, hijos: [],
      append(...h) { this.hijos.push(...h); } });
    const botonPanel = (texto, alPulsar) => ({ etiqueta: "button", texto, alPulsar, dataset: {}, disabled: false });
    const t = (texto, valores = {}) => texto.replace(/\\{(\\w+)\\}/g, (_, k) => valores[k] ?? "");
    const comoLista = v => Array.isArray(v) ? v : [];
    const nombreAgente = id => ({ codex: "Codex" })[id] || id;
    const fecha = () => "hoje";
    ${codigo.replace(/\n        function pintarHistorial$/, "")}
    ({ pintarColaPedidos })`);
  const cola = [
    { id: "co-1", titulo: "Urgente", estado: "esperando", prioridade: "alta", agente: "codex", creada: 1 },
    { id: "co-2", titulo: "Cancelado", estado: "cancelado", prioridade: "baixa", creada: 2 },
    { id: "co-3", titulo: "Já corre", estado: "despachado", prioridade: "normal", creada: 3 },
  ];
  const cancelados = [];
  for (let vez = 0; vez < 2; vez++) {
    const filas = f.pintarColaPedidos(cola, async id => cancelados.push(id));
    assert.equal(filas.length, 2, "esperando + cancelado; despachado sai da fila");
    assert.match(JSON.stringify(filas[0].hijos.map(h => h.texto)), /Prioridade: Alta/);
    const boton = filas[0].hijos.find(h => h.texto === "Cancelar pedido");
    assert.ok(boton && boton.dataset.orqCancelarCola === "co-1");
    await boton.alPulsar();
    assert.ok(!filas[1].hijos.some(h => h.texto === "Cancelar pedido"), "cancelado não se cancela outra vez");
  }
  assert.deepEqual(cancelados, ["co-1", "co-1"]);
  assert.match(panel, /campo\("Prioridade", selectorPrioridade\)/);
  assert.match(panel, /encolar: true, prioridade: selectorPrioridade\.value/);
  assert.match(panel, /pedirPuente\("\/cola"\)/);
  assert.match(panel, /pedirPuente\("\/cola\/cancelar"/);
  assert.match(panel, /pedirPuente\("\/revisao-cruzada"/);
  const local = JSON.parse(readFileSync(new URL("../datos/interfaz_es.json", import.meta.url), "utf8"));
  assert.equal(local["Pedir revisão cruzada"], "Pedir revisión cruzada");
  assert.equal(local["Cancelar pedido"], "Cancelar pedido");
  assert.equal(local["Prioridade"], "Prioridad");
});

test("repetir pedido no histórico: só simples terminados, abre formulário sem despachar", () => {
  const [codigo] = panel.match(/        function botonRepetirPedido\([\s\S]*?\n        function pintarHistorial/);
  const f = runInNewContext(`
    const botonPanel = (texto, alPulsar) => ({ etiqueta: "button", texto, alPulsar, dataset: {} });
    const t = texto => texto;
    ${codigo.replace(/\n        function pintarHistorial$/, "")}
    ({ botonRepetirPedido })`);
  const pedidos = [];
  const base = { id: "ej-1", agente: "codex", titulo: "IVA", prompt: "cria a calculadora", proyecto: "p1", estado: "terminado" };
  for (let vez = 0; vez < 2; vez++) {
    const boton = f.botonRepetirPedido(base, config => pedidos.push(config));
    assert.equal(boton.texto, "Repetir pedido");
    assert.equal(boton.dataset.orqRepetir, "ej-1");
    boton.alPulsar();
  }
  assert.deepEqual(pedidos.map(p => ({ ...p })), [
    { agente: "codex", titulo: "IVA", prompt: "cria a calculadora", proyecto: "p1" },
    { agente: "codex", titulo: "IVA", prompt: "cria a calculadora", proyecto: "p1" }]);
  assert.ok(f.botonRepetirPedido({ ...base, estado: "error" }, () => {}));
  assert.equal(f.botonRepetirPedido({ ...base, estado: "trabajando" }, () => {}), null);
  assert.equal(f.botonRepetirPedido({ ...base, ejecucion_flujo: "fl-1" }, () => {}), null, "passo de fluxo não se repete solto");
  assert.equal(f.botonRepetirPedido({ ...base, prompt: "" }, () => {}), null);
  assert.match(panel, /botonRepetirPedido\(e, \(config, evento\) => void pedirEjecucion\(config, evento\.currentTarget\)\)/);
  assert.match(panel, /configuracion\.proyecto && \[\.\.\.proyecto\.options\]\.some\(o => o\.value === configuracion\.proyecto\)\) proyecto\.value = configuracion\.proyecto/);
  const local = JSON.parse(readFileSync(new URL("../datos/interfaz_es.json", import.meta.url), "utf8"));
  assert.equal(local["Repetir pedido"], "Repetir pedido");
});

test("entrega: aviso claro y botón de recuperar, pintando dos veces en un DOM falso", () => {
  const [codigo] = panel.match(/        function pintarEntregaEjecucion\([\s\S]*?\n        }\n/);
  const pintar = runInNewContext(`
    const nodo = (etiqueta, texto, clase) => ({ etiqueta, texto, clase, dataset: {} });
    const botonPanel = (texto, alPulsar) => ({ etiqueta: "button", texto, alPulsar, dataset: {}, disabled: false });
    const t = (texto, valores = {}) => texto.replace(/\\{(\\w+)\\}/g, (_, k) => valores[k] ?? "");
    const rutaEjecucion = e => e.ruta || "";
    const nombreAgente = id => id;
    const pedirPuente = async () => ({ integracion: "integrada", archivos_entrega: ["calculadora_iva.py"], ruta: "/proyectos/calculadora" });
    const consultarEjecuciones = async () => {};
    const errorOrquestacion = e => String(e.message || e);
    const aperturas = [];
    const abrirProyectoInicioPrograma = (proyecto, despues) => { aperturas.push(proyecto); despues?.(); };
    const abrirArchivoIde = ruta => aperturas.push(ruta);
    ${codigo}
    ({ pintar: pintarEntregaEjecucion, aperturas })`);
  const integrada = { id: "fe-1", estado: "terminado", integracion: "integrada", proyecto: "calculadora",
    archivos_entrega: ["calculadora_iva.py", "README.md"], ruta: "/proyectos/calculadora", rama: "orq-abc123" };
  for (let vez = 0; vez < 2; vez++) {
    const nodos = pintar.pintar(integrada, [], { textContent: "" });
    assert.equal(nodos.length, 2, "aviso + botón Abrir no editor, sin duplicar al pintar otra vez");
    assert.equal(nodos[0].texto, "Pronto: calculadora_iva.py, README.md está em /proyectos/calculadora");
    assert.equal(nodos[1].texto, "Abrir no editor");
    assert.ok("orqAbrirEditor" in nodos[1].dataset);
    nodos[1].alPulsar();
  }
  assert.deepEqual(JSON.parse(JSON.stringify(pintar.aperturas)), [
    { id: "calculadora", nombre: "calculadora", ruta: "/proyectos/calculadora" }, "calculadora_iva.py",
    { id: "calculadora", nombre: "calculadora", ruta: "/proyectos/calculadora" }, "calculadora_iva.py",
  ], "el clic abre el proyecto en el editor con el primer archivo de la entrega");
  const antigua = { id: "fe-2", estado: "terminado", rama: "orq-abc123", ruta: "/proyectos/calculadora" };
  for (let vez = 0; vez < 2; vez++) {
    const nodos = pintar.pintar(antigua, [], { textContent: "" });
    assert.equal(nodos.length, 3, "revisão cruzada + motivo + botón, sin duplicar al pintar otra vez");
    assert.equal(nodos[0].texto, "Pedir revisão cruzada");
    assert.ok("orqRevisaoCruzada" in nodos[0].dataset);
    assert.match(nodos[1].texto, /orq-abc123/);
    assert.equal(nodos[2].texto, "Trazer arquivos para o projeto");
    assert.ok("orqRecuperarEntrega" in nodos[2].dataset);
  }
  assert.match(panel, /pedirPuente\("\/recuperar-entrega"/);
  const local = JSON.parse(readFileSync(new URL("../datos/interfaz_es.json", import.meta.url), "utf8"));
  assert.equal(local["Trazer arquivos para o projeto"], "Traer archivos al proyecto");
  assert.equal(local["Pronto: {arquivos} está em {pasta}"], "Listo: {arquivos} está en {pasta}");
  assert.equal(local["Abrir no editor"], "Abrir en el editor", "el texto ya existía traducido");
});

test("orquestrador essencial na tela: plano/orçamento, vigia e confirmar correção", () => {
  assert.match(panel, /textoPresupuesto\(plan\.presupuesto\)/);
  assert.match(panel, /Confira o plano e confirme para começar/);
  assert.match(panel, /confirmar\.dataset\.orqConfirmarPlano/);
  assert.match(panel, /estado === "esperando_confirmacion"[^]*?solicitar\("\/equipo\/confirmar-correccion", "Confirmar correção"\)/);
  assert.match(panel, /conversa\.presupuesto[^]*?textoPresupuesto\(conversa\.presupuesto\)/);
  const [codigo] = panel.match(/        function textoPresupuesto\([\s\S]*?\n        function pintarEntregaEjecucion/);
  const pintar = runInNewContext(`
    const nodo = (etiqueta, texto, clase) => ({ etiqueta, texto, clase, dataset: {} });
    const t = (texto, valores = {}) => texto.replace(/\\{(\\w+)\\}/g, (_, k) => valores[k] ?? "");
    const nombreAgente = id => ({ codex: "Codex", claude: "Claude" })[id] || id;
    ${codigo.replace(/\n        function pintarEntregaEjecucion$/, "")}
    ({ pintarEstadoEsencial, textoPresupuesto })`);
  const item = { presupuesto: { tiempo_ms: 3600_000, max_intentos: 6, max_agentes: 4 } };
  const hijos = [{ agente: "codex", vigia: { estado: "sin_respuesta", sin_respuesta_ms: 12 * 60000 } },
    { agente: "claude", vigia: { estado: "trabajando", sin_respuesta_ms: 1000 } }];
  for (let vez = 0; vez < 2; vez++) {
    const nodos = pintar.pintarEstadoEsencial(item, hijos);
    assert.equal(nodos.length, 2, "orçamento + vigia sem resposta, sem duplicar");
    assert.match(nodos[0].texto, /Orçamento: até 1 h, 6 tentativas e 4 agentes/);
    assert.match(nodos[1].texto, /Codex está sem responder há 12 min/);
  }
  assert.match(pintar.textoPresupuesto(null), /2 h, 6 tentativas e 4 agentes/);
  const local = JSON.parse(readFileSync(new URL("../datos/interfaz_es.json", import.meta.url), "utf8"));
  assert.equal(local["Confirmar correção"], "Confirmar corrección");
  assert.match(local["Vigia: {agente} está sem responder há {minutos} min. Você pode esperar, retomar ou cancelar."], /Vigía/);
});

test("cota visível e continuar de onde parou: estados pintados duas vezes sem duplicar", () => {
  const [codigo] = panel.match(/        function avisoCuota\([\s\S]*?\n        }\n/);
  const avisoCuota = runInNewContext(`
    const t = (texto, valores = {}) => texto.replace(/\\{(\\w+)\\}/g, (_, k) => valores[k] ?? "");
    ${codigo}
    avisoCuota`);
  for (let vez = 0; vez < 2; vez++) {
    assert.equal(avisoCuota([]), "", "desconhecida sem aviso de reserva");
    assert.match(avisoCuota([{ restante: 10 }]), /Reserva: abaixo de 15%/);
    assert.match(avisoCuota([{ restante: 80 }, { restante: 0 }]), /Cota esgotada/);
    assert.equal(avisoCuota([{ restante: 50 }]), "");
  }
  assert.match(panel, /return t\("Cota desconhecida"\)/);
  assert.match(panel, /avisoCuota\(cuotas\)/);
  assert.match(panel, /item\.estado === "error" && Number\.isFinite\(item\.continuar_desde\)/);
  assert.match(panel, /botonPanel\(t\("Continuar de onde parou"\)/);
  assert.match(panel, /pedirPuente\("\/flujos\/retomar"/);
  assert.match(panel, /agente_sin_respuesta[^]*?Nada foi despachado/);
  const local = JSON.parse(readFileSync(new URL("../datos/interfaz_es.json", import.meta.url), "utf8"));
  assert.equal(local["Continuar de onde parou"], "Continuar desde donde se detuvo");
  assert.equal(local["Cota desconhecida"], "Cuota desconocida");
});

test("histórico pesquisável e tempo/cota: pintar duas vezes sem duplicar", () => {
  const [codigo] = panel.match(/        function coincideHistorial\([\s\S]*?\n        function metadatos/);
  const f = runInNewContext(`
    const t = (texto, valores = {}) => texto.replace(/\\{(\\w+)\\}/g, (_, k) => valores[k] ?? "");
    const nombreAgente = id => ({ codex: "Codex", claude: "Claude" })[id] || id;
    const duracion = e => e.duracion_ms != null ? Math.floor(e.duracion_ms / 60000) + ":" + String(Math.floor(e.duracion_ms / 1000) % 60).padStart(2, "0") : "—";
    ${codigo.replace(/\n        function metadatos$/, "")}
    ({ coincideHistorial, textoTiempoCuota })`);
  const item = { titulo: "Calculadora IVA", agente: "codex", resumen: "Criou calculadora_iva.py", archivos_entrega: ["calculadora_iva.py"] };
  for (let vez = 0; vez < 2; vez++) {
    assert.equal(f.coincideHistorial(item, [], "iva"), true);
    assert.equal(f.coincideHistorial(item, [], "calculadora_iva"), true);
    assert.equal(f.coincideHistorial(item, [], "claude"), false);
    assert.equal(f.coincideHistorial(item, [{ agente: "claude", resumen: "reviu" }], "claude"), true);
    assert.equal(f.coincideHistorial(item, [], ""), true);
    assert.match(f.textoTiempoCuota({ duracion_ms: 125000, cuota_usada: 3.5 }), /Tempo: 2:05 · Cota usada: 3\.5%/);
    assert.match(f.textoTiempoCuota({ duracion_ms: 60000 }), /Tempo: 1:00/);
    assert.doesNotMatch(f.textoTiempoCuota({ duracion_ms: 60000 }), /Cota usada/);
  }
  assert.match(panel, /campo\(t\("Pesquisar no histórico"\)/);
  assert.match(panel, /coincideHistorial\(e, hijosHistorial\(e\), buscaHistorial\.value\)/);
  const local = JSON.parse(readFileSync(new URL("../datos/interfaz_es.json", import.meta.url), "utf8"));
  assert.equal(local["Pesquisar no histórico"], "Buscar en el historial");
  assert.equal(local["Tempo: {tempo}"], "Tiempo: {tempo}");
  assert.equal(local["Cota usada: {cota}%"], "Cuota usada: {cota} %");
});
