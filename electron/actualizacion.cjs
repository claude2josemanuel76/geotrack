/* ============================================================
   Actualización desde un paquete .hiu
   ------------------------------------------------------------
   No hay servidor de actualizaciones: el paquete llega por donde
   sea (carpeta de red, correo, USB) y se aplica desde el menú.
   Antes de ejecutar nada se comprueba la firma con la clave
   pública que viaja dentro de la aplicación.
   ============================================================ */
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const { spawn } = require('node:child_process');
const { app, dialog } = require('electron');

const paquete = require('../comun/paquete.cjs');
const CLAVE_PUBLICA = require('../comun/clave-publica.cjs');

/** Lee y valida un .hiu. Devuelve {manifiesto, contenido} o lanza Error. */
function abrirPaquete(ruta) {
  const datos = fs.readFileSync(ruta);
  return paquete.verificar(datos, CLAVE_PUBLICA);
}

async function aplicarDesdeArchivo(win, ruta) {
  let sobre;
  try { sobre = abrirPaquete(ruta); }
  catch (e) {
    await dialog.showMessageBox(win, { type: 'error', title: 'Actualización rechazada',
      message: 'No se puede aplicar esta actualización', detail: e.message });
    return false;
  }

  const { manifiesto } = sobre;
  const actual = app.getVersion();
  const cmp = paquete.compararVersiones(manifiesto.version, actual);

  if (cmp <= 0) {
    const r = await dialog.showMessageBox(win, {
      type: 'question', buttons: ['Instalar de todas formas', 'Cancelar'], defaultId: 1, cancelId: 1,
      title: 'Actualización',
      message: cmp === 0
        ? `Ya tienes instalada la versión ${actual}.`
        : `El paquete es de la versión ${manifiesto.version}, anterior a la instalada (${actual}).`,
      detail: 'Instalar una versión anterior puede hacer que no se abran proyectos '
            + 'guardados con la versión actual.',
    });
    if (r.response !== 0) return false;
  } else {
    const r = await dialog.showMessageBox(win, {
      type: 'question', buttons: ['Actualizar ahora', 'Ahora no'], defaultId: 0, cancelId: 1,
      title: 'Actualización disponible',
      message: `GeoTrack ${manifiesto.version}`,
      detail: (manifiesto.notas ? manifiesto.notas + '\n\n' : '')
            + `Tienes la ${actual}. Se cerrará la aplicación para instalar; `
            + 'los catálogos propios y los proyectos no se tocan.',
    });
    if (r.response !== 0) return false;
  }

  /* El instalador se extrae a una carpeta temporal propia y se lanza desde allí. */
  let exe;
  try {
    const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'hinca-act-'));
    exe = path.join(dir, `HINCA-Suite-${manifiesto.version}-Instalador.exe`);
    fs.writeFileSync(exe, sobre.contenido);
  } catch (e) {
    await dialog.showMessageBox(win, { type: 'error', title: 'Actualización',
      message: 'No se ha podido preparar el instalador', detail: String(e.message || e) });
    return false;
  }

  spawn(exe, [], { detached: true, stdio: 'ignore' }).unref();
  setTimeout(() => app.quit(), 400);
  return true;
}

/** Menú: Ayuda → Actualizar desde archivo… */
async function elegirYAplicar(win) {
  const r = await dialog.showOpenDialog(win, {
    title: 'Elegir el paquete de actualización',
    filters: [{ name: 'Actualización de GeoTrack', extensions: ['hiu'] }],
    properties: ['openFile'],
  });
  if (r.canceled || !r.filePaths.length) return;
  await aplicarDesdeArchivo(win, r.filePaths[0]);
}

/** Informa de la versión instalada y de dónde buscar actualizaciones. */
function acercaDe(win) {
  return dialog.showMessageBox(win, {
    type: 'info', title: 'GeoTrack',
    message: 'GeoTrack ' + app.getVersion(),
    detail: 'Cálculo geotécnico: hinca de muros pantalla y muros de hormigón en voladizo.\n'
          + '© 2026 José Manuel Arnaiz Clemente\n'
          + 'Excavaciones y Obras Alpesa S.L.\n\n'
          + 'Las actualizaciones se reparten como un archivo .hiu firmado y se '
          + 'aplican desde Ayuda → Actualizar desde archivo…',
  });
}

module.exports = { elegirYAplicar, aplicarDesdeArchivo, abrirPaquete, acercaDe };
