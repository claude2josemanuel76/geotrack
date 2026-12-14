/* Auditoría VI · pantallas (GT4-01 cortante del voladizo, GT4-02 empotramiento con las cotas
   reales, GT4-03 Bishop con la pantalla como interfaz, GT4-04 subpresión con el nivel sobre la
   coronación), celosías (GT4-05), asiento de zapatas (GT4-07) y armado, punzonamiento y tráfico de
   losas (GT4-09, GT4-10, GT4-11, GT4-14, GT4-15, GT3-03, GT3-05, GT3-06). Las referencias son las
   de la auditoría (cruce/original/05_reproducir_IV.mjs y Auditoria_III). Ejecutar con
   A2_RAIZ=<copia 3.14.1> para ver que fallaban. */
import fs from 'node:fs';
import path from 'node:path';
import { RAIZ, mod, ok, fin, caso } from './_comun.mjs';
const { leerProyecto } = await mod('src/js/core/esquema.js');
const C = await mod('src/js/core/calculo.js'), F = await mod('src/js/core/filtracion.js');
const Cel = await mod('src/js/core/celosia.js'), Fo = await mod('src/js/core/foso.js');
const Z = await mod('src/js/core/zapata/calculo.js'), S = await mod('src/js/core/losa/subsuelo.js');
const H = await mod('src/js/core/losa/armado.js'), Mt = await mod('src/js/core/muro/materiales.js');
const LM = await mod('src/js/core/losa/modelo.js'), L = await mod('src/js/core/losa/calculo.js');
const near = (a, b, t = 1e-6) => Math.abs(a - b) < t;
const sand = (phi = 30, e = 100) => ({ n: 'arena', e, phi, c: 0, dr: 'gran', dd: 0, g: 18, gs: 20 });
const inp = { H: 4, Dmax: 30, q: 0, nfT: 100, nfI: 100, alfa: 0, optMin: false, optGrieta: false, apoyos: [], FS: 1.5 };

/* GT4-01 · presión uniforme de 100 kPa en un voladizo de H: V = 100·H y M = 50·H² exactos */
{ let peor = 0;
  for (const h of [.5, 1, 2, 4, 8]) { const n = Math.round(h / .02) + 1;
    const r = C.esfuerzosVoladizo({ n, iH: n - 1, pa: Array(n).fill(100), uw: Array(n).fill(0), pp: Array(n).fill(0) }, { H: h, Dmax: 0, apoyos: [], FS: 1 }, 0, 1);
    peor = Math.max(peor, Math.abs(r.Vmax - 100 * h), Math.abs(r.Mmax - 50 * h * h)); }
  ok(peor < 1e-6, 'GT4-01', `voladizo con presión uniforme: V y M exactos (desviación ${peor.toExponential(1)}; antes +2 kN/m)`); }
/* GT4-02 · empotramiento en arena φ 40 con H fuera de la rejilla: FS = 1,5 exacto */
for (const h of [1.009, 1.011, 2.009]) {
  const i = { ...inp, H: h }, p = C.perfilEmpujes(i, [sand(40)], 'LP'), D = C.resolverD(p, i, 1);
  const K = (1 - Math.sin(40 * Math.PI / 180)) / (1 + Math.sin(40 * Math.PI / 180)), FS = D ** 3 / (K * K * (h + D) ** 3);
  ok(FS >= 1.5 - 1e-6 && FS < 1.5 + 1e-4, 'GT4-02', `H ${h}: D ${D.toFixed(4)} m con FS ${FS.toFixed(5)} ≥ 1,5`);
}
/* GT4-03 · Bishop sin drenaje: con 40 rebanadas, no más del 0,5 % por encima de la integral */
for (const [xc, R] of [[3, 12], [4, 12]]) {
  const e = [{ ...sand(0), dr: 'coh', cu: 40 }], p = C.perfilEmpujes(inp, e, 'CP');
  const x1 = xc - Math.sqrt(R * R - 16), x2 = xc + Math.sqrt(R * R - 64); let W = 0, Rr = 0;
  for (let i = 0; i < 200000; i++) { const x = x1 + (x2 - x1) * (i + .5) / 200000, dx = x - xc, ca = Math.sqrt(1 - (dx / R) ** 2), h = (x < 0 ? 0 : -4) - 4 + R * ca;
    if (h > 0) { W += 18 * h * (-dx / R); Rr += 40 / ca; } }
  const ref = Rr / W, fs = C.bishopFS(inp, e, p, xc, 4, R, 40).FS;
  ok(fs / ref - 1 <= 0.005, 'GT4-03', `círculo (${xc}, 4, ${R}): FS ${fs.toFixed(4)} frente a ${ref.toFixed(4)} (${(100 * (fs / ref - 1)).toFixed(2)} %)`);
}
/* GT4-04 · nivel del trasdós 2 m sobre la coronación: U = γw·(z + 2) */
{ const r = F.filtracion({ H: 4, nfT: -2, nfI: 0 }, [{ ...sand(30, 4), k: 1e-4 }, { ...sand(0, 4), n: 'arcilla', dr: 'coh', gs: 22, k: 1e-9 }, { ...sand(), k: 1e-4 }], 5);
  ok(r.upl && near(r.upl.U, 9.81 * 10, 1e-9) && r.upl.FS < 1 / .9, 'GT4-04', `subpresión ${r.upl && r.upl.U.toFixed(2)} kPa = 9,81·10 y FS ${r.upl && r.upl.FS.toFixed(3)} < 1,11`); }
