/* Auditoría VI · bloque A (datos de entrada) y tolerancia de acero.
   VI02 anclaje, V10 luz del codal, V03 cu de la losa, V13 tolerancia, GT3-01 interacción M–V sin
   saltos, GT3-02 leyes de cortante vacías o mal formadas.
   Ejecutar con A2_RAIZ=<copia 3.14.1> para ver que fallaban. */
import { mod, ok, fin, caso } from './_comun.mjs';
const P = await mod('src/js/core/proyecto.js');
const LM = await mod('src/js/core/losa/modelo.js');
const F = await mod('src/js/core/foso.js');
const CT = await mod('src/js/core/cortante.js');

const leer = id => { const d = caso(id); return d; };
const errHinca = id => P.validar(P.migrar(leer(id)));


/* VI02 · los datos del anclaje no se sustituyen en silencio */
ok(errHinca('VI02-d50').some(e => /diámetro de perforación/.test(e)), 'VI02', 'perforación de 50 mm: se rechaza (antes se calculaba con 60 mm)');
ok(errHinca('VI02-beta70').some(e => /inclinación/.test(e)), 'VI02', 'inclinación de 70°: se rechaza (antes se calculaba con 60°)');
ok(errHinca('VI02-s0').some(e => /separación horizontal/.test(e)), 'VI02', 'separación 0: se rechaza (antes se calculaba con 1 m)');
ok(errHinca('VI02-d60').length === 0, 'VI02', 'perforación de 60 mm, dentro del intervalo: se admite');

/* V10 · codal sin luz */
const pc = P.modeloPorDefecto(); pc.geom.H = 5; pc.geom.apoyos = [{ z: 1.5, tipo: 'codal', k: 20000 }];
pc.codal.luz = 0;
ok(P.validar(pc).some(e => /luz del codal/.test(e)), 'V10', 'luz del codal 0: el proyecto no se calcula');
pc.codal.luz = 6;
ok(!P.validar(pc).some(e => /luz del codal/.test(e)), 'V10', 'luz de 6 m: se admite');
const pa = P.modeloPorDefecto(); pa.geom.H = 5; pa.geom.apoyos = [{ z: 1.5, tipo: 'anclaje', k: 20000 }]; pa.codal.luz = 0;
ok(!P.validar(pa).some(e => /luz del codal/.test(e)), 'V10', 'con tirantes y sin codales, la luz del codal no se pide');

/* V03 · losa en arcilla con cu = 0 */
const ml = LM.modeloPorDefecto();
ml.estratos = [{ n: 'Arcilla', e: 100, phi: 30, c: 0, dr: 'coh', cu: 0, dd: 0, g: 18, gs: 20, E: 30, Eoed: 30, nu: .3, kh: 15000, N: 25, k: 1e-4 }];
const vl = LM.validar;
ok(vl(ml).some(e => /cu > 0/.test(e)), 'V03', 'losa sobre arcilla con cu = 0: se pide cu (antes solo largo plazo, FS 16,6)');
ml.estratos[0].cu = 10;
ok(!vl(ml).some(e => /cu > 0/.test(e)), 'V03', 'con cu = 10 kPa se admite');

/* V13 · tolerancia de pandeo del codal */
const p = F.pandeoBarra({ A: 26, Iz: 167.3, Wy: 89.9, kg: 20.4 }, 3, 275 / 1.5, 275);
for (const r of [0.999, 1, 1.0005, 1.002])
  ok(F.cumplePandeo(p.NbRdEf * r, p) === (r <= 1), 'V13', `N = ${r} · Nb,Rd: ${r <= 1 ? 'cumple' : 'no cumple'}`);

/* GT3-01 · interacción sin salto favorable al llegar a VRd */
const ley = (V, M) => ({ zs: [0, 1], Ms: [M, M], Vs: [V, V] });
const usos = [0.95, 0.99, 0.999, 1, 1.001].map(f => CT.comprobarLey(ley(100 * f, 70), 100, 100).interaccion.uso);
ok(usos.every((u, i) => i === 0 || u >= usos[i - 1] - 1e-12), 'GT3-01', 'el uso no baja al acercarse VEd a VRd: ' + usos.map(u => u.toFixed(3)).join(' → '));
ok(!CT.comprobarLey(ley(100, 70), 100, 100).cumple, 'GT3-01', 'VEd = VRd con momento: no cumple (resistencia residual nula)');
const vg = { h: 300, tw: 11, tf: 19, A: 149, Wy: 1680 };
const uv = [0.99, 0.999, 1].map(f => { const R = CT.vRdElemento(vg, 275, 275 / 1.05); return CT.comprobarViga(vg, [{ V: R.VRd * f, sM: 150, sN: 0 }], 275, 275 / 1.05).usoMV; });
ok(uv[2] >= uv[1] - 1e-12 && uv[1] >= uv[0] - 1e-12, 'GT3-01', 'viga: el uso combinado no baja al llegar a VRd: ' + uv.map(u => u.toFixed(3)).join(' → '));

/* GT3-02 · leyes inválidas */
ok(CT.comprobarLey({ zs: [0, 1, 2], Ms: [0, 10, 0], Vs: [1, 2] }, 100, 100).noResuelto === true, 'GT3-02', 'Vs con otra longitud: no resuelto (antes, pendiente de M)');
ok(CT.comprobarLey({ zs: [0, 1, 2], Ms: [0, 10, 0], Vs: [0, 90, NaN] }, 100, 100).noResuelto === true, 'GT3-02', 'Vs con NaN: no resuelto');
const tip = CT.comprobarLey({ zs: Float64Array.from([0, 1]), Ms: Float64Array.from([0, 1]), Vs: Float64Array.from([95, 95]) }, 100, 100);
ok(tip.exacto === true && tip.VEd === 95, 'GT3-02', 'vectores tipados: se usa el cortante del modelo, no la pendiente de M');
ok(CT.comprobarViga(vg, [], 275, 275 / 1.05).cumple === false, 'GT3-02', 'viga sin puntos: no cumple (antes, una lista vacía cumplía)');
ok(CT.comprobarViga(vg, [{ V: NaN, sM: 10, sN: 0 }], 275, 275 / 1.05).cumple === false, 'GT3-02', 'viga con V = NaN: no cumple (antes contaba como cero)');
fin('Auditoría VI · bloque A');
