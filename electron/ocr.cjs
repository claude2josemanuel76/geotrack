/* ============================================================
   Reconocimiento óptico con el motor de Windows
   ------------------------------------------------------------
   Windows trae desde hace años un motor de OCR (Windows.Media.Ocr)
   con el español instalado de serie. Es gratis, funciona sin
   conexión y no manda la página a ningún servidor, que es justo lo
   que hace falta para un estudio geotécnico ajeno.

   Se llama desde PowerShell, con el guion pasado codificado en vez
   de escrito en un archivo: así no hay que dejar un .ps1 dentro del
   paquete ni depende de la política de ejecución de la máquina. La
   respuesta se escribe en un archivo temporal en UTF-8, porque la
   salida por consola de PowerShell cambia de página de códigos
   según el equipo y rompía los acentos.

   Devuelve PALABRAS CON SU CAJA, no un churro de texto: sin las
   coordenadas no hay manera de volver a montar una tabla.
   ============================================================ */
const { execFile } = require('node:child_process');
const fs = require('node:fs/promises');
const path = require('node:path');
const os = require('node:os');
const crypto = require('node:crypto');

const POWERSHELL = path.join(process.env.SystemRoot || 'C:\\Windows',
  'System32', 'WindowsPowerShell', 'v1.0', 'powershell.exe');

/* Preámbulo común: WinRT desde PowerShell necesita este baile para poder
   esperar a una IAsyncOperation. */
const PREAMBULO = `
$ErrorActionPreference = 'Stop'
Add-Type -AssemblyName System.Runtime.WindowsRuntime
$asTask = ([System.WindowsRuntimeSystemExtensions].GetMethods() | Where-Object {
  $_.Name -eq 'AsTask' -and $_.GetParameters().Count -eq 1 -and
  $_.GetParameters()[0].ParameterType.Name.StartsWith('IAsyncOperation') })[0]
function Esperar($tarea, $tipo) {
  $m = $asTask.MakeGenericMethod($tipo)
  $t = $m.Invoke($null, @($tarea))
  $t.Wait(-1) | Out-Null
  $t.Result
}
function Escribir($objeto) {
  $json = $objeto | ConvertTo-Json -Depth 4 -Compress
  [System.IO.File]::WriteAllText($env:HINCA_SALIDA, $json,
    (New-Object System.Text.UTF8Encoding $false))
}
$null = [Windows.Storage.StorageFile, Windows.Foundation, ContentType = WindowsRuntime]
$null = [Windows.Graphics.Imaging.BitmapDecoder, Windows.Foundation, ContentType = WindowsRuntime]
$null = [Windows.Media.Ocr.OcrEngine, Windows.Foundation, ContentType = WindowsRuntime]
$null = [Windows.Globalization.Language, Windows.Foundation, ContentType = WindowsRuntime]
`;

const GUION_IDIOMAS = PREAMBULO + `
$ids = @()
foreach ($l in [Windows.Media.Ocr.OcrEngine]::AvailableRecognizerLanguages) {
  $ids += $l.LanguageTag
}
Escribir ([ordered]@{ idiomas = $ids })
`;

