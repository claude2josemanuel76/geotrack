/* Pruebas del foso de perímetro cerrado. Ejecutar con: npm test */
import { cargarFabrica } from './catalogos-prueba.mjs';
cargarFabrica();
import { calcularFoso, momentoEsquina, chiPandeo } from '../src/js/core/foso.js';
import { modeloPorDefecto, migrar, validar, ESQUEMA } from '../src/js/core/proyecto.js';
import { VIGAS } from '../src/js/core/catalogos.js';

let fallos = 0, total = 0;
const ok = (cond, msg) => { total++; if (!cond) { fallos++; console.log('  FALLO:', msg); } };
const f2 = x => (x === null || x === undefined || !isFinite(x) ? '—' : x.toFixed(2).replace('.', ','));

console.log('HINCA Suite · foso de perímetro cerrado\n');

const foso = cfg => {
  const m = modeloPorDefecto();
  m.tipo = 'foso';
  m.foso = { ...m.foso, ...cfg };
  return calcularFoso(m);
};
const Mmax = R => Math.max(...R.lados.map(x => x.M));

/* 1 · el anillo cuadrado tiene que reducirse al caso conocido q·a²/12 */
ok(Math.abs(momentoEsquina(100, 6, 6) - 100 * 36 / 12) < 1e-9,
   'un anillo cuadrado debe dar q·a²/12 en la esquina');
ok(Math.abs(momentoEsquina(100, 6, 6) - 300) < 1e-9, 'valor concreto del cuadrado');
ok(momentoEsquina(100, 4, 10) > momentoEsquina(100, 6, 6) * 0.9,
   'un anillo alargado no puede dar mucho menos que el cuadrado equivalente');
console.log('1 anillo cuadrado 6×6 con q = 100 → Mesq', f2(momentoEsquina(100, 6, 6)), 'kN·m');

/* 2 · el coeficiente de pandeo se comporta */
ok(chiPandeo(0) === 1 && chiPandeo(0.2) === 1, 'sin esbeltez no hay reducción');
ok(chiPandeo(1) < 0.7 && chiPandeo(1) > 0.4, 'esbeltez 1 debe reducir en torno a la mitad');
ok(chiPandeo(3) < chiPandeo(2) && chiPandeo(2) < chiPandeo(1), 'χ debe decrecer con la esbeltez');
console.log('2 pandeo → χ(0,5)', f2(chiPandeo(0.5)), '· χ(1,0)', f2(chiPandeo(1)),
  '· χ(2,0)', f2(chiPandeo(2)));

/* 3 · un foso sin dimensiones no se calcula */
const vacio = foso({ B: 0, L: 8 });
ok(!vacio.ok && vacio.avisos.length, 'sin las dos luces no debe calcularse');
console.log('3 foso sin luces → no se calcula, con aviso');

/* 4 · el axil de cada lado es el cortante del perpendicular */
const R4 = foso({ B: 6, L: 8 });
ok(R4.ok, 'el foso 6×8 debería resolverse');
const ladoL = R4.lados.find(x => Math.abs(x.largo - 8) < 1e-9);
const ladoB = R4.lados.find(x => Math.abs(x.largo - 6) < 1e-9);
ok(Math.abs(ladoL.N - R4.q * 6 / 2) < 1e-6, 'el axil del lado largo es q·B/2');
ok(Math.abs(ladoB.N - R4.q * 8 / 2) < 1e-6, 'el axil del lado corto es q·L/2');
console.log('4 foso 6×8 → q', f2(R4.q), 'kN/m · axil', f2(ladoL.N), 'y', f2(ladoB.N), 'kN');

/* 5 · arriostrar baja el flector */
const R5 = foso({ B: 6, L: 8, arriostramiento: 'codales', nB: 1, nL: 1 });
const R5b = foso({ B: 6, L: 8, arriostramiento: 'codales', nB: 2, nL: 2 });
ok(Mmax(R5) < Mmax(R4), 'un codal debe bajar el flector');
ok(Mmax(R5b) < Mmax(R5), 'dos codales deben bajarlo más');
console.log('5 flector → sin codales', f2(Mmax(R4)), '· con 1', f2(Mmax(R5)),
  '· con 2', f2(Mmax(R5b)), 'kN·m');

