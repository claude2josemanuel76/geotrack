/* Pruebas de la metodología «GEO5 · Diseño de muros pantalla» del módulo de hinca.
   Ejecutar con: npm test. Cada número se comprueba contra la tabla de GEO5, un listado
   de GEO5 o una solución cerrada. */
import { cargarFabrica } from './catalogos-prueba.mjs';
cargarFabrica();
import { kpTablaCaquot, psiCaquot, kpCaquot, kacGEO5, presionesGEO5, reaccionesViga, coefZanjaGEO5 } from '../src/js/core/geo5.js';
import { KaCo, calcular, DZ } from '../src/js/core/calculo.js';
import { modeloPorDefecto } from '../src/js/core/proyecto.js';

let fallos = 0, total = 0;
const ok = (cond, msg) => { total++; if (!cond) { fallos++; console.log('  FALLO:', msg); } };
const cerca = (a, b, t) => Math.abs(a - b) <= t;
const rel = (a, b) => Math.abs(a - b) / Math.abs(b);
console.log('HINCA Suite · criterios de GEO5\n');

/* 1 · Caquot-Kérisel: la tabla de GEO5 en sus nodos y ψ */
ok(kpTablaCaquot(30) === 6.42 && cerca(kpTablaCaquot(35), 10.2, 1e-12) && cerca(kpTablaCaquot(25), 4.29, 1e-12), 'Kp de la tabla en φ = 25, 30 y 35°');
ok(kpTablaCaquot(27.5) > 4.29 && kpTablaCaquot(27.5) < 6.42, 'interpolado entre nodos');
ok(cerca(psiCaquot(30, 18), 0.811, 1e-9) && cerca(psiCaquot(30, 0), 0.467, 1e-9) && cerca(psiCaquot(40, 40), 1, 1e-12), 'ψ de la tabla (φ 30°, δ/φ 0,6 y 0; δ = φ)');
ok(cerca(kpCaquot(30, 0), 6.42 * 0.467, 1e-9) && cerca(kpCaquot(30, 0), 3, 0.01), 'con δ = 0, Kp·ψ ≈ Rankine (3,0)');
console.log('1 Caquot-Kérisel → Kp(30°) 6,42 · ψ(30°, 0,6) 0,811 · δ = 0:', kpCaquot(30, 0).toFixed(3));

/* 2 · activa de Coulomb con la Kac de GEO5: el listado de GEO5 de 2016, estrato de φ 15°,
   c 5 kPa, δ 15° a 1,50 m (σz = 30,75 kPa) da 9,15 kPa, y presión nula a 0,61 m */
{
  const L = { phi: 15, c: 5, dd: 1, g: 20.5 };
  const r = presionesGEO5({ L, und: false, svR: 30.75, svE: 0, sigT: 30.75, sigE: 0, dq: 0, g5: { minimo: true, reduc: 1 }, alfa: 0 });
  ok(cerca(r.pa, 9.15, 0.01), `activa a 1,50 m: ${r.pa.toFixed(3)} kPa (GEO5 9,15)`);
  const z0 = 2 * 5 * kacGEO5(15, 15) / (20.5 * KaCo(15, 15));
  ok(cerca(z0, 0.61, 0.005), `presión nula a ${z0.toFixed(3)} m (nodo de GEO5 en 0,61)`);
  const r2 = presionesGEO5({ L, und: false, svR: 10, svE: 0, sigT: 10, sigE: 0, dq: 0, g5: { minimo: true, reduc: 1 }, alfa: 0 });
  ok(cerca(r2.pa, 2, 1e-9), 'arriba manda la presión mínima de dimensionamiento, 0,2·σz');
  console.log('2 Coulomb de GEO5 → 9,15 kPa a 1,50 m · presión nula a', z0.toFixed(3), 'm');
}

/* modelo de una sola arena seca, sin sobrecarga, δ = 0: Ka = 1/3 y Kp·ψ = 6,42·0,467 */
const arena = (H, fs, apoyos = [], pie = 'empotrado') => {
  const m = modeloPorDefecto();
  m.geom.H = H; m.geom.apoyos = apoyos;
  m.estratos = [{ n: 'Arena', dr: 'gran', e: 40, g: 18, gs: 20, phi: 30, c: 0, cu: 0, N: 20, dd: 0, kh: 20000 }];
  m.agua = { nfT: 40, nfI: 40 }; m.cargas.q = 0;
  m.normativa = { ...m.normativa, marco: 'geo5', g5: { fs, reduc: 1, minimo: true, pasiva: 'caquot', pie, glo: 1.5, sif: 2, fon: 2 } };
  return calcular(m);
};

