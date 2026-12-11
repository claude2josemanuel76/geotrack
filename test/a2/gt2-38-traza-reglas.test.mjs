/* GT2-38 · Cada comprobación recibe su fórmula y referencia propias en la trazabilidad, con los
   nombres reales que da el cálculo: el bloque de Kranz no es el arrancamiento del tirante y el
   anclaje de una armadura no es su flexión. */
import { mod, ok, fin } from './_comun.mjs';
const P = await mod('src/js/core/proyecto.js');
const { calcular } = await mod('src/js/core/calculo.js');
const { calcularZapata } = await mod('src/js/core/zapata/calculo.js');
const ZM = await mod('src/js/core/zapata/modelo.js');
const T = await mod('src/js/core/traza.js');
const ID = 'GT2-38';

const m = P.modeloPorDefecto();
m.geom.H = 6;
m.geom.apoyos = [{ z: 1.5, tipo: 'anclaje', k: 20000 }];
const R = calcular(m);
const L = T.trazar(R.dic.R.map(l => ({ ...l })));
const kr = L.find(l => /bloque de Kranz/.test(l.c)), ar = L.find(l => /^Arrancamiento del tirante/.test(l.c));
console.log(`   ${kr ? kr.c : '(sin Kranz)'} → ${kr && kr.traza.formula}`);
console.log(`   ${ar ? ar.c : '(sin arrancamiento)'} → ${ar && ar.traza.formula}`);
ok(kr && /Kranz/.test(kr.traza.ref) && /A posible/.test(kr.traza.formula), ID, 'Kranz con su referencia y su fórmula');
ok(ar && /π·D·L·τ/.test(ar.traza.formula) && /tendón/.test(ar.traza.formula), ID, 'el arrancamiento con la suya (bulbo, tendón y adherencia)');
ok(kr && ar && kr.traza.formula !== ar.traza.formula, ID, 'Kranz y el arrancamiento no comparten fórmula');

const mz = ZM.modeloPorDefecto();
const Z = calcularZapata(mz);
const Lz = T.trazar((Z.comp || []).map(l => ({ ...l })));
const an = Lz.filter(l => /^Anclaje/.test(l.c)), arm = Lz.find(l => /^Armadura/.test(l.c));
console.log(`   ${an.map(l => l.c).join(', ')} → ${an[0] && an[0].traza.formula}`);
ok(an.length > 0 && an.every(l => /8\.4/.test(l.traza.ref) && /lb/.test(l.traza.formula)), ID, 'el anclaje de las armaduras con EC2 8.4 y lb');
ok(arm && an[0] && arm.traza.formula !== an[0].traza.formula, ID, 'anclaje y armadura con fórmulas distintas');
fin(ID);
