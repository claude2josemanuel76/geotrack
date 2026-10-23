/* ============================================================
   Extrae los estudios de entrenamiento a renglones
   ------------------------------------------------------------
     node herramientas/geomodelo/extraer.mjs [carpeta]

   Lee cada PDF de entrenamiento/estudios (o de la carpeta que se
   diga) y deja en entrenamiento/privado/<nombre>.doc.json sus
   páginas como renglones y celdas: lo mismo que verá el modelo
   dentro de la aplicación. Si el PDF no tiene texto, lo dice: los
   escaneados se extraen desde la aplicación, que tiene el OCR.

   Todo lo que sale de aquí es texto de informes de clientes: va a
   entrenamiento/privado, que está fuera de git y del instalador.
   ============================================================ */
import fs from 'node:fs';
import path from 'node:path';
import { pathToFileURL, fileURLToPath } from 'node:url';
import { paginaDeFragmentos, fragmentosDePdfjs } from '../../src/js/core/geomodelo/documento.js';

const RAIZ = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..', '..');
const ORIGEN = path.resolve(process.argv[2] || path.join(RAIZ, 'entrenamiento', 'estudios'));
const DESTINO = path.join(RAIZ, 'entrenamiento', 'privado');
fs.mkdirSync(DESTINO, { recursive: true });

const base = path.join(RAIZ, 'node_modules', 'pdfjs-dist', 'legacy', 'build', 'pdf.mjs');
const pdfjs = await import(pathToFileURL(base).href);
pdfjs.GlobalWorkerOptions.workerSrc = pathToFileURL(path.join(path.dirname(base), 'pdf.worker.mjs')).href;

export async function extraerPdf(ruta) {
  const tarea = pdfjs.getDocument({ data: new Uint8Array(fs.readFileSync(ruta)),
    useWorkerFetch: false, isEvalSupported: false, useSystemFonts: false, verbosity: 0 });
  const doc = await tarea.promise;
  const paginas = [];
  for (let n = 1; n <= doc.numPages; n++) {
    const pag = await doc.getPage(n);
    const vp = pag.getViewport({ scale: 1 });
    const tc = await pag.getTextContent();
    paginas.push(paginaDeFragmentos(fragmentosDePdfjs(tc.items, vp.transform),
      { n, ancho: vp.width, alto: vp.height }));
    pag.cleanup();
  }
  await tarea.destroy();
  return { nombre: path.basename(ruta), paginas };
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  const pdfs = fs.readdirSync(ORIGEN).filter(f => /\.pdf$/i.test(f)).sort();
  for (const f of pdfs) {
    const salida = path.join(DESTINO, f.replace(/\.pdf$/i, '') + '.doc.json');
    if (fs.existsSync(salida) && fs.statSync(salida).mtimeMs > fs.statSync(path.join(ORIGEN, f)).mtimeMs) {
      console.log('  ya extraído: ' + f);
      continue;
    }
    const t0 = Date.now();
    const d = await extraerPdf(path.join(ORIGEN, f));
    const renglones = d.paginas.reduce((s, p) => s + p.renglones.length, 0);
    const vacias = d.paginas.filter(p => !p.renglones.length).length;
    fs.writeFileSync(salida, JSON.stringify(d));
    console.log(`  ${f} · ${d.paginas.length} páginas · ${renglones} renglones`
      + (vacias ? ` · ${vacias} páginas sin texto (escaneadas)` : '')
      + ` · ${((Date.now() - t0) / 1000).toFixed(1)} s`);
  }
}
