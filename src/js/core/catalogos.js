/* ============================================================
   HINCA Suite · Registro de catálogos
   ------------------------------------------------------------
   Los catálogos ya no son código: son archivos JSON que se
   cargan al arrancar. Hay dos orígenes y este es su orden:

     1. fábrica  ·  recursos/catalogos/*.json  (se reemplazan en
                    cada actualización de la aplicación)
     2. usuario  ·  %APPDATA%\HINCA Suite\catalogos\*.json
                    (los añade el usuario; nunca se tocan)

   Un perfil de usuario con el mismo nombre que uno de fábrica
   lo sustituye, de modo que se puede corregir un dato de
   catálogo sin esperar a una versión nueva.

   El núcleo de cálculo importa de aquí mediante enlaces vivos:
   basta con llamar a cargarCatalogos() antes de calcular.
   ============================================================ */

export let PERFILES = [];
export let CARRILES = [];
export let HINCADOS = [];   // perfiles metálicos hincados
export let SUELOS = [];
export let ACEROS = [];
export let VIGAS = [];
export let GRADO_POR_FY = {};
export let ORIGENES = [];

const num = x => (x === null || x === undefined || x === '' ? null : +x);

/* Completa los datos derivables y descarta lo que no sirve para calcular. */
function normalizarPerfil(p, origen, avisos) {
  const nom = String(p.nom || '').trim();
  const W = num(p.W), b = num(p.b), h = num(p.h);
  if (!nom) { avisos.push(`${origen}: hay un perfil sin nombre; se omite.`); return null; }
  if (!(W > 0)) { avisos.push(`${origen} · ${nom}: falta el módulo resistente W; se omite.`); return null; }
  if (!(b > 0) || !(h > 0)) { avisos.push(`${origen} · ${nom}: faltan ancho o canto; se omite.`); return null; }
  return {
    serie: p.serie || origen, nom, fam: p.fam || p.serie || origen,
    b, h, e: num(p.e),
    W, I: num(p.I) > 0 ? num(p.I) : Math.round(W * h / 20),
    kgm: num(p.kgm), peso: num(p.peso) > 0 ? num(p.peso) : Math.round(0.0355 * W + 32),
    M: p.M || null,
    gMcat: num(p.gMcat) > 0 ? num(p.gMcat) : 1.5,
    propio: !!p.propio,
    origen,
  };
}

function normalizarCarril(c, origen, avisos) {
  const nom = String(c.nom || '').trim();
  if (!nom) { avisos.push(`${origen}: hay un carril sin nombre; se omite.`); return null; }
  if (!(num(c.W) > 0) || !(num(c.Ix) > 0)) {
    avisos.push(`${origen} · ${nom}: faltan W o Ix; se omite.`); return null;
  }
  return { nom, kg: num(c.kg), A: num(c.A), Ix: num(c.Ix), W: num(c.W),
           h: num(c.h), b: num(c.b),
           /* cotas de la sección, solo para dibujarla; si faltan se estiman */
           cab: num(c.cab), ea: num(c.ea), ep: num(c.ep),
           tipo: c.tipo === 'grua' ? 'grua' : 'vignole',
           familia: 'carril', origen };
}

/**
 * Perfil metálico hincado: IPE, IPN, HEA o HEB clavado como elemento discreto,
 * igual que un carril. Se hinca con el alma perpendicular al paramento, así que
 * el empuje lo flecta sobre su eje fuerte; por eso W e Ix son los del eje y, y
 * el ancho eficaz del pasivo es el del ala.
 *
 * Se guarda con los mismos nombres de campo que un carril —W, Ix, A, kg, h, b—
 * para que el motor de cálculo trate a los dos por igual, más los espesores,
 * que aquí sí vienen de tabla y sirven para dibujar la sección real.
 */
function normalizarHincado(p, origen, avisos) {
  const nom = String(p.nom || '').trim();
  if (!nom) { avisos.push(`${origen}: hay un perfil hincado sin nombre; se omite.`); return null; }
  if (!(num(p.Wy) > 0) || !(num(p.Iy) > 0)) {
    avisos.push(`${origen} · ${nom}: faltan Wy o Iy; se omite.`); return null;
  }
  if (!(num(p.h) > 0) || !(num(p.b) > 0)) {
    avisos.push(`${origen} · ${nom}: faltan canto o ancho de ala; se omite.`); return null;
  }
  return { nom, serie: p.serie || origen,
           h: num(p.h), b: num(p.b), tw: num(p.tw), tf: num(p.tf),
           A: num(p.A), Ix: num(p.Iy), W: num(p.Wy),
           Iz: num(p.Iz), Wz: num(p.Wz), kg: num(p.kg),
           conicidad: num(p.conicidad) || 0,
           familia: 'perfil', origen };
}

/** Viga de coronación o de reparto. Flecta en horizontal sobre su eje fuerte. */
function normalizarViga(v, origen, avisos) {
  const nom = String(v.nom || '').trim();
  if (!nom) { avisos.push(`${origen}: hay una viga sin nombre; se omite.`); return null; }
  if (!(num(v.Wy) > 0) || !(num(v.A) > 0)) {
    avisos.push(`${origen} · ${nom}: faltan Wy o A; se omite.`); return null;
  }
  return { nom, serie: v.serie || origen, h: num(v.h), b: num(v.b),
           A: num(v.A), Iy: num(v.Iy), Wy: num(v.Wy),
           Iz: num(v.Iz), Wz: num(v.Wz), kg: num(v.kg), origen };
}

