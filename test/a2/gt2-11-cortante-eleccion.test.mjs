/* GT2-11 · La elección automática del elemento discreto exige cortante, no solo flexión:
   un carril más ligero que pasa a flexión y no a cortante no se adopta si hay otro que pasa.
   El catálogo de fábrica no da el caso (96 combinaciones probadas), así que se añade un
   carril sintético con el módulo del UIC 60 y un alma de 2 mm, más ligero que todos. */
import { mod, ok, fin } from './_comun.mjs';
const { cargarFabrica } = await mod('test/catalogos-prueba.mjs');
cargarFabrica([{ id: 'prueba-gt2-11', nombre: 'Prueba GT2-11', fuente: 'sintético', tipo: 'carriles',
  carriles: [{ nom: 'Carril alma fina', kg: 20, A: 30, Ix: 3038, W: 334, h: 172, b: 150, tipo: 'vignole', cab: 72, ea: 2, ep: 14 }] }]);
const { modeloPorDefecto } = await mod('src/js/core/proyecto.js');
const C = await mod('src/js/core/calculo.js');
const K = await mod('src/js/core/cortante.js');
const ID = 'GT2-11';
for (const [H, phi, verif] of [[3, 30, null], [2.5, null, { activa: true, L: 7.5, s: 0.4 }]]) {
  const m = modeloPorDefecto(); m.geom.H = H; m.acero.elemento = 'carril';
  if (phi) m.estratos = m.estratos.map(e => ({ ...e, phi }));
  if (verif) m.verif = verif;
  const R = C.calcular(m, { rapido: true }), mj = R.mejorCarril;
  const sadm = R.inp.fyC / R.inp.gM, VE = K.vRdElemento(mj.c, R.inp.fyC, sadm);
  const cl = K.comprobarLey(mj.E, VE.VRd, mj.c.W * sadm / 1000, mj.s, VE.fAlma);
  const fina = (R.gob.carriles || []).find(x => x.c.nom === 'Carril alma fina');
  console.log(`   ${verif ? 'verificación' : 'dimensionado'}: adoptado ${mj.c.nom} a ${mj.s.toFixed(2)} m · cortante ${cl.cumple ? 'cumple' : 'NO cumple'}`);
  ok(cl.cumple && mj.c.nom !== 'Carril alma fina', ID,
     `${verif ? 'verificación' : 'dimensionado'}: el adoptado pasa a cortante (${mj.c.nom})`);
  if (!verif) ok(fina && fina.viable && fina.M <= fina.c.W * sadm / 1000 * 1.001, ID, 'caso de partida: el carril de alma fina pasa a flexión');
}
fin(ID);
