/* Pruebas del módulo de muros de hormigón en voladizo. Ejecutar con: npm test
   Cada número se comprueba contra un cálculo a mano hecho aparte. */
import { cargarFabrica } from './catalogos-prueba.mjs';
cargarFabrica();
import { hormigon, acero, anclajeBasico, areaPorMetro } from '../src/js/core/muro/materiales.js';
import { armaduraFlexion, momentoUltimo, cortanteSinArmadura, aberturaFisura, elegirBarras,
         minimaMecanica } from '../src/js/core/muro/seccion.js';
import { kaRankine, kpRankine, k0, empujePlano } from '../src/js/core/muro/empujes.js';
import { modeloPorDefecto, migrar, validar, geometria, ESQUEMA } from '../src/js/core/muro/modelo.js';
import { estabilidadMuro, cargaHundimiento } from '../src/js/core/muro/estabilidad.js';
import { calcularMuro, contextoMuro, exigenciasMuro } from '../src/js/core/muro/calculo.js';
import { esfuerzosAlzado } from '../src/js/core/muro/armado.js';

let fallos = 0, total = 0;
const ok = (cond, msg) => { total++; if (!cond) { fallos++; console.log('  FALLO:', msg); } };
const cerca = (a, b, t) => Math.abs(a - b) <= t;

console.log('HINCA Suite · muros de hormigón en voladizo\n');

/* 1 · materiales */
const H25 = hormigon('HA-25'), H30 = hormigon('HA-30'), B500 = acero('B500S');
ok(cerca(H30.fctm, 2.896, 0.002) && cerca(H30.fcd, 20, 1e-9), 'HA-30: fctm 2,90 y fcd 20 MPa');
ok(cerca(B500.fyd, 434.78, 0.01), 'B500S: fyd 434,8 MPa');
/* lb,rqd = φ/4·fyd/(2,25·fctd), Ø16 en HA-30: fctd = 0,7·2,896/1,5 = 1,351 */
ok(cerca(anclajeBasico(16, H30, B500), 16 / 4 * 434.78 / (2.25 * 1.3515), 1), 'anclaje básico de un Ø16 en HA-30: ' + anclajeBasico(16, H30, B500).toFixed(0) + ' mm');
console.log('1 materiales → HA-30 fctm', H30.fctm.toFixed(2), '· B500S fyd', B500.fyd.toFixed(1));

/* 2 · flexión: M = 100 kN·m/m, d = 350 mm, HA-25 → μ 0,0490, ω 0,0502, As 674 mm²/m */
const fl = armaduraFlexion(100, 350, H25, B500);
ok(cerca(fl.As, 674.1, 2), 'As para 100 kN·m/m en HA-25 con d = 350: ' + fl.As.toFixed(1));
ok(cerca(momentoUltimo(fl.As, 350, H25, B500), 100, 0.05), 'y esa armadura resiste justo 100 kN·m/m');
ok(!armaduraFlexion(900, 250, H25, B500).ok, 'una sección pequeña con mucho momento no es dúctil');
ok(cerca(minimaMecanica(250, H30, B500), 0.26 * 2.896 / 500 * 1000 * 250, 0.5), 'mínima mecánica 0,26·fctm/fyk·b·d');
console.log('2 flexión → As', fl.As.toFixed(0), 'mm²/m · μ', fl.mu.toFixed(4));

/* 3 · cortante sin armadura: d 350, As 1000, HA-25 → manda vmín = 0,05·ξ^1,5·√25 */
const Vr = cortanteSinArmadura(350, 1000, H25);
const xi = 1 + Math.sqrt(200 / 350);
ok(cerca(Vr, 0.05 * xi ** 1.5 * 5 * 350, 0.5), 'VRd,c con la vmín del anejo nacional: ' + Vr.toFixed(1) + ' kN/m');
console.log('3 cortante → VRd,c', Vr.toFixed(1), 'kN/m');

/* 4 · fisuración y elección de barras */
const w20 = aberturaFisura(60, 300, 250, 45, 12, 20, H30).wk, w10 = aberturaFisura(60, 300, 250, 45, 12, 10, H30).wk;
ok(w10 < w20, 'con las barras más juntas la fisura es menor: ' + w10.toFixed(2) + ' < ' + w20.toFixed(2));
const b = elegirBarras(520, { diametros: [10, 12, 16] });
ok(b && b.As >= 520 && cerca(b.As, areaPorMetro(b.phi, b.s), 1e-9), 'el emparrillado elegido cubre lo necesario: Ø' + (b && b.phi) + ' c/' + (b && b.s));
console.log('4 fisura y barras → wk', w20.toFixed(2), 'mm a 20 cm ·', 'Ø' + b.phi + ' c/' + b.s, 'para 520 mm²/m');

