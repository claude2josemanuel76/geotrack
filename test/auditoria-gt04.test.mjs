/* Auditoría · GT-04 · Agua delante del muro.
   El agua de delante empuja la cara vista hacia el trasdós: con el trasdós seco da
   momento negativo y tiene que armar esa cara. Referencia hecha aparte: con 2 m de
   agua sobre una sección, F = γw·h²/2 = 19,62 kN/m y M = γw·h³/6 = 13,08 kN·m/m. */
import { cargarFabrica } from './catalogos-prueba.mjs';
cargarFabrica();
import { modeloPorDefecto, espesorAlzado } from '../src/js/core/muro/modelo.js';
import { calcularMuro } from '../src/js/core/muro/calculo.js';
import { esfuerzosAlzado } from '../src/js/core/muro/armado.js';
import { momentoUltimo } from '../src/js/core/muro/seccion.js';

let total = 0, fallos = 0;
const ok = (c, msg) => { total++; if (!c) { fallos++; console.log('  FALLO:', msg); } };
const GW = 9.81;

const base = () => {
  const m = modeloPorDefecto();
  m.geom.modo = 'manual';
  m.cargas.q = 0;
  return m;
};

/* 1 · el empuje del agua de delante en el alzado, contra la referencia */
{
  const m = base();
  m.agua = { nfT: 50, nfI: 50 };
  const R0 = calcularMuro(m);
  const G = R0.G;
  /* agua delante con su lámina 2 m por encima de la cara superior de la zapata */
  m.agua = { nfT: 50, nfI: G.yF - (G.hz + 2) };
  const R = calcularMuro(m);
  const E = esfuerzosAlzado(R.V.ctx, 'LP');
  const iB = E.s.length - 1;
  ok(E.MW && Math.abs(-E.MW[iB] - GW * 8 / 6) < 0.05, `momento del agua de delante en el arranque: ${E.MW ? (-E.MW[iB]).toFixed(2) : '—'} frente a 13,08 kN·m/m`);
  ok(E.VW && Math.abs(-E.VW[iB] - GW * 4 / 2) < 0.05, `cortante del agua de delante en el arranque: ${E.VW ? (-E.VW[iB]).toFixed(2) : '—'} frente a 19,62 kN/m`);
  console.log('1 agua 2 m delante → M', E.MW ? (-E.MW[iB]).toFixed(2) : '—', 'kN·m/m · V', E.VW ? (-E.VW[iB]).toFixed(2) : '—', 'kN/m');
}

/* 2 · niveles invertidos: delante alto y trasdós seco; la cara vista tiene que resistir */
for (const h of [2, 3]) {
  const m = base();
  const G0 = calcularMuro(m).G;
  m.agua = { nfT: 50, nfI: G0.yF - (G0.hz + h) };
  const R = calcularMuro(m);
  const A = R.arm.alzado, G = R.G, ctx = R.V.ctx, mat = ctx.mat;
  const E = esfuerzosAlzado(ctx, 'LP');
  let peor = Infinity;
  E.s.forEach((s, i) => {
    const hw = Math.max(0, (G.yF - m.agua.nfI) - (G.Htot - s));
    const Mneg = Math.min(0, E.MG[i] - R.EX.gG * GW * hw ** 3 / 6);
    if (Mneg >= 0) return;
    const d = espesorAlzado(G, s) * 1000 - mat.rec - (A.horiz || { phi: 12 }).phi - A.frente.phi / 2;
    peor = Math.min(peor, momentoUltimo(A.frente.As, d, mat.H, mat.A) / -Mneg);
  });
  ok(peor === Infinity || peor >= 0.999 || !R.okAlzado, `agua ${h} m delante: cara vista Mu/Md = ${peor.toFixed(2)} y el alzado cumple`);
  ok(peor === Infinity || R.comp.some(x => /cara vista/i.test(x.c)), `agua ${h} m delante: falta la comprobación de la cara vista`);
  console.log(`2 agua ${h} m delante, trasdós seco → cara vista ${A.frente.phi}/${A.frente.s} · Mu/Md ${peor === Infinity ? '— (sin negativo)' : peor.toFixed(2)}`);
}

/* 3 · control: agua alta detrás y nada delante → la cara principal es el trasdós, como siempre */
{
  const m = base();
  m.agua = { nfT: 1, nfI: 50 };
  const R = calcularMuro(m);
  ok(!R.comp.some(x => /cara vista/i.test(x.c)), 'agua solo detrás: sin momento negativo en la cara vista');
}

console.log(`\n${total - fallos}/${total} comprobaciones correctas`);
if (fallos) process.exit(1);
