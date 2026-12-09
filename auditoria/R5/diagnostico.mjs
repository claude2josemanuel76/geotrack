/* Diagnóstico previo: cuántos círculos agotan las 40/50 iteraciones sin converger en
   la búsqueda de los ejemplos (se copia el bucle tal cual y se cuenta). */
import { cargarFabrica } from '../../test/catalogos-prueba.mjs';
cargarFabrica();
const { modeloPorDefecto } = await import('../../src/js/core/proyecto.js');
const C = await import('../../src/js/core/calculo.js');
const m = modeloPorDefecto(); const R = C.calcular(m);
let n = 0, nc = 0, peorRes = 0;
const H = Math.max(R.inp.H, 1), toe = R.inp.H + R.D;
for (let ix = -9; ix <= 9; ix++) for (let iy = 1; iy <= 13; iy++) for (let ir = 0; ir < 7; ir++) {
  const xc = ix * H / 4, yc = iy * H / 5, Rr = Math.sqrt(xc*xc + (yc+toe)*(yc+toe)) * (1 + 0.05*ir) + 0.05;
  const a = C.bishopFS(R.inp, R.estratos, R.gob.P, xc, yc, Rr, 40);
  if (!a) continue; n++;
  const b = C.bishopFS(R.inp, R.estratos, R.gob.P, xc, yc, Rr, 40, { tol: 1e-10, maxIt: 5000 });
  if (b && Math.abs(a.FS - b.FS) > 1e-3) { nc++; peorRes = Math.max(peorRes, Math.abs(a.FS - b.FS)); }
}
console.log('círculos', n, '· con FS a más de 1e-3 del convergido', nc, '· peor diferencia', peorRes.toFixed(4));
