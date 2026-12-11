/* Coherencia del dimensionado (docs/auditoria-calculo-3.12.1.md).
   Lo que el programa propone tiene que pasar sus propias comprobaciones, y
   verificar esa misma solución tiene que dar el mismo veredicto. Cada bloque
   reproduce uno de los hallazgos de la auditoría. Ejecutar con: npm test */
import { cargarFabrica } from './catalogos-prueba.mjs';
cargarFabrica();
import { SUELOS } from '../src/js/core/catalogos.js';
import { calcular, estabilidadGlobal, bishopFS } from '../src/js/core/calculo.js';
import { calcularFoso } from '../src/js/core/foso.js';
import { modeloPorDefecto as modeloHinca, migrar } from '../src/js/core/proyecto.js';
import { modeloPorDefecto as modeloMuro } from '../src/js/core/muro/modelo.js';
import { calcularMuro } from '../src/js/core/muro/calculo.js';
import { modeloPorDefecto as modeloZapata, caso } from '../src/js/core/zapata/modelo.js';
import { calcularZapata } from '../src/js/core/zapata/calculo.js';
import { modeloPorDefecto as modeloLosa } from '../src/js/core/losa/modelo.js';
import { calcularLosa } from '../src/js/core/losa/calculo.js';
import { abajo, arriba, pareja, minimo } from '../src/js/core/formato.js';
import { opciones } from '../src/js/core/variante.js';

let fallos = 0, total = 0;
const ok = (cond, msg) => { total++; if (!cond) { fallos++; console.log('  FALLO:', msg); } };
const clon = x => JSON.parse(JSON.stringify(x));
const f2 = x => x.toFixed(2);
const suelo = (n, e) => { const s = SUELOS.find(x => x.n === n); if (!s) throw new Error('suelo ' + n); return { ...clon(s), e }; };

console.log('HINCA Suite · coherencia del dimensionado\n');

const T = {
  granular: () => [suelo('Relleno antrópico suelto', 2), suelo('Arena media densa (SP/SW)', 4), suelo('Grava arenosa (GW)', 30)],
  cohesivo: () => [suelo('Relleno antrópico suelto', 1), suelo('Arcilla media (CL)', 4), suelo('Arcilla firme (CL/CH)', 30)],
};
const AG = { seco: { nfT: 40, nfI: 40 }, medio: { nfT: 2, nfI: 0.5 }, alto: { nfT: 0.5, nfI: 0 } };
function pantalla(H, t, agua, apoyos = [], cambia = m => m) {
  const m = modeloHinca();
  m.tipo = 'pantalla'; m.geom.H = H; m.estratos = T[t](); m.agua = clon(AG[agua]);
  m.geom.apoyos = apoyos;
  return cambia(m) || m;
}
const tir = z => ({ z, tipo: 'anclaje', k: 1e5 }), cod = z => ({ z, tipo: 'codal', k: 1e6 });
const fallan = R => R.dic.R.filter(x => !x.els && !x.info && !x.off && !x.recom && !x.ok).map(x => x.c);
/* la línea no puede decir «FS = 1,50 · ≥ 1,50» y No cumple, ni lo contrario; y si cumple,
   «246,3 kN frente a 246,2 kN» tampoco: lo escrito tiene que decir lo mismo que el veredicto */
const nume = t => +t.replace(',', '.');
function contradice(lineas) {
  return lineas.filter(x => {
    if (typeof x.v !== 'string' || typeof x.e !== 'string') return false;
    const a = /FS\s*=\s*(\d+(?:,\d+)?)/.exec(x.v), b = /^≥\s*(\d+(?:,\d+)?)/.exec(x.e.trim());
    if (a && b && (x.ok ? nume(a[1]) < nume(b[1]) : nume(a[1]) >= nume(b[1]))) return true;
    /* parejas «A … frente a … B»: si la línea cumple, A ≤ B (o A ≥ B cuando A es lo que resiste) */
    if (!x.ok) return false;
    const re = /([^\d]{0,14}?)(\d+(?:,\d+)?)[^\d]{0,14}?frente a[^\d]{0,14}?(\d+(?:,\d+)?)/g;
    for (let m; (m = re.exec(x.v));) {
      const resiste = /resiste|qh|posible|0,9·G|D =/.test(m[1]);
      const A = nume(m[2]), B = nume(m[3]);
      if (resiste ? A < B : A > B) return true;
    }
    return false;
  });
}

