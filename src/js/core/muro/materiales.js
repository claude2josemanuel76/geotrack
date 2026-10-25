/* ============================================================
   HINCA Suite · Muros de hormigón · Materiales
   ------------------------------------------------------------
   Hormigón y acero de armar según el Código Estructural (que en
   hormigón sigue el Eurocódigo 2): resistencias de cálculo,
   módulos, clases de exposición con su recubrimiento y su
   abertura de fisura máxima, barras y longitudes de anclaje.
   Unidades: MPa, mm.
   ============================================================ */

export const GAMMA_C = 1.5;     // hormigón, situación persistente
export const GAMMA_S = 1.15;    // acero de armar
export const ES = 200000;       // módulo del acero (MPa)
export const PESO_HA = 25;      // hormigón armado (kN/m³)

export const HORMIGONES = ['HA-25', 'HA-30', 'HA-35', 'HA-40', 'HA-45', 'HA-50'];

/** Propiedades de un hormigón por su designación («HA-30»). */
export function hormigon(nom) {
  const fck = parseFloat(String(nom).replace(/^\D+/, '')) || 25;
  const fcm = fck + 8;
  const fctm = 0.30 * Math.pow(fck, 2 / 3);          // fck ≤ 50
  const fctk05 = 0.7 * fctm;
  return {
    nom: 'HA-' + fck, fck, fcm, fctm, fctk05,
    Ecm: 22000 * Math.pow(fcm / 10, 0.3),
    fcd: fck / GAMMA_C,                               // αcc = 1
    fctd: fctk05 / GAMMA_C,                           // αct = 1
  };
}

export const ACEROS_ARMAR = [
  { id: 'B500S', fyk: 500 },
  { id: 'B500SD', fyk: 500 },
  { id: 'B400S', fyk: 400 },
];

export function acero(id) {
  const a = ACEROS_ARMAR.find(x => x.id === id) || ACEROS_ARMAR[0];
  return { ...a, fyd: a.fyk / GAMMA_S, Es: ES };
}

/* Clases de exposición: recubrimiento nominal (50 años, clase estructural
   S4: cmín,dur + Δc,dev de 10 mm) y abertura máxima de fisura en
   combinación casi permanente. */
export const AMBIENTES = [
  { id: 'XC1', nom: 'XC1 · seco o siempre sumergido', rec: 25, wmax: 0.4 },
  { id: 'XC2', nom: 'XC2 · húmedo, rara vez seco (contra el terreno)', rec: 35, wmax: 0.3 },
  { id: 'XC3', nom: 'XC3 · humedad moderada', rec: 35, wmax: 0.3 },
  { id: 'XC4', nom: 'XC4 · ciclos de humedad y secado', rec: 40, wmax: 0.3 },
  { id: 'XD1', nom: 'XD1 · cloruros no marinos, humedad moderada', rec: 45, wmax: 0.2 },
  { id: 'XS1', nom: 'XS1 · aire con sales marinas', rec: 45, wmax: 0.2 },
  { id: 'XA1', nom: 'XA1 · ataque químico débil', rec: 40, wmax: 0.2 },
];
export const ambiente = id => AMBIENTES.find(a => a.id === id) || AMBIENTES[1];

export const DIAMETROS = [8, 10, 12, 16, 20, 25, 32];
export const SEPARACIONES = [10, 12.5, 15, 17.5, 20, 25, 30];      // cm

export const areaBarra = phi => Math.PI * phi * phi / 4;            // mm²
export const masaBarra = phi => 0.0061654 * phi * phi;               // kg/m
/** Área por metro de un emparrillado de barras de φ (mm) cada s (cm). */
export const areaPorMetro = (phi, s) => areaBarra(phi) * 100 / s;    // mm²/m

/**
 * Longitud básica de anclaje lb,rqd = (φ/4)·σsd/fbd, con fbd = 2,25·η1·η2·fctd.
 * @param {number} phi   mm
 * @param {object} H     hormigón
 * @param {object} A     acero
 * @param {boolean} buena adherencia (η1 = 1) o mala (0,7)
 * @param {number} sigma tensión de la barra en el anclaje (por defecto fyd)
 */
export function anclajeBasico(phi, H, A, buena = true, sigma = null) {
  const eta1 = buena ? 1 : 0.7, eta2 = phi <= 32 ? 1 : (132 - phi) / 100;
  const fbd = 2.25 * eta1 * eta2 * H.fctd;
  return (phi / 4) * (sigma === null ? A.fyd : sigma) / fbd;          // mm
}

/** Anclaje de cálculo con patilla (α1 = 0,7) y su mínimo. */
export function anclajeConPatilla(phi, H, A, buena = true, fraccion = 1) {
  const lrqd = anclajeBasico(phi, H, A, buena) * Math.min(Math.max(fraccion, 0), 1);
  return Math.max(0.7 * lrqd, 0.3 * anclajeBasico(phi, H, A, buena), 10 * phi, 100);
}

/** Longitud de solape con el 100 % de las barras solapadas (α6 = 1,5). */
export function solape(phi, H, A, buena = true, fraccion = 1) {
  const lrqd = anclajeBasico(phi, H, A, buena) * Math.min(Math.max(fraccion, 0), 1);
  return Math.max(1.5 * lrqd, 0.3 * 1.5 * anclajeBasico(phi, H, A, buena), 15 * phi, 200);
}

/* Cuantías geométricas mínimas (tanto por uno de la sección bruta), tabla de
   cuantías mínimas del Código Estructural (antes EHE-08, tabla 42.3.5):
   · muro, armadura vertical: en la cara de tracción; en la opuesta se
     recomienda el 30 % de ella;
   · muro, armadura horizontal: total, repartida entre las dos caras; la
     mitad si hay juntas verticales de contracción a ≤ 7,5 m;
   · zapata: la mitad de la de losas en cada dirección y en cada cara. */
export function cuantiasMinimas(aceroId) {
  const b400 = aceroId === 'B400S';
  return {
    muroVertical: b400 ? 0.0012 : 0.0009,
    muroHorizontal: b400 ? 0.0040 : 0.0032,
    zapataCara: b400 ? 0.0010 : 0.0009,
  };
}
