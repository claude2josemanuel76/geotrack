/* Nota de cálculo con la perspectiva en todos los módulos (petición del usuario, 2026-12-11) ·
   La pantalla corrida, el foso, el muro, la zapata y la losa llevan su perspectiva 3D en la nota,
   con la vista inicial y sin las instrucciones de manejo. Antes solo la llevaba el foso. */
import { mod, ok, fin } from './_comun.mjs';
globalThis.document = globalThis.document || { createElementNS: () => ({ setAttribute() {}, appendChild() {}, outerHTML: '' }) };
const P = await mod('src/js/core/proyecto.js'), C = await mod('src/js/core/calculo.js');
const { generarInforme } = await mod('src/js/ui/informe.js');
const { calcularFoso } = await mod('src/js/core/foso.js');
const ID = 'NOTA-3D';
const casos = [];
{ const m = P.modeloPorDefecto(); m.tipo = 'pantalla'; casos.push(['pantalla de tablestacas', generarInforme(C.calcular(m), m, 'a2')]); }
{ const m = P.modeloPorDefecto(); m.tipo = 'pantalla'; m.acero = { ...m.acero, elemento: 'carril' }; casos.push(['pantalla de carriles', generarInforme(C.calcular(m), m, 'a2')]); }
{ const m = P.modeloPorDefecto(); m.tipo = 'foso'; m.foso = { ...m.foso, arriostramiento: 'codales', nB: 1 };
  const F = calcularFoso(m); casos.push(['foso', generarInforme(F.pared || F, m, 'a2', F)]); }
for (const [nom, ruta, fn, calc] of [['muro', 'muro', 'informeMuro', 'calcularMuro'], ['zapata', 'zapata', 'informeZapata', 'calcularZapata'], ['losa', 'losa', 'informeLosa', 'calcularLosa']]) {
  const M = await mod(`src/js/core/${ruta}/modelo.js`), K = await mod(`src/js/core/${ruta}/calculo.js`), I = await mod(`src/js/ui/${ruta}/informe.js`);
  const m = M.modeloPorDefecto(); casos.push([nom, I[fn](K[calc](m), m, 'a2')]);
}
for (const [nom, html] of casos) {
  const i = html.indexOf('Perspectiva de'), j = html.indexOf('Perspectiva del');
  const k = i >= 0 ? i : j;
  const trozo = k >= 0 ? html.slice(k, html.indexOf('</figure>', k)) : '';
  console.log(`   ${nom}: ${k >= 0 ? 'con perspectiva (' + (trozo.match(/<polygon/g) || []).length + ' caras)' : 'SIN perspectiva'}`);
  ok(k >= 0 && /<svg/.test(trozo) && (trozo.match(/<polygon|<path/g) || []).length > 10, ID, `${nom}: la nota lleva la perspectiva`);
  ok(!/Arrastra para girar/.test(html), ID, `${nom}: sin las instrucciones de manejo`);
}
fin(ID);