/* 1 · las cifras: lo que va contra «≥» se trunca, lo que va contra «≤» se sube */
{
  ok(abajo(1.4988) === '1,49', 'FS 1,4988 debería escribirse 1,49');
  ok(abajo(1.5) === '1,50' && abajo(1.5299999999999998) === '1,53', 'el truncado no debe comerse la representación binaria');
  ok(arriba(25.04, 1) === '25,1' && arriba(25, 1) === '25,0', 'lo pedido se redondea hacia arriba');
  ok(abajo(Infinity) === '∞', 'infinito');
  /* las dos cifras de una comprobación, juntas: si cumple, nunca se cruzan */
  ok(pareja(246.25, 246.28, true, 1).join(' / ') === '246,25 / 246,28', 'cumple por poco: más decimales, no «246,3 frente a 246,2»');
  ok(pareja(15.12, 207.3, true, 1).join(' / ') === '15,2 / 207,3', 'con holgura, el criterio conservador de siempre');
  ok(pareja(878.45, 864, false, 1).join(' / ') === '878,5 / 864,0', 'no cumple: hacia arriba y hacia abajo');
  ok(pareja(100.04, 100, true, 1).join(' / ') === '100,0 / 100,0', 'dentro de la tolerancia: se escriben iguales');
  ok(minimo(1.668, 1.6667, true).join(' / ') === '1,668 / 1,667', 'un FS exigido con más decimales');
  ok(minimo(1.7999, 1.8, false).join(' / ') === '1,79 / 1,80', 'FS que no llega');
  console.log('1 cifras → 1,4988 = «' + abajo(1.4988) + '» · 25,04 mm = «' + arriba(25.04, 1) + '»');
}

/* 2 · A1: sin perfil que aguante en ningún catálogo, aviso y no error */
{
  const m = pantalla(7, 'cohesivo', 'alto', [tir(1)], x => { x.acero.soloSBH = false; });
  let R = null, err = null;
  try { R = calcular(m); } catch (e) { err = e; }
  ok(!err, 'no debería dar error: ' + (err && err.message));
  ok(R && R.gob && R.gob.tab.perfil && !R.gob.tab.cumple, 'debería enseñar el más resistente con No cumple');
  ok(R && R.avisos.some(a => /Ningún perfil de tablestaca de los catálogos cargados aguanta/.test(a)), 'falta el aviso de que ningún perfil cumple');
  console.log('2 sin perfil que aguante →', R && R.gob.tab.perfil.nom, '· capacidad', R && R.dic.R.find(x => /Capacidad/.test(x.c)).v);
}

/* 3 · A9: con el catálogo propio, qué perfil de fuera valdría */
{
  const R = calcular(pantalla(5, 'granular', 'medio'));
  const a = R.avisos.find(x => /catálogo propio aguanta/.test(x));
  ok(!R.gob.tab.cumple && a && /Fuera del catálogo propio, el más ligero que cumple es/.test(a), 'debería decir qué perfil de fuera vale');
  console.log('3 catálogo propio →', R.gob.tab.perfil.nom, '·', a && a.replace(/^.*Fuera del catálogo propio, /, '').slice(0, 60));
}

/* 4 · A2: la hinca se alarga por la estabilidad global también en pantallas cortas */
{
  for (const ap of [[tir(1), tir(1.8)], [cod(0.5), cod(1.8)], [tir(1)]]) {
    const R = calcular(pantalla(3, 'granular', 'seco', ap));
    ok(R.glob.crit.FS >= R.EX.glo, 'H3 con ' + ap.length + ' apoyos: global ' + f2(R.glob.crit.FS) + ' < ' + R.EX.glo);
    ok(!R.avisos.some(a => /ni alargando/.test(a)), 'no debería decir «ni alargando» cuando con más hinca cumple');
  }
  const R = calcular(pantalla(3, 'granular', 'seco', [tir(1), tir(1.8)]));
  ok(R.alargada && R.alargada.Deq < R.D, 'debería constar el alargamiento');
  console.log('4 H3 con 2 tirantes → D', f2(R.alargada.Deq), '→', f2(R.D), '· FS global', f2(R.glob.crit.FS));
}

