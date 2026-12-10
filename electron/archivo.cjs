/* ============================================================
   Escritura atómica de archivos (GT-23)
   ------------------------------------------------------------
   1 · se escribe un temporal en la MISMA carpeta (mismo volumen);
   2 · se sincroniza con el disco (fsync) y se cierra;
   3 · el archivo que había se copia a «<nombre>.bak» (respaldo);
   4 · el temporal sustituye al destino con un rename (atómico en el
       mismo volumen; en Windows, MoveFileEx con reemplazo).
   Si algo falla antes del paso 4, el original queda intacto y el
   temporal se borra; si falla el 4, el original sigue en su sitio y
   además hay respaldo.
   ============================================================ */
const path = require('node:path');
const crypto = require('node:crypto');

/**
 * @param {string} destino
 * @param {string|Buffer} datos
 * @param {{respaldo?: boolean, fsp?: object}} [o]  fsp: fs/promises (sustituible en las pruebas)
 */
async function escribirAtomico(destino, datos, o = {}) {
  const fsp = o.fsp || require('node:fs/promises');
  const dir = path.dirname(destino), base = path.basename(destino);
  const tmp = path.join(dir, `.${base}.${process.pid}.${crypto.randomBytes(4).toString('hex')}.tmp`);
  let fh = null;
  try {
    fh = await fsp.open(tmp, 'wx');
    await fh.writeFile(datos, typeof datos === 'string' ? 'utf8' : undefined);
    await fh.sync();
    await fh.close(); fh = null;
    if (o.respaldo !== false) {
      try { await fsp.copyFile(destino, destino + '.bak'); }
      catch (e) { if (e.code !== 'ENOENT') throw e; }        // no había original
    }
    await fsp.rename(tmp, destino);
    return { ruta: destino, respaldo: o.respaldo !== false ? destino + '.bak' : null };
  } catch (e) {
    if (fh) { try { await fh.close(); } catch { /* ya cerrado */ } }
    try { await fsp.unlink(tmp); } catch { /* no llegó a crearse */ }
    throw e;
  }
}

module.exports = { escribirAtomico };