/* 5 · coeficientes de empuje */
ok(cerca(kaRankine(30), 1 / 3, 1e-9) && cerca(kpRankine(30), 3, 1e-9) && cerca(k0(30), 0.5, 1e-9), 'Ka 1/3, Kp 3 y K0 0,5 con φ 30');
ok(cerca(kaRankine(30, 20), 0.4142, 0.001), 'Rankine con talud de 20°: K = 0,414 (paralelo al talud)');
console.log('5 coeficientes → Ka(30, β20)', kaRankine(30, 20).toFixed(4));

/* 6 · un muro sencillo, a mano: arena φ 30 γ 18, H 4, zapata 3 × 0,5, puntera 0,8,
       alzado de 0,3: E = ½·⅓·18·4,5² = 60,75 kN/m a 1,50 m;
       pesos 30 (x 0,95) + 37,5 (x 1,5) + tierras 136,8 (x 2,05) */
const m = modeloPorDefecto();
m.estratos = [{ n: 'Arena', dr: 'gran', e: 20, g: 18, gs: 20, phi: 30, c: 0, cu: 0, N: 20, dd: 0.5, kh: 20000 }];
m.cargas.q = 0;
Object.assign(m.geom, { modo: 'manual', plantilla: 'T', H: 4, hf: 0, tc: 0.3, tb: 0.3, B: 3, Lp: 0.8, hz: 0.5 });
const G = geometria(m.geom);
const ctx = contextoMuro(m, G);
const EX = exigenciasMuro(m.normativa);
const E = empujePlano(ctx, G.B - G.xB1, 0, 'LP', 0.01);
ok(cerca(E.EhG, 60.75, 0.05) && cerca(E.MyG / E.EhG, 1.5, 0.01), 'empuje sobre el trasdós virtual: ' + E.EhG.toFixed(2) + ' kN/m a ' + (E.MyG / E.EhG).toFixed(2) + ' m');
const S6 = estabilidadMuro(ctx, 'LP', EX, 0.01);
ok(cerca(S6.vuelco.FS, 365.19 / 91.125, 0.02), 'vuelco: FS = 365,2/91,1 = 4,01 → ' + S6.vuelco.FS.toFixed(3));
ok(cerca(S6.desliz.FS, 204.3 * Math.tan(2 / 3 * 30 * Math.PI / 180) / 60.75, 0.01), 'deslizamiento: FS = 204,3·tan 20°/60,75 (δ = ⅔·φ′, V07) → ' + S6.desliz.FS.toFixed(3));
ok(cerca(S6.base.e, 1.5 - 274.065 / 204.3, 0.01), 'excentricidad 1,5 − 274,07/204,3 = 0,159 m → ' + S6.base.e.toFixed(3));
ok(cerca(S6.base.smax, 204.3 / 3 * (1 + 6 * 0.1585 / 3), 0.6), 'σmáx = 68,1·(1 + 6·0,159/3) = 89,7 kPa → ' + S6.base.smax.toFixed(1));
console.log('6 muro a mano → vuelco', S6.vuelco.FS.toFixed(2), '· deslizamiento', S6.desliz.FS.toFixed(2), '· e', S6.base.e.toFixed(3), 'm');

/* 6 bis · con 10 kPa sobre el trasdós la base se comprueba con el peso de la
       sobrecarga sobre el talón y sin él (es variable y estabiliza):
       empuje de q = ⅓·10·4,5 = 15 kN/m a 2,25 m; peso sobre el talón 10·1,9 = 19 kN/m a 2,05 m
       sin él: V 204,3 · Mo 274,07 − 33,75 = 240,32 → e = 1,5 − 1,176 = 0,324 m
       con él: V 223,3 · Mo 240,32 + 38,95 = 279,27 → e = 1,5 − 1,251 = 0,249 m */
m.cargas.q = 10;
const S6q = estabilidadMuro(contextoMuro(m, G), 'LP', EX, 0.01);
/* GT-11 (R14): además se prueba sin el empuje de la sobrecarga: cuatro disposiciones */
ok(S6q.bases.length === 4 && S6q.base.conQ === false && S6q.base.comb.empuje === 1,
   'con sobrecarga se prueban las dos disposiciones y manda la que no cuenta su peso');
ok(cerca(S6q.base.e, 1.5 - 240.315 / 204.3, 0.01) && cerca(S6q.bases[0].e, 1.5 - 279.265 / 223.3, 0.01),
   'excentricidad sin el peso 0,324 m y con él 0,249 m → ' + S6q.base.e.toFixed(3) + ' · ' + S6q.bases[0].e.toFixed(3));
