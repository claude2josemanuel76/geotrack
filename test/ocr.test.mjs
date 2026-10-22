/* Pruebas de la lectura de informes escaneados: de las palabras que devuelve
   el OCR a la tabla de estratos. Ejecutar con: npm test

   Las dos muestras de test/datos son salida REAL del OCR de Windows sobre la
   misma tabla, una nítida y otra degradada como una fotocopia torcida (0,9°
   de giro, grano y poco contraste). Si algún día se cambia el agrupador de
   filas, aquí se verá enseguida si sigue leyendo el papel torcido. */
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { cargarFabrica } from './catalogos-prueba.mjs';
cargarFabrica();
import { celdasDeOcr, inclinacionDeOcr, filasDeCeldas, filasDeOcr }
  from '../src/js/core/ocrtabla.js';
import { analizarTabla } from '../src/js/core/geotecnico.js';

const DIR = path.dirname(fileURLToPath(import.meta.url));
const muestra = n => JSON.parse(fs.readFileSync(path.join(DIR, 'datos', n + '.json'), 'utf8'));

let fallos = 0, total = 0;
const ok = (cond, msg) => { total++; if (!cond) { fallos++; console.log('  FALLO:', msg); } };

console.log('HINCA Suite · lectura de informes escaneados\n');

/* 1 · cada línea del OCR es una celda, con su caja */
const nitido = muestra('ocr-nitido');
const cn = celdasDeOcr(nitido.palabras);
ok(cn.length >= 40, 'deberían salir las celdas de la tabla y hay ' + cn.length);
ok(cn.every(c => c.x2 > c.x && c.h > 0), 'toda celda tiene caja con ancho y alto');
ok(cn.some(c => /Relleno/i.test(c.t)), 'la celda del relleno antrópico debe estar entera');
console.log('1 celdas →', cn.length, 'en la hoja nítida');

/* 2 · la inclinación del papel */
const copia = muestra('ocr-fotocopia');
const pN = inclinacionDeOcr(nitido.palabras);
const pF = inclinacionDeOcr(copia.palabras);
ok(Math.abs(Math.atan(pN) * 180 / Math.PI) < 0.25, 'la hoja nítida está derecha');
ok(Math.abs(Math.atan(pF) * 180 / Math.PI - 0.9) < 0.45,
   'la fotocopia está girada 0,9° y se midieron ' + (Math.atan(pF) * 180 / Math.PI).toFixed(2) + '°');
console.log('2 inclinación → nítida', (Math.atan(pN) * 180 / Math.PI).toFixed(2) + '°',
            '· fotocopia', (Math.atan(pF) * 180 / Math.PI).toFixed(2) + '°');

/* 3 · los renglones se encadenan de izquierda a derecha, así que la tabla
      sale entera aunque no se le diga nada de la inclinación: eso es lo que
      salva el informe con la tabla pegada de foto, recto por fuera y torcido
      por dentro. */
const sinAvisar = filasDeCeldas(celdasDeOcr(copia.palabras), 0);
const avisando = filasDeCeldas(celdasDeOcr(copia.palabras), pF);
ok(sinAvisar.filter(f => f.length >= 7).length >= 5,
   'sin dar la inclinación deben salir la cabecera y los cuatro estratos: '
   + sinAvisar.filter(f => f.length >= 7).length);
ok(avisando.length === sinAvisar.length,
   'dar la inclinación no debe cambiar el resultado en una hoja torcida de una pieza');
console.log('3 filas → sin avisar del giro', sinAvisar.length, '· avisando', avisando.length);

/* 3 bis · la rejilla: una casilla por columna, vacía donde el OCR no leyó nada */
const rej = filasDeOcr(copia);
ok(rej.columnas.length === 10, 'la tabla tiene 10 columnas y se detectaron ' + rej.columnas.length);
const tab = rej.filas.filter(f => f.length === 10);
ok(tab.length === 5, 'cabecera y cuatro estratos, cuadrados: ' + tab.length);
ok(tab[1][0] === '' && tab[1][9] === '6',
   'el hueco del OCR se queda en su columna y no corre las de la derecha');
