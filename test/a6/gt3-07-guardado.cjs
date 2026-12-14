/* GT3-07 · Guardado con el diálogo abierto (Electron real, interfaz y proceso principal tal cual).
   Uso: electron test/a6/gt3-07-guardado.cjs   (A2_RAIZ=<copia> para probar otra versión)
   1. Se pide «Guardar como» y, con el diálogo abierto, se edita un dato: al acabar el proyecto
      sigue con cambios sin guardar (lo escrito es la versión anterior).
   2. Se pide «Guardar como» y, con el diálogo abierto, se abre otro proyecto (B): al acabar, B
      conserva su ruta y su título, y «Guardar» escribe en B, no en el destino del primero.
   3. Un error de escritura no da el proyecto por guardado. */
const { app, BrowserWindow, dialog } = require('electron');
const path = require('node:path'); const fs = require('node:fs'); const os = require('node:os');
const RAIZ = process.env.A2_RAIZ || path.resolve(__dirname, '..', '..');
const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'geotrack-gt307-'));
app.setPath('userData', path.join(tmp, 'perfil'));
const caso = fs.readFileSync(path.join(__dirname, 'casos', 'V01-base.hinca'), 'utf8');
const A = path.join(tmp, 'A.hinca'), B = path.join(tmp, 'B.hinca'), N = path.join(tmp, 'N.hinca'), M = path.join(tmp, 'M.hinca');
const pB = JSON.parse(caso); pB.obra = { ...(pB.obra || {}), obra: 'Proyecto B' };
fs.writeFileSync(A, caso); fs.writeFileSync(B, JSON.stringify(pB));
let abrirDevuelve = A, soltar = null, destino = N;
dialog.showOpenDialog = async () => ({ canceled: false, filePaths: [abrirDevuelve] });
dialog.showSaveDialog = () => new Promise(r => { soltar = () => r({ canceled: false, filePath: destino }); });
dialog.showMessageBox = async () => ({ response: 0 });
let total = 0, fallos = 0;
const ok = (c, m) => { total++; if (!c) fallos++; console.log((c ? '  ok ' : '  FALLO ') + 'GT3-07: ' + m); };
const esperar = ms => new Promise(r => setTimeout(r, ms));
require(path.join(RAIZ, 'electron', 'main.js'));
app.whenReady().then(async () => {
  let win = null;
  for (let i = 0; i < 100 && !win; i++) { await esperar(100); win = BrowserWindow.getAllWindows()[0]; }
  const wc = win.webContents;
  for (let i = 0; i < 100; i++) { await esperar(100); if (!wc.isLoading() && await wc.executeJavaScript('typeof window.hinca === "object"').catch(() => false)) break; }
  await esperar(1500);
  const js = s => wc.executeJavaScript(s);
  const menu = async acc => { wc.send('menu', acc); await esperar(900); };
  const estado = () => js(`document.querySelector('#estadoArchivo').textContent`);
  const hastaDialogo = async () => { for (let i = 0; i < 50 && !soltar; i++) await esperar(100); };
  await js('window.confirm = () => true; window.alert = () => {}; 0');
  /* 1 · editar con el diálogo abierto */
  abrirDevuelve = A; await menu('abrir');
  soltar = null; destino = N; wc.send('menu', 'guardarComo'); await hastaDialogo();
  const editado = await js(`(() => { const i = [...document.querySelectorAll('input')].find(x => x.offsetParent && x.type === 'text');
    if (!i) return false; i.value += 'x'; i.dispatchEvent(new Event('input', { bubbles: true })); return true; })()`);
  soltar(); await esperar(900);
  const e1 = await estado();
  ok(editado && fs.existsSync(N), 'se ha editado un dato con el diálogo abierto y se ha escrito N');
  ok(/•\s*$/.test(e1), 'tras guardar, lo editado después sigue marcado como sin guardar («' + e1 + '»)');
  /* 2 · abrir otro proyecto con el diálogo abierto */
  await js('window.confirm = () => true; 0');
  soltar = null; destino = M; wc.send('menu', 'guardarComo'); await hastaDialogo();
  abrirDevuelve = B; await menu('abrir');
  soltar(); await esperar(900);
  const e2 = await estado();
  ok(e2.startsWith(B), 'el proyecto B abierto mientras tanto conserva su ruta («' + e2 + '»)');
  ok(win.getTitle().startsWith('B.hinca'), 'el título de la ventana es el de B («' + win.getTitle() + '»)');
  const m0 = fs.readFileSync(M, 'utf8');
  await menu('guardar');
  ok(fs.readFileSync(M, 'utf8') === m0, 'Guardar no escribe el proyecto B encima del destino del guardado anterior');
  ok(/Proyecto B/.test(fs.readFileSync(B, 'utf8')), 'Guardar escribe B en su archivo');
  /* 3 · error de escritura */
  const nodir = path.join(tmp, 'no-existe', 'X.hinca');
  const editar = () => js(`(() => { const i = [...document.querySelectorAll('input')].find(x => x.offsetParent && x.type === 'text');
    i.value += 'x'; i.dispatchEvent(new Event('input', { bubbles: true })); return 0; })()`);
  await editar();
  soltar = null; destino = nodir; wc.send('menu', 'guardarComo'); await hastaDialogo(); soltar(); await esperar(900);
  const e3 = await estado();
  ok(/•\s*$/.test(e3) && !e3.includes('no-existe'), 'un error de escritura deja el proyecto como sin guardar («' + e3 + '»)');
  console.log(`\nGT3-07: ${total - fallos}/${total} comprobaciones correctas`);
  try { fs.rmSync(tmp, { recursive: true, force: true }); } catch {}
  app.exit(fallos ? 1 : 0);
});
