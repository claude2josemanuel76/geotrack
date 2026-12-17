/* Pruebas de las vistas nuevas: la escena 3D con órbita libre (muros y zapatas) y la
   sección transversal de las losas. Ejecutar con: npm test */
import { cargarFabrica } from './catalogos-prueba.mjs';
cargarFabrica();
import { camaraOrbita, prismaSeccion, caja, entreCotas, escenaSVG } from '../src/js/ui/escena3d.js';
import { muro3D, contornoMuro, camaraMuroInicial } from '../src/js/ui/muro/vista3d.js';
import { zapata3D } from '../src/js/ui/zapata/vista3d.js';
import { seccionLosa } from '../src/js/ui/losa/dibujos.js';
import { losa3D, camaraLosaInicial } from '../src/js/ui/losa/vista3d.js';
import * as Muro from '../src/js/core/muro/modelo.js';
import { calcularMuro } from '../src/js/core/muro/calculo.js';
import * as Zap from '../src/js/core/zapata/modelo.js';
import { calcularZapata } from '../src/js/core/zapata/calculo.js';
import * as Losa from '../src/js/core/losa/modelo.js';
import { calcularLosa } from '../src/js/core/losa/calculo.js';
import { cortesPropuestos } from '../src/js/core/losa/cortes.js';

let fallos = 0, total = 0;
const ok = (cond, msg) => { total++; if (!cond) { fallos++; console.log('  FALLO:', msg); } };
const caras = svg => (svg.match(/<polygon/g) || []).length;
console.log('HINCA Suite · vistas 3D y sección de losas\n');

/* 1 · la escena: de un cubo se ven tres caras desde una esquina y una desde arriba del todo */
{
  const cubo = caja(0, 0, 0, 1, 1, 1);
  const visibles = C => cubo.filter(c => {
    const g = c.pts.reduce((a, p) => [a[0] + p[0] / c.pts.length, a[1] + p[1] / c.pts.length, a[2] + p[2] / c.pts.length], [0, 0, 0]);
    return c.nor[0] * (C.o.x - g[0]) + c.nor[1] * (C.o.y - g[1]) + c.nor[2] * (C.o.z - g[2]) > 0;
  }).length;
  ok(cubo.length === 6 && visibles(camaraOrbita([0.5, 0.5, 0.5], 10, 0.7, 0.5)) === 3 && visibles(camaraOrbita([0.5, 0.5, 0.5], 10, 0, Math.PI / 2)) === 1,
     'un cubo: seis caras; tres a la vista desde una esquina y solo la de arriba desde la vertical');
  /* una sección en L extruida: las normales salen hacia fuera. 3.20.0: ya no se trocea (el
     pintor común ordena caras grandes), así que son sus seis lados y las dos tapas. */
  const L = prismaSeccion([[0, 0], [3, 0], [3, 1], [1, 1], [1, 3], [0, 3]], (u, v, t) => [u, t, v], 0, 2, [0, 1, 0], { trozo: 0.5 });
  const haciaFuera = L.every(c => {
    const g = c.pts.reduce((a, p) => [a[0] + p[0] / c.pts.length, a[1] + p[1] / c.pts.length, a[2] + p[2] / c.pts.length], [0, 0, 0]);
    const e = 1e-3, q = [g[0] + e * c.nor[0], g[1] + e * c.nor[1], g[2] + e * c.nor[2]];
    const dentro = q[1] > 0 && q[1] < 2 && q[0] > 0 && q[2] > 0 && ((q[0] < 3 && q[2] < 1) || (q[0] < 1 && q[2] < 3));
    return !dentro;
  });
  ok(haciaFuera && L.length === 8, `sección en L: ${L.length} caras, todas con la normal hacia fuera`);
  const P = entreCotas([[0, 0], [4, 0], [4, 3], [0, 3]], 1, 2);
  const A = P ? Math.abs(P.reduce((a, p, i) => a + p[0] * P[(i + 1) % P.length][1] - P[(i + 1) % P.length][0] * p[1], 0) / 2) : 0;
  ok(Math.abs(A - 4) < 1e-9 && entreCotas([[0, 0], [1, 0], [1, 1]], 2, 3) === null, 'la banda entre cotas recorta el polígono (4 m²) y fuera de ella no queda nada');
  const svg = escenaSVG(cubo, camaraOrbita([0.5, 0.5, 0.5], 10, 0.7, 0.5));
  ok(svg.startsWith('<svg') && caras(svg) === 3, 'la escena pinta solo las caras a la vista');
}

/* 2 · el muro en perspectiva: su sección, con el diente, y el terreno */
{
  const m = Muro.modeloPorDefecto();
  m.geom.diente = { usar: true, b: 0.4, h: 0.5, pos: 'talon' };
  const R = calcularMuro(m), G = R.G;
  const c = contornoMuro(G);
  const area = Math.abs(c.reduce((a, p, i) => a + p[0] * c[(i + 1) % c.length][1] - c[(i + 1) % c.length][0] * p[1], 0) / 2);
  const esperado = G.B * G.hz + (G.tb + G.tc) / 2 * G.H + G.diente.b * G.diente.h;
  ok(Math.abs(area - esperado) < 1e-9, `sección del muro: ${area.toFixed(3)} m² (zapata + alzado + diente)`);
  const con = muro3D(m, G, camaraMuroInicial(), 'opaco'), sin = muro3D(m, G, camaraMuroInicial(), 'oculto');
  ok(con.startsWith('<svg') && caras(con) > caras(sin) && caras(sin) > 10 && con.includes('m3d0'), 'con el terreno hay más caras y sus tramas de estrato');
  const otra = muro3D(m, G, { az: 3.5, el: -0.2, zoom: 2 }, 'transparente');
  ok(otra.startsWith('<svg') && caras(otra) > 0, 'cualquier punto de vista, también por debajo del horizonte');
}