/* 5 · A3: el círculo crítico no queda por encima de una malla mucho más fina */
{
  const R = calcular(pantalla(7, 'granular', 'seco', [cod(0.5)]));
  const H = R.inp.H, toe = H + R.D;
  let fino = Infinity;
  for (let ix = -24; ix <= 24; ix++) for (let iy = 4; iy <= 40; iy++) {
    const xc = ix * H / 6, yc = iy * H / 20, Rm = Math.hypot(xc, yc + toe);
    for (let ir = 0; ir <= 12; ir++) { const r = bishopFS(R.inp, R.estratos, R.gob.P, xc, yc, Rm * (1 + 0.04 * ir) + 0.05, 40); if (r) fino = Math.min(fino, r.FS); }
  }
  const g = estabilidadGlobal(R.inp, R.estratos, R.gob.P, R.D).crit.FS;
  ok(g <= fino * 1.003, 'el FS global (' + f2(g) + ') no debería quedar por encima del de la malla fina (' + f2(fino) + ')');
  console.log('5 círculo crítico H7 → programa', g.toFixed(3), '· malla fina', fino.toFixed(3));
}

/* 6 · A7: con el enfoque 1, la pantalla mostrada vale para las dos combinaciones */
{
  for (const [H, t] of [[3, 'granular'], [5, 'cohesivo']]) {
    const m = pantalla(H, t, 'medio', [cod(0.5), cod(+(0.6 * H).toFixed(2))], x => { x.normativa = { ...x.normativa, marco: 'ec7', da: '1' }; });
    const R = calcular(m);
    const [c1, c2] = R.combinaciones;
    ok(Math.abs(c1.D - c2.D) < 0.005, `H${H}: las dos combinaciones deberían comprobarse con la misma hinca (${f2(c1.D)} y ${f2(c2.D)})`);
    const d11 = calcular({ ...m, normativa: { ...m.normativa, da: '1-1' } }).D;
    const d12 = calcular({ ...m, normativa: { ...m.normativa, da: '1-2' } }).D;
    ok(R.D >= Math.max(d11, d12) - 1e-6, `H${H}: la hinca mostrada (${f2(R.D)}) no puede ser menor que la de ninguna combinación (${f2(d11)}, ${f2(d12)})`);
    const cx = R.combinaciones.flatMap(c => contradice(c.dic.R)).concat(contradice(R.dic.R));
    ok(!cx.length, `H${H}: lo escrito contradice el veredicto: ${cx.map(x => x.c + ' ' + x.v).join('; ')}`);
    console.log(`6 enfoque 1 H${H} → 1-1 ${f2(d11)} · 1-2 ${f2(d12)} · mostrada ${f2(R.D)} (gobierna la ${R.combinacion})`);
  }
}

/* 7 · A8: el tirante que no cumple dice por qué */
{
  const R = calcular(pantalla(7, 'cohesivo', 'alto', [tir(1)]));
  const l = R.dic.R.filter(x => /Arrancamiento/.test(x.c) && !x.ok);
  ok(l.length && l.every(x => /bulbo de .* más de los 10 m|terreno flojo|no da el esfuerzo/.test(x.v)), 'la línea del tirante debería decir el motivo');
  console.log('7 tirante →', l.length ? l[0].v.slice(0, 110) : '(cumple)');
}

/* 8 · A11: sin carril que aguante, el dimensionado y la verificación enseñan el mismo, el más fuerte */
{
  const m = pantalla(5, 'granular', 'seco', [], x => { x.acero.elemento = 'carril'; });
  const R = calcular(m);
  const v = clon(m); v.verif = { activa: true, L: Math.ceil((5 + R.D) * 20) / 20, s: R.mejorCarril.s };
  const R2 = calcular(v);
  ok(R.mejorCarril.c.nom === R2.mejorCarril.c.nom, `dimensionado ${R.mejorCarril.c.nom} y verificación ${R2.mejorCarril.c.nom} deberían coincidir`);
  console.log('8 carril sin solución →', R.mejorCarril.c.nom, '/', R2.mejorCarril.c.nom);
}

