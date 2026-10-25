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

/* Un proyecto mínimo para las pruebas siguientes: una losa cuadrada sobre balasto. */
const sencilla = (o = {}) => {
  const m = modeloPorDefecto();
  m.geom = { ...m.geom, partes: [{ x0: 0, y0: 0, x1: o.B || 10, y1: o.L || o.B || 10 }], h: o.h || 0.6, D: o.D ?? 1, malla: o.malla || 0.5 };
  m.subsuelo = { ...m.subsuelo, modelo: 'balasto', k: o.k || 20000, sinTraccion: false, borde: false };
  m.cargas = { pilares: o.pilares || [], lineas: o.lineas || [], zonas: [], uniforme: { G: o.qG || 0, Q: 0 } };
  m.material.peso = o.peso ?? 25;
  if (o.nf != null) m.agua.nf = o.nf;
  return m;
};

/* 10 · planta con un lado inclinado: área exacta, elementos con su fracción y muelle de borde */
{
  const T = { partes: [], huecos: [], poligono: [{ x: 0, y: 0 }, { x: 10, y: 0 }, { x: 8, y: 6 }, { x: 2, y: 6 }], malla: 0.25 };
  ok(rel(areaLosa(T), 48) < 1e-12, 'trapecio de bases 10 y 6 y altura 6: 48 m²');
  ok(!dentroDeLosa(T, 1, 5) && dentroDeLosa(T, 5, 5) && dentroDeLosa(T, 1, 3), 'dentro y fuera de los lados inclinados');
  const M = generarMalla(T, {});
  const Af = M.elementos.reduce((t, e) => t + e.a * e.b * e.frac, 0);
  ok(rel(Af, 48) < 0.01, `los elementos, con su fracción, cubren ${Af.toFixed(2)} m²`);
  const f = 1 / (Math.cos(Math.atan(3)) + Math.sin(Math.atan(3)));
  ok(M.bordes.some(b => Math.abs(b.f - f) < 1e-9), `el escalón junto al lado inclinado lleva el factor ${f.toFixed(3)}`);
  console.log('10 polígono → área', areaLosa(T), '· con la malla', Af.toFixed(2), 'm² · factor de borde', f.toFixed(3));
}

/* 11 · momento de pilar en una losa rígida sobre Winkler: gira θ = M/(k·I), con I = B⁴/12 */
{
  const M = 600, k = 20000, B = 10;
  const m = sencilla({ B, h: 3, k, pilares: [{ x: 5, y: 5, bx: 0.4, by: 0.4, G: 1000, Q: 0, MxG: M }] });
  const R = calcularLosa(m);
  const w1 = en(R.malla, R.C.CAR.sol, 9, 5).w, w0 = en(R.malla, R.C.CAR.sol, 1, 5).w;
  const theta = M / (k * B ** 4 / 12);
  ok(rel((w1 - w0) / 8, theta) < 0.01, `giro ${((w1 - w0) / 8 * 1e6).toFixed(2)} frente a ${(theta * 1e6).toFixed(2)} µrad, y aprieta el lado +x`);
  ok(rel(R.C.CAR.sol.reaccion, R.C.CAR.total) < 1e-6, 'el momento no altera el equilibrio vertical');
  console.log('11 momento de pilar → θ', ((w1 - w0) / 8 * 1e6).toFixed(2), 'µrad frente a', (theta * 1e6).toFixed(2));
}

/* 12 · agua por encima de la cara inferior: subpresión u = γw·(D − nf), presión neta y flotación */
{
  const m = sencilla({ B: 10, h: 0.6, D: 2, nf: 0.5, qG: 20 });
  const R = calcularLosa(m);
  const u = 9.81 * 1.5, G = 100 * (25 * 0.6 + 20);
  ok(rel(R.U, u * 100) < 1e-9, `subpresión ${R.U.toFixed(1)} kN = ${u.toFixed(2)} kPa en 100 m²`);
  ok(rel(R.presiones.pmed, (G - u * 100) / 100) < 1e-6, `presión sobre el terreno neta: ${R.presiones.pmed.toFixed(2)} kPa`);
  ok(R.flotacion && rel(R.flotacion.FS, 0.9 * G / (u * 100)) < 1e-9 && R.flotacion.ok, `flotación 0,9·G/U = ${R.flotacion.FS.toFixed(2)}`);
  console.log('12 subpresión → U', R.U.toFixed(1), 'kN · σ', R.presiones.pmed.toFixed(2), 'kPa · FS flotación', R.flotacion.FS.toFixed(2));
}

