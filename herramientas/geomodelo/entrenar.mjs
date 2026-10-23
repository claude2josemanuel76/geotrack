/* ============================================================
   Entrena el modelo geotécnico
   ------------------------------------------------------------
     node herramientas/geomodelo/entrenar.mjs [--rapido] [--sin-validacion]

   1. Junta los renglones de los informes reales (entrenamiento/
      privado/*.doc.json, con sus etiquetas corregidas) y los de un
      corpus sintético.
   2. Valida dejando fuera cada informe real por turno: se entrena
      con todo lo demás y se mide sobre el que no ha visto. Es la
      única medida honrada de cómo leerá un informe nuevo.
   3. Entrena con todo y guarda los pesos en
      src/js/core/geomodelo/pesos.json, que es lo que viaja con la
      aplicación: números, ningún texto de ningún informe.
   ============================================================ */
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { Clasificador, CLASES, ejemplosDe } from '../../src/js/core/geomodelo/clasificador.js';
import { documentos, etiquetador, PRIVADO } from './etiquetar.mjs';
import { corpusSintetico, crearAzar } from './sintetico.mjs';

const RAIZ = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..', '..');
const DIM = 1 << 16;
const rapido = process.argv.includes('--rapido');
const validar = !process.argv.includes('--sin-validacion');
const EPOCAS = rapido ? 4 : 6;
const L2 = 1e-5;          // con menos se aprende los informes de memoria

/* el «otro» domina: se rebaja su peso y se submuestrea en los informes grandes */
const PESO = { otro: 0.35 };

function ejemplosReales(doc, az) {
  const et = etiquetador(doc);
  const todos = ejemplosDe(doc, et, DIM, PESO);
  const otro = CLASES.indexOf('otro');
  const utiles = todos.filter(e => e.y !== otro);
  const resto = todos.filter(e => e.y === otro).filter(() => az() < 0.3).slice(0, 4000);
  return [...utiles, ...resto];
}

function ejemplosSinteticos(n) {
  return corpusSintetico(n).flatMap(({ doc, etiquetas }) =>
    ejemplosDe(doc, (p, i) => etiquetas[p.n + ':' + i], DIM, PESO));
}

function medir(modelo, doc) {
  const et = etiquetador(doc);
  const conf = {};
  CLASES.forEach(a => { conf[a] = {}; CLASES.forEach(b => { conf[a][b] = 0; }); });
  for (const p of doc.paginas) {
    const R = p.renglones;
    R.forEach((r, i) => {
      const y = et(p, i, r);
      if (!y) return;
      const ctx = { previo: R[i - 1], siguiente: R[i + 1], pos: R.length > 1 ? i / (R.length - 1) : 0 };
      conf[y][modelo.clasificar(r, ctx).clase]++;
    });
  }
  return conf;
}

function resumen(conf) {
  const filas = [];
  for (const c of CLASES) {
    if (c === 'otro') continue;
    const tp = conf[c][c];
    const fn = CLASES.reduce((s, b) => s + (b !== c ? conf[c][b] : 0), 0);
    const fp = CLASES.reduce((s, a) => s + (a !== c ? conf[a][c] : 0), 0);
    if (tp + fn + fp === 0) continue;
    filas.push({ c, tp, fn, fp, p: tp / Math.max(tp + fp, 1), r: tp / Math.max(tp + fn, 1) });
  }
  return filas;
}

const t0 = Date.now();
const az = crearAzar(5);
const reales = documentos();
console.log(`informes reales: ${reales.length}`);
const porDoc = new Map(reales.map(d => [d.nombre, ejemplosReales(d, az)]));
const sint = ejemplosSinteticos(rapido ? 200 : 700);
console.log(`ejemplos: ${[...porDoc.values()].reduce((s, e) => s + e.length, 0)} reales · ${sint.length} sintéticos`);

const informe = ['# Modelo geotécnico de HINCA · informe de entrenamiento', '',
  `Fecha: ${new Date().toISOString().slice(0, 10)} · informes reales: ${reales.length} · `
  + `ejemplos sintéticos: ${sint.length} · dimensión: ${DIM} · épocas: ${EPOCAS}`, ''];

if (validar) {
  informe.push('## Validación dejando fuera cada informe', '',
    'Se entrena sin el informe y se mide sobre él. «p» es la precisión (de lo que marca, cuánto acierta) '
    + 'y «r» la exhaustividad (de lo que hay, cuánto encuentra).', '');
  const total = {};
  for (const d of reales) {
    const train = [...sint];
    for (const [n, e] of porDoc) if (n !== d.nombre) train.push(...e);
    const m = new Clasificador({ dim: DIM }).entrenar(train, { epocas: EPOCAS, l2: L2 });
    const conf = medir(m, d);
    const filas = resumen(conf);
    informe.push(`### ${d.nombre}`, '', '| clase | p | r | aciertos | falta | sobra |', '|---|---|---|---|---|---|');
    filas.forEach(f => {
      informe.push(`| ${f.c} | ${(100 * f.p).toFixed(0)} % | ${(100 * f.r).toFixed(0)} % | ${f.tp} | ${f.fn} | ${f.fp} |`);
      const t = total[f.c] || (total[f.c] = { tp: 0, fn: 0, fp: 0 });
      t.tp += f.tp; t.fn += f.fn; t.fp += f.fp;
    });
    informe.push('');
    const util = filas.filter(f => f.c.startsWith('p_') && f.c !== 'p_otro');
    console.log(`  sin ${d.nombre.slice(0, 40).padEnd(40)} parámetros: p ${(100 * util.reduce((s, f) => s + f.tp, 0) / Math.max(util.reduce((s, f) => s + f.tp + f.fp, 0), 1)).toFixed(0)} %`
      + ` · r ${(100 * util.reduce((s, f) => s + f.tp, 0) / Math.max(util.reduce((s, f) => s + f.tp + f.fn, 0), 1)).toFixed(0)} %`);
  }
  informe.push('### Conjunto', '', '| clase | p | r |', '|---|---|---|');
  for (const [c, t] of Object.entries(total)) {
    informe.push(`| ${c} | ${(100 * t.tp / Math.max(t.tp + t.fp, 1)).toFixed(0)} % | ${(100 * t.tp / Math.max(t.tp + t.fn, 1)).toFixed(0)} % |`);
  }
  informe.push('');
}

const todo = [...sint];
for (const e of porDoc.values()) todo.push(...e);
const modelo = new Clasificador({ dim: DIM }).entrenar(todo, {
  epocas: EPOCAS, l2: L2, alCambiar: (ep, l) => console.log(`  época ${ep}: pérdida ${l.toFixed(4)}`) });
const json = modelo.serializar({ entrenado: new Date().toISOString().slice(0, 10),
  informes: reales.length, ejemplos: todo.length });
/* como módulo: la interfaz lo importa igual que cualquier otro, sin leer archivos */
const destino = path.join(RAIZ, 'src', 'js', 'core', 'geomodelo', 'pesos.js');
fs.writeFileSync(destino, '/* Pesos del modelo geotécnico. Generado por herramientas/geomodelo/entrenar.mjs: no editar. */\n'
  + 'export default ' + JSON.stringify(json) + ';\n');
fs.writeFileSync(path.join(PRIVADO, 'informe-entrenamiento.md'), informe.join('\n'));
console.log(`pesos: ${destino} · ${(fs.statSync(destino).size / 1024).toFixed(0)} kB · ${((Date.now() - t0) / 1000).toFixed(0)} s`);