ok(S6q.hund.FS <= Math.min(...S6q.bases.map(b => {
  const h = cargaHundimiento({ B: 3, e: b.e, V: b.V, H: S6q.desliz.H, D: G.yF, suelo: m.estratos[0],
                               q0: S6q.hund.q0, gamma: S6q.hund.gamma, und: false });
  return h.qh / (b.V / h.Bs);
})) + 1e-9, 'el hundimiento toma la peor de las dos disposiciones: FS ' + S6q.hund.FS.toFixed(2));
m.cargas.q = 0;
console.log('6 bis sobrecarga → e', S6q.base.e.toFixed(3), 'sin su peso ·', S6q.bases[0].e.toFixed(3), 'con él');

/* 7 · hundimiento (CTE, anejo F): φ 30, q0 18, B* 2,88, sin inclinación:
       Nq 18,40 · Nγ 15,07 → qh = 18·18,40 + ½·2,88·18·15,07 */
const hu = cargaHundimiento({ B: 3, e: 0.06, V: 200, H: 0, D: 1, suelo: { phi: 30, c: 0 }, q0: 18, gamma: 18, und: false });
ok(cerca(hu.Nq, 18.40, 0.01) && cerca(hu.Ng, 15.07, 0.02), 'factores Nq 18,40 y Nγ 15,07 (1,5·(Nq−1)·tanφ)');
ok(cerca(hu.qh, 18 * hu.Nq + 0.5 * 2.88 * 18 * hu.Ng, 0.5), 'qh = q0·Nq + ½·B*·γ·Nγ = ' + hu.qh.toFixed(1) + ' kPa');
const huC = cargaHundimiento({ B: 2, e: 0, V: 100, H: 0, D: 1, suelo: { cu: 50 }, q0: 18, gamma: 18, und: true });
ok(cerca(huC.qh, 5.14 * 50 + 18, 0.2), 'sin drenaje: qh = 5,14·cu + q0 = ' + huC.qh.toFixed(1));
console.log('7 hundimiento → qh', hu.qh.toFixed(0), 'kPa drenado ·', huC.qh.toFixed(0), 'kPa sin drenaje');

/* 8 · agua: nivel a 1 m bajo coronación detrás y en la superficie delante:
       subpresión ((4,5−1) + 0,5)·9,81/2·3 = 58,9 kN/m */
const mA = JSON.parse(JSON.stringify(m)); mA.agua = { nfT: 1, nfI: 0 };
const SA = estabilidadMuro(contextoMuro(mA, geometria(mA.geom)), 'LP', EX, 0.01);
ok(cerca(SA.U, (3.5 + 0.5) * 9.81 / 2 * 3, 0.1), 'subpresión: ' + SA.U.toFixed(1) + ' kN/m');
ok(SA.vuelco.FS < S6.vuelco.FS && SA.desliz.FS < S6.desliz.FS, 'el agua empeora vuelco y deslizamiento');
console.log('8 agua → subpresión', SA.U.toFixed(1), 'kN/m');

/* 9 · esfuerzos del alzado: M en la base = ⅓·½·18·4²·4/3 = 64 kN·m/m, V = 48 kN/m */
const Ea = esfuerzosAlzado(ctx, 'LP', 0.01);
const iB = Ea.s.length - 1;
ok(cerca(Ea.MG[iB], 64, 0.3) && cerca(Ea.VG[iB], 48, 0.2), 'alzado: M ' + Ea.MG[iB].toFixed(2) + ' kN·m/m y V ' + Ea.VG[iB].toFixed(2) + ' kN/m en la base');
console.log('9 alzado → Mbase', Ea.MG[iB].toFixed(1), 'kN·m/m');