/* 13 · pilotes bajo una losa rígida con carga uniforme: el reparto es el de las rigideces,
       n·K frente a k·A */
{
  const m = sencilla({ B: 10, h: 3, k: 5000, qG: 50 });
  m.subsuelo.pilotes = [{ x: 3, y: 5, D: 0.6, K: 200, Radm: 2000 }, { x: 7, y: 5, D: 0.6, K: 200, Radm: 2000 }];
  const R = calcularLosa(m);
  const reparto = 2 * 200000 / (2 * 200000 + 5000 * 100);
  ok(rel(R.repartoPilotes, reparto) < 0.01, `los pilotes llevan el ${(100 * R.repartoPilotes).toFixed(1)} % (rigideces: ${(100 * reparto).toFixed(1)} %)`);
  ok(rel(R.pilotes[0].Rcar, R.pilotes[1].Rcar) < 1e-6 && rel(R.C.CAR.sol.reaccion, R.C.CAR.total) < 1e-6, 'iguales por simetría y en equilibrio');
  console.log('13 pilotes → reparto', (100 * R.repartoPilotes).toFixed(1), '% · R', R.pilotes[0].Rcar.toFixed(0), 'kN cada uno');
}

/* 14 · muro rígido sobre una franja larga: viga flotante infinita, w0 = P·λ/(2·k·b),
       λ = (k·b/(4·EI))^¼, con EI la del muro más la de la franja */
{
  const k = 20000, P = 1000, Ecm = hormigon('HA-30').Ecm * 1000;
  const m = sencilla({ B: 40, L: 1, h: 0.3, k, peso: 0,
    pilares: [{ x: 20, y: 0.5, bx: 0.2, by: 0.2, G: P, Q: 0 }],
    lineas: [{ x0: 0, y0: 0.5, x1: 40, y1: 0.5, G: 0, Q: 0, t: 0.2, hw: 1.5 }] });
  const R = calcularLosa(m);
  const EI = Ecm * 0.2 * 1.5 ** 3 / 12 + Ecm * 0.3 ** 3 / 12;
  const lam = Math.pow(k / (4 * EI), 0.25), w0 = P * lam / (2 * k);
  const w = en(R.malla, R.C.CAR.sol, 20, 0.5).w;
  ok(R.vigas.length === 1 && rel(w, w0) < 0.03, `bajo la carga ${(w * 1000).toFixed(3)} mm frente a ${(w0 * 1000).toFixed(3)} mm`);
  const sin = calcularLosa({ ...m, cargas: { ...m.cargas, lineas: [] } });
  const lam0 = Math.pow(k / (4 * Ecm * 0.3 ** 3 / 12), 0.25), ws = en(sin.malla, sin.C.CAR.sol, 20, 0.5).w;
  ok(rel(ws, P * lam0 / (2 * k)) < 0.03, `sin el muro, ${(ws * 1000).toFixed(2)} mm frente a ${(P * lam0 / (2 * k) * 1000).toFixed(2)} mm de la franja sola`);
  console.log('14 muro rígido → w', (w * 1000).toFixed(3), 'mm frente a', (w0 * 1000).toFixed(3));
}

/* 15 · momento de la cara bajo los pilares: dentro de la huella nada pasa del valor de la cara */
{
  const m = modeloPorDefecto();
  const Rc = calcularLosa(m);
  const Rp = calcularLosa({ ...m, normativa: { ...m.normativa, picos: 'pico' } });
  const xbC = Rc.arm.capas.find(c => c.id === 'xb'), xbP = Rp.arm.capas.find(c => c.id === 'xb');
  ok(Rc.picos.length === 6 && Rc.picos.every(p => p.cara <= p.pico + 1e-9) && xbC.AsMax < xbP.AsMax,
     `con el de la cara, As inferior ${xbC.AsMax.toFixed(0)} frente a ${xbP.AsMax.toFixed(0)} mm²/m con el de pico`);
  console.log('15 picos → P2', Rc.picos[1].pico.toFixed(0), '→', Rc.picos[1].cara.toFixed(0), 'kN·m/m');
}

