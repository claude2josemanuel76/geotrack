/* Pruebas del modelo geotécnico propio. Ejecutar con: npm test

   Todo lo que hay aquí es sintético: imita la forma de los informes de
   verdad (fichas por unidad con la tabla en vertical, listas con viñetas,
   bloque de parámetros recomendados, columnas de sondeo dibujadas) sin
   llevar datos de ningún cliente. La medida sobre informes reales está en
   herramientas/geomodelo/evaluar.mjs, que necesita los estudios en local. */
import { cargarFabrica } from './catalogos-prueba.mjs';
cargarFabrica();
import { paginaDeFragmentos, fusionarFilasPartidas, fragmentosDePdfjs } from '../src/js/core/geomodelo/documento.js';
import { leerValor, numerosDe, profundidadesDe } from '../src/js/core/geomodelo/valores.js';
import { columnaDibujada, tramosEscritos, claveUnidad, columnasDelDocumento } from '../src/js/core/geomodelo/columnas.js';
import { Clasificador, CLASES } from '../src/js/core/geomodelo/clasificador.js';
import { rasgosDe, indices } from '../src/js/core/geomodelo/rasgos.js';
import { cargarModelo } from '../src/js/core/geomodelo/modelo.js';
import { interpretarDocumento } from '../src/js/core/geomodelo/interprete.js';
import { documentoDeOrigen, ejemplosDeConfirmacion } from '../src/js/core/geomodelo/importacion.js';

let fallos = 0, total = 0;
const ok = (cond, msg) => { total++; if (!cond) { fallos++; console.log('  FALLO:', msg); } };
const cerca = (a, b, t = 0.06) => a !== null && a !== undefined && Math.abs(a - b) <= t;

console.log('HINCA Suite · modelo geotécnico propio\n');

/* ---- utilidades para fabricar páginas ---- */
let yy = 0;
const R = (...celdas) => {
  yy += 20;
  const cs = celdas.map((t, i) => ({ t: String(t), x: i * 260, x2: i * 260 + 200 }));
  return { y: yy, h: 12, celdas: cs, texto: cs.map(c => c.t).join(' | ') };
};
const pagina = (n, ...renglones) => ({ n, ancho: 600, alto: 840, renglones });

/* 1 · la página: el exponente de «t/m³» va con su renglón, no suelto */
const pag = paginaDeFragmentos([
  { t: 'Densidad aparente (t/m', x: 50, x2: 200, y: 300, h: 10 },
  { t: '3', x: 201, x2: 205, y: 296, h: 6 },
  { t: ')', x: 206, x2: 209, y: 300, h: 10 },
  { t: '1,80 – 2,00', x: 400, x2: 470, y: 300, h: 10 },
  { t: 'Ángulo de fricción', x: 50, x2: 160, y: 320, h: 10 },
  { t: '24 – 27º', x: 400, x2: 450, y: 320, h: 10 },
], { n: 1, ancho: 600 });
ok(pag.renglones.length === 2, 'dos renglones, no tres: ' + pag.renglones.length);
ok(pag.renglones[0].texto === 'Densidad aparente (t/m3) | 1,80 – 2,00', 'el exponente pegado: ' + pag.renglones[0].texto);
ok(pag.renglones[0].celdas.length === 2, 'etiqueta y valor en dos celdas');
/* filas partidas: etiqueta a la izquierda y valor a la derecha a alturas algo distintas */
const partidas = fusionarFilasPartidas([
  { y: 100, h: 20, celdas: [{ t: '61.8', x: 500, x2: 540 }], texto: '61.8' },
  { y: 112, h: 20, celdas: [{ t: '% Gravas', x: 40, x2: 140 }], texto: '% Gravas' },
  { y: 172, h: 20, celdas: [{ t: '1.50 Kg/cm2', x: 480, x2: 560 }], texto: '1.50 Kg/cm2' },
  { y: 160, h: 20, celdas: [{ t: 'Cohesión estimada', x: 40, x2: 200 }], texto: 'Cohesión estimada' },
], 600);
ok(partidas.length === 2 && partidas[0].texto === '% Gravas | 61.8', 'la fila partida se junta: ' + partidas.map(r => r.texto).join(' / '));
/* una hoja apaisada: los fragmentos van girados respecto al papel pero no a la página */
const ap = fragmentosDePdfjs([{ str: 'NIVEL I', transform: [0, 10, -10, 0, 100, 50], width: 40 }], [0, 1, 1, 0, 0, 0]);
ok(ap.length === 1, 'en una página girada el texto no se descarta');
console.log('1 página → exponentes pegados, filas partidas juntadas, hojas apaisadas leídas');

