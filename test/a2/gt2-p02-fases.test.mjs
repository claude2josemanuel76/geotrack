/* Paquete 02 · pantallas con varias situaciones (CP y LP)
   GT2-45 una situación sin solución no puede dar dictamen favorable
   GT2-07 la solución adoptada se comprueba (M, V y equilibrio) en todas las situaciones
   GT2-10 la hinca adoptada no es menor que la que pide cualquier situación (no se suman M y D)
   GT2-14 la estabilidad global se evalúa en todas las situaciones y se queda la menor */
import { mod, ok, fin } from './_comun.mjs';
const P = await mod('src/js/core/proyecto.js'), C = await mod('src/js/core/calculo.js');
const { comprobarLey, vRdTablestaca } = await mod('src/js/core/cortante.js');
const m0 = P.modeloPorDefecto();
const caso = ({ H, cu, phi, ap, capa }) => {
  const m = P.modeloPorDefecto(); m.geom.H = H; m.geom.apoyos = ap ? [{ z: 0.5, tipo: 'codal', k: 1e6 }] : [];
  const arc = { ...m0.estratos[0], n: 'Arcilla', e: capa ? H + 1 : 30, g: 19, gs: 20, phi, c: 5, cu, dr: 'coh', N: 8 };
  m.estratos = capa ? [arc, { ...m0.estratos[0], e: 30 }] : [arc];
  return C.calcular(m);
};
/* GT2-45 */
for (const c of [{ H: 2, cu: 25, phi: 22, ap: 0, capa: 0 }, { H: 2, cu: 25, phi: 26, ap: 1, capa: 0 }]) {
  const R = caso(c), sin = R.A.filter(a => !a.ok).map(a => a.fase);
  ok(sin.length && !R.dic.todo, 'GT2-45', JSON.stringify(c) + ': fase ' + sin.join(',') + ' sin solución → dictamen no favorable (todo = ' + R.dic.todo + ')');
  ok(R.dic.R.some(l => !l.ok && /situaci/i.test(l.c) && /CP/.test(l.v)), 'GT2-45', 'el dictamen nombra la situación sin solución');
}
/* GT2-07: CP con más cortante que LP (la que gobierna el momento) */
for (const c of [{ H: 3, cu: 150, phi: 30, ap: 0, capa: 0 }, { H: 3, cu: 150, phi: 30, ap: 0, capa: 1 }]) {
  const R = caso(c), t = R.gob.tab.perfil, cap = R.gob.tab.cap;
  const VT = vRdTablestaca(t, R.inp.fyT, R.inp.fyT / R.inp.gM);
  const todas = R.A.filter(a => a.ok).map(a => ({ f: a.fase, V: a.tab.E.Vmax, okV: comprobarLey(a.tab.E, VT.VRd, cap.M, 1, VT.fAlma || 1).cumple, okM: cap.M >= a.tab.E.Mmax }));
  const linea = R.dic.R.find(l => /situaci/i.test(l.c));
  ok(!!linea, 'GT2-07', JSON.stringify(c) + ': hay comprobación de todas las situaciones');
  ok(R.dic.todo === todas.every(x => x.okV && x.okM) || !R.dic.todo, 'GT2-07', 'el dictamen no es favorable si alguna situación no pasa (' + todas.map(x => x.f + (x.okV && x.okM ? ' ok' : ' NO')).join(', ') + ')');
  ok(linea && todas.every(x => linea.v.includes(x.f)), 'GT2-07', 'la línea recoge CP y LP');
}
/* GT2-10: la hinca adoptada cubre todas las situaciones */
let n10 = 0, mal10 = 0;
for (const H of [3, 5]) for (const cu of [60, 150]) for (const ap of [0, 1]) {
  const R = caso({ H, cu, phi: 26, ap, capa: 1 }); const okA = R.A.filter(a => a.ok); if (okA.length < 2) continue; n10++;
  if (R.D < Math.max(...okA.map(a => a.tab.D)) - 0.005) mal10++;
}
ok(n10 > 0 && mal10 === 0, 'GT2-10', `hinca adoptada ≥ la de cada situación (${n10} casos, ${mal10} cortos)`);
/* GT2-14 */
{ const R = caso({ H: 4, cu: 40, phi: 26, ap: 1, capa: 0 }); const g = R.glob;
  ok(g && Array.isArray(g.porFase) && g.porFase.length === R.A.length, 'GT2-14', 'global evaluada en ' + (g && g.porFase ? g.porFase.length : 1) + ' de ' + R.A.length + ' situaciones');
  if (g && g.porFase) ok(Math.abs(g.crit.FS - Math.min(...g.porFase.filter(x => x.g).map(x => x.g.crit.FS))) < 1e-9, 'GT2-14', 'se conserva el menor FS'); }
fin('Paquete 02 · fases');
