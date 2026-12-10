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

   Si el PDF está escaneado —o trae una capa de texto inservible,
   que pasa más de lo que parece— se pintan las páginas y se leen
   con el OCR de Windows. De ahí salen palabras con su caja, que es
   lo que el núcleo necesita para volver a montar la tabla.
   ============================================================ */
const fs = require('node:fs/promises');
const path = require('node:path');
const { pathToFileURL } = require('node:url');
const { dialog } = require('electron');
const ocr = require('./ocr.cjs');
const rasterizar = require('./rasterizar.cjs');

const TOLERANCIA_Y = 2.2;        // puntos: fragmentos a la misma altura = misma fila
const MAX_PAGINAS_OCR = 40;      // pasar de aquí es un rato largo de espera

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
    useWorkerFetch: false, isEvalSupported: false, useSystemFonts: false, verbosity: 0,
  });
  const doc = await tarea.promise;
  const paginas = doc.numPages;

  const filas = [];
  /* Para el modelo geotécnico, cada fragmento con su posición y la matriz de
     la página: con eso la interfaz rehace renglones y celdas como hace falta
     (superíndices en su sitio, hojas apaisadas, tablas de dos columnas). */
  const paginasPdf = [];
  let fragmentos = 0;
  for (let n = 1; n <= paginas; n++) {
    const pag = await doc.getPage(n);
    const tc = await pag.getTextContent();
    const vp = pag.getViewport({ scale: 1 });
    paginasPdf.push({ n, ancho: vp.width, alto: vp.height, vista: vp.transform,
      items: tc.items.filter(it => it.str && it.str.trim())
        .map(it => ({ str: it.str, transform: it.transform, width: it.width })) });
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
  return { filas, fragmentos, paginas, paginasPdf };
}

/**
 * ¿La capa de texto del PDF sirve para algo?
 *
 * No basta con contar fragmentos. Hay informes —el caso típico es un anejo
 * exportado desde un maquetador viejo— en los que el PDF trae texto pero sin
 * tabla de caracteres, y lo que se extrae son letras sin sentido. Se ve en
 * seguida mirando las vocales: un texto en español tiene cerca de la mitad de
 * vocales entre sus letras, y un churro de glifos, una de cada cinco.
 */
function textoAprovechable(filas) {
  const t = (filas || []).slice(0, 400).map(f => f.join(' ')).join(' ');
  const letras = (t.match(/[a-záéíóúüñ]/gi) || []).length;
  /* casi todo cifras: será una tabla, y de eso no hay nada que juzgar */
  if (letras < 60) return true;
  const r = (t.match(/[aeiouáéíóú]/gi) || []).length / letras;
  return r > 0.3 && r < 0.68;
}

/** Lee un PDF escaneado: pinta cada página y la pasa por el OCR. */
/* menos palabras que esto en una página es que se ha leído de lado o en blanco */
const POCAS_PALABRAS = 25;

async function reconocerPdf(ruta, aviso) {
  const idioma = await ocr.idiomaPreferido();
  let pdf = null;
  try {
    pdf = await rasterizar.abrirPdf(ruta);
    const cuantas = Math.min(pdf.paginas, MAX_PAGINAS_OCR);
    const paginas = [];
    let giradas = 0;
    for (let n = 1; n <= cuantas; n++) {
      if (aviso) aviso({ fase: 'leyendo', n, total: cuantas });
      try {
        let p = await ocr.reconocer(await pdf.pintar(n, 0), idioma);
        /* Una tabla apaisada en un informe vertical sale casi vacía: el OCR de
           Windows no adivina la orientación. Se prueba la página de lado y se
           queda la lectura con más texto. */
        if (p.palabras.length < POCAS_PALABRAS) {
          for (const giro of [90, 270]) {
            const q = await ocr.reconocer(await pdf.pintar(n, giro), idioma);
            if (q.palabras.length > Math.max(p.palabras.length * 2, POCAS_PALABRAS)) p = { ...q, giro };
          }
          if (p.giro) giradas++;
        }
        paginas.push({ pagina: n, ancho: p.ancho, alto: p.alto, idioma: p.idioma,
                       palabras: p.palabras, giro: p.giro || 0 });
      } catch (e) {
        paginas.push({ pagina: n, palabras: [], error: String(e.message || e) });
      }
    }
    return { paginas, total: pdf.paginas, idioma, leidas: cuantas, giradas };
  } finally {
    if (pdf) {
      try { await pdf.cerrar(); } catch { /* da igual */ }
      await rasterizar.limpiar(pdf.carpeta);
    }
    rasterizar.cerrar();
  }
}

