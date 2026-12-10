/* ============================================================
   Carga de catálogos desde disco (proceso principal)
   ------------------------------------------------------------
   Fábrica : recursos/catalogos/*.json  · se reemplazan al actualizar
   Usuario : <datos de usuario>/catalogos/*.json · nunca se tocan

   Los de usuario se cargan después, así que un perfil suyo con el
   mismo nombre sustituye al de fábrica.
   ============================================================ */
const { erroresCatalogo, LIMITES } = require('./seguridad.cjs');
const { escribirAtomico } = require('./archivo.cjs');   // GT-23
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
      /* GT-19: tamaño y esquema antes de aceptarlo; uno malo se avisa y no se carga */
      const ruta = path.join(dir, f), bytes = fs.statSync(ruta).size;
      if (bytes > LIMITES.catalogo) { avisos.push(`El catálogo «${f}» no se carga: demasiado grande (${Math.round(bytes / 1024)} KB).`); continue; }
      const cat = JSON.parse(fs.readFileSync(ruta, 'utf8'));
      const err = erroresCatalogo(cat, bytes);
      if (err.length) { avisos.push(`El catálogo «${f}» no se carga: ${err.join('; ')}.`); continue; }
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
    const ejCelosias = path.join(dir, 'EJEMPLO-celosias-propias.json.txt');
    if (!fs.existsSync(ejCelosias)) fs.writeFileSync(ejCelosias, PLANTILLA_CELOSIAS, 'utf8');
  } catch { /* si no se puede, la aplicación funciona igual con los de fábrica */ }
  return dir;
}

const PLANTILLA = `Catálogo propio de tablestacas para GeoTrack
============================================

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

const PLANTILLA_CELOSIAS = `Catálogo propio de codales de celosía para GeoTrack
===================================================

Solo sirven como codales del foso. Copia este archivo, quítale el ".txt"
del final y pon las celosías que tengas en el parque o que alquiles.
Las planas van tumbadas: dos cordones, uno a cada lado, con el alma
vertical, y diagonales alternas en el plano horizontal. Las cuadradas ("forma": "cuadrada") son cuatro
angulares en las esquinas con diagonales en las cuatro caras; el programa
solo las usa cuando ninguna plana cumple. Se comprueban según
EN 1993-1-1, 6.4.

{
  "id": "celosias-propias",
  "nombre": "Celosías del parque",
  "tipo": "celosias",
  "celosias": [
    {
      "nom": "EJEMPLO P650",       nombre que verás en la lista
      "h": 650,                   ancho exterior de la celosía (mm)
      "a": 1000,                  distancia entre nudos de un mismo cordón (mm)
      "planos": 1,                planos de diagonales: 1 o 2
      "kg": 90,                   kg/m (si no lo pones, se calcula)
      "cordon":   { "nom": "IPE 300", "h": 300, "b": 150, "A": 53.8, "e": 7.5,
                    "iFuera": 12.5, "iPlano": 3.35, "curvaFuera": "a", "curvaPlano": "b", "kg": 42.2 },
      "diagonal": { "nom": "L 60×6", "b": 60, "t": 6, "A": 6.91, "iv": 1.17, "kg": 5.42 }
    },
    {
      "nom": "EJEMPLO C900",       una cuadrada
      "forma": "cuadrada",
      "h": 900,                   canto exterior, igual en las dos direcciones (mm)
      "a": 1600,                  distancia entre nudos de un mismo angular (mm)
      "cordon":   { "nom": "L 120×12", "b": 120, "t": 12, "A": 27.5, "e": 3.40, "iv": 2.35, "kg": 21.6 },
      "diagonal": { "nom": "L 60×6", "b": 60, "t": 6, "A": 6.91, "iv": 1.17, "kg": 5.42 }
    }
  ]
}

Del cordón: A, área (cm²); e, distancia de su eje a la cara exterior de
la celosía (cm); iFuera, radio de giro de su eje fuerte, para el pandeo
en vertical con toda la longitud del codal, e iPlano, el de su eje débil,
para el pandeo en horizontal entre nudos (cm); sus curvas de pandeo de
EN 1993-1-1 (a0, a, b, c o d; si no se dicen, c); kg, kg/m; h, canto del
perfil (mm), que da su módulo resistente para el peso propio. De la
diagonal: A (cm²), iv, radio de giro mínimo (cm), y kg. b y t (mm) solo
sirven para dibujar.
En la cuadrada, cordón y diagonal son angulares: A (cm²); e, distancia del
centro de gravedad al dorso (cm), que fija el canto entre ejes; iv, radio
de giro mínimo (cm), y kg.
`;

function cargar() {
  const avisos = [];
  const fabrica = leerCarpeta(dirFabrica(), false, avisos);
  if (!fabrica.length) avisos.push('No se han encontrado los catálogos de fábrica.');
  const usuario = leerCarpeta(prepararCarpetaUsuario(), true, avisos);
  return { catalogos: [...fabrica, ...usuario], avisos,
           dirUsuario: dirUsuario(), dirFabrica: dirFabrica() };
}

/* Catálogo propio de suelos: el que se va llenando desde la ficha del suelo. */
async function guardarSuelo(suelo) {
  const dir = prepararCarpetaUsuario();
  const ruta = path.join(dir, 'suelos-propios.json');
  let cat = { id: 'suelos-propios', nombre: 'Suelos propios', tipo: 'suelos',
              fuente: 'Guardados desde la ficha del suelo de GeoTrack', suelos: [] };
  try { cat = JSON.parse(fs.readFileSync(ruta, 'utf8')); } catch { /* aún no existe */ }
  if (!Array.isArray(cat.suelos)) cat.suelos = [];
  const { origen, e, ...limpio } = suelo || {};
  if (!limpio.n) throw new Error('El suelo necesita un nombre.');
  const i = cat.suelos.findIndex(s => s.n === limpio.n);
  if (i >= 0) cat.suelos[i] = limpio; else cat.suelos.push(limpio);
  await escribirAtomico(ruta, JSON.stringify(cat, null, 2));
  return { ruta, total: cat.suelos.length };
}

/* Catálogo propio de vehículos: el que se va llenando desde el paso Tráfico de las losas. */
async function guardarVehiculo(v) {
  const dir = prepararCarpetaUsuario();
  const ruta = path.join(dir, 'vehiculos-propios.json');
  let cat = { id: 'vehiculos-propios', nombre: 'Vehículos propios', tipo: 'vehiculos',
              fuente: 'Guardados desde el paso Tráfico de las losas de GeoTrack', vehiculos: [] };
  try { cat = JSON.parse(fs.readFileSync(ruta, 'utf8')); } catch { /* aún no existe */ }
  if (!Array.isArray(cat.vehiculos)) cat.vehiculos = [];
  const { origen, ...limpio } = v || {};
  if (!limpio.nombre) throw new Error('El vehículo necesita un nombre.');
  if (!limpio.id) limpio.id = 'propio-' + Date.now().toString(36);
  limpio.grupo = 'Propios';
  const i = cat.vehiculos.findIndex(x => x.id === limpio.id);
  if (i >= 0) cat.vehiculos[i] = limpio; else cat.vehiculos.push(limpio);
  await escribirAtomico(ruta, JSON.stringify(cat, null, 2));
  return { ruta, total: cat.vehiculos.length, id: limpio.id };
}

module.exports = { cargar, dirUsuario, prepararCarpetaUsuario, guardarSuelo, guardarVehiculo };