/* 16 · β con momentos en un pilar interior (6.38, 6.41): pilar 0,4 × 0,4, d 0,55, M/V = 0,1 m
       u1 = 1,6 + 4π·0,55 = 8,512; W1 = 0,08 + 0,16 + 0,88 + 4,84 + 1,382 = 7,342; k = 0,6 */
{
  const H = hormigon('HA-30'), p = { x: 0, y: 0, bx: 0.4, by: 0.4 };
  const r = punzonamiento({ p, VEd: 2000, M: { x: 200, y: 0 }, presion: () => 0, pesoLosa: 0, dentro: () => true, d: 0.55, rho: 0.006, H });
  const u1 = 1.6 + 4 * Math.PI * 0.55, W1 = 0.08 + 0.16 + 4 * 0.4 * 0.55 + 16 * 0.55 ** 2 + 2 * Math.PI * 0.55 * 0.4;
  ok(r.betaMomentos && rel(r.beta, 1 + 0.6 * 0.1 * u1 / W1) < 0.005, `β ${r.beta.toFixed(4)} frente a ${(1 + 0.6 * 0.1 * u1 / W1).toFixed(4)}`);
  console.log('16 β con momentos →', r.beta.toFixed(4));
}

/* 17 · armadura de punzonamiento (6.52): Asw = (vEd − 0,75·vRd,c)·u1·d/(1,5·(d/sr)·fywd,ef),
       fywd,ef = 250 + 0,25·d; el hormigón solo basta en u_out */
{
  const H = hormigon('HA-30'), p = { x: 0, y: 0, bx: 0.4, by: 0.4 }, d = 0.55;
  const r = punzonamiento({ p, VEd: 2800, presion: () => 0, pesoLosa: 0, dentro: () => true, d, h: 0.62, rho: 0.008, H, phiCerco: 12, fyk: 500 });
  const A = r.armadura, fyw = 250 + 0.25 * 550;
  const Asw = (A.vEd1 - 0.75 * r.vbase) * A.u1 * 1000 * 550 / (1.5 * (d / (0.75 * d)) * fyw);
  ok(!r.sinArmadura && A && r.ok && rel(A.Asw, Asw) < 1e-9 && A.ramas * Math.PI * 36 >= Asw - 1e-6 && A.vRdcs >= A.vEd1 - 1e-9,
     `${A.ramas} ramas Ø12 por perímetro (Asw ${A.Asw.toFixed(0)} mm²), vRd,cs ${A.vRdcs.toFixed(3)} ≥ vEd ${A.vEd1.toFixed(3)} MPa`);
  const uOut = 1.6 + 2 * Math.PI * A.aOut;
  ok(r.beta * 2800 / (uOut * d) / 1000 <= r.vbase + 1e-6 && A.aFin <= A.aOut - 1.5 * d + 1e-9,
     `u_out a ${A.aOut.toFixed(2)} m de la cara; el último perímetro, 1,5d antes`);
  console.log('17 cercos →', A.ramas, 'ramas ×', A.perimetros, 'perímetros a', A.sr.toFixed(3), 'm ·', A.kg.toFixed(1), 'kg');
}

/* 18 · consolidación de una arcilla normalmente consolidada bajo una losa muy ancha:
       Δσ ≈ q, s = Σ Cc/(1+e0)·Δz·log((σ′0 + q)/σ′0) */
{
  const { consolidacion } = await import('../src/js/core/losa/consolidacion.js');
  const arcilla = [{ n: 'Arena', dr: 'gran', e: 1, g: 18, gs: 20, phi: 30, c: 0, cu: 0 },
                   { n: 'Arcilla', dr: 'coh', e: 4, g: 19, gs: 19, phi: 25, c: 10, cu: 50, Cc: 0.3, e0: 0.9, OCR: 1, E: 6, nu: 0.3 },
                   { n: 'Grava', dr: 'gran', e: 20, g: 21, gs: 21, phi: 38, c: 0, cu: 0, E: 200 }];
  const malla = { elementos: [{ x0: -50, y0: -50, a: 100, b: 100, frac: 1 }] };
  const q = 18 + 80;                                                   // contacto con 80 kPa netos a 1 m
  const r = consolidacion({ malla, presion: Float64Array.from([q]), estratos: arcilla, nf: 50, D: 1, puntos: [{ x: 0, y: 0, w: 0 }] });
  let s = 0;
  for (let k = 0; k < 400; k++) { const z = 1 + (k + 0.5) * 0.01, s0 = 18 + 19 * (z - 1); s += 0.3 / 1.9 * 0.01 * Math.log10((s0 + 80) / s0); }
  ok(rel(r.puntos[0].sOed, s) < 0.02, `asiento edométrico ${(r.puntos[0].sOed * 1000).toFixed(1)} mm frente a ${(s * 1000).toFixed(1)} mm`);
  ok(r.superaSigmaP.includes('Arcilla'), 'normalmente consolidada: la carga supera la preconsolidación y se avisa');
  console.log('18 consolidación →', (r.puntos[0].sOed * 1000).toFixed(1), 'mm frente a', (s * 1000).toFixed(1));
}