/* 3 · la zapata en perspectiva: aislada y corrida */
{
  const m = Zap.modeloPorDefecto();
  const R = calcularZapata(m);
  const t = zapata3D(m, R), o = zapata3D(m, R, { az: 0.7, el: 0.5, zoom: 1 }, 'opaco'), s = zapata3D(m, R, { az: 2, el: 0.3, zoom: 1 }, 'oculto');
  ok(t && o && s && caras(t) > caras(s) && caras(o) > caras(s), 'aislada: con el terreno transparente, opaco con el cuarto retirado y sin terreno');
  const mc = Zap.modeloPorDefecto(); mc.geom.tipo = 'corrida';
  const c = zapata3D(mc, calcularZapata(mc));
  ok(c && c.includes('corrida'), 'corrida: el muro a lo largo de la zapata');
  ok(zapata3D({ ...m, geom: { ...m.geom, B: 0 } }, null) === null, 'sin dimensiones no se dibuja');
}

/* 4 · la sección transversal de la losa: los pilares que corta, sus recrecidos y, con cálculo, las mallas */
{
  const m = Losa.modeloPorDefecto();
  m.geom.zonas = [{ x: 7, y: 2, bx: 2, by: 2, h: 0.9 }];
  const L = cortesPropuestos(m), k = L.find(c => c.dir === 'x' && c.pos === 2);
  const s0 = seccionLosa(m, null, k);
  ok(s0.startsWith('<svg') && ['P1', 'P2', 'P3'].every(p => s0.includes(`>${p}<`)) && s0.includes('h 0,90') && !s0.includes('Inferior:'),
     'sin cálculo: los tres pilares del eje y = 2 y el recrecido de 0,90 m, sin armaduras');
  const R = calcularLosa(m);
  const s1 = seccionLosa(m, R, k);
  ok(s1.includes('Inferior:') && s1.includes('Superior:'), 'con cálculo: las mallas de las dos caras en la leyenda');
}

/* 5 · la losa en perspectiva (3.14.2): rectangular y en L con hueco, foso de ascensor, muro y pilotes */
{
  const m = Losa.modeloPorDefecto();
  const t = losa3D(m, null), o = losa3D(m, null, camaraLosaInicial(), 'opaco'), s = losa3D(m, null, camaraLosaInicial(), 'oculto');
  ok(t && o && s && caras(t) > caras(s) && caras(o) > caras(s) && t.includes('Arrastra'), 'rectangular: con el terreno transparente, opaco y sin terreno; con las instrucciones de manejo');
  const inf = losa3D(m, null, { ...camaraLosaInicial(), informe: true });
  ok(inf && !inf.includes('Arrastra'), 'en la nota de cálculo, sin las instrucciones de manejo');
  const mL = Losa.modeloPorDefecto();
  Object.assign(mL.geom, { forma: 'L', a: 5, b: 4, lado: 'ne', huecos: [{ x: 3, y: 5, bx: 1.5, by: 1.2 }], zonas: [{ x: 10, y: 2.5, bx: 2.4, by: 2.4, h: 1.4 }] });
  mL.cargas.lineas = [{ x0: 0.5, y0: 0.5, x1: 8, y1: 0.5, G: 30, Q: 10, t: 0.3, hw: 3 }];
  mL.subsuelo.pilotes = [{ x: 2, y: 2, D: 0.6, K: 150, Radm: 0 }];
  const sl = losa3D(mL, null, camaraLosaInicial(), 'oculto'), sr = losa3D({ ...m, cargas: { ...m.cargas, pilares: [] } }, null, camaraLosaInicial(), 'oculto');
  ok(sl && sl.startsWith('<svg') && caras(sl) > caras(sr), 'en L con hueco, foso, muro y pilote: más caras que la rectangular sin pilares');
  ok(losa3D(m, null, { az: 3.5, el: -0.3, zoom: 2 }), 'cualquier punto de vista, también por debajo');
  ok(losa3D({ ...m, geom: { ...m.geom, h: 0 } }, null) === null, 'sin canto no se dibuja');
}

/* 6 · en la nota de cálculo de muros y zapatas, sin las instrucciones de manejo */
{
  const mm = Muro.modeloPorDefecto(), Rm = calcularMuro(mm);
  ok(!muro3D(mm, Rm.G, { ...camaraMuroInicial(), informe: true }).includes('Arrastra') && muro3D(mm, Rm.G).includes('Arrastra'), 'muro: sin manejo en la nota, con él en la vista');
  const mz = Zap.modeloPorDefecto(), Rz = calcularZapata(mz);
  ok(!zapata3D(mz, Rz, { az: 0.7, el: 0.42, zoom: 1, informe: true }).includes('Arrastra'), 'zapata: sin manejo en la nota');
}

console.log(`${total - fallos}/${total} comprobaciones correctas`);
process.exit(fallos ? 1 : 0);
