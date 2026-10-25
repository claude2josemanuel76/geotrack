/* Pruebas del módulo de losas de cimentación. Ejecutar con: npm test
   Cada número se comprueba contra una solución exacta o un cálculo a mano. */
import { cargarFabrica } from './catalogos-prueba.mjs';
cargarFabrica();
import { generarMalla, areaLosa, dentroDeLosa } from '../src/js/core/losa/malla.js';
import { calcularPlaca, localizar, esfuerzosEn } from '../src/js/core/losa/placa.js';
import { tensionEsquina, parametrosDelPerfil, deformabilidad, balastoDePlaca, categoriaExplanada,
         hundimientoLosa } from '../src/js/core/losa/subsuelo.js';
import { woodArmer, punzonamiento } from '../src/js/core/losa/armado.js';
import { modeloPorDefecto, migrar, validar, ESQUEMA } from '../src/js/core/losa/modelo.js';
import { calcularLosa } from '../src/js/core/losa/calculo.js';
import { hormigon } from '../src/js/core/muro/materiales.js';

let fallos = 0, total = 0;
const ok = (cond, msg) => { total++; if (!cond) { fallos++; console.log('  FALLO:', msg); } };
const rel = (a, b) => Math.abs(a - b) / Math.max(Math.abs(b), 1e-12);
const Dde = (E, h, nu) => E * h ** 3 / (12 * (1 - nu * nu));
const en = (M, S, x, y) => { const r = localizar(M, x, y); return esfuerzosEn(M, S, r.ie, r.xi, r.eta); };

console.log('HINCA Suite · losas de cimentación\n');

/* 1 · placa cuadrada apoyada en sus bordes con carga uniforme (Navier, ν 0,3):
       w = 0,004062·q·a⁴/D y m = 0,04789·q·a² en el centro */
{
  const a = 4, q = 10, nu = 0.3, D = Dde(30e6, 0.2, nu);
  const M = generarMalla({ partes: [{ x0: 0, y0: 0, x1: a, y1: a }], malla: 0.25 }, {}, { radioRefino: 0 });
  const apoyos = [];
  M.nodos.forEach((nd, k) => {
    const bx = Math.abs(nd.x) < 1e-9 || Math.abs(nd.x - a) < 1e-9, by = Math.abs(nd.y) < 1e-9 || Math.abs(nd.y - a) < 1e-9;
    if (bx || by) apoyos.push({ nodo: k, gdl: 0, k: 1e12 });
    if (bx) apoyos.push({ nodo: k, gdl: 2, k: 1e12 });
    if (by) apoyos.push({ nodo: k, gdl: 1, k: 1e12 });
  });
  const c = en(M, calcularPlaca(M, { D, nu, C1: 0, C2: 0, q, apoyos }), a / 2, a / 2);
  ok(rel(c.w, 0.00406235 * q * a ** 4 / D) < 0.001, `Navier: w ${(c.w * 1000).toFixed(4)} mm`);
  ok(rel(c.mx, 0.0478864 * q * a * a) < 0.005, `Navier: mx ${c.mx.toFixed(3)} frente a ${(0.0478864 * q * a * a).toFixed(3)} kN·m/m`);
  console.log('1 Navier → w', (c.w * 1000).toFixed(4), 'mm · mx', c.mx.toFixed(3), 'kN·m/m');
}

/* 2 · carga puntual en una losa grande sobre Winkler (Westergaard): w = P/(8√(k·D)) */
{
  const nu = 0.2, D = Dde(30e6, 0.5, nu), k = 20000, P = 1000;
  const M = generarMalla({ partes: [{ x0: 0, y0: 0, x1: 24, y1: 24 }], malla: 0.5 }, { pilares: [{ x: 12, y: 12, bx: 0, by: 0 }] },
                         { refino: 0.125, radioRefino: 1.5 });
  const c = en(M, calcularPlaca(M, { D, nu, C1: k, C2: 0, puntos: [{ x: 12, y: 12, P }] }), 12, 12);
  ok(rel(c.w, P / (8 * Math.sqrt(k * D))) < 0.005, `Westergaard: w ${(c.w * 1000).toFixed(4)} mm`);
  console.log('2 Westergaard → w', (c.w * 1000).toFixed(4), 'mm frente a', (1000 * P / (8 * Math.sqrt(k * D))).toFixed(4));
}

