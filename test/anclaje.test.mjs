/* Pruebas del anclaje de los tirantes al terreno. Ejecutar con: npm test */
import { cargarFabrica } from './catalogos-prueba.mjs';
cargarFabrica();
import { calcularTirante, anguloRecomendado, planoRotura, tauLimite,
         aptoParaBulbo, CORDON } from '../src/js/core/anclaje.js';
import { calcular } from '../src/js/core/calculo.js';
import { modeloPorDefecto } from '../src/js/core/proyecto.js';

let fallos = 0, total = 0;
const ok = (cond, msg) => { total++; if (!cond) { fallos++; console.log('  FALLO:', msg); } };
const f1 = x => (x === null || x === undefined || !isFinite(x) ? '—' : x.toFixed(1).replace('.', ','));
const f2 = x => (x === null || x === undefined || !isFinite(x) ? '—' : x.toFixed(2).replace('.', ','));

console.log('HINCA Suite · tirantes anclados al terreno\n');

const ARENA = { n: 'Arena densa', dr: 'gran', e: 20, phi: 34, c: 0, cu: 0, N: 25 };
const ARCILLA = { n: 'Arcilla firme', dr: 'coh', e: 20, phi: 24, c: 15, cu: 90, N: 12 };
const BLANDA = { n: 'Arcilla blanda', dr: 'coh', e: 20, phi: 20, c: 5, cu: 25, N: 3 };

const base = (extra = {}) => ({
  z: 1.5, Rh: 150, zPie: 8, H: 6, beta: 25, sh: 2.5, dp: 150,
  tau: null, gA: 1.35, libreMin: 5, estratos: [ARENA], ...extra,
});

/* 1 · rozamiento presuntivo del bulbo */
ok(tauLimite(ARENA) === 200, 'arena densa N 25 → tope de 200 kPa');
ok(Math.abs(tauLimite(ARCILLA) - 45) < 1e-9, 'arcilla firme cu 90 → 45 kPa');
ok(tauLimite(BLANDA) === 25, 'la arcilla blanda cae al mínimo de 25 kPa');
ok(aptoParaBulbo(ARENA) && aptoParaBulbo(ARCILLA) && !aptoParaBulbo(BLANDA),
   'solo el terreno competente vale para bulbo');
console.log('1 rozamiento →', tauLimite(ARENA), '·', tauLimite(ARCILLA), '·', tauLimite(BLANDA), 'kPa');

/* 2 · la cuña activa sale de 45 + φ′/2 */
const pr = planoRotura([ARENA], 8);
ok(Math.abs(pr.theta - (45 + 34 / 2)) < 1e-9, 'con un solo estrato, 45 + φ′/2');
const pr2 = planoRotura([{ ...ARENA, e: 4 }, { ...ARCILLA, e: 10 }], 8);
ok(pr2.phi > 24 && pr2.phi < 34, 'con dos estratos, φ′ medio pesado por espesor');
console.log('2 cuña activa →', f1(pr.theta) + '° con arena ·', f1(pr2.theta) + '° con las dos');

/* 3 · el bulbo empieza por detrás de la cuña */
const T = calcularTirante(base());
const xBulbo = T.Lw * Math.cos(T.beta * Math.PI / 180);
const zBulbo = T.z + T.Lw * Math.sin(T.beta * Math.PI / 180);
const zPlano = T.zPie - xBulbo * Math.tan(T.theta * Math.PI / 180);
/* La cuña es el triángulo entre el muro, la superficie y el plano; un punto
   queda fuera —por detrás— cuando está por debajo de la recta del plano. */
ok(zBulbo > zPlano, 'el arranque del bulbo tiene que caer por detrás del plano de rotura');
ok(T.Lw >= T.aPlano + T.resguardo - 1e-9, 'la longitud libre lleva su resguardo');
console.log('3 longitud libre →', f2(T.Lw), 'm · corta la cuña a', f2(T.aPlano),
  'm y se le suman', f2(T.resguardo), 'm');

/* 4 · el esfuerzo crece con la separación y con la inclinación */
const N0 = calcularTirante(base({ sh: 2.0 })).N;
const N1 = calcularTirante(base({ sh: 4.0 })).N;
ok(Math.abs(N1 - 2 * N0) < 1e-6, 'al doblar la separación se dobla el esfuerzo');
ok(calcularTirante(base({ beta: 40 })).N > calcularTirante(base({ beta: 10 })).N,
   'cuanto más inclinado, más esfuerzo para el mismo empuje horizontal');
ok(Math.abs(calcularTirante(base({ beta: 0 })).N - 150 * 2.5) < 1e-6,
   'horizontal, el esfuerzo es la reacción por la separación');
console.log('4 esfuerzo → sh 2 m', f1(N0), 'kN · sh 4 m', f1(N1), 'kN');

