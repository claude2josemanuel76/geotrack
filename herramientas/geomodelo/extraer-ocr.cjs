/* ============================================================
   Extrae por OCR los estudios escaneados o con texto ilegible
   ------------------------------------------------------------
     electron herramientas/geomodelo/extraer-ocr.cjs [nombre.pdf ...]

   Sin argumentos, busca en entrenamiento/privado los .doc.json que
   han salido vacíos o con texto basura y los rehace pintando cada
   página y pasándola por el OCR de Windows, igual que hace la
   aplicación. Así el modelo también se entrena con lo que ve
   cuando el informe viene escaneado.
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
  const ras = require(path.join(RAIZ, 'electron', 'rasterizar.cjs'));
  const ocr = require(path.join(RAIZ, 'electron', 'ocr.cjs'));
  const { paginaDeFragmentos, fragmentosDeOcr } = await import(
    pathToFileURL(path.join(RAIZ, 'src', 'js', 'core', 'geomodelo', 'documento.js')).href);
  const idioma = await ocr.idiomaPreferido();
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
    const r = await ras.paginasAImagen(ruta, { maximo: 120,
      alCambiar: (n, t) => { if (n % 10 === 0) console.log(`    pintada ${n}/${t}`); } });
    const paginas = [];
    for (let i = 0; i < r.imagenes.length; i++) {
      try {
        const o = await ocr.reconocer(r.imagenes[i], idioma);
        paginas.push(paginaDeFragmentos(fragmentosDeOcr(o.palabras), { n: i + 1, ancho: o.ancho, alto: o.alto }));
      } catch (e) {
        paginas.push({ n: i + 1, renglones: [], error: String(e.message || e) });
      }
    }
    await ras.limpiar(r.carpeta);
    const doc = { nombre, ocr: true, paginas };
    fs.writeFileSync(path.join(PRIVADO, nombre.replace(/\.pdf$/i, '') + '.doc.json'), JSON.stringify(doc));
    const ren = paginas.reduce((s, p) => s + p.renglones.length, 0);
    console.log(`  ${nombre} · ${paginas.length} páginas por OCR · ${ren} renglones · ${((Date.now() - t0) / 1000).toFixed(0)} s`);
  }
  ras.cerrar();
  app.quit();
});
