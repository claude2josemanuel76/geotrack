/* ============================================================
   Renderiza páginas de un PDF a PNG
   ------------------------------------------------------------
   Para los estudios escaneados, o con la capa de texto rota, no
   hay nada que extraer: hay que mirar la página. Esto la pinta.

     electron herramientas/renderizar.cjs <pdf> <carpeta> <páginas> [escala] [giro]

   <páginas> admite «1-12», «3,7,9» o «todas».
   ============================================================ */
const { app, BrowserWindow, ipcMain } = require('electron');
const path = require('node:path');
const fs = require('node:fs');

const [PDF, SALIDA, PAGINAS = 'todas', ESCALA = '1.6', GIRO = '0'] = process.argv.slice(2);

function listaPaginas(txt, total) {
  if (!txt || txt === 'todas') return Array.from({ length: total }, (_, i) => i + 1);
  const out = new Set();
  for (const tramo of String(txt).split(',')) {
    const m = tramo.trim().match(/^(\d+)\s*-\s*(\d+)$/);
    if (m) { for (let i = +m[1]; i <= +m[2]; i++) out.add(i); }
    else if (/^\d+$/.test(tramo.trim())) out.add(+tramo.trim());
  }
  return [...out].filter(n => n >= 1 && n <= total).sort((a, b) => a - b);
}

app.disableHardwareAcceleration();

app.whenReady().then(async () => {
  fs.mkdirSync(SALIDA, { recursive: true });

  const html = `<!doctype html><html><head><meta charset="utf-8">
<style>html,body{margin:0;background:#fff}</style></head><body>
<canvas id="c"></canvas>
<script type="module">
const pdfjs = await import('../node_modules/pdfjs-dist/legacy/build/pdf.mjs');
pdfjs.GlobalWorkerOptions.workerSrc = '../node_modules/pdfjs-dist/legacy/build/pdf.worker.mjs';
let doc = null;
window.__abrir = async ruta => {
  const r = await fetch(ruta);
  const buf = new Uint8Array(await r.arrayBuffer());
  doc = await pdfjs.getDocument({ data: buf, useSystemFonts: true }).promise;
  return doc.numPages;
};
window.__pintar = async (n, escala, giro) => {
  const pag = await doc.getPage(n);
  const vp = pag.getViewport({ scale: escala, rotation: (pag.rotate + (giro || 0)) % 360 });
  const c = document.getElementById('c');
  c.width = Math.round(vp.width); c.height = Math.round(vp.height);
  const ctx = c.getContext('2d');
  ctx.fillStyle = '#fff'; ctx.fillRect(0, 0, c.width, c.height);
  await pag.render({ canvasContext: ctx, viewport: vp }).promise;
  pag.cleanup();
  return c.toDataURL('image/png');
};
window.__listo = true;
</script></body></html>`;

  const tmp = path.join(__dirname, '__render.html');
  fs.writeFileSync(tmp, html, 'utf8');

  const win = new BrowserWindow({
    width: 900, height: 700, show: false,
    webPreferences: { nodeIntegration: false, contextIsolation: false, webSecurity: false },
  });
  await win.loadFile(tmp);

  const js = s => win.webContents.executeJavaScript(s);
  for (let i = 0; i < 60 && !(await js('!!window.__listo')); i++) {
    await new Promise(r => setTimeout(r, 250));
  }

  const url = 'file:///' + PDF.replace(/\\/g, '/').replace(/ /g, '%20')
    .replace(/#/g, '%23').replace(/\?/g, '%3F');
  const total = await js(`window.__abrir(${JSON.stringify(url)})`);
  console.log('páginas del documento: ' + total);

  const quiero = listaPaginas(PAGINAS, total);
  for (const n of quiero) {
    const datos = await js(`window.__pintar(${n}, ${parseFloat(ESCALA)}, ${parseInt(GIRO, 10) || 0})`);
    const destino = path.join(SALIDA, 'p' + String(n).padStart(3, '0') + '.png');
    fs.writeFileSync(destino, Buffer.from(datos.split(',')[1], 'base64'));
    console.log('  ' + path.basename(destino) + ' · '
      + (fs.statSync(destino).size / 1024).toFixed(0) + ' kB');
  }
  fs.unlinkSync(tmp);
  app.quit();
});