/* 6 · el esfuerzo del codal es la carga de su banda tributaria */
const cod = R5.codales.find(c => c.direccion === 'B');
ok(cod && Math.abs(cod.trib - 8 / 2) < 1e-9, 'la banda tributaria es la luz entre codales');
ok(cod && Math.abs(cod.N - R5.q * 8 / 2) < 1e-6, 'el axil del codal es q por su banda');
console.log('6 codal que cruza B → banda', f2(cod.trib), 'm · N', f2(cod.N), 'kN');

/* 7 · el codal lleva sección propia, no la de la viga */
ok(cod.perfil && cod.pandeo, 'el codal debe traer perfil y comprobación de pandeo');
ok(cod.pandeo.cumple, 'el codal elegido automáticamente debe cumplir a pandeo');
ok(cod.perfil.nom !== R5.vigaElegida.viga.nom,
   'la viga flecta y el codal pandea: no tienen por qué compartir sección');
console.log('7 secciones → viga', R5.vigaElegida.viga.nom, '· codal', cod.perfil.nom,
  'al', Math.round(100 * cod.pandeo.aprov) + '% de pandeo');

/* 8 · la viga elegida automáticamente cumple y es de las ligeras */
const v8 = R4.vigaElegida;
ok(v8 && v8.cumple, 'la viga elegida debe cumplir');
const masLigeraQueCumple = VIGAS.filter(v => {
  const sM = v8.peor.M * 1000 / v.Wy, sN = Math.max(...R4.lados.map(x => x.N)) * 10 / v.A;
  return sM + sN <= v8.sadm * 1.001;
}).sort((a, b) => a.kg - b.kg)[0];
ok(masLigeraQueCumple && masLigeraQueCumple.nom === v8.viga.nom,
   'debería elegirse la más ligera que cumple, y es ' + (masLigeraQueCumple || {}).nom);
console.log('8 viga →', v8.viga.nom, '· σ', f2(v8.s), 'de', f2(v8.sadm), 'MPa');

/* 9 · un foso grande sin arriostrar debe avisar de que no hay sección */
const R9 = foso({ B: 14, L: 18 });
ok(R9.avisos.some(a => a.includes('Ninguna viga')),
   'un foso grande sin arriostrar debería avisar de que no hay viga que valga');
console.log('9 foso 14×18 sin arriostrar → avisa de que no hay sección suficiente');

/* 10 · el proyecto guarda el foso y migra desde el esquema 8 */
const m10 = migrar({ esquema: 8, geom: { H: 3, Lm: 20, apoyos: [] }, acero: {},
  estratos: [{ n: 'X', dr: 'gran', e: 10, g: 18, gs: 20, phi: 32, c: 0, cu: 0, N: 20, dd: 0.5, kh: 20000 }] });
ok(m10.esquema === ESQUEMA, 'la migración debe dejar el esquema al día');
ok(m10.tipo === 'pantalla', 'un proyecto antiguo sigue siendo una pantalla');
ok(m10.foso && m10.foso.B > 0, 'y estrena los datos de foso por defecto');
console.log('10 migración 8 → ' + ESQUEMA + ' → tipo', m10.tipo, '· foso',
  m10.foso.B + '×' + m10.foso.L, 'm');

/* 11 · sin viga de coronación no hay anillo que comprobar */
const R11 = foso({ B: 6, L: 8, viga: false });
ok(R11.ok, 'sin viga el foso debe seguir calculándose');
ok(R11.vigaElegida === null, 'sin viga no puede elegirse ninguna');
ok(R11.q === 0 && !R11.codales.length, 'sin viga no hay carga de anillo ni codales');
ok(R11.avisos.some(a => a.includes('ménsula')), 'y debe avisar de que la pared va en ménsula');
console.log('11 foso sin viga → la pared trabaja en ménsula, sin anillo');

