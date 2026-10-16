/* ============================================================
   Carga de catálogos desde disco (proceso principal)
   ------------------------------------------------------------
   Fábrica : recursos/catalogos/*.json  · se reemplazan al actualizar
   Usuario : <datos de usuario>/catalogos/*.json · nunca se tocan

   Los de usuario se cargan después, así que un perfil suyo con el
   mismo nombre sustituye al de fábrica.
   ============================================================ */
const fs = require('node:fs');
const path = require('node:path');
const { app } = require('electron');

const dirFabrica = () => app.isPackaged
  ? path.join(process.resourcesPath, 'recursos', 'catalogos')
  : path.join(__dirname, '..', 'recursos', 'catalogos');

const dirUsuario = () => path.join(app.getPath('userData'), 'catalogos');

function leerCarpeta(dir, usuario, avisos) {
  let nombres = [];
  try { nombres = fs.readdirSync(dir).filter(f => f.toLowerCase().endsWith('.json')).sort(); }
  catch { return []; }
  const out = [];
  for (const f of nombres) {
    try {
      const cat = JSON.parse(fs.readFileSync(path.join(dir, f), 'utf8'));
      cat.usuario = usuario;
      if (!cat.nombre) cat.nombre = f.replace(/\.json$/i, '');
      out.push(cat);
    } catch (e) {
      avisos.push(`No se ha podido leer el catálogo «${f}»: ${e.message}`);
    }
  }
  return out;
}

/** Deja preparada la carpeta del usuario con un ejemplo comentado. */
function prepararCarpetaUsuario() {
  const dir = dirUsuario();
  try {
    fs.mkdirSync(dir, { recursive: true });
    const ejemplo = path.join(dir, 'EJEMPLO-tablestacas-propias.json.txt');
    if (!fs.existsSync(ejemplo)) fs.writeFileSync(ejemplo, PLANTILLA, 'utf8');
  } catch { /* si no se puede, la aplicación funciona igual con los de fábrica */ }
  return dir;
}

const PLANTILLA = `Catálogo propio de tablestacas para HINCA Suite
===============================================

Copia este archivo, quítale el ".txt" del final y edítalo. Cualquier
archivo .json de esta carpeta se carga al arrancar la aplicación.

Si pones un perfil con el mismo nombre que uno de fábrica, el tuyo manda:
sirve para corregir un dato de catálogo sin esperar a una actualización.

{
  "id": "mi-catalogo",
  "nombre": "Tablestacas de la oficina",
  "tipo": "tablestacas",
  "propio": true,
  "perfiles": [
    {
      "nom":  "EJEMPLO 100",      nombre que verás en la lista
      "serie": "PROPIO",
      "fam":  "Zeta",             Zeta · Omega · Chapa KANALA · Perfil ligero LP · U
      "b":    600,                ancho útil (mm)
      "h":    300,                canto (mm)
      "e":    8,                  espesor (mm)
      "I":    11500,              inercia por metro de muro (cm4/m)
      "W":    750,                módulo resistente por metro (cm3/m)
      "peso": 62,                 kg por m2 de muro
      "M": { "37": 120.8, "45": 138.2, "S": 181.3 }
    }
  ]
}

"M" es el momento admisible por metro de muro (kN·m/m) que da el
fabricante para cada grado de acero. Si no lo tienes, pon "M": null y
el programa lo calculará como W·fy/γM.
`;

function cargar() {
  const avisos = [];
  const fabrica = leerCarpeta(dirFabrica(), false, avisos);
  if (!fabrica.length) avisos.push('No se han encontrado los catálogos de fábrica.');
  const usuario = leerCarpeta(prepararCarpetaUsuario(), true, avisos);
  return { catalogos: [...fabrica, ...usuario], avisos,
           dirUsuario: dirUsuario(), dirFabrica: dirFabrica() };
}

module.exports = { cargar, dirUsuario, prepararCarpetaUsuario };
