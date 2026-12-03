/* ============================================================
   HINCA Suite · Proceso principal
   ============================================================ */
const { app, BrowserWindow, Menu, dialog, ipcMain, shell } = require('electron');
const path = require('node:path');
const fs = require('node:fs/promises');

const catalogos = require('./catalogos.cjs');
const actualizacion = require('./actualizacion.cjs');
const geotecnico = require('./geotecnico.cjs');

let win = null;
let rutaActual = null;

/* Un .hinca pasado por línea de órdenes (doble clic sobre el archivo). */
function proyectoDeArgv(argv) {
  const a = argv.slice(1).find(x => !x.startsWith('-') && x.toLowerCase().endsWith('.hinca'));
  return a ? path.resolve(a) : null;
}
let proyectoInicial = proyectoDeArgv(process.argv);

function crearVentana() {
  win = new BrowserWindow({
    width: 1500, height: 960, minWidth: 1180, minHeight: 720,
    backgroundColor: '#eceff3',
    title: 'GeoTrack',
    show: false,
    icon: path.join(__dirname, '..', 'build', 'icon.png'),
    webPreferences: {
      preload: path.join(__dirname, 'preload.js'),
      contextIsolation: true,
      nodeIntegration: false,
      sandbox: false,
    },
  });
  win.once('ready-to-show', () => win.show());
  win.loadFile(path.join(__dirname, '..', 'src', 'index.html'));
  win.webContents.setWindowOpenHandler(({ url }) => { shell.openExternal(url); return { action: 'deny' }; });
  construirMenu();
}

const enviar = acc => win && win.webContents.send('menu', acc);

function tituloVentana() {
  win.setTitle(rutaActual ? path.basename(rutaActual) + ' — GeoTrack' : 'GeoTrack');
}

function construirMenu() {
  Menu.setApplicationMenu(Menu.buildFromTemplate([
    { label: 'Archivo', submenu: [
      { label: 'Módulos…', accelerator: 'CmdOrCtrl+M', click: () => enviar('inicio') },
      { type: 'separator' },
      { label: 'Nuevo proyecto', accelerator: 'CmdOrCtrl+N', click: () => enviar('nuevo') },
      { label: 'Abrir…', accelerator: 'CmdOrCtrl+O', click: () => enviar('abrir') },
      { label: 'Importar estudio geotécnico…', click: () => enviar('geotecnico') },
      { type: 'separator' },
      { label: 'Guardar', accelerator: 'CmdOrCtrl+S', click: () => enviar('guardar') },
      { label: 'Guardar como…', accelerator: 'CmdOrCtrl+Shift+S', click: () => enviar('guardarComo') },
      { type: 'separator' },
      { label: 'Exportar informe a PDF…', accelerator: 'CmdOrCtrl+P', click: () => enviar('pdf') },
      { type: 'separator' },
      { role: 'quit', label: 'Salir' },
    ]},
    { label: 'Edición', submenu: [
      { role: 'undo', label: 'Deshacer' }, { role: 'redo', label: 'Rehacer' }, { type: 'separator' },
      { role: 'cut', label: 'Cortar' }, { role: 'copy', label: 'Copiar' }, { role: 'paste', label: 'Pegar' },
      { role: 'selectAll', label: 'Seleccionar todo' },
    ]},
    { label: 'Ver', submenu: [
      { role: 'reload', label: 'Recargar' }, { type: 'separator' },
      { role: 'resetZoom', label: 'Zoom normal' }, { role: 'zoomIn', label: 'Acercar' },
      { role: 'zoomOut', label: 'Alejar' }, { type: 'separator' },
      { role: 'togglefullscreen', label: 'Pantalla completa' },
      { role: 'toggleDevTools', label: 'Herramientas de desarrollo' },
    ]},
    { label: 'Cálculo', submenu: [
      { label: 'Calcular', accelerator: 'F9', click: () => enviar('calcular') },
    ]},
    { label: 'Catálogos', submenu: [
      { label: 'Abrir mi carpeta de catálogos',
        click: () => shell.openPath(catalogos.prepararCarpetaUsuario()) },
      { label: 'Recargar catálogos', accelerator: 'F5', click: () => enviar('recargarCatalogos') },
    ]},
    { label: 'Ayuda', submenu: [
      { label: 'Ayuda de GeoTrack', accelerator: 'F1', click: () => enviar('ayuda') },
      { type: 'separator' },
      { label: 'Actualizar desde archivo…', click: () => actualizacion.elegirYAplicar(win) },
      { type: 'separator' },
      { label: 'Acerca de GeoTrack', click: () => actualizacion.acercaDe(win) },
    ]},
  ]));
}

/* ---------------- catálogos ---------------- */
ipcMain.handle('catalogos', () => catalogos.cargar());
ipcMain.handle('sueloGuardar', (_e, suelo) => {
  try { return { ok: true, ...catalogos.guardarSuelo(suelo) }; } catch (e) { return { ok: false, error: e.message }; }
});
ipcMain.handle('vehiculoGuardar', (_e, v) => {
  try { return { ok: true, ...catalogos.guardarVehiculo(v) }; } catch (e) { return { ok: false, error: e.message }; }
});
ipcMain.handle('geotecnico', () => geotecnico.abrir(win));
ipcMain.handle('geoOcr', async (_e, ruta) => {
  const avisar = p => { if (win && !win.isDestroyed()) win.webContents.send('geoProgreso', p); };
  try { return await geotecnico.reconocer(ruta, avisar, ''); } finally { avisar(null); }
});
ipcMain.handle('geoAprendido', () => geotecnico.aprendido());
ipcMain.handle('geoAprender', (_e, ejemplos) => geotecnico.aprender(ejemplos));
ipcMain.handle('geoTexto', (_e, filas, nombre) => geotecnico.exportarTexto(win, filas, nombre));

