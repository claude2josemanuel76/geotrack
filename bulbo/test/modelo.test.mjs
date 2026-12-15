/* Pruebas del modelo de GeoTrack Bulbo: archivo .bulbo y cálculo completo.
   Ejecutar con: node test/modelo.test.mjs */
import { modeloPorDefecto, normalizar, leerTexto, aTexto, errores, calcular, tramoPorDefecto,
         entradaTramo } from '../src/js/modelo.js';
import { aLimAbaco } from '../src/js/core/bulbo.js';

let fallos = 0, total = 0;
const ok = (c, m) => { total++; if (!c) { fallos++; console.log('  FALLO:', m); } };
const cerca = (a, b, tol, m) => ok(Math.abs(a - b) <= tol, `${m}: ${a} frente a ${b}`);
console.log('GeoTrack Bulbo · modelo\n');

/* 1 · ida y vuelta por el archivo */
const m = modeloPorDefecto();
ok(JSON.stringify(leerTexto(aTexto(m))) === JSON.stringify(m), 'guardar y abrir devuelve lo mismo');
let e1 = null; try { leerTexto('{'); } catch (e) { e1 = e.message; } ok(/JSON/.test(e1), 'archivo dañado');
let e2 = null; try { normalizar({ formato: 'otro' }); } catch (e) { e2 = e.message; } ok(/GeoTrack Bulbo/.test(e2), 'otro formato');
let e3 = null; try { normalizar({ formato: 'geotrack-bulbo', version: 99 }); } catch (e) { e3 = e.message; } ok(/moderna/.test(e3), 'versión futura');
const raro = normalizar({ formato: 'geotrack-bulbo', tipo: 'xx', iny: 'ZZ', tramos: [{ terreno: 'luna', entrada: 'qu', l: 5 }] });
ok(raro.tipo === 'provisional' && raro.iny === 'IR', 'valores desconocidos, por defecto');
ok(raro.tramos[0].terreno === 'arenas' && raro.tramos[0].entrada === 'N', 'entrada coherente con el terreno');
ok(normalizar({ formato: 'geotrack-bulbo', tramos: [] }).tramos.length === 1, 'al menos un tramo');

/* 2 · errores de entrada */
ok(errores(m).length === 0, 'el modelo por defecto es válido');
ok(errores({ ...m, PN: 0 }).length === 1, 'P_N nula');
ok(errores({ ...m, tramos: [{ ...m.tramos[0], l: 0 }] }).length === 1, 'tramo sin longitud');
ok(!calcular({ ...m, DN: 0 }).ok, 'no calcula con errores');

/* 3 · cálculo por defecto: provisional, P_N 400, 4 × 0,6″, arena N 30, IR, bulbo 8 m Ø150 */
const r = calcular(m);
const aLim = aLimAbaco('arenas', 'IR', { N: 30 }).aLim;
cerca(r.tramos[0].aAdm, aLim / 1.45, 1e-12, 'a_adm = a_lim/F3');
cerca(r.comp.arranque.R, Math.PI * 0.15 * 8 * aLim / 1.45 * 1000, 1e-9, 'resistencia del bulbo');
cerca(r.AT, 560, 1e-12, 'A_T = 4 × 140');
ok(r.ok && typeof r.cumple === 'boolean', 'calcula');
console.log('  a_lim', aLim.toFixed(3), 'MPa · a_adm', r.tramos[0].aAdm.toFixed(3), 'MPa · R', r.comp.arranque.R.toFixed(0), 'kN · P_Nd', r.comp.PNd, 'kN');

/* 4 · varios tramos y métodos */
const m2 = { ...m, iny: 'IU', tramos: [
  tramoPorDefecto({ l: 3, terreno: 'arcillas', entrada: 'qu', valor: 0.2 }),
  tramoPorDefecto({ l: 4, terreno: 'margas', entrada: 'qu', valor: 2, metodo: 'efectivas', c: 20, phi: 28, sv: 150 }),
  tramoPorDefecto({ l: 2, terreno: 'granitos', metodo: 'abaco', valorRoca: 2 }),
] };
const r2 = calcular(m2);
ok(entradaTramo(m2, m2.tramos[2]).metodo === 'tabla33', 'roca sana: ábaco → tabla 3.3');
cerca(r2.tramos[2].aAdm, 2 / 1.45, 1e-12, 'granito 2 MPa / 1,45');
const ef = (20 / 1.6 + (150 + 1000 / 3) * Math.tan(28 * Math.PI / 180) / 1.35) / 1000;
cerca(r2.tramos[1].aAdm, Math.min(ef, aLimAbaco('margas', 'IU', { qu: 2 }).aLim), 1e-12, 'margas en efectivas con tope');
cerca(r2.comp.Lb, 9, 1e-12, 'L_b total');
const m3 = { ...m2, iny: 'IR' };
ok(calcular(m3).avisos.some(a => a.includes('tabla 3.3')), 'tabla 3.3 con IR avisa');

/* 5 · tramo sin valor (arena floja por debajo del ábaco) */
const r4 = calcular({ ...m, tramos: [tramoPorDefecto({ valor: 4 }), tramoPorDefecto({ valor: 40 })] });
ok(!r4.cumple && r4.avisos.some(a => a.includes('Sin adherencia')), 'el tramo sin valor no cuenta y no cumple');
ok(r4.tramos[0].aAdm === null, 'arena N 4: sin valor');

console.log(`\n${total - fallos}/${total} comprobaciones correctas`);
if (fallos) process.exit(1);
