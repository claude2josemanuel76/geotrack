/* 3.16.0 · Viga de atado de los tirantes: dos perfiles iguales con el hueco del tendón entre ellos,
   chapa de anclaje tipo y cuña, medidas; los codales siguen con un perfil. */
import { mod, ok, fin } from './a2/_comun.mjs';
const pm = await mod('src/js/core/proyecto.js'), C = await mod('src/js/core/calculo.js');
const AT = await mod('src/js/core/atado.js'), { VIGAS, vigaPorNombre } = await mod('src/js/core/catalogos.js');

const tirante = (o = {}) => {
  const p = pm.modeloPorDefecto(); p.geom.H = 6; p.geom.apoyos = [{ z: 1.5, tipo: 'anclaje', k: 20000 }];
  Object.assign(p.atado, o); return p;
};
/* la pareja: doble módulo y peso, dos almas, el perfil suelto de una «2 UPN» del catálogo */
{ const heb = vigaPorNombre('HEB 200'), par = AT.parejaDe(heb, 170);
  ok(par.nom === '2 HEB 200' && par.Wy === 2 * heb.Wy && par.kg === 2 * heb.kg && par.almas === 2 && par.hueco === 170, 'pareja', 'HEB 200 → 2 HEB 200 con doble Wy y peso');
  const u = AT.unidadDe(vigaPorNombre('2 UPN 200'));
  ok(u.nom === 'UPN 200' && u.Wy === 191 && u.b === 75 && u.forma === 'U', 'pareja', 'la «2 UPN 200» del catálogo se parte en dos UPN 200');
  ok(AT.parejaDe(vigaPorNombre('2 UPN 200'), 150).Wy === 382, 'pareja', '2 UPN 200 separadas: el mismo módulo que juntas'); }
/* automático: pareja con hueco Ø perforación + 20 mm redondeado a 10 */
{ const R = C.calcular(tirante()), x = R.atado.niveles[0], t = R.tirantes.lista[0];
  ok(x.pareja && /^2 /.test(x.viga.nom) && x.hueco === Math.ceil((t.dp + 20) / 10) * 10, 'auto', `${x.viga.nom} con hueco ${x.hueco} mm (Ø ${t.dp})`);
  ok(x.cumple && Math.abs(x.sig - x.M * 1000 / x.viga.Wy) < 1e-9, 'auto', 'σ = M / (2·Wy) y cumple');
  /* es la pareja más ligera que cumple */
  const sadm = x.sadm, mejor = [...new Map(VIGAS.map(v => [AT.unidadDe(v).nom, v])).values()]
    .map(v => AT.parejaDe(v, x.hueco)).filter(v => x.M * 1000 / v.Wy <= sadm * 1.000001).sort((a, b) => a.kg - b.kg)[0];
  ok(mejor.nom === x.viga.nom, 'auto', `la más ligera: ${mejor.nom}`);
  ok(x.chapa && x.chapa.a === Math.ceil((2 * x.viga.b + x.hueco) / 10) * 10 && x.chapa.t >= 20 && x.chapa.n === Math.ceil(R.inp.Lm / x.s), 'chapa',
    `chapa ${x.chapa.a}×${x.chapa.a}×${x.chapa.t}, ${x.chapa.n} uds en ${R.inp.Lm} m`);
  ok(Math.abs(R.atado.kgChapas - x.chapa.n * x.chapa.kg) < 1e-9 && R.atado.kgmChapas > 0, 'chapa', 'las chapas se miden'); }
/* hueco a mano y aviso si es menor que la perforación */
{ const R = C.calcular(tirante({ hueco: 120 }));
  ok(R.atado.niveles[0].hueco === 120 && R.atado.avisos.some(a => /menor que la perforación/.test(a)), 'hueco', 'hueco 120 mm a mano, con aviso'); }
/* perfil impuesto: con tirantes, su pareja */
{ const R = C.calcular(tirante({ perfil: 'HEB 160' }));
  ok(R.atado.niveles[0].viga.nom === '2 HEB 160' && R.atado.niveles[0].impuesta, 'impuesto', 'HEB 160 impuesto → 2 HEB 160'); }
/* los codales siguen con un perfil */
{ const p = pm.modeloPorDefecto(); p.geom.H = 5; p.geom.apoyos = [{ z: 1, tipo: 'codal', k: 20000 }];
  const x = C.calcular(p).atado.niveles.find(n => !n.nula);
  ok(x && !x.pareja && !x.chapa && !/^2 (HEB|IPE)/.test(x.viga.nom), 'codal', `codal: ${x && x.viga.nom}, un perfil`); }
fin('Viga de atado de los tirantes (3.16.0)');
