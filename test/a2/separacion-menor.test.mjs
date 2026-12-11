/* Separación menor que la dimensionada (petición del usuario, 2026-12-11) · Si el dimensionado da
   una separación de carriles y el redactor verifica con esa longitud y una separación menor
   (más carriles), no puede salir ningún «no cumple» ni aviso. Lo mismo si copia la separación
   y la longitud tal como las escribe la memoria: antes se redondeaban al centímetro más
   cercano (0,4477 m → «0,45»; 4,447 m → «4,45») y, copiadas, la verificación fallaba por
   milímetros. Ahora la separación se escribe hacia abajo y la hinca y la longitud hacia arriba. */
import { mod, ok, fin } from './_comun.mjs';
globalThis.document = globalThis.document || { createElementNS: () => ({ setAttribute() {}, appendChild() {}, outerHTML: '' }) };
const P = await mod('src/js/core/proyecto.js'), C = await mod('src/js/core/calculo.js');
const { generarInforme } = await mod('src/js/ui/informe.js');
const ID = 'SEP-MENOR';
const num = t => +t.replace(',', '.');
const malas = R => R.dic.R.filter(x => !x.ok && !x.els && !x.info && !x.off && !x.recom).map(x => x.c);
const arc = [{ n: 'Relleno', dr: 'gran', e: 1, g: 17, gs: 19, phi: 28, c: 0, cu: 0, N: 6, dd: 0.5, kh: 5000 },
             { n: 'Arcilla', dr: 'coh', e: 30, g: 18, gs: 20, phi: 18, c: 40, cu: 70, N: 15, dd: 0.5, kh: 10000 }];
const casos = [
  ['suelo por defecto con agua, H 1,5 en voladizo', m => { m.geom.H = 1.5; m.geom.apoyos = []; }],
  ['suelo por defecto, H 1,5 con codal (sale 1 m)', m => { m.geom.H = 1.5; m.geom.apoyos = [{ z: 0.5, tipo: 'codal', k: 5e6 }]; m.agua = { ...m.agua, nfT: 50, nfI: 50, sinAgua: true }; }],
  ['arcilla corto y largo plazo, H 5 con codal', m => { m.geom.H = 5; m.geom.apoyos = [{ z: 1.5, tipo: 'codal', k: 5e6 }]; m.estratos = arc; m.agua = { nfT: 50, nfI: 50, sif: true, sinAgua: true }; m.cargas = { q: 10 }; }],
];
const modelo = (prep, carril) => { const m = P.modeloPorDefecto(); m.tipo = 'pantalla'; prep(m);
  m.acero = { ...m.acero, elemento: 'carril', carril, fyC: 100, gM: 1.5, sMax: 1 }; return m; };
for (const [nom, prep] of casos) {
  const m = modelo(prep, null), R = C.calcular(m), mj = R.mejorCarril;
  if (!R.dic.todo) { ok(false, ID, nom + ': el dimensionado no es favorable'); continue; }
  const html = generarInforme(R, m, 'a2');
  const sT = (html.match(/Separación entre [a-z]+es<\/[^>]+>\s*<[^>]+>([\d,]+) m/) || html.match(/Separación adoptada<\/[^>]+>\s*<[^>]+>([\d,]+) m/) || [])[1];
  const LT = (html.match(/Longitud por [a-z]+<\/[^>]+>\s*<[^>]+>([\d,]+) m/) || [])[1];
  if (!sT || !LT) { ok(false, ID, nom + ': no encuentro la separación o la longitud en la memoria'); continue; }
  const L = num(LT);
  console.log(`   ${nom}: ${mj.c.nom} cada ${mj.s.toFixed(4)} m, L ${mj.L.toFixed(4)} m · la memoria escribe ${sT} y ${LT}`);
  for (const s of [num(sT), 0.8 * num(sT), 0.6 * num(sT), 0.30].map(x => Math.max(0.3, Math.floor(x * 100) / 100)).filter((x, i, a) => a.indexOf(x) === i)) {
    const mv = modelo(prep, mj.c.nom); mv.verif = { activa: true, L, s };
    const Rv = C.calcular(mv), f = malas(Rv);
    const av = Rv.avisos.filter(a => /cumple|separaci|equilibr/i.test(a));
    ok(Rv.dic.todo && !f.length && !av.length, ID, `${nom}: verificar con L ${LT} y s ${s.toFixed(2)} cumple sin avisos${f.length || av.length ? ' — ' + [...f, ...av].join(' · ') : ''}`);
  }
}
fin(ID);
