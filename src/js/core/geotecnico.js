/* ============================================================
   HINCA Suite · Lectura de estudios geotécnicos
   ------------------------------------------------------------
   Convierte la tabla de estratigrafía de un informe geotécnico en
   estratos del proyecto. Trabaja sobre FILAS DE CELDAS ya
   extraídas, venga el original de un PDF, de un CSV o de texto
   pegado: aquí no se abre ningún archivo, de modo que todo esto
   se puede probar sin depender del extractor.

   El criterio es no adivinar en silencio. Lo que se deduce se
   marca, lo que falta se rellena desde la biblioteca de suelos
   dejando constancia, y nada entra en el proyecto sin que el
   usuario lo revise antes.
   ============================================================ */
import { SUELOS } from './catalogos.js';

/* --- normalización ------------------------------------------------- */
const sinTildes = s => String(s == null ? '' : s)
  .normalize('NFD').replace(/[̀-ͯ]/g, '');

/* Los rótulos vienen con letras griegas, que hay que conservar como texto:
   si se filtran sin más, columnas como «γ (kN/m³)» o «φ′ (°)» se quedan en
   blanco y la tabla no se reconoce. */
const GRIEGO = { 'α':'a', 'β':'b', 'γ':'g', 'δ':'d', 'ε':'e', 'θ':'th', 'λ':'l',
                 'μ':'u', 'ν':'n', 'ρ':'r', 'σ':'s', 'τ':'t', 'φ':'phi', 'ϕ':'phi',
                 'ɸ':'phi', 'ψ':'psi', 'ω':'w' };

