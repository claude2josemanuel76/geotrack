/* Auditoría · GT-20 · Trazabilidad normativa: la memoria contiene TODAS las comprobaciones del
   objeto de cálculo, con su estado (también no resuelto, no aplicable y no considerado),
   referencia con edición y apartado, fórmula, combinación y residuo de las iterativas. */
import { readFileSync } from 'node:fs';
import { cargarFabrica } from './catalogos-prueba.mjs';
cargarFabrica();
const T = await import('../src/js/core/traza.js').catch(() => ({}));
import { modeloPorDefecto } from '../src/js/core/proyecto.js';
import { calcular } from '../src/js/core/calculo.js';
import * as Mu from '../src/js/core/muro/modelo.js';
import { calcularMuro } from '../src/js/core/muro/calculo.js';
import { informeMuro } from '../src/js/ui/muro/informe.js';
import * as Za from '../src/js/core/zapata/modelo.js';
import { calcularZapata } from '../src/js/core/zapata/calculo.js';
import { informeZapata } from '../src/js/ui/zapata/informe.js';
import * as Lo from '../src/js/core/losa/modelo.js';
import { calcularLosa } from '../src/js/core/losa/calculo.js';
import { informeLosa } from '../src/js/ui/losa/informe.js';

let total = 0, fallos = 0;
const ok = (c, msg) => { total++; if (!c) { fallos++; console.log('  FALLO:', msg); } };
const esc = s => String(s).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;');
const ESTADOS = ['cumple', 'no cumple', 'no resuelto', 'no aplicable', 'no considerado'];
/* compara la memoria con el objeto de cálculo */
const compara = (nombre, lineas, html) => {
  ok(/Trazabilidad de las comprobaciones/.test(html), `${nombre}: la memoria tiene la tabla de trazabilidad`);
  const filas = [...html.matchAll(/<tr class="traza-([a-z-]+)" data-c="([^"]*)"><td>[^<]*<\/td><td>([^<]*)<\/td><td>[^<]*<\/td><td>[^<]*<\/td><td>[^<]*<\/td><td>([^<]*)<\/td><td>([^<]*)<\/td>/g)];
  ok(filas.length === lineas.length, `${nombre}: ${filas.length} filas en la memoria para ${lineas.length} comprobaciones`);
  let bien = 0;
  lineas.forEach((l, i) => {
    const f = filas[i];
    if (f && f[2] === esc(l.c) && f[1] === l.traza.estado.replace(/ /g, '-') && f[5].length > 3) bien++;
  });
  ok(bien === lineas.length, `${nombre}: cada fila coincide en nombre, estado y referencia (${bien}/${lineas.length})`);
  ok(lineas.every(l => ESTADOS.includes(l.traza.estado) && l.traza.ref && l.traza.comb), `${nombre}: todas con estado, referencia y combinación`);
};
ok(typeof T.trazar === 'function' && typeof T.tablaTrazabilidad === 'function', 'falta la trazabilidad');
if (T.trazar) {
  /* muro con una clase no soportada: aparece la línea no resuelta */
  const mm = Mu.modeloPorDefecto(); mm.geom.modo = 'manual';
  const RM = calcularMuro(mm), hM = informeMuro(RM, mm, 'x');
  compara('muro', RM.comp, hM);
  /* una línea no resuelta (R27 quitó el ejemplo de la clase no soportada): se marca y se imprime */
  const nr = [{ c: 'Estabilidad global (Bishop)', ok: false, noResuelto: true, v: 'No resuelta', e: '≥ 1,80' }];
  ok(/traza-no-resuelto/.test(T.tablaTrazabilidad(nr)) && nr[0].traza.estado === 'no resuelto', 'la no resuelta va en la memoria');
  ok(RM.comp.find(l => /Vuelco/.test(l.c)).traza.formula.includes('ΣM'), 'muro: el vuelco con su fórmula');
  const Rz = calcularZapata(Za.modeloPorDefecto()); compara('zapata', Rz.comp, informeZapata(Rz, Za.modeloPorDefecto(), 'x'));
  ok(Rz.comp.find(l => /Asiento/.test(l.c)).traza.comb.includes('servicio'), 'zapata: el asiento en servicio');
  const ml = Lo.modeloPorDefecto(), RL = calcularLosa(ml), hL = informeLosa(RL, ml, 'x');
  compara('losa', RL.comp, hL);
  const cont = RL.comp.find(l => /Contacto con el terreno/.test(l.c));
  ok(cont && Number.isFinite(cont.traza.residuo) && /residuo/.test(hL), 'losa: el contacto con su residuo en la memoria');
  /* pantalla: no aplicable (sin desnivel) y no considerado, y la memoria la llama */
  const mp = modeloPorDefecto(); mp.agua = { nfT: 30, nfI: 30, sif: true };
  const RP = calcular(mp);
  const hP = T.tablaTrazabilidad(RP.dic.R);
  compara('pantalla', RP.dic.R, hP);
  ok(RP.dic.R.some(l => l.traza.estado === 'no aplicable'), 'pantalla sin desnivel: el sifonamiento «no aplicable» está');
  const w = RP.dic.R.find(l => /Winkler/.test(l.c)), g = RP.dic.R.find(l => /Estabilidad global/.test(l.c));
  ok(w && w.traza.residuo != null && g && g.traza.residuo != null, 'pantalla: Winkler y Bishop con residuo');
  ok(/CTE DB SE-C/.test(g.traza.ref), 'pantalla: la global con su referencia');
  const mp2 = modeloPorDefecto(); mp2.agua.sif = false; mp2.agua.nfT = 1; mp2.agua.nfI = 0;
  const R2 = calcular(mp2, { rapido: true }); T.trazar(R2.dic.R);
  ok(R2.dic.R.some(l => l.traza.estado === 'no considerado'), 'pantalla: el sifonamiento desactivado por el redactor sale como «no considerado»');
  ok(/tablaTrazabilidad\(R\.dic\.R/.test(readFileSync(new URL('../src/js/ui/informe.js', import.meta.url), 'utf8')), 'la memoria de la pantalla incluye la tabla');
}
console.log(`\n${total - fallos}/${total} comprobaciones correctas`);
if (fallos) process.exit(1);
