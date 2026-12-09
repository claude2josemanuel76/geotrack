/* Auditoría · GT-07 · Contacto de la losa con despegue.
   Losa 8 × 4 m con 400 kN a 20, 10, 5 y 1 cm del borde: la reacción del terreno tiene
   que equilibrar la carga (1 %) y, si la iteración del contacto no converge o el
   equilibrio no cierra, la losa no se puede dar por buena: lo tiene que decir una
   comprobación, no solo un aviso. */
import { cargarFabrica } from './catalogos-prueba.mjs';
cargarFabrica();
import { modeloPorDefecto } from '../src/js/core/losa/modelo.js';
import { calcularLosa } from '../src/js/core/losa/calculo.js';

let total = 0, fallos = 0;
const ok = (c, msg) => { total++; if (!c) { fallos++; console.log('  FALLO:', msg); } };

const losa = d => {
  const m = modeloPorDefecto();
  m.geom = { ...m.geom, forma: 'rect', Lx: 8, Ly: 4, h: 0.5, malla: 0.4 };
  m.cargas = { pilares: [{ x: d, y: 2, bx: 0.3, by: 0.3, G: 400, Q: 0 }], lineas: [], zonas: [], uniforme: { G: 0, Q: 0 } };
  m.material.peso = 0;                 // sin peso propio: la reacción es la de la carga
  return m;
};

for (const d of [0.20, 0.10, 0.05, 0.01]) {
  const R = calcularLosa(losa(d));
  const Cc = R.C && R.C.CAR && R.C.CAR.sol;
  if (!Cc) { ok(false, `d = ${d}: sin solución`); continue; }
  const err = Math.abs(Cc.reaccion - Cc.carga) / Math.max(Cc.carga, 1e-9);
  const linea = (R.comp || []).find(x => /contacto|equilibrio del terreno/i.test(x.c));
  ok(!!linea, `d = ${d}: falta la comprobación del contacto con el terreno`);
  /* lo que se exige: o equilibra y convergió, o la comprobación no cumple */
  const bien = Cc.convergido && err <= 0.01;
  ok(bien ? (linea && linea.ok) : (linea && !linea.ok), `d = ${d}: convergido ${Cc.convergido}, error ${(100 * err).toFixed(2)} % y la comprobación ${linea ? (linea.ok ? 'cumple' : 'no cumple') : 'no está'}`);
  ok(Math.abs(Cc.carga - 400) < 0.5, `d = ${d}: la carga del pilar tiene que entrar entera (400 kN) y entra ${Cc.carga.toFixed(1)}`);
  ok(typeof Cc.errorEquilibrio === 'number', `d = ${d}: el cálculo tiene que dar su error de equilibrio`);
  console.log(`d = ${d} m → carga ${Cc.carga.toFixed(1)} · reacción ${Cc.reaccion.toFixed(1)} kN · error ${(100 * err).toFixed(3)} % · `
    + `iteraciones ${Cc.iter} · convergido ${Cc.convergido} · despegue ${(100 * Cc.despegue).toFixed(1)} % · ${linea ? linea.v : '—'}`);
}

/* forzado: si la iteración se corta, la comprobación no cumple */
{
  const m = losa(0.05);
  m.subsuelo.maxIter = 1;
  const R = calcularLosa(m);
  const linea = (R.comp || []).find(x => /contacto|equilibrio del terreno/i.test(x.c));
  ok(R.C.CAR.sol.convergido === false && linea && !linea.ok && !R.ok, 'con una sola iteración el contacto no converge y la losa no cumple');
}

console.log(`\n${total - fallos}/${total} comprobaciones correctas`);
if (fallos) process.exit(1);
