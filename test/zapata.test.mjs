/* Pruebas del módulo de zapatas. Ejecutar con: npm test
   Cada número se comprueba contra un cálculo a mano o una solución cerrada. */
import { cargarFabrica } from './catalogos-prueba.mjs';
cargarFabrica();
import { contacto, hundimientoZapata, asientoZapata, resultante, calcularZapata, geometriaZapata,
         exigenciasZapata, armarZapata } from '../src/js/core/zapata/calculo.js';
import { modeloPorDefecto, migrar, validar, ESQUEMA } from '../src/js/core/zapata/modelo.js';
import { tensionEsquina } from '../src/js/core/losa/subsuelo.js';
import { tensionesBase } from '../src/js/core/muro/estabilidad.js';

let fallos = 0, total = 0;
const ok = (cond, msg) => { total++; if (!cond) { fallos++; console.log('  FALLO:', msg); } };
const cerca = (a, b, t) => Math.abs(a - b) <= t;
const rel = (a, b) => Math.abs(a - b) / Math.abs(b);
const rad = g => g * Math.PI / 180;

console.log('HINCA Suite · zapatas\n');

/* 1 · tensiones de contacto: dentro del núcleo, la fórmula de la flexión compuesta;
   fuera, el equilibrio (resultante y momentos) con la parte comprimida */
{
  const T = contacto(1000, 0.1, 0.05, 2, 3);
  const smax = 1000 / 6 * (1 + 6 * 0.1 / 2 + 6 * 0.05 / 3);
  ok(cerca(T.smax, smax, 1e-6) && T.contacto === 1, `núcleo: σmáx ${T.smax.toFixed(2)} frente a ${smax.toFixed(2)} kPa`);
  const C = contacto(1000, 0.45, 0.30, 2, 3);
  let N = 0, Mx = 0, My = 0;
  const n = 200;
  for (let i = 0; i < n; i++) for (let j = 0; j < n; j++) {
    const x = -1 + (i + 0.5) * 2 / n, y = -1.5 + (j + 0.5) * 3 / n, q = C.sigma(x, y) * (2 / n) * (3 / n);
    N += q; Mx += q * x; My += q * y;
  }
  ok(rel(N, 1000) < 0.01 && rel(Mx, 450) < 0.015 && rel(My, 300) < 0.015 && C.contacto < 1,
     `despegue: N ${N.toFixed(1)}, Mx ${Mx.toFixed(1)}, My ${My.toFixed(1)} con ${(100 * C.contacto).toFixed(0)} % en contacto`);
  /* corrida: igual que el trapecio y el triángulo del módulo de muros */
  const c1 = contacto(300, 0.6, 0, 2.4, 1, true), t1 = tensionesBase(300, 0.6, 2.4);
  ok(cerca(c1.smax, t1.smax, 1e-9), `corrida con despegue: σmáx ${c1.smax.toFixed(2)} = ${t1.smax.toFixed(2)} kPa`);
  console.log('1 contacto → núcleo', T.smax.toFixed(1), '· despegue', C.smax.toFixed(1), 'kPa');
}

/* 2 · hundimiento con drenaje, zapata cuadrada en arena (φ 30°, c 0, γ 18) a 1 m, sin
   horizontales: qh = q0·Nq·sq + ½·B·γ·Nγ·sγ con sq = 1 + 1,5·tg φ y sγ = 0,7 */
{
  const est = [{ n: 'Arena', dr: 'gran', e: 30, g: 18, gs: 20, phi: 30, c: 0, cu: 0 }];
  const h = hundimientoZapata({ estratos: est, nf: 50, D: 1, B: 2, L: 2, V: 1000 });
  const f = rad(30), Nq = Math.exp(Math.PI * Math.tan(f)) * Math.tan(Math.PI / 4 + f / 2) ** 2, Ng = 1.5 * (Nq - 1) * Math.tan(f);
  const qh = 18 * Nq * (1 + 1.5 * Math.tan(f)) + 0.5 * 2 * 18 * Ng * 0.7;
  ok(rel(h.qh, qh) < 1e-9, `arena: qh ${h.qh.toFixed(1)} frente a ${qh.toFixed(1)} kPa (Nq ${Nq.toFixed(2)}, Nγ ${Ng.toFixed(2)})`);
  /* con H = 0,2·V en la dirección de B: iq = (1 − 0,7·0,2)³, iγ = 0,8³ */
  const hi = hundimientoZapata({ estratos: est, nf: 50, D: 1, B: 2, L: 2, V: 1000, HB: 200 });
  const qhi = 18 * Nq * (1 + 1.5 * Math.tan(f)) * 0.86 ** 3 + 0.5 * 2 * 18 * Ng * 0.7 * 0.8 ** 3;
  ok(rel(hi.qh, qhi) < 1e-9, `con inclinación: qh ${hi.qh.toFixed(1)} frente a ${qhi.toFixed(1)} kPa`);
  console.log('2 hundimiento → arena', h.qh.toFixed(1), '· inclinada', hi.qh.toFixed(1), 'kPa');
}

