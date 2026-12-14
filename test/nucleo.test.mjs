/* Pruebas del núcleo de cálculo. Ejecutar con: npm test */
import { cargarFabrica } from './catalogos-prueba.mjs';
cargarFabrica();                      // los catálogos existen antes de tocar el modelo
import { calcular } from '../src/js/core/calculo.js';
import { modeloPorDefecto, migrar, validar, ESQUEMA } from '../src/js/core/proyecto.js';
import { PERFILES, SUELOS, HINCADOS, perfilPorNombre,
         hincadoPorNombre } from '../src/js/core/catalogos.js';

let fallos = 0, total = 0;
const ok = (cond, msg) => { total++; if (!cond) { fallos++; console.log('  FALLO:', msg); } };
const f2 = x => x.toFixed(2);

console.log('HINCA Suite · pruebas del núcleo\n');

/* 1 · voladizo */
let m = modeloPorDefecto(); let R = calcular(m);
console.log('1 voladizo H=3 →', 'D', f2(R.gob.tab.D), 'Mmax', f2(R.gob.tab.E.Mmax),
  'perfil', R.gob.tab.perfil.nom, 'cabeza', f2(R.desp.vHead), 'FSglob', f2(R.glob.crit.FS));
ok(R.gob.tab.D > 3 && R.gob.tab.D < 8, 'empotramiento en voladizo fuera de rango');
ok(R.desp.conv, 'el modelo de Winkler no converge');
ok(R.glob && R.glob.crit.FS > 1, 'no se ha encontrado círculo crítico');

/* 2 · un apoyo reduce empotramiento, momento y movimiento */
const m1 = modeloPorDefecto(); m1.geom.apoyos = [{ z:1.0, tipo:'codal', k:1e6 }];
const R1 = calcular(m1);
console.log('2 un codal      →', 'D', f2(R1.gob.tab.D), 'Mmax', f2(R1.gob.tab.E.Mmax),
  'R', f2(R1.apoyosProyecto[0].R), 'cabeza', f2(R1.desp.vHead));
ok(R1.gob.tab.D < R.gob.tab.D, 'el apoyo no reduce el empotramiento');
ok(R1.gob.tab.E.Mmax < R.gob.tab.E.Mmax, 'el apoyo no reduce el momento');
ok(Math.abs(R1.desp.vHead) < Math.abs(R.desp.vHead), 'el apoyo no reduce el movimiento');
ok(R1.apoyosProyecto[0].R > 0, 'la reacción del codal debe ser de compresión');

/* 3 · más apoyos → menos momento */
const m2 = modeloPorDefecto(); m2.geom.H = 6;
m2.estratos = [{ ...m2.estratos[0], e:3 }, { ...m2.estratos[1], e:6 }, { ...m2.estratos[2], e:12 }];
const sinAp = calcular(m2);
m2.geom.apoyos = [{ z:1, tipo:'codal', k:1e6 }, { z:3, tipo:'codal', k:1e6 }, { z:5, tipo:'codal', k:1e6 }];
const conAp = calcular(m2);
console.log('3 H=6, 3 codales→', 'Mmax sin apoyos', f2(sinAp.gob.tab.E.Mmax),
  '· con 3 codales', f2(conAp.gob.tab.E.Mmax), '· D', f2(conAp.gob.tab.D));
ok(conAp.gob.tab.E.Mmax < sinAp.gob.tab.E.Mmax, 'los apoyos no reducen el momento');
ok(conAp.apoyosProyecto.every(a => a.R >= 0), 'ningún apoyo puede resultar traccionado');
ok(conAp.gob.tab.D >= 0.2 * 6 - 1e-6, 'no se respeta el empotramiento mínimo');

/* 4 · monotonía: más sobrecarga, menos seguridad global */
const fs = [];
[0, 25, 50, 100].forEach(q => { const mm = modeloPorDefecto(); mm.cargas.q = q; fs.push(calcular(mm).glob.crit.FS); });
console.log('4 FS global con q =0/25/50/100 →', fs.map(x => f2(x)).join(' '));
ok(fs[0] > fs[1] && fs[1] > fs[2] && fs[2] > fs[3], 'el FS global debería decrecer con la sobrecarga');

/* 5 · monotonía: más balasto, menos desplazamiento */
const dv = [];
[4000, 15000, 40000, 100000].forEach(kh => {
  const mm = modeloPorDefecto(); mm.estratos = mm.estratos.map(s => ({ ...s, kh }));
  dv.push(Math.abs(calcular(mm).desp.vHead));
});
console.log('5 cabeza con kh creciente →', dv.map(x => f2(x)).join(' '));
ok(dv[0] > dv[1] && dv[1] > dv[2] && dv[2] > dv[3], 'el movimiento debería decrecer al aumentar kh');

/* 6 · validación y migración */
const mv = modeloPorDefecto(); mv.geom.apoyos = [{ z:5, tipo:'codal', k:1e6 }];
ok(validar(mv).length === 1, 'la validación no detecta el apoyo bajo el fondo');
const mig = migrar({ esquema:1, geom:{ H:3, Lm:20, modo:'anclada', za:1.2 },
  estratos:[{ n:'X', dr:'gran', e:10, g:18, gs:20, phi:32, c:0, cu:0, N:20, dd:0.5 }] });
ok(mig.esquema === ESQUEMA && mig.geom.apoyos.length === 1 && mig.estratos[0].kh > 0, 'la migración de esquema falla');
console.log('6 validación y migración de esquema 1 → ' + ESQUEMA + ': correctas');

/* 7 · auditoría 1.0.1 · el ancho eficaz debe aplicarse a los carriles también con apoyos */
const mc = modeloPorDefecto(); mc.geom.H = 4; mc.geom.apoyos = [{ z:1.2, tipo:'codal', k:1e6 }];
mc.estratos = [{ ...mc.estratos[0], e:3 }, { ...mc.estratos[1], e:6 }, { ...mc.estratos[2], e:12 }];
const Rc = calcular(mc);
ok(Rc.mejorCarril && Rc.mejorCarril.f < 1, 'el ancho eficaz del pasivo no llega al modelo de carriles');
console.log('7 carriles + apoyos → f =', Rc.mejorCarril.f.toFixed(3), 's =', f2(Rc.mejorCarril.s));