/* 9 · A10: el desplazamiento en cabeza: se sugiere y, con la casilla, se adopta */
{
  /* con el catálogo propio no hay tablestaca que lo cumpla: se dice cuál de fuera valdría */
  const R0 = calcular(pantalla(3, 'granular', 'seco', [], x => { x.acero.porDesp = true; }));
  ok(R0.avisos.some(a => /ningún perfil del catálogo propio lo resuelve.*fuera del catálogo propio, PU 22/.test(a)),
     'con el catálogo propio debería decir qué perfil de fuera cumple el desplazamiento');
  const sin = x => { x.acero.soloSBH = false; };
  const R = calcular(pantalla(3, 'granular', 'seco', [], sin));
  const des = R.dic.R.find(x => /Desplazamiento/.test(x.c));
  ok(!des.ok && R.avisos.some(a => /Con PU 22 .* se cumpliría; si hay edificios/.test(a)), 'debería sugerir el perfil que cumple el desplazamiento');
  const con = x => { x.acero.soloSBH = false; x.acero.porDesp = true; };
  const R2 = calcular(pantalla(3, 'granular', 'seco', [], con));
  const des2 = R2.dic.R.find(x => /Desplazamiento/.test(x.c));
  ok(des2.ok && R2.porDesp && R2.gob.tab.perfil.nom === 'PU 22' && R2.dic.todo,
     'con la casilla debería adoptar PU 22, que cumple el desplazamiento y lo demás');
  const v = clon(pantalla(3, 'granular', 'seco', [], con));
  v.verif = { activa: true, L: Math.ceil((3 + R2.D) * 20) / 20 };
  const R3 = calcular(v);
  /* con la longitud redondeada hacia arriba puede salir otro del mismo peso (PU 22 o GU 22N, 110 kg/m²) */
  ok(R3.gob.tab.perfil.peso <= R2.gob.tab.perfil.peso + 1e-9 && R3.dic.R.find(x => /Desplazamiento/.test(x.c)).ok && R3.dic.todo,
     'la verificación debería dar un perfil igual de ligero y cumplir');
  /* con apoyos: el perfil más rígido tiene que seguir aguantando sus propios esfuerzos */
  const R4 = calcular(pantalla(5, 'cohesivo', 'medio', [cod(0.5)], con));
  ok(R4.gob.tab.cumple, 'con codal y la casilla, el perfil adoptado tiene que aguantar');
  console.log('9 desplazamiento →', R.gob.tab.perfil.nom, des.v, '· con la casilla', R2.gob.tab.perfil.nom, des2.v);
}

/* 10 · ida y vuelta en la hinca: lo dimensionado, verificado, dice lo mismo */
{
  let n = 0, mal = [];
  const casos = [];
  for (const H of [3, 5]) for (const t of ['granular', 'cohesivo']) for (const agua of ['seco', 'medio'])
    for (const ap of [[], [cod(0.5)], [tir(1)], [cod(0.5), cod(+(0.6 * H).toFixed(2))]]) casos.push([H, t, agua, ap]);
  for (const [H, t, agua, ap] of casos) {
    const m = pantalla(H, t, agua, ap);
    const R = calcular(m);
    if (!R.gob) continue;
    const v = clon(m); v.verif = { activa: true, L: Math.ceil((H + R.D) * 20 - 1e-6) / 20 };
    const R2 = calcular(v);
    n++;
    const a = fallan(R), b = fallan(R2).filter(x => !/Sifonamiento/.test(x));   // el redondeo hacia arriba puede quitar el sifonamiento
    const nuevos = b.filter(x => !a.includes(x));
    if (nuevos.length || R2.gob.tab.perfil.nom !== R.gob.tab.perfil.nom) mal.push(`H${H} ${t} ${agua} ${ap.length} apoyos: ${nuevos.join(', ')} ${R.gob.tab.perfil.nom}/${R2.gob.tab.perfil.nom}`);
    const c = contradice(R.dic.R).concat(contradice(R2.dic.R));
    if (c.length) mal.push(`H${H} ${t} ${agua}: ${c.map(x => x.c + ' ' + x.v).join('; ')}`);
  }
  ok(!mal.length, 'ida y vuelta en la hinca: ' + mal.join(' | '));
  console.log('10 ida y vuelta en la hinca →', n - mal.length, 'de', n, 'iguales');
}