/* 2 · valores: unidades, rangos y el criterio del lado de la seguridad */
ok(cerca(leerValor('g', '1,80 – 2,00', 'Densidad aparente (t/m3)').v, 18.63), 'γ: t/m³ y valor central del rango');
ok(cerca(leerValor('g', '2,10-2,20 gr/cm3').v, 21.08), 'γ en g/cm³');
ok(leerValor('phi', '24 – 27º').v === 24, 'φ′: el inferior del rango');
ok(leerValor('c', '≤ 0,00 Kp/cm2: Se considera granular.').v === 0, 'c′ = 0 aunque lo diga con «≤»');
ok(cerca(leerValor('cu', '1,00-2,00 kg/cm2').v, 98.07), 'cu: kp/cm² a kPa, el inferior');
ok(cerca(leerValor('c', 'cu = 10 T/m2').v, 98.07), 't/m² a kPa');
ok(leerValor('c', 'Canales de arenas: 0 | Niveles de arcillas: 0,30 – 0,80', 'Cohesión (Kp/cm2)').v === 0,
   'unidad mixta: manda el material más débil');
ok(leerValor('N', 'Entre 9 y 52 | Valor medio: 21').v === 21, 'N: el valor medio si el informe lo da');
ok(leerValor('N', '7, 14 y 16').v === 7, 'N: el menor de una lista');
ok(leerValor('N', 'Rechazo (7 ocasiones)').v === 50, 'N: rechazo vale 50, el «7» es una cuenta');
ok(leerValor('N', 'golpeo corregido para una energía del 60%') === null, 'un tanto por ciento no es un golpeo');
ok(leerValor('g', '--') === null, '«--» no es un dato');
ok(leerValor('c', 'o -0.5', 'Cohesión (Kp/cm2)').v === 0, 'la «o» del OCR es un cero');
ok(numerosDe('K30 = 3,00 kg/cm3').nums.length === 1, 'el «30» del K30 no es un número del valor');
ok(JSON.stringify(profundidadesDe('entre 7,30 (S-2) y 7,70 m (S-1)')) === '[[7.3,7.7]]', 'cotas con el sondeo entre paréntesis');
console.log('2 valores → unidades, rangos, valor medio, rechazo y OCR');

/* 3 · claves de unidad */
ok(claveUnidad('NIVEL GEOTÉCNICO 3 (UG-III)') === '3', 'UG-III → 3');
ok(claveUnidad('Nivel geotécnico Ia, limos') === '1a', 'Ia → 1a');
ok(claveUnidad('Formación M 2-1') === 'M2-1', 'formación M2-1');
ok(claveUnidad('M1 | SM | 680') === null, '«M1» suelto es una muestra, no una unidad');
ok(claveUnidad('Ev1 (MN/m2)') === null, '«MN/m2» es una unidad de medida');
console.log('3 claves → UG, subniveles y formaciones; muestras y unidades de medida, no');

