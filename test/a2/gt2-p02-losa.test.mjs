/* Paquete 02 · losa
   GT2-32 vehículo activo sin posición válida: el dictamen no es favorable
   GT2-33 carga fuera de la losa (también un pilar solo con momento, y la parte de una zona)
   GT2-34 con tráfico se conserva la reacción mínima del pilote y se señala la tracción */
import { mod, ok, fin } from './_comun.mjs';
const { modeloPorDefecto } = await mod('src/js/core/losa/modelo.js');
const { calcularLosa } = await mod('src/js/core/losa/calculo.js');
const losa = (Lx, Ly, h, k) => { const m = modeloPorDefecto();
  Object.assign(m.geom, { forma: 'rect', Lx, Ly, h, D: 0.5, malla: 0.5, canto: 'verificar', zonas: [], huecos: [] });
  m.cargas = { pilares: [], lineas: [], zonas: [], uniforme: { G: 5, Q: 0 } };
  Object.assign(m.subsuelo, { modelo: 'balasto', k, sinTraccion: false, borde: false });
  m.normativa.sadm = 500; return m; };
const pilar = (x, y, G, Mx = 0) => ({ x, y, bx: 0.4, by: 0.4, G, Q: 0, MxG: Mx, MyG: 0, MxQ: 0, MyQ: 0, HxG: 0, HyG: 0, HxQ: 0, HyQ: 0 });
const linea = (R, re) => R.comp.find(c => re.test(c.c));
/* GT2-33 */
{ const m = losa(4, 4, 0.5, 50000); m.cargas.pilares = [pilar(5, 2, 1000)]; const R = calcularLosa(m);
  ok(!R.ok, 'GT2-33', 'pilar de 1000 kN en (5; 2) fuera de una losa 4×4: no favorable (ok = ' + R.ok + ')');
  ok(!!linea(R, /Cargas aplicadas/), 'GT2-33', 'el dictamen lo dice'); }
{ const m = losa(4, 4, 0.5, 50000); m.cargas.pilares = [pilar(5, 2, 0, 300)]; const R = calcularLosa(m);
  ok(!R.ok && /momento/.test((linea(R, /Cargas aplicadas/) || {}).v || ''), 'GT2-33', 'pilar fuera solo con momento (300 kN·m): también'); }
{ const m = losa(4, 4, 0.5, 50000); m.cargas.zonas = [{ x0: 3, y0: 1, x1: 6, y1: 3, G: 20, Q: 0 }]; const R = calcularLosa(m);
  ok(!R.ok && /80 kN/.test((linea(R, /Cargas aplicadas/) || {}).v || ''), 'GT2-33', 'zona de 3×2 m con 2×2 fuera: 80 kN no representados → ' + ((linea(R, /Cargas aplicadas/) || {}).v || 'sin línea')); }
{ const m = losa(4, 4, 0.5, 50000); m.cargas.pilares = [pilar(2, 2, 300)]; const R = calcularLosa(m);
  ok(!linea(R, /Cargas aplicadas/), 'GT2-33', 'pilar dentro: sin línea, como antes'); }
/* GT2-32 */
{ const m = losa(6, 6, 0.3, 50000);
  m.trafico = { activo: true, zonas: [], direccion: 'ambas', margen: 0, pavimento: 0, paso: null,
    vehiculos: [{ id: 'r', nombre: 'Eje ancho', modo: 'ejes', phi: 1, psi2: 0, q: 0, huellas: [], ejes: [{ x: 0.1, P: 50, via: 8, l: 0.2, b: 0.2 }] }] };
  const R = calcularLosa(m);
  ok(R.trafico.vehiculos[0].sinSitio, 'GT2-32', 'un eje de 8 m de vía no cabe en 6 m (caso de partida)');
  ok(!R.ok && !!linea(R, /Tráfico · Eje ancho/), 'GT2-32', 'vehículo sin sitio: dictamen no favorable y nombrado (ok = ' + R.ok + ')'); }
/* GT2-34 */
{ const m = losa(12, 4, 0.4, 2000);
  m.subsuelo.pilotes = [{ x: 1, y: 2, D: 0.6, K: 500, Radm: 2000 }, { x: 11, y: 2, D: 0.6, K: 500, Radm: 2000 }];
  m.cargas.uniforme = { G: 1, Q: 0 };
  m.trafico = { activo: true, zonas: [], direccion: 'ambas', margen: 0, pavimento: 0, paso: null,
    vehiculos: [{ id: 'r', nombre: 'Rueda', modo: 'huellas', phi: 1, psi2: 0, q: 0, huellas: [{ x: 0.2, y: 0, l: 0.4, b: 0.4, P: 400 }] }] };
  const R = calcularLosa(m), p = R.pilotes;
  const tira = p.some(x => (x.RcarMin ?? x.Rcar) < -1e-6);
  ok(p.every(x => x.RcarMin !== undefined), 'GT2-34', 'cada pilote guarda la reacción mínima con tráfico');
  console.log('   pilotes:', p.map(x => `R ${x.Rcar.toFixed(1)} / mín ${x.RcarMin != null ? x.RcarMin.toFixed(1) : '—'}`).join(' · '));
  if (tira) ok(p.filter(x => x.RcarMin < -1e-6).every(x => !x.ok) && R.avisos.some(a => /tracción/.test(a)), 'GT2-34', 'tracción señalada y el pilote no cumple'); }
fin('Paquete 02 · losa');
