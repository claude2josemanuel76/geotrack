/* GT2-29 · El punzonamiento de la zapata aislada se comprueba en todos los casos de carga:
   con 500 kN sin momento y 475 kN con momento, el segundo gobierna. También con
   excentricidad B/6. */
import { mod, ok, fin } from './_comun.mjs';
const Z = await mod('src/js/core/zapata/modelo.js');
const ZC = await mod('src/js/core/zapata/calculo.js');
const ID = 'GT2-29';
const base = casos => {
  const m = Z.modeloPorDefecto();
  Object.assign(m.geom, { modo: 'manual', B: 2.6, L: 2.6, h: 0.45, cx: 0.4, cy: 0.4 });
  m.cargas.casos = casos;
  return m;
};
const punzDe = casos => { const R = ZC.calcularZapata(base(casos)); return R.arm && R.arm.punz; };
for (const [nom, M2] of [['M 475 kN·m', 475], ['e = B/6 (M = 475·2,6/6)', 475 * 2.6 / 6]]) {
  const c1 = Z.caso('Axil', 500 / 1.35, 0), c2 = { ...Z.caso('Con momento', 475 / 1.35, 0), MxG: M2 / 1.35 };
  const p1 = punzDe([c1]), p2 = punzDe([c2]), p12 = punzDe([c1, c2]);
  const u = p => p ? (p.vEd || 0) / Math.max(p.vRd || 1e-9, 1e-9) : NaN;
  console.log(`   ${nom}: solo axil ${u(p1).toFixed(3)} · solo con momento ${u(p2).toFixed(3)} · los dos ${u(p12).toFixed(3)} (${p12 && p12.caso})`);
  ok(p1 && p2 && u(p2) > u(p1), ID, `${nom}: caso de partida, el de momento es peor`);
  ok(p12 && Math.abs(u(p12) - Math.max(u(p1), u(p2))) < 1e-9, ID, `${nom}: con los dos casos manda el peor`);
}
fin(ID);
