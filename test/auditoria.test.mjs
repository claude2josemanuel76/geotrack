/* Comprobaciones de la auditoría de cálculo de la 3.0 (docs/auditoria-calculo-3.0.0.md).
   Cada valor del motor se compara con una solución escrita aquí aparte, sin
   usar las funciones que comprueba. Ejecutar con: npm test */
import { cargarFabrica } from './catalogos-prueba.mjs';
cargarFabrica();
import { calcular, winkler, bishopFS } from '../src/js/core/calculo.js';
import { modeloPorDefecto as modeloHinca } from '../src/js/core/proyecto.js';
import { pandeoBarra } from '../src/js/core/foso.js';
import { VIGAS } from '../src/js/core/catalogos.js';
import { modeloPorDefecto as modeloMuro } from '../src/js/core/muro/modelo.js';
import { calcularMuro, exigenciasMuro } from '../src/js/core/muro/calculo.js';
import { cargaHundimiento } from '../src/js/core/muro/estabilidad.js';

let fallos = 0, total = 0;
const ok = (cond, msg) => { total++; if (!cond) { fallos++; console.log('  FALLO:', msg); } };
const rel = (a, b) => Math.abs(a - b) / Math.max(Math.abs(b), 1e-9);
const rad = g => g * Math.PI / 180;

console.log('HINCA Suite · auditoría de cálculo\n');

/* Coulomb para paramento vertical y terreno horizontal, escrito aparte */
const Ka = (phi, d) => Math.cos(rad(phi)) ** 2 / (Math.cos(rad(d))
  * (1 + Math.sqrt(Math.sin(rad(phi + d)) * Math.sin(rad(phi)) / Math.cos(rad(d)))) ** 2);
const Kp = (phi, d) => Math.min(Math.cos(rad(phi)) ** 2 / (Math.cos(rad(d))
  * (1 - Math.sqrt(Math.sin(rad(phi + d)) * Math.sin(rad(phi)) / Math.cos(rad(d)))) ** 2),
  1.5 * Math.tan(rad(45 + phi / 2)) ** 2);

const arena = () => {
  const m = modeloHinca();
  m.estratos = [{ n: 'Arena', dr: 'gran', e: 40, g: 18, gs: 20, phi: 30, c: 0, cu: 0, N: 20, dd: 0.5, kh: 20000 }];
  m.agua = { nfT: 60, nfI: 60 };
  m.cargas.q = 0;
  return m;
};

/* 1 · voladizo en arena seca: Ka·(H+D0)³ = Kp/FS·D0³ (Blum) */
{
  const m = arena(); m.geom.H = 4;
  const R = calcular(m, { rapido: true });
  const ka = Ka(30, 15), kp = Kp(30, 10), FS = R.inp.FS;
  const D0 = 4 / (Math.cbrt(kp / (FS * ka)) - 1);
  const zc = 4 / (Math.sqrt(kp / (FS * ka)) - 1);
  const Mmax = 18 * (ka * (4 + zc) ** 3 - kp / FS * zc ** 3) / 6;
  ok(rel(R.gob.tab.D0, D0) < 0.005, `voladizo: D0 ${R.gob.tab.D0.toFixed(3)} frente a ${D0.toFixed(3)} m de la solución cerrada`);
  ok(rel(R.gob.tab.E.Mmax, Mmax) < 0.005, `voladizo: Mmax ${R.gob.tab.E.Mmax.toFixed(1)} frente a ${Mmax.toFixed(1)} kN·m/m`);
  console.log('1 voladizo → D0', D0.toFixed(3), 'm · Mmax', Mmax.toFixed(1), 'kN·m/m');
}

/* 2 · anclada a 1 m: apoyo libre, momentos respecto del apoyo; Winkler en equilibrio */
{
  const m = arena(); m.geom.H = 6; m.geom.apoyos = [{ z: 1, tipo: 'codal', k: 1e6 }];
  const R = calcular(m, { rapido: true });
  const ka = Ka(30, 15), kp = Kp(30, 10), FS = R.inp.FS, H = 6, a = 1;
  const g = D => kp / FS * D * D / 2 * (H + 2 * D / 3 - a) - ka * (H + D) ** 2 / 2 * (2 * (H + D) / 3 - a);
  let lo = 0.01, hi = 20;
  for (let k = 0; k < 80; k++) { const mid = (lo + hi) / 2; g(mid) < 0 ? lo = mid : hi = mid; }
  ok(Math.abs(R.gob.tab.D0 - hi) < 0.03, `anclada: D0 ${R.gob.tab.D0.toFixed(3)} frente a ${hi.toFixed(3)} m (paso de 2 cm)`);
  const E = winkler(R.inp, R.estratos, R.gob.P, R.gob.tab.D, R.EIt, R.inp.FS);
  ok(E.conv && Math.abs(E.Vfin) < 0.05 && Math.abs(E.Ms[E.Ms.length - 1]) < 0.05,
     'Winkler: la solución cierra en equilibrio (cortante y momento nulos en la punta)');
  const T = 18 * (ka * (H + hi) ** 2 / 2 - kp / FS * hi * hi / 2);
  const w = R.apoyosProyecto[0].Rw;
  ok(rel(w, T) < 0.05, `Winkler: reacción ${w.toFixed(1)} frente a ${T.toFixed(1)} kN/m del apoyo libre`);
  console.log('2 anclada → D0', hi.toFixed(3), 'm · reacción', T.toFixed(1), 'kN/m');
}

