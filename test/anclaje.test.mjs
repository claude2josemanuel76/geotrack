/* Pruebas de los apoyos: tirantes y su anclaje en el terreno, bloque de
   Kranz, codales y viga de atado. Ejecutar con: npm test */
import { cargarFabrica } from './catalogos-prueba.mjs';
cargarFabrica();
import { calcularTirante, anguloRecomendado, planoRotura, tauLimite,
         aptoParaBulbo, bloqueKranz, CORDON } from '../src/js/core/anclaje.js';
import { calcularCodales, pandeoBarra } from '../src/js/core/codal.js';
import { VIGAS } from '../src/js/core/catalogos.js';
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
/* GT-09 (R12): el esfuerzo que se compara es la carga mayorada Pd = F·PN, no N */
ok(Math.abs(T.Rd - T.Pd) < 0.5, 'la longitud se ajusta para que Ra,d iguale al esfuerzo mayorado');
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

/* 11 · bloque de Kranz: el conjunto anclado */
const anclada = (H = 6) => {
  const m = modeloPorDefecto();
  m.geom.H = H; m.geom.Lm = 24;
  m.geom.apoyos = [{ z: 1.5, tipo: 'anclaje', k: 20000 }];
  return calcular(m);
};
const RK = anclada();
ok(RK.kranz && RK.kranz.niveles.length === 1, 'con tirante tiene que haber bloque de Kranz');
const k1 = RK.kranz.niveles[0];
ok(k1.W > 0 && k1.Apos > 0, 'peso y esfuerzo posible positivos');
ok(k1.xM > 0 && k1.zM > RK.tirantes.lista[0].z,
   'el bloque llega al centro del bulbo, más hondo que la cabeza');
ok(Math.abs(k1.FS - k1.Apos / k1.A) < 1e-9, 'la seguridad es el cociente de los dos esfuerzos');
ok(RK.dic.R.some(x => x.c.includes('Kranz')), 'el dictamen comprueba el conjunto anclado');
console.log('11 Kranz → bloque de', f2(k1.xM), 'm · plano', f1(k1.theta) + '° · W', f1(k1.W),
  'kN/m · Apos', f1(k1.Apos), 'frente a', f1(k1.A), '· FS', f2(k1.FS));

/* 12 · el bloque responde a la geometría como debe */
const comunK = { P: RK.gob.P, dz: 0.05, estratos: RK.estratos, nfT: RK.inp.nfT, q: RK.inp.q,
  zPie: RK.inp.H + RK.D, phi: 30, c: 0, beta: 25, zM: 4, A: 50 };
const cortoK = bloqueKranz({ ...comunK, xM: 3 });
const largoK = bloqueKranz({ ...comunK, xM: 9 });
ok(largoK.W > cortoK.W, 'un bloque más largoK pesa más');
ok(largoK.Apos > cortoK.Apos, 'y por tanto puede dar más esfuerzo');
ok(cortoK.Apos === 0, 'un bloque que no se sostiene ni vacío no da esfuerzo posible');
ok(bloqueKranz({ ...comunK, xM: 6, c: 30 }).Apos > bloqueKranz({ ...comunK, xM: 6 }).Apos,
   'la cohesión del plano suma');
ok(RK.kranz.exigido === 1.3, 'en obra provisional se admite 1,3');
console.log('12 sensibilidad → Apos', f1(cortoK.Apos), 'con 3 m y', f1(largoK.Apos), 'con 9 m');

/* 13 · codales: perfil, separación y cuántos por metro */
const conCodal = (luz, sep) => {
  const m = modeloPorDefecto();
  m.geom.H = 5; m.geom.Lm = 30;
  m.geom.apoyos = [{ z: 1.2, tipo: 'codal', k: 1e6 }];
  m.codal = { ...m.codal, luz, sep: sep || 0 };
  return calcular(m);
};
const RC = conCodal(8);
const c1 = RC.codales.niveles[0];
ok(RC.codales && !c1.nula, 'con codal tiene que salir perfil');
ok(c1.N <= c1.NbRd * 1.001 && c1.cumple, 'el axil no puede pasar de la resistencia a pandeo');
/* IX-01 (Auditoría IX): el axil es el del apoyo más cargado de la viga de atado continua */
ok(Math.abs(c1.Nmed - c1.Rh * c1.sep) < 1e-6 && Math.abs(c1.N - c1.fApoyo * c1.Nmed) < 1e-6 && c1.fApoyo >= 1, 'el axil es la reacción del apoyo más cargado, f·R·s');
ok(Math.abs(c1.porMetro - 1 / c1.sep) < 1e-9, 'los codales por metro son la inversa');
ok(c1.n === Math.max(1, Math.ceil(Math.round(30 / c1.sep * 1e6) / 1e6)), 'el número sale de la longitud de pantalla: los apoyos de la viga de atado');
ok(RC.dic.R.some(x => x.c.includes('Pandeo del codal')), 'el dictamen comprueba el pandeo');
console.log('13 codal → ' + c1.perfil.nom + ' cada ' + f2(c1.sep) + ' m · ' + f2(c1.porMetro)
  + ' por metro · ' + c1.n + ' uds · ' + f1(c1.kgm) + ' kg/m de muro');

