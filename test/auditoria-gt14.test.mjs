/* Auditoría · GT-14 · Búsqueda de Bishop limitada.
   Dominio declarado; mínimo en el borde detectado y ampliado; estabilidad del mínimo
   frente a más resolución y más dominio; el dictamen escribe el dominio. */
import { cargarFabrica } from './catalogos-prueba.mjs';
cargarFabrica();
import { modeloPorDefecto } from '../src/js/core/proyecto.js';
import * as C from '../src/js/core/calculo.js';
import * as Muro from '../src/js/core/muro/modelo.js';
import { calcularMuro } from '../src/js/core/muro/calculo.js';
import { estabilidadGlobalMuro } from '../src/js/core/muro/global.js';

let total = 0, fallos = 0;
const ok = (c, msg) => { total++; if (!c) { fallos++; console.log('  FALLO:', msg); } };
const m = modeloPorDefecto(), R = C.calcular(m);
const D = R.D ?? R.gob.tab.D, eg = (o) => C.estabilidadGlobal(R.inp, R.estratos, R.gob.P, D, o);
const base = eg({ ampliaciones: [1] });
ok(base && base.dominio && Number.isFinite(base.dominio.xMax), 'pantalla: la búsqueda devuelve su dominio');
const fina = eg({ ampliaciones: [1], resolucion: 2 }), grande = eg({ ampliaciones: [2] });
ok(fina && Math.abs(fina.crit.FS - base.crit.FS) <= 0.01 * base.crit.FS, `doble resolución: ${fina && fina.crit.FS.toFixed(4)} frente a ${base.crit.FS.toFixed(4)} (≤ 1 %)`);
ok(grande && Math.abs(grande.crit.FS - base.crit.FS) <= 0.01 * base.crit.FS, `doble dominio: ${grande && grande.crit.FS.toFixed(4)} frente a ${base.crit.FS.toFixed(4)}`);
/* dominio pequeño forzado: el pésimo cae en el borde */
const chico = eg({ ampliaciones: [0.25] });
ok(chico && chico.enBorde === true && chico.fiable === false, 'dominio de 1/4: el pésimo en el borde se detecta y no es fiable');
const amplia = eg({ ampliaciones: [0.25, 1] });
ok(amplia && !amplia.enBorde && amplia.ampliaciones === 1 && Math.abs(amplia.crit.FS - base.crit.FS) < 1e-6,
  `ampliando desde 1/4 se llega al mismo mínimo: ${amplia && amplia.crit.FS.toFixed(4)} (${amplia && amplia.ampliaciones} ampliación)`);
const l = R.dic.R.find(x => /Estabilidad global/.test(x.c));
ok(l && /Búsqueda: centros/.test(l.n) && /no circulares/.test(l.n), 'el dictamen escribe el dominio y la hipótesis: ' + (l && l.n));
/* muro */
const mm = Muro.modeloPorDefecto(); mm.geom.modo = 'manual';
const RM = calcularMuro(mm), ctx = RM.V.ctx;
const gm = estabilidadGlobalMuro(ctx, ['LP'], { ampliaciones: [1] }), gm2 = estabilidadGlobalMuro(ctx, ['LP'], { ampliaciones: [2] });
ok(gm && gm.dominio && !gm.enBorde, 'muro: dominio devuelto y pésimo dentro');
ok(gm2 && Math.abs(gm2.FS - gm.FS) <= 0.01 * gm.FS, `muro, doble dominio: ${gm2 && gm2.FS.toFixed(4)} frente a ${gm.FS.toFixed(4)}`);
const gc = estabilidadGlobalMuro(ctx, ['LP'], { ampliaciones: [0.25] });
ok(gc && gc.enBorde && gc.fiable === false, 'muro, dominio de 1/4: en el borde y no fiable');
console.log('pantalla FS', base.crit.FS.toFixed(4), '· fina', fina && fina.crit.FS.toFixed(4), '· doble', grande && grande.crit.FS.toFixed(4), '· muro', gm && gm.FS.toFixed(4));
console.log(`\n${total - fallos}/${total} comprobaciones correctas`);
if (fallos) process.exit(1);
