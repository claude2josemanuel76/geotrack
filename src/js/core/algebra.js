/* ============================================================
   Álgebra lineal común (GT-12)
   Eliminación de Gauss con pivote parcial que no se calla ante un sistema singular:
   un pivote pequeño frente a la escala de su fila deja el sistema marcado como singular,
   y al final se mide el residuo relativo ‖K·x − F‖ / (‖K‖·‖x‖ + ‖F‖).
   ============================================================ */

/** Tolerancias: pivote relativo a la escala de su fila y residuo relativo admisible. */
export const TOL_ALGEBRA = { pivote: 1e-12, residuo: 1e-8 };

/**
 * Resuelve K·x = F (K densa, filas Float64Array o Array). No modifica K ni F.
 * @returns {{x: Float64Array, singular: boolean, residuo: number, pivoteMin: number, ok: boolean}}
 *   pivoteMin: el menor |pivote| / escala de su fila; ok = !singular && residuo ≤ TOL_ALGEBRA.residuo
 */
export function resolverDenso(K0, F0) {
  const n = F0.length;
  const K = Array.from({ length: n }, (_, i) => Float64Array.from(K0[i]));
  const F = Float64Array.from(F0);
  /* escala de cada fila: su mayor término (equilibrado implícito) */
  const esc = new Float64Array(n);
  for (let i = 0; i < n; i++) { let m = 0; for (let j = 0; j < n; j++) m = Math.max(m, Math.abs(K[i][j])); esc[i] = m; }
  const orden = Int32Array.from({ length: n }, (_, i) => i);
  let singular = false, pivoteMin = Infinity;
  for (let i = 0; i < n; i++) {
    let p = i, vp = -1;
    for (let r = i; r < n; r++) {
      const v = esc[orden[r]] > 0 ? Math.abs(K[r][i]) / esc[orden[r]] : 0;
      if (v > vp) { vp = v; p = r; }
    }
    if (p !== i) {
      const t = K[p]; K[p] = K[i]; K[i] = t;
      const v = F[p]; F[p] = F[i]; F[i] = v;
      const o = orden[p]; orden[p] = orden[i]; orden[i] = o;
    }
    pivoteMin = Math.min(pivoteMin, vp);
    if (!(vp > TOL_ALGEBRA.pivote)) { singular = true; continue; }
    const d = K[i][i];
    for (let r = i + 1; r < n; r++) {
      const fa = K[r][i] / d; if (!fa) continue;
      for (let c = i; c < n; c++) K[r][c] -= fa * K[i][c];
      F[r] -= fa * F[i];
    }
  }
  const x = new Float64Array(n);
  for (let i = n - 1; i >= 0; i--) {
    let s = F[i];
    for (let c = i + 1; c < n; c++) s -= K[i][c] * x[c];
    x[i] = esc[orden[i]] > 0 && Math.abs(K[i][i]) / esc[orden[i]] > TOL_ALGEBRA.pivote ? s / K[i][i] : 0;
  }
  /* residuo con la matriz original */
  let nr = 0, nk = 0, nx = 0, nf = 0;
  for (let i = 0; i < n; i++) {
    let s = -F0[i];
    for (let j = 0; j < n; j++) { s += K0[i][j] * x[j]; nk = Math.max(nk, Math.abs(K0[i][j])); }
    nr = Math.max(nr, Math.abs(s)); nx = Math.max(nx, Math.abs(x[i])); nf = Math.max(nf, Math.abs(F0[i]));
  }
  const residuo = nr / Math.max(nk * nx + nf, 1e-300);
  return { x, singular, residuo, pivoteMin, ok: !singular && residuo <= TOL_ALGEBRA.residuo };
}