/* 3 · hundimiento sin drenaje, rectangular 2 × 4 en arcilla cu 50 a 1,5 m (γ 19):
   qh = 5,14·cu·(1 + 0,2·B/L) + q0 */
{
  const est = [{ n: 'Arcilla', dr: 'coh', e: 30, g: 19, gs: 19, phi: 25, c: 5, cu: 50 }];
  const h = hundimientoZapata({ estratos: est, nf: 50, D: 1.5, B: 2, L: 4, V: 800 });
  const cp = h.casos.find(k => k.fase === 'CP');
  const qh = (2 + Math.PI) * 50 * 1.1 + 1.5 * 19;
  ok(cp && rel(cp.qh, qh) < 1e-9, `arcilla: qh ${cp && cp.qh.toFixed(1)} frente a ${qh.toFixed(1)} kPa`);
  ok(h.fase === 'CP', 'en la arcilla manda el corto plazo');
  console.log('3 sin drenaje → qh', cp.qh.toFixed(1), 'kPa');
}

/* 4 · asiento de una carga uniforme en terreno homogéneo: el centro, contra la integral de
   la tensión de Holl bajo la esquina de los cuatro cuartos, con el módulo edométrico */
{
  const est = [{ n: 'Arena', dr: 'gran', e: 50, g: 18, gs: 20, phi: 32, c: 0, cu: 0, E: 20, nu: 0.3 }];
  const q = 200 + 18 * 1;                            // presión total; la neta es 200
  const A = asientoZapata({ estratos: est, nf: 50, D: 1, B: 2, L: 2, corrida: false, sigma: () => q, smed: q, m: 0.2 });
  const Eoed = 20000 * 0.7 / (1.3 * 0.4);
  let s = 0;
  const nz = 4000, dz = A.H / nz;
  for (let k = 0; k < nz; k++) s += 4 * tensionEsquina(200, 1, 1, (k + 0.5) * dz) / Eoed * dz;
  ok(rel(A.sCentro, s) < 0.01, `asiento en el centro ${(A.sCentro * 1000).toFixed(2)} frente a ${(s * 1000).toFixed(2)} mm (H ${A.H.toFixed(2)} m)`);
  ok(A.sChar < A.sCentro && A.puntos.find(p => p.nombre === 'borde x+').s < A.sChar, 'el centro asienta más que el punto característico y que los bordes');
  console.log('4 asiento → centro', (A.sCentro * 1000).toFixed(2), 'mm');
}

/* 5 · armado de una zapata rígida centrada: Td = R1d·(x1 − 0,25·a)/(0,85·d), con R1d = Nd/2
   y x1 = B/4; As = Td/400 MPa */
{
  const m = modeloPorDefecto();
  Object.assign(m.geom, { modo: 'manual', B: 2, L: 2, h: 0.6, D: 1, cx: 0.4, cy: 0.4 });
  m.cargas.casos = [{ n: 'P', NG: 800, NQ: 0, MxG: 0, MxQ: 0, MyG: 0, MyQ: 0, HxG: 0, HxQ: 0, HyG: 0, HyQ: 0 }];
  const EX = exigenciasZapata(m.normativa), dims = geometriaZapata(m.geom);
  const a = armarZapata(m, dims, EX);
  const Nd = 1.35 * 800, d = 0.6 - 0.05 - 0.008;
  const Td = Nd / 2 * (0.5 - 0.1) / (0.85 * d);
  ok(a.rigida && rel(a.X.Td, Td) < 0.01, `tirante ${a.X.Td.toFixed(1)} frente a ${Td.toFixed(1)} kN`);
  ok(a.barrasX.As >= a.X.As - 1e-6 && a.barrasX.s === a.barrasY.s, `armadura ${a.barrasX.phi}/${a.barrasX.s} igual separación en x e y`);
  console.log('5 armado → Td', a.X.Td.toFixed(1), 'kN ·', `Ø${a.barrasX.phi} c/${a.barrasX.s}`);
}

