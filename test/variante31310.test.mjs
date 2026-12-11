/* 3.13.10 · dos variantes: producción sin cortante en las vigas de reparto, pruebas con él */
import fs from 'node:fs';
import { cargarCatalogos } from '../src/js/core/catalogos.js';
const DIR = new URL('../recursos/catalogos/', import.meta.url);
cargarCatalogos(fs.readdirSync(DIR).filter(f => f.endsWith('.json')).sort().map(f => JSON.parse(fs.readFileSync(new URL(f, DIR), 'utf8'))));
const P = await import('../src/js/core/proyecto.js'), Fo = await import('../src/js/core/foso.js'), C = await import('../src/js/core/calculo.js');
const { opciones } = await import('../src/js/core/variante.js');
let total = 0, fallos = 0;
const ok = (c, m) => { total++; if (!c) fallos++; console.log((c ? '  ok ' : '  FALLO ') + m); };
const foso = perfil => { const m = P.modeloPorDefecto(); m.tipo = 'foso'; m.geom.H = 6;
  m.foso = { ...m.foso, B: 8, L: 70, arriostramiento: 'codales', nB: 11, nL: 0, escuadra: 1, perfil }; return Fo.calcularFoso(m).vigaElegida; };
ok(opciones.cortanteVigas === true, 'fuera de Electron vale la variante completa');
const p260 = foso('HEB 260'), pAuto = foso(null);
ok(p260.cortante && p260.cortante.usoV > 1 && !p260.cumple, 'pruebas: HEB 260 impuesta no cumple por cortante');
ok(pAuto.cortante && pAuto.cumple, 'pruebas: en automático, ' + pAuto.viga.nom + ' con cortante comprobado y cumple (' + Math.round(100 * pAuto.aprov) + ' %)');
const lPr = C.calcular(P.modeloPorDefecto()).dic.R.filter(l => /^Cortante/.test(l.c)).length;
/* 3.13.11 · solo el alma pierde límite elástico: un perfil mayor nunca sale peor */
for (const H of [5, 6]) {
  const ap = ['HEB 220', 'HEB 240', 'HEB 260', 'HEB 280', 'HEB 300', 'HEB 320', 'HEB 360', 'HEB 400'].map(n => {
    const m = P.modeloPorDefecto(); m.tipo = 'foso'; m.geom.H = H;
    m.foso = { ...m.foso, B: 8, L: 70, arriostramiento: 'codales', nB: 11, nL: 0, escuadra: 1, perfil: n };
    return Fo.calcularFoso(m).vigaElegida.aprov; });
  ok(ap.every((x, i) => !i || x <= ap[i - 1] + 1e-9), `H ${H} m: el aprovechamiento baja de HEB 220 a HEB 400 (${ap.map(x => Math.round(100 * x)).join(' > ')} %)`);
}
opciones.cortanteVigas = false;
const q260 = foso('HEB 260'), qAuto = foso(null);
ok(q260.cortante === null && Math.abs(q260.aprov - q260.s / q260.sadm) < 1e-12, 'producción: la viga no lleva cortante; aprovechamiento = σ/σadm');
ok(q260.cumple === (q260.s <= q260.sadm * 1.001), 'producción: cumple solo por tensiones');
ok(qAuto.cortante === null && qAuto.s <= qAuto.sadm * 1.001, 'producción: la elección automática solo mira tensiones (' + qAuto.viga.nom + ')');
const lPo = C.calcular(P.modeloPorDefecto()).dic.R.filter(l => /^Cortante/.test(l.c)).length;
ok(lPr > 0 && lPo === lPr, 'producción: la pared sigue con su cortante (' + lPo + ' línea)');
opciones.cortanteVigas = true;
console.log(`\n${total - fallos}/${total} comprobaciones correctas`);
process.exit(fallos ? 1 : 0);
