/* ============================================================
   HINCA Suite · Losas · Asiento de consolidación en arcillas
   ------------------------------------------------------------
   El modelo de placa da el asiento con el módulo de deformación
   del terreno. En los estratos cohesivos de los que se conoce el
   índice de compresión Cc (y e0, y si se quiere OCR y Cs), el
   asiento a largo plazo se estima además por el método edométrico,
   con el incremento de tensión que produce bajo cada punto la
   presión de contacto casi permanente (neta de la tensión previa
   a la cota de apoyo), repartida en profundidad con Boussinesq:

     s = Σ Cs/(1+e0)·Δz·log(σ′p/σ′0) + Cc/(1+e0)·Δz·log(σ′f/σ′p)

   con σ′p = OCR·σ′0 (si σ′f no llega a σ′p, solo el primer
   término, con σ′f). De ese mismo estrato se quita lo que le
   corresponde en el modelo elástico, Δσ·Δz/Eoed, y si lo
   edométrico es mayor, la diferencia se suma al asiento del
   modelo. Si la carga supera la presión de preconsolidación, el
   CTE (F.1.2.4) pide un estudio especializado: se avisa.
   ============================================================ */
import { deformabilidad, tensionPrevia, tensionEsquina } from './subsuelo.js';

/* incremento de tensión vertical a la profundidad z bajo (x, y) por un
   rectángulo [x0, x1] × [y0, y1] con presión q: superposición de esquinas */
function rectangulo(q, x0, x1, y0, y1, x, y, z) {
  const sgn = (a, b) => (b >= a ? 1 : -1);
  let s = 0;
  for (const [xa, sx] of [[x1, 1], [x0, -1]]) for (const [ya, sy] of [[y1, 1], [y0, -1]]) {
    const B = Math.abs(xa - x), L = Math.abs(ya - y);
    if (B < 1e-9 || L < 1e-9) continue;
    s += sx * sy * sgn(x, xa) * sgn(y, ya) * tensionEsquina(q, B, L, z);
  }
  return s;
}

/**
 * Corrección del asiento por consolidación en los puntos dados.
 * @param {object} o
 *   malla      la de la losa (elementos con frac)
 *   presion    Float64Array por elemento: presión de contacto casi permanente (kPa)
 *   estratos, nf (m bajo la superficie), D (cota de apoyo, m)
 *   puntos     [{x, y, w (asiento del modelo, m), nombre}]
 * @returns {{puntos: [{..., sOed, sEl, ds, wLp}], estratos: string[], superaSigmaP: string[]}}
 */
export function consolidacion({ malla, presion, estratos, nf, D, puntos }) {
  const arcillas = estratos.filter(s => s.dr === 'coh' && +s.Cc > 0 && +s.e0 > 0);
  if (!arcillas.length) return null;
  const s0D = tensionPrevia(estratos, nf, D).efectiva;
  /* presión neta de cada elemento sobre la tensión previa a la cota de apoyo */
  const elems = malla.elementos.map((e, ie) => ({ e, qn: (presion[ie] - s0D) * (e.frac ?? 1) }));
  const base = [];
  let z = 0;
  estratos.forEach((s, i) => {
    const za = z, zb = i === estratos.length - 1 ? Math.max(z + (+s.e || 0), D + 30) : z + (+s.e || 0);
    z += +s.e || 0;
    if (s.dr === 'coh' && +s.Cc > 0 && +s.e0 > 0 && zb > D) base.push({ s, za: Math.max(za, D), zb });
  });
  const superan = new Set();
  const salida = puntos.map(P => {
    let sOed = 0, sEl = 0;
    for (const { s, za, zb } of base) {
      const n = Math.max(4, Math.ceil((zb - za) / 0.5)), dz = (zb - za) / n;
      const Cc = +s.Cc, Cs = +s.Cs > 0 ? +s.Cs : Cc / 6, e0 = +s.e0, OCR = +s.OCR >= 1 ? +s.OCR : 1;
      const def = deformabilidad(s), E = def.E * 1000, nu = def.nu;
      const Eoed = E * (1 - nu) / ((1 + nu) * (1 - 2 * nu));
      for (let k = 0; k < n; k++) {
        const zz = za + (k + 0.5) * dz, prof = zz - D;
        let ds = 0;
        for (const { e, qn } of elems) {
          if (qn === 0) continue;
          ds += rectangulo(qn, e.x0, e.x0 + e.a, e.y0, e.y0 + e.b, P.x, P.y, prof);
        }
        const s0 = tensionPrevia(estratos, nf, zz).efectiva;
        if (!(ds > 0) || !(s0 > 0)) continue;
        /* hasta donde el incremento ya no pasa del 10 % de la tensión previa */
        if (ds < 0.1 * s0 && prof > 2) break;
        const sf = s0 + ds, sp = OCR * s0;
        sOed += sf <= sp ? Cs / (1 + e0) * dz * Math.log10(sf / s0)
          : Cs / (1 + e0) * dz * Math.log10(sp / s0) + Cc / (1 + e0) * dz * Math.log10(sf / sp);
        if (sf > sp) superan.add(s.n);
        sEl += ds * dz / Eoed;
      }
    }
    const ds = Math.max(sOed - sEl, 0);
    return { ...P, sOed, sEl, ds, wLp: P.w + ds };
  });
  return { puntos: salida, estratos: base.map(b => b.s.n), superaSigmaP: [...superan] };
}

