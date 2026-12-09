/* H = 5 m con codal a 0,5 m: Winkler de servicio que plastifica más del 60 % */
import { cargarFabrica } from '../../test/catalogos-prueba.mjs';
cargarFabrica();
const P = await import('../../src/js/core/proyecto.js');
const C = await import('../../src/js/core/calculo.js');
for (const el of ['tablestaca', 'carril']) {
  const m = P.modeloPorDefecto(); m.geom.H = 5; m.geom.apoyos = [{ z: 0.5, tipo: 'codal', k: 1e6 }]; m.acero.elemento = el;
  const R = C.calcular(m, { rapido: true }); const d = R.despElem || R.desp;
  console.log(el, '· plast servicio', d.plast.toFixed(2), '· fiable', d.fiable, '· todo', R.dic.todo, '· serv', R.dic.serv,
    '·', (R.dic.R.find(x => /Representatividad/.test(x.c)) || {}).v || 'sin línea');
}