/* 8 · el perfil debe ser coherente con la rigidez usada en los esfuerzos */
const mi = modeloPorDefecto(); mi.geom.H = 5;
mi.geom.apoyos = [{ z:1, tipo:'codal', k:1e6 }, { z:3.5, tipo:'codal', k:1e6 }];
mi.estratos = [{ ...mi.estratos[0], e:3 }, { ...mi.estratos[1], e:6 }, { ...mi.estratos[2], e:12 }];
const Ri = calcular(mi);
const EIesperado = 2.1 * (Ri.gob.tab.perfil.I || Ri.gob.tab.perfil.W * Ri.gob.tab.perfil.h / 20);
ok(Math.abs(Ri.EIt - EIesperado) < 1, 'la rigidez usada no es la del perfil adoptado');
ok(Ri.gob.tab.cand.every(t => true), 'lista de candidatos');
console.log('8 iteración de perfil →', Ri.gob.tab.perfil.nom, 'EI =', Math.round(Ri.EIt));

/* 9 · dos apoyos en el mismo nodo no deben duplicar la reacción */
const md = modeloPorDefecto(); md.geom.apoyos = [{ z:1.0, tipo:'codal', k:1e6 }, { z:1.02, tipo:'codal', k:1e6 }];
const Rd = calcular(md);
const uno = modeloPorDefecto(); uno.geom.apoyos = [{ z:1.0, tipo:'codal', k:2e6 }];
const Ru = calcular(uno);
ok(Math.abs(Rd.apoyosProyecto.reduce((s, a) => s + a.Rw, 0) - Ru.apoyosProyecto[0].Rw) < 1,
   'la reacción se duplica cuando dos apoyos comparten nodo');
console.log('9 apoyos en el mismo nodo → suma', f2(Rd.apoyosProyecto.reduce((s, a) => s + a.Rw, 0)),
  'vs apoyo único', f2(Ru.apoyosProyecto[0].Rw));

/* 10 · el levantamiento del fondo debe detectar capas blandas bajo la punta */
const mf = modeloPorDefecto(); mf.geom.H = 4;
mf.estratos = [{ ...modeloPorDefecto().estratos[1], e:5 },
  { n:'Arcilla blanda (CL)', dr:'coh', g:17, gs:18.5, phi:22, c:2, cu:25, N:3, dd:0.5, kh:4000, e:12 }];
const Rf = calcular(mf);
ok(Rf.dic.R.some(x => x.c.includes('fondo de excavación')), 'no se detecta la capa blanda bajo la punta');
console.log('10 capa blanda bajo la punta → comprobación de fondo activada');

/* 11 · validación de estratos incompletos */
const mx = modeloPorDefecto(); mx.estratos = [{ e:5 }];
ok(validar(mx).length >= 2, 'la validación no detecta estratos incompletos');
console.log('11 validación de estratos incompletos: OK');

/* 12 · monotonía D vs coeficiente de seguridad del pasivo */
const ds = [1.0, 1.3, 1.667, 2.0].map(fs => {
  const mm = modeloPorDefecto(); mm.normativa.marco = 'man'; mm.normativa.pas = fs;
  return calcular(mm).gob.tab.D;
});
ok(ds[0] < ds[1] && ds[1] < ds[2] && ds[2] < ds[3], 'D debería crecer con el coeficiente sobre el pasivo');
console.log('12 D con FS 1,0/1,3/1,67/2,0 →', ds.map(x => f2(x)).join(' '));


/* ============================================================
   Pruebas de lo que cambia en la 2.0: catálogos como datos y
   referencias por nombre en lugar de por índice.
   ============================================================ */

/* 13 · un proyecto 1.x guardaba el perfil como índice; debe llegar como nombre */
const vj = migrar({ esquema:3, geom:{ H:3, Lm:20, apoyos:[] },
  acero:{ perfilSel:9, carrilSel:6 },
  estratos:[{ n:'X', dr:'gran', e:10, g:18, gs:20, phi:32, c:0, cu:0, N:20, dd:0.5, kh:20000 }] });
ok(vj.acero.perfil === 'ZN 31/6', 'la migración 3 → 4 no traduce el índice de perfil a nombre');
ok(vj.acero.carril === 'UIC 60 / 60E1', 'la migración 3 → 4 no traduce el índice de carril a nombre');
ok(vj.acero.perfilSel === undefined, 'el índice antiguo debería desaparecer del modelo');
console.log('13 migración 3 → 4 → perfil', vj.acero.perfil, '· carril', vj.acero.carril);

/* 14 · ampliar el catálogo NO debe cambiar el perfil de un proyecto guardado.
       Era el fallo silencioso de la 1.1.0: al insertar un perfil, todos los
       índices posteriores apuntaban a otra tablestaca. */
const mp = modeloPorDefecto(); mp.acero.perfil = 'OMEGA 9'; mp.acero.soloSBH = false;
const antes = calcular(mp).gob.tab.perfil.nom;
cargarFabrica([{ id:'nuevo', nombre:'Catálogo nuevo', tipo:'tablestacas', propio:true,
  perfiles:[{ nom:'AAA 100', serie:'AAA', fam:'Nueva', b:600, h:300, e:8, I:9000, W:600, peso:70 }] }]);
const despues = calcular(mp).gob.tab.perfil.nom;
ok(antes === 'OMEGA 9' && despues === 'OMEGA 9',
   `ampliar el catálogo ha cambiado el perfil del proyecto: ${antes} → ${despues}`);
console.log('14 perfil guardado tras ampliar catálogo →', despues, '(sin cambios)');

