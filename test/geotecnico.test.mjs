/* Pruebas de la lectura de estudios geotécnicos. Ejecutar con: npm test */
import { cargarFabrica } from './catalogos-prueba.mjs';
cargarFabrica();
import { numero, analizarTabla, filasDeTexto, sueloParecido,
         aEstratosDeProyecto, normalizarDeIA } from '../src/js/core/geotecnico.js';

let fallos = 0, total = 0;
const ok = (cond, msg) => { total++; if (!cond) { fallos++; console.log('  FALLO:', msg); } };

console.log('HINCA Suite · lectura de estudios geotécnicos\n');

/* 1 · números tal como vienen en los informes */
ok(numero('20,50').v === 20.5, 'coma decimal');
ok(numero('1.234,5').v === 1234.5, 'punto de millares con coma decimal');
ok(numero('18.5').v === 18.5, 'punto decimal');
ok(numero('≈ 32°').v === 32, 'símbolos y unidades alrededor del número');
ok(numero('15-20').v === 17.5 && numero('15-20').rango, 'rango: se toma el valor medio');
ok(numero('') === null && numero('—') === null && numero(null) === null, 'celdas vacías');
console.log('1 números → coma, millares, rangos y unidades: correctos');

/* 2 · tabla española con espesor */
const t2 = filasDeTexto(`
Nº\tLitología\tEspesor (m)\tγ (kN/m³)\tγsat\tφ' (°)\tc' (kPa)\tcu (kPa)\tN SPT
1\tRelleno antrópico\t1,80\t17,0\t19,0\t28\t0\t0\t6
2\tArena limosa\t3,20\t18,5\t20,2\t31\t2\t0\t18
3\tArcilla firme\t6,00\t19,5\t20,5\t25\t10\t120\t15
`);
const r2 = analizarTabla(t2);
ok(r2.estratos.length === 3, 'deberían leerse 3 estratos y hay ' + r2.estratos.length);
ok(r2.estratos[0].nombre === 'Relleno antrópico', 'nombre del primer estrato');
ok(r2.estratos[1].e === 3.2, 'espesor del segundo');
ok(r2.estratos[2].cu === 120 && r2.estratos[2].phi === 25, 'cu y φ′ del tercero');
ok(r2.estratos[0].g === 17 && r2.estratos[0].gs === 19, 'γ y γsat del primero');
console.log('2 tabla con espesor →', r2.estratos.map(e => e.nombre + ' ' + e.e + ' m').join(' · '));

/* 3 · tabla con cotas de techo y muro en vez de espesor */
const t3 = filasDeTexto(`
Capa | Descripción | Desde (m) | Hasta (m) | Densidad | Ángulo de rozamiento | Cohesión
1 | Arena floja | 0,00 | 2,50 | 17,0 | 30 | 0
2 | Grava arenosa | 2,50 | 7,00 | 20,0 | 38 | 0
`);
const r3 = analizarTabla(t3);
ok(r3.estratos.length === 2, 'deberían leerse 2 estratos');
ok(r3.estratos[0].e === 2.5 && r3.estratos[1].e === 4.5, 'espesores deducidos de las cotas');
console.log('3 tabla con cotas → espesores', r3.estratos.map(e => e.e).join(' y '), 'm');

/* 4 · solo cota inferior: el espesor sale de la diferencia y se marca */
const t4 = filasDeTexto(`
Nombre;Profundidad (m);γ (kN/m³);φ (°)
Relleno;2,00;17,5;28
Arena media densa;5,00;18,5;33
`);
const r4 = analizarTabla(t4);
ok(r4.estratos.length === 2, 'deberían leerse 2 estratos');
ok(r4.estratos[1].e === 3 && r4.estratos[1].deducido.includes('espesor'),
   'el espesor deducido debe quedar marcado');
console.log('4 solo cota inferior → espesores', r4.estratos.map(e => e.e).join(' y '),
  'm, marcados como deducidos');

/* 5 · una tabla que no es de estratos no debe colarse */
const r5 = analizarTabla(filasDeTexto(`
Partida;Unidades;Precio
Excavación;120;14,50
Transporte;120;3,20
`));
ok(r5.estratos.length === 0 && r5.avisos.length > 0,
   'una tabla ajena no debería producir estratos');
console.log('5 tabla ajena → no se interpreta, con aviso');

/* 6 · emparejado con la biblioteca de suelos */
ok(sueloParecido('Arcilla firme algo arenosa').n.includes('firme'), 'arcilla firme');
ok(sueloParecido('Arcilla muy firme').n.includes('dura'),
   'una arcilla muy firme debe ir a la dura, no a la firme');
