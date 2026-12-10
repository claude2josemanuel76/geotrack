/* 3.13.6 · Nota de cálculo: logo de la obra en la cabecera (solo imágenes incrustadas
   válidas), apoyos del foso con sus niveles, perspectiva antes de la sección y alcance. */
import { cargarFabrica } from './catalogos-prueba.mjs';
cargarFabrica();
import * as P from '../src/js/core/proyecto.js';
import { calcularFoso } from '../src/js/core/foso.js';
import { hoja, generarInforme } from '../src/js/ui/informe.js';

let total = 0, fallos = 0;
const ok = (c, msg) => { total++; if (!c) { fallos++; console.log('  FALLO:', msg); } };
const m = P.modeloPorDefecto();
ok(!hoja(m, 'x').includes('hoja-logo'), 'sin logo no hay imagen en la cabecera');
m.obra.logo = 'data:image/png;base64,iVBORw0KGgo=';
ok(hoja(m, 'x').includes('<img class="hoja-logo" src="data:image/png;base64,iVBORw0KGgo="'), 'el logo va en la cabecera');
m.obra.logo = 'data:image/svg+xml;base64,PHN2Zz4=';
ok(!hoja(m, 'x').includes('hoja-logo'), 'un SVG sin rasterizar no entra');
m.obra.logo = 'javascript:alert(1)" onerror="x';
ok(!hoja(m, 'x').includes('hoja-logo'), 'algo que no es una imagen incrustada no entra');

const mf = P.modeloPorDefecto(); mf.tipo = 'foso'; mf.geom.H = 5;
mf.foso = { ...mf.foso, B: 6, L: 8, arriostramiento: 'codales', nB: 1, nL: 1 };
const F = calcularFoso(mf);
const html = generarInforme(F.pared, mf, '3.13.6', F);
ok(!html.includes('Sin apoyos'), 'el foso no sale «sin apoyos»');
ok(/Viga de reparto en anillo con codales \(1 cruzando B, 1 cruzando L\)/.test(html), 'apoyos del foso: anillo con codales');
ok(html.indexOf('Perspectiva del foso') > 0 && html.indexOf('Perspectiva del foso') < html.indexOf('<h3>Sección transversal'), 'perspectiva antes de la sección');
ok(html.includes('<div class="junto">'), 'perspectiva y sección juntas');
ok(html.includes('Se comprueban la pared, los codales, las vigas de reparto y los anclajes'), 'alcance: lo que se comprueba');
ok(!/No se comprueban el dimensionamiento estructural de codales/.test(html), 'alcance: ya no dice que no se comprueban los codales');
console.log(`\n${total - fallos}/${total} comprobaciones correctas`);
if (fallos) process.exit(1);
