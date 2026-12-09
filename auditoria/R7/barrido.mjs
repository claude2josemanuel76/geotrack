/* Barrido: ¿algún Winkler no convergido o no fiable termina en «cumple»? */
import { cargarFabrica } from '../../test/catalogos-prueba.mjs';
cargarFabrica();
const P = await import('../../src/js/core/proyecto.js');
const C = await import('../../src/js/core/calculo.js');
let n = 0, malos = 0;
for (const H of [3, 5, 7]) for (const za of [0.5, 1.5]) for (const el of ['tablestaca', 'carril']) for (const ver of [null, 0.1, 0.5, 1, 2, 3]) {
  const m = P.modeloPorDefecto(); m.geom.H = H; m.geom.apoyos = [{ z: za, tipo: 'codal', k: 1e6 }];
  m.acero.elemento = el;
  if (ver != null) m.verif = { activa: true, L: H + ver, s: el === 'carril' ? 1 : null };
  let R; try { R = C.calcular(m, { rapido: true }); } catch (e) { console.log('ERR', H, za, el, ver, e.message); continue; }
  n++;
  const ws = { tabE: R.gob.tab && R.gob.tab.E, desp: R.desp, despC: R.despC, mjE: R.mejorCarril && R.mejorCarril.E };
  const mal = Object.entries(ws).filter(([k, w]) => w && w.conv !== undefined && (!w.conv || w.fiable === false));
  if (mal.length && R.dic.todo) { malos++; console.log(`H ${H} za ${za} ${el} D ${ver ?? 'auto'} → cumple con`, mal.map(([k, w]) => `${k}(conv ${w.conv}, fiable ${w.fiable}, plast ${w.plast?.toFixed(2)})`).join(' ')); }
}
console.log('casos', n, '· «cumple» con algún Winkler no fiable:', malos);
