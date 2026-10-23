/* ============================================================
   HINCA Suite · Modelo geotécnico · Lectura de valores
   ------------------------------------------------------------
   Un informe dice «1,80 – 2,00 t/m3», «≤ 0,00 Kp/cm2», «24 – 27º»,
   «Entre 9 y 52 · Valor medio: 21», «c = cu = 10 T/m2» o «De 40
   zona seca 10 zona saturada». Aquí se convierte eso en UN número
   en las unidades de la aplicación (kN/m³, kPa, grados, golpes),
   diciendo siempre cómo se ha elegido:

   · pesos específicos: el valor central del rango;
   · rozamiento, cohesión y cu: el inferior, del lado de la
     seguridad;
   · N del SPT: el «valor medio» si el informe lo da; si no, el
     inferior.

   Y las unidades se deducen del texto; si no vienen, del orden de
   magnitud, avisando de que se han supuesto.
   ============================================================ */

const G = 9.80665;

/* unidades por magnitud, en forma «aplastada» (sin espacios, minúsculas) */
const UNIDADES = {
  peso: [
    [/kn\/m3|kn\/m³|kn\/m(?![a-z0-9])/, 1, 'kN/m³'],
    [/t\/m3|t\/m³|tn\/m3|ton\/m3|t\/m(?![a-z0-9²2])/, G, 't/m³'],
    [/gr?\/cm3|gr?\/cm³|gr?\/cm(?![a-z0-9²2])|g\/cc/, G, 'g/cm³'],
    [/kg\/m3|kg\/m³/, G / 1000, 'kg/m³'],
  ],
  presion: [
    [/kpa|kn\/m2|kn\/m²/, 1, 'kPa'],
    [/mpa|mn\/m2|n\/mm2/, 1000, 'MPa'],
    [/k[pg]f?\/cm2|k[pg]f?\/cm²|k[pg]f?\/cm(?![a-z0-9])|kgf\/cm/, G * 10, 'kp/cm²'],
    [/t\/m2|t\/m²|tn\/m2|ton\/m2/, G, 't/m²'],
    [/bar(?![a-z])/, 100, 'bar'],
  ],
};

export const MAGNITUD = { g: 'peso', gs: 'peso', gd: 'peso', gsum: 'peso', c: 'presion', cu: 'presion',
                          qu: 'presion', phi: 'angulo', N: 'golpes' };

const aNum = s => parseFloat(String(s).replace(/\s/g, '').replace(',', '.'));

/** La unidad que aparece en un texto, para una magnitud. */
export function unidadEn(texto, magnitud) {
  const t = String(texto || '').toLowerCase().replace(/\s+/g, '').replace(/[·]/g, '');
  for (const [re, f, nombre] of UNIDADES[magnitud] || []) {
    if (re.test(t)) return { f, nombre };
  }
  return null;
}

/**
 * Los números de un texto de valor, quitando antes lo que parece número y no
 * lo es: exponentes de unidades, «N30», «SO4», potencias de diez…
 * @returns {{nums:number[], rango:[number,number]|null, medio:number|null, menorIgual:boolean, nulo:boolean}}
 */