/* GT4-05 · celosía que no resiste ni su peso: no cumple con N = 0 */
{ const cat = JSON.parse(fs.readFileSync(path.join(RAIZ, 'recursos/catalogos/celosias.json'), 'utf8')).celosias[0];
  const r = Cel.pandeoCelosia(cat, 24, 275 / 1.05, 275, 0, true);
  ok(r.enN.u > 1 && !Fo.cumplePandeo(0, r), 'GT4-05', `${cat.nom} de 24 m: u ${r.enN.u.toFixed(2)} con su peso y no cumple`); }
/* GT4-07 · una capa blanda de 25 mm entre dos subcapas cuenta en el asiento */
{ const hard = { ...sand(), E: 30, Eoed: 30, nu: .3 }, b = { nf: 100, D: 1, B: 3, L: 3, corrida: false, sigma: () => 100, smed: 100, m: .2 };
  const a = Z.asientoZapata({ ...b, estratos: [hard] }), top = 1 + 10 * a.H / 60 + .001, e = .025;
  const t = Z.asientoZapata({ ...b, estratos: [{ ...hard, e: top }, { ...hard, e, E: 1, Eoed: 1 }, { ...hard, e: 100 }] });
  let d = 0; for (let i = 0; i < 10000; i++) { const z = top - 1 + e * (i + .5) / 10000; d += 4 * S.tensionEsquina(82, 1.5, 1.5, z) * (1 / 1000 - 1 / 30000) * e / 10000; }
  ok(near(t.sCentro, a.sCentro + d, 1e-5), 'GT4-07', `asiento ${(1000 * t.sCentro).toFixed(2)} mm = ${(1000 * (a.sCentro + d)).toFixed(2)} con la capa blanda`); }

/* losas: armado y punzonamiento */
const mat = { H: Mt.hormigon('HA-25'), A: Mt.acero('B500S'), amb: { wmax: .3 }, recInf: 50, recSup: 50, diametros: [12, 16, 20, 25] };
const nodo = h => ({ h, A: 1, wa: { xb: 0, yb: 0, xt: 0, yt: 0 }, wq: { xb: 0, yb: 0, xt: 0, yt: 0 } });
/* GT4-09 · recrecido sin flexión: la cuantía mínima del recrecido se exige en todas las capas */
for (const esquema of H.ESQUEMAS) { const r = H.armarLosa([nodo(.8)], mat, .3, .002, esquema);
  ok(!r.ok || r.capas.every(c => c.base && c.AsTotal >= .002 * .8 * 1e6 * .5 - 1e-6 && c.AsTotal >= c.AsMax - 1e-6), 'GT4-09',
     `${esquema}: ${r.ok ? 'cumple con ' + r.capas.map(c => c.AsTotal.toFixed(0)).join('/') + ' mm²/m' : 'no cumple'}`); }
/* GT4-11 · losa de 1 m solo con Ø12: o llega al mínimo en cada capa o no cumple */
for (const esquema of H.ESQUEMAS) { const r = H.armarLosa([nodo(1)], { ...mat, diametros: [12] }, 1, .002, esquema);
  ok(!r.ok || r.capas.every(c => c.base && c.AsTotal >= r.AsMin - 1e-6), 'GT4-11', `${esquema}: ${r.ok ? 'cumple con ' + r.capas.map(c => c.AsTotal.toFixed(0)).join('/') : 'no cumple'} (mínimo ${r.AsMin.toFixed(0)})`); }
for (const id of ['GT4-09-auto', 'GT4-11-unica', 'GT4-11-auto']) {
  const m = LM.migrar(leerProyecto(JSON.stringify(caso(id))).datos), r = L.calcularLosa(m), min = id.startsWith('GT4-09') ? 1080 : 1440;
  ok(!r.ok || r.arm.capas.every(c => c.base && c.AsTotal >= min - 1e-6 && c.okFlexion), id.slice(0, 6), `${id}: ${r.ok ? 'cumple con ' + r.arm.capas.map(c => c.AsTotal.toFixed(0)).join('/') : 'no cumple'}`);
}
const pu = { p: { x: 0, y: 0, bx: .6, by: .6 }, d: .35, h: .43, rho: .003, H: mat.H, dentro: () => true, presion: () => 0, pesoLosa: 0, phiCerco: 10, fyk: 500 };
/* GT4-10 · momento sin cortante: la tensión es k·M/(W1·d), no cero */
{ const a = H.punzonamiento({ ...pu, VEd: 0, M: { x: 3000, y: 0 } }), b = H.punzonamiento({ ...pu, VEd: .01, M: { x: 3000, y: 0 } });
  ok(!a.ok && near(a.vEd, b.vEd, 1e-4), 'GT4-10', `M 3000 kN·m sin cortante: vEd ${a.vEd.toFixed(3)} MPa (con VEd → 0, ${b.vEd.toFixed(3)}) y no cumple`); }
