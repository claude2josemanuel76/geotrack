/* GT2-04: PDF real con un bloque que no se puede partir y es más alto que una hoja, y una tabla larga */
/* Uso: node_modules/.bin/electron auditoria2/pruebas/gt2-04-pdf-largo.cjs <raíz> <salida.pdf>; después se
   comprueba con pypdf que están los 140 párrafos, las 160 filas y «FIN DEL INFORME». */
const { app, BrowserWindow } = require('electron');
const fs = require('fs'), path = require('path');
const raiz = process.argv[process.argv.length - 2], salida = process.argv[process.argv.length - 1];
app.whenReady().then(async () => {
  const w = new BrowserWindow({ show: false, width: 1200, height: 900, webPreferences: { sandbox: true } });
  const css = 'file:///' + raiz.replace(/\\/g, '/') + '/src/css/app.css';
  const parr = Array.from({ length: 140 }, (_, i) => `<p>Párrafo ${i + 1} del bloque largo que no se parte.</p>`).join('');
  const filas = Array.from({ length: 160 }, (_, i) => `<tr><td>Fila ${i + 1}</td><td>${i * 3}</td></tr>`).join('');
  const html = `<!doctype html><html><head><meta charset="utf-8"><link rel="stylesheet" href="${css}"></head>
  <body class="imprimiendo"><div id="armazon"><div id="centro"><div id="lienzo"><div id="lienzoContenido"><div class="informe paginado">
  <div class="hoja"><div class="hoja-cuerpo"><h2>Bloque</h2><div class="junto">${parr}</div></div></div>
  <div class="hoja"><div class="hoja-cuerpo"><h2>Tabla</h2><table class="tabla-informe"><thead><tr><th>A</th><th>B</th></tr></thead><tbody>${filas}</tbody></table><p>FIN DEL INFORME</p></div></div>
  </div></div></div></div></div></body></html>`;
  const f = path.join(path.dirname(salida), 'prueba.html');
  fs.writeFileSync(f, html);
  await w.loadFile(f);
  const pdf = await w.webContents.printToPDF({ pageSize: 'A4', printBackground: true, preferCSSPageSize: true });
  fs.writeFileSync(salida, pdf);
  app.quit();
});