/* 14 · más luz, más pandeo y menos separación */
const corto2 = conCodal(4).codales.niveles[0];
const largo2 = conCodal(8).codales.niveles[0];
ok(largo2.chi < corto2.chi, 'con más luz el coeficiente de pandeo baja');
ok(largo2.kgm > corto2.kgm, 'y hace falta más acero por metro de muro');
ok(conCodal(8, 2).codales.niveles[0].sep === 2, 'la separación impuesta se respeta');
ok(conCodal(8, 2).codales.niveles[0].automatica === false, 'y consta como impuesta');
/* Con 12 m ningún perfil del catálogo baja de esbeltez 150: en obra eso se
   resuelve apeando el codal a media luz, no con una barra más. */
const Rlargo = conCodal(12).codales;
ok(Rlargo.niveles[0].nula, 'con 12 m de luz no debe proponerse ningún perfil');
ok(Rlargo.avisos.some(x => x.includes('media luz')), 'y hay que decir por dónde va la salida');
console.log('14 luz → 4 m: ' + corto2.perfil.nom + ' χ ' + f2(corto2.chi) + ' · 8 m: '
  + largo2.perfil.nom + ' χ ' + f2(largo2.chi) + ' · 12 m: ninguno, demasiado esbelto');

/* 15 · con separación libre se busca el acero mínimo, no el perfil más ligero;
       el axil útil es el del pandeo descontada la flexión del peso propio:
       Nb,Rd·(1 − M/MRd), con M = p·L²/8 */
const libre = conCodal(8).codales.niveles[0];
const mejorAMano = VIGAS.map(v => {
  const pb = pandeoBarra(v, 8, 275 / 1.5, 275);
  const M = v.kg * 9.81 / 1000 * 64 / 8, MRd = v.Wy * 275 / 1.5 / 1000;
  const sep = Math.min(pb.NbRd * (1 - M / MRd) / libre.Rh, 6);
  return sep >= 0.99 && pb.lambda <= 150 ? { v, sep, kgm: v.kg * 8 / sep } : null;
}).filter(Boolean).sort((a, b) => a.kgm - b.kgm)[0];
ok(mejorAMano && mejorAMano.v.nom === libre.perfil.nom,
   'debe elegirse el de menos kg por metro de muro, que es ' + (mejorAMano || {}).v?.nom);
ok(VIGAS.some(v => v.kg < libre.perfil.kg),
   'el caso de prueba tiene perfiles más ligeros que el elegido, que es lo interesante');
console.log('15 óptimo → ' + libre.perfil.nom + ' con ' + f1(libre.kgm)
  + ' kg/m frente al más ligero del catálogo');

/* 16 · viga de atado */
const RA = conCodal(8);
const a1 = RA.atado.niveles[0];
ok(RA.atado.usar && !a1.nula, 'con apoyos tiene que salir viga de atado');
/* Auditoría VIII (VIII-02, criterio del usuario 2026-12-14): viga continua en toda la pantalla, con vuelos */
{ const e = a1.esquema, qq = a1.q, ss = a1.s;
  ok(e && e.n >= 1 && Math.abs(e.L - (e.n - 1) * ss - 2 * e.a) < 1e-9, 'apoyos centrados con vuelos iguales');
  ok(Math.abs(a1.M - Math.max(a1.Mapoyo, a1.Mvano)) < 1e-9 && a1.Mapoyo + 1e-9 >= Math.max(qq * e.a * e.a / 2, qq * ss * ss / 10) && a1.Mvano + 1e-9 >= qq * ss * ss / 14, 'M es el mayor y cubre el vuelo, q·a²/2, y el tramo interior, q·s²/10');
  ok(Math.abs(a1.V - a1.Vapoyo) < 1e-12 && a1.V + 1e-9 >= Math.max(qq * e.a, 0.6 * qq * ss), 'un solo cortante, el comprobado, que cubre el vuelo');
  /* independiente: viga de dos vanos iguales sin vuelos (L = 2s, apoyos en 0, s, 2s): M apoyo = q·s²/8, V = 5/8·q·s */
  const { vigaContinua } = await import('../src/js/core/atado.js');
  const b2 = vigaContinua(10, 2, 4 + 1e-4);   // 3 apoyos con vuelos de 0,05 mm
  ok(b2.n === 3 && Math.abs(b2.Mapoyo - 10 * 4 / 8) < 1e-3 && Math.abs(b2.V - 0.625 * 20) < 1e-3 && Math.abs(b2.Mvano - 9 / 128 * 40) < 1e-3,
    'dos vanos sin vuelos: q·s²/8, 9/128·q·s² y 5/8·q·s'); }
