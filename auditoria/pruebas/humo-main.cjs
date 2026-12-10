/* Prueba con Electron real del proceso principal (GT-18, GT-19, GT-23):
   carga electron/main.js tal cual, con un perfil temporal y los cuadros de diálogo
   sustituidos, y comprueba desde la interfaz: sandbox, puente, catálogos, guardar y abrir,
   argumentos rechazados, navegación y ventanas bloqueadas.
   Uso: electron auditoria/pruebas/humo-main.cjs <carpeta de salida> */
const { app, BrowserWindow, dialog, shell } = require('electron');
const path = require('node:path'); const fs = require('node:fs'); const os = require('node:os');
const RAIZ = path.resolve(__dirname, '..', '..');
const SAL = path.resolve(process.argv.at(-1));
fs.mkdirSync(SAL, { recursive: true });
const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'geotrack-humo-'));
app.setPath('userData', tmp); app.setPath('appData', tmp);
const proyecto = path.join(tmp, 'humo.hinca');
let destino = proyecto;
dialog.showSaveDialog = async () => ({ canceled: false, filePath: destino });
dialog.showOpenDialog = async () => ({ canceled: false, filePaths: [proyecto] });
dialog.showErrorBox = (t, c) => log('DIÁLOGO', t, c);
const abiertos = []; shell.openExternal = async u => { abiertos.push(u); };
const lineas = [], controles = [];
const log = (...a) => { const l = a.map(String).join(' '); lineas.push(l); console.log(l); };
const ok = (c, n) => { controles.push({ n, ok: !!c }); log(c ? 'PASS' : 'FALLO', controles.length, n); };
const esperar = ms => new Promise(r => setTimeout(r, ms));
require(path.join(RAIZ, 'electron', 'main.js'));
app.whenReady().then(async () => {
  let win = null;
  for (let i = 0; i < 100 && !win; i++) { await esperar(100); win = BrowserWindow.getAllWindows()[0]; }
  const wc = win.webContents;
  for (let i = 0; i < 100; i++) { await esperar(100); if (!wc.isLoading() && await wc.executeJavaScript('typeof window.hinca === "object"').catch(() => false)) break; }
  await esperar(1500);
  const js = s => wc.executeJavaScript(s);
  const prefs = wc.getLastWebPreferences ? wc.getLastWebPreferences() : {};
  ok(prefs.sandbox === true && prefs.contextIsolation === true && prefs.nodeIntegration === false, 'sandbox, aislamiento y sin Node');
  ok(await js('typeof require === "undefined" && typeof process === "undefined"'), 'la interfaz no ve require ni process');
  ok(typeof (await js('window.hinca.version()')) === 'string', 'IPC de versión');
  const cat = await js('window.hinca.catalogos()');
  ok(cat && cat.catalogos.length >= 10, `catálogos de fábrica cargados (${cat && cat.catalogos.length})`);
  /* guardar y abrir */
  const datos = JSON.stringify({ modulo: 'pantalla', prueba: 'humo', n: [1, 2, 3] });
  const g = await js(`window.hinca.guardar(${JSON.stringify(datos)}, true)`);
  ok(g && g.ruta === proyecto && fs.readFileSync(proyecto, 'utf8') === datos, 'guardar escribe el proyecto');
  const a = await js('window.hinca.abrir()');
  ok(a && a.datos === datos, 'abrir lo lee igual');
  ok(fs.readdirSync(tmp).every(n => !/\.tmp|~$/.test(n)), 'sin temporales tras guardar');
  /* argumentos rechazados */
  const rechaza = async expr => js(`${expr}.then(() => false, () => true)`);
  ok(await rechaza('window.hinca.guardar(12345, false)'), 'guardar con un número: rechazado');
  ok(await rechaza('window.hinca.sueloGuardar({ n: "", g: 1 })'), 'suelo sin nombre: rechazado');
  ok(await rechaza('window.hinca.geoOcr("C:/Windows/win.ini")'), 'OCR de una ruta no elegida: rechazado');
  ok(await rechaza('window.hinca.pdf({ x: 1 })'), 'pdf con un objeto por nombre: rechazado');
  /* navegación y ventanas */
  const antes = wc.getURL();
  await js('window.open("https://www.codigotecnico.org/"); window.open("file:///C:/Windows/System32/calc.exe"); window.open("javascript:1")');
  await esperar(500);
  ok(BrowserWindow.getAllWindows().length === 1, 'no se abre ninguna ventana nueva');
  ok(abiertos.length === 1 && abiertos[0].startsWith('https://'), 'fuera solo sale la https: ' + JSON.stringify(abiertos));
  await js('location.href = "https://example.com/"').catch(() => {});
  await esperar(1500);
  ok(wc.getURL() === antes, 'la ventana no navega a otra página');
  ok(await js('typeof window.hinca === "object"'), 'la interfaz sigue viva');
  fs.writeFileSync(path.join(SAL, 'captura.png'), (await wc.capturePage()).toPNG());
  const fallos = controles.filter(c => !c.ok).length;
  log(`${controles.length - fallos}/${controles.length} controles correctos · Electron ${process.versions.electron}`);
  fs.writeFileSync(path.join(SAL, 'humo.txt'), lineas.join('\n') + '\n');
  app.removeAllListeners('window-all-closed');
  win.destroy();
  try { fs.rmSync(tmp, { recursive: true, force: true }); } catch { /* lo retiene Chromium */ }
  app.exit(fallos ? 1 : 0);
});