/* 3 · voladizo con FS = 1: el punto de giro de Blum, Ka·(H + d)³ = Kp·d³, y el pie alargado
   lo que pide la contrafuerza C = Pp − Pa con la contrapresión de debajo */
{
  const H = 4, Ka = 1 / 3, Kp = 6.42 * 0.467;
  const d = H / (Math.cbrt(Kp / Ka) - 1);
  const R = arena(H, 1), g = R.gob.tab.geo5;
  ok(cerca(g.zGiro - H, d, 0.03), `punto de giro a ${(g.zGiro - H).toFixed(3)} m bajo el fondo (a mano ${d.toFixed(3)})`);
  const C = 9 * (Kp * d * d - Ka * (H + d) ** 2);
  const c0 = 18 * (Kp * (H + d) - Ka * d);                     // contrapresión en el punto de giro
  ok(rel(g.C, C) < 0.02, `contrafuerza ${g.C.toFixed(1)} kN/m (a mano ${C.toFixed(1)})`);
  ok(g.dx > 0 && g.dx <= C / c0 + 0.03 && g.dx >= 0.8 * C / c0, `pie alargado ${g.dx.toFixed(3)} m (rectángulo con la contrapresión del giro: ${(C / c0).toFixed(3)})`);
  const R15 = arena(H, 1.5);
  ok(R15.D > R.D, 'con FS = 1,5 hace falta más hinca');
  console.log('3 voladizo → giro', (g.zGiro - H).toFixed(3), 'm (Blum', d.toFixed(3) + ') · Δx', g.dx.toFixed(3), 'm · D', R.D.toFixed(2), 'm');
}

/* 4 · anclada con el pie apoyado: momentos nulos respecto del anclaje y la fuerza del anclaje,
   la resultante de la presión neta hasta el pie */
{
  const H = 5, za = 1;
  const R = arena(H, 1.5, [{ z: za, tipo: 'anclaje', k: 2e4 }], 'apoyado');
  const P = R.gob.P, zt = H + R.D;
  let M = 0, F = 0;
  const n = 20000, dz = zt / n;
  for (let i = 0; i < n; i++) {
    const z = (i + 0.5) * dz, k = Math.min(Math.round(z / DZ), P.n - 1);
    const p = P.pa[k] + P.uw[k] - (k >= P.iH ? P.pp[k] : 0);
    M += p * (z - za) * dz; F += p * dz;
  }
  const Fa = R.gob.tab.E.reacciones[0].R;
  ok(Math.abs(M) < 0.01 * Math.abs(F * (zt - za)), `momento respecto del anclaje ${M.toFixed(2)} kN·m/m ≈ 0`);
  ok(rel(Fa, F) < 0.01, `fuerza del anclaje ${Fa.toFixed(2)} = resultante ${F.toFixed(2)} kN/m`);
  console.log('4 pie apoyado → D', R.D.toFixed(2), 'm · anclaje', Fa.toFixed(1), 'kN/m');
}

/* 5 · anclada con el pie empotrado: momento nulo en el punto de carga nula y pie más largo
   que con el soporte libre */
{
  const H = 5;
  const Re = arena(H, 1.5, [{ z: 1, tipo: 'anclaje', k: 2e4 }], 'empotrado');
  const Ra = arena(H, 1.5, [{ z: 1, tipo: 'anclaje', k: 2e4 }], 'apoyado');
  const g = Re.gob.tab.geo5, E = Re.gob.tab.E;
  const zu = H + g.u;
  const j = E.zs.findIndex(z => z >= zu);
  const Mu = E.Ms[j - 1] + (E.Ms[j] - E.Ms[j - 1]) * (zu - E.zs[j - 1]) / (E.zs[j] - E.zs[j - 1]);
  ok(Math.abs(Mu) < 0.005 * E.Mmax, `momento en el punto de carga nula ${Mu.toFixed(3)} frente a Mmax ${E.Mmax.toFixed(1)}`);
  ok(Re.D > Ra.D && g.x > 0 && g.dx > 0, `pie empotrado ${Re.D.toFixed(2)} m > apoyado ${Ra.D.toFixed(2)} m`);
  console.log('5 pie empotrado → u', g.u.toFixed(2), 'x', g.x.toFixed(2), 'Δx', g.dx.toFixed(2), '· D', Re.D.toFixed(2), 'frente a', Ra.D.toFixed(2));
}

