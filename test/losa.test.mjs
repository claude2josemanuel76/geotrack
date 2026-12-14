/* Pruebas del módulo de losas de cimentación. Ejecutar con: npm test
   Cada número se comprueba contra una solución exacta o un cálculo a mano. */
import { cargarFabrica } from './catalogos-prueba.mjs';
cargarFabrica();
import { generarMalla, areaLosa, dentroDeLosa } from '../src/js/core/losa/malla.js';
import { calcularPlaca, localizar, esfuerzosEn } from '../src/js/core/losa/placa.js';
import { tensionEsquina, parametrosDelPerfil, deformabilidad, balastoDePlaca, categoriaExplanada,
         hundimientoLosa, constantesKuklik } from '../src/js/core/losa/subsuelo.js';
import { woodArmer, punzonamiento } from '../src/js/core/losa/armado.js';
import { modeloPorDefecto, migrar, validar, ESQUEMA } from '../src/js/core/losa/modelo.js';
import { calcularLosa, cantoCumple, esquinasSingulares } from '../src/js/core/losa/calculo.js';
import { plantaDe } from '../src/js/core/losa/planta.js';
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
  const K = constantesKuklik(E, nu, P.H, 5);
  ok(P.b === 5 && rel(P.C1, K.C1) < 1e-12 && rel(P.C2, K.C2) < 1e-12, `terreno uniforme: C1 y C2 de Kuklík con 2b = 10 m y H ${P.H.toFixed(2)} m`);
  /* Kuklík: en una zapata muy ancha C1 tiende a Eoed/H (con la serie completa); C2 queda
     por debajo de G·H/3, la cota de Vlasov con la flecha lineal */
  const ancha = constantesKuklik(E, nu, 10, 1e5, 4000);
  ok(rel(ancha.C1, Eoed / 10) < 2e-3 && ancha.C2 < G * 10 / 3, `zapata muy ancha: C1 ${ancha.C1.toFixed(0)} frente a Eoed/H ${(Eoed / 10).toFixed(0)}; C2 ${ancha.C2.toFixed(0)} < G·H/3 ${(G * 10 / 3).toFixed(0)}`);
  /* con H/b fijo, C1·H y C2/H son proporcionales a E: la escala de las series */
  const k1 = constantesKuklik(10000, 0.3, 8, 4), k2 = constantesKuklik(20000, 0.3, 16, 8);
  ok(rel(k2.C1 * 16, 2 * k1.C1 * 8) < 1e-12 && rel(k2.C2 / 16, 2 * k1.C2 / 8) < 1e-12, 'C1·H y C2/H dependen de E y de H/b');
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
  ok(rel(R.A, 140) < 1e-12 && R.malla.nodos.every(n => dentroDeLosa(plantaDe(m.geom), n.x, n.y)), 'área 14 × 10 y nodos dentro de la losa');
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
  m.geom = { ...m.geom, forma: 'rect', Lx: o.B || 10, Ly: o.L || o.B || 10, h: o.h || 0.6, D: o.D ?? 1, malla: o.malla || 0.5 };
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
  /* reparto lineal con la excentricidad: σmáx = N/A + M·(B/2)/I, con N = 1000 + 25·3·100 */
  const sLin = 8500 / 100 + M * 5 / (B ** 4 / 12);
  ok(rel(R.presiones.pmaxLineal, sLin) < 0.005 && R.presiones.pmax >= R.presiones.pmed, `σmáx lineal ${R.presiones.pmaxLineal.toFixed(2)} frente a ${sLin.toFixed(2)} kPa`);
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
  const m19 = modeloPorDefecto();
  m19.normativa.esquema = 'capas';
  const R = calcularLosa(m19);
  let fuera = 0, nec = 0;
  R.arm.capas.forEach(c => c.req.forEach((As, k) => {
    if (!(As > c.base.As + 1e-6)) return;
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

/* 21 · los proyectos anteriores se abren con la planta nueva */
{
  const mig = migrar({ modulo: 'losa', esquema: 1, geom: { h: 0.7, partes: [{ x0: 0, y0: 0, x1: 8, y1: 6 }] }, estratos: modeloPorDefecto().estratos });
  ok(mig.esquema === ESQUEMA && mig.geom.forma === 'rect' && mig.geom.Lx === 8 && mig.geom.Ly === 6 && Array.isArray(mig.geom.zonas)
     && Array.isArray(mig.subsuelo.pilotes) && mig.normativa.picos === 'cara' && mig.material.phiPunz === 10 && mig.normativa.esquema === 'auto',
     'esquema 1 → 3: un rectángulo desde el origen queda como planta rectangular');
  const v2 = migrar({ modulo: 'losa', esquema: 2, estratos: modeloPorDefecto().estratos, geom: {
    partes: [{ x0: 0, y0: 0, x1: 10, y1: 4 }, { x0: 0, y0: 4, x1: 6, y1: 8 }], huecos: [{ x0: 1, y0: 1, x1: 2, y1: 2 }],
    poligono: [], zonas: [{ x0: 4, y0: 1, x1: 6, y1: 3, h: 1.0 }], h: 0.7, D: 1, malla: 0.5 } });
  const G2 = plantaDe(v2.geom);
  ok(v2.geom.forma === 'rectangulos' && rel(areaLosa(G2), 40 + 24 - 1) < 1e-12 && v2.geom.zonas[0].x === 5 && v2.geom.zonas[0].bx === 2
     && G2.zonas[0].x0 === 4 && G2.zonas[0].x1 === 6 && validar(v2).length === 0,
     'esquema 2 → 3: varios rectángulos se conservan; huecos y zonas, por su centro y medidas');
  console.log('21 migración → esquema', mig.esquema, '·', v2.geom.forma);
}

/* 22 · formas de la planta: áreas y validación */
{
  const g = modeloPorDefecto().geom;
  const A = (o) => areaLosa(plantaDe({ ...g, ...o }));
  ok(rel(A({ forma: 'rect' }), 140) < 1e-12 && rel(A({ forma: 'L', a: 5, b: 4, lado: 'so' }), 140 - 20) < 1e-12
     && rel(A({ forma: 'T', a: 6, b: 4, lado: 'e' }), 4 * 10 + 6 * 10) < 1e-12 && rel(A({ forma: 'U', a: 4, b: 5, lado: 'n' }), 140 - 20) < 1e-12,
     'rectangular 140, en L 120, en T 100 y en U 120 m²');
  const L = plantaDe({ ...g, forma: 'L', a: 5, b: 4, lado: 'ne' });
  ok(!dentroDeLosa(L, 12, 9) && dentroDeLosa(L, 12, 3) && dentroDeLosa(L, 2, 9), 'en L con la esquina de arriba a la derecha recortada');
  ok(validar({ ...modeloPorDefecto(), geom: { ...g, forma: 'L', a: 15, b: 4 } }).length === 1
     && validar({ ...modeloPorDefecto(), geom: { ...g, forma: 'contorno', contorno: [{ x: 0, y: 0 }, { x: 4, y: 0 }] } }).length === 1,
     'un recorte mayor que el lado y un contorno de dos vértices no valen');
  const hz = plantaDe({ ...g, huecos: [{ x: 3, y: 4, bx: 2, by: 1 }] });
  ok(hz.huecos[0].x0 === 2 && hz.huecos[0].x1 === 4 && hz.huecos[0].y0 === 3.5 && rel(areaLosa(hz), 138) < 1e-12, 'hueco por su centro y medidas');
  /* esquinas singulares: la entrante de la L, las cuatro de un hueco y las de una zona de canto; no las salientes */
  const LL = plantaDe({ ...g, forma: 'L', Lx: 18, Ly: 12, a: 6, b: 5, lado: 'ne', huecos: [{ x: 5, y: 5, bx: 1, by: 1 }], zonas: [{ x: 8, y: 3, bx: 2, by: 2, h: 0.9 }] });
  const es = esquinasSingulares(LL), hay = (x, y, t) => es.some(s => Math.abs(s.x - x) < 1e-9 && Math.abs(s.y - y) < 1e-9 && s.tipo === t);
  ok(hay(12, 7, 'entrante') && hay(4.5, 4.5, 'entrante') && hay(5.5, 5.5, 'entrante') && hay(7, 2, 'zona') && hay(9, 4, 'zona')
     && !es.some(s => (s.x === 0 && s.y === 0) || (s.x === 18 && s.y === 7)) && es.length === 1 + 4 + 4,
     `esquinas singulares: la entrante de la L, las del hueco y las de la zona (${es.length})`);
  console.log('22 formas → L', A({ forma: 'L', a: 5, b: 4 }), '· T', A({ forma: 'T', a: 6, b: 4 }), '· U', A({ forma: 'U', a: 4, b: 5 }), 'm²');
}

/* 23 · momento bajo una carga en una losa grande sobre Winkler (Westergaard, carga interior
       repartida en un círculo de radio a): M = (1 + ν)·P/(4π)·(ln(l/b) + 0,6159), con
       l = (D/k)^¼ y b el radio equivalente de Westergaard */
{
  const nu = 0.2, h = 0.5, D = Dde(30e6, h, nu), k = 20000, P = 1000, c = 0.6;
  const M = generarMalla({ partes: [{ x0: 0, y0: 0, x1: 24, y1: 24 }], malla: 0.5 }, { pilares: [{ x: 12, y: 12, bx: c, by: c }] },
                         { refino: 0.1, radioRefino: 1.5 });
  /* la carga repartida en la huella del pilar, como en la losa */
  const n = 12, puntos = [];
  for (let i = 0; i < n; i++) for (let j = 0; j < n; j++) puntos.push({ x: 12 - c / 2 + (i + 0.5) * c / n, y: 12 - c / 2 + (j + 0.5) * c / n, P: P / (n * n) });
  const r = en(M, calcularPlaca(M, { D, nu, C1: k, C2: 0, puntos }), 12, 12);
  const l = Math.pow(D / k, 0.25), a = c / Math.sqrt(Math.PI);
  const b = a < 1.724 * h ? Math.sqrt(1.6 * a * a + h * h) - 0.675 * h : a;
  const Mw = (1 + nu) * P / (4 * Math.PI) * (Math.log(l / b) + 0.6159);
  ok(rel(r.mx, Mw) < 0.06 && rel(r.my, Mw) < 0.06, `Westergaard: m ${r.mx.toFixed(1)} frente a ${Mw.toFixed(1)} kN·m/m bajo la carga`);
  console.log('23 Westergaard, momento →', r.mx.toFixed(1), 'frente a', Mw.toFixed(1), 'kN·m/m');
}

/* 24 · armado simplificado: en la losa por defecto, el esquema elegido es el más sencillo
       que no pasa del acero del más ajustado más un 25 %, con la misma malla en x y en y */
{
  const R = calcularLosa(modeloPorDefecto());
  const a = R.arm, orden = ['unica', 'caras', 'refuerzo', 'capas'];
  const kgDe = e => a.comparacion.find(v => v.esquema === e);
  const masSencillos = orden.slice(0, orden.indexOf(a.esquema));
  ok(a.kg <= 1.25 * a.kgAjustado + 1e-6 && masSencillos.every(e => !kgDe(e).ok || kgDe(e).kg > 1.25 * a.kgAjustado),
     `esquema «${a.esquema}»: ${a.kg.toFixed(0)} kg frente a ${a.kgAjustado.toFixed(0)} kg del más ajustado`);
  const xy = ['inf', 'sup'].every(cara => { const cs = a.capas.filter(c => c.cara === cara); return cs[0].base === cs[1].base; });
  ok(xy && a.capas.every(c => c.ok && c.AsTotal >= c.AsMax - 1e-6), 'en cada cara la misma malla en x y en y, y todas las capas cumplen');
  const m2 = modeloPorDefecto(); m2.normativa.esquema = 'unica';
  const U = calcularLosa(m2);
  ok(U.arm.esquema === 'unica' && U.arm.mallas.inf === U.arm.mallas.sup && U.plano.zonas.length === 0, 'pedida la malla única, la misma en las cuatro capas y sin zonas');
  console.log('24 armado →', a.esquema, `abajo Ø${a.mallas.inf.phi}/${a.mallas.inf.s} · arriba Ø${a.mallas.sup.phi}/${a.mallas.sup.s} ·`,
    a.comparacion.map(v => `${v.esquema} ${v.kg.toFixed(0)}`).join(' · '), 'kg');
}

/* 25 · canto calculado: el menor de 5 en 5 cm con el que cumple la estructura */
{
  const m = modeloPorDefecto(); m.geom.canto = 'calcular'; m.geom.h = 0.9;
  const R = calcularLosa(m);
  const menos = calcularLosa({ ...m, geom: { ...m.geom, canto: 'verificar', h: Math.round((R.h - 0.05) * 100) / 100 } });
  ok(R.canto && R.canto.ok && cantoCumple(R, true) && !cantoCumple(menos, true),
     `canto ${R.h.toFixed(2)} m: cumple, y con ${(R.h - 0.05).toFixed(2)} m no (probados ${R.canto.probados.map(p => p.h).join(', ')})`);
  ok(R.punz.every(z => z.sinArmadura), 'sin cercos de punzonamiento, como se pidió');
  console.log('25 canto calculado →', R.h.toFixed(2), 'm en', R.canto.probados.length, 'cálculos');
}

/* ---------- tráfico rodado ---------- */
const { huellasDe, orientaciones, cargaTotal, galiboDe, validarVehiculo, simetricoAtras } = await import('../src/js/core/losa/vehiculos.js');
const { VEHICULOS } = await import('../src/js/core/catalogos.js');
const losaLibre = (Lx, Ly, h, k) => {
  const m = modeloPorDefecto();
  Object.assign(m.geom, { forma: 'rect', Lx, Ly, h, D: 0.5, malla: 0.5, canto: 'verificar', zonas: [], huecos: [] });
  m.cargas = { pilares: [], lineas: [], zonas: [], uniforme: { G: 0, Q: 0 } };
  Object.assign(m.subsuelo, { modelo: 'balasto', k, sinTraccion: false, borde: false });
  m.normativa.sadm = 500;
  return m;
};
const rueda = (P, l, b) => ({ id: 'r', nombre: 'Rueda', modo: 'huellas', phi: 1, psi2: 0, q: 0, huellas: [{ x: l / 2, y: 0, l, b, P }] });
const trafico = (vs, o = {}) => ({ activo: true, vehiculos: vs, zonas: [], direccion: 'ambas', margen: 0, pavimento: 0, paso: null, ...o });

/* 26 · vehículos: ruedas de los ejes, gemelas, gálibo, giros y el catálogo */
{
  const v = { nombre: 'Camión', modo: 'ejes', largo: 9, ancho: 2.55, phi: 1.2, psi2: 0.3, q: 0,
              ejes: [{ x: 1.3, P: 65, via: 2.05, l: 0.2, b: 0.3 }, { x: 6.3, P: 115, via: 1.85, gemelas: true, sep: 0.35, l: 0.2, b: 0.25 }] };
  const H = huellasDe(v);
  ok(H.length === 6 && Math.abs(cargaTotal(v) - 180) < 1e-9, 'un eje sencillo y uno de gemelas: 6 ruedas y 180 kN');
  ok(Math.abs(H[0].x - (4.5 - 1.3)) < 1e-9 && Math.abs(H[0].y - 1.025) < 1e-9 && Math.abs(H[2].P - 115 / 4) < 1e-9,
     'cada rueda en su sitio desde el centro del vehículo, y las gemelas con la cuarta parte del eje');
  const G = galiboDe(v), O = orientaciones(v);
  ok(G.largo === 9 && G.ancho === 2.55 && O.length === 4 && !simetricoAtras(v), 'gálibo dado, y cuatro giros porque no es igual delante y detrás');
  const o90 = O.find(o => o.ang === 90), h0 = o90.huellas[0];
  ok(Math.abs(h0.dx + H[0].y) < 1e-9 && Math.abs(h0.dy - H[0].x) < 1e-9 && h0.sx === H[0].b && h0.sy === H[0].l, 'girado 90°: la marcha en +y');
  ok(orientaciones(VEHICULOS.find(x => x.id === 'cte-e')).length === 2, 'el modelo del CTE, igual delante y detrás: dos giros');
  ok(VEHICULOS.length >= 30 && VEHICULOS.every(x => !validarVehiculo(x).length), `catálogo de fábrica: ${VEHICULOS.length} vehículos, todos válidos`);
  ok(validarVehiculo({ nombre: 'x', modo: 'ejes', ejes: [{ x: 1, P: 0, via: 1, l: 0.2, b: 0.2 }] }).length > 0, 'un eje sin carga no vale');
  console.log('26 vehículos →', VEHICULOS.length, 'en el catálogo');
}

/* 27 · una rueda en el interior: la envolvente es la del cálculo directo (huella repartida hasta el plano medio) */
let interior27 = 0;
{
  const L = 24, h = 0.3, k = 50000, P = 100;
  const m = losaLibre(L, L, h, k);
  m.trafico = trafico([rueda(P, 0.4, 0.4)], { margen: 2 });
  const R = calcularLosa(m), T = R.trafico, gQ = R.EX.gQ;
  let jc = 0, dm = 1e9;
  R.malla.nodos.forEach((nd, j) => { const d = Math.hypot(nd.x - L / 2, nd.y - L / 2); if (d < dm) { dm = d; jc = j; } });
  const H = hormigon(m.material.hormigon), D = Dde(H.Ecm * 1000, h, 0.2), e = 0.4 + h, pts = [];
  for (let a = 0; a < 4; a++) for (let b = 0; b < 4; b++) pts.push({ x: L / 2 - e / 2 + (a + 0.5) * e / 4, y: L / 2 - e / 2 + (b + 0.5) * e / 4, P: P / 16 });
  const c = en(R.malla, calcularPlaca(R.malla, { D, nu: 0.2, C1: k, C2: 0, puntos: pts }), L / 2, L / 2);
  interior27 = T.env.E[0][jc];
  ok(rel(interior27, gQ * c.mx) < 0.03, `momento bajo la rueda ${interior27.toFixed(2)} frente a γQ·${c.mx.toFixed(2)} kN·m/m del cálculo directo`);
  ok(rel(T.env.p[jc] - R.C.CAR.campos.nodo.p[jc], k * c.w) < 0.02, 'la presión bajo la rueda, k·w del cálculo directo');
  const z = R.punzRuedas.find(q => q.tipo === 'interior');
  ok(z && z.beta === 1 && rel(z.VEd, gQ * P) < 1e-9 && z.posicion === 'interior', 'punzonamiento de la rueda interior: VEd = γQ·φ·P y β = 1');
  console.log('27 rueda interior →', interior27.toFixed(2), 'kN·m/m frente a', (gQ * c.mx).toFixed(2), '·', T.tiempo, 'ms');
}

/* 28 · con las ruedas hasta el borde manda el borde; y fuera de la zona de circulación no hay nada */
{
  const L = 24, h = 0.3, k = 50000;
  const m = losaLibre(L, L, h, k);
  m.trafico = trafico([rueda(100, 0.4, 0.4)]);
  const R = calcularLosa(m), E = R.trafico.env.E;
  const mx = Math.max(...E[0], ...E[1]);
  ok(mx > 1.5 * interior27, `rueda en el borde: ${mx.toFixed(1)} kN·m/m, ${(mx / interior27).toFixed(2)} veces el interior`);
  const m2 = losaLibre(L, L, h, k);
  m2.trafico = trafico([rueda(100, 0.4, 0.4)], { zonas: [{ x: 3, y: 12, bx: 4, by: 20 }] });
  const R2 = calcularLosa(m2);
  let lejos = 0;
  R2.malla.nodos.forEach((nd, j) => { if (nd.x > 15) lejos = Math.max(lejos, R2.trafico.env.E[0][j], R2.trafico.env.p[j] - R2.C.CAR.campos.nodo.p[j]); });
  ok(lejos < 1e-6, 'solo por una zona a la izquierda: a la derecha la losa no lo nota');
  const m3 = losaLibre(6, 6, 0.3, k);
  m3.trafico = trafico([{ ...rueda(50, 0.2, 0.2), modo: 'ejes', huellas: [], ejes: [{ x: 0.1, P: 50, via: 8, l: 0.2, b: 0.2 }] }]);
  const R3 = calcularLosa(m3);
  ok(R3.trafico.vehiculos[0].sinSitio && R3.avisos.some(a => /no cabe/.test(a)), 'un eje de 8 m de vía no cabe en una losa de 6 m: se avisa');
  console.log('28 borde →', (mx / interior27).toFixed(2), 'veces el interior');
}

/* 29 · contraste con la fuerza bruta (todas las posiciones de la rejilla): el armado no se queda corto */
{
  const m = modeloPorDefecto();
  Object.assign(m.geom, { forma: 'L', Lx: 9, Ly: 7, a: 3, b: 2.5, lado: 'ne', h: 0.3, D: 0.5, malla: 0.5, canto: 'verificar',
    zonas: [], huecos: [{ x: 4.5, y: 4.0, bx: 1.0, by: 1.0 }] });
  m.cargas = { pilares: [{ x: 2, y: 2, bx: 0.4, by: 0.4, G: 300, Q: 100 }], lineas: [], zonas: [], uniforme: { G: 2, Q: 2 } };
  Object.assign(m.subsuelo, { modelo: 'balasto', k: 30000, sinTraccion: true, borde: false });
  m.normativa.sadm = 300;
  const fl = JSON.parse(JSON.stringify(VEHICULOS.find(x => x.id === 'fl2')));
  m.trafico = trafico([fl]);
  const t0 = Date.now(); const Rp = calcularLosa(m); const tp = Date.now() - t0;
  m.trafico = trafico([fl], { _exhaustivo: true });
  const Rb = calcularLosa(m);
  const razones = Rp.arm.capas.map((c, i) => c.AsMax / Math.max(Rb.arm.capas[i].AsMax, 1e-9));
  ok(razones.every(r => r >= 0.97 && r <= 1.25), `armado necesario frente a la fuerza bruta: ${razones.map(r => r.toFixed(3)).join(' · ')}`);
  const pp = Rp.trafico.vehiculos[0].punz, pb = Rb.trafico.vehiculos[0].punz;
  /* GT4-14 (Auditoría VI): el canto útil sale ahora del diámetro armado, que puede no ser el mismo
     en las dos búsquedas (Ø16 y Ø20 aquí); lo que se contrasta es la posición y la carga pésimas,
     y la tensión con el mismo canto */
  ok(pp && pb && rel(pp.VEd, pb.VEd) < 0.02 && Math.hypot(pp.x - pb.x, pp.y - pb.y) < 1e-6
     && rel(pp.vEd * pp.d, pb.vEd * pb.d) < 0.02, `punzonamiento bajo las ruedas: VEd ${pp.VEd.toFixed(1)} frente a ${pb.VEd.toFixed(1)} kN en la misma posición`);
  ok(Rp.trafico.vehiculos[0].posiciones < Rb.trafico.vehiculos[0].posiciones / 5, `${Rp.trafico.vehiculos[0].posiciones} posiciones en vez de ${Rb.trafico.vehiculos[0].posiciones}`);
  console.log('29 contraste →', razones.map(r => r.toFixed(3)).join(' · '), '·', tp, 'ms');
}

/* 30 · proyecto anterior sin tráfico, validación y canto calculado con tráfico */
{
  const ant = migrar({ modulo: 'losa', esquema: 3, geom: { forma: 'rect', Lx: 10, Ly: 8, h: 0.5, D: 1, malla: 0.5 } });
  ok(ant.esquema === ESQUEMA && ant.trafico && ant.trafico.activo === false && Array.isArray(ant.trafico.vehiculos), 'un proyecto del esquema 3 abre con el tráfico apagado');
  const m = modeloPorDefecto();
  m.trafico = trafico([]);
  ok(validar(m).some(e => /al menos un vehículo/.test(e)), 'con el tráfico encendido y sin vehículos, se avisa');
  m.trafico = trafico([JSON.parse(JSON.stringify(VEHICULOS.find(x => x.id === 'camion-3e')))]);
  m.geom.canto = 'calcular'; m.geom.h = 0.6;
  const R = calcularLosa(m), R0 = calcularLosa({ ...m, trafico: { ...m.trafico, activo: false } });
  ok(R.canto.ok && R.h >= R0.h - 1e-9 && cantoCumple(R, true), `canto con el camión ${R.h.toFixed(2)} m, sin él ${R0.h.toFixed(2)} m`);
  console.log('30 canto con tráfico →', R.h.toFixed(2), 'm (sin tráfico', R0.h.toFixed(2), 'm)');
}

console.log(`\n${total - fallos}/${total} comprobaciones correctas`);
process.exit(fallos ? 1 : 0);