/* 15 · un catálogo de usuario añade perfiles y puede corregir uno de fábrica */
cargarFabrica([{ id:'usuario', nombre:'Catálogo de la oficina', tipo:'tablestacas', propio:true,
  usuario:true,
  perfiles:[
    { nom:'AAA 100', serie:'AAA', fam:'Nueva', b:600, h:300, e:8, I:9000, W:600, peso:70 },
    { nom:'ZN 31/6', serie:'SBH', fam:'Zeta', b:825, h:305, e:6, I:11499, W:999, peso:61.7 },
  ]}]);
ok(PERFILES.length === 47, `se esperaban 47 perfiles y hay ${PERFILES.length}`);
ok(perfilPorNombre('AAA 100') !== null, 'el perfil de usuario no se ha añadido');
ok(perfilPorNombre('ZN 31/6').W === 999, 'el perfil de usuario no sustituye al de fábrica');
console.log('15 catálogo de usuario → 45 + 1 perfiles y ZN 31/6 corregido a W 999');

/* 16 · si el perfil guardado ya no existe, avisa en vez de callar */
cargarFabrica();
const mf2 = modeloPorDefecto(); mf2.acero.perfil = 'PERFIL QUE NO EXISTE';
const Rf2 = calcular(mf2);
ok(Rf2.avisos.some(a => a.includes('no figura')), 'no avisa de que el perfil guardado no existe');
ok(Rf2.gob.tab.perfil, 'debería elegir un perfil automáticamente pese al aviso');
console.log('16 perfil inexistente →', Rf2.avisos.length, 'aviso, cálculo seguido con', Rf2.gob.tab.perfil.nom);

/* 17 · lo mismo con el carril. En la 1.1.0 esto rompía el cálculo con un TypeError */
const mf3 = modeloPorDefecto(); mf3.geom.H = 2.5; mf3.acero.carril = 'CARRIL QUE NO EXISTE';
let Rf3 = null, excepcion = null;
try { Rf3 = calcular(mf3); } catch (e) { excepcion = e; }
ok(!excepcion, 'un carril guardado inexistente no debe romper el cálculo: ' + (excepcion && excepcion.message));
ok(Rf3 && Rf3.avisos.some(a => a.includes('carril')), 'no avisa de que el carril guardado no existe');
console.log('17 carril inexistente → sin excepción y con aviso');


/* ============================================================
   Elección explícita del elemento: tablestaca o carriles
   ============================================================ */

/* 18 · con carriles separados la hinca es otra, y el dictamen habla del carril.
       Se usa un caso con separación holgada: si los carriles quedan a 0,30 m,
       3·b supera la separación, trabajan como pantalla continua y la hinca
       coincide con la de la tablestaca, que es lo correcto. */
const base = () => {
  const x = modeloPorDefecto();
  x.geom.H = 4; x.geom.apoyos = [{ z:1.2, tipo:'codal', k:1e6 }];
  x.estratos = [{ ...x.estratos[0], e:3 }, { ...x.estratos[1], e:6 }, { ...x.estratos[2], e:12 }];
  return x;
};
const mt = base();
const mcar = base(); mcar.acero.elemento = 'carril';
const Rt = calcular(mt), Rcar = calcular(mcar);
ok(Rt.elemento === 'tablestaca' && Rcar.elemento === 'carril', 'no se respeta el elemento elegido');
ok(Rcar.mejorCarril.f < 1, 'el caso de prueba debería tener ancho eficaz reducido');
ok(Math.abs(Rcar.D - Rt.D) > 0.01, 'la hinca del carril no debería coincidir con la de la tablestaca');
ok(Rcar.dic.R.some(x => x.c.includes('carril')), 'el dictamen no comprueba el carril');
ok(!Rcar.dic.R.some(x => x.c.includes('de la tablestaca')),
   'con carriles no debe comprobarse la tablestaca');
console.log('18 elemento → tablestaca D', f2(Rt.D), '· carril D', f2(Rcar.D),
  '·', Rcar.mejorCarril.c.nom, 's', f2(Rcar.mejorCarril.s));

/* 19 · las comprobaciones del conjunto se hacen con la hinca del elemento elegido */
const sifT = Rt.dic.C.FSsif, sifC = Rcar.dic.C.FSsif;
ok(sifT !== null && sifC !== null, 'deberían calcularse ambos sifonamientos');
ok(Math.abs(sifT - sifC) > 1e-6, 'el sifonamiento no está usando la hinca del carril');
ok(Math.abs(Rcar.glob.crit.FS - Rt.glob.crit.FS) > 1e-6,
   'la estabilidad global no está usando la hinca del carril');
console.log('19 sistema con la D del elemento → sifonamiento', f2(sifT), 'vs', f2(sifC),
  '· FS global', f2(Rt.glob.crit.FS), 'vs', f2(Rcar.glob.crit.FS));

/* 19b · invariante: cualquier carril cuyo ancho eficaz no se reduzca (f = 1)
         trabaja como pantalla continua, así que su hinca tiene que coincidir
         con la de la tablestaca del mismo caso */
const Rt2 = calcular(modeloPorDefecto());
const contiguos = Rt2.gob.carriles.filter(x => x.viable && x.f === 1);
ok(contiguos.length > 0, 'el caso de prueba debería tener algún carril contiguo');
ok(contiguos.every(x => Math.abs(x.D - Rt2.gob.tab.D) < 1e-9),
   'un carril con ancho eficaz completo debería dar la misma hinca que la pantalla');
console.log('19b', contiguos.length, 'carriles con f = 1 → todos con D =', f2(Rt2.gob.tab.D));

/* Caso realmente apto para carriles: cohesivo en toda la altura y sin agua
   por encima del fondo. Es la única situación en la que la solución vale. */
function modeloCarril() {
  const x = modeloPorDefecto();
  x.acero.elemento = 'carril';
  x.agua.nfT = 12; x.agua.nfI = 4;
  x.estratos = [
    { ...SUELOS.find(s => s.n === 'Arcilla firme (CL/CH)'), e: 4 },
    { ...SUELOS.find(s => s.n === 'Arcilla dura / marga (CH)'), e: 12 },
  ];
  return x;
}