/* 10 · cálculo completo y dimensionado automático */
const d0 = modeloPorDefecto();
ok(validar(d0).length === 0, 'el proyecto por defecto es válido: ' + validar(d0).join(' / '));
const R = calcularMuro(d0);
ok(R.ok && R.dims && R.dims.ok, 'el dimensionado automático encuentra un muro que lo cumple todo');
const mult5 = x => Math.abs(x * 20 - Math.round(x * 20)) < 1e-6;
ok(['tb', 'hz', 'B', 'Lp'].every(k => mult5(R.dims.geom[k])), 'dimensiones en múltiplos de 5 cm: ' + JSON.stringify(R.dims.geom));
ok(R.G.Lp >= 0.2 * R.G.B - 1e-9 && R.G.Lt >= 0.2 * R.G.B - 1e-9, 'puntera y talón de al menos un 20 % del ancho');
ok(R.arm.alzado.vertical && R.arm.zapata.inferior && R.arm.zapata.superior, 'sale el armado del alzado y de la zapata');
ok(R.med.hormigon > 0 && R.med.acero > 0, 'y las mediciones: ' + R.med.hormigon.toFixed(2) + ' m³/m · ' + R.med.acero.toFixed(1) + ' kg/m');
const L = calcularMuro({ ...d0, geom: { ...d0.geom, plantilla: 'L' } });
ok(L.ok && L.G.Lp === 0, 'plantilla solo talón: sin puntera');
const Li = calcularMuro({ ...d0, geom: { ...d0.geom, plantilla: 'Linv' } });
ok(Li.G.Lt < 1e-9 && Li.avisos.some(a => /muy ancha/.test(a)), 'solo puntera: sin talón, y avisa de que la zapata sale muy ancha');
console.log('10 completo → B', R.G.B, 'Lp', R.G.Lp, 'tb', R.G.tb, 'hz', R.G.hz, '· manda', R.dims.gobierna);

/* 11 · proyectos */
const mig = migrar({ modulo: 'muro', esquema: 1, geom: { H: 2 }, estratos: d0.estratos });
ok(mig.esquema === ESQUEMA && mig.geom.H === 2 && mig.geom.tc === 0.30 && mig.material.hormigon === 'HA-30', 'un proyecto incompleto se completa con los valores por defecto');
const malo = modeloPorDefecto(); malo.geom.hf = 5;
ok(validar(malo).some(e => /coronación/.test(e)), 'las tierras de delante no pueden pasar de la coronación');
console.log('11 proyectos → migración y validación');

/* 12 · deslizamiento con diente (CTE DB SE-C, figura 6.15). Muro en T de 4 m sobre arena
   (φ 30, γ 18), alzado de 0,40, zapata de 3,00 × 0,50 con puntera de 0,80 y diente de
   0,40 × 0,40 en el extremo del talón. A mano:
   pesos 40 + 37,5 + 4 + 129,6 = 211,1; cuña bajo la zapata ½·2,6·0,4·18 = 9,36;
   empuje hasta el pie del diente ½·⅓·18·4,9² = 72,03; α = atan(0,4/2,6);
   N = 72,03·sen α + 220,46·cos α; T = 72,03·cos α − 220,46·sen α; FS = N·tan(δ)/T con δ = ⅔·30° = 20°
   (V07, Auditoría VI: antes 0,67·30° = 20,1°, el ⅔ redondeado que traía el valor por defecto) */
{
  const md = modeloPorDefecto();
  md.estratos = [{ n: 'Arena', dr: 'gran', e: 30, g: 18, gs: 20, phi: 30, c: 0, cu: 0, N: 20, dd: 0.5, kh: 20000 }];
  Object.assign(md.geom, { modo: 'manual', plantilla: 'T', H: 4, hf: 0, tc: 0.40, tb: 0.40, cara: 'trasdos',
                           B: 3.0, Lp: 0.8, hz: 0.5, diente: { usar: true, b: 0.4, h: 0.4, pos: 'talon' } });
  md.cargas = { q: 0, franja: { q: 0, a: 1, b: 2 }, N: 0, Hc: 0, Mc: 0 };
  md.agua = { nfT: 30, nfI: 30 };
  const Rd = calcularMuro(md), Dz = Rd.V.desliz;
  const a = Math.atan(0.4 / 2.6), Rx = 72.03, Ry = 211.1 + 9.36;
  const N = Rx * Math.sin(a) + Ry * Math.cos(a), T = Rx * Math.cos(a) - Ry * Math.sin(a);
  const FSm = N * Math.tan(2 / 3 * 30 * Math.PI / 180) / T;
  ok(Dz.diente && cerca(Dz.diente.alfa, a * 180 / Math.PI, 1e-6), 'plano de la puntera al pie del diente a ' + (a * 180 / Math.PI).toFixed(2) + '°');
  ok(cerca(Dz.diente.Wc, 9.36, 0.05) && cerca(Dz.diente.Ealto, 72.03, 0.15), 'cuña ' + Dz.diente.Wc.toFixed(2) + ' kN/m y empuje hasta el pie ' + Dz.diente.Ealto.toFixed(2) + ' kN/m');
  ok(cerca(Dz.N, N, 0.4) && cerca(Dz.H, T, 0.3), `N ${Dz.N.toFixed(2)} (a mano ${N.toFixed(2)}) y T ${Dz.H.toFixed(2)} (${T.toFixed(2)})`);
  ok(cerca(Dz.FS, FSm, 0.01), `FS ${Dz.FS.toFixed(3)} frente a ${FSm.toFixed(3)} a mano`);
  ok(cerca(Dz.sinDiente.FS, 211.1 * Math.tan(2 / 3 * 30 * Math.PI / 180) / 60.75, 0.01), 'sin contar el diente, por la base: ' + Dz.sinDiente.FS.toFixed(3));
  ok(!Rd.V.porFase[0].fuerzas.some(f => /diente/i.test(f.n) && f.H), 'el pasivo delante del diente ya no se cuenta');
  /* bajo el alzado y con la puntera corta el plano sale tan inclinado que el muro no sube por él */
  const mb = { ...md, geom: { ...md.geom, diente: { usar: true, b: 0.4, h: 0.3, pos: 'alzado' } } };
  const Rb = calcularMuro(mb);
  ok(!isFinite(Rb.V.desliz.FS) && Rb.V.desliz.H < 0 && Rb.avisos.some(x => /no puede deslizar/.test(x)),
     'diente bajo el alzado: T < 0, el CTE lo da por resuelto y se avisa con el coeficiente sin diente');
  console.log('12 diente → α', Dz.diente.alfa.toFixed(2) + '° · FS', Dz.FS.toFixed(3), '· sin diente', Dz.sinDiente.FS.toFixed(3));
}