/* 11 · ida y vuelta en el foso de varios niveles */
{
  const m = modeloHinca();
  m.tipo = 'foso'; m.geom.H = 5; m.estratos = T.granular(); m.agua = clon(AG.seco);
  m.foso = { ...m.foso, B: 6, L: 8, zViga: 0.3, viga: true, arriostramiento: 'codales', nB: 1, nL: 1,
    niveles: [{ z: 2.5, arriostramiento: 'codales', nB: 1, nL: 1, perfil: null, perfilCodal: null }] };
  const F = calcularFoso(m);
  const v = clon(m); v.verif = { activa: true, L: Math.ceil((5 + F.pared.D) * 20 - 1e-6) / 20 };
  const F2 = calcularFoso(v);
  ok(F.pared.dic.todo === F2.pared.dic.todo && F2.pared.glob.crit.FS >= F2.pared.EX.glo, 'el foso verificado debería decir lo mismo que el dimensionado');
  console.log('11 foso de 2 niveles → D', f2(F.pared.D), '· global', f2(F.pared.glob.crit.FS), '· verificado', f2(F2.pared.glob.crit.FS));
}

/* 12 · A4 y A5: muros automáticos sin «FS = 1,50 · No cumple», y lo mismo en manual */
{
  const SM = { granular: H => [suelo('Relleno antrópico suelto', 1), suelo('Arena media densa (SP/SW)', H + 10)],
               cohesivo: H => [suelo('Relleno compactado', H + 0.5), suelo('Arcilla media (CL)', 12)] };
  let n = 0; const mal = [];
  for (const [H, pl, s, agua, q] of [[2, 'T', 'cohesivo', 'seco', 10], [2, 'Linv', 'granular', 'seco', 10], [3, 'Linv', 'granular', 'seco', 10],
    [4.5, 'T', 'cohesivo', 'alto', 10], [2, 'T', 'granular', 'alto', 30], [2, 'L', 'cohesivo', 'alto', 30], [3, 'T', 'granular', 'seco', 10]]) {
    const m = modeloMuro();
    m.geom = { ...m.geom, plantilla: pl, modo: 'auto', H, tc: 0.30 }; m.estratos = SM[s](H);
    m.agua = agua === 'alto' ? { nfT: H / 2, nfI: 0 } : { nfT: 20, nfI: 20 }; m.cargas.q = q;
    m.cimiento = { modo: 'analitico', sadm: 150 };
    const R = calcularMuro(m, { sinAlternativas: true });
    n++;
    const desl = R.comp.find(x => /Deslizamiento/.test(x.c));
    if (R.dims.ok && !desl.ok) mal.push(`H${H} ${pl} ${s}: ${desl.v}`);
    const c = contradice(R.comp); if (c.length) mal.push(`H${H} ${pl} ${s}: ${c.map(x => x.v).join('; ')}`);
    const m2 = clon(m); m2.geom = { ...m2.geom, ...R.dims.geom, modo: 'manual' };
    const R2 = calcularMuro(m2);
    if (R2.ok !== R.ok) mal.push(`H${H} ${pl} ${s}: manual ${R2.ok} frente a automático ${R.ok}`);
  }
  ok(!mal.length, 'muros: ' + mal.join(' | '));
  console.log('12 muros automáticos →', n - mal.length, 'de', n, 'coherentes');
}

/* 13 · A6: zapatas: el asiento con la malla completa y el giro, ya en la búsqueda */
{
  const mal = [];
  for (const [tipo, giro] of [['corrida', 0], ['corrida', 500], ['aislada', 500]]) {
    const m = modeloZapata();
    m.geom = { ...m.geom, tipo, modo: 'auto' };
    if (tipo === 'corrida') m.geom.cx = 0.30;
    m.estratos = [suelo('Arena floja (SP)', 3), suelo('Arena media densa (SP/SW)', 15)];
    m.agua = { nf: 20 };
    m.cargas.casos = [{ ...caso('Pilar', 0, 0), ...(tipo === 'corrida' ? { NG: 400, NQ: 200, MxG: 10, MxQ: 20, HxQ: 10 } : { NG: 2000, NQ: 900, MxG: 50, MxQ: 80, HxQ: 30 }) }];
    m.cimiento = { ...m.cimiento, modo: 'analitico', sadm: 150 };
    m.normativa = { ...m.normativa, giro };
    const R = calcularZapata(m);
    const as = R.comp.filter(x => x.g === 'asiento' && !x.ok);
    if (R.dimsAuto.ok && as.length) mal.push(`${tipo} giro ${giro}: ${as.map(x => x.c + ' ' + x.v).join('; ')}`);
    const c = contradice(R.comp); if (c.length) mal.push(`${tipo} giro ${giro}: ${c.map(x => x.c + ' ' + x.v).join('; ')}`);
  }
  ok(!mal.length, 'zapatas: ' + mal.join(' | '));
  console.log('13 zapatas en arena floja → asiento y giro dentro del límite en la solución automática');
}