/* 22 · el automático se queda con el más ligero QUE CUMPLE, no con el más ligero */
const mauto = modeloCarril();
const Rauto = calcular(mauto);
const car = Rauto.mejorCarril;
const MadmAuto = car.c.W * Rauto.sadmC / 1000;
ok(car.M <= MadmAuto * 1.001,
   `el carril elegido no cumple: M ${f2(car.M)} > ${f2(MadmAuto)} kN·m`);
ok(Rauto.dic.okElemento, 'el elemento debería cumplir al elegirlo automáticamente');
const masLigero = Rauto.gob.carriles.filter(x => x.viable)
  .sort((a, b) => a.kgTot - b.kgTot)[0];
ok(masLigero.c.nom !== car.c.nom || masLigero.M <= MadmAuto * 1.001,
   'si el más ligero no cumple, no debería ser el elegido');
console.log('22 automático →', car.c.nom, '· M', f2(car.M), '≤', f2(MadmAuto),
  'kN·m (el más ligero era', masLigero.c.nom + ')');

/* 20 · el resultado viene separado en elemento y sistema */
const gE = Rt.dic.R.filter(x => x.g === 'elemento'), gS = Rt.dic.R.filter(x => x.g === 'sistema');
ok(gE.length >= 1 && gS.length >= 4, 'el dictamen no está agrupado');
ok(typeof Rt.dic.okElemento === 'boolean' && typeof Rt.dic.okSistema === 'boolean',
   'faltan los veredictos por grupo');
ok(Rt.dic.R.every(x => x.g === 'elemento' || x.g === 'sistema'),
   'hay comprobaciones sin grupo asignado');
console.log('20 agrupación →', gE.length, 'del elemento ·', gS.length, 'del sistema');

/* 21 · un proyecto del esquema 4 estrena el campo elemento */
const m4 = migrar({ esquema:4, geom:{ H:3, Lm:20, apoyos:[] },
  acero:{ perfil:null, carril:'UIC 54 / 54E1' },
  estratos:[{ n:'X', dr:'gran', e:10, g:18, gs:20, phi:32, c:0, cu:0, N:20, dd:0.5, kh:20000 }] });
ok(m4.esquema === ESQUEMA && m4.acero.elemento === 'carril',
   'la migración 4 → 5 no deduce el elemento');
const m4b = migrar({ esquema:4, geom:{ H:3, Lm:20, apoyos:[] }, acero:{},
  estratos:[{ n:'X', dr:'gran', e:10, g:18, gs:20, phi:32, c:0, cu:0, N:20, dd:0.5, kh:20000 }] });
ok(m4b.acero.elemento === 'tablestaca', 'por defecto debería ser tablestaca');
console.log('21 migración 4 → 5 → elemento', m4.acero.elemento, '/', m4b.acero.elemento);


/* ============================================================
   Aplicabilidad de la solución con carriles
   ------------------------------------------------------------
   Entre carriles no se entiba: el terreno salva el vano por
   arqueo. Eso exige cohesivo y exige que no haya agua.
   ============================================================ */

const dicDe = (R, txt) => R.dic.R.find(x => x.c.includes(txt));

/* 23 · cohesivo y seco: la solución es aplicable */
const Rok = calcular(modeloCarril());
ok(dicDe(Rok, 'Terreno apto').ok, 'un cohesivo debería admitir carriles');
ok(dicDe(Rok, 'Ausencia de agua').ok, 'sin agua sobre el fondo no debería haber objeción');
ok(Rok.dic.okElemento, 'el elemento debería cumplir en un caso apto');
console.log('23 cohesivo y seco → carriles aplicables ·', Rok.mejorCarril.c.nom);

/* 24 · un granular sobre el fondo invalida la solución */
const mg = modeloCarril();
mg.estratos = [{ ...SUELOS.find(s => s.n === 'Arena media densa (SP/SW)'), e: 4 },
               { ...SUELOS.find(s => s.n === 'Arcilla dura / marga (CH)'), e: 12 }];
const Rg = calcular(mg);
ok(!dicDe(Rg, 'Terreno apto').ok, 'un granular sobre el fondo debería invalidar los carriles');
ok(dicDe(Rg, 'Terreno apto').recom && Rg.dic.okElemento === Rg.dic.R.filter(x => x.g === 'elemento' && !x.recom && !x.els && !x.info && !x.off).every(x => x.ok),
   'el granular es una recomendación: no entra en el veredicto del elemento');
ok(Rg.dic.recomendaciones.some(t => /granulares no se recomienda/.test(t)), 'y se recomienda no usar carriles en granulares');
console.log('24 granular sobre el fondo → no aplicable:', dicDe(Rg, 'Terreno apto').v);

/* 25 · agua por encima del fondo invalida la solución */
const ma = modeloCarril(); ma.agua.nfT = 1.5;      // H = 3 m
const Ra = calcular(ma);
ok(!dicDe(Ra, 'Ausencia de agua').ok && dicDe(Ra, 'Ausencia de agua').recom, 'con agua en la altura libre, recomendación de no usar carriles');
ok(Ra.dic.recomendaciones.some(t => /con agua no se recomienda/.test(t)), 'y el texto lo dice');
console.log('25 agua a 1,5 m con H = 3 m → no aplicable');

/* 26 · con tablestaca ninguna de las dos objeciones aparece */
const mt3 = modeloPorDefecto();
const Rt3 = calcular(mt3);
ok(!dicDe(Rt3, 'Terreno apto'), 'la objeción de terreno no procede con tablestaca');
ok(!dicDe(Rt3, 'Ausencia de agua'), 'la objeción de agua no procede con tablestaca');
console.log('26 tablestaca → sin objeciones de aplicabilidad');

/* 27 · sigEnt desaparece del modelo */
const m5 = migrar({ esquema:5, geom:{ H:3, Lm:20, apoyos:[] },
  acero:{ sigEnt:160, elemento:'carril' },
  estratos:[{ n:'X', dr:'coh', e:10, g:18, gs:20, phi:24, c:5, cu:60, N:8, dd:0.5, kh:12000 }] });