/* 13 · armado unificado y canto por coste: todas las separaciones salen de la del trasdós,
   ninguna armadura baja de la necesaria, la cabeza se cierra y el canto elegido es el más barato */
{
  const casos = [['por defecto', x => x], ['6 m', x => { x.geom.H = 6; }], ['8 m', x => { x.geom.H = 8; }],
                 ['6 m, cara vista igual', x => { x.geom.H = 6; x.hip.caraVista = 'igual'; }]];
  for (const [n, f] of casos) {
    const mu = modeloPorDefecto(); f(mu);
    const Ru = calcularMuro(mu), A = Ru.arm.alzado, Z = Ru.arm.zapata;
    const Sv = A.vertical.s, corr = A.refuerzo ? { phi: A.vertical.phi, s: 2 * Sv } : (A.verticalCompleta || A.vertical);
    const deS = (sep, k) => k.some(f => Math.abs(Sv * f - sep) < 1e-9);
    ok(Ru.ok, n + ': el muro cumple');
    ok(A.frente.s === corr.s && (mu.hip.caraVista !== 'igual' || A.frente.phi === corr.phi),
       `${n}: cara vista ${A.frente.phi}/${A.frente.s} con el trasdós ${corr.phi}/${corr.s}`);
    ok(deS(A.horiz.s, [1, 2]), `${n}: horizontal a ${A.horiz.s} con S = ${Sv}`);
    ok(Z.inferior.s === Z.superior.s && deS(Z.inferior.s, [0.5, 1, 2]), `${n}: zapata a ${Z.inferior.s}/${Z.superior.s} con S = ${Sv}`);
    ok(Z.repartoInf === Z.repartoSup, n + ': reparto igual en las dos caras');
    ok(A.vertical.As >= A.AsNecBase - 1e-6 && A.frente.As >= A.AsFrenteMin - 1e-6 && A.horiz.As >= A.AsH - 1e-6
       && Z.inferior.As >= Z.inferior.nec - 1e-6 && Z.superior.As >= Z.superior.nec - 1e-6,
       n + ': ninguna armadura por debajo de la necesaria');
    ok(A.coronacion && A.coronacion.n === 2 && A.coronacion.phi >= 12 && A.coronacion.patilla >= 100
       && Ru.med.partidas.some(p => /coronación/.test(p.nombre)), n + ': patillas y dos redondos en coronación, medidos');
    const alt = Ru.dims.alternativas;
    ok(alt.length >= 2 && alt.every(a => a.coste >= alt[Ru.dims.elegida].coste - 1e-9) && Ru.G.hz === alt[Ru.dims.elegida].hz,
       `${n}: canto ${Ru.G.hz} el más barato de ${alt.length}`);
    console.log(`13 unificado ${n} → trasdós Ø${A.vertical.phi} c/${Sv} · vista Ø${A.frente.phi} c/${A.frente.s} · `
      + `zapata Ø${Z.inferior.phi}/Ø${Z.superior.phi} c/${Z.inferior.s} · hz ${Ru.G.hz} · ${Ru.med.acero.toFixed(0)} kg/m`);
  }
}

console.log(`\n${total - fallos}/${total} comprobaciones correctas`);
process.exit(fallos ? 1 : 0);