/* GT3-05 · carga hacia abajo dentro del perímetro: el cortante sube */
{ const r = H.punzonamiento({ ...pu, VEd: 1000, cargaSup: () => 150 });
  ok(r.dV < 0 && near(r.Vred, 1000 - r.dV, 1e-6), 'GT3-05', `ΔV ${r.dV.toFixed(1)} kN: V reducido ${r.Vred.toFixed(1)} = 1000 − ΔV`); }
/* GT3-06 · de dos comprobaciones, manda la que falla aunque tenga más margen en el perímetro */
{ const falla = { ok: false, r: 3 }, cumple = { ok: true, r: 1.2 };
  ok(typeof L.peorPunz === 'function' && L.peorPunz(falla, cumple) && !L.peorPunz(cumple, falla), 'GT3-06', 'un fallo en la cara no queda tapado por otra posición con menos margen'); }
/* GT3-03 · las posiciones con despegue se revisan para cada vehículo */
{ const lc = fs.readFileSync(path.join(RAIZ, 'src/js/core/losa/calculo.js'), 'utf8');
  const trozo = lc.slice(lc.indexOf('const porV = new Map();'), lc.indexOf('const ruedas = (d, f)'));
  const despegues = [0, 1, 2].flatMap(vehiculo => Array.from({ length: 24 }, (_, j) => ({ vehiculo, j, M: j })));
  const sel = new Function('T', 'm', trozo + ';return elegidas;')({ despegues }, { trafico: {} });
  const n = [0, 1, 2].map(v => sel.filter(x => x.vehiculo === v).length);
  ok(n.every(x => x >= 8), 'GT3-03', `posiciones revisadas por vehículo: ${n.join(' · ')}`); }
/* GT4-14 · el punzonamiento usa el canto útil del diámetro armado */
{ const m = LM.modeloPorDefecto(); Object.assign(m.geom, { Lx: 6, Ly: 6, h: .35, D: .5, malla: .5 });
  m.material.diametros = [25]; m.cargas.pilares = [LM.pilar(3, 3, 900, 300)]; m.cargas.uniforme = { G: 2, Q: 2 };
  const r = L.calcularLosa(m), phi = r.arm.phiCanto, d = (H.cantoUtil(H.CAPAS[0], .35, r.mat, phi) + H.cantoUtil(H.CAPAS[1], .35, r.mat, phi)) / 2000;
  ok(phi === 25 && near(r.punz[0].d, d, 1e-9), 'GT4-14', `Ø${phi}: d del punzonamiento ${r.punz[0].d.toFixed(4)} = ${d.toFixed(4)} m`); }
/* GT4-15 · los cercos de un recrecido bajo el pilar entran en la medición */
{ const m = LM.modeloPorDefecto(); Object.assign(m.geom, { Lx: 6, Ly: 6, h: .3, D: .5, malla: .5, zonas: [{ x: 3, y: 3, bx: 1.2, by: 1.2, h: .5 }] });
  m.cargas.pilares = [LM.pilar(3, 3, 900, 300)]; m.cargas.uniforme = { G: 2, Q: 2 };
  const r = L.calcularLosa(m), kg = (r.punzRecrecidos[0] && r.punzRecrecidos[0].armadura && r.punzRecrecidos[0].armadura.kg) || 0;
  ok(kg > 0 && r.med.acePunz >= kg - 1e-9, 'GT4-15', `cercos del recrecido ${kg.toFixed(1)} kg; medidos ${r.med.acePunz.toFixed(1)} kg`); }
/* V09 · voladizo en situación extraordinaria: el equilibrio límite usa el coeficiente persistente
   (criterio del usuario: la tabla 2.1 no da el extraordinario) */
{ const PM = await mod('src/js/core/proyecto.js');
  const [pt, ex] = ['V09-pt', 'V09-ex'].map(id => C.calcular(PM.migrar(leerProyecto(JSON.stringify(caso(id))).datos)));
  ok(near(ex.inp.FS, 1.67, 1e-9) && near(ex.gob.tab.D0, pt.gob.tab.D0, 1e-9), 'V09', `extraordinaria: divisor ${ex.inp.FS} y D ${ex.gob.tab.D0.toFixed(3)} m, igual que la persistente`); }
fin('Auditoría VI · pantallas, celosías, asientos y losas');