/* 3 · uniforme sobre Winkler, w = q/k; losa rígida sobre Pasternak con el
       terreno de fuera: w = q·A/(C1·A + √(C1·C2)·perímetro); equilibrio */
{
  const M = generarMalla({ partes: [{ x0: 0, y0: 0, x1: 10, y1: 8 }], malla: 0.5 });
  const a = en(M, calcularPlaca(M, { D: Dde(30e6, 0.6, 0.2), nu: 0.2, C1: 15000, C2: 0, q: 60 }), 2.3, 6.1);
  ok(rel(a.w, 60 / 15000) < 1e-6, 'Winkler: w = q/k en toda la losa');
  const S = calcularPlaca(M, { D: Dde(30e9, 2, 0.2), nu: 0.2, C1: 15000, C2: 20000, q: 60, borde: true });
  const b = en(M, S, 5, 4);
  ok(rel(b.w, 60 * 80 / (15000 * 80 + Math.sqrt(15000 * 20000) * 36)) < 0.001, 'Pasternak: la losa rígida con el terreno de fuera');
  ok(rel(S.reaccion, S.carga) < 1e-6 && rel(S.carga, 60 * 80) < 1e-9, 'la reacción del terreno equilibra la carga');
  console.log('3 Winkler y Pasternak → w', (a.w * 1000).toFixed(3), 'y', (b.w * 1000).toFixed(3), 'mm · reacción', S.reaccion.toFixed(1), 'kN');
}

/* 4 · terreno sin tracciones: una carga de borde levanta el lado contrario */
{
  const M = generarMalla({ partes: [{ x0: 0, y0: 0, x1: 8, y1: 4 }], malla: 0.5 });
  const S = calcularPlaca(M, { D: Dde(30e6, 0.8, 0.2), nu: 0.2, C1: 20000, C2: 0,
    puntos: [{ x: 0.2, y: 2, P: 400 }], q: 0, sinTraccion: true });
  ok(S.despegue > 0 && S.convergido && rel(S.reaccion, 400) < 1e-6, `sin tracciones: se despega el ${(100 * S.despegue).toFixed(0)} % y sigue en equilibrio`);
  console.log('4 sin tracciones → despegue', (100 * S.despegue).toFixed(1), '% ·', S.iter, 'iteraciones');
}

/* 5 · Wood-Armer */
{
  const a = woodArmer(50, 30, 10);
  ok(a.xb === 60 && a.yb === 40 && a.xt === 0 && a.yt === 0, 'momentos positivos: m + |mxy| abajo y nada arriba');
  const b = woodArmer(50, -30, 10);                              // my + |mxy| < 0 → my* = 0, mx* = mx + mxy²/|my|
  ok(Math.abs(b.xb - (50 + 100 / 30)) < 1e-9 && b.yb === 0, 'si un momento inferior sale negativo, se anula y el otro crece mxy²/|m|');
  ok(Math.abs(b.yt - (-30 - 100 / 50)) < 1e-9 && b.xt === 0, 'y arriba, lo simétrico');
  console.log('5 Wood-Armer → (50, 30, 10) da', a.xb, a.yb, '· (50, −30, 10) da', b.xb.toFixed(2), b.yt.toFixed(2));
}

/* 6 · terreno: Steinbrenner y C1, C2 de un perfil uniforme */
{
  /* tabla de Newmark: esquina de un cuadrado de lado igual a la profundidad, I = 0,1752 */
  ok(Math.abs(tensionEsquina(1, 2, 2, 2) - 0.17522) < 2e-4, 'Steinbrenner: I(m = n = 1) = 0,1752');
  ok(Math.abs(4 * tensionEsquina(100, 5, 5, 1e-6) - 100) < 1e-3, 'bajo el centro, en la superficie, toda la carga');
  const s = { n: 'Arena', dr: 'gran', e: 50, g: 18, gs: 20, phi: 32, c: 0, cu: 0, N: 25, E: 30, nu: 0.3 };
  const P = parametrosDelPerfil({ q: 80, Bx: 12, By: 10, D: 1, estratos: [s], nf: 50, m: 0.2 });
  const E = 30000, nu = 0.3, Eoed = E * (1 - nu) / ((1 + nu) * (1 - 2 * nu)), G = E / (2 * (1 + nu));
  ok(rel(P.C1, Eoed / P.H) < 1e-3 && rel(P.C2, G * P.H / 3) < 2e-3, `terreno uniforme: C1 = Eoed/H y C2 = G·H/3 con H ${P.H.toFixed(2)} m`);
  /* en H, el incremento neto bajo el centro vale m veces la tensión efectiva previa */
  const ds = 4 * tensionEsquina(80 - 18, 6, 5, P.H), sv = 18 * (1 + P.H);
  ok(Math.abs(ds - 0.2 * sv) < 0.02 * sv, 'H donde Δσ = 0,2·σ′v0 (resistencia estructural)');
  ok(deformabilidad({ dr: 'gran', N: 25 }).estimado && deformabilidad({ dr: 'gran', N: 25 }).E === 20, 'sin E, granular: 0,5·(N + 15)');
  console.log('6 terreno → H', P.H.toFixed(2), 'm · C1', P.C1.toFixed(0), 'kN/m³ · C2', P.C2.toFixed(0), 'kN/m');
}