ok(a1.sig <= a1.sadm * 1.001 && a1.cumple, 'la sección elegida tiene que cumplir');
ok(Math.abs(a1.sig - a1.M * 1000 / a1.viga.Wy) < 1e-6, 'la tensión sale del eje fuerte, Wy');
ok(Math.abs(a1.s - RA.codales.niveles[0].sep) < 1e-9,
   'la separación de la viga es la de los codales que ata');
console.log('16 atado → ' + a1.viga.nom + ' · q ' + f1(a1.q) + ' kN/m · s ' + f2(a1.s)
  + ' m · M ' + f1(a1.M) + ' kN·m · σ ' + f1(a1.sig) + '/' + f1(a1.sadm) + ' MPa');

/* 17 · sin viga de atado hay que avisar: el modelo la da por supuesta */
const sinAtado = (() => {
  const m3 = modeloPorDefecto();
  m3.geom.H = 5; m3.geom.Lm = 30;
  m3.geom.apoyos = [{ z: 1.2, tipo: 'codal', k: 1e6 }];
  m3.atado = { ...m3.atado, usar: false };
  return calcular(m3);
})();
ok(sinAtado.atado && sinAtado.atado.usar === false, 'se respeta que no haya viga');
ok(sinAtado.atado.avisos.some(x => x.includes('muelle repartido')),
   'y se advierte de que el apoyo repartido la necesita');
ok(sinAtado.dic.R.some(x => x.c === 'Viga de atado' && x.info),
   'el dictamen lo recoge como informativo, no como incumplimiento');
const RT = anclada();
ok(Math.abs(RT.atado.niveles[0].s - RT.tirantes.lista[0].sh) < 1e-9,
   'con tirantes la separación de la viga es la de los tirantes');
console.log('17 sin viga → avisado · con tirantes la separación es '
  + f2(RT.atado.niveles[0].s) + ' m');

/* 18 · pantalla corrida: más apoyos acortan la hinca y la estabilidad global la alarga;
        un tirante con el bloque de Kranz corto se alarga hasta cumplir */
const corrida = (H, apoyos, extra = {}) => {
  const m4 = modeloPorDefecto();
  m4.geom.H = H; m4.geom.apoyos = apoyos;
  m4.agua = { nfT: 2, nfI: 0.5 }; m4.cargas.q = 10;
  m4.obra.elem = 'Pantalla provisional de contención';
  return calcular({ ...m4, ...extra });
};
const dosCodales = [{ z: 0.3, tipo: 'codal', k: 1e6 }, { z: 1.7, tipo: 'codal', k: 1e6 }];
const c2 = corrida(3, dosCodales);
ok(!!c2.alargada && c2.alargada.FSeq < c2.EX.glo && c2.D > c2.alargada.Deq,
   'dos codales: la hinca del equilibrio no llega a la global y se alarga');
ok(c2.glob.crit.FS >= c2.EX.glo - 1e-9, 'con la hinca alargada la global cumple');
const c2v = corrida(3, dosCodales, { verif: { activa: true, L: 4.5, s: null } });
ok(c2v.modoVerif && !c2v.alargada && Math.abs(c2v.D - 1.5) < 1e-6, 'al verificar una longitud dada no se alarga');
/* GT-09 (R12): con Pd = 1,20·PN el bulbo de 2,5 m de separación ya pasa Kranz; con 1,5 m sigue haciendo falta alargar */
const t1 = corrida(5, [{ z: 1.0, tipo: 'anclaje', k: 1e5 }], { anclaje: { ...modeloPorDefecto().anclaje, sh: 1.5 } });
ok(t1.kranz && t1.kranz.exigido === 1.3, 'obra provisional: Kranz exige 1,30');
ok(t1.kranz && t1.kranz.cumple && t1.kranz.FS >= 1.3, 'el bloque de Kranz cumple tras alargar el tirante');
const t1a = t1.tirantes && t1.tirantes.lista[0];
ok(t1a && t1a.porKranz && t1a.Lw > t1a.porKranz.LwCuna, 'la longitud libre se ha alargado por Kranz');
ok(t1a && t1a.avisos.some(a => a.includes('Kranz')), 'y el tirante lo avisa');
console.log('18 corrida → dos codales D ' + f2(c2.alargada && c2.alargada.Deq) + ' → ' + f2(c2.D)
  + ' m · tirante libre ' + f2(t1a && t1a.porKranz && t1a.porKranz.LwCuna)
  + ' → ' + f2(t1a && t1a.Lw) + ' m, Kranz ' + f2(t1.kranz && t1.kranz.FS));

console.log(`\n${total - fallos}/${total} comprobaciones correctas`);
process.exit(fallos ? 1 : 0);