/* ---------------- archivo ---------------- */
ipcMain.handle('proyectoInicial', async () => {
  if (!proyectoInicial) return null;
  const ruta = proyectoInicial; proyectoInicial = null;
  try {
    const datos = await fs.readFile(ruta, 'utf8');
    rutaActual = ruta; tituloVentana();
    return { ruta, datos };
  } catch { return null; }
});

ipcMain.handle('abrir', async () => {
  const r = await dialog.showOpenDialog(win, {
    title: 'Abrir proyecto',
    filters: [{ name: 'Proyecto GeoTrack', extensions: ['hinca', 'json'] }],
    properties: ['openFile'],
  });
  if (win && !win.isDestroyed()) win.webContents.focus();
  if (r.canceled || !r.filePaths.length) return null;
  const datos = await fs.readFile(r.filePaths[0], 'utf8');
  rutaActual = r.filePaths[0]; tituloVentana();
  return { ruta: rutaActual, datos };
});

ipcMain.handle('guardar', async (_e, datos, comoNuevo) => {
  let destino = comoNuevo ? null : rutaActual;
  if (!destino) {
    const r = await dialog.showSaveDialog(win, {
      title: 'Guardar proyecto', defaultPath: rutaActual || 'proyecto.hinca',
      filters: [{ name: 'Proyecto GeoTrack', extensions: ['hinca'] }],
    });
    if (win && !win.isDestroyed()) win.webContents.focus();
    if (r.canceled || !r.filePath) return null;
    destino = r.filePath;
  }
  await fs.writeFile(destino, datos, 'utf8');
  rutaActual = destino; tituloVentana();
  return { ruta: destino };
});

/* ---------------- fichas compartidas entre módulos ---------------- */
ipcMain.handle('fichaExportar', async (_e, texto, nombre) => {
  const r = await dialog.showSaveDialog(win, {
    title: 'Exportar ficha de cimentación',
    defaultPath: (String(nombre || 'ficha').replace(/[\/:*?"<>|]+/g, '-').slice(0, 80) || 'ficha') + '.gtficha',
    filters: [{ name: 'Ficha de cimentación GeoTrack', extensions: ['gtficha'] }],
  });
  if (win && !win.isDestroyed()) win.webContents.focus();
  if (r.canceled || !r.filePath) return null;
  await fs.writeFile(r.filePath, texto, 'utf8');
  return { ruta: r.filePath };
});

ipcMain.handle('fichaImportar', async () => {
  const r = await dialog.showOpenDialog(win, {
    title: 'Importar ficha de cimentación',
    filters: [{ name: 'Ficha de cimentación GeoTrack', extensions: ['gtficha', 'json'] }],
    properties: ['openFile'],
  });
  if (win && !win.isDestroyed()) win.webContents.focus();
  if (r.canceled || !r.filePaths.length) return null;
  return { ruta: r.filePaths[0], datos: await fs.readFile(r.filePaths[0], 'utf8') };
});

/* Tras un cuadro nativo (confirmar, avisar, abrir, guardar) Windows puede dejar la
   ventana sin foco de teclado: el cursor parpadea en el campo pero no entra lo que se
   teclea. Se le devuelve el foco a la ventana y a su contenido. */
ipcMain.handle('reenfocar', () => {
  if (!win || win.isDestroyed()) return;
  win.blur(); win.focus(); win.webContents.focus();
});

ipcMain.handle('version', () => app.getVersion());

ipcMain.handle('pdf', async (_e, nombre) => {
  const r = await dialog.showSaveDialog(win, {
    title: 'Exportar informe a PDF',
    defaultPath: nombre || 'nota-de-calculo.pdf',
    filters: [{ name: 'PDF', extensions: ['pdf'] }],
  });
  if (win && !win.isDestroyed()) win.webContents.focus();
  if (r.canceled || !r.filePath) return null;
  try {
    const pdf = await win.webContents.printToPDF({
      /* los márgenes los pone el @page de app.css, que también los pinta de blanco:
         los de printToPDF quedan sin pintar y hay visores que los enseñan grises */
      pageSize: 'A4', printBackground: true, preferCSSPageSize: true,
      margins: { marginType: 'none' },
    });
    await fs.writeFile(r.filePath, pdf);
    return { ruta: r.filePath };
  } catch (e) {
    dialog.showErrorBox('No se ha podido exportar', String(e.message || e));
    return null;
  }
});

/* ---------------- arranque ---------------- */
if (!app.requestSingleInstanceLock()) app.quit();
else {
  app.on('second-instance', (_e, argv) => {
    if (!win) return;
    if (win.isMinimized()) win.restore();
    win.focus();
    const p = proyectoDeArgv(argv);
    if (p) fs.readFile(p, 'utf8').then(datos => {
      rutaActual = p; tituloVentana();
      win.webContents.send('abrirProyecto', { ruta: p, datos });
    }).catch(() => {});
  });
  app.whenReady().then(() => {
    /* Hasta la 2.21.0 se podía guardar una clave de la API de Anthropic para
       interpretar estudios. La aplicación ya no la usa —lee los estudios con su
       propio modelo—, así que no se deja una clave olvidada en el disco. */
    fs.unlink(path.join(app.getPath('userData'), 'ia.json')).catch(() => {});
    crearVentana();
    app.on('activate', () => { if (!BrowserWindow.getAllWindows().length) crearVentana(); });
  });
  app.on('window-all-closed', () => { if (process.platform !== 'darwin') app.quit(); });
}
