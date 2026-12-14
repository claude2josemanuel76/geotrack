/* Nota de cálculo exportada como en el programa (3.14.2) · Uso:
   node_modules/.bin/electron auditoria2/pruebas/nota-pdf.cjs <raíz> <proyecto.hinca> <salida.pdf>
   Abre la aplicación con el proyecto, exporta la nota con printToPDF y deja junto al PDF un .json con las
   hojas de pantalla, su alto con la impresión emulada (A4 menos márgenes) y el límite. Las páginas del PDF
   tienen que ser tantas como hojas y ningún alto pasar del límite. */
const { app, BrowserWindow, ipcMain } = require('electron');
const fs = require('fs'), path = require('path');
const [raiz, proyecto, salida] = process.argv.slice(-3);
app.setName('GeoTrack Arnes');
app.whenReady().then(async () => {
  const catalogos = require(path.join(raiz, 'electron', 'catalogos.cjs'));
  const h = (n, f) => ipcMain.handle(n, f);
  h('catalogos', () => catalogos.cargar());
  h('version', () => require(path.join(raiz, 'package.json')).version);
  h('variante', () => ({ cortanteVigas: false }));
  h('proyectoInicial', () => ({ ruta: proyecto, datos: fs.readFileSync(proyecto, 'utf8') }));
  h('rutaActiva', () => null); h('reenfocar', () => null);
  let hojas = null;
  h('pdf', async e => {
    hojas = await e.sender.executeJavaScript(`[...document.querySelectorAll('.informe .hoja')].map(x => ({ alto: Math.round(x.getBoundingClientRect().height), inicio: (x.querySelector('.hoja-cuerpo')||x).innerText.trim().slice(0, 70).replace(/\\s+/g,' ') }))`);
    const dbg = e.sender.debugger; dbg.attach('1.3'); await dbg.sendCommand('Emulation.setEmulatedMedia', { media: 'print' }); await dbg.sendCommand('Emulation.setDeviceMetricsOverride', { width: 688, height: 1000, deviceScaleFactor: 1, mobile: false }); await new Promise(r => setTimeout(r, 300));
    const mm = await e.sender.executeJavaScript(`(() => { const d = document.createElement('div'); d.style.cssText='position:absolute;height:263.5mm;width:1px'; document.body.appendChild(d); const h = d.getBoundingClientRect().height; d.remove(); return h; })()`);
    const altosImp = await e.sender.executeJavaScript(`[...document.querySelectorAll('.informe .hoja')].map(x => Math.round(x.getBoundingClientRect().height))`);
    const det = await e.sender.executeJavaScript(`[...document.querySelectorAll('.informe .hoja')].map((x,i) => [...(x.querySelector('.hoja-cuerpo')||x).children].map(b => ({ i, tag: b.tagName + '.' + b.className, alto: Math.round(b.getBoundingClientRect().height), svg: [...b.querySelectorAll('svg')].map(v => Math.round(v.getBoundingClientRect().height) + 'x' + Math.round(v.getBoundingClientRect().width) + (v.getAttribute('height') ? ' h=' + v.getAttribute('height') : '') + (v.getAttribute('style') ? ' st=' + v.getAttribute('style').slice(0,60) : '')).join(','), txt: b.innerText.slice(0,30).replace(/\s+/g,' ') })).filter(b => b.alto > 250)).flat()`);
    hojas.det = det; hojas.altosImp = altosImp; hojas.limite = mm;
    await dbg.sendCommand('Emulation.clearDeviceMetricsOverride'); await dbg.sendCommand('Emulation.setEmulatedMedia', { media: '' }); dbg.detach();
    const pdf = await e.sender.printToPDF({ pageSize: 'A4', printBackground: true, preferCSSPageSize: true, margins: { marginType: 'none' } });
    fs.writeFileSync(salida, pdf); return { ruta: salida };
  });
  const w = new BrowserWindow({ show: false, width: 1500, height: 960, webPreferences: { preload: path.join(raiz, 'electron', 'preload.js'), contextIsolation: true, sandbox: true } });
  w.webContents.on('console-message', (_e, lvl, msg) => { if (lvl >= 2) console.log('consola:', msg.slice(0, 300)); });
  await w.loadFile(path.join(raiz, 'src', 'index.html'));
  const esperar = ms => new Promise(r => setTimeout(r, ms));
  for (let i = 0; i < 100; i++) { await esperar(200); if (await w.webContents.executeJavaScript(`!!document.querySelector('#nombreModulo') && !document.body.classList.contains('en-inicio')`)) break; }
  await esperar(1500);
  const r = await w.webContents.executeJavaScript(`import('./js/ui/comun.js').then(async m => { const ok = await m.exportarPDF(); return { ok, errores: m.S.errores }; })`);
  fs.writeFileSync(salida.replace(/\.pdf$/, '.json'), JSON.stringify({ r, hojas, det: hojas && hojas.det, altosImp: hojas && hojas.altosImp, limite: hojas && hojas.limite }, null, 1));
  console.log(path.basename(proyecto), JSON.stringify(r), 'hojas en pantalla', hojas && hojas.length);
  app.quit();
});
