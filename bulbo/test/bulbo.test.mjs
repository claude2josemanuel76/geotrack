/* Pruebas del núcleo de GeoTrack Bulbo: ábacos de la Guía de anclajes
   (figuras 3.2 a 3.5, tabla 3.3), presiones efectivas y comprobación del
   anclaje (3.2.2.2). Ejecutar con: node bulbo/test/bulbo.test.mjs */
import { ABACOS, TIPO_ANCLAJE, aLimAbaco, aLimTabla33, aAdmEfectivas, adherenciaAdmisible,
         tensionEfectiva, comprobarAnclaje, tauLimLechada, perimetroTirante, longitudTendon,
         interpolar } from '../src/js/core/bulbo.js';

let fallos = 0, total = 0;
const ok = (c, m) => { total++; if (!c) { fallos++; console.log('  FALLO:', m); } };
const cerca = (a, b, tol, m) => ok(a !== null && Math.abs(a - b) <= tol, `${m}: ${a} frente a ${b}`);

console.log('GeoTrack Bulbo · núcleo\n');

/* 1 · coeficientes de las tablas 3.1 y 3.2 */
ok(TIPO_ANCLAJE.provisional.F1 === 1.20 && TIPO_ANCLAJE.permanente.F1 === 1.50, 'tabla 3.1');
ok(TIPO_ANCLAJE.provisional.F3 === 1.45 && TIPO_ANCLAJE.permanente.F3 === 1.65, 'tabla 3.2');

/* 2 · cada curva es una poligonal creciente o con meseta */
for (const [k, A] of Object.entries(ABACOS)) for (const [i, p] of Object.entries(A.curvas)) {
  for (let j = 1; j < p.length; j++) ok(p[j][0] > p[j - 1][0] && p[j][1] >= p[j - 1][1], `${k} ${i} tramo ${j}`);
  ok(p[p.length - 1][0] === A.plMax, `${k} ${i} llega al final del eje`);
}
/* en cada figura, IRS ≥ IR ≥ IU donde las tres existen */
for (const [k, A] of Object.entries(ABACOS)) {
  const x0 = Math.max(...Object.values(A.curvas).map(p => p[0][0]));
  for (let x = x0; x <= A.plMax; x += 0.05) {
    const s = interpolar(A.curvas.IRS, x), r = interpolar(A.curvas.IR, x), u = interpolar(A.curvas.IU, x);
    ok(s >= r - 1e-9 && r >= u - 1e-9, `${k}: orden de curvas en p_l = ${x.toFixed(2)}`);
  }
}

/* 3 · puntos trazados en las figuras (columnas de píxeles independientes de los vértices) */
const T = 0.012;
const P = [
  ['arenas', 'IRS', 1.0, 0.252], ['arenas', 'IRS', 2.0, 0.465], ['arenas', 'IR', 1.2, 0.205],
  ['arenas', 'IR', 2.3, 0.372], ['arenas', 'IU', 1.5, 0.171], ['arenas', 'IU', 3.1, 0.363],
  ['arenas', 'IU', 5.0, 0.401], ['arenas', 'IRS', 6.0, 0.626],
  ['arcillas', 'IRS', 0.35, 0.157], ['arcillas', 'IRS', 1.5, 0.353], ['arcillas', 'IR', 0.9, 0.176],
  ['arcillas', 'IR', 1.6, 0.251], ['arcillas', 'IU', 1.05, 0.116], ['arcillas', 'IU', 1.65, 0.159],
  ['margas', 'IRS', 3.0, 0.521], ['margas', 'IR', 3.25, 0.397], ['margas', 'IU', 4.0, 0.343],
  ['margas', 'IU', 12, 0.600], ['rocaAlterada', 'IRS', 3.0, 0.664], ['rocaAlterada', 'IR', 3.5, 0.585],
  ['rocaAlterada', 'IU', 3.0, 0.408], ['rocaAlterada', 'IR', 10, 0.854],
];
for (const [t, i, pl, a] of P) cerca(aLimAbaco(t, i, { pl }).aLim, a, T, `fig ${ABACOS[t].fig} ${i} p_l ${pl}`);

