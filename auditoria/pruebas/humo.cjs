/* Prueba de humo en Electron real: abre los proyectos que se le pasan (JSON: [{nombre,
   archivo, paso?}]) con el código de esta copia, espera, guarda una captura por proyecto y
   el texto del panel de resultados y de errores, y cuenta los errores de consola.
   Uso: electron humo.cjs <lista.json> <carpeta de salida> */
const { app, BrowserWindow, ipcMain } = require('electron');
const path = require('node:path'); const fs = require('node:fs');
const RAIZ = path.resolve(__dirname, '..', '..');
const [lista, SAL] = process.argv.slice(-2);
const P = JSON.parse(fs.readFileSync(lista, 'utf8'));
const catalogos = require(path.join(RAIZ, 'electron', 'catalogos.cjs'));
const esperar = ms => new Promise(r => setTimeout(r, ms));
let actual = null;
app.whenReady().then(async () => {
  fs.mkdirSync(SAL, { recursive: true });
  ipcMain.handle('catalogos', () => catalogos.cargar());
  ipcMain.handle('version', () => 'auditoría'); ipcMain.handle('proyectoInicial', () => null); ipcMain.handle('geotecnico', () => null);
  ipcMain.handle('guardar', () => null); ipcMain.handle('reenfocar', () => null);
  ipcMain.handle('abrir', () => ({ datos: fs.readFileSync(actual.archivo, 'utf8'), ruta: 'C:/Proyectos/' + actual.nombre + '.hinca' }));
  const win = new BrowserWindow({ width: 1497, height: 880, useContentSize: true, show: false,
    webPreferences: { preload: path.join(RAIZ, 'electron', 'preload.js'), contextIsolation: true, sandbox: false } });
  const errores = [];
  win.webContents.on('console-message', (_e, n, m) => { if (n >= 2) errores.push((actual ? actual.nombre : '-') + ': ' + m); });
  await win.loadFile(path.join(RAIZ, 'src', 'index.html')); await esperar(2000);
  const js = s => win.webContents.executeJavaScript(s);
  const salida = [];
  for (const p of P) {
    actual = p; win.webContents.send('menu', 'abrir'); await esperar(1500);
    for (let i = 0; i < 60; i++) { await esperar(500); if (await js('(() => { const b = document.querySelector("#btCalcular"); return !b || b.textContent !== "Calculando…"; })()')) break; }
    await esperar(1500);
    if (p.paso) await js(`(() => { const b = [...document.querySelectorAll("#pasos button")].find(b => b.textContent.includes(${JSON.stringify(p.paso)})); if (b) b.click(); })()`);
    await esperar(800);
    const txt = await js('(document.querySelector("#resultados") || document.body).innerText');
    fs.writeFileSync(path.join(SAL, p.nombre + '.png'), (await win.webContents.capturePage()).toPNG());
    fs.writeFileSync(path.join(SAL, p.nombre + '.txt'), txt);
    salida.push(p.nombre + ' · ' + txt.split('\n').filter(Boolean).slice(0, 4).join(' | '));
  }
  console.log(salida.join('\n'));
  console.log('errores de consola: ' + errores.length + (errores.length ? '\n' + errores.join('\n') : ''));
  app.quit();
});
