/* GT2-18 · hincaHasta: la hinca devuelta no pasa de Dmax y llega, aunque el predicado no
   sea monótono o el redondeo a 5 cm se salga del tope. */
import { mod, ok, fin } from './_comun.mjs';
const C = await mod('src/js/core/calculo.js');
const ID = 'GT2-18';
ok(typeof C.hincaHasta === 'function', ID, 'hincaHasta es comprobable');
if (C.hincaHasta) {
  const R = { D: 2, inp: { H: 4, Dmax: 6.03 }, gob: { P: { n: 100000 } } };
  /* raíz muy cerca del tope: el redondeo a 5 cm (6,05) se pasa */
  let D = C.hincaHasta(R, d => d >= 6.02);
  ok(D != null && D <= 6.03 + 1e-9 && D >= 6.02, ID, `raíz 6,02 y tope 6,03: devuelve ${D} (≤ tope y llega)`);
  /* predicado no monótono: solo llega en una ventana estrecha */
  const win = d => d >= 2.30 && d <= 2.32;
  D = C.hincaHasta(R, win);
  ok(D == null || win(D), ID, `ventana 2,30–2,32: devuelve ${D}, ${D == null ? 'sin solución' : win(D) ? 'que llega' : 'QUE NO LLEGA'}`);
}
fin(ID);