/* 4 · segunda escala de abscisas */
cerca(aLimAbaco('arenas', 'IU', { N: 40 }).pl, 2.0, 1e-12, 'arenas: N 40 → p_l 2 MPa');
cerca(aLimAbaco('arcillas', 'IU', { qu: 0.2 }).pl, 1.0, 1e-12, 'arcillas: q_u 0,2 → p_l 1 MPa');
cerca(aLimAbaco('margas', 'IU', { qu: 2 }).pl, 5.0, 1e-12, 'margas: q_u 2 → p_l 5 MPa');
cerca(aLimAbaco('rocaAlterada', 'IU', { qu: 2 }).pl, 5.0, 1e-12, 'roca alterada: q_u 2 → p_l 5 MPa');
ok(aLimAbaco('arenas', 'IU', { pl: 1, N: 80 }).pl === 1, 'p_l tiene preferencia sobre N');

/* 5 · fuera del ábaco */
const bajo = aLimAbaco('arenas', 'IU', { N: 5 });
ok(bajo.aLim === null && bajo.fuera === 'bajo' && bajo.aviso, 'por debajo de la curva no hay valor');
const alto = aLimAbaco('arenas', 'IRS', { N: 150 });
ok(alto.aLim === 0.626 && alto.fuera === 'alto', 'por encima (rechazo) se toma la meseta');
ok(aLimAbaco('arenas', 'IU', {}).aLim === null, 'sin dato no hay valor');

/* 6 · tabla 3.3 */
ok(aLimTabla33('granitos').aLim === 1.0, 'tabla 3.3: por defecto el mínimo');
ok(aLimTabla33('areniscas', 2).aLim === 2, 'tabla 3.3: valor dentro del intervalo');
const t33 = aLimTabla33('areniscas', 3);
ok(t33.aLim === 2.5 && t33.aviso, 'tabla 3.3: fuera del intervalo se ajusta y avisa');

/* 7 · presiones efectivas: c′ 10, φ′ 30°, σ′v 100, p_iny 600 kPa */
const ef = aAdmEfectivas({ c: 10, phi: 30, sv: 100, pIny: 600 });
cerca(ef.sigma, 300, 1e-9, 'σ′ = σ′v + p_iny/3');
cerca(ef.aAdm, (10 / 1.6 + 300 * Math.tan(Math.PI / 6) / 1.35) / 1000, 1e-12, 'a_adm en efectivas');
cerca(tensionEfectiva([{ e: 3, g: 18, gs: 20 }, { e: 10, g: 19, gs: 21 }], 8, 2),
      2 * 18 + 1 * (20 - 9.81) + 5 * (21 - 9.81), 1e-9, 'σ′v con nivel freático a 2 m');
cerca(tensionEfectiva([{ e: 3, g: 18 }], 5), 90, 1e-9, 'σ′v por debajo del último estrato');

/* 8 · adherencia admisible y tope de la adherencia límite */
const ab = adherenciaAdmisible({ metodo: 'abaco', tipo: 'permanente', abaco: { terreno: 'arenas', iny: 'IU', pl: 5 } });
cerca(ab.aAdm, 0.401 / 1.65, 1e-12, 'ábaco: a_lim / F3 permanente');
const ens = adherenciaAdmisible({ metodo: 'ensayo', tipo: 'provisional', ensayo: { aAdm: 0.6 },
  abaco: { terreno: 'arenas', iny: 'IU', pl: 5 } });
ok(ens.limitada && ens.aAdm === 0.401, 'un ensayo no pasa de la a_lim del ábaco');
const efT = adherenciaAdmisible({ metodo: 'efectivas', tipo: 'provisional',
  efectivas: { c: 0, phi: 35, sv: 400, pIny: 3000 }, abaco: { terreno: 'arenas', iny: 'IU', N: 30 } });
