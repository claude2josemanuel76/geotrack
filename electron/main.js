/* ============================================================
   HINCA Suite · Proceso principal
   ============================================================ */
const { app, BrowserWindow, Menu, dialog, ipcMain, shell } = require('electron');
/* la versión de pruebas (compilada con productName «GeoTrack Pruebas») se distingue en el título */
const TITULO = /pruebas/i.test(app.getName()) ? 'GeoTrack · PRUEBAS' : 'GeoTrack';
const path = require('node:path');
const fs = require('node:fs/promises');

const catalogos = require('./catalogos.cjs');
const actualizacion = require('./actualizacion.cjs');
const geotecnico = require('./geotecnico.cjs');
const S = require('./seguridad.cjs');
const { escribirAtomico } = require('./archivo.cjs');   // GT-23
const INDEX = S.urlIndex(path.join(__dirname, '..', 'src'));
/* GT-19: rutas que el usuario ha elegido en un cuadro de abrir: solo esas se pueden pasar al OCR */
const rutasElegidas = new Set();

let win = null;
let rutaActual = null;
/* GT2-01: la ruta activa la confirma la interfaz cuando el proyecto se ha cargado de
   verdad (rutaActiva). Abrir solo LEE: si el usuario cancela por cambios sin guardar o
   el archivo no es válido, la ruta no cambia y «Guardar» no escribe en otro proyecto.
   Solo se aceptan rutas que han salido de un cuadro de diálogo o de la línea de órdenes. */
const rutasConocidas = new Set();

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
    title: TITULO,
    show: false,
    icon: path.join(__dirname, '..', 'build', 'icon.png'),
    webPreferences: {
      preload: path.join(__dirname, 'preload.js'),
      contextIsolation: true,
      nodeIntegration: false,
      sandbox: true,                  // GT-18: el preload solo usa contextBridge e ipcRenderer
      webSecurity: true,
      webviewTag: false,
    },
  });
  /* GT-18: la ventana no navega fuera de su propia interfaz ni abre permisos */
  const wc = win.webContents;
  wc.on('will-navigate', (e, url) => { if (!S.navegacionPermitida(url, INDEX)) e.preventDefault(); });
  wc.on('will-redirect', (e, url) => { if (!S.navegacionPermitida(url, INDEX)) e.preventDefault(); });
  wc.on('will-attach-webview', e => e.preventDefault());
  wc.session.setPermissionRequestHandler((_wc, _perm, cb) => cb(false));
  wc.session.setPermissionCheckHandler(() => false);
  win.once('ready-to-show', () => win.show());
  win.on('page-title-updated', e => e.preventDefault());   // el título lo pone TITULO
  win.loadFile(path.join(__dirname, '..', 'src', 'index.html'));
  /* GT-18: fuera solo se abren https: y mailto:; nunca una ventana nueva dentro de la aplicación */
  win.webContents.setWindowOpenHandler(({ url }) => { if (S.urlExternaPermitida(url)) shell.openExternal(url); return { action: 'deny' }; });
  construirMenu();
}

const enviar = acc => win && win.webContents.send('menu', acc);

function tituloVentana() {
  win.setTitle(rutaActual ? path.basename(rutaActual) + ' — ' + TITULO : TITULO);
}

