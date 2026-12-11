/* GT2-30 · El armado de la zapata se comprueba con el canto útil de las barras dispuestas
   (antes, la armadura necesaria y el cortante se quedaban con el canto supuesto de Ø16). */
import { mod, ok, fin } from './_comun.mjs';
const Z = await mod('src/js/core/zapata/modelo.js');
const ZC = await mod('src/js/core/zapata/calculo.js');
const ID = 'GT2-30';
let vistos = 0;
for (const [N, B, h, diam] of [[2200, 2.8, 0.6, [20, 25]], [1800, 2.6, 0.55, [25]], [900, 2.0, 0.45, [16]], [3000, 3.2, 0.7, [25, 32]]]) {
  const m = Z.modeloPorDefecto();
  Object.assign(m.geom, { modo: 'manual', B, L: B, h, cx: 0.4, cy: 0.4 });
  m.cargas.casos = [Z.caso('Pilar', N / 1.35, 0)];
  m.material.diametros = diam;
  const R = ZC.calcularZapata(m), a = R.arm;
  if (!a || !a.barrasX) { ok(false, ID, `N ${N}: sin armado`); continue; }
  const rec = (m.material.rec || 50) / 1000;
  const dX = h - rec - a.barrasX.phi / 2000, dY = h - rec - a.barrasX.phi / 1000 - a.barrasY.phi / 2000;
  console.log(`   N ${N}, B ${B}, h ${h}: Ø${a.barrasX.phi}/Ø${a.barrasY.phi} · d ${a.X.d.toFixed(3)}/${a.Y.d.toFixed(3)} · As nec ${Math.round(a.X.As)}/${Math.round(a.Y.As)} mm²/m`);
  /* la armadura necesaria es la del canto real: recalcularla con él da lo mismo */
  ok(Math.abs(a.X.d - dX) < 1e-9 && Math.abs(a.Y.d - dY) < 1e-9, ID, `N ${N}: cantos útiles de las barras dispuestas`);
  /* zapata rígida: el tirante sale con el canto útil dispuesto, Td = R1·(x1 − 0,25·c)/(0,85·d) */
  for (const [D, c] of [[a.X, 0.4], [a.Y, 0.4]]) {
    const Td = D.R1 * Math.max(D.x1 - 0.25 * c, 0) / (0.85 * D.d);
    ok(a.rigida && Math.abs(Td - D.Td) < 1e-6 * Math.max(1, Td), ID, `N ${N}: Td ${D.Td.toFixed(1)} kN con d = ${D.d.toFixed(3)} m (esperado ${Td.toFixed(1)})`);
  }
  if (a.barrasX.phi !== 16) vistos++;
}
ok(vistos >= 2, ID, 'casos con barras distintas de Ø16');
fin(ID);
