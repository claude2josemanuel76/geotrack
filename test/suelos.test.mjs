/* Pruebas de los suelos: el catálogo con los parámetros de GEO5 y su efecto en el cálculo.
   Ejecutar con: npm test */
import { cargarFabrica } from './catalogos-prueba.mjs';
cargarFabrica();
import { SUELOS } from '../src/js/core/catalogos.js';
import { k0Suelo, gammaSumergido, eoedSuelo, deltaGrados, CLASES_SUELO, GRUPOS_SUELO } from '../src/js/core/suelos.js';
import { modeloPorDefecto as muroPorDefecto } from '../src/js/core/muro/modelo.js';
import { calcularMuro } from '../src/js/core/muro/calculo.js';
import { asientoZapata } from '../src/js/core/zapata/calculo.js';
import { profundidadInfluencia } from '../src/js/core/losa/subsuelo.js';

let fallos = 0, total = 0;
const ok = (cond, msg) => { total++; if (!cond) { fallos++; console.log('  FALLO:', msg); } };
const cerca = (a, b, t) => Math.abs(a - b) <= t;
console.log('HINCA Suite · suelos\n');

/* 1 · el catálogo: los 16 de siempre en su sitio y con sus valores; el resto, completo */
const SIEMPRE = ['Relleno antrópico suelto', 'Relleno compactado', 'Arena floja (SP)', 'Arena media densa (SP/SW)',
  'Arena densa (SW)', 'Arena limosa (SM)', 'Arena arcillosa (SC)', 'Grava arenosa (GW)', 'Grava con bolos (GP)', 'Limo (ML)',
  'Arcilla blanda (CL)', 'Arcilla media (CL)', 'Arcilla firme (CL/CH)', 'Arcilla dura / marga (CH)', 'Marga / roca blanda',
  'Turba / fango (Pt-OL)'];
ok(SIEMPRE.every((n, i) => SUELOS[i] && SUELOS[i].n === n), 'los 16 suelos de siempre conservan nombre y posición');
const am = SUELOS.find(s => s.n === 'Arena media densa (SP/SW)');
ok(am.g === 18.5 && am.phi === 33 && am.kh === 25000 && am.dd === 0.5 && am.k0 === undefined, 'y sus valores (sin K0 propio: Jaky como siempre)');
ok(SUELOS.length >= 40, `el catálogo tiene ${SUELOS.length} suelos`);
const clases = new Set(CLASES_SUELO.map(c => c[0]));
const malos = SUELOS.filter(s => !GRUPOS_SUELO.includes(s.grupo) || !clases.has(s.clase) || !/^#[0-9a-f]{6}$/i.test(s.color)
  || !(s.g > 0) || !(s.gs >= s.g) || !(s.phi >= 0 && s.phi <= 50) || (s.dr === 'coh' && !(s.cu > 0)) || !(s.kh > 0)
  || !(s.E > 0) || !(s.nu > 0 && s.nu < 0.5) || !(s.dd > 0 && s.dd <= 1));
ok(!malos.length, 'todos con grupo, clase USCS, color y parámetros dentro de rango: ' + malos.map(s => s.n).join(', '));
for (const g of GRUPOS_SUELO.filter(g => g !== 'Propios')) ok(SUELOS.some(s => s.grupo === g), 'hay suelos del grupo ' + g);
console.log('1 catálogo →', SUELOS.length, 'suelos ·', GRUPOS_SUELO.filter(g => g !== 'Propios').map(g => SUELOS.filter(s => s.grupo === g).length).join(' / '));

