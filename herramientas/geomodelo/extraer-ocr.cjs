/* ============================================================
   Extrae por OCR los estudios escaneados o con texto ilegible
   ------------------------------------------------------------
     electron herramientas/geomodelo/extraer-ocr.cjs [nombre.pdf ...]

   Sin argumentos, busca en entrenamiento/privado los .doc.json que
   han salido vacíos o con texto basura y los rehace con el MISMO
   camino que la aplicación (electron/geotecnico.cjs → reconocer):
   pintar cada página, pasarla por el OCR de Windows y, si sale casi
   vacía, probarla de lado. Así el modelo se entrena con lo mismo
   que verá cuando el informe venga escaneado.
   ============================================================ */
const { app } = require('electron');
const fs = require('node:fs');
const path = require('node:path');
const { pathToFileURL } = require('node:url');

const RAIZ = path.resolve(__dirname, '..', '..');
const ESTUDIOS = path.join(RAIZ, 'entrenamiento', 'estudios');
const PRIVADO = path.join(RAIZ, 'entrenamiento', 'privado');

function textoUtil(doc) {
  const t = doc.paginas.flatMap(p => p.renglones.map(r => r.texto)).join(' ').slice(0, 40000);
  const letras = (t.match(/[a-záéíóúüñ]/gi) || []).length;
  if (letras < 200) return false;
  const v = (t.match(/[aeiouáéíóú]/gi) || []).length / letras;
  return v > 0.3 && v < 0.68;
}

app.whenReady().then(async () => {
  const geo = require(path.join(RAIZ, 'electron', 'geotecnico.cjs'));
  const { paginaDeFragmentos, fragmentosDeOcr } = await import(
    pathToFileURL(path.join(RAIZ, 'src', 'js', 'core', 'geomodelo', 'documento.js')).href);
  let lista = process.argv.slice(2).filter(a => /\.pdf$/i.test(a));
  if (!lista.length) {
    lista = fs.readdirSync(PRIVADO).filter(f => f.endsWith('.doc.json')).filter(f => {
      const d = JSON.parse(fs.readFileSync(path.join(PRIVADO, f), 'utf8'));
      return !d.ocr && !textoUtil(d);
    }).map(f => f.replace(/\.doc\.json$/, '.pdf'));
  }
  for (const nombre of lista) {
    const ruta = path.join(ESTUDIOS, nombre);
    if (!fs.existsSync(ruta)) { console.log('  no está: ' + nombre); continue; }
    const t0 = Date.now();
    const r = await geo.reconocer(ruta, p => { if (p && p.n % 10 === 0) console.log(`    ${p.fase} ${p.n}/${p.total}`); }, '');
    if (!r.ocr) { console.log('  sin OCR: ' + (r.avisos || []).join(' ')); continue; }
    const paginas = r.ocr.map(p => paginaDeFragmentos(fragmentosDeOcr(p.palabras || []),
      { n: p.pagina, ancho: p.ancho, alto: p.alto }));
    const doc = { nombre, ocr: true, paginas };
    fs.writeFileSync(path.join(PRIVADO, nombre.replace(/\.pdf$/i, '') + '.doc.json'), JSON.stringify(doc));
    const ren = paginas.reduce((s, p) => s + p.renglones.length, 0);
    const gir = r.ocr.filter(p => p.giro).map(p => p.pagina);
    console.log(`  ${nombre} · ${paginas.length} páginas por OCR · ${ren} renglones`
      + (gir.length ? ` · leídas de lado: ${gir.join(', ')}` : '') + ` · ${((Date.now() - t0) / 1000).toFixed(0)} s`);
  }
  app.quit();
});