/* 3 · Bishop: un círculo bajo la punta, rebanadas finas calculadas aparte */
{
  const m = arena(); m.geom.H = 4; m.agua = { nfT: 3, nfI: 1 };
  const R = calcular(m, { rapido: true });
  const inp = R.inp, H = 4, xc = 1, yc = 3, Rr = Math.hypot(xc, yc + H + R.gob.tab.D) + 0.3;
  const motor = bishopFS(inp, R.estratos, R.gob.P, xc, yc, Rr, 400).FS;
  const x1 = xc - Math.sqrt(Rr * Rr - yc * yc), x2 = xc + Math.sqrt(Rr * Rr - (yc + H) ** 2);
  const n = 3000, b = (x2 - x1) / n, s = [];
  for (let k = 0; k < n; k++) {
    const x = x1 + (k + 0.5) * b, dx = x - xc, yb = yc - Math.sqrt(Rr * Rr - dx * dx);
    const top = x < 0 ? 0 : -H, zb = -yb, zw = x < 0 ? inp.nfT : H + inp.nfI;
    if (top - yb <= 0) continue;
    let W = 0;
    for (let j = 0, nz = 150, dz = (zb + top) / nz; j < nz; j++) { const z = -top + (j + 0.5) * dz; W += (z > zw ? 20 : 18) * dz; }
    const sa = -dx / Rr, ca = Math.sqrt(1 - sa * sa);
    if (ca >= 0.18) s.push({ W: W * b, u: Math.max(zb - zw, 0) * 9.81, sa, ca });
  }
  let FS = 1.5;
  const tp = Math.tan(rad(30));
  for (let it = 0; it < 200; it++) {
    let res = 0, mot = 0;
    for (const q of s) { res += (q.W - q.u * b) * tp / Math.max(q.ca + q.sa * tp / FS, 0.2); mot += q.W * q.sa; }
    FS = 0.5 * FS + 0.5 * res / mot;
  }
  ok(rel(motor, FS) < 0.01, `Bishop: FS ${motor.toFixed(3)} frente a ${FS.toFixed(3)} del cálculo aparte`);
  console.log('3 Bishop → FS', FS.toFixed(3));
}

/* 4 · fondo de excavación (CTE 6.14) con la tensión vertical TOTAL: γsat bajo el agua */
{
  const m = arena(); m.geom.H = 4; m.cargas.q = 10;
  m.estratos = [{ n: 'Arcilla', dr: 'coh', e: 40, g: 17, gs: 19, phi: 22, c: 5, cu: 25, N: 5, dd: 0.5, kh: 8000 }];
  m.agua = { nfT: 1, nfI: 0 };
  const R = calcular(m, { rapido: true });
  const sv = 17 * 1 + 19 * 3 + 10;
  ok(R.gob && rel(R.dic.C.FSlev, 5.14 * 25 / sv) < 0.005,
     `fondo: FS ${R.gob ? R.dic.C.FSlev.toFixed(3) : '—'} frente a 5,14·25/${sv} = ${(5.14 * 25 / sv).toFixed(3)}`);
  console.log('4 fondo → σv total', sv, 'kPa · FS', (5.14 * 25 / sv).toFixed(3));
}

/* 5 · codal: pandeo y flexión del peso propio, N/Nb,Rd + M/MRd ≤ 1 */
{
  const v = VIGAS.find(x => x.nom === 'HEB 200') || VIGAS[0];
  const p = pandeoBarra(v, 8, 275 / 1.05, 275);
  const M = v.kg * 9.81 / 1000 * 64 / 8, MRd = v.Wy * 275 / 1.05 / 1000;
  ok(Math.abs(p.NbRdEf - p.NbRd * (1 - M / MRd)) < 1e-9 && p.NbRdEf < p.NbRd,
     `codal ${v.nom} de 8 m: ${p.NbRd.toFixed(1)} kN de pandeo, ${p.NbRdEf.toFixed(1)} con su peso`);
  console.log('5 codal →', v.nom, 'Nb,Rd', p.NbRd.toFixed(1), '· con peso propio', p.NbRdEf.toFixed(1), 'kN');
}

