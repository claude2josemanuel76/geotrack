/* ============================================================
   Páginas de un PDF a imagen
   ------------------------------------------------------------
   Para reconocer un estudio escaneado hay que mirar la página, y
   para mirarla hay que pintarla. Se pinta con el mismo pdf.js que
   la aplicación ya lleva, en una ventana oculta —pdf.js necesita un
   lienzo, y en el proceso principal no hay ninguno—, y se guarda en
   PNG en la carpeta temporal del sistema.

   El tamaño se elige por el ancho en píxeles, no por un factor de
   escala: una A4 a 2.600 px ronda los 310 ppp, que es lo que hace
   falta para que una tabla apretada —y más si en el informe iba
   pegada como una foto pequeña— llegue legible al OCR.
   ============================================================ */
const { BrowserWindow, app } = require('electron');
const path = require('node:path');
const fs = require('node:fs/promises');
const os = require('node:os');
const crypto = require('node:crypto');
const { pathToFileURL } = require('node:url');

const ANCHO_OBJETIVO = 2600;

let ventana = null;

function urlDeArchivo(ruta) {
  return pathToFileURL(ruta).href;
}

/* Dentro del paquete, pdf.js va desempaquetado al lado del asar. La ventana
   oculta carga por file://, y esa ruta hay que dársela ya resuelta. */
function fuera(ruta) {
  if (!ruta.includes('app.asar')) return ruta;
  const suelta = ruta.replace('app.asar', 'app.asar.unpacked');
  try { require('node:fs').accessSync(suelta); return suelta; } catch { return ruta; }
}

async function arrancar() {
  if (ventana && !ventana.isDestroyed()) return ventana;
  const base = fuera(require.resolve('pdfjs-dist/legacy/build/pdf.mjs'));
  const libreria = urlDeArchivo(base);
  const trabajador = urlDeArchivo(path.join(path.dirname(base), 'pdf.worker.mjs'));
  /* pdf.js 6 decodifica con WebAssembly las imágenes JBIG2, JPEG 2000 y las de
     fax CCITT, que son justo las de los escáneres de oficina. Si no se le dice
     dónde están esos módulos, pinta la página en blanco sin dar error. */
  const raiz = path.join(path.dirname(base), '..', '..');
  const carpetaUrl = d => urlDeArchivo(path.join(raiz, d)) + '/';
  const opciones = { useSystemFonts: true, wasmUrl: carpetaUrl('wasm'), iccUrl: carpetaUrl('iccs'),
                     standardFontDataUrl: carpetaUrl('standard_fonts'),
                     cMapUrl: carpetaUrl('cmaps'), cMapPacked: true };

  const html = `<!doctype html><html><head><meta charset="utf-8">
<style>html,body{margin:0;background:#fff}</style></head><body>
<canvas id="c"></canvas>
<script type="module">
const pdfjs = await import(${JSON.stringify(libreria)});
pdfjs.GlobalWorkerOptions.workerSrc = ${JSON.stringify(trabajador)};
let doc = null, tarea = null;
window.__abrir = async url => {
  const r = await fetch(url);
  const buf = new Uint8Array(await r.arrayBuffer());
  tarea = pdfjs.getDocument({ data: buf, ...${JSON.stringify(opciones)} });
  doc = await tarea.promise;
  return doc.numPages;
};
window.__pintar = async (n, ancho, giro) => {
  const pag = await doc.getPage(n);
  const rot = (pag.rotate + (giro || 0)) % 360;
  const base = pag.getViewport({ scale: 1, rotation: rot });
  const escala = Math.min(4, Math.max(1, ancho / base.width));
  const vp = pag.getViewport({ scale: escala, rotation: rot });
  const c = document.getElementById('c');
  c.width = Math.round(vp.width); c.height = Math.round(vp.height);
  const ctx = c.getContext('2d');
  ctx.fillStyle = '#fff'; ctx.fillRect(0, 0, c.width, c.height);
  await pag.render({ canvasContext: ctx, viewport: vp }).promise;
  pag.cleanup();
  return c.toDataURL('image/png');
};
/* se destruye la tarea de carga, no el documento: el documento no lo sabe hacer */
window.__cerrar = async () => { if (tarea) { await tarea.destroy(); tarea = doc = null; } return true; };
window.__listo = true;
</script></body></html>`;

  const tmp = path.join(os.tmpdir(), 'hinca-rasterizar-' + process.pid + '.html');
  await fs.writeFile(tmp, html, 'utf8');
  ventana = new BrowserWindow({
    width: 900, height: 700, show: false,
    webPreferences: { nodeIntegration: false, contextIsolation: false,
                      webSecurity: false, sandbox: false },
  });
  await ventana.loadFile(tmp);
  const js = s => ventana.webContents.executeJavaScript(s);
  for (let i = 0; i < 80 && !(await js('!!window.__listo')); i++) {
    await new Promise(r => setTimeout(r, 120));
  }
  if (!(await js('!!window.__listo'))) throw new Error('no ha arrancado el lector de PDF');
  return ventana;
}

/** Cierra la ventana oculta. Conviene al terminar: ocupa memoria. */
function cerrar() {
  if (ventana && !ventana.isDestroyed()) ventana.destroy();
  ventana = null;
}

/**
 * Pinta las páginas de un PDF y devuelve las rutas de los PNG.
 * @param {string} ruta
 * @param {{maximo?: number, ancho?: number, alCambiar?: (hecha:number, total:number)=>void}} op
 * @returns {Promise<{paginas: number, imagenes: string[], carpeta: string}>}
 */
async function paginasAImagen(ruta, op = {}) {
  const pdf = await abrirPdf(ruta);
  const cuantas = Math.min(pdf.paginas, op.maximo || 40);
  const imagenes = [];
  for (let n = 1; n <= cuantas; n++) {
    imagenes.push(await pdf.pintar(n, 0, op.ancho));
    if (op.alCambiar) op.alCambiar(n, cuantas);
  }
  await pdf.cerrar();
  return { paginas: pdf.paginas, imagenes, carpeta: pdf.carpeta };
}

/**
 * Abre un PDF para pintar sus páginas una a una, y si hace falta GIRADAS:
 * una tabla apaisada dentro de un informe vertical solo la lee el OCR si
 * se le enseña de pie.
 */
async function abrirPdf(ruta) {
  const win = await arrancar();
  const js = s => win.webContents.executeJavaScript(s);
  const paginas = await js(`window.__abrir(${JSON.stringify(urlDeArchivo(ruta))})`);
  const carpeta = path.join(os.tmpdir(), 'hinca-paginas-' + crypto.randomBytes(6).toString('hex'));
  await fs.mkdir(carpeta, { recursive: true });
  return {
    paginas, carpeta,
    async pintar(n, giro = 0, ancho = ANCHO_OBJETIVO) {
      const datos = await js(`window.__pintar(${n}, ${ancho || ANCHO_OBJETIVO}, ${giro || 0})`);
      const png = path.join(carpeta, 'p' + String(n).padStart(3, '0') + (giro ? '-g' + giro : '') + '.png');
      await fs.writeFile(png, Buffer.from(String(datos).split(',')[1], 'base64'));
      return png;
    },
    cerrar: () => js('window.__cerrar()'),
  };
}

/** Borra una carpeta de páginas pintadas. */
async function limpiar(carpeta) {
  if (!carpeta) return;
  try { await fs.rm(carpeta, { recursive: true, force: true }); } catch { /* da igual */ }
}

module.exports = { paginasAImagen, abrirPdf, limpiar, cerrar };