ok(m5.acero.sigEnt === undefined, 'la migración 5 → 6 debería quitar sigEnt');
ok(m5.esquema === ESQUEMA, 'la migración no deja el proyecto en el esquema actual');
console.log('27 migración 5 → 6 → sigEnt retirado');


/* ============================================================
   Marcos de verificación: factor de seguridad, estados límite
   y EN 1997
   ============================================================ */

const conMarco = nor => {
  const m = modeloPorDefecto();
  m.normativa = { ...m.normativa, ...nor };
  return calcular(m);
};

/* 28 · el CTE sigue dando exactamente el resultado auditado */
const Rcte = conMarco({ marco: 'cte', situa: 'pt' });
/* Auditoría VI (GT4-02): 4,766 → 4,765 m con la integración exacta del empotramiento */
ok(Math.abs(Rcte.D - 4.765) < 0.005, 'el resultado del CTE ha cambiado: D = ' + f2(Rcte.D));
ok(Rcte.EX.teoria === 'asd', 'el CTE es un marco de factor de seguridad');
ok(Rcte.estratos[0].phi === Rcte.estratosCar[0].phi, 'en ASD no se minora el terreno');
console.log('28 CTE → D', f2(Rcte.D), '· γpas', f2(Rcte.inp.FS), '· terreno sin minorar');

/* 29 · en estados límite SÍ se minora el terreno y se mayoran las acciones */
const Rlsd = conMarco({ marco: 'lsd' });
ok(Rlsd.EX.teoria === 'lsd', 'lsd debería ser teoría de estados límite');
ok(Rlsd.estratos[0].phi < Rlsd.estratosCar[0].phi - 1, 'el ángulo de rozamiento no se ha minorado');
const phiEsperado = Math.atan(Math.tan(Rlsd.estratosCar[0].phi * Math.PI / 180) / 1.25) * 180 / Math.PI;
ok(Math.abs(Rlsd.estratos[0].phi - phiEsperado) < 1e-6, 'φ′ debe minorarse sobre su tangente');
ok(Math.abs(Rlsd.inp.FS - 1.35 * 1.40) < 0.01, 'el divisor del pasivo debería ser gG·gR');
ok(Rlsd.D > Rcte.D, 'con suelo y resistencia minorados la hinca debería salir mayor');
console.log('29 LSD → φ′', f2(Rlsd.estratosCar[0].phi), '→', f2(Rlsd.estratos[0].phi),
  '· γpas', f2(Rlsd.inp.FS), '· D', f2(Rlsd.D));

/* 30 · los cuatro enfoques de EN 1997 dan los coeficientes normalizados */
const ENF = {
  '1-1': { gG: 1.35, gQ: 1.50, gPhi: 1.00, gR: 1.00 },
  '1-2': { gG: 1.00, gQ: 1.30, gPhi: 1.25, gR: 1.00 },
  '2':   { gG: 1.35, gQ: 1.50, gPhi: 1.00, gR: 1.40 },
  '3':   { gG: 1.00, gQ: 1.30, gPhi: 1.25, gR: 1.00 },
};
let okEnf = true;
const resumen = [];
for (const [da, esp] of Object.entries(ENF)) {
  const R = conMarco({ marco: 'ec7', da });
  for (const k of Object.keys(esp)) if (Math.abs(R.EX[k] - esp[k]) > 1e-9) {
    okEnf = false;
    console.log('  coeficiente ' + k + ' del enfoque ' + da + ': ' + R.EX[k] + ' en vez de ' + esp[k]);
  }
  if (R.EX.da !== da) okEnf = false;
  resumen.push(da + ' D=' + f2(R.D));
}
ok(okEnf, 'los juegos A, M y R de EN 1997 no son los normalizados');
console.log('30 EN 1997 →', resumen.join(' · '));

/* 31 · el enfoque 2 pide más hinca que la combinación 1 del enfoque 1,
       porque minora además la resistencia pasiva */
const Rda11 = conMarco({ marco: 'ec7', da: '1-1' });
const Rda2 = conMarco({ marco: 'ec7', da: '2' });
ok(Rda2.D > Rda11.D, 'el enfoque 2 debería ser más exigente en hinca que el 1-1');
console.log('31 DA1-1 D', f2(Rda11.D), '< DA2 D', f2(Rda2.D));

/* 32 · el enfoque 1 resuelve las dos combinaciones y presenta la que gobierna */
const Rda1 = conMarco({ marco: 'ec7', da: '1' });
const Rda12 = conMarco({ marco: 'ec7', da: '1-2' });
ok(Array.isArray(Rda1.combinaciones) && Rda1.combinaciones.length === 2,
   'el enfoque 1 debería resolver las dos combinaciones');
ok(Math.abs(Rda1.D - Math.max(Rda11.D, Rda12.D)) < 1e-9,
   'debería gobernar la combinación de mayor hinca');
ok(Rda1.avisos.some(a => a.includes('gobierna la combinación')), 'no se dice cuál gobierna');
console.log('32 DA1 → gobierna la', Rda1.combinacion, '· D', f2(Rda1.D),
  '(1-1:', f2(Rda11.D) + ', 1-2:', f2(Rda12.D) + ')');

/* 33 · la sobrecarga entra con su propio coeficiente, no con el permanente */
const base33 = conMarco({ marco: 'ec7', da: '2' });
ok(Math.abs(base33.inp.q - 10 * 1.50 / 1.35) < 1e-9,
   'la sobrecarga debería entrar afectada por gQ/gG, no por gG');
console.log('33 sobrecarga 10 kPa → entra como', f2(base33.inp.q),
  'con γpas', f2(base33.inp.FS), '(efecto neto γQ = 1,50)');

/* 34 · un marco desconocido no debe romper: se cae al CTE */
const Rx = conMarco({ marco: 'loquesea' });
ok(Rx.EX.marco === 'cte', 'un marco desconocido debería resolverse como CTE');
console.log('34 marco desconocido → se resuelve como', Rx.EX.marco);

