/* GT2-36 · El armado de la losa usa el canto útil de las barras dispuestas: con Ø25 (y Ø25 de
   la capa de debajo en y), la armadura necesaria y la fisura salen con ese canto, no con el de Ø16. */
import { mod, ok, fin } from './_comun.mjs';
const AR = await mod('src/js/core/losa/armado.js');
const { hormigon, acero, ambiente } = await mod('src/js/core/muro/materiales.js');
const ID = 'GT2-36';
const mat = { H: hormigon('HA-30'), A: acero('B500S'), amb: ambiente('XC2'), recInf: 50, recSup: 50, diametros: [25] };
const h = 0.6, M = 520;                                    // kN·m/m en las cuatro capas
const nodosM = [{ A: 1, wa: { xb: M, yb: M, xt: -M, yt: -M }, wq: { xb: 0.6 * M, yb: 0.6 * M, xt: -0.6 * M, yt: -0.6 * M } }];
const R = AR.armarLosa(nodosM, mat, h, 0.0009, 'unica');
const c = R.capas.find(x => x.id === 'yb');
const phi = Math.max(c.base ? c.base.phi : 0, c.refuerzo ? c.refuerzo.phi : 0);
const dReal = AR.cantoUtil(c, h, mat, phi), d16 = AR.cantoUtil(c, h, mat, 16);
console.log(`   capa yb: Ø${phi} · d ${dReal.toFixed(1)} mm (con Ø16 serían ${d16.toFixed(1)}) · As nec ${Math.round(c.AsMax)} mm²/m, dispuesta ${Math.round(c.AsTotal)}`);
ok(phi === 25, ID, 'caso de partida: se disponen Ø25');
/* la necesaria con el canto real */
const { armaduraFlexion } = await mod('src/js/core/muro/seccion.js');
const fl = armaduraFlexion ? armaduraFlexion(M, dReal, mat.H, mat.A) : null;
ok(fl && Math.abs(c.AsMax - Math.max(fl.As, 0)) < 1, ID, `As necesaria con d = ${dReal.toFixed(1)} mm: ${fl && Math.round(fl.As)} mm²/m`);
ok(c.AsTotal >= c.AsMax - 1e-6 || !R.ok, ID, 'la dispuesta cubre la necesaria real, o no cumple');
fin(ID);
