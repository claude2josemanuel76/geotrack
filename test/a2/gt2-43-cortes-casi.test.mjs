/* GT2-43 · Losa 4×4, q = 100 kPa en dos zonas de carga separadas 0,1 mm, k = 20000: el
   elemento de 0,1 mm de ancho mal condicionaba el sistema (momento espurio, sin converger,
   «no cumple»). Los bordes de las zonas de carga se omiten como línea de malla si caen a menos
   de 5 mm de otro corte; la carga, que se integra por solape, no cambia. */
import { mod, ok, cerca, fin } from './_comun.mjs';
const { modeloPorDefecto } = await mod('src/js/core/losa/modelo.js');
const { calcularLosa } = await mod('src/js/core/losa/calculo.js');
const ID = 'GT2-43';
const caso = sep => {
  const m = modeloPorDefecto();
  Object.assign(m.geom, { forma: 'rect', Lx: 4, Ly: 4, h: 0.4, D: 0.5, malla: 0.5, canto: 'verificar', zonas: [], huecos: [] });
  const zonas = sep === null ? [{ x0: 0, y0: 0, x1: 4, y1: 4, G: 0, Q: 100 }]
    : [{ x0: 0, y0: 0, x1: 2, y1: 4, G: 0, Q: 100 }, { x0: 2 + sep, y0: 0, x1: 4, y1: 4, G: 0, Q: 100 }];
  m.cargas = { pilares: [], lineas: [], zonas, uniforme: { G: 0, Q: 0 } };
  Object.assign(m.subsuelo, { modelo: 'balasto', k: 20000, sinTraccion: true, borde: false });
  m.normativa.sadm = 500; m.trafico = { activo: false, vehiculos: [] };
  const R = calcularLosa(m), n = R.C.ELU.campos.nodo, mx = a => Math.max(...a.map(Math.abs));
  return { R, M: Math.max(mx(n.mx), mx(n.my)), conv: Object.values(R.C).every(c => c.sol.convergido), Q: R.cQ.total };
};
const a = caso(null), b = caso(0.0001), c = caso(0.01);
console.log(`   una zona: M ${a.M.toFixed(3)} · separadas 0,1 mm: M ${b.M.toFixed(3)}, converge ${b.conv}, ok ${b.R.ok} · 1 cm: M ${c.M.toFixed(3)}`);
ok(b.conv, ID, 'el reparto sin tracciones converge');
ok(b.M < 0.1, ID, `sin momento espurio (${b.M.toFixed(3)} kN·m/m)`);
ok(b.R.ok === a.R.ok, ID, 'el mismo dictamen que con una sola zona');
ok(cerca(b.Q, a.Q - 100 * 0.0001 * 4, 1e-6), ID, `la carga integrada no cambia (${b.Q.toFixed(3)} kN)`);
ok(c.R.malla.nodos.length > a.R.malla.nodos.length, ID, 'una separación de 1 cm sí se malla');
fin(ID);