ok(sueloParecido('Gravas con bolos y matriz arenosa').n.includes('bolos'), 'grava con bolos');
ok(sueloParecido('Relleno antrópico heterogéneo').n.includes('Relleno'), 'relleno');
ok(sueloParecido('Caliza sana') === null, 'lo que no encaja no debe forzarse');
console.log('6 emparejado con la biblioteca: correcto');

/* 7 · lo que falta se rellena y queda señalado */
const { estratos: ep, avisos: av7 } = aEstratosDeProyecto(r2.estratos);
ok(ep.length === 3, 'deberían salir 3 estratos de proyecto');
ok(ep.every(e => e.kh > 0), 'el módulo de balasto debe quedar relleno');
ok(ep.every(e => e.dd > 0), 'la relación δ/φ′ debe quedar rellena');
ok(ep.every(e => e.__asumidos.includes('kh')), 'kh debe figurar como asumido');
ok(av7.length > 0, 'debería avisarse de los datos asumidos');
ok(ep[2].cu === 120, 'un dato que sí venía no puede sobrescribirse');
console.log('7 completado → asumidos en el primero:', ep[0].__asumidos.join(', '));

/* 8 · γsat nunca puede quedar por debajo de γ */
const { estratos: ep8 } = aEstratosDeProyecto([
  { nombre: 'Arena', e: 2, g: 20, gs: 18, phi: 32 },
]);
ok(ep8[0].gs >= ep8[0].g, 'γsat corregido por encima de γ');
ok(ep8[0].__asumidos.includes('gsat'), 'la corrección de γsat debe quedar señalada');
console.log('8 γsat', ep8[0].gs, '≥ γ', ep8[0].g, '· corregido y marcado');

/* 9 · fila al estilo de la salida de GEO5, con el nombre en inglés */
const r9 = analizarTabla([
  ['Número', 'Nombre', 'jef', 'cef', 'g', 'gsu', 'd'],
  ['[-]', '[-]', '[°]', '[kPa]', '[kN/m3]', '[kN/m3]', '[°]'],
  ['1', 'Clayey sand', '29,00', '5,00', '18,00', '10,00', '15,00'],
  ['2', 'Clay with high plasticity', '15,00', '5,00', '20,50', '10,50', '15,00'],
]);
ok(r9.estratos.length === 2, 'deberían leerse las 2 filas de GEO5');
ok(r9.estratos[0].phi === 29 && r9.estratos[0].c === 5, 'φ′ y c′ de la primera fila');
ok(r9.estratos[1].g === 20.5, 'γ de la segunda fila');
console.log('9 formato GEO5 →', r9.estratos.map(e => e.nombre).join(' · '));

/* 10 · estratigrafía ya interpretada: el comportamiento declarado manda, lo
       que viene se respeta y lo que falta se completa y se marca */
const hgeo = [
  { nombre: 'Relleno antrópico', espesor: 1.8, dr: 'gran', g: 17, gs: 19, phi: 28, c: 0, cu: null, N: 6 },
  { nombre: 'Arcilla firme gris', espesor: 6, dr: 'coh', g: 19.5, gs: 20.5, phi: 25, c: 10, cu: 120, N: 15 },
];
const { estratos: eh, avisos: ah } = aEstratosDeProyecto(normalizarDeIA(hgeo));
ok(eh.length === 2, 'deberían salir 2 estratos');
ok(eh[0].dr === 'gran' && eh[1].dr === 'coh', 'el comportamiento declarado debe respetarse');
ok(eh[0].e === 1.8 && eh[1].cu === 120, 'los valores dados no pueden alterarse');
ok(eh.every(e => e.kh > 0 && e.__asumidos.includes('kh')), 'kh se completa y queda marcado');
ok(ah.length > 0, 'debe avisarse de lo asumido');
console.log('10 .hgeo →', eh.map(e => e.n + ' ' + e.e + ' m').join(' · '),
  '· asumidos en el primero:', eh[0].__asumidos.join(', '));

/* 11 · un .hgeo con cotas en vez de espesores también vale */
const hc = normalizarDeIA([
  { nombre: 'Arena', desde: 0, hasta: 2.5, dr: 'gran', phi: 30 },
  { nombre: 'Grava', desde: 2.5, hasta: 7, dr: 'gran', phi: 38 },
]);
ok(hc[0].e === 2.5 && hc[1].e === 4.5, 'los espesores deben salir de las cotas');
console.log('11 .hgeo con cotas → espesores', hc.map(e => e.e).join(' y '), 'm');

console.log(`\n${total - fallos}/${total} comprobaciones correctas`);
process.exit(fallos ? 1 : 0);