/* 12 · el validador conoce el foso */
const vale = cfg => {
  const m = modeloPorDefecto();
  m.tipo = 'foso';
  m.foso = { ...m.foso, ...cfg };
  if (cfg.H !== undefined) m.geom.H = cfg.H;
  return validar(m);
};
ok(!vale({}).length, 'el foso por defecto debe validar');
ok(vale({ B: 0 }).some(e => e.includes('luces')), 'sin luz B hay que avisar');
ok(vale({ zViga: 9 }).some(e => e.includes('coronación')),
   'la viga por debajo del fondo hay que avisarla');
ok(vale({ arriostramiento: 'codales', nB: 0, nL: 0 })
     .some(e => e.includes('codales')), 'codales pedidos pero ninguno puesto: aviso');
const mLm = modeloPorDefecto();
mLm.tipo = 'foso'; mLm.geom.Lm = 0;
ok(!validar(mLm).some(e => e.includes('longitud de pantalla')),
   'en un foso la longitud de pantalla no se pide: la da el perímetro');
console.log('12 validación del foso → luces, cota de la viga y codales');

/* 13 · varios niveles de arriostramiento */
const hondo = (niveles, extra = {}) => {
  const m = modeloPorDefecto();
  m.tipo = 'foso'; m.geom.H = 7;
  m.foso = { ...m.foso, B: 6, L: 8, arriostramiento: 'codales', nB: 1, nL: 1, niveles, ...extra };
  return { m, F: calcularFoso(m) };
};
const uno = hondo([]).F, dos = hondo([{ z: 3.5, arriostramiento: 'codales', nB: 1, nL: 1 }]).F;
ok(uno.niveles.length === 1 && dos.niveles.length === 2, 'un nivel por anillo, coronación incluida');
ok(dos.pared.apoyosProyecto.length === 2, 'la pared debe recibir los dos niveles como apoyos');
ok(dos.niveles.every(x => x.q > 0 && x.vigaElegida), 'cada nivel con su carga y su viga');
ok(dos.niveles[1].z === 3.5 && dos.niveles[0].coronacion, 'ordenados de arriba abajo, coronación primero');
/* el segundo nivel acorta la hinca del equilibrio; la final puede gobernarla el sifonamiento,
   que no depende de los apoyos, y entonces es la misma */
const Deq = F => F.pared.alargada ? F.pared.alargada.Deq : F.pared.D;
ok(Deq(dos) < Deq(uno), 'un segundo nivel debe acortar la hinca del equilibrio');
ok(dos.pared.alargada && dos.pared.alargada.gobierna === 'sifonamiento' && Math.abs(dos.pared.D - uno.pared.D) < 1e-6,
   'con este agua gobierna el sifonamiento: la misma hinca con uno y con dos niveles');
ok(dos.niveles[1].q > dos.niveles[0].q, 'el nivel bajo recoge más empuje que la coronación');
ok(Math.abs(dos.acero - dos.niveles.reduce((t, x) => t + x.acero, 0)) < 1e-9,
   'el acero total de anillos es la suma de los niveles');
ok(Math.abs(dos.aceroCodales - dos.niveles.reduce((t, x) => t + x.aceroCodales, 0)) < 1e-9,
   'y el de codales también');
ok(dos.q === dos.niveles[0].q && dos.vigaElegida === dos.niveles[0].vigaElegida,
   'arriba quedan los datos de la coronación, como siempre');
const tres = hondo([{ z: 5.0 }, { z: 2.6, arriostramiento: 'codales', nB: 1, nL: 1 }]).F;
ok(tres.niveles.map(x => x.z).join() === '0.3,2.6,5', 'los niveles se ordenan por cota');
ok(tres.niveles[2].codales.length === 0, 'un nivel de solo anillo no lleva codales');
const solo = hondo([{ z: 1.0, arriostramiento: 'codales', nB: 1, nL: 1 }], { viga: false }).F;
ok(solo.niveles.length === 1 && solo.niveles[0].z === 1 && solo.niveles[0].nombre === 'Nivel 1',
   'sin coronación, un nivel inferior sostiene la pared y no se llama coronación');