/* 6 · muro: hundimiento sin drenaje en totales (CTE F.1.1.2): q0 total y la
       carga sin descontar la subpresión */
{
  const m = modeloMuro();
  m.estratos = [{ n: 'Arcilla', dr: 'coh', e: 30, g: 19, gs: 20, phi: 25, c: 5, cu: 40, N: 8, dd: 0.5, kh: 8000 }];
  Object.assign(m.geom, { modo: 'manual', plantilla: 'T', H: 3, hf: 0.6, tc: 0.3, tb: 0.3, B: 2.6, Lp: 0.7, hz: 0.5 });
  m.agua = { nfT: 1, nfI: 0 };
  const R = calcularMuro(m);
  const cp = R.V.porFase.find(f => f.fase === 'CP');
  const h = cp.hund, G = R.G;
  const q0 = 20 * G.yF;                                    // agua en la superficie de delante
  const pesos = cp.fuerzas.filter(x => x.V !== undefined && x.V > 0 && (h.conQ || x.clase === 'G'))
    .reduce((s, x) => s + x.V, 0);
  ok(Math.abs(h.q0 - q0) < 0.05 && Math.abs(h.V - pesos) < 0.05,
     `corto plazo: q0 ${h.q0.toFixed(1)} (total ${q0.toFixed(1)}) y V ${h.V.toFixed(1)} sin subpresión (${pesos.toFixed(1)})`);
  ok(rel(h.qh, 5.14 * 40 * h.ic + q0) < 0.002, 'qh = 5,14·cu·ic + q0 total');
  console.log('6 corto plazo → q0', q0.toFixed(1), 'kPa · V', pesos.toFixed(1), 'kN/m · FS', h.FS.toFixed(2));
}

/* 7 · peso bajo la base interpolado (CTE F.16) y factores de profundidad solo con D ≥ 2 m */
{
  const base = { B: 3, e: 0, V: 300, H: 0, suelo: { phi: 30, c: 0 }, q0: 20, und: false };
  const a = cargaHundimiento({ ...base, D: 1.2, gamma: 18, empotramiento: true });
  const b = cargaHundimiento({ ...base, D: 1.2, gamma: 18, empotramiento: false });
  ok(a.qh === b.qh && !a.conD, 'con 1,2 m de tierras los factores de profundidad no se aplican');
  const c = cargaHundimiento({ ...base, D: 2.5, gamma: 18, empotramiento: true });
  const dq = 1 + 2 * Math.tan(rad(30)) * (1 - Math.sin(rad(30))) ** 2 * Math.atan(2.5 / 3);
  ok(c.conD && Math.abs(c.dq - dq) < 1e-9 && Math.abs(c.dc - (1 + 0.34 * Math.atan(2.5 / 3))) < 1e-9,
     'con 2,5 m: dq de F.1 y dc = 1 + 0,34·arctg(D/B*) de la figura F.2');
  const m = modeloMuro();
  Object.assign(m.geom, { modo: 'manual', plantilla: 'T', H: 3, hf: 0.5, tc: 0.3, tb: 0.3, B: 2.4, Lp: 0.6, hz: 0.5 });
  m.estratos = [{ n: 'Arena', dr: 'gran', e: 30, g: 18, gs: 20, phi: 32, c: 0, cu: 0, N: 25, dd: 0.5, kh: 20000 }];
  m.agua = { nfT: 4.5, nfI: 1.5 };                         // a 0,5 m bajo la base por delante y por detrás
  const R = calcularMuro(m);
  const h = R.V.porFase[0].hund, gs = 20 - 9.81;
  const esperado = gs + (0.5 / h.Bs) * (18 - gs);
  ok(Math.abs(h.gamma - esperado) < 1e-6, `agua a 0,5 m bajo la base: γ ${h.gamma.toFixed(2)} interpolado (${esperado.toFixed(2)})`);
  console.log('7 hundimiento → γ interpolado', esperado.toFixed(2), 'kN/m³ · profundidad solo con D ≥ 2 m');
}

/* 8 · acciones del armado con el marco CTE: γE 1,6 de la tabla 2.1, elegible */
{
  const n = modeloMuro().normativa;
  const a = exigenciasMuro(n), b = exigenciasMuro({ ...n, armado: 'ce' }), c = exigenciasMuro({ ...n, armado: 'cteReducido' });
  ok(a.gG === 1.6 && a.gQ === 1.6, 'por defecto, CTE: γE = 1,6 para G y Q');
  ok(b.gG === 1.35 && b.gQ === 1.5 && c.gG === 1.8, 'y se puede elegir el Código Estructural o el control reducido');
  console.log('8 armado → 1,6 por defecto · 1,35/1,5 · 1,8');
}

console.log(`\n${total - fallos}/${total} comprobaciones correctas`);
process.exit(fallos ? 1 : 0);