/* 19 · plano de armado y cortes: cada nodo que necesita refuerzo queda dentro de una
       zona de su capa; el corte por un pilar da su mismo asiento */
{
  const { corte } = await import('../src/js/core/losa/cortes.js');
  const R = calcularLosa(modeloPorDefecto());
  let fuera = 0, nec = 0;
  R.arm.capas.forEach(c => c.req.forEach((As, k) => {
    if (!(As > R.arm.base.As + 1e-6)) return;
    nec++;
    const nd = R.malla.nodos[k];
    if (!R.plano.zonas.some(z => z.capa === c.id && nd.x >= z.x0 - 1e-6 && nd.x <= z.x1 + 1e-6 && nd.y >= z.y0 - 1e-6 && nd.y <= z.y1 + 1e-6)) fuera++;
  }));
  ok(nec > 0 && fuera === 0, `los ${nec} nodos con refuerzo caen dentro de sus ${R.plano.zonas.length} zonas`);
  const z = R.plano.zonas[0];
  ok(z.barras === Math.floor(((z.dir === 'x' ? z.y1 - z.y0 : z.x1 - z.x0)) / (z.s / 100) + 1e-9) + 1, 'barras de una zona: su ancho entre la separación, más una');
  const c = corte(R, 'x', 2);
  const i = c.s.findIndex(s => Math.abs(s - 7) < 1e-9);
  ok(i >= 0 && Math.abs(c.w[i] - R.tablaPilares[1].w * 1000) < 1e-6, 'el corte por y = 2 pasa por P2 con su asiento');
  console.log('19 plano →', R.plano.zonas.length, 'zonas ·', R.plano.kg.toFixed(0), 'kg de refuerzo');
}

/* 20 · deslizamiento con cortantes en los pilares: FS = N·tan(¾·φ′)/H (CTE 4.2.3.1) */
{
  const m = sencilla({ B: 10, h: 0.6, qG: 10, pilares: [{ x: 5, y: 5, bx: 0.4, by: 0.4, G: 800, Q: 0, HxG: 150, HyQ: 80 }] });
  m.estratos = [{ n: 'Arena', dr: 'gran', e: 30, g: 18, gs: 20, phi: 32, c: 0, cu: 0, N: 25, E: 40, nu: 0.3 }];
  const R = calcularLosa(m);
  const N = 800 + 100 * (25 * 0.6 + 10), FS = N * Math.tan(0.75 * 32 * Math.PI / 180) / Math.hypot(150, 80);
  ok(R.desliz && rel(R.desliz.FS, FS) < 1e-9, `FS ${R.desliz.FS.toFixed(3)} frente a ${FS.toFixed(3)}`);
  console.log('20 deslizamiento → FS', R.desliz.FS.toFixed(2));
}

/* 21 · un proyecto del esquema 1 se abre con lo nuevo vacío */
{
  const mig = migrar({ modulo: 'losa', esquema: 1, geom: { h: 0.7, partes: [{ x0: 0, y0: 0, x1: 8, y1: 6 }] }, estratos: modeloPorDefecto().estratos });
  ok(mig.esquema === 2 && Array.isArray(mig.geom.poligono) && Array.isArray(mig.geom.zonas) && Array.isArray(mig.subsuelo.pilotes)
     && mig.normativa.picos === 'cara' && mig.material.phiPunz === 10, 'esquema 1 → 2: polígono, zonas, pilotes y criterios nuevos');
  console.log('21 migración → esquema', mig.esquema);
}

console.log(`\n${total - fallos}/${total} comprobaciones correctas`);
process.exit(fallos ? 1 : 0);