/* 14 · A12: la losa avisa de que el hundimiento no depende del canto */
{
  const m = modeloLosa(); m.geom.malla = 0.6; m.geom.canto = 'calcular';
  m.estratos = [suelo('Relleno antrópico suelto', 1), suelo('Arcilla blanda (CL)', 8), suelo('Arena densa (SW)', 15)];
  const R = calcularLosa(m);
  ok(R.avisos.some(a => /no depende del canto/.test(a)), 'falta el aviso del hundimiento');
  const c = contradice(R.comp);
  ok(!c.length, 'losa: lo escrito contradice el veredicto: ' + c.map(x => x.c + ' ' + x.v).join('; '));
  console.log('14 losa en arcilla blanda →', R.avisos.find(a => /no depende del canto/.test(a)).slice(0, 80));
}

/* 15 y 16 con el criterio de producción (sin cortante en las vigas): con el codal a 0,5 m y el
   agua alta, en la variante de pruebas la viga de atado no cumple a cortante (M2-21, aceptado por
   el usuario el 2026-12-11; lo comprueba test/a2/m2-21-cortante-atado.test.mjs), y lo que se
   prueba aquí es el sifonamiento */
opciones.cortanteVigas = false;
/* 15 · A13: el sifonamiento alarga la hinca al dimensionar, y al verificar no */
{
  const m = pantalla(5, 'granular', 'alto', [cod(0.5)]);
  const R = calcular(m);
  const sif = R.dic.R.find(x => x.c === 'Sifonamiento en el fondo');
  ok(R.alargada && R.alargada.por.includes('sifonamiento') && R.alargada.gobierna === 'sifonamiento',
    'la hinca debería alargarla el sifonamiento');
  ok(sif && sif.ok && R.dic.todo, 'con la hinca alargada el sifonamiento cumple: ' + (sif && sif.v));
  ok(R.alargada && R.D > R.alargada.Deq && R.alargada.FSsifEq < R.EX.sif, 'el equilibrio pedía menos y no llegaba');
  ok(Math.abs((R.inp.H + R.D) * 20 - Math.round((R.inp.H + R.D) * 20)) < 1e-6, 'la longitud va de 5 en 5 cm');
  const eq = R.dic.R.find(x => /^Equilibrio de la pantalla/.test(x.c));
  ok(eq && /alargada por el sifonamiento/.test(eq.v) && /^El sifonamiento pide más hinca/.test(eq.n), 'la línea del equilibrio dice por qué');
  ok(!contradice(R.dic.R).length, 'lo escrito contradice el veredicto');
  /* la misma longitud, verificada: no se alarga y dice lo mismo */
  const mv = clon(m); mv.verif = { activa: true, L: +(R.inp.H + R.D).toFixed(2) };
  const Rv = calcular(mv);
  ok(Rv.modoVerif && !Rv.alargada && Math.abs(Rv.D - R.D) < 1e-6 && Rv.dic.todo, 'verificar lo dimensionado da lo mismo');
  /* la del equilibrio, verificada: el sifonamiento no cumple y no se alarga */
  const mc = clon(m); mc.verif = { activa: true, L: Math.floor((R.inp.H + R.alargada.Deq) * 20) / 20 };
  const Rc = calcular(mc);
  ok(Rc.modoVerif && !Rc.alargada && fallan(Rc).includes('Sifonamiento en el fondo'), 'al verificar una hinca corta, el sifonamiento sale No cumple');
  /* sin arreglo con hinca: aviso con la salida, sin error */
  const mx = pantalla(5, 'granular', 'alto', [cod(0.5)], x => { x.estratos = [suelo('Arena floja (SP)', 40)]; x.agua = { nfT: 0.5, nfI: 30 }; });
  let Rx = null, err = null;
  try { Rx = calcular(mx); } catch (e) { err = e; }
  ok(!err && Rx && Rx.gob, 'sin arreglo con hinca no debería dar error: ' + (err && err.message));
  ok(Rx && Rx.avisos.some(a => /^El sifonamiento no llega a lo exigido ni alargando/.test(a)), 'falta el aviso de que con hinca no se arregla');
  console.log('15 sifonamiento → D', f2(R.alargada.Deq), '(FS', f2(R.alargada.FSsifEq) + ') →', f2(R.D), '·', sif.v,
    '· sin arreglo:', Rx && Rx.dic.R.find(x => x.c === 'Sifonamiento en el fondo').v);
}

