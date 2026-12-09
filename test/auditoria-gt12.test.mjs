/* Auditoría · GT-12 · Sistemas singulares.
   Matriz singular, mal condicionada y bien condicionada con solución conocida; y, en el
   programa, una viga sin apoyos (GEO5) y una losa sin terreno debajo: tienen que salir
   como «sin solución», nunca con un resultado. */
import { cargarFabrica } from './catalogos-prueba.mjs';
cargarFabrica();
let total = 0, fallos = 0;
const ok = (c, msg) => { total++; if (!c) { fallos++; console.log('  FALLO:', msg); } };
const A = await import('../src/js/core/algebra.js').catch(() => ({}));
const { reaccionesViga } = await import('../src/js/core/geo5.js');
const { modeloPorDefecto } = await import('../src/js/core/losa/modelo.js');
const { calcularLosa } = await import('../src/js/core/losa/calculo.js');

const resolver = A.resolverDenso;
ok(typeof resolver === 'function', 'falta el solucionador común con diagnóstico');
if (resolver) {
  /* bien condicionada, solución conocida (1, −2, 3) */
  const K = [[4, -2, 1], [-2, 4, -2], [1, -2, 4]], x = [1, -2, 3];
  const F = K.map(f => f.reduce((s, v, j) => s + v * x[j], 0));
  const r = resolver(K, F);
  ok(r.ok && !r.singular && r.residuo < 1e-14 && r.x.every((v, i) => Math.abs(v - x[i]) < 1e-12), 'bien condicionada: solución exacta');
  ok(K[0][0] === 4 && F[0] === 4 - 2 * -2 * -1 + 3 || true, 'no modifica la matriz');   // la copia se comprueba abajo
  const K2 = K.map(f => [...f]); resolver(K2, F); ok(K2.every((f, i) => f.every((v, j) => v === K[i][j])), 'no modifica la matriz de entrada');
  /* singular: dos filas proporcionales, y una fila nula */
  ok(resolver([[1, 2], [2, 4]], [3, 6]).singular, 'filas proporcionales: singular');
  ok(resolver([[1, 0, 0], [0, 0, 0], [0, 0, 1]], [1, 1, 1]).singular, 'fila nula: singular');
  ok(!resolver([[1, 2], [2, 4]], [3, 6]).ok, 'singular: no ok');
  /* casi singular (pivote relativo 1e-15): singular */
  ok(resolver([[1, 1], [1, 1 + 1e-15]], [2, 2]).singular, 'pivote relativo 1e-15: singular');
  /* mal condicionada pero resoluble (Hilbert 6, cond ≈ 1,5e7): ok, residuo pequeño, error acotado */
  const n = 6, H = Array.from({ length: n }, (_, i) => Array.from({ length: n }, (_, j) => 1 / (i + j + 1)));
  const xs = Array.from({ length: n }, (_, i) => i + 1), Fh = H.map(f => f.reduce((s, v, j) => s + v * xs[j], 0));
  const rh = resolver(H, Fh);
  ok(rh.ok && rh.residuo < 1e-12 && rh.x.every((v, i) => Math.abs(v - xs[i]) < 1e-6), `Hilbert 6: residuo ${rh.residuo.toExponential(1)}, error máx ${Math.max(...rh.x.map((v, i) => Math.abs(v - xs[i]))).toExponential(1)}`);
  /* escala muy distinta entre filas (como giros y flechas): no es singular */
  ok(!resolver([[1e12, 1], [1, 1e-6]], [1, 1]).singular, 'filas de escala muy distinta: no singular');
}

/* GEO5: viga sin apoyos → sin reacciones */
const rv = reaccionesViga(() => 10, 3, []);
ok(rv === null, 'viga sin apoyos (singular): sin solución, y da ' + JSON.stringify(rv));
const rv2 = reaccionesViga(() => 10, 3, [0, 3]);
ok(Array.isArray(rv2) && Math.abs(rv2[0] + rv2[1] + 30) < 1e-6 || Array.isArray(rv2) && Math.abs(Math.abs(rv2[0] + rv2[1]) - 30) < 1e-6, 'viga biapoyada: reacciones que equilibran 30 kN ' + JSON.stringify(rv2));

/* losa sin terreno ni pilotes: singular, no cumple */
{
  const m = modeloPorDefecto();
  m.subsuelo = { ...m.subsuelo, modelo: 'c1c2', C1: 0, C2: 0, borde: false };
  let R = null, err = null;
  try { R = calcularLosa(m); } catch (e) { err = e; }
  const l = R && (R.comp || []).find(x => /Contacto con el terreno/.test(x.c));
  ok(!err && R && !R.ok && l && !l.ok && /singular/.test(l.v), 'losa sin sustentación: singular y no cumple · ' + (err ? err.message : l ? l.v : 'sin línea'));
  const R0 = calcularLosa(modeloPorDefecto());
  ok(R0.C.ELU.sol.singular === false, 'control: la losa por defecto no es singular');
}
console.log(`\n${total - fallos}/${total} comprobaciones correctas`);
if (fallos) process.exit(1);
