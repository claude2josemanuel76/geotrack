/* GT2-20 · una celosía con menos de tres recuadros (fuera de EN 1993-1-1, 6.4) no «cumple».
   GT2-21 · un codal que no aguanta su peso propio (HEB 100 de 30 m, N = 0) no es favorable.
   GT2-24 · una separación impuesta mayor que la máxima se verifica tal cual y no cumple. */
import { mod, ok, fin } from './_comun.mjs';
const { calcularCodales } = await mod('src/js/core/codal.js');
const F = await mod('src/js/core/foso.js');
const { vigaPorNombre } = await mod('src/js/core/catalogos.js');
const Rde = Rh => ({ apoyosProyecto: [{ z: 1, tipo: 'codal', R: Rh }], inp: { Lm: 20 }, modelo: { acero: { gM: 1.05 } } });
/* GT2-21 */
{
  const p = F.pandeoBarra(vigaPorNombre('HEB 100'), 30, 235 / 1.05, 235);
  ok(p.usoM > 1, 'GT2-21', `caso de partida: HEB 100 S235 de 30 m, Mpp/MRd = ${p.usoM.toFixed(2)}`);
  const C = calcularCodales(Rde(0), { luz: 30, sep: 3, perfil: 'HEB 100', fy: 235, sepMax: 6, lambdaMax: 1000 });
  const n = C.niveles[0];
  ok(!n.cumple && !C.cumple, 'GT2-21', `HEB 100 impuesto, 30 m, N = 0: no cumple (cumple = ${n.cumple})`);
  /* automático: no elige uno que no aguante su peso */
  const A = calcularCodales(Rde(0), { luz: 12, sep: 0, perfil: null, fy: 275, sepMax: 6, lambdaMax: 150 });
  const a = A.niveles[0];
  ok(a.nula || a.usoM < 1, 'GT2-21', `automático, 12 m, N = 0: ${a.nula ? 'sin perfil' : a.perfil.nom + ' con Mpp/MRd ' + a.usoM.toFixed(2)}`);
}
/* GT2-20 */
{
  const { CELOSIAS } = await mod('src/js/core/catalogos.js');
  const { pandeoCelosia } = await mod('src/js/core/celosia.js');
  const cel = CELOSIAS.find(c => /P500/.test(c.nom));
  const p = pandeoCelosia(cel, 1.5, 275 / 1.05, 275, 50);
  ok(p && p.aplicable === false && 50 <= p.NbRdEf, 'GT2-20', `caso de partida: ${cel.nom} de 1,5 m, ${p && p.recuadros.toFixed(1)} recuadros, N 50 ≤ ${p && p.NbRdEf.toFixed(0)} kN`);
  ok(typeof F.cumplePandeo === 'function' && !F.cumplePandeo(50, p), 'GT2-20', 'fuera del método: no se da por cumplida');
  /* los datos de catálogo no se penalizan: la misma celosía larga sí puede cumplir */
  const q = pandeoCelosia(cel, 6, 275 / 1.05, 275, 50);
  ok(q && q.aplicable && (!F.cumplePandeo || F.cumplePandeo(50, q) === (50 <= q.NbRdEf * 1.001 && !(q.usoM >= 1))), 'GT2-20', 'a 6 m, dentro del método, el criterio de siempre');
}
/* GT2-24 */
{
  const C = calcularCodales(Rde(50), { luz: 4, sep: 8, perfil: null, fy: 275, sepMax: 6, lambdaMax: 150 });
  const n = C.niveles[0];
  console.log('   separación impuesta 8 m, máxima 6 m →', n.nula ? 'nula' : n.perfil.nom + ' cada ' + n.sep + ' m, cumple ' + n.cumple);
  ok(!n.nula && n.sep === 8, 'GT2-24', 'se verifica con los 8 m impuestos');
  ok(!n.cumple && !C.cumple && C.avisos.some(a => /máxima admitida/.test(a)), 'GT2-24', 'y no cumple, con aviso');
}
fin('GT2-20, GT2-21 y GT2-24');
