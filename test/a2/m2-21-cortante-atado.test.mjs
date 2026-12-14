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
/* el caso de coherencia 15 (pantalla de 5 m, codal a 0,5 m, agua alta): en pruebas la viga de atado
   no cumple a cortante y el dictamen lo dice; en producción, como antes (aceptado por el usuario) */
{
  const P = await mod('src/js/core/proyecto.js'); const { calcular } = await mod('src/js/core/calculo.js');
  const m = P.modeloPorDefecto();
  const { SUELOS } = await mod('src/js/core/catalogos.js');
  const suelo = (n, e) => ({ ...JSON.parse(JSON.stringify(SUELOS.find(x => x.n === n))), e });
  m.tipo = 'pantalla'; m.geom.H = 5; m.geom.apoyos = [{ z: 0.5, tipo: 'codal', k: 1e6 }];
  m.estratos = [suelo('Relleno antrópico suelto', 2), suelo('Arena media densa (SP/SW)', 4), suelo('Grava arenosa (GW)', 30)];
  m.agua = { nfT: 0.5, nfI: 0 };
  V.opciones.cortanteVigas = true;  const Rp = calcular(m);
  V.opciones.cortanteVigas = false; const Rq = calcular(m);
  V.opciones.cortanteVigas = true;
  const lp = Rp.dic.R.find(x => /^Viga de atado del nivel 1/.test(x.c)), lq = Rq.dic.R.find(x => /^Viga de atado del nivel 1/.test(x.c));
  console.log(`   pantalla H 5, codal a 0,5 m: pruebas «${lp && lp.v}» ${lp && lp.ok} · producción ${lq && lq.ok}`);
  /* VEd era 531 kN con la separación de 3.17.0; con IX-01 (Auditoría IX) el codal se dimensiona con la
     reacción del apoyo más cargado y su separación automática baja: el VEd que se escribe es el de la viga */
  const xa = Rp.atado.niveles[0], vEd = xa.V.toFixed(1).replace('.', ',');
  ok(lp && lp.v.includes('VEd = ' + vEd) && xa.V + 1e-9 >= 0.6 * xa.q * xa.s && !lp.ok && !Rp.dic.todo, ID, 'en pruebas la viga de atado no cumple a cortante y el dictamen lo dice (VEd = ' + vEd + ' kN)');
  ok(lq && !/VEd/.test(lq.v) && lq.ok && Rq.dic.todo, ID, 'en producción, como antes: cumple');
}
fin(ID);
