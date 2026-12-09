/* Medición del elemento hincado: piezas y acero reales de cada caso,
   en la pantalla con su longitud y en el foso con su perímetro. */
import { cargarFabrica } from './catalogos-prueba.mjs';
cargarFabrica();
import { modeloPorDefecto } from '../src/js/core/proyecto.js';
import { calcular } from '../src/js/core/calculo.js';
import { calcularFoso } from '../src/js/core/foso.js';
import { medicion, filasMedicion } from '../src/js/core/medicion.js';

let total = 0, fallos = 0;
const ok = (cond, msg) => { total++; if (!cond) { fallos++; console.log('  FALLO:', msg); } };
const cerca = (a, b, tol = 1e-6) => Math.abs(a - b) <= tol * Math.max(1, Math.abs(b));

/* 1 · las reglas, con un resultado mínimo */
const Rc = { gob: { tab: {} }, inp: { H: 5 }, elemento: 'carril',
  mejorCarril: { s: 1, L: 8, c: { nom: 'UIC 54', kg: 54.8 } } };
const a = medicion(Rc, { cerrado: false, Lm: 10 });
ok(a.n === 11 && cerca(a.kg, 11 * 8 * 54.8), 'pantalla de 10 m con carriles a 1 m: 11 carriles');
const a2 = medicion(Rc, { cerrado: false, Lm: 10.2 });
ok(a2.n === 12 && a2.lados[0].sep <= 1, 'si no cabe justo, un vano más y separación real menor que la de cálculo');
const f = medicion(Rc, { cerrado: true, B: 4, L: 6 });
ok(f.n === 2 * (4 + 6) && f.esquinas === 4, 'foso 4×6 con carriles a 1 m: 20 carriles, 4 en esquinas');
ok(f.lados.every(x => x.sep <= 1 + 1e-9), 'en cada lado la separación real no pasa de la de cálculo');
const f2 = medicion(Rc, { cerrado: true, B: 4.3, L: 6.1 });
ok(f2.n === 2 * (5 + 7), 'foso 4,3×6,1: ⌈4,3⌉ + ⌈6,1⌉ vanos por pareja de lados');

const Rt = { elemento: 'tablestaca', inp: { H: 5 },
  gob: { tab: { D: 3, perfil: { nom: 'X', b: 600, peso: 100 } } } };
const t = medicion(Rt, { cerrado: false, Lm: 10 });
ok(t.n === 17 && cerca(t.kgPieza, 100 * 0.6 * 8), 'pantalla de 10 m de tablestaca de 0,60 m: 17 piezas de 480 kg');
const tf = medicion(Rt, { cerrado: true, B: 3, L: 6 });
ok(tf.n === 2 * (5 + 10) + 4, 'foso 3×6 de tablestaca de 0,60 m: 30 en los lados y 4 de esquina');
const tk = medicion({ ...Rt, gob: { tab: { D: 3, perfil: { nom: 'X', b: 600, peso: 100, kgm: 61 } } } },
  { cerrado: false, Lm: 10 });
ok(cerca(tk.kgPieza, 61 * 8), 'si el catálogo da el peso por metro de pieza, se usa');

/* 2 · el cálculo lo lleva a cada caso */
const mP = modeloPorDefecto(); mP.geom.Lm = 23.5;
const RP = calcular(mP);
ok(RP.medicion && !RP.medicion.cerrado && cerca(RP.medicion.longitudObra, 23.5), 'la pantalla se mide con su longitud');
ok(filasMedicion(RP.medicion).some(([k]) => k === 'Acero total'), 'y da el acero total');

const mF = modeloPorDefecto(); mF.tipo = 'foso'; mF.geom.Lm = 100;
mF.foso = { ...mF.foso, B: 6, L: 9 };
for (const el of ['carril', 'tablestaca']) {
  mF.acero = { ...mF.acero, elemento: el };
  const F = calcularFoso(mF);
  const M = F.ok && F.pared.medicion;
  ok(M && M.cerrado && cerca(M.longitudObra, 30), el + ': el foso se mide con su perímetro, no con la longitud de pantalla');
  if (M) ok(cerca(M.kg, M.n * M.kgPieza), el + ': acero = piezas × peso de cada una');
  if (M) console.log(el, '· foso 6×9:', filasMedicion(M)[0][1], '·', filasMedicion(M).at(-1)[1]);
}

console.log(`\n${total - fallos}/${total} comprobaciones correctas`);
if (fallos) process.exit(1);
