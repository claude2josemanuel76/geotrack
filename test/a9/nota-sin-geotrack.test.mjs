/* 3.19.1 · Petición del usuario (2026-12-15): la nota de cálculo no cita GeoTrack, GeoTrack Pruebas ni
   GeoTrack Bulbo; de las fuentes del bulbo solo queda la Guía de anclajes de la DGC. Se generan las notas
   de todos los módulos (con la variante de producción y la de pruebas) y la de un tirante con la
   adherencia traída de Bulbo, y se busca «GeoTrack» en el HTML. */
import { readFileSync } from 'node:fs';
import { mod, ok, fin, caso } from '../a6/_comun.mjs';
globalThis.document = globalThis.document || { createElementNS: () => ({ setAttribute() {}, appendChild() {}, outerHTML: '' }) };
const P = await mod('src/js/core/proyecto.js'), C = await mod('src/js/core/calculo.js');
const { generarInforme } = await mod('src/js/ui/informe.js');
const { calcularFoso } = await mod('src/js/core/foso.js');
const ID = 'NOTA-SIN-GT';
const notas = [];
for (const cv of [false, true]) {
  const v = cv ? ' (pruebas)' : '';
  { const m = P.modeloPorDefecto(); m.tipo = 'pantalla'; m.opciones = { ...(m.opciones || {}), cortanteVigas: cv }; notas.push(['pantalla' + v, generarInforme(C.calcular(m), m, '3.19.1')]); }
  { const m = P.modeloPorDefecto(); m.tipo = 'foso'; m.opciones = { ...(m.opciones || {}), cortanteVigas: cv }; m.foso = { ...m.foso, arriostramiento: 'codales', nB: 1 };
    const F = calcularFoso(m); notas.push(['foso' + v, generarInforme(F.pared || F, m, '3.19.1', F)]); }
  for (const n of ['T8', 'C8', 'T10']) {
    const m = P.migrar(JSON.parse(readFileSync(new URL('./casos/' + n + '.hinca', import.meta.url), 'utf8')).datos || JSON.parse(readFileSync(new URL('./casos/' + n + '.hinca', import.meta.url), 'utf8')));
    m.opciones = { ...(m.opciones || {}), cortanteVigas: cv };
    if (n === 'T8') { const L = m.estratos[0]; const A = await mod('src/js/core/anclaje.js'); L.tauBulbo = 212.36; L.tauBulboHuella = A.huellaEstrato(L); L.tauBulboOrigen = 'GeoTrack Bulbo 2026-12-15'; }
    notas.push([n + v, generarInforme(C.calcular(m), m, '3.19.1')]);
  }
}
for (const [nom, ruta, fn, calc] of [['muro', 'muro', 'informeMuro', 'calcularMuro'], ['zapata', 'zapata', 'informeZapata', 'calcularZapata'], ['losa', 'losa', 'informeLosa', 'calcularLosa']]) {
  const M = await mod(`src/js/core/${ruta}/modelo.js`), K = await mod(`src/js/core/${ruta}/calculo.js`), I = await mod(`src/js/ui/${ruta}/informe.js`);
  const m = M.modeloPorDefecto(); notas.push([nom, I[fn](K[calc](m), m, '3.19.1')]);
}
for (const [nom, html] of notas) {
  const k = html.search(/GeoTrack/i);
  ok(html.length > 1000 && k < 0, ID, `${nom}: sin «GeoTrack»` + (k >= 0 ? ' — «' + html.slice(Math.max(0, k - 60), k + 40) + '»' : ''));
}
const t8 = notas.find(([n]) => n === 'T8')[1];
ok(/Guía para el\s+diseño y la ejecución de anclajes/.test(t8) && /Estratos con la adherencia de la Guía de anclajes de la DGC/.test(t8), ID, 'T8 con adherencia de Bulbo: la nota cita solo la Guía de la DGC');
fin(ID);
