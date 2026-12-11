/* M2-08 · Altura libre máxima con la tablestaca elegida: usa los mismos predicados resistentes del
   cálculo (momento y cortante con interacción, comprobarLey) y dice qué la limita y qué no se ha
   comprobado (estabilidad global, sifonamiento, fondo). Caso gobernado por cortante: la misma
   pantalla con un alma ficticia de Vb,Rd = 40 kN/m. */
import { mod, ok, fin } from './_comun.mjs';
const P = await mod('src/js/core/proyecto.js');
const C = await mod('src/js/core/calculo.js');
const ID = 'M2-08';
const m = P.modeloPorDefecto(); m.geom.H = 3;
const R = C.calcular(m);
const hayCoh = R.estratos.some(s => s.dr === 'coh' && s.cu > 0);
const Mcap = R.gob.tab.cap.M;
const soloM = C.alturaMax(R.inp, R.estratos, Mcap, hayCoh, R.EIt);
ok(typeof C.alturaMaxima === 'function', ID, 'hay altura máxima con los predicados resistentes');
if (typeof C.alturaMaxima === 'function') {
  const conV = C.alturaMaxima(R.inp, R.estratos, Mcap, hayCoh, R.EIt, { VRd: 40, fAlma: 1 });
  const info = R.gob.tab.HmaxInfo;
  console.log(`   ${R.gob.tab.perfil.nom}: solo momento ${soloM} m · con Vb,Rd 40 kN/m ${conV && conV.H} m (${conV && conV.gobierna}) · en el cálculo ${info && info.H} m (${info && info.gobierna})`);
  ok(conV && conV.gobierna === 'cortante' && conV.H < soloM, ID, 'con un alma débil la limita el cortante y es menor');
  ok(info && info.H === R.gob.tab.Hmax && info.gobierna, ID, 'el cálculo guarda la altura y qué la limita');
  ok(info && /sin estabilidad global, sifonamiento ni fondo/.test(info.alcance), ID, 'dice lo que no está comprobado');
  ok(soloM === C.alturaMax(R.inp, R.estratos, Mcap, hayCoh, R.EIt, null), ID, 'sin cortante, lo de antes');
}
fin(ID);
