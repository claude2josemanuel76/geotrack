/* GT2-40 · Nota de cálculo y exportación: tras cambiar un dato la vista previa no mezcla datos
   nuevos con el resultado anterior; si el recálculo falla no se imprime nada; un resultado válido
   aunque no cumpla sí se exporta. Con un DOM mínimo simulado (ui/comun.js no importa nada). */
import { mod, ok, fin } from './_comun.mjs';
const ID = 'GT2-40';
const lienzo = { innerHTML: '', style: {} };
let impresos = [], avisos = [];
globalThis.document = {
  querySelector: s => (s === '#lienzoContenido' ? lienzo : s === '#nombreObra' ? {} : null),
  createElement: () => ({ style: {}, classList: { add() {}, toggle() {} }, append() {}, appendChild() {} }),
  createTextNode: () => ({}),
  body: { classList: { add() {}, remove() {} } },
};
globalThis.window = { hinca: { pdf: async n => { impresos.push(lienzo.innerHTML); } } };
globalThis.alert = t => avisos.push(t);
const C = await mod('src/js/ui/comun.js');
const S = C.S;
let modo = 'bien', calculos = 0;
S.mod = {
  vistaInforme: 'informe', vistas: () => [{ id: 'informe', t: 'Nota' }], pasos: () => [],
  validar: () => [],
  calcular() { calculos++; if (modo === 'falla') throw new Error('sin equilibrio'); S.R = { dato: S.m.dato, cumple: modo !== 'nocumple' }; },
  pintarVista: c => { c.innerHTML = S.R ? `NOTA dato=${S.m.dato} resultado-de=${S.R.dato}` : 'NOTA sin resultado'; },
  pintarResultados() {},
};
S.m = { dato: 1, obra: { obra: 'x' } }; S.vista = 'informe';
C.hacerCalculo();
/* 1 · cambiar un dato y previsualizar sin calcular */
S.m.dato = 2; S.caducado = true;
C.pintarVista();
console.log(`   vista previa tras cambiar: «${lienzo.innerHTML.slice(0, 70)}»`);
ok(!/resultado-de=1/.test(lienzo.innerHTML), ID, 'la vista previa no mezcla dato nuevo y resultado viejo');
/* 2 · exportar con un recálculo que falla */
modo = 'falla';
const r2 = await C.exportarPDF();
console.log(`   exportar con fallo: ${impresos.length} PDF · aviso «${(avisos[0] || '').split('\n').join(' ').slice(0, 70)}»`);
ok(impresos.length === 0, ID, 'si el recálculo falla no se imprime la nota');
ok(avisos.length === 1 && /sin equilibrio/.test(avisos[0]), ID, 'y se dice por qué');
/* 3 · resultado válido, desfavorable: sí se exporta, coherente */
modo = 'nocumple'; S.caducado = true;
await C.exportarPDF();
console.log(`   exportar desfavorable: ${impresos.length} PDF «${impresos[0] || ''}»`);
ok(impresos.length === 1 && /dato=2 resultado-de=2/.test(impresos[0]), ID, 'un resultado válido que no cumple sí se exporta, con datos y resultado del mismo cálculo');
fin(ID);