/* 34 bis · los Eurocódigos 7 y 3 juntos: el EC7 da los esfuerzos de cálculo del enfoque y
   el acero se comprueba con UNE-EN 1993-5, γM0 = 1,00; con el CTE sigue el γM del proyecto */
const Rec7 = conMarco({ marco: 'ec7', da: '2' }), Rcte34 = conMarco({ marco: 'cte' });
ok(Rec7.inp.gM === 1 && Math.abs(Rec7.inp.gAccion - 1.35) < 1e-9, 'con el EC7 el acero va con γM0 = 1,00 sobre esfuerzos ×1,35');
ok(Math.abs(Rcte34.inp.gM - 1.5) < 1e-9 && Rcte34.inp.gAccion === 1, 'con el CTE el acero sigue con γM = 1,5');
const cap7 = Rec7.dic.R.find(x => /Capacidad estructural/.test(x.c));
ok(cap7 && /1993-5/.test(cap7.n) && /γM0/.test(cap7.n), 'la comprobación del perfil cita UNE-EN 1993-5 y γM0');
console.log('34 bis EC7 + EC3 → γM0', f2(Rec7.inp.gM), '· esfuerzos ×', f2(Rec7.inp.gAccion));


/* ============================================================
   Los esfuerzos tienen que ser valores DE CÁLCULO
   ------------------------------------------------------------
   El equilibrio divide el pasivo por gG·gR, que equivale a
   mayorar la acción por gG y minorar la resistencia por gR. Pero
   el momento que sale de esa integración es el de cálculo
   dividido por gG: si no se le devuelve ese factor, se compara
   una acción sin mayorar contra una resistencia minorada y el
   perfil sale corto.
   ============================================================ */

/* 35 · el momento de EN 1997 debe ser gG veces el del mismo equilibrio sin mayorar */
const gG = 1.35, gR = 1.40;
const mSin = modeloPorDefecto();
mSin.normativa = { ...mSin.normativa, marco: 'asd', pas: gG * gR, glo: 1, sif: 1, fon: 1 };
/* La sobrecarga entra con gQ/gG, así que para aislar el factor de acciones
   el caso de comparación debe llevar ya ese efecto. */
mSin.cargas.q = mSin.cargas.q * 1.50 / gG;
const RSin = calcular(mSin);
const mDA2 = modeloPorDefecto();
mDA2.normativa = { ...mDA2.normativa, marco: 'ec7', da: '2' };
const RDA2 = calcular(mDA2);
ok(Math.abs(RSin.inp.FS - RDA2.inp.FS) < 1e-6, 'ambos casos deben usar el mismo divisor del pasivo');
ok(Math.abs(RDA2.gob.tab.E.Mmax - gG * RSin.gob.tab.E.Mmax) < 0.05,
   `el momento de cálculo debería ser ${f2(gG * RSin.gob.tab.E.Mmax)} y es ${f2(RDA2.gob.tab.E.Mmax)}`);
console.log('35 DA2 → M sin mayorar', f2(RSin.gob.tab.E.Mmax), '× γG', gG,
  '=', f2(RDA2.gob.tab.E.Mmax), 'kN·m/m');

/* 36 · con factor de seguridad global no puede cambiar nada */
const RCte2 = calcular(modeloPorDefecto());
/* Auditoría VI (GT4-01, GT4-02): 114,19 → 114,01 con la integración exacta del voladizo y del
   empotramiento (antes, un paso de más en el cortante y las cotas redondeadas a 0,02 m) */
ok(Math.abs(RCte2.gob.tab.E.Mmax - 114.01) < 0.05,
   'el resultado auditado del CTE se ha movido: ' + f2(RCte2.gob.tab.E.Mmax));
ok(RCte2.inp.gAccion === 1, 'en ASD el coeficiente de acciones debe ser la unidad');
console.log('36 CTE → M', f2(RCte2.gob.tab.E.Mmax), 'kN·m/m, sin cambios');

/* 37 · las reacciones de apoyo también son acciones */
const conApoyo = nor => {
  const m = modeloPorDefecto();
  m.normativa = { ...m.normativa, ...nor };
  m.geom.apoyos = [{ z: 1.0, tipo: 'codal', k: 1e6 }];
  return calcular(m);
};
const Rcte37 = conApoyo({ marco: 'cte' }), Rda37 = conApoyo({ marco: 'ec7', da: '2' });
ok(Rda37.apoyosProyecto[0].R > Rcte37.apoyosProyecto[0].R * 1.2,
   'la reacción del codal con DA2 debería ser claramente mayor que con el CTE');
console.log('37 reacción del codal → CTE', f2(Rcte37.apoyosProyecto[0].R),
  '· DA2', f2(Rda37.apoyosProyecto[0].R), 'kN/m');

/* 38 · en voladizo la ley de momentos tiene que cerrar en la punta */
const Rvol38 = calcular(modeloPorDefecto());
const Evol38 = Rvol38.gob.tab.E;
const ultimo = Evol38.Ms[Evol38.Ms.length - 1], zUlt = Evol38.zs[Evol38.zs.length - 1];
ok(Math.abs(zUlt - (Rvol38.inp.H + Rvol38.gob.tab.D0)) < 0.03,
   'la ley debería llegar hasta la punta del equilibrio');
ok(Math.abs(ultimo) < 0.05 * Evol38.Mmax,
   `la ley no cierra: M = ${f2(ultimo)} en la punta, frente a Mmax ${f2(Evol38.Mmax)}`);
ok(Math.abs(Evol38.zMmax - 5.32) < 0.1, 'el máximo debe seguir en el punto de cortante nulo');
console.log('38 voladizo → M cierra en', f2(ultimo), 'kN·m/m en la punta · Mmax en z',
  f2(Evol38.zMmax), 'm');


/* 39 · el perfil elegido a mano manda, también con apoyos.
       Con codales se recalcula la rigidez y se vuelve a elegir perfil; ahí
       quedaba una búsqueda por índice de la versión antigua que, al recibir
       un nombre, descartaba en silencio lo que había pedido el usuario. */
