/* GT2-07 (elementos discretos) y hinca mínima de los carriles · Pantalla de carriles UIC 54 con un
   codal a 1,5 m en arcilla (cu 70, φ 18, c 40), H 5: la separación tiene que valer en corto y en
   largo plazo, y la hinca no baja del mínimo constructivo max(0,2·H; 1 m), como en la tablestaca.
   La 3.13.11 adoptaba 0,61 m (la de largo plazo), sin equilibrio a corto plazo, y daba favorable. */
import { mod, ok, fin } from './_comun.mjs';
const P = await mod('src/js/core/proyecto.js'), C = await mod('src/js/core/calculo.js');
const ID = 'GT2-07';
const m = P.modeloPorDefecto(); m.tipo = 'pantalla'; m.geom.H = 5; m.geom.apoyos = [{ z: 1.5, tipo: 'codal', k: 5e6 }];
m.estratos = [{ n: 'Relleno', dr: 'gran', e: 1, g: 17, gs: 19, phi: 28, c: 0, cu: 0, N: 6, dd: 0.5, kh: 5000 },
              { n: 'Arcilla', dr: 'coh', e: 30, g: 18, gs: 20, phi: 18, c: 40, cu: 70, N: 15, dd: 0.5, kh: 10000 }];
m.agua = { nfT: 50, nfI: 50, sif: true, sinAgua: true };
m.acero = { ...m.acero, elemento: 'carril', carril: 'UIC 54 / 54E1', fyC: 100, gM: 1.5, sMax: 1 }; m.cargas = { q: 10 };
const R = C.calcular(m), mj = R.mejorCarril;
const d0 = R.A.map(a => a.ok ? C.resolverD(a.P, R.inp, C.fDiscreto(R.inp, mj.c, mj.s)) : null);
const Dmin = Math.max(0.2 * R.inp.H, 1);
console.log(`   ${mj.c.nom} cada ${mj.s.toFixed(3)} m, hinca ${R.D.toFixed(2)} m · d0 a esa separación ${R.A.map((a, i) => a.fase + ' ' + (d0[i] == null ? 'sin equilibrio' : d0[i].toFixed(2))).join(', ')} · favorable ${R.dic.todo}`);
ok(d0.every(x => x != null), ID, 'a la separación adoptada hay equilibrio en todas las situaciones');
ok(R.D >= Dmin - 1e-9, ID, `la hinca no baja del mínimo constructivo (${R.D.toFixed(2)} ≥ ${Dmin.toFixed(2)})`);
ok(!R.fases || R.fases.every(f => f.ok), ID, 'la comprobación de situaciones cumple con la solución dimensionada');
ok(R.dic.todo, ID, 'y el dictamen es favorable porque de verdad cumple');
fin(ID);
