/* ============================================================
   HINCA Suite · Formas reales de los perfiles
   ------------------------------------------------------------
   De aquí salen tanto la sección del elemento como la coronación
   que se ve en la vista 3D, para que las dos dibujen lo mismo.

   Las tablestacas se describen por su poligonal en planta: es la
   sección del muro cortado por un plano horizontal, que es como
   las dan los catálogos. Los carriles, por su silueta en el plano
   vertical.
   ============================================================ */

/**
 * Poligonal en planta de una tablestaca, repetida nPasos veces.
 * Coordenadas en metros: u a lo largo del muro, v hacia el trasdós.
 * @returns {{pts: number[][], tipo: string}}
 */
export function plantaTablestaca(t, nPasos) {
  const b = (t ? t.b : 600) / 1000, h = (t ? t.h : 300) / 1000;
  const fam = ((t && (t.fam || t.serie)) || '').toLowerCase();
  const p = [], add = (u, v) => p.push([u, v]);

  if (fam.includes('omega')) {                        // sombrero, alas al trasdós
    for (let k = 0; k < nPasos; k++) {
      const o = k * b;
      add(o, -h / 2); add(o + 0.12 * b, -h / 2); add(o + 0.30 * b, h / 2);
      add(o + 0.70 * b, h / 2); add(o + 0.88 * b, -h / 2);
    }
    add(nPasos * b, -h / 2);
    return { pts: p, tipo: 'Omega (sombrero)' };
  }
  if (fam.includes('zeta') || fam.startsWith('az')) { // Z, enclavamiento en las alas
    for (let k = 0; k < nPasos; k++) {
      const o = k * b;
      if (k % 2 === 0) { add(o, -h / 2); add(o + 0.35 * b, -h / 2); add(o + 0.65 * b, h / 2); }
      else { add(o, h / 2); add(o + 0.35 * b, h / 2); add(o + 0.65 * b, -h / 2); }
    }
    add(nPasos * b, nPasos % 2 === 0 ? -h / 2 : h / 2);
    return { pts: p, tipo: 'Z (enclavamiento en las alas)' };
  }
  if (fam.includes('gu') || fam.includes('pu') || fam.includes('larssen')) {
    for (let k = 0; k < nPasos; k++) {
      const o = k * b, s = (k % 2 === 0) ? 1 : -1;
      add(o, 0); add(o + 0.20 * b, s * h / 2); add(o + 0.80 * b, s * h / 2);
    }
    add(nPasos * b, 0);
    return { pts: p, tipo: 'U (enclavamiento en el eje)' };
  }
  for (let k = 0; k < nPasos; k++) {                  // chapa KANALA o perfil ligero LP
    const o = k * b;
    add(o, -h / 2); add(o + 0.18 * b, h / 2); add(o + 0.82 * b, h / 2);
  }
  add(nPasos * b, -h / 2);
  return { pts: p, tipo: 'Trapecial (chapa o perfil ligero)' };
}

/**
 * Silueta de un carril en el plano vertical, centrada en el origen.
 * Proporciones tipo Vignole deducidas del canto y del ancho de patín.
 * Coordenadas en metros: u transversal, w vertical (positivo hacia arriba).
 * @returns {{pts: number[][], tipo: string}}
 */
export function seccionCarril(c) {
  const b = (c ? c.b : 150) / 1000;          // ancho del patín
  const h = (c ? c.h : 160) / 1000;          // canto total
  const bc = 0.52 * b;                       // ancho de cabeza
  const ec = 0.10 * b;                       // espesor del alma
  const hp = 0.13 * h;                       // altura del patín
  const hc = 0.28 * h;                       // altura de la cabeza
  const w0 = -h / 2;                         // cara inferior del patín

  /* medio contorno, de la base hacia arriba; luego se refleja */
  const medio = [
    [b / 2, w0],
    [b / 2, w0 + 0.45 * hp],
    [ec / 2 + 0.08 * b, w0 + hp],
    [ec / 2, w0 + hp + 0.18 * (h - hp - hc)],
    [ec / 2, w0 + hp + 0.82 * (h - hp - hc)],
    [bc / 2 + 0.03 * b, w0 + h - hc],
    [bc / 2, w0 + h - 0.72 * hc],
    [bc / 2 - 0.06 * b, w0 + h],
  ];
  const pts = [...medio, ...medio.slice().reverse().map(([u, w]) => [-u, w])];
  return { pts, tipo: 'Carril Vignole' };
}

/** Caja envolvente de una lista de puntos [[a,b], …]. */
export function envolvente(pts) {
  const xs = pts.map(p => p[0]), ys = pts.map(p => p[1]);
  return { x0: Math.min(...xs), x1: Math.max(...xs),
           y0: Math.min(...ys), y1: Math.max(...ys) };
}

/** Aclara (f > 1) u oscurece (f < 1) un color hexadecimal. */
export function tono(hex, f) {
  const n = parseInt(hex.slice(1), 16);
  const m = v => Math.max(0, Math.min(255, Math.round(v)));
  const r = m(((n >> 16) & 255) * f), g = m(((n >> 8) & 255) * f), b = m((n & 255) * f);
  return '#' + ((1 << 24) + (r << 16) + (g << 8) + b).toString(16).slice(1);
}
