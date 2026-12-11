/* GT2-22 y GT2-23 · Un nivel de codales o de viga de atado sin solución no se descarta:
   el dictamen no es favorable, nombra el nivel y la nota lo mantiene. */
import { mod, ok, fin } from './_comun.mjs';
const P = await mod('src/js/core/proyecto.js'), C = await mod('src/js/core/calculo.js');
const caso = luz => { const m = P.modeloPorDefecto(); m.geom.H = 8;
  m.geom.apoyos = [{ z: 0.5, tipo: 'codal', k: 1e6 }, { z: 6, tipo: 'codal', k: 1e6 }];
  m.codal = { ...(m.codal || {}), luz }; return C.calcular(m, { rapido: true }); };
{ const R = caso(12); const nv = R.codales.niveles, at = R.atado.niveles;
  ok(nv.every(x => x.nula), 'GT2-22', 'luz 12 m: ningún codal posible (caso de partida)');
  ok(!R.dic.todo, 'GT2-22', 'codales sin solución → dictamen no favorable (todo = ' + R.dic.todo + ')');
  ok(R.dic.R.filter(l => /codal del nivel/.test(l.c) && !l.ok).length === 2, 'GT2-22', 'los dos niveles salen en el dictamen como No cumple');
  ok(!R.codales.cumple, 'GT2-22', 'codales.cumple falso');
  ok(at.every(x => x.nula) && !R.atado.cumple, 'GT2-23', 'vigas de atado sin separación: atado.cumple falso');
  ok(R.dic.R.filter(l => /Viga de atado del nivel/.test(l.c) && !l.ok).length === 2, 'GT2-23', 'los dos niveles de atado salen como No cumple'); }
{ const R = caso(11);
  ok(R.codales.niveles.every(x => !x.nula) && R.dic.R.filter(l => /codal del nivel/.test(l.c)).length === 2, 'GT2-22', 'luz 11 m: los dos niveles dimensionados, como antes'); }
fin('GT2-22/23');