/**
 * Reconoce un PDF entero por imagen. Se usa cuando el documento viene
 * escaneado y también a petición del usuario, porque hay informes con texto
 * perfecto cuya tabla de estratos es una foto pegada en medio.
 */
async function reconocer(ruta, avisar, motivo) {
  const nombre = path.basename(ruta);
  const avisos = [];
  if (!await ocr.disponible()) {
    avisos.push('Este equipo no tiene instalado ningún motor de reconocimiento óptico '
      + 'de Windows, así que no se puede leer la imagen. Copia la tabla a mano abajo, '
      + 'o instala el paquete de idioma español desde Configuración → Hora e idioma.');
    return { ok: false, nombre, ruta, ext: '.pdf', filas: [], avisos };
  }
  avisos.push((motivo || '') + 'las páginas se han leído con el reconocimiento óptico '
    + 'de Windows. Revisa los datos con el informe delante, porque el OCR se come '
    + 'alguna cifra.');
  const r = await reconocerPdf(ruta, avisar);
  if (r.leidas < r.total) {
    avisos.push(`El documento tiene ${r.total} páginas y se han reconocido las `
      + `${r.leidas} primeras. Si la tabla de estratos está más atrás, extrae esas `
      + 'páginas a un PDF aparte.');
  }
  const fallos = r.paginas.filter(p => p.error).length;
  if (fallos) avisos.push(`No se han podido leer ${fallos} páginas.`);
  if (r.giradas) avisos.push(`${r.giradas} página${r.giradas > 1 ? 's estaban' : ' estaba'} de lado (tablas apaisadas) y se ${r.giradas > 1 ? 'han leído' : 'ha leído'} girada${r.giradas > 1 ? 's' : ''}.`);
  return { ok: true, nombre, ruta, ext: '.pdf', filas: [], ocr: r.paginas,
           paginas: r.total, idiomaOcr: r.idioma, avisos };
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
      { name: 'Estudio o estratigrafía', extensions: ['pdf', 'csv', 'txt', 'tsv', 'hgeo'] },
      { name: 'Todos los archivos', extensions: ['*'] },
    ],
    properties: ['openFile'],
  });
  if (win && !win.isDestroyed()) win.webContents.focus();
  if (r.canceled || !r.filePaths.length) return null;
  const avisar = p => {
    if (win && !win.isDestroyed()) win.webContents.send('geoProgreso', p);
  };
  try { return await leer(r.filePaths[0], avisar); }
  finally { avisar(null); }
}

async function leer(ruta, avisar) {
  const nombre = path.basename(ruta);
  const ext = path.extname(ruta).toLowerCase();
  const avisos = [];

  /* Estratigrafía ya interpretada, venga de donde venga. */
  if (ext === '.hgeo') {
    try {
      const d = JSON.parse(await fs.readFile(ruta, 'utf8'));
      const estratos = Array.isArray(d) ? d : (d.estratos || []);
      if (!estratos.length) throw new Error('el archivo no trae ningún estrato');
      return { ok: true, nombre, ruta, ext, filas: [], hgeo: estratos,
               notas: String(d.notas || ''), avisos };
    } catch (e) {
      return { ok: false, nombre, ruta, ext, filas: [],
               avisos: ['No se ha podido leer la estratigrafía: ' + String(e.message || e)] };
    }
  }

  try {
    const res = ext === '.pdf' ? await filasDePdf(ruta) : await filasDeTextoPlano(ruta);

    /* Un PDF sin texto, o con una capa de texto que no dice nada, hay que
       mirarlo: se pinta y se reconoce. */
    if (ext === '.pdf') {
      const escaso = res.fragmentos < 20;
      const ilegible = !escaso && !textoAprovechable(res.filas);
      if (escaso || ilegible) {
        const motivo = escaso
          ? 'PDF escaneado: '
          : 'La capa de texto de este PDF es ilegible (le falta la tabla de caracteres '
            + 'de alguna fuente), así que ';
        const r = await reconocer(ruta, avisar, motivo);
        /* sin motor de OCR nos quedamos con lo poco que diera el texto */
        if (!r.ocr) return { ...r, ok: true, filas: res.filas, paginas: res.paginas };
        return r;
      }
    }
    return { ok: true, nombre, ruta, ext, filas: res.filas,
             paginas: res.paginas, paginasPdf: res.paginasPdf || null, avisos };

  } catch (e) {
    return { ok: false, nombre, ruta, ext, filas: [],
             avisos: ['No se ha podido leer el archivo: ' + String(e.message || e)] };
  }
}