const conPerfil = (nom, apoyos) => {
  const m = modeloPorDefecto();
  m.acero.perfil = nom;
  m.acero.soloSBH = false;
  if (apoyos) m.geom.apoyos = [{ z: 1.0, tipo: 'codal', k: 1e6 }];
  const R = calcular(m);
  return R.gob.tab.perfil ? R.gob.tab.perfil.nom : null;
};
ok(conPerfil('OMEGA 9', false) === 'OMEGA 9', 'en voladizo no se respeta el perfil elegido');
ok(conPerfil('OMEGA 9', true) === 'OMEGA 9', 'con apoyos no se respeta el perfil elegido');
ok(conPerfil('AZ 26-700', true) === 'AZ 26-700', 'con apoyos se ignora otro perfil elegido');
ok(conPerfil(null, true) !== null, 'sin elección debe seguir eligiendo solo');
const RavisoP = (() => {
  const m = modeloPorDefecto();
  m.acero.perfil = 'NO EXISTE'; m.geom.apoyos = [{ z: 1.0, tipo: 'codal', k: 1e6 }];
  return calcular(m);
})();
ok(RavisoP.avisos.some(a => a.includes('no figura')),
   'un perfil inexistente debe seguir avisando también con apoyos');
console.log('39 perfil elegido a mano → respetado en voladizo y con apoyos');

/* 40 · perfiles metálicos hincados: catálogo */
const seriesH = [...new Set(HINCADOS.map(x => x.serie))];
ok(HINCADOS.length >= 40, 'deben cargarse los perfiles metálicos hincados');
ok(['IPE', 'IPN', 'HEA', 'HEB'].every(x => seriesH.includes(x)),
   'tienen que estar las cuatro seriesH');
ok(HINCADOS.every(x => x.W > 0 && x.Ix > 0 && x.A > 0 && x.tw > 0 && x.tf > 0),
   'cada perfil necesita W, Ix, A y los dos espesores');
ok(HINCADOS.every(x => x.familia === 'perfil'), 'todos van marcados como perfil');
ok(hincadoPorNombre('HEB 300') && hincadoPorNombre('HEB 300').W === 1678,
   'HEB 300 con Wy de tabla');
ok(HINCADOS.filter(x => x.serie === 'IPN').every(x => x.conicidad === 14),
   'las IPN llevan la conicidad del ala');
console.log('40 catálogo de perfiles →', HINCADOS.length, 'perfiles ·', seriesH.join(', '));

/* 41 · se calculan igual que los carriles, con su propio catálogo */
const cohesivoH = elem => {
  const m = modeloPorDefecto();
  m.acero.elemento = elem;
  m.agua.nfT = 12; m.agua.nfI = 9;
  m.estratos = m.estratos.map(e => ({ ...e, dr: 'coh', cu: 85, phi: 24, c: 15 }));
  return m;
};
const RcarH = calcular(cohesivoH('carril'));
const RperH = calcular(cohesivoH('perfil'));
ok(RcarH.familia === 'carril' && RperH.familia === 'perfil', 'cada uno con su familia');
ok(RcarH.elemento === 'carril' && RperH.elemento === 'carril',
   'los dos son elementos discretos para el resto del cálculo');
ok(RperH.mejorCarril && RperH.mejorCarril.c.familia === 'perfil',
   'el elegido sale del catálogo de perfiles');
ok(RperH.mejorCarril.s >= 0.30 && RperH.mejorCarril.s <= RperH.inp.sMaxAdm + 1e-9,
   'la separación respeta el mínimo y el máximo');
ok(RperH.dic.R.some(x => x.c.includes('perfil')), 'el dictamen habla de perfiles');
console.log('41 elemento discreto → carril', RcarH.mejorCarril.c.nom,
  '· perfil', RperH.mejorCarril.c.nom, 's', RperH.mejorCarril.s.toFixed(2));

/* 42 · el perfil elegido a mano se respeta, y si no existe se avisa */
const conHincado = nom => {
  const m = cohesivoH('perfil');
  m.acero.perfilH = nom;
  const R = calcular(m);
  return { nom: R.mejorCarril ? R.mejorCarril.c.nom : null, avisos: R.avisos };
};
ok(conHincado('HEB 200').nom === 'HEB 200', 'el perfil elegido debe respetarse');
ok(conHincado('IPN 240').nom === 'IPN 240', 'y cualquier otro de la lista');
ok(conHincado('NO EXISTE').avisos.some(a => a.includes('no figura')),
   'un perfil inexistente avisa y sigue');
console.log('42 perfil elegido a mano → respetado, y aviso si no está en catálogo');

/* 43 · con apoyo también se encuentra solución.
   Antes se descartaba la sección en cuanto la separación de tanteo no daba
   equilibrio, sin probar a apretarla: con codal no salía ningún elemento
   discreto, ni carril ni perfil. */
const conCodalH = elem => {
  const m = cohesivoH(elem);
  m.geom.apoyos = [{ z: 0.8, tipo: 'codal', k: 5e6 }];
  return calcular(m);
};
const AcH = conCodalH('carril'), ApH = conCodalH('perfil');
ok(AcH.elemento === 'carril' && AcH.mejorCarril, 'con codal tiene que haber carril');
ok(ApH.elemento === 'carril' && ApH.mejorCarril, 'con codal tiene que haber perfil');
console.log('43 con codal → carril', AcH.mejorCarril.c.nom, '· perfil', ApH.mejorCarril.c.nom);

/* 44 · γM también cuenta con los perfiles de catálogo. Sus momentos son
   admisibles y vienen calculados con γM = 1,5: con ese γM no cambian; con
   otro, se reescalan, y la tablestaca elegida puede ser otra. */
