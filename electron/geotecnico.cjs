/* ============================================================
   Lectura de un estudio geotécnico
   ------------------------------------------------------------
   Este módulo SOLO extrae: abre el archivo y devuelve sus filas
   de celdas. Interpretar qué columna es qué se hace en el núcleo
   (src/js/core/geotecnico.js), que no depende de archivos y por
   eso se puede probar.

   De un PDF se reconstruyen las filas agrupando los fragmentos de
   texto por su coordenada vertical, que es lo que permite
   recuperar una tabla y no un churro de palabras.
   ============================================================ */
const fs = require('node:fs/promises');
const path = require('node:path');
const { pathToFileURL } = require('node:url');
const { dialog } = require('electron');

const TOLERANCIA_Y = 2.2;        // puntos: fragmentos a la misma altura = misma fila

let pdfjs = null;
async function cargarPdfjs() {
  if (pdfjs) return pdfjs;
  const base = require.resolve('pdfjs-dist/legacy/build/pdf.mjs');
  pdfjs = await import(pathToFileURL(base).href);
  pdfjs.GlobalWorkerOptions.workerSrc =
    pathToFileURL(path.join(path.dirname(base), 'pdf.worker.mjs')).href;
  return pdfjs;
}

/** Filas de celdas de un PDF con texto. Devuelve [] si está escaneado. */
async function filasDePdf(ruta) {
  const lib = await cargarPdfjs();
  /* Se guarda la tarea de carga: es ella la que se destruye al terminar,
     no el documento. */
  const tarea = lib.getDocument({
    data: new Uint8Array(await fs.readFile(ruta)),
    useWorkerFetch: false, isEvalSupported: false, useSystemFonts: false,
  });
  const doc = await tarea.promise;
  const paginas = doc.numPages;

  const filas = [];
  let fragmentos = 0;
  for (let n = 1; n <= paginas; n++) {
    const pag = await doc.getPage(n);
    const tc = await pag.getTextContent();
    const porY = new Map();
    for (const it of tc.items) {
      if (!it.str || !it.str.trim()) continue;
      fragmentos++;
      const y = Math.round(it.transform[5] / TOLERANCIA_Y) * TOLERANCIA_Y;
      if (!porY.has(y)) porY.set(y, []);
      porY.get(y).push({ x: it.transform[4], s: it.str });
    }
    [...porY.entries()]
      .sort((a, b) => b[0] - a[0])
      .forEach(([, its]) => {
        const celdas = its.sort((a, b) => a.x - b.x).map(i => i.s.trim()).filter(Boolean);
        if (celdas.length) filas.push(celdas);
      });
    pag.cleanup();
  }
  await tarea.destroy();
  return { filas, fragmentos, paginas };
}

/** Filas de celdas de un CSV o de un texto plano. */
async function filasDeTextoPlano(ruta) {
  let txt = await fs.readFile(ruta, 'utf8');
  if (txt.charCodeAt(0) === 0xfeff) txt = txt.slice(1);
  const filas = txt.split(/\r?\n/).map(l => l.trim()).filter(Boolean)
    .map(l => (/\t|;|\|/.test(l) ? l.split(/\t|;|\|/)
                                 : l.split(/,(?=(?:[^"]*"[^"]*")*[^"]*$)|\s{2,}/))
      .map(c => String(c).replace(/^"|"$/g, '').trim()));
  return { filas, fragmentos: filas.length, paginas: 1, texto: txt };
}

/** Abre el diálogo, lee el archivo y devuelve sus filas sin interpretar. */
async function abrir(win) {
  const r = await dialog.showOpenDialog(win, {
    title: 'Abrir estudio geotécnico',
    filters: [
      { name: 'Estudio geotécnico', extensions: ['pdf', 'csv', 'txt', 'tsv'] },
      { name: 'Todos los archivos', extensions: ['*'] },
    ],
    properties: ['openFile'],
  });
  if (r.canceled || !r.filePaths.length) return null;
  return leer(r.filePaths[0]);
}

async function leer(ruta) {
  const nombre = path.basename(ruta);
  const ext = path.extname(ruta).toLowerCase();
  const avisos = [];
  try {
    const res = ext === '.pdf' ? await filasDePdf(ruta) : await filasDeTextoPlano(ruta);
    if (ext === '.pdf' && res.fragmentos < 20) {
      avisos.push('Este PDF casi no tiene texto: lo más probable es que esté escaneado. '
        + 'La aplicación no hace reconocimiento óptico, así que tendrás que copiar la '
        + 'tabla a mano o pedir el estudio en un formato con texto.');
    }
    return { ok: true, nombre, ruta, ext, filas: res.filas,
             paginas: res.paginas, avisos };
  } catch (e) {
    return { ok: false, nombre, ruta, ext, filas: [],
             avisos: ['No se ha podido leer el archivo: ' + String(e.message || e)] };
  }
}

module.exports = { abrir, leer };