/* 16 · el sifonamiento es opcional: sin tenerlo en cuenta se escribe, pero no cuenta ni alarga */
{
  const sin = x => { x.agua.sif = false; };
  const R = calcular(pantalla(5, 'granular', 'alto', [cod(0.5)], sin));
  const Rcon = calcular(pantalla(5, 'granular', 'alto', [cod(0.5)]));
  const sif = R.dic.R.find(x => x.c === 'Sifonamiento en el fondo');
  ok(!(R.alargada && R.alargada.por.includes('sifonamiento')) && R.D < Rcon.D, 'sin tenerlo en cuenta no debería alargar la hinca');
  ok(sif && sif.off && !sif.ok && /^FS = /.test(sif.v), 'la línea sigue dando el FS, marcada como no tenida en cuenta');
  ok(R.dic.todo && R.dic.okSistema && !fallan(R).includes('Sifonamiento en el fondo'), 'no cuenta en el veredicto');
  ok(R.avisos.some(a => /^El sifonamiento no se tiene en cuenta/.test(a)), 'falta el aviso de que no llegaría');
  ok(!contradice(R.dic.R).length, 'lo escrito contradice el veredicto');
  /* verificando la misma longitud, lo mismo */
  const mv = pantalla(5, 'granular', 'alto', [cod(0.5)], sin); mv.verif = { activa: true, L: +(R.inp.H + R.D).toFixed(2) };
  const Rv = calcular(mv);
  ok(Rv.modoVerif && Rv.dic.todo && Rv.dic.R.find(x => x.c === 'Sifonamiento en el fondo').off, 'al verificar, igual');
  /* un proyecto sin el campo (archivos anteriores) lo tiene en cuenta */
  const viejo = pantalla(5, 'granular', 'alto', [cod(0.5)], x => { delete x.agua.sif; });
  ok(calcular(viejo).alargada && Math.abs(calcular(migrar(clon(viejo))).D - Rcon.D) < 1e-6, 'sin el campo, se tiene en cuenta');
  ok(modeloHinca().agua.sif === true, 'por defecto, se tiene en cuenta');
  console.log('16 sifonamiento sin tener en cuenta → D', f2(R.D), 'frente a', f2(Rcon.D), '·', sif.v, '· todo', R.dic.todo);
}


opciones.cortanteVigas = true;

/* 17 · «Sin nivel freático»: el agua queda fuera del cálculo */
{
  const { calcular: calc17 } = await import('../src/js/core/calculo.js');
  const { modeloPorDefecto: mpd17 } = await import('../src/js/core/proyecto.js');
  const m = mpd17(); m.agua.nfT = 1.0; m.agua.nfI = 0;
  const conAgua = calc17(m);
  const m2 = mpd17(); m2.agua.nfT = 1.0; m2.agua.nfI = 0; m2.agua.sinAgua = true;
  const m3 = mpd17(); m3.agua.nfT = 999; m3.agua.nfI = 999; m3.agua.sif = false;
  const sin = calc17(m2), lejos = calc17(m3);
  const sif = sin.dic.R.find(x => x.c === 'Sifonamiento en el fondo');
  ok(sin.inp.sinAgua && !sin.inp.conSif && /sin nivel freático/.test(sif.v), 'sin nivel freático: no procede el sifonamiento');
  ok(Math.abs(sin.D - lejos.D) < 1e-9 && Math.abs(sin.D - conAgua.D) > 0.05, 'y calcula como si el agua estuviera muy por debajo de la punta');
  console.log('17 sin nivel freático → D', sin.D.toFixed(2), 'frente a', conAgua.D.toFixed(2), 'con agua a 1 m');
}

console.log(`\n${total - fallos}/${total} comprobaciones correctas`);
if (fallos) process.exit(1);
