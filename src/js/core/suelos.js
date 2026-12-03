/* ============================================================
   HINCA Suite · Suelos: los parámetros de GEO5
   ------------------------------------------------------------
   Un suelo se describe igual en todos los módulos, con los
   mismos grupos de parámetros que el cuadro «Suelo» de GEO5:

   · Identificación: nombre, clasificación (USCS / UNE-EN ISO
     14688-2), grupo del catálogo y color en las secciones.
   · Datos básicos: comportamiento (granular, en tensiones
     efectivas; o cohesivo, que además se comprueba sin drenaje),
     γ, φ′, c′ y el rozamiento suelo-estructura δ.
   · Presión en reposo: K0 de suelo no cohesivo (Jaky, con la
     sobreconsolidación OCR: (1 − sen φ′)·OCR^sen φ′), de suelo
     cohesivo (ν/(1 − ν)) o dado.
   · Levantamiento: γsat (y el sumergido γsu = γsat − γw).
   · Sin drenaje: cu.
   · Deformabilidad y asiento: Edef, ν, Eoed (si no se da, de
     Edef y ν), coeficiente de resistencia estructural m y, en las
     arcillas, Cc, Cs, e0 y OCR.
   · Pantallas: módulo de reacción horizontal kh y golpeo N SPT.

   Todo lo que no es de los parámetros de siempre es optativo: un
   suelo sin ellos se calcula exactamente igual que antes. El
   rozamiento δ se guarda como fracción de φ′ (dd), que es lo que
   usa el motor; la ficha lo enseña y lo edita en grados.
   ============================================================ */

export const GW = 9.81;
const rad = g => g * Math.PI / 180;

/** Los grupos del catálogo, en el orden en que se presentan. */
export const GRUPOS_SUELO = ['Rellenos', 'Gravas', 'Arenas', 'Limos', 'Arcillas', 'Suelos orgánicos', 'Margas y rocas', 'Propios'];

/** Clasificación de Casagrande (USCS), como la ofrece GEO5 junto a la UNE-EN ISO 14688-2. */
export const CLASES_SUELO = [
  ['GW', 'Grava bien graduada'], ['GP', 'Grava mal graduada'], ['GM', 'Grava limosa'], ['GC', 'Grava arcillosa'],
  ['SW', 'Arena bien graduada'], ['SP', 'Arena mal graduada'], ['SM', 'Arena limosa'], ['SC', 'Arena arcillosa'],
  ['ML', 'Limo de baja plasticidad'], ['MH', 'Limo de alta plasticidad'],
  ['CL', 'Arcilla de baja plasticidad'], ['CH', 'Arcilla de alta plasticidad'],
  ['OL', 'Limo o arcilla orgánica de baja plasticidad'], ['OH', 'Arcilla orgánica de alta plasticidad'], ['Pt', 'Turba'],
  ['Relleno', 'Relleno antrópico'], ['Marga', 'Marga'], ['Roca', 'Roca alterada'],
];

/* Campos optativos que se conservan al cargar un catálogo o un proyecto. */
export const CAMPOS_TEXTO = ['clase', 'grupo', 'color', 'k0'];
export const CAMPOS_NUM = ['E', 'nu', 'Eoed', 'm', 'OCR', 'K0', 'Cc', 'Cs', 'e0'];

/** δ en grados a partir de la fracción guardada. */
export const deltaGrados = s => (+s.phi || 0) * (+s.dd || 0);

/** γ sumergido. */
export const gammaSumergido = s => Math.max((+s.gs || +s.g || 0) - GW, 0);

/**
 * K0 del suelo según el tipo de cálculo de GEO5. kJaky es el que ya usa cada
 * módulo (1 − sen φ′); con el tipo sin indicar, o no cohesivo sin
 * sobreconsolidación, se devuelve ese mismo valor, así que nada cambia.
 */
export function k0Suelo(s, kJaky) {
  const t = s && s.k0;
  if (t === 'coh') {
    const nu = +s.nu > 0 && +s.nu < 0.5 ? +s.nu : 0.35;
    return nu / (1 - nu);
  }
  if (t === 'dado' && +s.K0 > 0) return +s.K0;
  if (t === 'nocoh' && +s.OCR > 1) return kJaky * Math.pow(+s.OCR, Math.sin(rad(+s.phi || 0)));
  return kJaky;
}

/** Módulo edométrico (kPa) de E (MPa) y ν, o el dado. */
export function eoedSuelo(s, E, nu) {
  if (+s.Eoed > 0) return +s.Eoed * 1000;
  return E * 1000 * (1 - nu) / ((1 + nu) * (1 - 2 * nu));
}

/** Copia de un suelo con sus campos optativos limpios (números o fuera). */
export function limpiarSuelo(s) {
  const out = { ...s };
  CAMPOS_NUM.forEach(k => {
    if (out[k] === '' || out[k] === null || out[k] === undefined || Number.isNaN(+out[k])) delete out[k];
    else out[k] = +out[k];
  });
  CAMPOS_TEXTO.forEach(k => { if (out[k] === '' || out[k] === null || out[k] === undefined) delete out[k]; });
  return out;
}
