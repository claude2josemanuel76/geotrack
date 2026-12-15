/* ============================================================
   GeoTrack Bulbo · Proceso principal
   ------------------------------------------------------------
   Aplicación aparte de GeoTrack, con su propio instalador, para
   el rozamiento del bulbo con el terreno según la Guía de
   anclajes al terreno en obras de carretera (DGC, 2001).
   ============================================================ */
const { app, BrowserWindow, Menu, dialog, ipcMain, shell } = require('electron');
const path = require('node:path');
const fs = require('node:fs/promises');
const crypto = require('node:crypto');
const { pathToFileURL } = require('node:url');

const TITULO = 'GeoTrack Bulbo';
const SRC = path.join(__dirname, '..', 'src');
const INDEX = pathToFileURL(path.join(SRC, 'index.html')).href;
const MAX_ARCHIVO = 2 * 1024 * 1024;

let win = null;
let rutaActual = null;
let sucio = false;

const archivoDeArgv = argv => {
  const a = argv.slice(1).find(x => !x.startsWith('-') && x.toLowerCase().endsWith('.bulbo'));
  return a ? path.resolve(a) : null;
};
let archivoInicial = archivoDeArgv(process.argv);

const sinAncla = u => String(u).split('#')[0];
const navegacionPermitida = url => sinAncla(url) === sinAncla(INDEX);
function urlExternaPermitida(url) {
  try { const u = new URL(String(url)); return (u.protocol === 'https:' && !!u.hostname) || u.protocol === 'mailto:'; }
  catch { return false; }
}

function crearVentana() {
  win = new BrowserWindow({
    width: 1440, height: 900, minWidth: 1100, minHeight: 680,
    backgroundColor: '#eceff3', title: TITULO, show: false,
    icon: path.join(__dirname, '..', 'build', 'icon.png'),
    webPreferences: {
      preload: path.join(__dirname, 'preload.js'),
      contextIsolation: true, nodeIntegration: false, sandbox: true,
      webSecurity: true, webviewTag: false,
    },
  });
  const wc = win.webContents;
  wc.on('will-navigate', (e, url) => { if (!navegacionPermitida(url)) e.preventDefault(); });
  wc.on('will-redirect', (e, url) => { if (!navegacionPermitida(url)) e.preventDefault(); });
  wc.on('will-attach-webview', e => e.preventDefault());
  wc.session.setPermissionRequestHandler((_wc, _p, cb) => cb(false));
  wc.session.setPermissionCheckHandler(() => false);
  wc.setWindowOpenHandler(({ url }) => { if (urlExternaPermitida(url)) shell.openExternal(url); return { action: 'deny' }; });
  win.once('ready-to-show', () => win.show());
  win.on('page-title-updated', e => e.preventDefault());
  win.on('close', e => {
    if (!sucio) return;
    const r = dialog.showMessageBoxSync(win, {
      type: 'warning', buttons: ['Salir sin guardar', 'Cancelar'], defaultId: 1, cancelId: 1,
      title: TITULO, message: 'Hay cambios sin guardar.', detail: '¿Salir de todos modos?',
    });
    if (r !== 0) e.preventDefault();
  });
  win.loadFile(path.join(SRC, 'index.html'));
  construirMenu();
  tituloVentana();
}

const enviar = acc => win && win.webContents.send('menu', acc);
function tituloVentana() {
  if (!win) return;
  win.setTitle((rutaActual ? path.basename(rutaActual) + (sucio ? ' •' : '') + ' — ' : '') + TITULO);
}

function construirMenu() {
  Menu.setApplicationMenu(Menu.buildFromTemplate([
    { label: 'Archivo', submenu: [
      { label: 'Nuevo anclaje', accelerator: 'CmdOrCtrl+N', click: () => enviar('nuevo') },
      { label: 'Abrir…', accelerator: 'CmdOrCtrl+O', click: () => enviar('abrir') },
      { type: 'separator' },
      { label: 'Guardar', accelerator: 'CmdOrCtrl+S', click: () => enviar('guardar') },
      { label: 'Guardar como…', accelerator: 'CmdOrCtrl+Shift+S', click: () => enviar('guardarComo') },
      { type: 'separator' },
      { label: 'Nota de cálculo en PDF…', accelerator: 'CmdOrCtrl+P', click: () => enviar('pdf') },
      { type: 'separator' },
      { role: 'quit', label: 'Salir' },
    ]},
    { label: 'Edición', submenu: [
      { role: 'undo', label: 'Deshacer' }, { role: 'redo', label: 'Rehacer' }, { type: 'separator' },
      { role: 'cut', label: 'Cortar' }, { role: 'copy', label: 'Copiar' }, { role: 'paste', label: 'Pegar' },
      { role: 'selectAll', label: 'Seleccionar todo' },
    ]},
    { label: 'Ver', submenu: [
      { role: 'resetZoom', label: 'Zoom normal' }, { role: 'zoomIn', label: 'Acercar' },
      { role: 'zoomOut', label: 'Alejar' }, { type: 'separator' },
      { role: 'togglefullscreen', label: 'Pantalla completa' },
      { role: 'toggleDevTools', label: 'Herramientas de desarrollo' },
    ]},
    { label: 'Ayuda', submenu: [
      { label: `Acerca de ${TITULO}`, click: () => dialog.showMessageBox(win, {
        type: 'info', title: TITULO, message: `${TITULO} ${app.getVersion()}`,
        detail: 'Rozamiento del bulbo con el terreno en anclajes.\n' +
                'Guía para el diseño y la ejecución de anclajes al terreno en obras de carretera ' +
                '(Dirección General de Carreteras, 2001), apartado 3.2.2.2.\n\n© 2026 José Manuel Arnaiz Clemente',
      }) },
    ]},
  ]));
}

