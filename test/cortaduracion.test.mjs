/* 3.21.0 · Obra provisional de corta duración: con estratos cohesivos solo se calcula el corto
   plazo. Caso sintético: arcilla cu = 80 kPa, c′ = 10 kPa, φ′ = 26°, voladizo de 4 m con carriles,
   en el que el largo plazo no cumple por momento. Ejecutar con: npm test */
import { cargarFabrica } from './catalogos-prueba.mjs';
cargarFabrica();
globalThis.document = globalThis.document || { createElementNS: () => ({ setAttribute() {}, appendChild() {}, outerHTML: '' }) };
import { calcular, fasesCalculo } from '../src/js/core/calculo.js';
import { modeloPorDefecto, migrar } from '../src/js/core/proyecto.js';
import { generarInforme } from '../src/js/ui/informe.js';

let fallos = 0, total = 0;
const ok = (cond, msg) => { total++; if (!cond) { fallos++; console.log('  FALLO:', msg); } };

console.log('GeoTrack · obra provisional de corta duración\n');

const arcilla = { n: 'Arcilla', dr: 'coh', g: 19, gs: 20, phi: 26, c: 10, cu: 80, N: 12, dd: 0.4, kh: 15000, E: 15, nu: 0.35, e: 20 };
const arena = { n: 'Arena', dr: 'gran', g: 18, gs: 20, phi: 32, c: 0, cu: 0, N: 20, dd: 0.4, kh: 20000, E: 30, nu: 0.3, e: 20 };
const caso = (estratos, corta) => {
  const m = modeloPorDefecto();
  m.tipo = 'pantalla'; m.geom.H = 4; m.estratos = estratos.map(x => ({ ...x }));
  m.acero = { ...m.acero, elemento: 'carril' };
  if (corta != null) m.hip.cortaDuracion = corta;
  return [m, calcular(m)];
};

/* 1 · las situaciones */
ok(fasesCalculo(true, {}).join() === 'CP,LP', 'con cohesivos y sin la opción: CP y LP');
ok(fasesCalculo(true, { cortaDuracion: true }).join() === 'CP', 'con cohesivos y la opción: solo CP');
ok(fasesCalculo(false, { cortaDuracion: true }).join() === 'LP', 'sin cohesivos la opción no cambia nada');

/* 2 · el modelo la guarda, y los proyectos antiguos la abren desactivada */
ok(modeloPorDefecto().hip.cortaDuracion === false, 'por defecto, desactivada');
const viejo = modeloPorDefecto(); delete viejo.hip.cortaDuracion;
ok(migrar(JSON.parse(JSON.stringify(viejo))).hip.cortaDuracion === false, 'un proyecto sin la clave la abre desactivada');

/* 3 · sin la opción, el largo plazo manda y no cumple; con ella, solo corto plazo y cumple */
const [, R0] = caso([arcilla], false);
ok(R0.A.map(a => a.fase).join() === 'CP,LP', 'sin la opción se calculan CP y LP');
ok(R0.fases.some(f => f.fase === 'LP' && !f.ok), 'sin la opción el largo plazo no cumple (caso de control)');
const [m1, R1] = caso([arcilla], true);
ok(R1.A.map(a => a.fase).join() === 'CP', 'con la opción solo se calcula CP');
ok(R1.soloCortoPlazo === true, 'R.soloCortoPlazo marcado');
ok(R1.fases.every(f => f.fase === 'CP' && f.ok), 'con la opción la solución cumple a corto plazo');
ok(R1.mejorCarril && R1.mejorCarril.M < R0.mejorCarril.M, 'con la opción el carril sale con menos momento');
ok(R1.avisos.some(a => /corta duración/.test(a) && /redactor debe justificarlo/.test(a)), 'aviso de que no se comprueba el largo plazo');
let html = '';
html = String(generarInforme(R1, m1, 'prueba'));
ok(/no se ha comprobado/.test(html), 'la nota de cálculo dice que el largo plazo no se ha comprobado');

/* 4 · sin cohesivos la opción no cambia el cálculo, solo avisa */
const [, Ra] = caso([arena], false), [, Rb] = caso([arena], true);
ok(Math.abs(Ra.mejorCarril.M - Rb.mejorCarril.M) < 1e-9 && Ra.D === Rb.D, 'sin cohesivos, mismo resultado con y sin la opción');
ok(!Rb.soloCortoPlazo && Rb.avisos.some(a => /no cambia el cálculo/.test(a)), 'sin cohesivos, aviso de que no cambia nada');

console.log('sin la opción: ' + R0.fases.map(f => f.fase + (f.ok ? ' cumple' : ' NO ' + f.motivo)).join(' · ')
  + ' · ' + R0.mejorCarril.c.nom + ' M = ' + R0.mejorCarril.M.toFixed(1) + ' kN·m');
console.log('con la opción: ' + R1.fases.map(f => f.fase + (f.ok ? ' cumple' : ' NO ' + f.motivo)).join(' · ')
  + ' · ' + R1.mejorCarril.c.nom + ' a ' + R1.mejorCarril.s.toFixed(2) + ' m, M = ' + R1.mejorCarril.M.toFixed(1) + ' kN·m');

console.log(`\n${total - fallos}/${total} comprobaciones correctas`);
process.exit(fallos ? 1 : 0);