/* 5 · el bulbo sale del arrancamiento, y lo que se comprueba es lo que se ejecuta */
ok(Math.abs(T.Rd - T.N) < 0.5, 'la longitud se ajusta para que Ra,d iguale al esfuerzo');
ok(Math.abs(T.Rk - Math.PI * (T.dp / 1000) * T.Lb * T.tau) < 1e-6,
   'el arrancamiento es el del bulbo que se dibuja');
ok(T.Ltot === T.Lw + T.Lb, 'la longitud total es la suma');
console.log('5 bulbo →', f2(T.Lb), 'm con τ', f1(T.tau), 'kPa · Ra,d', f1(T.Rd),
  'kN frente a N', f1(T.N), 'kN');

/* 6 · mínimos de EN 1537 */
const flojo = calcularTirante(base({ Rh: 15, sh: 1.5 }));
ok(flojo.Lb >= 3, 'el bulbo nunca baja de los 3 m de EN 1537');
ok(flojo.porMinimo && flojo.avisos.some(a => a.includes('mínimo de 3 m')),
   'y se avisa de que manda el mínimo');
ok(calcularTirante(base({ z: 7.5, zPie: 8, libreMin: 5 })).Lw >= 5,
   'la longitud libre nunca baja del mínimo');
console.log('6 mínimos → bulbo', f2(flojo.Lb), 'm · libre', f2(flojo.Lw), 'm');

/* 7 · un bulbo que no cabe o cae en terreno flojo no vale */
const largo = calcularTirante(base({ Rh: 400, sh: 4 }));
ok(largo.Lb > 10 && !largo.cumple, 'un bulbo de más de 10 m no se da por bueno');
ok(largo.avisos.some(a => a.includes('10 m')), 'y se dice por qué');
const malo = calcularTirante(base({ estratos: [BLANDA] }));
ok(!malo.cumple && malo.avisos.some(a => a.includes('terreno flojo')),
   'un bulbo en arcilla blanda no vale');
console.log('7 límites → bulbo largo', f1(largo.Lb), 'm · en blanda, rechazado');

/* 8 · inclinación recomendada: la más corta que agarra en terreno competente */
const dos = [{ ...BLANDA, e: 5 }, { ...ARENA, e: 20 }];
const rec = anguloRecomendado(base({ estratos: dos }));
const conRec = calcularTirante(base({ estratos: dos, beta: rec }));
ok(rec >= 15 && rec <= 45, 'la recomendación cae en el rango constructivo');
ok(!conRec.avisos.some(a => a.includes('terreno flojo')),
   'la inclinación recomendada lleva el bulbo a terreno competente');
console.log('8 inclinación recomendada →', rec + '° con 5 m de arcilla blanda encima');

/* 9 · tendón y rigidez */
ok(T.nCord === Math.max(1, Math.ceil(T.Ap / CORDON.A)), 'los cordones salen del área necesaria');
ok(T.Ap > 0 && T.kh > 0, 'área y rigidez positivas');
ok(calcularTirante(base({ beta: 45 })).kh < calcularTirante(base({ beta: 10 })).kh,
   'la rigidez horizontal baja con el coseno al cuadrado de la inclinación');
console.log('9 tendón →', T.nCord, 'cordones ·', f1(T.Ap), 'mm² · k', Math.round(T.kh), 'kN/m/m');

/* 10 · integrado en el cálculo: componente vertical sobre la pantalla */
const m = modeloPorDefecto();
m.geom.H = 6;
m.geom.apoyos = [{ z: 1.5, tipo: 'anclaje', k: 20000 }];
const R = calcular(m);
ok(R.tirantes && R.tirantes.lista.length === 1, 'el cálculo tiene que traer el tirante');
ok(Math.abs(R.vert.Vanc - R.tirantes.Nv) < 1e-9, 'la componente vertical entra en el equilibrio');
ok(Math.abs(R.vert.V - (R.vert.Vdesc + R.vert.peso + R.vert.Vanc)) < 1e-9,
   'y suma con el rozamiento del trasdós y el peso propio');
const sinT = (() => { const m2 = modeloPorDefecto(); m2.geom.H = 6;
  m2.geom.apoyos = [{ z: 1.5, tipo: 'codal', k: 20000 }]; return calcular(m2); })();
ok(!sinT.tirantes, 'con codal no hay tirantes que calcular');
ok(sinT.vert.V < R.vert.V, 'el codal no carga verticalmente la pantalla y el tirante sí');
ok(R.dic.R.some(x => x.c.includes('Arrancamiento del tirante')),
   'el dictamen comprueba el arrancamiento');
console.log('10 integración → vertical', f1(sinT.vert.V), 'kN/m con codal frente a',
  f1(R.vert.V), 'con tirante');

console.log(`\n${total - fallos}/${total} comprobaciones correctas`);
process.exit(fallos ? 1 : 0);