/* 4 · columnas de sondeo dibujadas: la etiqueta, en el centro de su tramo */
yy = 0;
const log = pagina(42,
  R('COLUMNA LITO-GEOTÉCNICA DEL SONDEO'), R('Designación: | S-1'),
  { y: 249, h: 10, celdas: [{ t: 'Tierra vegetal', x: 255, x2: 330 }, { t: 'UG-I', x: 349, x2: 370 }], texto: 'Tierra vegetal | UG-I' },
  { y: 255, h: 10, celdas: [{ t: '0,30', x: 158, x2: 175 }], texto: '0,30' },
  { y: 407, h: 10, celdas: [{ t: '3,00', x: 158, x2: 175 }], texto: '3,00' },
  { y: 463, h: 10, celdas: [{ t: '4,00', x: 158, x2: 175 }], texto: '4,00' },
  { y: 474, h: 10, celdas: [{ t: 'UG-III', x: 347, x2: 372 }], texto: 'UG-III' },
  { y: 530, h: 10, celdas: [{ t: '1,31', x: 396, x2: 410 }], texto: '1,31' },
  { y: 594, h: 10, celdas: [{ t: '6,30', x: 158, x2: 175 }], texto: '6,30' },
  { y: 644, h: 10, celdas: [{ t: '7,20', x: 158, x2: 175 }], texto: '7,20' },
  { y: 689, h: 10, celdas: [{ t: '8,00', x: 158, x2: 175 }], texto: '8,00' },
  { y: 706, h: 10, celdas: [{ t: 'FIN DE SONDEO', x: 249, x2: 330 }], texto: 'FIN DE SONDEO' });
const col = columnaDibujada(log);
ok(col && col.nombre === 'S-1', 'nombre del sondeo');
ok(col && col.tramos.length === 2 && col.tramos[0].unidad === '1' && cerca(col.tramos[0].hasta, 0.3)
   && col.tramos[1].unidad === '3' && cerca(col.tramos[1].desde, 0.3) && cerca(col.tramos[1].hasta, 8),
   'UG-I 0–0,30 y UG-III 0,30–8,00 (celda fusionada): ' + JSON.stringify(col && col.tramos.map(t => [t.unidad, t.desde, t.hasta])));
/* la escala de profundidad no son contactos */
yy = 0;
const conEscala = pagina(1, R('COLUMNA ESTRATIGRÁFICA DE LA CALICATA'), R('Designación: | C-2'),
  ...[0.2, 0.4, 0.6, 0.8, 1.0, 1.2, 1.4].map((d, i) => ({ y: 100 + 50 * d * 5, h: 10, celdas: [{ t: d.toFixed(2), x: 80, x2: 95 }], texto: d.toFixed(2) })),
  { y: 150, h: 10, celdas: [{ t: 'UG-I', x: 349, x2: 370 }], texto: 'UG-I' },
  { y: 300, h: 10, celdas: [{ t: '0,80', x: 158, x2: 175 }], texto: '0,80' },
  { y: 350, h: 10, celdas: [{ t: 'UG-II', x: 349, x2: 370 }], texto: 'UG-II' },
  { y: 500, h: 10, celdas: [{ t: '1,60', x: 158, x2: 175 }], texto: '1,60' });
const ce = columnaDibujada(conEscala);
ok(ce && cerca(ce.tramos[0].hasta, 0.8), 'la escala 0.20 · 0.40… no se toma por contactos: ' + JSON.stringify(ce && ce.tramos.map(t => [t.unidad, t.desde, t.hasta])));
/* tramos escritos y tablas de calicatas */
yy = 0;
const esc = pagina(41, R('SONDEO Nº | OBRA'), R('Profundidad total | 15,00 m.'),
  R('0', 'De 0,00 a 0,60 m. Cubierta Vegetal.'), R('De 0,60 a 2,10 m. Arenas limosas ocres.'),
  R('De 2,10 a 5,40 m. Gravas cuarcíticas.'), R('A partir de 5,40 m. de profundidad aparece un nivel de limos'));
const te = tramosEscritos(esc, true);
ok(te.length === 4 && te[3].desde === 5.4, 'cuatro tramos, el último «a partir de»: ' + te.map(t => t.desde + '–' + t.hasta).join(' · '));
yy = 0;
const catas = pagina(17, R('Cata 1', 'NIVEL', 'Litología'), R('0,00-0,70 m', 'NG 0', 'Tierra vegetal'),
  R('0,70-2,50 m', 'NG Ia', 'Arcillas limosas'), R('Cata 2', 'NIVEL', 'Litología'), R('0,00-1,60 m', 'NG II', 'Arcillas rojas'));
