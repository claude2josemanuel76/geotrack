/* Auditoría · GT-05 · Estabilidad global sin solución.
   Que Bishop no encuentre círculo no es «cumple»: tiene que verse como no resuelto,
   bloquear el veredicto y no dar por buena la hinca. Y un círculo con FS muy bajo
   (colapso) es un resultado, no una ausencia de resultado. */
import { cargarFabrica } from './catalogos-prueba.mjs';
cargarFabrica();
import { modeloPorDefecto } from '../src/js/core/proyecto.js';
import { calcular, dictamen, estabilidadGlobal } from '../src/js/core/calculo.js';
import * as Muro from '../src/js/core/muro/modelo.js';
import { calcularMuro } from '../src/js/core/muro/calculo.js';

let total = 0, fallos = 0;
const ok = (c, msg) => { total++; if (!c) { fallos++; console.log('  FALLO:', msg); } };

/* 1 · pantalla: el dictamen con la global sin resolver */
const R = calcular(modeloPorDefecto());
ok(R.glob && R.dic.R.some(x => /Estabilidad global/.test(x.c) && x.ok), 'control: la pantalla por defecto resuelve y cumple la global');
const dN = dictamen({ ...R, glob: null });
const lN = dN.R.find(x => /Estabilidad global/.test(x.c));
ok(!!lN, 'sin círculo, la línea de estabilidad global tiene que seguir en el dictamen');
ok(lN && !lN.ok, 'sin círculo, la estabilidad global no puede cumplir');
ok(!dN.okSistema, 'sin círculo, el sistema no puede darse por bueno');
console.log('1 pantalla con glob = null →', lN ? lN.v + ' · ' + (lN.ok ? 'cumple' : 'no cumple') : 'sin línea',
  '· sistema', dN.okSistema ? 'cumple' : 'no cumple');

/* 2 · un terreno sin resistencia: el círculo existe y su FS es casi nulo */
const flojo = R.estratos.map(e => ({ ...e, phi: 0.5, c: 0, cu: 0 }));
const g = estabilidadGlobal(R.inp, flojo, R.gob.P, R.D);
ok(!!g && g.crit.FS < 0.05, 'con φ = 0,5º y sin cohesión el pésimo no puede quedarse en el corte de 0,05: los círculos de colapso cuentan');
console.log('2 terreno sin resistencia → ', g ? 'FS = ' + g.crit.FS.toFixed(3) : 'ningún círculo');

/* 3 · muro: igual, el muro no puede cumplir sin la global resuelta */
const mM = Muro.modeloPorDefecto();
mM.estratos = mM.estratos.map(e => ({ ...e, phi: 0.5, c: 0, cu: 0 }));
mM.geom.modo = 'manual';
const RM = calcularMuro(mM);
const lM = (RM.comp || []).find(x => /global/i.test(x.c));
ok(!!lM && !lM.ok, 'muro sobre terreno sin resistencia: la global tiene que aparecer y no cumplir');
ok(!RM.okEstabilidad, 'y la estabilidad del muro no puede cumplir');
console.log('3 muro sin resistencia →', lM ? lM.v : 'sin línea de global', '· estabilidad', RM.okEstabilidad ? 'cumple' : 'no cumple');

/* 4 · control: el muro por defecto sigue resolviendo y cumpliendo */
const RM0 = calcularMuro(Muro.modeloPorDefecto());
ok(RM0.glob && RM0.comp.some(x => /global/i.test(x.c) && x.ok), 'control: el muro por defecto resuelve la global y cumple');

console.log(`\n${total - fallos}/${total} comprobaciones correctas`);
if (fallos) process.exit(1);
