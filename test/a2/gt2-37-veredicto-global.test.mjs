/* GT2-37 · El apartado de estabilidad global de la memoria escribe el veredicto del dictamen, no
   uno recalculado: con FS 2,10 frente a 1,80 exigido pero la búsqueda no fiable (círculos sin
   converger), el dictamen dice «no resuelta» y la memoria no puede decir «cumple». */
import { mod, ok, fin } from './_comun.mjs';
/* sin navegador: un documento mínimo (la figura de la sección va en un try y sale vacía) */
globalThis.document = globalThis.document || { createElementNS: () => ({ setAttribute() {}, appendChild() {}, outerHTML: '' }) };
const P = await mod('src/js/core/proyecto.js');
const { calcular } = await mod('src/js/core/calculo.js');
const { generarInforme } = await mod('src/js/ui/informe.js');
const { calcularMuro } = await mod('src/js/core/muro/calculo.js');
const { informeMuro } = await mod('src/js/ui/muro/informe.js');
const MM = await mod('src/js/core/muro/modelo.js');
const ID = 'GT2-37';
const apartado = html => {
  const i = html.indexOf('Estabilidad global</h'); if (i < 0) return '';
  const j = html.slice(i + 20).search(/<h[23]>/); return html.slice(i, j < 0 ? undefined : i + 20 + j);
};
const veredicto = txt => { const m = txt.match(/exigido 1,80 · ([^<]*)/); return m ? m[1].trim() : '(sin línea)'; };

/* pantalla */
const m = P.modeloPorDefecto();
m.normativa = { ...(m.normativa || {}) };
const R = calcular(m);
if (!R.glob || !R.glob.crit) { ok(false, ID, 'el caso de la pantalla no tiene global'); }
else {
  R.EX.glo = 1.8; R.glob.crit.FS = 2.10; R.glob.crit.acotado = null;
  R.glob.fiable = false; R.glob.noConv = 12; R.glob.minNoConv = 1.62;
  const lg = R.dic.R.find(x => x.c === 'Estabilidad global del conjunto');
  Object.assign(lg, { v: 'No fiable: 12 círculos sin converger, alguno con FS estimado 1,62 por debajo del pésimo convergido (2,10)', e: '≥ 1,80', ok: false, noResuelto: true });
  const txt = apartado(generarInforme(R, m, 'a2'));
  console.log(`   pantalla: dictamen ok=${lg.ok} noResuelto · memoria «${veredicto(txt)}»`);
  ok(!/^cumple/.test(veredicto(txt)), ID, 'pantalla: la memoria no dice «cumple» si el dictamen no lo da');
  ok(/NO VERIFICABLE/.test(veredicto(txt)), ID, 'pantalla: dice que no es verificable');
}

/* muro */
const mm = (MM.modeloPorDefecto || MM.modeloMuroPorDefecto)();
const Rm = calcularMuro(mm);
if (!Rm.glob) { ok(false, ID, 'el caso del muro no tiene global'); }
else {
  Rm.EX.glo = 1.8; Rm.glob.FS = 2.10; Rm.glob.acotado = null; Rm.glob.fiable = false; Rm.glob.noConv = 12; Rm.glob.minNoConv = 1.62;
  const lg = Rm.comp.find(x => x.g === 'global');
  Object.assign(lg, { v: 'No fiable: 12 círculos sin converger, alguno con FS estimado 1,62 por debajo del pésimo', e: '≥ 1,80', ok: false, noResuelto: true });
  const txt = apartado(informeMuro(Rm, mm, 'a2'));
  console.log(`   muro: dictamen ok=${lg.ok} noResuelto · memoria «${veredicto(txt)}»`);
  ok(!/^cumple/.test(veredicto(txt)), ID, 'muro: la memoria no dice «cumple» si el dictamen no lo da');
  ok(/NO VERIFICABLE/.test(veredicto(txt)), ID, 'muro: dice que no es verificable');
  /* y un caso normal, que cumple, sigue diciendo «cumple» */
  const R2 = calcularMuro(mm), l2 = R2.comp.find(x => x.g === 'global');
  const v2 = apartado(informeMuro(R2, mm, 'a2')).match(/exigido [\d,]+ · ([^<]*)/);
  ok(v2 && (l2.ok ? /^cumple/.test(v2[1]) : !/^cumple/.test(v2[1])), ID, `muro sin tocar: memoria «${v2 && v2[1]}» y dictamen ${l2.ok}`);
}
fin(ID);