const GUION_LEER = PREAMBULO + `
$ruta = (Resolve-Path $env:HINCA_IMAGEN).Path
$archivo = Esperar ([Windows.Storage.StorageFile]::GetFileFromPathAsync($ruta)) ([Windows.Storage.StorageFile])
$flujo = Esperar ($archivo.OpenAsync([Windows.Storage.FileAccessMode]::Read)) ([Windows.Storage.Streams.IRandomAccessStream])
$dec = Esperar ([Windows.Graphics.Imaging.BitmapDecoder]::CreateAsync($flujo)) ([Windows.Graphics.Imaging.BitmapDecoder])
$mapa = Esperar ($dec.GetSoftwareBitmapAsync()) ([Windows.Graphics.Imaging.SoftwareBitmap])

$motor = $null
if ($env:HINCA_IDIOMA) {
  $lang = [Windows.Globalization.Language]::new($env:HINCA_IDIOMA)
  $motor = [Windows.Media.Ocr.OcrEngine]::TryCreateFromLanguage($lang)
}
if ($null -eq $motor) { $motor = [Windows.Media.Ocr.OcrEngine]::TryCreateFromUserProfileLanguages() }
if ($null -eq $motor) { throw 'No hay ningun motor de OCR instalado en este equipo' }

$res = Esperar ($motor.RecognizeAsync($mapa)) ([Windows.Media.Ocr.OcrResult])
$palabras = New-Object System.Collections.ArrayList
$iL = 0
foreach ($linea in $res.Lines) {
  foreach ($p in $linea.Words) {
    $r = $p.BoundingRect
    [void]$palabras.Add([ordered]@{
      l = $iL; t = $p.Text
      x = [math]::Round($r.X, 1); y = [math]::Round($r.Y, 1)
      w = [math]::Round($r.Width, 1); h = [math]::Round($r.Height, 1)
    })
  }
  $iL++
}
Escribir ([ordered]@{ ancho = $dec.PixelWidth; alto = $dec.PixelHeight;
                      idioma = $motor.RecognizerLanguage.LanguageTag;
                      palabras = $palabras })
`;

/** Ejecuta un guion de PowerShell y devuelve el JSON que haya dejado. */
function correr(guion, entorno, ms) {
  return new Promise((resolve, reject) => {
    const salida = path.join(os.tmpdir(),
      'hinca-ocr-' + crypto.randomBytes(6).toString('hex') + '.json');
    const codificado = Buffer.from(guion, 'utf16le').toString('base64');
    execFile(POWERSHELL,
      ['-NoProfile', '-NonInteractive', '-EncodedCommand', codificado],
      { windowsHide: true, timeout: ms || 90000, maxBuffer: 4 << 20,
        env: { ...process.env, ...entorno, HINCA_SALIDA: salida } },
      async (err, _so, se) => {
        let texto = null;
        try { texto = await fs.readFile(salida, 'utf8'); } catch { /* no hubo salida */ }
        fs.unlink(salida).catch(() => {});
        if (texto === null) {
          return reject(new Error(String(se || (err && err.message) || 'sin respuesta')
            .split('\n')[0].trim()));
        }
        try {
          /* el motor cuela de vez en cuando algún carácter de control dentro
             del texto reconocido, y eso rompe JSON.parse */
          resolve(JSON.parse(texto.replace(/[\u0000-\u001F\u007F]/g, ' ')));
        } catch (e) { reject(new Error('respuesta ilegible del OCR: ' + e.message)); }
      });
  });
}

let cacheIdiomas = null;

/** Idiomas de OCR instalados, en etiquetas BCP-47 («es-ES», «en-US»…). */
async function idiomas() {
  if (cacheIdiomas) return cacheIdiomas;
  if (process.platform !== 'win32') { cacheIdiomas = []; return cacheIdiomas; }
  try {
    const r = await correr(GUION_IDIOMAS, {}, 30000);
    cacheIdiomas = Array.isArray(r.idiomas) ? r.idiomas : [];
  } catch { cacheIdiomas = []; }
  return cacheIdiomas;
}

/** El idioma que mejor viene: español si está, si no el primero que haya. */
async function idiomaPreferido() {
  const l = await idiomas();
  return l.find(x => /^es/i.test(x)) || l[0] || null;
}

/** ¿Se puede reconocer texto en esta máquina? */
async function disponible() {
  return (await idiomas()).length > 0;
}

/**
 * Reconoce una imagen.
 * @returns {{ancho:number, alto:number, idioma:string, palabras:object[]}}
 */
async function reconocer(imagen, idioma) {
  const r = await correr(GUION_LEER,
    { HINCA_IMAGEN: imagen, HINCA_IDIOMA: idioma || '' }, 120000);
  r.palabras = (r.palabras || []).filter(p => p && String(p.t).trim());
  return r;
}

module.exports = { idiomas, idiomaPreferido, disponible, reconocer };