/* Cada canal comprueba que lo llama la propia interfaz. */
function canal(nombre, fn) {
  ipcMain.handle(nombre, (e, ...a) => {
    const f = e.senderFrame;
    if (!win || e.sender !== win.webContents || !f || f !== win.webContents.mainFrame || !navegacionPermitida(f.url))
      throw new Error(`Llamada «${nombre}» no autorizada`);
    return fn(...a);
  });
}

async function leer(ruta) {
  const st = await fs.stat(ruta);
  if (st.size > MAX_ARCHIVO) throw new Error('El archivo es demasiado grande para ser un anclaje.');
  return fs.readFile(ruta, 'utf8');
}

/* Escritura atómica: temporal en la misma carpeta, fsync y rename. */
async function escribirAtomico(destino, texto) {
  const tmp = path.join(path.dirname(destino), `.${path.basename(destino)}.${crypto.randomBytes(4).toString('hex')}.tmp`);
  let fh = null;
  try {
    fh = await fs.open(tmp, 'wx');
    await fh.writeFile(texto, 'utf8'); await fh.sync(); await fh.close(); fh = null;
    await fs.rename(tmp, destino);
  } catch (e) {
    if (fh) { try { await fh.close(); } catch { /* */ } }
    try { await fs.unlink(tmp); } catch { /* */ }
    throw e;
  }
}

canal('version', () => app.getVersion());
canal('sucio', s => { sucio = !!s; tituloVentana(); return true; });
canal('archivoInicial', async () => {
  const ruta = archivoInicial; archivoInicial = null;
  if (!ruta) return null;
  try { const texto = await leer(ruta); rutaActual = ruta; tituloVentana(); return { ruta, texto }; }
  catch (e) { return { error: e.message }; }
});
canal('abrir', async () => {
  const r = await dialog.showOpenDialog(win, {
    title: 'Abrir anclaje', properties: ['openFile'],
    filters: [{ name: 'Anclaje GeoTrack Bulbo', extensions: ['bulbo'] }],
  });
  if (r.canceled || !r.filePaths[0]) return null;
  const ruta = r.filePaths[0];
  try { const texto = await leer(ruta); rutaActual = ruta; sucio = false; tituloVentana(); return { ruta, texto }; }
  catch (e) { return { error: e.message }; }
});
canal('guardar', async (texto, comoNuevo) => {
  texto = String(texto);
  if (texto.length > MAX_ARCHIVO) return { error: 'El anclaje es demasiado grande.' };
  let ruta = comoNuevo ? null : rutaActual;
  if (!ruta) {
    const r = await dialog.showSaveDialog(win, {
      title: 'Guardar anclaje', defaultPath: rutaActual || 'anclaje.bulbo',
      filters: [{ name: 'Anclaje GeoTrack Bulbo', extensions: ['bulbo'] }],
    });
    if (r.canceled || !r.filePath) return null;
    ruta = r.filePath.toLowerCase().endsWith('.bulbo') ? r.filePath : r.filePath + '.bulbo';
  }
  try { await escribirAtomico(ruta, texto); rutaActual = ruta; sucio = false; tituloVentana(); return { ruta }; }
  catch (e) { return { error: e.message }; }
});
const escHTML = s => String(s).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
canal('pdf', async (nombre, pie) => {
  const base = String(nombre || 'nota-de-calculo').replace(/[\\/:*?"<>|]+/g, '-').slice(0, 80) || 'nota-de-calculo';
  const r = await dialog.showSaveDialog(win, {
    title: 'Nota de cálculo en PDF',
    defaultPath: path.join(rutaActual ? path.dirname(rutaActual) : app.getPath('documents'), base + '.pdf'),
    filters: [{ name: 'PDF', extensions: ['pdf'] }],
  });
  if (r.canceled || !r.filePath) return null;
  try {
    const pdf = await win.webContents.printToPDF({
      pageSize: 'A4', printBackground: true, preferCSSPageSize: true,
      displayHeaderFooter: true,
      headerTemplate: '<span></span>',
      footerTemplate: `<div style="width:100%;font:7.5px Segoe UI,Arial,sans-serif;color:#5d6a7a;padding:0 15mm;display:flex;justify-content:space-between">`
        + `<span>${escHTML(String(pie || '').slice(0, 200))}</span><span>Página <span class="pageNumber"></span> de <span class="totalPages"></span></span></div>`,
    });
    const ruta = r.filePath.toLowerCase().endsWith('.pdf') ? r.filePath : r.filePath + '.pdf';
    await escribirAtomico(ruta, pdf);
    shell.openPath(ruta);
    return { ruta };
  } catch (e) { return { error: e.message }; }
});
canal('nuevo', () => { rutaActual = null; sucio = false; tituloVentana(); return true; });

if (!app.requestSingleInstanceLock()) app.quit();
else {
  app.on('second-instance', (_e, argv) => {
    if (!win) return;
    if (win.isMinimized()) win.restore();
    win.focus();
    const ruta = archivoDeArgv(argv);
    if (ruta) dialog.showMessageBox(win, { type: 'info', title: TITULO,
      message: 'GeoTrack Bulbo ya está abierto.', detail: `Abre ${path.basename(ruta)} desde Archivo › Abrir.` });
  });
  app.whenReady().then(crearVentana);
  app.on('window-all-closed', () => app.quit());
}
