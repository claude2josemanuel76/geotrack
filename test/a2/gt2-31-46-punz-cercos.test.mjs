/* GT2-31 · con cercos de punzonamiento, la cuantía mínima de 9.11 se exige (y se dimensiona).
   GT2-46 · con cercos, vEd en u1 ≤ 1,5·vRd,c; por encima no cumple. */
import { mod, ok, fin } from './_comun.mjs';
const { punzonamiento } = await mod('src/js/core/losa/armado.js');
const { hormigon } = await mod('src/js/core/muro/materiales.js');
const H = hormigon('HA-25');
const comun = { p: { x: 0, y: 0, bx: 0.6, by: 0.6 }, dentro: () => true, d: 0.35, h: 0.43, rho: 0.005, H };
/* GT2-31: HA-25, B400S, N 1500 kN, Ø8, presión cero */
{
  const z = punzonamiento({ ...comun, VEd: 1500, presion: () => 0, pesoLosa: 0, phiCerco: 8, fyk: 400 });
  const a = z.armadura;
  console.log(`   GT2-31: ${a ? a.ramas + ' ramas Ø8, mínimo ' + (a.minimoOk ? 'cumple' : 'NO') : 'sin armadura'} · ok ${z.ok}`);
  ok(a, 'GT2-31', 'caso de partida: hacen falta cercos');
  ok(a && (a.minimoOk || !z.ok), 'GT2-31', 'si no llega al mínimo, no cumple');
  ok(a && a.minimoOk, 'GT2-31', 'las ramas se dimensionan para llegar al mínimo');
}
/* GT2-46: HA-25, B500S, N 2600 kN, presión 100 kPa, peso 12 kPa */
{
  const z = punzonamiento({ ...comun, VEd: 2600, presion: () => 100, pesoLosa: 12, phiCerco: 10, fyk: 500 });
  const a = z.armadura;
  const vEd1 = a ? a.vEd1 : NaN;
  console.log(`   GT2-46: vEd1 ${vEd1.toFixed(3)} MPa frente a 1,5·vRd,c ${(1.5 * z.vbase).toFixed(3)} · ok ${z.ok}`);
  ok(a && vEd1 > 1.5 * z.vbase, 'GT2-46', 'caso de partida: vEd en u1 por encima de 1,5·vRd,c');
  ok(!z.ok, 'GT2-46', 'no cumple: los cercos no bastan');
}
fin('GT2-31 y GT2-46');
