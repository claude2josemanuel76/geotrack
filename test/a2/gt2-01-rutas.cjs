/* GT2-01 · Ruta de guardado desincronizada (Electron real, proceso principal tal cual).
   Uso: electron test/a2/gt2-01-rutas.cjs   (A2_RAIZ=<copia> para probar otra versión)
   1. Con el proyecto A activo, abrir B y no cargarlo (cancelado o inválido): Guardar
      no puede escribir en B.
   2. Proyecto nuevo tras tener A: Guardar no puede escribir en A (pide destino).
   3. Una ruta que no ha salido de un diálogo no se acepta como destino.
   4. Guardar como y reabrir: los datos vuelven igual. */
const { app, BrowserWindow, dialog } = require('electron');
const path = require('node:path'); const fs = require('node:fs'); const os = require('node:os');
const RAIZ = process.env.A2_RAIZ || path.resolve(__dirname, '..', '..');
const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'geotrack-gt201-'));
app.setPath('userData', path.join(tmp, 'perfil'));
const A = path.join(tmp, 'A.hinca'), B = path.join(tmp, 'B.hinca'), N = path.join(tmp, 'N.hinca'), X = path.join(tmp, 'ajeno.hinca');
fs.writeFileSync(A, 'A-original'); fs.writeFileSync(B, 'B-original'); fs.writeFileSync(X, 'X-original');
let abrirDevuelve = A, guardarDevuelve = N;
dialog.showOpenDialog = async () => ({ canceled: false, filePaths: [abrirDevuelve] });
dialog.showSaveDialog = async () => ({ canceled: false, filePath: guardarDevuelve });
dialog.showMessageBox = async () => ({ response: 0 });
let total = 0, fallos = 0;
const ok = (c, m) => { total++; if (!c) fallos++; console.log((c ? '  ok ' : '  FALLO ') + 'GT2-01: ' + m); };
const esperar = ms => new Promise(r => setTimeout(r, ms));
require(path.join(RAIZ, 'electron', 'main.js'));
app.whenReady().then(async () => {
  let win = null;
  for (let i = 0; i < 100 && !win; i++) { await esperar(100); win = BrowserWindow.getAllWindows()[0]; }
  const wc = win.webContents;
  for (let i = 0; i < 100; i++) { await esperar(100); if (!wc.isLoading() && await wc.executeJavaScript('typeof window.hinca === "object"').catch(() => false)) break; }
  await esperar(800);
  const js = s => wc.executeJavaScript(s);
  const activa = r => js(`window.hinca.rutaActiva ? window.hinca.rutaActiva(${JSON.stringify(r)}) : null`);
  const guardar = (d, nuevo, r) => js(`window.hinca.guardar(${JSON.stringify(d)}, ${nuevo}, ${JSON.stringify(r)})`);
  /* A activo, como hace la interfaz tras cargarlo */
  abrirDevuelve = A; const a = await js('window.hinca.abrir()'); await activa(a.ruta);
  /* 1 · se abre B pero no se carga (cancelado): la interfaz sigue con A */
  abrirDevuelve = B; await js('window.hinca.abrir()');
  await guardar('A-modificado', false, A);
  ok(fs.readFileSync(B, 'utf8') === 'B-original', 'abrir B sin cargarlo no hace que Guardar escriba en B');
  ok(fs.readFileSync(A, 'utf8') === 'A-modificado', 'Guardar escribe en A, el proyecto cargado');
  /* 2 · proyecto nuevo: la interfaz no tiene ruta */
  await activa(null);
  guardarDevuelve = N;
  const g = await guardar('nuevo', false, null);
  ok(fs.readFileSync(A, 'utf8') === 'A-modificado', 'el proyecto nuevo no se guarda encima de A');
  ok(g && g.ruta === N && fs.readFileSync(N, 'utf8') === 'nuevo', 'el proyecto nuevo pide destino y se guarda en él');
  /* 3 · ruta que no ha salido de un diálogo */
  guardarDevuelve = path.join(tmp, 'elegido.hinca');
  await guardar('intruso', false, X);
  ok(fs.readFileSync(X, 'utf8') === 'X-original', 'una ruta no elegida por el usuario no se sobrescribe');
  /* 4 · guardar como y reabrir */
  guardarDevuelve = path.join(tmp, 'copia.hinca');
  const datos = JSON.stringify({ modulo: 'pantalla', obra: { obra: 'Prueba «comillas» y ñ' }, n: [1.5, null, 3] });
  const gc = await guardar(datos, true, N);
  abrirDevuelve = gc.ruta; const r = await js('window.hinca.abrir()');
  ok(r && r.datos === datos && fs.readFileSync(N, 'utf8') === 'nuevo', 'guardar como crea la copia, se reabre igual y no toca el original');
  /* 5 · cancelar abrir no cambia nada */
  dialog.showOpenDialog = async () => ({ canceled: true, filePaths: [] });
  ok(await js('window.hinca.abrir()') === null, 'cancelar abrir devuelve nada');
  console.log(`\nGT2-01: ${total - fallos}/${total} comprobaciones correctas`);
  try { fs.rmSync(tmp, { recursive: true, force: true }); } catch {}   // Windows puede tener aún el perfil abierto
  app.exit(fallos ? 1 : 0);
});