/* 6 · viga continua: dos vanos iguales con carga uniforme, reacción central 5/4·q·l */
{
  const r = reaccionesViga(() => 10, 8, [0, 4, 8]);
  ok(cerca(r[1], 1.25 * 10 * 4, 0.01) && cerca(r[0], 0.375 * 10 * 4, 0.01), `reacciones ${r.map(x => x.toFixed(2)).join(' · ')} (15 · 50 · 15)`);
  console.log('6 viga continua → reacciones', r.map(x => x.toFixed(1)).join(' · '));
}

/* 7 · el CTE no cambia: con su marco se calcula como siempre */
{
  const m = modeloPorDefecto();
  const R = calcular(m);
  /* 114,19 hasta la Auditoría VI; 114,01 con la integración exacta (GT4-01, GT4-02) */
  ok(cerca(R.gob.tab.E.Mmax, 114.01, 0.05) && !R.gob.tab.geo5, 'el resultado del CTE sigue en 114,01 kN·m/m');
}

/* 8 · los listados de GEO5 5.2020 del usuario (27-10-2026), con δ = 0 y reducción 0,60:
   la pasiva de la grava (φ 38,5°) a 0,50 m bajo el fondo es 28,16 kPa, la tabla de Kp se
   interpola linealmente; la presión mínima de la arcilla arenosa (φ 24,5°, c 14) bajo 1,40 m
   de relleno con q = 10 es 0,2·28 = 5,60 kPa, sin la sobrecarga */
{
  const g5 = { minimo: true, reduc: 0.6 };
  const grava = presionesGEO5({ L: { phi: 38.5, c: 0, dd: 0 }, und: false, svR: 0, svE: 10.5, sigT: 0, sigE: 10.5, dq: 0, g5, alfa: 0 });
  ok(cerca(grava.pp, 28.16, 0.02), `pasiva de la grava ${grava.pp.toFixed(2)} kPa (GEO5 28,16)`);
  ok(cerca(kpCaquot(19, 0), 1.985, 0.003), `Kp·ψ con φ 19° y δ = 0: ${kpCaquot(19, 0).toFixed(3)} (del listado, 1,985)`);
  const arcilla = presionesGEO5({ L: { phi: 24.5, c: 14, dd: 0 }, und: false, svR: 38, svE: 0, sigT: 38, sigE: 0, dq: 0, q: 10, g5, alfa: 0 });
  ok(cerca(arcilla.pa, 5.60, 0.005), `presión mínima ${arcilla.pa.toFixed(2)} kPa (GEO5 5,60, sin la sobrecarga)`);
  /* pie articulado con un puntal en el fondo: la reacción del pie no se anula y GEO5 deja
     el pie 0,10 m por debajo del punto de carga nula, con su reacción */
  const m = modeloPorDefecto();
  m.geom.H = 4; m.geom.apoyos = [{ z: 4, tipo: 'puntal', k: 1e6 }]; m.cargas.q = 10; m.agua = { nfT: 50, nfI: 50 };
  m.estratos = [{ n: 'Relleno', dr: 'gran', e: 2.5, g: 20, gs: 20, phi: 35.5, c: 0, cu: 0, N: 15, dd: 0, kh: 15000 },
                { n: 'Arena arcillosa', dr: 'gran', e: 40, g: 18.5, gs: 18.5, phi: 27, c: 8, cu: 0, N: 15, dd: 0, kh: 15000 }];
  m.normativa = { ...m.normativa, marco: 'geo5', g5: { ...m.normativa.g5, fs: 1, reduc: 0.6, minimo: true, pie: 'apoyado' } };
  const R = calcular(m), g = R.gob && R.gob.tab.geo5;
  /* GEO5 da la hinca del equilibrio; si la estabilidad global no llega, GeoTrack la alarga después */
  const Deq = R.alargada ? R.alargada.Deq : R.D;
  ok(g && cerca(g.u, 0.31, 0.01) && cerca(Deq, 0.41, 0.01), `puntal en el fondo: u ${g && g.u.toFixed(3)} · D ${Deq && Deq.toFixed(3)} (GEO5 0,31 y 0,41)`);
  ok(R.gob && rel(R.gob.tab.E.Mmax, 75.15) < 0.01, `momento en el puntal ${R.gob && R.gob.tab.E.Mmax.toFixed(2)} kN·m/m (GEO5 75,15)`);
  console.log('8 listados de GEO5 → pasiva', grava.pp.toFixed(2), 'kPa · mínima', arcilla.pa.toFixed(2), 'kPa · puntal en el fondo D', R.D && R.D.toFixed(2), 'm');
}