const cc = columnasDelDocumento({ paginas: [catas] });
ok(cc.length === 2 && cc[0].nombre === 'Cata 1' && cc[0].tramos[1].unidad === '1a', 'una columna por calicata: ' + cc.map(c => c.nombre).join(', '));
console.log('4 columnas → celdas fusionadas, escalas descartadas, tramos escritos, tablas de calicatas');

/* 5 · el clasificador: aprende, y se guarda y se carga igual */
const m0 = new Clasificador({ dim: 1 << 12 });
const ej = [['Densidad aparente (t/m3) | 1,80', 'p_g'], ['Ángulo de fricción | 26º', 'p_phi'],
            ['NIVEL GEOTÉCNICO 2 (UG-II)', 'unidad'], ['Página 12 de 35', 'otro']].map(([t, c]) => ({
  idx: Int32Array.from(indices(rasgosDe({ texto: t, celdas: t.split(' | ').map(x => ({ t: x })) }), 1 << 12)),
  y: CLASES.indexOf(c) }));
m0.entrenar([...ej, ...ej, ...ej], { epocas: 20 });
const m1 = Clasificador.cargar(m0.serializar());
ok(m1.clasificar({ texto: 'Densidad aparente (t/m3) | 1,80', celdas: [{ t: 'Densidad aparente (t/m3)' }, { t: '1,80' }] }, {}).clase === 'p_g',
   'tras guardarlo y cargarlo sigue reconociendo la densidad');
const base = cargarModelo();
ok(base.clasificar({ texto: 'Golpeos NDPSH | Entre 7 y 8', celdas: [{ t: 'Golpeos NDPSH' }, { t: 'Entre 7 y 8' }] }, {}).clase !== 'p_N',
   'el modelo que viaja con la aplicación no toma el N20 del DPSH por el N del SPT');
console.log('5 clasificador → aprende, se guarda y no confunde DPSH con SPT');

/* 6 · un informe entero, de punta a punta */
yy = 0;
const informe = { nombre: 'sintético', paginas: [
  pagina(10, R('7.2.- GEOTECNIA'), R('Se distinguen tres niveles geotécnicos.')),
  pagina(11, R('NIVEL GEOTÉCNICO 1 (UG-I)'),
    R('Está formado por RELLENOS ANTRÓPICOS de color marrón. Presentan un contacto basal a una profundidad de 1,20 m.'),
    R('Los parámetros característicos de esta Unidad Geotécnica son:'), R('Descripción', 'Valores'),
    R('Densidad aparente del terreno (t/m3)', '1,60 – 1,80'), R('Ángulo de fricción ( φ ) estimado', '22 – 28º'),
    R('Cohesión estimada (Kp/cm2)', '0'), R('Página 11 de 30')),
  pagina(12, R('NIVEL GEOTÉCNICO 2 (UG-II)'),
    R('Está formado por ARCILLAS LIMOSAS de color rojizo, con su muro a 4,50 m de profundidad.'),
    R('Los parámetros característicos de esta Unidad Geotécnica son:'), R('Descripción', 'Valores'),
    R('Densidad aparente del terreno (t/m3)', '1,95 – 2,05'), R('Golpeos NSPT', '12 y 18'),
    R('Ángulo de fricción ( φ ) estimado', '20 – 26º'), R('Cohesión estimada (Kp/cm2)', '0,20 – 0,40'),
    R('Resistencia a compresión simple (Kp/cm2)', '1,50')),
  pagina(13, R('NIVEL GEOTÉCNICO 3 (UG-III)'),
    R('Está formado por GRAVAS ARENOSAS densas, que se extienden hasta el final de los reconocimientos.'),
    R('Densidad aparente del terreno (t/m3)', '2,10'), R('Ángulo de fricción ( φ ) estimado', '34 – 38º'),
    R('Cohesión estimada (Kp/cm2)', '0')),
  pagina(14, R('7.2.2.- Nivel freático'),
    R('El nivel freático se midió estabilizado a una profundidad de 3,20 m en el sondeo S-1.')),
  pagina(15, R('8.- RECOMENDACIONES'),
    R('Para el dimensionamiento de las contenciones provisionales se recomienda emplear los siguientes parámetros:'),
    R('NIVEL I: Rellenos antrópicos'), R('Densidad ( γ ) = 1,70 t/m3'), R('Cohesión (c) = 0 t/m2'),
    R('Angulo de rozamiento interno ( φ ) = 25º')),
] };
const res = interpretarDocumento(informe, base);
const u = k => res.estratos.find(e => e.unidad === k) || {};
ok(res.estratos.length === 3, 'tres estratos y salen ' + res.estratos.length);
ok(cerca(u('1').hasta, 1.2) && cerca(u('2').hasta, 4.5), 'profundidades del texto: '
   + res.estratos.map(e => e.unidad + ' ' + e.desde + '–' + e.hasta).join(' · '));