const PLANTILLA_HGEO = `
=============================================================================
TEXTO DE UN ESTUDIO GEOTÉCNICO EXTRAÍDO POR GEOTRACK

Para interpretarlo: pide la estratigrafía y guárdala como archivo .hgeo con
esta forma exacta. Después, en GeoTrack: Terreno → Importar estudio
geotécnico… y elige el .hgeo.

{"estratos":[
  {"nombre":"Relleno antrópico","espesor":1.80,"dr":"gran",
   "g":17.0,"gs":19.0,"phi":28,"c":0,"cu":null,"N":6}
 ],
 "notas":"de qué sondeo se ha tomado, o lo que convenga advertir"}

Unidades: espesor en m · g y gs en kN/m3 · phi en grados · c y cu en kPa.
Lo que el estudio NO dé va como null: GeoTrack lo completa desde su biblioteca
de suelos y lo marca, que es mejor que inventarlo aquí.
=============================================================================

`;

/** Guarda el texto del estudio, recortado a lo que habla de suelos. */
async function exportarTexto(win, filas, nombre) {
  const { dialog } = require('electron');
  const base = String(nombre || 'estudio').replace(/\.[^.]+$/, '');
  const r = await dialog.showSaveDialog(win, {
    title: 'Guardar el texto del estudio para interpretarlo',
    defaultPath: base + '-texto.txt',
    filters: [{ name: 'Texto', extensions: ['txt'] }],
  });
  if (win && !win.isDestroyed()) win.webContents.focus();
  if (r.canceled || !r.filePath) return null;
  const texto = (filas || []).map(f => f.join('\t')).join('\n');
  await require('./archivo.cjs').escribirAtomico(r.filePath, PLANTILLA_HGEO + texto, { respaldo: false });   // GT-23
  return { ruta: r.filePath, lineas: (filas || []).length };
}

module.exports = { abrir, leer, reconocer, exportarTexto };

/* ------------------------------------------------------------
   Lo que el modelo aprende en este equipo
   ------------------------------------------------------------
   Cuando el usuario revisa una importación y la aplica, los renglones
   de los que salieron los datos que confirmó —y los que contienen los
   que tecleó él— se guardan como ejemplos. El modelo se reentrena con
   ellos al cargarse. Se guardan en la carpeta de datos del usuario:
   nunca en el proyecto, nunca fuera del equipo.
   ------------------------------------------------------------ */
const MAX_EJEMPLOS = 6000;

function rutaAprendido() {
  const { app } = require('electron');
  return path.join(app.getPath('userData'), 'geomodelo', 'ejemplos.json');
}

async function aprendido() {
  try { return JSON.parse(await fs.readFile(rutaAprendido(), 'utf8')); }
  catch { return []; }
}

async function aprender(nuevos) {
  const lista = await aprendido();
  const vistos = new Set(lista.map(e => e.clase + '|' + e.texto));
  for (const e of nuevos || []) {
    if (!e || !e.texto || !e.clase) continue;
    const k = e.clase + '|' + e.texto;
    if (vistos.has(k)) continue;
    vistos.add(k);
    lista.push({ texto: String(e.texto).slice(0, 400), celdas: (e.celdas || []).slice(0, 12),
                 previo: e.previo || null, siguiente: e.siguiente || null, pos: e.pos, clase: e.clase });
  }
  const recorte = lista.slice(-MAX_EJEMPLOS);
  await fs.mkdir(path.dirname(rutaAprendido()), { recursive: true });
  await require('./archivo.cjs').escribirAtomico(rutaAprendido(), JSON.stringify(recorte));   // GT-23
  return { total: recorte.length };
}

module.exports.aprendido = aprendido;
module.exports.aprender = aprender;