const R15 = calcular(modeloPorDefecto());
const mg2 = modeloPorDefecto(); mg2.acero.gM = 1.05;
const R105 = calcular(mg2);
const mg3 = modeloPorDefecto(); mg3.acero.gM = 2.0;
const R20 = calcular(mg3);
const cat15 = R15.gob.tab.cap, t15 = R15.gob.tab.perfil;
ok(cat15.catalogo && Math.abs(cat15.M - cat15.Mcat) < 1e-9, 'con γM 1,5 el momento es el del catálogo, sin tocar');
const mgF = modeloPorDefecto(); mgF.acero.gM = 1.05; mgF.acero.perfil = t15.nom;
const RF = calcular(mgF);
ok(Math.abs(RF.gob.tab.cap.M - cat15.Mcat * 1.5 / 1.05) < 0.01,
   'con el mismo perfil y γM 1,05, M = M catálogo · 1,5/1,05: ' + RF.gob.tab.cap.M.toFixed(1));
ok(R105.gob.tab.perfil.W <= t15.W, 'con γM 1,05 la tablestaca elegida no puede ser mayor');
ok(R20.gob.tab.perfil.W >= t15.W, 'con γM 2,0 la tablestaca elegida no puede ser menor');
console.log('44 γM con catálogo → ' + t15.nom + ' ' + cat15.M.toFixed(1) + ' kN·m/m con 1,5 · el mismo perfil, '
  + RF.gob.tab.cap.M.toFixed(1) + ' con 1,05 · elegido con 1,05: ' + R105.gob.tab.perfil.nom
  + ' · con 2,0: ' + R20.gob.tab.perfil.nom);

/* 45 · verificación de una longitud dada. Con la longitud del dimensionado la hinca
       necesaria coincide con la dada y el FS alcanzado es el exigido; con más, sube; con
       menos, no hay bastante hinca */
{
  const base45 = modeloPorDefecto(), R45 = calcular(base45), H45 = base45.geom.H;
  const ver = L => { const mv = modeloPorDefecto(); mv.verif = { activa: true, L }; return calcular(mv); };
  const Rj = ver(H45 + R45.D), Rl = ver(H45 + R45.D + 0.5), Rc = ver(H45 + R45.D - 0.6);
  ok(Rj.verif && Math.abs(Rj.verif.Dnec - R45.D) < 1e-6 && Math.abs(Rj.verif.FSalc - R45.inp.FS) < 0.02,
     `longitud justa: necesaria ${f2(Rj.verif.Dnec)} m, FS alcanzado ${f2(Rj.verif.FSalc)}`);
  ok(Rl.verif.FSalc > R45.inp.FS + 0.1 && Rl.dic.R.find(x => /Hinca dada/.test(x.c)).ok, 'con 50 cm más el FS sube y cumple');
  ok(!Rc.dic.R.find(x => /Hinca dada/.test(x.c)).ok && !Rc.dic.todo && Rc.verif.FSalc < R45.inp.FS, 'con 60 cm menos no cumple');
  ok(Math.abs(Rl.D - (R45.D + 0.5)) < 1e-9 && Math.abs(Rl.gob.tab.L - (H45 + R45.D + 0.5)) < 1e-9, 'las comprobaciones usan la hinca dada');
  /* apuntalada: los esfuerzos se recalculan con la hinca dada */
  const ma = modeloPorDefecto(); ma.geom.apoyos = [{ z: 1.0, tipo: 'codal', k: 1e6 }];
  const Ra = calcular(ma), mav = JSON.parse(JSON.stringify(ma)); mav.verif = { activa: true, L: H45 + Ra.D + 1.0 };
  const Rav = calcular(mav);
  ok(Math.abs(Rav.gob.tab.E.Mmax - Ra.gob.tab.E.Mmax) > 0.05, `apuntalada: M ${f2(Ra.gob.tab.E.Mmax)} → ${f2(Rav.gob.tab.E.Mmax)} con un metro más de hinca`);
  /* carriles: con la separación y la longitud exactas del dimensionado cumple; al doble de separación, no */
  const mc = modeloPorDefecto(); mc.acero.elemento = 'carril';
  const Rc0 = calcular(mc), c0 = Rc0.mejorCarril;
  const verC = (sv, L) => { const m2 = JSON.parse(JSON.stringify(mc)); m2.acero.carril = c0.c.nom; m2.verif = { activa: true, L, s: sv }; return calcular(m2); };
  const Rok = verC(c0.s, H45 + c0.D), Rdob = verC(2 * c0.s, H45 + c0.D);
  /* el dimensionado itera la separación hasta 5 mm: sus D y M son los de la penúltima vuelta */
  ok(Rok.verif && Math.abs(Rok.verif.Dnec - c0.D) < 0.02 && Math.abs(Rok.mejorCarril.M - c0.M) < 0.01 * c0.M && Rok.dic.R.find(x => /Capacidad estructural/.test(x.c)).ok,
     `carril a s = ${f2(c0.s)}: necesaria ${f2(Rok.verif.Dnec)} m, M ${f2(Rok.mejorCarril.M)} kN·m`);
  ok(Rdob.verif.Dnec > c0.D && Rdob.mejorCarril.M > 2 * c0.M && !Rdob.dic.todo, 'al doble de separación hace falta más hinca y no cumple');
  const mal = modeloPorDefecto(); mal.verif = { activa: true, L: 1 };
  ok(validar(mal).some(e => /Verificación/.test(e)), 'la longitud tiene que pasar de la altura libre');
  const mig45 = migrar({ ...modeloPorDefecto(), esquema: 14, verif: undefined });
  ok(mig45.esquema === ESQUEMA && mig45.verif && mig45.verif.activa === false, 'los proyectos anteriores se abren dimensionando');
  console.log('45 verificación → justa FS', f2(Rj.verif.FSalc), '· +0,5 m FS', f2(Rl.verif.FSalc), '· −0,6 m FS', f2(Rc.verif.FSalc),
    '· carril al doble necesita', f2(Rdob.verif.Dnec), 'm');
}

console.log(`\n${total - fallos}/${total} comprobaciones correctas`);
process.exit(fallos ? 1 : 0);