/* 7 · punzonamiento a mano: pilar interior 0,4 × 0,4, d 0,55, presión uniforme 100 kPa
       a la distancia a: u = 1,6 + 2πa; ΔV = 100·(0,16 + 1,6a + πa²); vEd = 1,15·(V − ΔV)/(u·d);
       vRd = 0,12·k·(100ρ·fck)^⅓·2d/a */
{
  const H = hormigon('HA-30'), p = { x: 0, y: 0, bx: 0.4, by: 0.4 };
  const r = punzonamiento({ p, VEd: 2000, presion: () => 100, pesoLosa: 0, dentro: () => true, d: 0.55, rho: 0.006, H });
  const k = 1 + Math.sqrt(0.2 / 0.55), vb = Math.max(0.12 * k * Math.pow(0.6 * 30, 1 / 3), 0.05 * k ** 1.5 * Math.sqrt(30));
  const a = r.a, u = 1.6 + 2 * Math.PI * a, dV = 100 * (0.16 + 1.6 * a + Math.PI * a * a);
  ok(r.posicion === 'interior' && Math.abs(r.u - u) < 0.02 * u, `perímetro a ${a.toFixed(2)} m: ${r.u.toFixed(2)} frente a ${u.toFixed(2)} m`);
  ok(Math.abs(r.dV - dV) < 0.02 * dV, `reacción descontada ${r.dV.toFixed(1)} frente a ${dV.toFixed(1)} kN`);
  ok(rel(r.vEd, 1.15 * (2000 - r.dV) / (r.u * 0.55) / 1000) < 1e-9 && rel(r.vRd, vb * 2 * 0.55 / a) < 1e-9, 'vEd y vRd con las fórmulas de 6.4.4');
  const r2 = punzonamiento({ p: { x: 0.2, y: 3, bx: 0.4, by: 0.4 }, VEd: 800, presion: () => 100, pesoLosa: 0,
    dentro: (x) => x >= 0, d: 0.55, rho: 0.006, H });
  ok(r2.posicion === 'borde' && r2.beta === 1.4, 'un pilar en el borde se comprueba como de borde, β 1,4');
  console.log('7 punzonamiento → a', a.toFixed(2), 'm · vEd', r.vEd.toFixed(3), '· vRd', r.vRd.toFixed(3), 'MPa');
}

/* 8 · la losa por defecto: equilibrio, malla, planta y proyecto */
{
  const m = modeloPorDefecto();
  ok(validar(m).length === 0, 'el proyecto por defecto es válido');
  const R = calcularLosa(m);
  ok(Object.values(R.C).every(c => rel(c.sol.reaccion, c.total) < 1e-6), 'en las tres combinaciones la reacción del terreno iguala la carga');
  ok(rel(R.A, 140) < 1e-12 && R.malla.nodos.every(n => dentroDeLosa(m.geom, n.x, n.y)), 'área 14 × 10 y nodos dentro de la losa');
  ok(rel(R.C.CAR.total, 6 * 0 + (2 * 600 + 1000) * 2 + (2 * 200 + 400) * 2 + 25 * 0.6 * 140 + 5 * 140) < 1e-9,
     'la carga característica es la suma de pilares, peso propio y uniforme');
  const L = { ...m.geom, partes: [{ x0: 0, y0: 0, x1: 10, y1: 4 }, { x0: 0, y0: 4, x1: 4, y1: 10 }], huecos: [{ x0: 1, y0: 1, x1: 2, y1: 2 }] };
  ok(rel(areaLosa(L), 40 + 24 - 1) < 1e-12, 'una planta en L con un hueco: 63 m²');
  const mig = migrar({ modulo: 'losa', esquema: 1, geom: { h: 0.8 }, estratos: m.estratos });
  ok(mig.esquema === ESQUEMA && mig.geom.h === 0.8 && mig.geom.malla === 0.5, 'un proyecto incompleto se completa');
  console.log('8 losa por defecto → H', R.sub.H.toFixed(2), 'm · asiento', (R.asientos.wmax * 1000).toFixed(1), 'mm ·',
    R.malla.nodos.length, 'nodos');
}

