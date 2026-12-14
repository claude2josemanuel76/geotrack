/* Auditoría VI · losas: terreno (V01 inclinación en el hundimiento, V02 combinaciones G + Q y G,
   V04 pilotes en la resultante, V05 sobrecarga ascendente en la flotación). Proyectos sintéticos de
   la auditoría en test/a6/casos. Ejecutar con A2_RAIZ=<copia 3.14.1> para ver que fallaban. */
import { mod, ok, fin, caso } from './_comun.mjs';
const { leerProyecto } = await mod('src/js/core/esquema.js');
const LM = await mod('src/js/core/losa/modelo.js'), L = await mod('src/js/core/losa/calculo.js');
const cargar = id => LM.migrar(leerProyecto(JSON.stringify(caso(id))).datos);
const eq = (a, b, t = 1e-4) => Math.abs(a / b - 1) < t;
const rad = x => x * Math.PI / 180;
/* hundimiento de referencia (CTE DB SE-C, anejo F) de la auditoría: drenado, rectangular, con
   inclinación de la carga en B o en L */
function referencia(phi, b, l, D, V, hb = 0, hl = 0) {
  const a = rad(phi), t = Math.tan(a), nq = Math.exp(Math.PI * t) * (1 + Math.sin(a)) / (1 - Math.sin(a)), ng = 1.5 * (nq - 1) * t;
  const q0 = 18 * D, g = 18;
  const iq = (1 - .7 * Math.abs(hb) / V) ** 3 * (1 - Math.abs(hl) / V), ig = (1 - Math.abs(hb) / V) ** 3 * (1 - Math.abs(hl) / V);
  const qh = q0 * nq * (1 + 1.5 * t * b / l) * iq + .5 * b * g * ng * (1 - .3 * b / l) * ig;
  return qh * b * l / V;
}

/* V01 · horizontal del pilar en x y en y: el hundimiento lleva los factores de inclinación */
{ const r = L.calcularLosa(cargar('V01-base'));
  ok(r.ok, 'V01', 'testigo sin horizontales: cumple'); }
for (const [id, q, f, H, y] of [['V01-x', 80, 24, 300, false], ['V01-y', 70, 23, 260, true]]) {
  const r = L.calcularLosa(cargar(id)), V = 20 * (q + 15) + 100, ref = referencia(f, 4, 5, .6, V, y ? 0 : H, y ? H : 0);
  ok(!r.ok && eq(r.hund.FS, ref), 'V01', `${id}: FS hundimiento ${r.hund.FS.toFixed(4)} = ${ref.toFixed(4)} con la inclinación y no cumple`);
}
/* V02 · horizontal permanente con otra variable que la anula: manda G sola */
for (const id of ['V02-GQ', 'V02-G']) {
  const r = L.calcularLosa(cargar(id)), V = 20 * (30 + 15) + 100, ref = V * Math.tan(.75 * rad(30)) / 320;
  ok(!r.ok && r.desliz && eq(r.desliz.FS, ref), 'V02', `${id}: FS deslizamiento ${r.desliz && r.desliz.FS.toFixed(4)} = ${ref.toFixed(4)} con G sola y no cumple`);
}
/* V04 · el pilote descuenta su fuerza y su momento de la resultante del terreno */
for (const id of ['V04-x0.5-K200', 'V04-x3.5-K200', 'V04-x0.5-K500']) {
  const r = L.calcularLosa(cargar(id)), x = +id.match(/x([\d.]+)/)[1], R = r.pilotes[0].Rcar, V = 1500 - R, e = (2 - x) * R / V;
  const ref = referencia(22, 4 - 2 * Math.abs(e), 5, .6, V);
  ok(!r.ok && eq(r.hund.Bs, 4 - 2 * Math.abs(e)) && eq(r.hund.FS, ref), 'V04',
     `${id}: B* ${r.hund.Bs.toFixed(3)} = ${(4 - 2 * Math.abs(e)).toFixed(3)} m, FS ${r.hund.FS.toFixed(4)} = ${ref.toFixed(4)} y no cumple`);
}
{ const r = L.calcularLosa(cargar('V04-x2-K200')); ok(r.ok, 'V04', 'testigo con el pilote centrado: cumple'); }
/* V05 · una sobrecarga hacia arriba se suma a la subpresión en la flotación */
{ const r0 = L.calcularLosa(cargar('V05-Q0')); ok(r0.ok, 'V05', 'testigo sin sobrecarga ascendente: cumple'); }
for (const Q of [-4, -6]) {
  const m = cargar('V05-Q' + Q), err = LM.validar(m);
  if (err.length) { ok(true, 'V05', `Q ${Q}: el programa la rechaza en la entrada`); continue; }
  const r = L.calcularLosa(m), ref = .9 * 400 / (1.2 * 9.81 * 20 - 1.5 * Q * 20);
  ok(eq(r.flotacion.FS, ref) && (ref >= 1 || !r.ok), 'V05', `Q ${Q}: FS flotación ${r.flotacion.FS.toFixed(4)} = 0,9·G/(U + 1,5·Q↑) = ${ref.toFixed(4)}` + (r.ok ? '' : ' y no cumple'));
}
fin('Auditoría VI · losas: terreno');
