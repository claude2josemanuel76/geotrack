/* M2-21 · Viga de atado de una pantalla corrida: en la variante de pruebas se comprueba también a
   cortante (VEd = 0,6·q·s en el apoyo de la viga continua, frente a Vb,Rd y con la interacción),
   reutilizando cortante.js como las vigas del foso. En la de producción, como hasta ahora. */
import { mod, ok, fin } from './_comun.mjs';
const { calcularAtado } = await mod('src/js/core/atado.js');
const V = await mod('src/js/core/variante.js');
const ID = 'M2-21';
/* reparto de 1000 kN/m con codales cada 0,5 m: M = 25 kN·m, V = 300 kN */
const Rf = { apoyosProyecto: [{ z: 1.2, tipo: 'codal', R: 1000 }], codales: { niveles: [{ z: 1.2, sep: 0.5 }] }, inp: { Lm: 0 }, modelo: {} };
V.opciones.cortanteVigas = true;
const A = calcularAtado(Rf, {}).niveles[0];
V.opciones.cortanteVigas = false;
const P = calcularAtado(Rf, {}).niveles[0];
V.opciones.cortanteVigas = true;
const c = A.cortante;
console.log(`   pruebas: ${A.viga.nom} · σ ${A.sig.toFixed(0)} MPa · ${c ? `VEd ${c.VEd.toFixed(0)} / Vb,Rd ${c.VRd.toFixed(0)} kN` : 'sin cortante'} · producción: ${P.viga.nom}`);
ok(c && Math.abs(c.VEd - 300) < 1e-6, ID, 'VEd = 0,6·q·s = 300 kN');
ok(c && c.VEd <= c.VRd * 1.001 && A.cumple, ID, 'la viga elegida aguanta el cortante');
ok(P.viga.nom !== A.viga.nom && P.viga.Wy <= A.viga.Wy, ID, 'el cortante gobierna: en pruebas sale una viga mayor que solo por flexión');
ok(!P.cortante, ID, 'en producción no se comprueba (decisión de 3.13.10)');
/* con la viga de producción impuesta, en pruebas no cumple */
const I = calcularAtado(Rf, { perfil: P.viga.nom }).niveles[0];
ok(I.cortante && !I.cumple, ID, `${P.viga.nom} impuesta no cumple a cortante (${I.cortante && I.cortante.VEd.toFixed(0)} > ${I.cortante && I.cortante.VRd.toFixed(0)} kN)`);
fin(ID);