export function numerosDe(texto) {
  /* el OCR lee a veces el cero como una «o»: «o - 0,5», «o» suelta en la celda */
  let t = (' ' + String(texto || '') + ' ').replace(/(^|[\s|(:=])[oO](?=\s*(?:[-–]\s*\d|$|\|))/g, '$10');
  const nulo = /^\s*(--+|—|–|-|n\.?\s*p\.?|no plástico|no se (ha )?(determinado|ensayado)|sin dato|s\/d)\s*$/i.test(String(texto || '').replace(/\|/g, ''));
  /* valor medio explícito */
  let medio = null;
  const mm = t.match(/valor\s+medio\s*[:=]?\s*(\d+(?:[.,]\d+)?)/i) || t.match(/\bmedi[oa]\s*[:=]\s*(\d+(?:[.,]\d+)?)/i)
    /* «un valor medio representativo de 26 golpes», «valor característico de 30» */
    || t.match(/valor\s+(?:medio|representativo|caracter[ií]stico)(?:\s+(?:representativo|caracter[ií]stico))?\s+(?:de|es|es de)\s+(\d+(?:[.,]\d+)?)/i);
  if (mm) { medio = aNum(mm[1]); t = t.replace(mm[0], ' '); }
  t = t
    .replace(/\b[kK][pPgG]f?\s*\/\s*cm\s*[23²³]?/g, ' ')
    .replace(/\b(?:k?[nN]|[tT]n?|gr?|kg)\s*\/\s*(?:c?m)\s*[23²³]?/g, ' ')
    .replace(/\bk?pa\b|\bmpa\b/gi, ' ')
    .replace(/\bN\s*[-_]?\s*(?:30|20|10|60|SPT|DPSH|spt)\b/gi, ' ')
    .replace(/\bK\s*30\b|\(\s*30\s*x\s*30\s*cm\.?\s*\)/gi, ' ')
    .replace(/\bSO\s*4\b|\bSO4=?/gi, ' ')
    .replace(/10\s*-\s*\d+\s*a\s*10\s*-\s*\d+/g, ' ')
    .replace(/\b(?:UG|U\.G\.)\s*-?\s*[IVX\d]+\b/gi, ' ')
    .replace(/\bS\s*-\s*\d+\b/g, ' ')
    /* ningún parámetro del cálculo va en tanto por ciento: «energía del 60 %» */
    .replace(/\d+(?:[.,]\d+)?\s*%/g, ' ')
    /* «Rechazo (7 ocasiones)»: el 7 es una cuenta, no un golpeo */
    .replace(/\(?\s*\d+\s*(?:ocasiones|veces|ensayos|muestras|sondeos)\s*\)?/gi, ' ')
    /* una cota no es un parámetro: «los ensayos realizados a 1.2 m han dado
       1,99 gr/cm3» (las unidades con «m» ya se han quitado arriba) */
    .replace(/\d+(?:[.,]\d+)?\s*m\b(?![\/²³23])\.?/g, ' ')
    /* llamadas a nota: «24 – 26(1)», «0,41(2)», «30 (*)» */
    .replace(/(\d)\s?\(\s*\d\s*\)/g, '$1 ')
    .replace(/\(\s*\*+\s*\)|\*+/g, ' ')
    .replace(/[φϕγτσ]/g, ' ');
  const menorIgual = /[≤<]|menor\s+(de|que)|inferior\s+a/i.test(t);
  const nums = (t.match(/\d+(?:[.,]\d+)?/g) || []).map(aNum).filter(n => isFinite(n));
  const r = t.match(/(\d+(?:[.,]\d+)?)\s*(?:-|–|—|a|y|÷|\/)\s*(\d+(?:[.,]\d+)?)/);
  let rango = null;
  if (r) {
    const a = aNum(r[1]), b = aNum(r[2]);
    if (isFinite(a) && isFinite(b) && b >= a) rango = [a, b];
  }
  return { nums, rango, medio, menorIgual, nulo: nulo && !nums.length };
}

/* límites de lo creíble, ya en unidades de la aplicación */
/* gsum es el peso sumergido γ′ (γsat − γw), que algunos informes dan en lugar del saturado */
const CREIBLE = { g: [11, 27], gs: [14, 28], gd: [9, 25], gsum: [5, 16], phi: [0, 50], c: [0, 400],
                  cu: [0, 1500], qu: [0, 3000], N: [0, 100] };

/**
 * Un valor de un campo a partir de su texto (y del texto de la etiqueta,
 * donde suele ir la unidad).
 * @returns {{v:number, crudo:string, unidad:string, criterio:string}|null}
 */
export function leerValor(campo, texto, etiqueta = '') {
  const mag = MAGNITUD[campo];
  if (!mag) return null;
  const { nums, rango, medio, menorIgual, nulo } = numerosDe(texto);
  const rechazo = campo === 'N' && /rechazo|^\s*R\s*$/i.test(texto);
  /* «se asume una cohesión efectiva nula»: un cero dicho con palabras */
  if ((campo === 'c' || campo === 'cu') && !nums.length && /\b(nul[ao]|cero|despreciable)\b/i.test(texto)) {
    return { v: 0, crudo: String(texto).trim().slice(0, 60), unidad: '', criterio: 'cohesión nula según el informe' };
  }
  if (nulo || (!nums.length && medio === null && !rechazo)) return null;

  let base, criterio;
  if (campo === 'N') {
    if (rechazo && !nums.length) { base = 50; criterio = 'rechazo, tomado como 50'; }
    else if (medio !== null) { base = medio; criterio = 'valor medio del informe'; }
    else if (nums.length > 2) { base = Math.min(...nums); criterio = 'el menor de los golpeos dados'; }
    else if (rango) { base = rango[0]; criterio = `rango ${rango[0]}–${rango[1]}: el inferior`; }
    else { base = Math.min(...nums); criterio = nums.length > 1 ? 'el menor de los dados' : ''; }
  } else if (mag === 'peso') {
    if (medio !== null) { base = medio; criterio = 'valor medio del informe'; }
    else if (rango) { base = (rango[0] + rango[1]) / 2; criterio = `rango ${fmt(rango[0])}–${fmt(rango[1])}: valor central`; }
    else { base = nums[0]; criterio = ''; }
  } else {
    /* resistencias: siempre el menor de lo que se dé. Si la unidad mezcla
       materiales («arenas: 0 · arcillas: 0,30 – 0,80») manda el más débil. */
    base = nums.length ? Math.min(...nums) : medio;
    if (menorIgual && base === 0) criterio = '';
    else if (rango && nums.length === 2) criterio = `rango ${fmt(rango[0])}–${fmt(rango[1])}: el inferior, del lado de la seguridad`;
    else if (nums.length > 1) criterio = 'el menor de los dados, del lado de la seguridad';
    else criterio = '';
  }

  /* unidades */
  let v = base, unidad = '';
  if (mag === 'peso' || mag === 'presion') {
    const u = unidadEn(texto, mag) || unidadEn(etiqueta, mag);
    if (u) { v = base * u.f; unidad = u.nombre; }
    else if (mag === 'peso') {
      if (base > 0 && base < 3.2) { v = base * G; unidad = 't/m³ (supuesta)'; }
      else unidad = 'kN/m³ (supuesta)';
    } else if (base > 0 && base <= 5) { v = base * G * 10; unidad = 'kp/cm² (supuesta)'; }
    else unidad = 'kPa (supuesta)';
  }
  if (campo === 'qu') { /* la compresión simple se queda en kPa; cu = qu/2 se hace fuera */ }
  v = Math.round(v * 100) / 100;
  if (campo === 'phi') {
    /* «250» o «320» en la columna de la fricción: el OCR ha leído el «º» como
       un cero (25º, 32º). Ningún suelo tiene 250º. */
    if (v > 50 && v <= 500 && v % 10 === 0) { v = v / 10; criterio = [criterio, 'el «º» leído como 0 por el reconocimiento óptico'].filter(Boolean).join(' · '); }
    /* un rozamiento de 0,5º no existe: es otra cosa (el rozamiento lateral de
       un penetrómetro, en kp/cm²). Cero sí, el φ de una arcilla sin drenaje. */
    if (v > 0 && v < 5) return null;
  }
  const [lo, hi] = CREIBLE[campo] || [-Infinity, Infinity];
  if (!(v >= lo && v <= hi)) return null;
  return { v, crudo: String(texto).trim(), unidad, criterio };
}

function fmt(x) { return String(Math.round(x * 100) / 100).replace('.', ','); }

/** Profundidades en metros de un texto («entre 2,10 y 3,20 m», «a 4,10 m»). */
export function profundidadesDe(texto) {
  /* «entre 7,30 (S-2) y 7,70 m (S-1)»: los sondeos entre paréntesis estorban */
  const t = String(texto || '').replace(/\(\s*[SCP]\s*-?\s*\d+[^)]*\)/gi, ' ')
    .replace(/(\d{1,3}(?:[.,]\d{1,2})?)\s*m?\s+(y|a)\s+(\d{1,3}(?:[.,]\d{1,2})?)\s*m/gi, '$1 $2 $3 m');
  const out = [];
  const re = /(\d{1,3}(?:[.,]\d{1,2})?)\s*(?:(?:-|–|y|a)\s*(\d{1,3}(?:[.,]\d{1,2})?))?\s*(?:m\b|m\.|metros)/gi;
  let m;
  while ((m = re.exec(t))) {
    const a = aNum(m[1]), b = m[2] ? aNum(m[2]) : null;
    if (isFinite(a) && a <= 200) out.push(b !== null && isFinite(b) && b >= a ? [a, b] : [a, a]);
  }
  return out;
}
