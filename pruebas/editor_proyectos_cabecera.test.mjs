// Nota 3 de las anotaciones: la fila #ideProyectosAbiertos (encima de las pestañas) sale en el
// programa; «Abrir pasta…» y el cambio de proyecto viven en la cabecera de #ideLateral.
// En la web la fila siempre estuvo oculta (sin proyecto del PC) y sigue igual.
import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { runInNewContext } from "node:vm";

const html = readFileSync(new URL("../web/index.html", import.meta.url), "utf8").replace(/\r\n/g, "\n");
const es = JSON.parse(readFileSync(new URL("../datos/interfaz_es.json", import.meta.url), "utf8"));

function funcion(nombre, entorno) {
  const codigo = html.match(new RegExp(`^      ((?:async )?function ${nombre}\\([\\s\\S]*?^      })`, "m"));
  assert.ok(codigo, `Falta la función ${nombre}`);
  return runInNewContext(`(${codigo[1]})`, entorno);
}

// DOM falso mínimo: la barra de la fila y el hueco del selector en la cabecera.
function entornoFalso(espacios, activo) {
  const barra = { hidden: false };
  const hueco = {
    hijos: [],
    replaceChildren(...hijos) { this.hijos = hijos; },
  };
  const entorno = {
    $: selector => selector === "#ideProyectosAbiertos" ? barra : selector === "#ideCambiarProyecto" ? hueco : null,
    ide: activo ? { pc: {}, ej: { pc: activo } } : {},
    espaciosPcIde: espacios,
    elegidos: [],
    activarProyectoEspacioIde(id) { entorno.elegidos.push(id); },
    rotuloProyectoEspacioIde: pc => pc.nombre,
    t: texto => texto,
    document: {
      createElement: () => ({
        opciones: [], atributos: {},
        setAttribute(clave, valor) { this.atributos[clave] = valor; },
        append(opcion) { this.opciones.push(opcion); },
      }),
    },
    Option: function (texto, valor) { this.texto = texto; this.value = valor; },
  };
  entorno.pintar = funcion("pintarProyectosAbiertosIde", entorno);
  return { entorno, barra, hueco };
}

const uno = { id: "uno", ruta: "/proyectos/uno", nombre: "Uno" };
const dos = { id: "dos", ruta: "/proyectos/dos", nombre: "Dos" };

test("sin proyecto del PC (web) no se pinta nada y la fila sigue oculta", () => {
  const { entorno, barra, hueco } = entornoFalso(new Map(), null);
  entorno.pintar();
  entorno.pintar();
  assert.equal(barra.hidden, true);
  assert.deepEqual(hueco.hijos, []);
});

test("una sola raíz: sin fila y sin selector (el nombre ya está en la identidad)", () => {
  const { entorno, barra, hueco } = entornoFalso(new Map([[uno.id, { e: { pc: uno } }]]), uno);
  entorno.pintar();
  entorno.pintar();
  assert.equal(barra.hidden, true);
  assert.deepEqual(hueco.hijos, []);
});

test("multi-raíz: selector en la cabecera, pintando dos veces sin romper ni duplicar", () => {
  const espacios = new Map([[uno.id, { e: { pc: uno } }], [dos.id, { e: { pc: dos } }]]);
  const { entorno, barra, hueco } = entornoFalso(espacios, uno);
  entorno.pintar();
  const primero = hueco.hijos[0];
  entorno.pintar();   // segundo pintado: recrea el select, no guarda referencias viejas
  assert.equal(barra.hidden, true);
  assert.equal(hueco.hijos.length, 1);
  const selector = hueco.hijos[0];
  assert.notEqual(selector, primero);
  assert.equal(selector.className, "ide-selector-proyecto");
  assert.equal(selector.atributos["aria-label"], "Trocar de projeto");
  assert.match(selector.title, /Projeto ativo: Uno/);   // el proyecto actual se identifica
  assert.deepEqual(selector.opciones.map(o => [o.texto, o.value]), [["Uno", "uno"], ["Dos", "dos"]]);
  assert.equal(selector.value, "uno");
  // El clic dentro del <summary> no pliega la lateral, pero sin preventDefault.
  let parado = false, prevenido = false;
  selector.onclick({ stopPropagation: () => { parado = true; }, preventDefault: () => { prevenido = true; } });
  assert.equal(parado, true);
  assert.equal(prevenido, false);
  selector.value = "dos";
  selector.onchange();
  assert.deepEqual(entorno.elegidos, ["dos"]);
  // Y al volver a una raíz, el selector desaparece sin dejar restos.
  espacios.delete("dos");
  entorno.pintar();
  assert.deepEqual(hueco.hijos, []);
});

test("sin hueco en la cabecera (otra vista) pintar no rompe", () => {
  const entorno = {
    $: () => null,
    ide: { pc: {}, ej: { pc: uno } },
    espaciosPcIde: new Map([[uno.id, { e: { pc: uno } }], [dos.id, { e: { pc: dos } }]]),
    activarProyectoEspacioIde() {}, rotuloProyectoEspacioIde: pc => pc.nombre, t: texto => texto,
    document: { createElement: () => ({}) }, Option: function () {},
  };
  funcion("pintarProyectosAbiertosIde", entorno)();
});

test("«Abrir pasta…» es un icono de la cabecera de la lateral, solo en el programa", () => {
  // El botón nace en el bloque editorPrograma de dibujarIde, junto a nuevo archivo/pasta.
  const bloque = html.slice(html.indexOf("if (editorPrograma) {"), html.indexOf("agruparBarraIde();"));
  assert.match(bloque, /\["Abrir pasta…", iconoLucide\("folder-open"\), \(\) => elegirCarpetaTrabajoIde\(\)\]/);
  assert.match(bloque, /\["Novo arquivo"/);
  assert.match(bloque, /huecoProyecto\.id = "ideCambiarProyecto"/);
  assert.match(bloque, /acciones\.prepend\(huecoProyecto\)/);
  // La fila sigue en la plantilla (la web no cambia), pero ya nadie la muestra.
  assert.match(html, /<nav id="ideProyectosAbiertos"[^>]*hidden><\/nav>/);
  assert.doesNotMatch(html, /barra\.hidden = !activo/);
  assert.match(html, /if \(barra\) barra\.hidden = true;/);
  // Clase nueva sin colisión y solo bajo .es-programa, con letra grande y foco visible.
  assert.equal((html.match(/\.ide-selector-proyecto/g) || []).length, 2);
  assert.match(html, /\.es-programa #editor \.ide-selector-proyecto \{[^}]*font-size:15px/);
  assert.match(html, /\.es-programa #editor \.ide-selector-proyecto:focus-visible \{ outline:3px/);
  // Icono nuevo definido y traducción del texto nuevo.
  assert.match(html, /"folder-open":/);
  assert.equal(es["Trocar de projeto"], "Cambiar de proyecto");
  assert.equal(es["Abrir pasta…"], "Abrir carpeta…");
});
