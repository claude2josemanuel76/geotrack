/* GT2-05 · el afinado de Bishop (pantalla) no sale del dominio de centros y radios; si el pésimo
             queda en el borde (también en el radio máximo), se amplía o se marca.
             H 5, φ 20, q 20: en 3.13.11 el pésimo (colapso) salía del dominio: xc 48,75 con límite 45, yc 55 con 52.
   GT2-28 · lo mismo en el muro (no reproducido en 96 casos: protección). */
import { mod, ok, fin } from './_comun.mjs';
const { modeloPorDefecto } = await mod('src/js/core/proyecto.js');
const C = await mod('src/js/core/calculo.js');
/* GT2-05 */
let n05 = 0;
for (const [H, phi, c, q] of [[3, 28, 0, 0], [5, 30, 0, 0], [6, 22, 10, 0], [8, 34, 0, 0], [4, 18, 20, 0], [5, 20, 0, 20]]) {
  const m = modeloPorDefecto(); m.geom.H = H; m.cargas.q = q; m.estratos = m.estratos.map(e => ({ ...e, phi, c }));
  const R = C.calcular(m);
  const g = R.glob; if (!g || !g.crit) continue;
  const d = g.dominio, k = g.crit, toe = R.inp.H + R.D;
  const f = (k.R - 0.05) / Math.hypot(k.xc, k.yc + toe) - 1;
  const fMax = C.DOMINIO_GLOBAL.pasoR * (C.DOMINIO_GLOBAL.nr - 1) * d.escala;
  const dentro = Math.abs(k.xc) <= d.xMax + 1e-6 && k.yc <= d.yMax + 1e-6 && k.yc >= d.yMin - 1e-6 && f <= fMax + 1e-6;
  const borde = f >= fMax - C.DOMINIO_GLOBAL.pasoR / 2 - 1e-6;
  ok(dentro, 'GT2-05', `H ${H} φ ${phi} c ${c}: pésimo dentro del dominio (xc ${k.xc.toFixed(2)}/${d.xMax.toFixed(2)}, yc ${k.yc.toFixed(2)}/${d.yMax.toFixed(2)}, holgura de radio ${(100 * f).toFixed(1)} % / ${(100 * fMax).toFixed(0)} %)`);
  ok(!borde || g.enBorde || g.fiable === false, 'GT2-05', `H ${H}: pésimo en el radio máximo marcado como borde`);
  n05++;
}
ok(n05 >= 4, 'GT2-05', 'casos con círculo');
/* GT2-28 · muro */
{
  const MM = await mod('src/js/core/muro/modelo.js');
  const MC = await mod('src/js/core/muro/calculo.js');
  const m = MM.modeloPorDefecto ? MM.modeloPorDefecto() : null;
  if (m) {
    const R = MC.calcularMuro ? MC.calcularMuro(m) : MC.calcular(m);
    const g = R.glob || R.global;
    if (g && g.dominio) {
      const d = g.dominio;
      ok(g.xc >= d.xMin - 1e-6 && g.xc <= d.xMax + 1e-6 && g.yc >= d.yMin - 1e-6 && g.yc <= d.yMax + 1e-6, 'GT2-28',
         `muro por defecto: pésimo dentro del dominio (xc ${g.xc.toFixed(2)} en [${d.xMin.toFixed(2)}, ${d.xMax.toFixed(2)}], yc ${g.yc.toFixed(2)} en [${d.yMin.toFixed(2)}, ${d.yMax.toFixed(2)}])`);
    } else ok(false, 'GT2-28', 'el muro por defecto no da círculo con dominio');
  } else ok(false, 'GT2-28', 'no se encuentra el modelo del muro');
}
fin('GT2-05 y GT2-28');