function construirMenu() {
  Menu.setApplicationMenu(Menu.buildFromTemplate([
    { label: 'Archivo', submenu: [
      { label: 'Módulos…', accelerator: 'CmdOrCtrl+M', click: () => enviar('inicio') },
      { type: 'separator' },
      { label: 'Nuevo proyecto', accelerator: 'CmdOrCtrl+N', click: () => enviar('nuevo') },
      { label: 'Abrir…', accelerator: 'CmdOrCtrl+O', click: () => enviar('abrir') },
      { label: 'Importar estudio geotécnico…', click: () => enviar('geotecnico') },
      { label: 'GeoTrack Bulbo', submenu: [
        { label: 'Exportar tirantes a GeoTrack Bulbo…', click: () => enviar('bulboExportar') },
        { label: 'Importar adherencias de GeoTrack Bulbo…', click: () => enviar('bulboImportar') },
        { label: 'Quitar las adherencias de GeoTrack Bulbo', click: () => enviar('bulboQuitar') },
      ]},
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

/* GT-19: cada canal comprueba el emisor (ventana, marco principal e interfaz propia) y sus
   argumentos antes de hacer nada */
function canal(nombre, args, fn) {
  ipcMain.handle(nombre, (e, ...a) => {
    if (!S.emisorValido(e, win, INDEX)) throw new Error(`Llamada «${nombre}» no autorizada`);
    return fn(e, ...args(...a));
  });
}
const nada = () => [];

/* ---------------- catálogos ---------------- */
canal('catalogos', nada, () => catalogos.cargar());
canal('sueloGuardar', x => [S.suelo(x)], async (_e, suelo) => {
  try { return { ok: true, ...await catalogos.guardarSuelo(suelo) }; } catch (e) { return { ok: false, error: e.message }; }
});
canal('vehiculoGuardar', x => [S.vehiculo(x)], async (_e, v) => {
  try { return { ok: true, ...await catalogos.guardarVehiculo(v) }; } catch (e) { return { ok: false, error: e.message }; }
});
canal('geotecnico', nada, async () => {
  const r = await geotecnico.abrir(win);
  if (r && r.ruta) rutasElegidas.add(path.resolve(r.ruta));
  return r;
});
canal('geoOcr', ruta => {
  const r = path.resolve(S.texto(ruta, 4096, 'ruta'));
  if (!rutasElegidas.has(r)) throw new S.ErrorArgumento('ruta: solo se puede leer un estudio abierto desde el cuadro de abrir');
  return [r];
}, async (_e, ruta) => {
  const avisar = p => { if (win && !win.isDestroyed()) win.webContents.send('geoProgreso', p); };
  try { return await geotecnico.reconocer(ruta, avisar, ''); } finally { avisar(null); }
});
canal('geoAprendido', nada, () => geotecnico.aprendido());
canal('geoAprender', x => [S.ejemplos(x)], (_e, ejemplos) => geotecnico.aprender(ejemplos));
canal('geoTexto', (f, n) => [S.filas(f), S.textoOpcional(n, S.LIMITES.nombre, 'nombre')], (_e, filas, nombre) => geotecnico.exportarTexto(win, filas, nombre));

/* ---------------- archivo ---------------- */
canal('proyectoInicial', nada, async () => {
  if (!proyectoInicial) return null;
  const ruta = proyectoInicial; proyectoInicial = null;
  try {
    const datos = await fs.readFile(ruta, 'utf8');
    rutasConocidas.add(ruta);
    return { ruta, datos };
  } catch { return null; }
});

canal('abrir', nada, async () => {
  const r = await dialog.showOpenDialog(win, {
    title: 'Abrir proyecto',
    filters: [{ name: 'Proyecto GeoTrack', extensions: ['hinca', 'json'] }],
    properties: ['openFile'],
  });
  if (win && !win.isDestroyed()) win.webContents.focus();
  if (r.canceled || !r.filePaths.length) return null;
  const datos = await fs.readFile(r.filePaths[0], 'utf8');
  rutasConocidas.add(r.filePaths[0]);
  return { ruta: r.filePaths[0], datos };
});

/* La interfaz confirma la ruta del proyecto que tiene cargado (null: proyecto nuevo). */
canal('rutaActiva', r => [r == null ? null : S.texto(r, 4096, 'ruta')], (_e, ruta) => {
  rutaActual = ruta && rutasConocidas.has(ruta) ? ruta : null;
  tituloVentana();
  return rutaActual;
});

/* GT3-07: un guardado a la vez (dos diálogos a la vez podían escribir en orden cambiado) */
let guardandoMain = Promise.resolve();
canal('guardar', (d, n, r) => [S.texto(d, S.LIMITES.proyecto, 'proyecto'), S.logico(n), r == null ? null : S.texto(r, 4096, 'ruta')],
  (_e, datos, comoNuevo, ruta) => {
  const turno = guardandoMain.then(() => guardarEn(datos, comoNuevo, ruta));
  guardandoMain = turno.catch(() => {});
  return turno;
});
async function guardarEn(datos, comoNuevo, ruta) {
  /* se guarda donde dice la interfaz (su proyecto), y solo si es una ruta conocida */
  let destino = comoNuevo ? null : (ruta && rutasConocidas.has(ruta) ? ruta : null);
  if (!destino) {
    const r = await dialog.showSaveDialog(win, {
      title: 'Guardar proyecto', defaultPath: (ruta && rutasConocidas.has(ruta) ? ruta : null) || 'proyecto.hinca',
      filters: [{ name: 'Proyecto GeoTrack', extensions: ['hinca'] }],
    });
    if (win && !win.isDestroyed()) win.webContents.focus();
    if (r.canceled || !r.filePath) return null;
    destino = r.filePath;
  }
  await escribirAtomico(destino, datos);                // GT-23: temporal + fsync + rename, con respaldo .bak
  rutasConocidas.add(destino);
  /* la ruta activa y el título los fija la interfaz (rutaActiva) con el proyecto que tenga
     abierto al acabar: puede haber cambiado mientras tanto */
  return { ruta: destino };
}

/* ---------------- fichas compartidas entre módulos ---------------- */
canal('fichaExportar', (t, n) => [S.texto(t, S.LIMITES.ficha, 'ficha'), S.textoOpcional(n, S.LIMITES.nombre, 'nombre')], async (_e, texto, nombre) => {
  const r = await dialog.showSaveDialog(win, {
    title: 'Exportar ficha de cimentación',
    defaultPath: (String(nombre || 'ficha').replace(/[\/:*?"<>|]+/g, '-').slice(0, 80) || 'ficha') + '.gtficha',
    filters: [{ name: 'Ficha de cimentación GeoTrack', extensions: ['gtficha'] }],
  });
  if (win && !win.isDestroyed()) win.webContents.focus();
  if (r.canceled || !r.filePath) return null;
  await escribirAtomico(r.filePath, texto, { respaldo: false });   // GT-23
  return { ruta: r.filePath };
});

canal('fichaImportar', nada, async () => {
  const r = await dialog.showOpenDialog(win, {
    title: 'Importar ficha de cimentación',
    filters: [{ name: 'Ficha de cimentación GeoTrack', extensions: ['gtficha', 'json'] }],
    properties: ['openFile'],
  });
  if (win && !win.isDestroyed()) win.webContents.focus();
  if (r.canceled || !r.filePaths.length) return null;
  return { ruta: r.filePaths[0], datos: await fs.readFile(r.filePaths[0], 'utf8') };
});

/* ---------------- enlace con GeoTrack Bulbo (aplicación aparte) ---------------- */
canal('bulboExportar', (t, n) => [S.texto(t, S.LIMITES.bulbo, 'bulbo'), S.textoOpcional(n, S.LIMITES.nombre, 'nombre')], async (_e, texto, nombre) => {
  const r = await dialog.showSaveDialog(win, {
    title: 'Exportar tirantes a GeoTrack Bulbo',
    defaultPath: (String(nombre || 'tirantes').replace(/[\/:*?"<>|]+/g, '-').slice(0, 80) || 'tirantes') + '.bulbo',
    filters: [{ name: 'Anclaje GeoTrack Bulbo', extensions: ['bulbo'] }],
  });
  if (win && !win.isDestroyed()) win.webContents.focus();
  if (r.canceled || !r.filePath) return null;
  const ruta = r.filePath.toLowerCase().endsWith('.bulbo') ? r.filePath : r.filePath + '.bulbo';
  await escribirAtomico(ruta, texto, { respaldo: true });   // GT-23
  return { ruta };
});

canal('bulboImportar', nada, async () => {
  const r = await dialog.showOpenDialog(win, {
    title: 'Importar adherencias de GeoTrack Bulbo',
    filters: [{ name: 'Anclaje GeoTrack Bulbo', extensions: ['bulbo'] }],
    properties: ['openFile'],
  });
  if (win && !win.isDestroyed()) win.webContents.focus();
  if (r.canceled || !r.filePaths.length) return null;
  const st = await fs.stat(r.filePaths[0]);
  if (st.size > S.LIMITES.bulbo) return { error: 'El archivo es demasiado grande para ser de GeoTrack Bulbo.' };
  return { ruta: r.filePaths[0], datos: await fs.readFile(r.filePaths[0], 'utf8') };
});

/* Tras un cuadro nativo (confirmar, avisar, abrir, guardar) Windows puede dejar la
   ventana sin foco de teclado: el cursor parpadea en el campo pero no entra lo que se
   teclea. Se le devuelve el foco a la ventana y a su contenido. */
canal('reenfocar', nada, () => {
  if (!win || win.isDestroyed()) return;
  win.blur(); win.focus(); win.webContents.focus();
});

canal('version', nada, () => app.getVersion());
/* 3.13.10: «GeoTrack Pruebas» comprueba además el cortante de las vigas de reparto */
canal('variante', nada, () => ({ cortanteVigas: /pruebas/i.test(app.getName()) }));

canal('pdf', n => [S.textoOpcional(n, S.LIMITES.nombre, 'nombre')], async (_e, nombre) => {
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
    await escribirAtomico(r.filePath, pdf, { respaldo: false });   // GT-23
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
      rutasConocidas.add(p);                 // GT2-01: la confirma la interfaz al cargarlo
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