ok(cerca(u('1').g, 16.67) && u('1').phi === 25, 'el nivel I toma lo RECOMENDADO para contenciones (γ 1,70 t/m³, φ 25º): γ '
   + u('1').g + ' φ ' + u('1').phi);
ok(u('1').fuentes.phi && u('1').fuentes.phi.recomendado, 'y lo marca como recomendado');
ok(cerca(u('2').g, 19.61) && u('2').phi === 20 && cerca(u('2').c, 19.61) && u('2').N === 12, 'el nivel II, de su ficha');
ok(cerca(u('2').cu, 74, 1), 'cu = qu/2 de la compresión simple: ' + u('2').cu);
ok(u('2').dr === 'coh' && u('3').dr === 'gran', 'comportamiento por el nombre');
ok(u('3').phi === 34 && cerca(u('3').g, 20.59), 'el nivel III: φ 34 y γ 2,10 t/m³');
ok(res.freatico && cerca(res.freatico.v, 3.2), 'nivel freático a 3,20 m: ' + (res.freatico && res.freatico.v));
ok(u('2').fuentes.g && u('2').fuentes.g.pagina === 12, 'cada dato sabe de qué página sale');
console.log('6 informe → ' + res.estratos.map(e => `${e.unidad} ${e.desde}–${e.hasta ?? '…'} m φ${e.phi}`).join(' · '));

/* 7 · de la lectura a la pantalla y al aprendizaje */
const origenPdf = { nombre: 'x.pdf', paginasPdf: [{ n: 1, ancho: 600, alto: 800, vista: [1, 0, 0, -1, 0, 800],
  items: [{ str: 'Densidad aparente (t/m3)', transform: [10, 0, 0, 10, 50, 700], width: 140 },
          { str: '1,80', transform: [10, 0, 0, 10, 400, 700], width: 25 }] }] };
const d = documentoDeOrigen(origenPdf);
ok(d && d.paginas[0].renglones[0].texto === 'Densidad aparente (t/m3) | 1,80', 'el documento sale de la capa de texto: '
   + (d && d.paginas[0].renglones[0] && d.paginas[0].renglones[0].texto));
const prop = [{ __leido: { g: 17.65 }, __fuentes: { g: { pagina: 1, texto: 'Densidad aparente (t/m3) | 1,80' } } }];
const ejs = ejemplosDeConfirmacion(d, prop, [{ g: 17.65 }]);
ok(ejs.length === 1 && ejs[0].clase === 'p_g', 'lo confirmado se convierte en un ejemplo de densidad');
ok(ejemplosDeConfirmacion(d, prop, [{ g: 19 }]).length === 0, 'lo que el usuario cambia no enseña nada');
const conAprendido = cargarModelo([{ texto: 'Peso volumétrico natural | 1,90', celdas: [{ t: 'Peso volumétrico natural' }, { t: '1,90' }], clase: 'p_g' }]);
ok(conAprendido.clasificar({ texto: 'Peso volumétrico natural | 1,90', celdas: [{ t: 'Peso volumétrico natural' }, { t: '1,90' }] }, {}).clase === 'p_g',
   'con un ejemplo del usuario, el modelo aprende una forma nueva de decir la densidad');
console.log('7 importación → documento desde el PDF, ejemplos de lo confirmado, aprendizaje local');

console.log(`\n${total - fallos}/${total} comprobaciones correctas`);
process.exit(fallos ? 1 : 0);