console.log('3bis rejilla →', rej.columnas.length, 'columnas ·', tab.length, 'filas cuadradas');

/* 4 · el intérprete de siempre, sobre lo reconstruido */
const ESPERADO = [
  { n: /relleno/i, e: 1.8, g: 17.5, gs: 19.0, N: 6 },
  { n: /arena/i,   e: 3.6, g: 19.0, gs: 20.5, N: 21 },
  { n: /arcilla/i, e: 3.8, g: 20.0, gs: 21.0, c: 15, cu: 95 },
  { n: /grava/i,   e: 5.8, g: 21.0, gs: 22.5, N: 45 },
];
const cerca = (a, b) => a !== null && a !== undefined && Math.abs(a - b) < 0.051;

/* los espesores salen de restar cotas: tienen que venir limpios, no 3,799999… */
const esp = filasDeOcr(nitido);
const espe = analizarTabla(esp.filas).estratos.map(e => e.e);
ok(espe.every(x => Math.abs(x * 1000 - Math.round(x * 1000)) < 1e-6),
   'los espesores no deben traer cola decimal: ' + espe.join(' · '));

for (const [nombre, dato] of [['nítida', nitido], ['fotocopia', copia]]) {
  const { filas, grados } = filasDeOcr(dato);
  const r = analizarTabla(filas);
  ok(r.estratos.length === 4,
     nombre + ': deberían leerse 4 estratos y se leyeron ' + r.estratos.length);
  ESPERADO.forEach((q, i) => {
    const e = r.estratos[i] || {};
    ok(q.n.test(String(e.nombre || '')), nombre + ': nombre del estrato ' + (i + 1));
    ok(cerca(e.e, q.e), nombre + ': espesor del ' + (i + 1) + ' (' + e.e + ' ≠ ' + q.e + ')');
    ok(cerca(e.g, q.g), nombre + ': γ del ' + (i + 1) + ' (' + e.g + ' ≠ ' + q.g + ')');
    ok(cerca(e.gs, q.gs), nombre + ': γsat del ' + (i + 1) + ' (' + e.gs + ' ≠ ' + q.gs + ')');
    if (q.c !== undefined) ok(cerca(e.c, q.c), nombre + ': c′ del ' + (i + 1));
    if (q.cu !== undefined) ok(cerca(e.cu, q.cu), nombre + ': cu del ' + (i + 1));
    if (q.N !== undefined) ok(cerca(e.N, q.N), nombre + ': N SPT del ' + (i + 1));
  });
  console.log('4 ' + nombre + ' (' + grados.toFixed(2) + '°) →',
    r.estratos.map(e => String(e.nombre).split(' ')[0] + ' ' + e.e + ' m').join(' · '));
}

/* 5 · las unidades mandan sobre el símbolo que haya leído el OCR */
const porUnidades = cab => analizarTabla([cab, ['1', 'Arena', '2,00', '19,0', '20,5', '30', '0']]);
const u1 = porUnidades(['Nº', 'Litología', 'Espesor (m)', 'Y (kN/m3)', 'Ysat (kN/m3)',
                        'e (°)', 'c (kPa)']);
ok(u1.estratos.length === 1 && u1.estratos[0].g === 19 && u1.estratos[0].gs === 20.5,
   'γ y γsat leídos como «Y» deben reconocerse por kN/m³');
ok(u1.estratos[0].phi === 30, 'φ′ leído como «e» debe reconocerse por los grados');
ok(u1.estratos[0].c === 0, 'c′ debe reconocerse por los kPa');
const u2 = porUnidades(['Nº', 'Litología', 'Espesor (m)', '7 (kN/m3)', '7sat (kN/m3)',
                        "o' (°)", 'cu (kPa)']);
ok(u2.estratos[0].g === 19 && u2.estratos[0].gs === 20.5 && u2.estratos[0].phi === 30,
   'las variantes «7» y «o′» también');
ok(u2.estratos[0].cu === 0, 'cu se distingue de c′ por la «u»');
console.log('5 unidades → γ, γsat, φ′ y c′ reconocidos pese al símbolo roto');

