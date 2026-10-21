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

console.log(`\n${total - fallos}/${total} comprobaciones correctas`);
process.exit(fallos ? 1 : 0);