/* 6 · resultante en la base: el cortante da un momento H·h y los pesos se suman */
{
  const r = resultante({ NG: 500, NQ: 100, MxG: 10, MxQ: 0, HxG: 0, HxQ: 20 }, { B: 2, L: 2, h: 0.5, corrida: false }, 1, 1, true, { W: 80, U: 0 });
  ok(cerca(r.N, 680, 1e-9) && cerca(r.Mx, 10 + 20 * 0.5, 1e-9) && cerca(r.ex, 20 / 680, 1e-12), `N ${r.N} · Mx ${r.Mx} · ex ${r.ex.toFixed(4)}`);
  console.log('6 resultante → N', r.N, 'Mx', r.Mx);
}

/* 7 · cálculo completo y dimensionado automático */
{
  const m = modeloPorDefecto();
  ok(validar(m).length === 0, 'el proyecto por defecto es válido: ' + validar(m).join(' / '));
  const R = calcularZapata(m);
  const mult5 = x => Math.abs(x * 20 - Math.round(x * 20)) < 1e-6;
  ok(R.ok && R.dimsAuto.ok, 'el dimensionado automático encuentra una zapata que lo cumple todo');
  ok(['B', 'L', 'h'].every(k => mult5(R.geom[k])), 'dimensiones en múltiplos de 5 cm: ' + JSON.stringify(R.dimsAuto.geom));
  const alt = R.dimsAuto.alternativas;
  ok(alt.every(a => a.coste >= alt[R.dimsAuto.elegida].coste - 1e-9), 'el canto elegido es el más económico de los probados');
  /* con 5 cm menos de ancho ya no cumple algo del terreno o del asiento */
  const menos = calcularZapata({ ...m, geom: { ...m.geom, modo: 'manual', B: R.geom.B - 0.05, L: R.geom.L - 0.05, h: R.geom.h, D: R.geom.D } });
  ok(!menos.okTerreno || !menos.okAsiento, 'con 5 cm menos de ancho deja de cumplir: es el mínimo');
  ok(R.ficha && R.ficha.sadm > 0 && R.ficha.estratos.length === m.estratos.length && R.ficha.balasto > 0,
     `ficha: σadm ${R.ficha.sadm} kPa · balasto ${R.ficha.balasto} kN/m³`);
  /* corrida */
  const c = modeloPorDefecto();
  c.geom.tipo = 'corrida'; c.geom.cx = 0.30;
  c.cargas.casos = [{ n: 'Muro', NG: 150, NQ: 50, MxG: 0, MxQ: 5, MyG: 0, MyQ: 0, HxG: 0, HxQ: 5, HyG: 0, HyQ: 0 }];
  const Rc = calcularZapata(c);
  ok(Rc.ok && Rc.dims.corrida && Rc.dims.L === 1, `corrida: B ${Rc.geom.B} m · h ${Rc.geom.h} m`);
  console.log('7 completo → aislada', R.geom.B, '×', R.geom.L, 'h', R.geom.h, '· corrida B', Rc.geom.B);
}

/* 8 · deslizamiento con drenaje: R = N·tg(¾·φ′), sin el axil variable */
{
  const m = modeloPorDefecto();
  Object.assign(m.geom, { modo: 'manual', B: 2, L: 2, h: 0.5, D: 1, cx: 0.4, cy: 0.4, gRelleno: 20 });
  m.estratos = [{ n: 'Arena', dr: 'gran', e: 30, g: 18, gs: 20, phi: 32, c: 0, cu: 0 }];
  m.cargas.casos = [{ n: 'P', NG: 400, NQ: 200, MxG: 0, MxQ: 0, MyG: 0, MyQ: 0, HxG: 0, HxQ: 60, HyG: 0, HyQ: 0 }];
  const R = calcularZapata(m);
  const N = 400 + 2 * 2 * 0.5 * 25 + (4 - 0.16) * 0.5 * 20;
  const FS = N * Math.tan(0.75 * rad(32)) / 60;
  ok(rel(R.V.casos[0].desliz.FS, FS) < 1e-9, `FS ${R.V.casos[0].desliz.FS.toFixed(3)} frente a ${FS.toFixed(3)}`);
  console.log('8 deslizamiento → FS', FS.toFixed(3));
}

/* 9 · proyectos */
{
  const mig = migrar({ modulo: 'zapata', geom: { B: 3 }, estratos: modeloPorDefecto().estratos });
  ok(mig.esquema === ESQUEMA && mig.geom.B === 3 && mig.geom.tipo === 'aislada' && mig.normativa.hund === 3,
     'un proyecto incompleto se completa con los valores por defecto');
  const malo = modeloPorDefecto(); malo.geom.modo = 'manual'; malo.geom.B = 0.3;
  ok(validar(malo).some(e => /más ancho/.test(e)), 'el pilar no puede ser más ancho que la zapata');
  console.log('9 proyectos → migración y validación');
}

console.log(`\n${total - fallos}/${total} comprobaciones correctas`);
process.exit(fallos ? 1 : 0);