function normalizarSuelo(s, origen, avisos) {
  const n = String(s.n || '').trim();
  if (!n) { avisos.push(`${origen}: hay un suelo sin nombre; se omite.`); return null; }
  if (s.dr !== 'gran' && s.dr !== 'coh') {
    avisos.push(`${origen} · ${n}: comportamiento debe ser "gran" o "coh"; se omite.`); return null;
  }
  /* E (MPa) y nu, la deformabilidad, solo los usa el módulo de losas y son
     optativos: sin ellos se estiman del golpeo o de cu */
  return { n, dr: s.dr, g: num(s.g), gs: num(s.gs), phi: num(s.phi), c: num(s.c),
           cu: num(s.cu), N: num(s.N), dd: num(s.dd), kh: num(s.kh),
           ...(s.E != null && s.E !== '' ? { E: num(s.E) } : {}),
           ...(s.nu != null && s.nu !== '' ? { nu: num(s.nu) } : {}), origen };
}

/* Sustituye por nombre conservando la posición del primero que apareció. */
function fundir(destino, nuevos, clave) {
  nuevos.forEach(x => {
    const i = destino.findIndex(y => y[clave] === x[clave]);
    if (i >= 0) destino[i] = x; else destino.push(x);
  });
}

/**
 * @param {Array<object>} lista catálogos ya parseados, en orden de prioridad creciente
 * @returns {{avisos: string[]}}
 */
export function cargarCatalogos(lista) {
  const avisos = [];
  const perfiles = [], carriles = [], hincados = [], suelos = [], aceros = [],
        vigas = [], origenes = [];

  (lista || []).forEach(cat => {
    if (!cat || typeof cat !== 'object') { avisos.push('Catálogo ilegible; se omite.'); return; }
    const origen = String(cat.nombre || cat.id || 'catálogo sin nombre');
    origenes.push({ id: cat.id || origen, nombre: origen, tipo: cat.tipo || '?',
                    fuente: cat.fuente || '', usuario: !!cat.usuario });

    if (Array.isArray(cat.perfiles)) {
      const propio = cat.propio !== undefined ? !!cat.propio : true;
      /* Los momentos «M» de un catálogo de fabricante son admisibles: llevan ya
         dentro un coeficiente. El catálogo dice cuál («gM»); si no lo dice, 1,5,
         que es el de las tablas de tensión admisible fy/1,5. Con él se pueden
         reescalar al γM que elija el usuario. */
      const gMcat = num(cat.gM) > 0 ? num(cat.gM) : 1.5;
      fundir(perfiles, cat.perfiles
        .map(p => normalizarPerfil({ propio, gMcat, ...p }, origen, avisos)).filter(Boolean), 'nom');
    }
    if (Array.isArray(cat.carriles))
      fundir(carriles, cat.carriles.map(c => normalizarCarril(c, origen, avisos)).filter(Boolean), 'nom');
    if (Array.isArray(cat.hincados))
      fundir(hincados, cat.hincados.map(p => normalizarHincado(p, origen, avisos))
        .filter(Boolean), 'nom');
    if (Array.isArray(cat.vigas))
      fundir(vigas, cat.vigas.map(v => normalizarViga(v, origen, avisos)).filter(Boolean), 'nom');
    if (Array.isArray(cat.suelos))
      fundir(suelos, cat.suelos.map(s => normalizarSuelo(s, origen, avisos)).filter(Boolean), 'n');
    if (Array.isArray(cat.aceros))
      fundir(aceros, cat.aceros.filter(a => a && a.id && num(a.fy) > 0)
        .map(a => ({ id: String(a.id), nom: a.nom || a.id, fy: num(a.fy) })), 'id');
  });

  if (!perfiles.length) avisos.push('No se ha cargado ningún perfil de tablestaca.');
  if (!suelos.length) avisos.push('No se ha cargado ningún tipo de suelo.');
  if (!aceros.length) avisos.push('No se ha cargado ningún grado de acero.');

  PERFILES = perfiles; CARRILES = carriles; HINCADOS = hincados;
  SUELOS = suelos; ACEROS = aceros; VIGAS = vigas;
  GRADO_POR_FY = Object.fromEntries(aceros.map(a => [a.fy, a.id]));
  ORIGENES = origenes;
  return { avisos };
}

/* Búsqueda por nombre: así se guardan las referencias en los proyectos. */
export const perfilPorNombre = nom => PERFILES.find(t => t.nom === nom) || null;
export const carrilPorNombre = nom => CARRILES.find(c => c.nom === nom) || null;
export const hincadoPorNombre = nom => HINCADOS.find(p => p.nom === nom) || null;
/** Catálogo de elementos discretos de una familia. */
export const discretosDe = fam => (fam === 'perfil' ? HINCADOS : CARRILES);
export const discretoPorNombre = (fam, nom) =>
  discretosDe(fam).find(x => x.nom === nom) || null;
export const vigaPorNombre = nom => VIGAS.find(v => v.nom === nom) || null;