ok(efT.limitada && Math.abs(efT.aAdm - aLimAbaco('arenas', 'IU', { N: 30 }).aLim) < 1e-12, 'efectivas con tope del ábaco');
const sinTope = adherenciaAdmisible({ metodo: 'efectivas', tipo: 'provisional', efectivas: { c: 5, phi: 30, sv: 80 } });
ok(sinTope.tope === null && sinTope.avisos.length === 1, 'efectivas sin ábaco: avisa que falta el tope');
const roca = adherenciaAdmisible({ metodo: 'tabla33', tipo: 'provisional', tabla33: { roca: 'granitos', valor: 1.5 } });
cerca(roca.aAdm, 1.5 / 1.45, 1e-12, 'tabla 3.3 / F3');

/* 9 · comprobación completa: provisional, P_N 400 kN, 4 cordones 0,6″ (560 mm²),
       lechada 25 MPa, D_N 150 mm, bulbo 8 m con a_adm 0,25 MPa */
const c = comprobarAnclaje({ tipo: 'provisional', PN: 400, AT: 560, fpk: 1860, fyk: 1670, fck: 25,
  DN: 0.15, tramos: [{ l: 8, aAdm: 0.25 }] });
cerca(c.PNd, 480, 1e-9, 'P_Nd = 1,20 · 400');
cerca(c.acero.sigma, 480000 / 560, 1e-9, 'tensión en el tirante');
cerca(c.acero.lim, 1860 / 1.25, 1e-9, 'gobierna f_pk/1,25');
cerca(perimetroTirante(560), 2 * Math.sqrt(Math.PI * 560), 1e-12, 'p_T');
cerca(tauLimLechada(25), 6.9 * Math.pow(25 / 22.5, 2 / 3), 1e-12, 'τ_lim');
cerca(c.tendon.tau, 480000 / (8000 * perimetroTirante(560)), 1e-12, 'adherencia tendón-lechada');
cerca(c.arranque.R, Math.PI * 0.15 * 8 * 0.25 * 1000, 1e-9, 'resistencia al arrancamiento');
ok(c.cumple, 'el anclaje de referencia cumple');
cerca(c.LbNecesaria.arrancamiento, 480 / (Math.PI * 0.15 * 250), 1e-9, 'L_b necesaria por arrancamiento');

/* bulbo en dos estratos: la resistencia es la suma de los tramos */
const c2 = comprobarAnclaje({ tipo: 'permanente', PN: 300, AT: 560, fpk: 1860, fyk: 1670, fck: 25,
  DN: 0.15, tramos: [{ l: 4, aAdm: 0.2 }, { l: 4, aAdm: 0.3 }] });
cerca(c2.arranque.R, Math.PI * 0.15 * (4 * 0.2 + 4 * 0.3) * 1000, 1e-9, 'dos tramos');
cerca(c2.arranque.aMedia, 0.25, 1e-12, 'adherencia media');
ok(c2.acero.lim === Math.min(1860 / 1.30, 1670 / 1.15), 'permanente: f_pk/1,30 y f_yk/1,15');

/* reducción por rotura progresiva (> 14 m) */
ok(longitudTendon(10) === 10, 'hasta 14 m, sin reducción');
cerca(longitudTendon(20), 14 + 0.7 * 6, 1e-12, 'exceso sobre 14 m por 0,70');
const c3 = comprobarAnclaje({ tipo: 'provisional', PN: 2000, AT: 140, fpk: 1860, fck: 25,
  DN: 0.15, tramos: [{ l: 20, aAdm: 1 }] });
ok(!c3.acero.cumple, 'un cordón no aguanta 2400 kN');
cerca(c3.tendon.Lb, 18.2, 1e-12, 'L_b reducida en la comprobación del tendón');
ok(c3.avisos.some(a => a.includes('10 m')), 'aviso de bulbo largo');

console.log(`\n${total - fallos}/${total} comprobaciones correctas`);
if (fallos) process.exit(1);
