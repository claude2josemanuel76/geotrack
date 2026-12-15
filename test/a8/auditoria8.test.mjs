/* Auditoría VIII (3.16.0) · losas con variable compensada, distorsión y pilotes por estado; viga de
   atado como viga continua exacta, cortante declarado, entradas inválidas y conteo de chapas. Los
   proyectos de test/a8/casos son los sintéticos de la auditoría (sin datos de obra). Ejecutar con
   A2_RAIZ=<copia 3.16.0, aa097e0> para ver que fallaban. */
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { mod, ok, fin } from '../a6/_comun.mjs';
const AQUI = path.dirname(fileURLToPath(import.meta.url));
const { leerProyecto } = await mod('src/js/core/esquema.js');
const LM = await mod('src/js/core/losa/modelo.js'), L = await mod('src/js/core/losa/calculo.js');
const PM = await mod('src/js/core/proyecto.js'), C = await mod('src/js/core/calculo.js');
const { opciones } = await mod('src/js/core/variante.js');
const leer = id => leerProyecto(fs.readFileSync(path.join(AQUI, 'casos', id + '.hinca'), 'utf8')).datos;
const losa = id => L.calcularLosa(LM.migrar(leer(id)));
const pantalla = (id, completo = false) => {
  opciones.cortanteVigas = completo;
  const m = PM.migrar(leer(id)), err = PM.validar(m);
  if (err.length) return { err };
  const R = C.calcular(m);
  return { err, R, x: R.atado.niveles[0], m };
};
const cerca = (a, b, t) => Number.isFinite(a) && Math.abs(a - b) <= t;
const falla = (r, c) => r.comp.some(x => !x.ok && x.c.startsWith(c));

/* VIII-01 · variable repartida que se compensa (suma cero): G sola también entra */
for (const id of ['Z30_0_0.5', 'Z30_1_0.5']) {
  const g = losa(id + '_G'), q = losa(id + '_GQ');
  ok(q.CG && q.CGu, 'VIII-01', `${id}: con Q de suma cero se resuelve G sola`);
  for (const [r, n] of [[g, 'G'], [q, 'G+Q']]) ok(cerca(r.presiones.pmax, 175, 1e-5) && !r.ok && falla(r, 'Tensión máxima'), 'VIII-01',
    `${id} ${n}: σmáx ${r.presiones.pmax.toFixed(3)} = 175 > 168,75 kPa y no cumple`);
}
/* VIII-04 · distorsión de cada estado, la mayor con su combinación */
{ const g = losa('D10000_0_G'), q = losa('D10000_0_GQ'), d = q.asientos.dist;
  ok(cerca(d.beta, 0.002842, 2e-6) && d.comb === 'G' && cerca(d.beta, g.asientos.dist.beta, 1e-9), 'VIII-04', `β ${d.beta.toFixed(6)} con G sola (${d.comb})`);
  ok(q.okServicio === g.okServicio && q.ok === g.ok && !q.okServicio, 'VIII-04', 'el aviso de servicio se conserva y el dictamen resistente no cambia'); }
/* VIII-05 · reacción y asiento del pilote del mismo estado */
{ const q = losa('P200_-15_GQ'), p = q.pilotes[0];
  ok(p.combR === 'G' && cerca(p.Rcar, 484.84, 0.01) && cerca(p.Rcar, p.K * 1000 * p.w, 1e-6), 'VIII-05',
    `R ${p.Rcar.toFixed(2)} kN = K·w con w ${(1000 * p.w).toFixed(3)} mm del mismo estado (${p.combR})`);
  ok(String(q.comp.find(x => x.c.startsWith('Carga del pilote')).comb || '').includes('G'), 'VIII-05', 'la traza dice la combinación de la carga del pilote'); }
/* VIII-02 · viga continua con sus vuelos: A1, dos tirantes a 3 m en 6 m */
for (const completo of [false, true]) {
  const { x } = pantalla('A1', completo), Mext = x.q * 1.5 * 1.5 / 2;
  ok(x.esquema && x.esquema.n === 2 && cerca(x.esquema.a, 1.5, 1e-9) && x.M + 1e-9 >= Mext && x.sadm * x.viga.Wy / 1000 + 1e-6 >= x.M, 'VIII-02',
    `${completo ? 'Pruebas' : 'producción'}: M ${x.M.toFixed(2)} ≥ q·a²/2 = ${Mext.toFixed(2)} y la pareja ${x.viga.nom} lo resiste`);
}
/* VIII-03 · en producción el cortante de la viga no se comprueba y se dice; en Pruebas, A3 no cumple */
{ const n = pantalla('A3', false), p = pantalla('A3', true);
  const fila = n.R.dic.R.find(t => t.c.startsWith('Viga de atado'));
  ok(!n.x.cortanteComprobado && /cortante no comprobado/.test(fila.e) && /no se comprueba: la viga queda comprobada solo a flexión/.test(fila.n), 'VIII-03', 'producción: la limitación se declara en la comprobación');
  ok(!p.R.atado.cumple && p.x.cortante && p.x.cortante.usoV > 1, 'VIII-03', `Pruebas: A3 no cumple a cortante (uso ${p.x.cortante.usoV.toFixed(3)})`);
  /* VIII-06 · el cortante escrito es el comprobado */
  ok(cerca(p.x.V, p.x.Vapoyo, 1e-12) && cerca(p.x.cortante.VEd, p.x.V, 1e-9), 'VIII-06', `V ${p.x.V.toFixed(2)} = VEd comprobado`); }
/* VIII-07 · fy = 0 y hueco negativo son errores; el vacío es automático */
ok(pantalla('A9').err.some(e => /hueco/.test(e)), 'VIII-07', 'hueco −20 mm: error');
ok(pantalla('A10').err.some(e => /fy/.test(e)), 'VIII-07', 'fy = 0: error');
ok(pantalla('A5').R.atado.avisos.some(a => /menor que la perforación/.test(a)), 'VIII-07', 'hueco 120 mm con perforación de 150: aviso');
{ const a6 = pantalla('A6'); ok(a6.x.hueco === 170 && !a6.err.length, 'VIII-07', 'hueco vacío: automático 170 mm'); }
/* VIII-08 · conteo estable de chapas */
ok(pantalla('A7').x.chapa.n === 6 && pantalla('A8').x.chapa.n === 7, 'VIII-08', '8,40/1,40 → 6 chapas; 8,41/1,40 → 7');
{ const AT = await mod('src/js/core/atado.js'), numeroApoyos = AT.numeroApoyos || ((L2, s) => Math.max(1, Math.ceil(L2 / s)));
  let malos = 0;
  for (let s10 = 5; s10 <= 50; s10++) for (let n = 1; n <= 30; n++) {
    const s = s10 / 10, Lx = n * s10 / 10;
    if (numeroApoyos(Lx, s) !== n || numeroApoyos(Lx + 0.01, s) !== n + 1) malos++;
  }
  ok(malos === 0, 'VIII-08', `1.380 múltiplos y sus vecinos con 1 cm más: ${malos} mal contados`); }
opciones.cortanteVigas = false;
fin('Auditoría VIII');
