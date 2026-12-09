/* Auditoría · GT-03 · Momentos negativos en el alzado del muro.
   Un momento variable en coronación que tracciona la cara vista (Mc < 0) tiene que
   armar esa cara: su capacidad, con su canto útil, no puede quedar por debajo de la
   demanda de cálculo en ninguna sección. Demanda negativa de referencia, calculada
   aquí aparte: 1,0·MG (empuje permanente, favorable) + γQ·(Hc·s + Mc), sin la
   sobrecarga del trasdós, que es favorable y puede faltar. */
import { cargarFabrica } from './catalogos-prueba.mjs';
cargarFabrica();
import { modeloPorDefecto } from '../src/js/core/muro/modelo.js';
import { calcularMuro } from '../src/js/core/muro/calculo.js';
import { esfuerzosAlzado } from '../src/js/core/muro/armado.js';
import { espesorAlzado } from '../src/js/core/muro/modelo.js';
import { momentoUltimo } from '../src/js/core/muro/seccion.js';

let total = 0, fallos = 0;
const ok = (c, msg) => { total++; if (!c) { fallos++; console.log('  FALLO:', msg); } };

for (const Mc of [0, -50, -100, -200]) {
  const m = modeloPorDefecto();
  m.cargas.Mc = Mc;
  const R = calcularMuro(m);
  const A = R.arm && R.arm.alzado;
  if (!A || !A.frente) { ok(Mc !== 0 && R.ok === false, `Mc = ${Mc}: sin armado, el muro no puede darse por bueno`); continue; }
  const ctx = R.V.ctx, mat = ctx.mat, G = R.G, EX = R.EX;
  const fases = [...new Set(['LP', ...(m.estratos.some(e => e.dr === 'coh') ? ['CP'] : [])])];
  /* demanda negativa de referencia, sección a sección */
  let peor = { r: Infinity };
  const Hc = +m.cargas.Hc || 0;
  for (const f of fases) {
    const E = esfuerzosAlzado(ctx, f);
    E.s.forEach((s, i) => {
      const Mneg = Math.min(0, 1.0 * E.MG[i] + EX.gQ * (Hc * s + Mc));
      if (Mneg >= 0) return;
      const t = espesorAlzado(G, s) * 1000;
      const phiH = (A.horiz || { phi: 12 }).phi;
      const d = t - mat.rec - phiH - A.frente.phi / 2;
      const Mu = momentoUltimo(A.frente.As, d, mat.H, mat.A);
      const r = Mu / -Mneg;
      if (r < peor.r) peor = { r, s, Mneg, Mu };
    });
  }
  const cumpleDicho = R.okAlzado;
  if (peor.r === Infinity) ok(true, '');
  else ok(peor.r >= 0.999 || !cumpleDicho,
    `Mc = ${Mc}: la cara vista (${A.frente.phi}/${A.frente.s}) resiste ${peor.Mu.toFixed(1)} kN·m/m a s = ${peor.s.toFixed(2)} m `
    + `frente a ${(-peor.Mneg).toFixed(1)} y el alzado se da por bueno`);
  /* y la comprobación tiene que verse en la lista */
  if (peor.r !== Infinity) ok(R.comp.some(x => /cara vista/i.test(x.c)), `Mc = ${Mc}: falta la comprobación de la cara vista`);
  console.log(`Mc = ${Mc}: cara vista ${A.frente.phi}/${A.frente.s} · ${peor.r === Infinity ? 'sin momento negativo'
    : 'Mu/Md = ' + peor.r.toFixed(2) + ' en s = ' + peor.s.toFixed(2) + ' m'} · alzado ${cumpleDicho ? 'cumple' : 'no cumple'}`);
}

/* control: con Mc = 0 el armado de siempre no cambia de cara principal */
{
  const R = calcularMuro(modeloPorDefecto());
  ok(R.ok && !R.comp.some(x => /cara vista/i.test(x.c) && !x.ok), 'el muro por defecto sigue cumpliendo');
}

console.log(`\n${total - fallos}/${total} comprobaciones correctas`);
if (fallos) process.exit(1);