/* 2 · K0 como en GEO5 */
const kJ = 1 - Math.sin(30 * Math.PI / 180);
ok(k0Suelo({ phi: 30 }, kJ) === kJ && k0Suelo({ phi: 30, k0: 'nocoh' }, kJ) === kJ, 'sin tipo, o no cohesivo sin OCR: Jaky');
ok(cerca(k0Suelo({ phi: 30, k0: 'nocoh', OCR: 4 }, kJ), 0.5 * Math.sqrt(4), 1e-12), 'no cohesivo con OCR 4: (1 − sen φ′)·OCR^sen φ′ = 1,0');
ok(cerca(k0Suelo({ phi: 25, k0: 'coh', nu: 0.35 }, 0.58), 0.35 / 0.65, 1e-12), 'cohesivo: ν/(1 − ν)');
ok(k0Suelo({ phi: 25, k0: 'dado', K0: 0.7 }, 0.58) === 0.7, 'dado');
ok(cerca(gammaSumergido({ g: 18, gs: 20 }), 20 - 9.81, 1e-12) && cerca(deltaGrados({ phi: 30, dd: 0.5 }), 15, 1e-12), 'γsu y δ en grados');
console.log('2 K0 → Jaky', kJ.toFixed(3), '· OCR 4', k0Suelo({ phi: 30, k0: 'nocoh', OCR: 4 }, kJ).toFixed(3),
  '· cohesivo ν 0,35', k0Suelo({ phi: 25, k0: 'coh', nu: 0.35 }, 0.58).toFixed(3));

/* 3 · el empuje en reposo del muro sigue al K0 del estrato (arena sin cohesión, sin agua ni sobrecarga) */
{
  const base = muroPorDefecto();
  base.estratos = [{ n: 'Arena', dr: 'gran', e: 30, g: 18, gs: 20, phi: 30, c: 0, cu: 0, N: 20, dd: 0.5, kh: 20000 }];
  Object.assign(base.geom, { modo: 'manual', plantilla: 'T', H: 4, hf: 0, tc: 0.4, tb: 0.4, B: 3, Lp: 0.8, hz: 0.5 });
  base.cargas = { q: 0, franja: { q: 0, a: 1, b: 2 }, N: 0, Hc: 0, Mc: 0 };
  base.agua = { nfT: 30, nfI: 30 }; base.hip.empuje = 'reposo';
  const E0 = calcularMuro(base).V.porFase[0].E.EhG;
  const conK0 = JSON.parse(JSON.stringify(base)); conK0.estratos[0] = { ...conK0.estratos[0], k0: 'dado', K0: 0.75 };
  const E1 = calcularMuro(conK0).V.porFase[0].E.EhG;
  ok(cerca(E1 / E0, 0.75 / kJ, 0.005), `empuje en reposo ${E0.toFixed(2)} → ${E1.toFixed(2)} kN/m con K0 = 0,75 (×${(0.75 / kJ).toFixed(2)})`);
  console.log('3 muro en reposo → E0', E0.toFixed(2), 'con Jaky ·', E1.toFixed(2), 'con K0 = 0,75');
}

/* 4 · deformabilidad: el Eoed dado y el coeficiente m del estrato */
{
  const est = [{ n: 'Arena', dr: 'gran', e: 50, g: 18, gs: 20, phi: 32, c: 0, cu: 0, E: 20, nu: 0.3 }];
  const q = 218;
  const a1 = asientoZapata({ estratos: est, nf: 50, D: 1, B: 2, L: 2, corrida: false, sigma: () => q, smed: q, m: 0.2 });
  const Eo = eoedSuelo(est[0], 20, 0.3) / 1000;
  const a2 = asientoZapata({ estratos: [{ ...est[0], Eoed: 2 * Eo }], nf: 50, D: 1, B: 2, L: 2, corrida: false, sigma: () => q, smed: q, m: 0.2 });
  ok(cerca(a2.sCentro, a1.sCentro / 2, 1e-9), `con el doble de Eoed, la mitad de asiento: ${(a1.sCentro * 1000).toFixed(2)} → ${(a2.sCentro * 1000).toFixed(2)} mm`);
  const H1 = profundidadInfluencia({ q, Bx: 2, By: 2, D: 1, estratos: est, nf: 50, m: 0.2 }).H;
  const H2 = profundidadInfluencia({ q, Bx: 2, By: 2, D: 1, estratos: [{ ...est[0], m: 0.4 }], nf: 50, m: 0.2 }).H;
  ok(H2 < H1, `con m = 0,4 en el estrato la profundidad de influencia baja: ${H1.toFixed(2)} → ${H2.toFixed(2)} m`);
  console.log('4 deformabilidad → Eoed', Eo.toFixed(1), 'MPa · influencia', H1.toFixed(2), '→', H2.toFixed(2), 'm');
}

console.log(`\n${total - fallos}/${total} comprobaciones correctas`);
process.exit(fallos ? 1 : 0);