/* 9 · ensayo de carga con placa (CTE E.5) y hundimiento de la losa (CTE anejo F)
       placa de 300 mm, Ev = 40 MPa: kp = 40 000/(1,5·0,15) = 177 778 kN/m³; losa 10 × 14:
       granular ksB = kp·(10,3/20)² = 47 151 y ksBL = ksB·(1 + 10/28)/1,5 = 42 660;
       cohesivo ksB = kp·0,3/10 = 5 333 y ksBL = 4 825; placa de 600 mm granular (E.10) 41 912 */
{
  const g = balastoDePlaca({ Dp: 300, Ev: 40, granular: true, B: 10, L: 14 });
  ok(Math.abs(g.kp - 177778) < 1 && Math.abs(g.ksB - 47151) < 2 && Math.abs(g.ksBL - 42660) < 2,
     `placa de 300 en granular: ${g.kp.toFixed(0)} · ${g.ksB.toFixed(0)} · ${g.ksBL.toFixed(0)} kN/m³`);
  const c = balastoDePlaca({ Dp: 300, Ev: 40, granular: false, B: 14, L: 10 });
  ok(Math.abs(c.ksB - 5333.3) < 1 && Math.abs(c.ksBL - 4825.4) < 1, 'en cohesivo, E.6 con E.8, sea cual sea el lado mayor');
  ok(Math.abs(balastoDePlaca({ Dp: 600, Ev: 40, granular: true, B: 10, L: 14 }).ksB - 41912) < 2, 'placa de 600 en granular, E.10');
  ok(categoriaExplanada(150) === 'E2' && categoriaExplanada(300) === 'E3' && categoriaExplanada(59) === null,
     'categoría de explanada por Ev2: 60, 120 y 300 MPa');
  /* hundimiento drenado: φ 33, γ 18,5, D 1: Nq 26,09, Nγ 24,44, sq 1,696, sγ 0,786
     qh = 18,5·26,09·1,696 + ½·10·18,5·24,44·0,786 = 2595 kPa */
  const arena = [{ n: 'Arena', dr: 'gran', e: 30, g: 18.5, gs: 20.5, phi: 33, c: 0, cu: 0 }];
  const hd = hundimientoLosa({ estratos: arena, D: 1, nf: 20, B: 10, L: 14, V: 8800 });
  ok(Math.abs(hd.qh - 2594.7) < 3 && hd.fase === 'LP', `hundimiento drenado: qh ${hd.qh.toFixed(1)} kPa`);
  /* sin drenaje: cu 40, sc = 1 + 0,2·10/14: qh = 5,14·40·1,143 + 19 = 254,0 kPa → FS 4,04 */
  const arcilla = [{ n: 'Arcilla', dr: 'coh', e: 30, g: 19, gs: 20, phi: 25, c: 5, cu: 40 }];
  const hu = hundimientoLosa({ estratos: arcilla, D: 1, nf: 20, B: 10, L: 14, V: 8800 });
  ok(hu.fase === 'CP' && Math.abs(hu.qh - 254.04) < 0.5 && Math.abs(hu.FS - 4.04) < 0.01,
     `sin drenaje manda: qh ${hu.qh.toFixed(1)} kPa, FS ${hu.FS.toFixed(2)}`);
  /* en la losa: el balasto del ensayo y la admisible, la menor entre la del asiento y la de hundimiento */
  const m = modeloPorDefecto();
  m.subsuelo.modelo = 'placa';
  m.subsuelo.placa = { Dp: 300, entrada: 'modulos', Ev1: 40, Ev2: 100, categoria: 'E2', ciclo: 'Ev1', terreno: 'auto' };
  ok(validar(m).length === 0, 'el proyecto con ensayo de placa es válido sin tensión admisible');
  const R = calcularLosa(m);
  const k = balastoDePlaca({ Dp: 300, Ev: 40, granular: true, B: 14, L: 10 }).ksBL;
  ok(Math.abs(R.sub.C1 - k) < 1e-6 && R.sub.C2 === 0 && R.sub.categoria === 'E1' && Math.abs(R.sub.K - 2.5) < 1e-12,
     'C1 es el balasto de la losa; Ev2/Ev1 = 2,5; explanada E1 (60 ≤ Ev2 < 120)');
  ok(Math.abs(R.presiones.sadm - Math.min(k * 0.05, R.hund.qh / 3)) < 1e-6,
     `admisible ${R.presiones.sadm.toFixed(0)} kPa: por asiento ${(k * 0.05).toFixed(0)} y por hundimiento ${(R.hund.qh / 3).toFixed(0)}`);
  m.subsuelo.placa.entrada = 'categoria'; m.subsuelo.placa.categoria = 'E3';
  const R3 = calcularLosa(m);
  ok(R3.sub.Ev2 === 300 && Math.abs(R3.sub.Ev1 - 300 / 2.2) < 1e-9, 'con la categoría E3: Ev2 = 300 y Ev1 = Ev2/2,2');
  console.log('9 placa → k losa', (k / 1000).toFixed(1), 'MN/m³ · σadm', R.presiones.sadm.toFixed(0), 'kPa (' + R.presiones.origenSadm + ')',
    '· hundimiento FS', R.hund.FS.toFixed(1));
}

console.log(`\n${total - fallos}/${total} comprobaciones correctas`);
process.exit(fallos ? 1 : 0);