const clave = s => sinTildes(s).toLowerCase()
  .replace(/[Ͱ-Ͽᴀ-ᵿ]/g, c => GRIEGO[c] || ' ')
  .replace(/\[[^\]]*\]/g, ' ')            // unidades entre corchetes
  .replace(/\([^)]*\)/g, ' ')             // aclaraciones entre paréntesis
  .replace(/[^a-z0-9'º°/·%.,-]+/g, ' ')
  .trim();

/**
 * Número en notación española o inglesa. Admite rangos («15-20»),
 * de los que se toma el valor medio.
 * @returns {{v: number, rango: boolean}|null}
 */
export function numero(txt) {
  if (txt === null || txt === undefined) return null;
  const bruto = String(txt).trim();
  /* «[kN/m3]» no es el número 3: si la celda trae letras o corchetes es una
     unidad, y colarla hacía pasar la fila de unidades por fila de datos. */
  if (bruto.includes("[") || bruto.includes("]") || bruto.includes("/")) return null;
  if (/[a-zA-Z]/.test(bruto.replace(/(d)[eE]([+-]?d)/g, '$1$2'))) return null;
  let t = bruto
    .replace(/\s/g, '')
    .replace(/^[≈~<>=+]+/, '')
    .replace(/[^\d.,eE+-]/g, '');
  if (!t) return null;

  const rango = /^-?\d+(?:[.,]\d+)?-\d+(?:[.,]\d+)?$/.test(t);
  if (rango) {
    const p = t.replace(/^(-?)/, '$1').split(/(?<=\d)-/);
    const a = numero(p[0]), b = numero(p[1]);
    if (a && b) return { v: (a.v + b.v) / 2, rango: true };
  }

  /* 1.234,56 → 1234.56 · 1,5 → 1.5 · 1.5 → 1.5 */
  if (t.includes(',') && t.includes('.')) t = t.replace(/\./g, '').replace(',', '.');
  else if (t.includes(',')) t = t.replace(',', '.');
  const v = parseFloat(t);
  return isFinite(v) ? { v, rango: false } : null;
}

/* --- diccionario de columnas --------------------------------------- */
const COLUMNAS = [
  ['n',      ['n', 'nº', 'no', 'num', 'numero', 'orden']],
  ['nombre', ['nombre', 'descripcion', 'litologia', 'suelo', 'material', 'capa',
              'estrato', 'denominacion', 'tipo de suelo', 'naturaleza']],
  ['desde',  ['desde', 'de', 'techo', 'cota superior', 'prof. inicial', 'z inicial',
              'profundidad inicial', 'inicio']],
  ['hasta',  ['hasta', 'a', 'muro', 'base', 'cota inferior', 'prof. final', 'z final',
              'profundidad final', 'fin', 'profundidad']],
  ['e',      ['e', 'espesor', 'potencia', 'espesores']],
  /* los alias de una y dos letras cubren lo que el OCR hace con los símbolos
     griegos de un informe escaneado: φ′ sale como «o'» o «e'», γ como «y» o
     «7». Solo se buscan como coincidencia exacta del rótulo. */
  ['phi',    ["phi", "fi", "j", "angulo de rozamiento", "angulo rozamiento",
              "rozamiento interno", "friccion", "phi'", "jef", "phief",
              "o'", "e'", "q'", "0'", "p'"]],
  ['c',      ["c", "c'", 'cohesion', 'cef', 'cohesion efectiva']],
  ['cu',     ['cu', 'su', 'resistencia al corte sin drenaje', 'corte sin drenaje',
              'cohesion sin drenaje', 'qu/2']],
  ['g',      ['g', 'gamma', 'densidad', 'densidad aparente', 'peso especifico',
              'peso especifico aparente', 'gap', 'gn', 'gd', 'y', '7', 'v']],
  ['gs',     ['gsat', 'gsu', 'gs', 'saturado', 'densidad saturada',
              'peso especifico saturado', 'ysat', '7sat', 'vsat',
              'y sat', '7 sat']],
  ['N',      ['n spt', 'spt', 'nspt', 'golpeo', 'nspt medio', 'n30']],
  ['kh',     ['kh', 'balasto', 'modulo de balasto', 'modulo de reaccion', 'ks']],
  ['dd',     ['d/j', 'd/phi', 'delta/phi', 'dd']],
];

/* --- reconocimiento por las unidades -------------------------------
   Cuando el informe viene escaneado, el OCR destroza los símbolos
   griegos —γ se lee «Y» o «7», φ′ se lee «e»— pero los paréntesis de
   unidades los lee bien, porque son letras latinas corrientes. Y en
   una tabla de geotecnia la unidad casi identifica la columna: kN/m³
   solo puede ser un peso específico y los grados solo un rozamiento.
   Por eso esta pasada va PRIMERO: entre «e (°)» como espesor y como
   ángulo de rozamiento, manda la unidad. -------------------------- */
/* El separador de «kN/m³» sale a veces como coma o como apóstrofo, y el
   exponente como «3», como «s» o como nada: de ahí la holgura. El orden
   importa, porque kN/m² es presión y kN/m³ es peso, y gana el primero que
   case. */
const UNIDADES = [
  [/kpa|mpa|knm2|kgcm2|tm2/, 'presion'],
  [/knm3|knms|knm|tm3|kgm3/, 'peso'],
];

function porUnidades(texto) {
  const t = sinTildes(texto).toLowerCase();
  /* Se aplasta todo lo que no sea letra o cifra: el OCR mete puntos y comas
     donde no los hay —«k.N/mS» por «kN/m³»— y así da igual. */
  const plano = t.replace(/[^a-z0-9]/g, '');
  for (const [re, tipo] of UNIDADES) {
    const m = re.exec(plano);
    if (!m) continue;
    /* lo que va delante de la unidad es el símbolo de la magnitud */
    const letras = plano.slice(0, m.index).replace(/[^a-z]/g, '');
    if (tipo === 'peso') {
      /* «γsat» pasa por «ysat», «7sat» o «pat»: basta con que suene a saturado */
      if (/s?[spq]a?t/.test(letras)) return 'gs';
      return letras.length <= 4 ? 'g' : null;   // un símbolo, no una frase
    }
    if (/^[csq]u$/.test(letras)) return 'cu';
    return /^[cse]$/.test(letras) ? 'c' : null;
  }
  /* los grados hay que buscarlos sin aplastar, que el símbolo no es una letra */
  const g = /[°º]|\bgrados\b/.exec(t.replace(/\s+/g, ''));
  if (!g) return null;
  const antes = t.replace(/\s+/g, '').slice(0, g.index);
  /* «26°» es un dato, no un rótulo; «Nº» es un número de orden, no grados */
  if (/\d/.test(antes) || /[a-z]$/.test(antes)) return null;
  return antes.replace(/[^a-z]/g, '').length <= 3 ? 'phi' : null;
}

/** Empareja el rótulo de una celda con uno de nuestros campos. */
function campoDe(texto) {
  const k = clave(texto);
  if (!k) return null;
  const u = porUnidades(texto);
  if (u) return u;
  for (const [campo, alias] of COLUMNAS) {
    for (const a of alias) {
      if (k === a) return campo;
    }
  }
  for (const [campo, alias] of COLUMNAS) {
    for (const a of alias) {
      if (a.length >= 4 && k.includes(a)) return campo;
    }
  }
  return null;
}

/** Puntúa una fila como posible cabecera de la tabla de estratos. */
function puntuarCabecera(celdas) {
  const campos = celdas.map(campoDe);
  const vistos = new Set(campos.filter(Boolean));
  let p = vistos.size;
  if (vistos.has('nombre')) p += 2;
  if (vistos.has('phi') || vistos.has('cu')) p += 2;
  if (vistos.has('e') || vistos.has('hasta') || vistos.has('desde')) p += 2;
  return { p, campos };
}

/* --- análisis de la tabla ------------------------------------------ */
/**
 * @param {string[][]} filas  celdas por fila, en orden de lectura
 * @returns {{estratos: object[], cabecera: object|null, avisos: string[]}}
 */
export function analizarTabla(filas) {
  const avisos = [];
  const limpias = (filas || [])
    .map(f => (Array.isArray(f) ? f : String(f).split(/\t|;|\|/)).map(c => String(c).trim()))
    .filter(f => f.some(c => c));

  /* 1 · la cabecera es la fila que más rótulos de columna reconoce */
  let mejor = { p: 0, i: -1, campos: [] };
  limpias.forEach((f, i) => {
    const { p, campos } = puntuarCabecera(f);
    if (p > mejor.p) mejor = { p, i, campos };
  });
  if (mejor.p < 6) {
    return { estratos: [], cabecera: null, candidatas: candidatas(limpias),
      avisos: ['No se ha reconocido la cabecera de ninguna tabla de estratos. '
             + 'Abajo tienes las filas del documento que parecen datos de suelos: '
             + 'ajústalas y vuelve a interpretarlas.'] };
  }

  /* 2 · el mapa de columnas puede continuar en la fila de unidades */
  const campos = mejor.campos.slice();
  const siguiente = limpias[mejor.i + 1];
  if (siguiente && siguiente.length === campos.length) {
    siguiente.forEach((c, j) => { if (!campos[j]) campos[j] = campoDe(c); });
  }
  const mapa = {};
  campos.forEach((c, j) => {
    if (!c) return;
    if (mapa[c] === undefined) { mapa[c] = j; return; }
    /* Dos columnas con el mismo rótulo tienen lectura clara en dos casos:
       dos pesos específicos son el aparente y el saturado, y «Estrato |
       Descripción» es el número de orden y el nombre. */
    if (c === 'g' && mapa.gs === undefined) mapa.gs = j;
    else if (c === 'nombre' && mapa.n === undefined) { mapa.n = mapa.nombre; mapa.nombre = j; }
  });

  /* 3 · filas de datos: las de debajo con suficientes números en su sitio */
  const numericos = ['phi', 'c', 'cu', 'g', 'gs', 'e', 'desde', 'hasta', 'N', 'kh']
    .filter(k => mapa[k] !== undefined);
  const crudos = [];
  for (let i = mejor.i + 1; i < limpias.length; i++) {
    const f = limpias[i];
    const hay = numericos.filter(k => numero(f[mapa[k]]) !== null).length;
    if (hay >= Math.max(2, Math.ceil(numericos.length / 3))) crudos.push(f);
    else if (crudos.length && hay === 0 && f.length <= 2) break;   // fin de la tabla
  }
  /* Una sola fila con una cabecera mediocre casi siempre es un falso positivo:
     más vale no proponer nada que colar un estrato inventado. */
  if (crudos.length < 2 && mejor.p < 9) {
    return { estratos: [], cabecera: mapa, candidatas: candidatas(limpias),
      avisos: ['Se ha reconocido algo parecido a una tabla, pero con una sola fila de '
             + 'datos y poca confianza, así que no se propone nada. Revisa las filas de '
             + 'abajo y corrígelas.'] };
  }
  if (!crudos.length) {
    return { estratos: [], cabecera: mapa, candidatas: candidatas(limpias),
      avisos: ['Se ha reconocido la cabecera de la tabla pero ninguna fila de datos.'] };
  }

  /* 4 · a estratos */
  const val = (f, k) => { const n = numero(f[mapa[k]]); return n ? n.v : null; };
  const estratos = crudos.map((f, i) => {
    const e = {
      nombre: mapa.nombre !== undefined ? (f[mapa.nombre] || '').trim() : '',
      desde: val(f, 'desde'), hasta: val(f, 'hasta'), e: val(f, 'e'),
      phi: val(f, 'phi'), c: val(f, 'c'), cu: val(f, 'cu'),
      g: val(f, 'g'), gs: val(f, 'gs'), N: val(f, 'N'), kh: val(f, 'kh'),
      dd: val(f, 'dd'),
      fila: i + 1, deducido: [],
    };
    if (!e.nombre) e.nombre = 'Estrato ' + (i + 1);
    return e;
  });

  /* 5 · espesores a partir de las cotas si no vienen dados. Se redondea al
     milímetro: restar cotas deja colas de coma flotante (3,799999…) que no
     significan nada y afean la pantalla de revisión. */
  const almm = x => Math.round(x * 1000) / 1000;
  let prev = 0;
  estratos.forEach(e => {
    if (!(e.e > 0)) {
      if (e.desde !== null && e.hasta !== null) e.e = almm(e.hasta - e.desde);
      else if (e.hasta !== null) { e.e = almm(e.hasta - prev); e.deducido.push('espesor'); }
    }
    if (e.hasta !== null) prev = e.hasta;
    else if (e.e > 0) prev += e.e;
  });
  if (estratos.some(e => !(e.e > 0))) {
    avisos.push('Algún estrato se ha quedado sin espesor: complétalo antes de aplicar.');
  }

  /* 6 · columnas con datos cuyo rótulo no se ha entendido. Pasa con los
     escaneos: el OCR casi nunca lee «φ′ (°)» —una letra griega diminuta con
     apóstrofo— y la columna se queda huérfana con todos sus valores dentro. */
  const usadas = new Set(Object.values(mapa));
  const ancho = Math.max(...crudos.map(f => f.length));
  const huerfanas = [];
  for (let j = 0; j < ancho; j++) {
    if (usadas.has(j)) continue;
    const vs = crudos.map(f => numero(f[j])).filter(Boolean).map(n => n.v);
    if (vs.length < Math.max(2, Math.ceil(crudos.length / 2))) continue;
    huerfanas.push({ j, vs });
  }

  /* Una sola huérfana, φ′ sin asignar, colocada donde va φ′ —detrás de los
     pesos específicos y delante de las cohesiones— y con valores de ángulo de
     rozamiento: entonces se propone, diciéndolo. En cualquier otro caso se
     enseña y decide el usuario, que para eso está la pantalla de revisión. */
  const tras = Math.max(mapa.g === undefined ? -1 : mapa.g,
                        mapa.gs === undefined ? -1 : mapa.gs);
  const antes = Math.min(mapa.c === undefined ? Infinity : mapa.c,
                         mapa.cu === undefined ? Infinity : mapa.cu);
  const u = huerfanas[0];
  if (huerfanas.length === 1 && mapa.phi === undefined && tras >= 0
      && u.j > tras && u.j < antes && u.vs.every(v => v >= 8 && v <= 50)) {
    mapa.phi = u.j;
    estratos.forEach((e, i) => {
      const n = numero(crudos[i][u.j]);
      if (n) e.phi = n.v;
    });
    avisos.push('No se ha podido leer el rótulo de una columna, pero por dónde está '
      + '—entre los pesos específicos y las cohesiones— y por sus valores '
      + `(${u.vs.join(' · ')}) se ha tomado como φ′. Compruébalo con el informe `
      + 'delante antes de aplicar.');
  } else {
    huerfanas.forEach(h => avisos.push('Hay una columna con datos cuyo rótulo no se ha '
      + `podido leer (valores ${h.vs.join(' · ')}). Si hace falta, copia tú esos números `
      + 'a la columna que corresponda.'));
  }

  return { estratos, cabecera: mapa, avisos };
}

/**
 * Filas que parecen datos de suelo: una descripción y varios números en rangos
 * geotécnicos plausibles. Sirven para ofrecérselas al usuario cuando no se ha
 * reconocido la cabecera, en vez de dejarle la casilla en blanco.
 */
export function candidatas(filas) {
  const plausible = v =>
    (v >= 10 && v <= 24) || (v >= 12 && v <= 50) || (v >= 0 && v <= 300);
  return (filas || []).filter(f => {
    if (f.length < 3 || f.length > 16) return false;
    const texto = f.filter(c => /[a-záéíóúñ]{4,}/i.test(c));
    const nums = f.map(numero).filter(Boolean).map(n => n.v);
    return texto.length >= 1 && nums.length >= 3 && nums.filter(plausible).length >= 3;
  })
    /* Los informes repiten la tabla en cada página; sin esto saldría
       el mismo estrato varias veces. */
    .filter((f, i, a) => a.findIndex(g => g.join('|') === f.join('|')) === i)
    .slice(0, 40);
}

/* --- completado desde la biblioteca de suelos ----------------------- */
const PALABRAS = [
  [/turba|fango|organic/, 'Turba / fango (Pt-OL)'],
  [/marga|roca blanda/, 'Marga / roca blanda'],
  [/arcilla\s+dura|arcilla\s+muy\s+firme|high\s+plasticity/, 'Arcilla dura / marga (CH)'],
  [/arcilla\s+firme/, 'Arcilla firme (CL/CH)'],
  [/arcilla\s+blanda|arcilla\s+floja/, 'Arcilla blanda (CL)'],
  [/arcilla/, 'Arcilla media (CL)'],
  [/limo/, 'Limo (ML)'],
  [/grava\s+con\s+bolos|bolos/, 'Grava con bolos (GP)'],
  [/grava/, 'Grava arenosa (GW)'],
  [/arena\s+arcillosa|clayey\s+sand/, 'Arena arcillosa (SC)'],
  [/arena\s+limosa/, 'Arena limosa (SM)'],
  [/arena\s+densa/, 'Arena densa (SW)'],
  [/arena\s+floja|arena\s+suelta/, 'Arena floja (SP)'],
  [/arena/, 'Arena media densa (SP/SW)'],
  [/relleno\s+compactado/, 'Relleno compactado'],
  [/relleno|antropico|escombro/, 'Relleno antrópico suelto'],
];

/** Busca en la biblioteca el suelo que mejor encaja con una descripción. */
export function sueloParecido(nombre) {
  const k = sinTildes(nombre || '').toLowerCase();
  for (const [re, destino] of PALABRAS) {
    if (re.test(k)) {
      const s = SUELOS.find(x => x.n === destino);
      if (s) return s;
    }
  }
  return null;
}

/**
 * Convierte los estratos leídos en estratos del proyecto, rellenando lo que
 * falte desde la biblioteca y dejando constancia de cada dato asumido.
 * @returns {{estratos: object[], avisos: string[]}}
 */
export function aEstratosDeProyecto(leidos) {
  const avisos = [];
  const estratos = (leidos || []).map((x, i) => {
    const ref = sueloParecido(x.nombre) || SUELOS[0] || {};
    const asumidos = [];
    const toma = (v, campo) => {
      if (v !== null && v !== undefined && isFinite(v)) return +v;
      asumidos.push(campo);
      return ref[campo] !== undefined ? ref[campo] : 0;
    };

    const cu = x.cu !== null && x.cu !== undefined ? +x.cu : null;
    const phi = x.phi !== null && x.phi !== undefined ? +x.phi : null;
    /* Si el origen dice el comportamiento, manda; si no, el del suelo parecido. */
    const dr = (x.dr === 'coh' || x.dr === 'gran') ? x.dr : (ref.dr || 'gran');

    const e = {
      n: x.nombre || ref.n || ('Estrato ' + (i + 1)),
      dr,
      e: x.e > 0 ? +x.e : 1,
      g: toma(x.g, 'g'),
      gs: toma(x.gs, 'gs'),
      phi: toma(phi, 'phi'),
      c: toma(x.c, 'c'),
      cu: toma(cu, 'cu'),
      N: toma(x.N, 'N'),
      dd: toma(x.dd, 'dd'),
      kh: toma(x.kh, 'kh'),
    };
    if (!(x.e > 0)) asumidos.push('espesor');
    if (e.gs < e.g) { e.gs = e.g + 1.5; asumidos.push('gsat'); }
    e.__asumidos = asumidos;
    if (x.fuentes) e.__fuentes = x.fuentes;
    e.__refencia = ref.n || null;
    return e;
  });

  const conAsumidos = estratos.filter(e => e.__asumidos.length);
  if (conAsumidos.length) {
    avisos.push(`${conAsumidos.length} de ${estratos.length} estratos llevan algún dato `
      + 'tomado de la biblioteca de suelos porque el informe no lo daba. Revísalos: '
      + 'aparecen marcados en la tabla.');
  }
  return { estratos, avisos };
}

/**
 * Normaliza una lista de estratos ya interpretada —la del modelo geotécnico de
 * la aplicación o la de un archivo .hgeo— a la misma forma que produce
 * analizarTabla, para que siga exactamente el mismo camino: revisión en
 * pantalla, completado desde la biblioteca y aprobación del usuario.
 */
export function normalizarDeIA(lista) {
  const n = v => (v === null || v === undefined || v === '' || !isFinite(+v) ? null : +v);
  const leidos = (lista || []).map((x, i) => ({
    nombre: String(x.nombre || x.n || '').trim() || ('Estrato ' + (i + 1)),
    desde: n(x.desde), hasta: n(x.hasta),
    e: n(x.espesor !== undefined ? x.espesor : x.e),
    dr: x.dr === 'coh' || x.dr === 'gran' ? x.dr : null,
    phi: n(x.phi), c: n(x.c), cu: n(x.cu),
    g: n(x.g), gs: n(x.gs), N: n(x.N), kh: n(x.kh), dd: n(x.dd),
    fuentes: x.fuentes || null,
    fila: i + 1, deducido: [],
  }));
  let prev = 0;
  leidos.forEach(e => {
    if (!(e.e > 0)) {
      if (e.desde !== null && e.hasta !== null) e.e = e.hasta - e.desde;
      else if (e.hasta !== null) { e.e = e.hasta - prev; e.deducido.push('espesor'); }
    }
    if (e.hasta !== null) prev = e.hasta;
    else if (e.e > 0) prev += e.e;
  });
  return leidos;
}

/* --- entrada desde texto plano o CSV -------------------------------- */
/** Parte un texto en filas de celdas: tabulador, punto y coma, barra o 2+ espacios. */
export function filasDeTexto(texto) {
  return String(texto || '').split(/\r?\n/)
    .map(l => l.trim())
    .filter(Boolean)
    .map(l => (/\t|;|\|/.test(l) ? l.split(/\t|;|\|/) : l.split(/\s{2,}/))
      .map(c => c.trim()));
}