/* 6 · y no se reconoce de más: una columna con unidades que no es de suelos */
const u3 = analizarTabla([
  ['Nº', 'Litología', 'Espesor (m)', 'Tensión admisible (kPa)', 'φ (°)'],
  ['1', 'Arena', '2,00', '200', '30'],
]);
ok(u3.estratos.length === 1 && u3.estratos[0].c === null,
   'una tensión admisible en kPa no debe colarse como cohesión');
console.log('6 prudencia → la tensión admisible no se toma por cohesión');

/* 7 · entradas vacías o raras no rompen nada */
ok(filasDeOcr({}).filas.length === 0, 'sin palabras no hay filas');
ok(inclinacionDeOcr([]) === 0, 'sin palabras no hay inclinación');
ok(filasDeCeldas([], 0).length === 0, 'sin celdas no hay filas');
ok(celdasDeOcr([{ t: '  ', x: 0, y: 0, w: 1, h: 1, l: 0 }]).length === 0,
   'las palabras en blanco se descartan');
console.log('7 entradas vacías → sin sobresaltos');


/* 8 · el caso peor: informe escrito a ordenador, recto, con la tabla pegada
      DE FOTO y torcida en medio. Una inclinación única para toda la página
      no arregla esto; encadenar los renglones, sí. */
const mixto = muestra('ocr-mixto');
const rm = filasDeOcr(mixto);
ok(Math.abs(rm.grados) < 0.4, 'la página en conjunto está recta: ' + rm.grados.toFixed(2) + '°');
const am = analizarTabla(rm.filas);
ok(am.estratos.length === 4,
   'deben salir los 4 estratos de la tabla pegada y salieron ' + am.estratos.length);
ok(am.estratos.map(e => e.phi).join() === '26,32,24,38',
   'φ′ de los cuatro: ' + am.estratos.map(e => e.phi).join(' · '));
ok(am.estratos.map(e => e.e).join() === '1.8,3.6,3.8,5.8',
   'espesores: ' + am.estratos.map(e => e.e).join(' · '));
ok(rm.filas.some(f => f.length === 1 && /sondeos a rotación/.test(f[0])),
   'el texto corrido del informe debe quedarse de una pieza');
console.log('8 informe con la tabla de foto →',
  am.estratos.map(e => String(e.nombre).split(' ')[0] + ' φ′ ' + e.phi).join(' · '));

/* 9 · la suposición de φ′ tiene límites: solo una huérfana, en su sitio y
      con valores de ángulo. Fuera de ahí, se avisa y no se toca nada. */
const sinRotulo = (cab, fila, fila2) => analizarTabla([cab, fila, fila2]);
const h1 = sinRotulo(['Nº', 'Litología', 'Espesor (m)', 'γ', 'γsat', '', "c' (kPa)", 'cu (kPa)'],
                     ['1', 'Arena', '2,00', '19,0', '20,5', '34', '0', '0'],
                     ['2', 'Grava', '3,00', '21,0', '22,5', '38', '0', '0']);
ok(h1.estratos[0].phi === 34, 'la huérfana entre γsat y c′ con 34 se toma como φ′');
const h2 = sinRotulo(['Nº', 'Litología', 'Espesor (m)', 'γ', 'γsat', "c' (kPa)", 'cu (kPa)', ''],
                     ['1', 'Arena', '2,00', '19,0', '20,5', '0', '0', '34'],
                     ['2', 'Grava', '3,00', '21,0', '22,5', '0', '0', '38']);
ok(h2.estratos[0].phi === null, 'detrás de las cohesiones ya no se supone nada');
const h3 = sinRotulo(['Nº', 'Litología', 'Espesor (m)', 'γ', 'γsat', '', "c' (kPa)"],
                     ['1', 'Arena', '2,00', '19,0', '20,5', '180', '0'],
                     ['2', 'Grava', '3,00', '21,0', '22,5', '240', '0']);
ok(h3.estratos[0].phi === null, '180 no es un ángulo de rozamiento');
ok(h3.avisos.some(a => /rótulo no se ha/.test(a)), 'pero se avisa de la columna');
console.log('9 suposición de φ′ → solo donde y cuando tiene sentido');
console.log(`\n${total - fallos}/${total} comprobaciones correctas`);
process.exit(fallos ? 1 : 0);
