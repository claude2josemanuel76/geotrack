/* ============================================================
   HINCA Suite · Formato del paquete de actualización (.hiu)
   ------------------------------------------------------------
   Una actualización viaja como UN archivo que se entrega por el
   medio que sea (correo, carpeta de red, USB). No hace falta
   servidor de actualizaciones ni que los equipos salgan a
   internet.

   El archivo lleva dentro el instalador y una firma digital. La
   aplicación solo acepta instalarlo si la firma es de la clave
   privada de Alpesa: sin esa comprobación, cualquiera podría
   dejar un .hiu manipulado en la carpeta de red y ejecutar
   código en los equipos de la oficina.

   Disposición del archivo:
     HINCA-UPD-1\n
     { manifiesto JSON }\n
     <instalador .exe en binario>
   ============================================================ */
const crypto = require('node:crypto');

const MARCA = 'HINCA-UPD-1';
const EXT = '.hiu';
const LF = 0x0a;

const huella = buf => crypto.createHash('sha256').update(buf).digest('hex');

/* Campos cubiertos por la firma. Se arman igual al publicar y al verificar:
   cualquier cambio en uno de ellos invalida el paquete. */
const cuerpoFirmado = m => Buffer.from(JSON.stringify({
  marca: MARCA,
  version: m.version,
  fecha: m.fecha,
  bytes: m.bytes,
  sha256: m.sha256,
}), 'utf8');

/** Compara versiones «2.0.10». Devuelve 1 si a > b, -1 si a < b, 0 si iguales. */
function compararVersiones(a, b) {
  const pa = String(a ?? '0').split('.').map(n => parseInt(n, 10) || 0);
  const pb = String(b ?? '0').split('.').map(n => parseInt(n, 10) || 0);
  for (let i = 0; i < Math.max(pa.length, pb.length); i++) {
    const x = pa[i] || 0, y = pb[i] || 0;
    if (x !== y) return x > y ? 1 : -1;
  }
  return 0;
}

const VERSION_VALIDA = /^\d+\.\d+\.\d+(\.\d+)?$/;

/** Construye el .hiu a partir del instalador ya compilado. */
function empaquetar({ version, notas = '', contenido, clavePrivada }) {
  if (!VERSION_VALIDA.test(String(version || '')))
    throw new Error(`Versión no válida: ${version}`);
  if (!Buffer.isBuffer(contenido) || !contenido.length)
    throw new Error('El paquete no lleva instalador dentro.');

  const manifiesto = {
    aplicacion: 'HINCA Suite',
    version,
    notas: String(notas || ''),
    fecha: new Date().toISOString(),
    bytes: contenido.length,
    sha256: huella(contenido),
  };
  manifiesto.firma = crypto
    .sign(null, cuerpoFirmado(manifiesto), clavePrivada)
    .toString('base64');

  return Buffer.concat([
    Buffer.from(`${MARCA}\n${JSON.stringify(manifiesto)}\n`, 'utf8'),
    contenido,
  ]);
}

/**
 * Abre un .hiu y comprueba marca, integridad y firma.
 * Lanza un Error con un motivo legible en cuanto algo no cuadra.
 * @returns {{manifiesto: object, contenido: Buffer}}
 */
function verificar(datos, clavePublica) {
  if (!(datos instanceof Uint8Array))
    throw new Error('Eso no es un paquete de actualización.');
  const buf = Buffer.isBuffer(datos)
    ? datos : Buffer.from(datos.buffer, datos.byteOffset, datos.byteLength);
  if (buf.length < 64) throw new Error('El paquete está incompleto.');

  const finMarca = buf.indexOf(LF);
  if (finMarca < 0 || buf.subarray(0, finMarca).toString('utf8').trim() !== MARCA)
    throw new Error('El archivo no es una actualización de HINCA Suite.');

  const finManifiesto = buf.indexOf(LF, finMarca + 1);
  if (finManifiesto < 0) throw new Error('El paquete está incompleto.');

  let manifiesto;
  try { manifiesto = JSON.parse(buf.subarray(finMarca + 1, finManifiesto).toString('utf8')); }
  catch { throw new Error('El paquete tiene la descripción dañada.'); }

  if (!VERSION_VALIDA.test(String(manifiesto.version || '')))
    throw new Error('El paquete no indica una versión válida.');
  if (!manifiesto.firma) throw new Error('El paquete no está firmado.');

  const contenido = buf.subarray(finManifiesto + 1);
  if (contenido.length !== manifiesto.bytes)
    throw new Error('El paquete está incompleto o se ha copiado a medias.');
  if (huella(contenido) !== manifiesto.sha256)
    throw new Error('El contenido no coincide con su firma: el archivo está dañado o manipulado.');

  const ok = crypto.verify(null, cuerpoFirmado(manifiesto), clavePublica,
    Buffer.from(manifiesto.firma, 'base64'));
  if (!ok) throw new Error('La firma no es válida: este paquete no lo ha publicado Alpesa.');

  return { manifiesto, contenido };
}

module.exports = { MARCA, EXT, empaquetar, verificar, compararVersiones, huella };