const valeN = (niveles, extra = {}) => { const m = hondo(niveles, extra).m; return validar(m); };
ok(!valeN([{ z: 3.5 }]).length, 'un nivel intermedio bien puesto valida');
ok(valeN([{ z: 7.5 }]).some(e => e.includes('fondo')), 'un nivel bajo el fondo hay que avisarlo');
ok(valeN([{ z: 0.2 }]).some(e => e.includes('coronación')), 'por encima de la coronación tampoco');
ok(valeN([{ z: 0.6 }]).some(e => e.includes('50 cm')), 'dos niveles casi juntos: aviso');
ok(valeN([{ z: 3, arriostramiento: 'codales', nB: 0, nL: 0 }]).some(e => e.includes('ninguno')),
   'codales pedidos en un nivel sin poner ninguno: aviso');
const mViejo = migrar({ esquema: ESQUEMA, tipo: 'foso', foso: { B: 5, L: 5 } });
ok(Array.isArray(mViejo.foso.niveles) && !mViejo.foso.niveles.length,
   'un proyecto anterior abre sin niveles inferiores');
console.log('13 varios niveles → hinca del equilibrio', f2(Deq(uno)), '→', f2(Deq(dos)), 'm, por sifonamiento', f2(dos.pared.D), 'm · q',
  dos.niveles.map(x => f2(x.q)).join(' / '), 'kN/m');

/* 14 · la estabilidad global alarga la hinca, y el foso admite verificar una longitud dada */
const bajo = (niveles, extra = {}) => {
  const m = modeloPorDefecto();
  m.tipo = 'foso'; m.geom.H = 3; m.agua = { nfT: 2, nfI: 0.5 }; m.cargas.q = 10;
  m.foso = { ...m.foso, B: 6, L: 8, zViga: 0.3, arriostramiento: 'codales', nB: 1, nL: 1, niveles };
  Object.assign(m, extra);
  return m;
};
const exigeGlo = R => R.EX.glo;
const g1 = calcularFoso(bajo([])).pared;
const g2 = calcularFoso(bajo([{ z: 1.7, arriostramiento: 'codales', nB: 1, nL: 1 }])).pared;
ok(g1.glob.crit.FS >= exigeGlo(g1) - 1e-9, 'con un nivel la estabilidad global debe cumplir');
ok(!!g2.alargada, 'con dos niveles la hinca del equilibrio no llega a la estabilidad global: hay que alargarla');
ok(g2.alargada && g2.alargada.FSeq < exigeGlo(g2) && g2.alargada.D > g2.alargada.Deq,
   'se alarga desde la hinca del equilibrio, que no cumplía');
ok(g2.glob.crit.FS >= exigeGlo(g2) - 1e-9, 'con la hinca alargada la estabilidad global cumple');
ok(Math.abs((g2.inp.H + g2.D) * 20 - Math.round((g2.inp.H + g2.D) * 20)) < 1e-6, 'la longitud alargada va en múltiplos de 5 cm');
ok(g2.dic.todo, 'y el foso cumple entero');
ok(g2.modelo.verif.activa !== true, 'el proyecto no pasa a verificación: el alargamiento es del cálculo');
ok(g2.alargada && Math.abs(g2.alargada.L - (g2.inp.H + g2.D)) < 1e-6, 'el resultado guarda la longitud alargada para explicarla');
const gv = calcularFoso(bajo([{ z: 1.7, arriostramiento: 'codales', nB: 1, nL: 1 }],
  { verif: { activa: true, L: 4.6, s: null } })).pared;
ok(gv.modoVerif && !gv.alargada && Math.abs(gv.D - 1.6) < 1e-6, 'en el foso se puede verificar una longitud dada, sin alargarla');
ok(gv.dic.R.some(x => x.c.includes('global') && !x.ok), 'y si la global no llega, la verificación lo dice');
ok(validar(bajo([], { verif: { activa: true, L: 2.5, s: null } })).some(e => e.includes('Verificación')),
   'en el foso también se valida la longitud de la verificación');
console.log('14 estabilidad global → D', f2(g2.alargada && g2.alargada.Deq), '(FS', f2(g2.alargada && g2.alargada.FSeq),
  ') alargada a', f2(g2.D), 'm (FS', f2(g2.glob.crit.FS) + ') · verificando L 4,60 → FS', f2(gv.glob.crit.FS));

console.log(`\n${total - fallos}/${total} comprobaciones correctas`);
process.exit(fallos ? 1 : 0);