/* 9 · carriles: el coeficiente de reducción bajo el fondo que calcula GEO5 para las secciones
   I, (1,5·b + 0,5)/a ≤ 1. El listado 2 es el carril de 54 kg (I 140×159) a 0,50 m con 1,00;
   con él, GeoTrack da la hinca de la pantalla continua (GEO5: L = 8,16 m) */
{
  ok(coefZanjaGEO5(0.14, 0.5) === 1 && cerca(coefZanjaGEO5(0.14, 1.0), 0.71, 1e-9) && cerca(coefZanjaGEO5(1.2, 4), 0.55, 1e-9),
    'coeficiente bajo el fondo: 1,00 a 0,50 m, 0,71 a 1,00 m; (b + 1)/a con b > 1 m');
  const m = modeloPorDefecto();
  m.geom.H = 3.5; m.geom.apoyos = []; m.cargas.q = 10; m.agua = { nfT: 50, nfI: 50 };
  m.estratos = [
    { n: 'Relleno', dr: 'gran', e: 1.4, g: 20, gs: 20, phi: 35.5, c: 0, cu: 0, N: 15, dd: 0, kh: 15000 },
    { n: 'Arcilla arenosa', dr: 'gran', e: 1.35, g: 18.5, gs: 18.5, phi: 24.5, c: 14, cu: 0, N: 15, dd: 0, kh: 15000 },
    { n: 'Grava', dr: 'gran', e: 1.75, g: 21, gs: 21, phi: 38.5, c: 0, cu: 0, N: 30, dd: 0, kh: 30000 },
    { n: 'Arcilla CL', dr: 'gran', e: 3.9, g: 21, gs: 21, phi: 19, c: 12, cu: 0, N: 15, dd: 0, kh: 15000 },
    { n: 'Arcilla CH', dr: 'coh', e: 5.6, g: 20.5, gs: 20.5, phi: 15, c: 5, cu: 0, N: 10, dd: 0, kh: 10000 },
    { n: 'Relleno', dr: 'gran', e: 40, g: 20, gs: 20, phi: 35.5, c: 0, cu: 0, N: 15, dd: 0, kh: 15000 }];
  m.acero.elemento = 'carril'; m.acero.carril = 'UIC 54 / 54E1';
  m.normativa = { ...m.normativa, marco: 'geo5' };
  m.verif = { activa: true, L: 8.20, s: 0.50 };
  const R = calcular(m), c = R.mejorCarril;
  ok(c && c.f === 1 && rel(c.verif.Dnec, 4.66) < 0.01 && c.verif.equilibrio && c.verif.Dnec <= c.verif.Dv,
    `carril de 54 kg a 0,50 m: hinca necesaria ${c && c.verif.Dnec.toFixed(3)} m (GEO5 4,66), factor ${c && c.f}`);
  ok(c && rel(c.M, 92.94 * 0.5) < 0.01, `momento por carril ${c && c.M.toFixed(2)} kN·m (GEO5 46,47)`);
  console.log('9 carril de 54 kg a 0,50 m → hinca necesaria', c && c.verif.Dnec.toFixed(2), 'm · momento por carril', c && c.M.toFixed(2), 'kN·m');
}

console.log(`\n${total - fallos}/${total} comprobaciones correctas`);
process.exit(fallos ? 1 : 0);
