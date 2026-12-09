/* Auditoría · GT-26 · Círculos fuera del intervalo de Bishop (encontrado al hacer R2).
   Bishop descartaba los círculos cuya iteración salía de [0,05, 25] (pantalla) o de
   [0,05, 30] (muro): el colapso no podía ser el pésimo y el muy estable dejaba la
   global sin línea. Además, la cifra de un círculo fuera del intervalo no es un FS
   convergido: tiene que escribirse como cota («< 0,05», «> 25»), no con decimales. */
import { cargarFabrica } from './catalogos-prueba.mjs';
cargarFabrica();
import { modeloPorDefecto } from '../src/js/core/proyecto.js';
import { calcular, dictamen, estabilidadGlobal, bishopFS, hincaPorGlobal } from '../src/js/core/calculo.js';
import * as Muro from '../src/js/core/muro/modelo.js';
import { calcularMuro } from '../src/js/core/muro/calculo.js';

let total = 0, fallos = 0;
const ok = (c, msg) => { total++; if (!c) { fallos++; console.log('  FALLO:', msg); } };
const linea = dic => dic.R.find(x => /Estabilidad global/.test(x.c));

const R = calcular(modeloPorDefecto());

/* 1 · colapso: el círculo existe, es el pésimo y se escribe como cota */
const flojo = R.estratos.map(e => ({ ...e, phi: 0.5, c: 0, cu: 0 }));
const gC = estabilidadGlobal(R.inp, flojo, R.gob.P, R.D);
ok(gC && gC.crit.FS < 0.05 && gC.crit.acotado === 'colapso', 'terreno sin resistencia: el pésimo es un círculo de colapso marcado');
const lC = linea(dictamen({ ...R, glob: gC }));
ok(lC && !lC.ok && /< 0,05/.test(lC.v), 'el colapso se escribe «FS < 0,05» y no cumple: ' + (lC && lC.v));

/* 2 · muy estable: hay línea, cumple y se escribe como cota */
const fuerte = R.estratos.map(e => ({ ...e, phi: 45, c: 500, cu: 1000 }));
const gA = estabilidadGlobal(R.inp, fuerte, R.gob.P, R.D);
ok(!!gA, 'terreno muy resistente: la global no puede quedarse sin círculo');
const lA = gA && linea(dictamen({ ...R, glob: gA }));
ok(lA && lA.ok && (gA.crit.acotado !== 'alto' || /> 25/.test(lA.v)), 'muy estable: cumple y, si es cota, «FS > 25»: ' + (lA && lA.v));

/* 3 · un círculo convergido normal no cambia de texto */
const lN = linea(R.dic);
ok(lN && /^FS = \d/.test(lN.v) && !R.glob.crit.acotado, 'el caso normal sigue con su FS: ' + (lN && lN.v));

/* 4 · bishopFS: dentro del intervalo, sin marca; la búsqueda de hinca acaba aunque no llegue */
const c0 = R.glob.crit;
const r0 = bishopFS(R.inp, R.estratos, R.gob.P, c0.xc, c0.yc, c0.R, 40);
ok(r0 && Math.abs(r0.FS - c0.FS) < 1e-6 && !r0.acotado, 'el círculo pésimo normal se reproduce igual');
const t0 = Date.now();
const Dflojo = hincaPorGlobal({ ...R, estratos: flojo });
ok(Dflojo === null && Date.now() - t0 < 60000, 'sin resistencia, alargar la hinca no llega y termina');

/* 5 · muro: lo mismo */
const mF = Muro.modeloPorDefecto(); mF.geom.modo = 'manual';
mF.estratos = mF.estratos.map(e => ({ ...e, phi: 0.5, c: 0, cu: 0 }));
const lMF = calcularMuro(mF).comp.find(x => /global/i.test(x.c));
ok(lMF && !lMF.ok && /< 0,05/.test(lMF.v), 'muro sin resistencia: «FS < 0,05» y no cumple: ' + (lMF && lMF.v));
const mA = Muro.modeloPorDefecto(); mA.geom.modo = 'manual';
mA.estratos = mA.estratos.map(e => ({ ...e, phi: 45, c: 500, cu: 1000 }));
const RA = calcularMuro(mA);
const lMA = RA.comp.find(x => /global/i.test(x.c));
ok(lMA && lMA.ok && (!RA.glob.acotado || /> 30/.test(lMA.v)), 'muro muy estable: cumple y, si es cota, «FS > 30»: ' + (lMA && lMA.v));

console.log('colapso pantalla:', lC && lC.v, '· estable pantalla:', lA && lA.v, '· normal:', lN && lN.v);
console.log('colapso muro:', lMF && lMF.v, '· estable muro:', lMA && lMA.v);
console.log(`\n${total - fallos}/${total} comprobaciones correctas`);
if (fallos) process.exit(1);
