/* GT2-35 · Tráfico con despegue: las posiciones en que la losa despegaría se rehacen con el
   contacto completo y la envolvente no omite el peor resultado.
   Losa 8×6×0,25 sobre balasto 60000 kN/m³ sin tracciones, eje de 400 kN de 2 m de vía. Rehaciendo
   las 90 posiciones con despegue (modo exhaustivo de la rama), el momento inferior en x llega a
   167,9 kN·m/m; la superposición sola daba 127,2. */
import { mod, ok, fin } from './_comun.mjs';
const { modeloPorDefecto } = await mod('src/js/core/losa/modelo.js');
const { calcularLosa } = await mod('src/js/core/losa/calculo.js');
const ID = 'GT2-35';
const m = modeloPorDefecto();
Object.assign(m.geom, { forma: 'rect', Lx: 8, Ly: 6, h: 0.25, D: 0.5, malla: 0.5, canto: 'verificar', zonas: [], huecos: [] });
m.cargas = { pilares: [], lineas: [], zonas: [], uniforme: { G: 0, Q: 0 } };
Object.assign(m.subsuelo, { modelo: 'balasto', k: 60000, sinTraccion: true, borde: false });
m.normativa.sadm = 500;
m.trafico = { activo: true, zonas: [], direccion: 'ambas', margen: 0, pavimento: 0, paso: null,
  vehiculos: [{ id: 'e', nombre: 'Eje pesado', modo: 'ejes', phi: 1, psi2: 0.3, q: 0, largo: 1, ancho: 2.5, huellas: [], ejes: [{ x: 0.5, P: 400, via: 2, l: 0.2, b: 0.3 }] }] };
const R = calcularLosa(m), T = R.trafico;
const xb = Math.max(...T.env.E[0]);
console.log(`   posiciones con despegue: ${T.despegues ? T.despegues.length : '—'} · rehechas ${T.contacto ? T.contacto.revisadas : '—'} · Mxb ${xb.toFixed(1)} kN·m/m (referencia 167,9)`);
ok(T.despegues && T.despegues.length > 0, ID, 'las posiciones con despegue quedan apuntadas');
ok(xb >= 0.98 * 167.9, ID, `la envolvente no omite el peor (${xb.toFixed(1)} ≥ 98 % de 167,9)`);
ok(R.avisos.some(a => /contacto completo/.test(a)), ID, 'el aviso dice lo que se ha hecho');
fin(ID);
