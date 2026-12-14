/* ============================================================
   GeoTrack · Viga continua de atado (geometría compartida)
   ------------------------------------------------------------
   La viga de atado de una pantalla corrida apoya en los codales o
   tirantes, a paso s, a lo largo de la longitud L de la pantalla:
   n apoyos centrados con vuelos iguales en los dos extremos y la
   reacción del muro, q por metro, en toda la longitud. La usan la
   propia viga (momentos y cortante, Auditoría VIII) y las piezas
   que la sujetan (la reacción de cada apoyo, Auditoría IX): un
   tirante o un codal recibe la reacción de su apoyo, que en una
   viga continua no es q·s.
   ============================================================ */

/* VIII-08 (Auditoría VIII): cuántos apoyos caben en L a paso s, sin que la coma flotante sume uno
   (8,40 / 1,40 son 6, no 7) ni pierda el centímetro de más (8,41 / 1,40 son 7) */
export const numeroApoyos = (L, s) => Math.max(1, Math.ceil(Math.round((L / s) * 1e6) / 1e6));

/**
 * VIII-02 (Auditoría VIII, criterio del usuario): la viga de atado como viga continua de verdad.
 * n apoyos (tirantes o codales) a paso s, centrados en la longitud L del muro, con vuelos iguales
 * a = (L − (n − 1)·s)/2 en los dos extremos y la carga q en toda la longitud. Momentos en los
 * apoyos por la ecuación de los tres momentos (vanos iguales, EI constante): M0 = M(n−1) = −q·a²/2
 * y M(i−1) + 4·M(i) + M(i+1) = −q·s²/2. Devuelve el momento negativo mayor (apoyos y arranque de
 * los vuelos), el positivo mayor (vanos) y el cortante mayor, con su posición.
 */
export function vigaContinua(q, s, L) {
  const n = numeroApoyos(L, s), a = Math.max(0, (L - (n - 1) * s) / 2);
  const Ms = new Array(n).fill(0);
  Ms[0] = -q * a * a / 2; Ms[n - 1] = -q * a * a / 2;
  if (n > 2) {
    /* tridiagonal (Thomas) para los apoyos interiores 1..n−2 */
    const m = n - 2, cp = new Array(m), dp = new Array(m);
    for (let k = 0; k < m; k++) {
      let d = -q * s * s / 2;
      if (k === 0) d -= Ms[0];
      if (k === m - 1) d -= Ms[n - 1];
      const den = 4 - (k ? cp[k - 1] : 0);
      cp[k] = 1 / den; dp[k] = (d - (k ? dp[k - 1] : 0)) / den;
    }
    for (let k = m - 1; k >= 0; k--) Ms[k + 1] = dp[k] - (k < m - 1 ? cp[k] * Ms[k + 2] : 0);
  }
  let Mneg = q * a * a / 2, Mpos = 0, V = q * a, enV = a > 0 ? 'arranque del vuelo' : '—';
  Ms.forEach(x => { if (-x > Mneg) Mneg = -x; });
  for (let i = 0; i < n - 1; i++) {
    const Ml = Ms[i], Mr = Ms[i + 1], x = Math.min(Math.max(s / 2 + (Mr - Ml) / (q * s || 1e-12), 0), s);
    Mpos = Math.max(Mpos, Ml + (Mr - Ml) * x / s + q * x * (s - x) / 2);
    const Vl = Math.abs((Mr - Ml) / s + q * s / 2), Vr = Math.abs((Mr - Ml) / s - q * s / 2);
    if (Math.max(Vl, Vr) > V + 1e-12) { V = Math.max(Vl, Vr); enV = 'apoyo ' + (Vl >= Vr ? i + 1 : i + 2) + ' de ' + n; }
  }
  return { n, a, L, Mapoyo: Mneg, Mvano: Mpos, M: Math.max(Mneg, Mpos), V, enV, Msoporte: Ms };
}

/**
 * IX-01 (Auditoría IX): reacción de cada apoyo de la viga continua. Por vano, en sus extremos,
 * q·s/2 ± (M[i+1] − M[i])/s (momentos de apoyo de vigaContinua, negativos los de apoyo); los
 * vuelos suman q·a en el apoyo extremo. Con un único apoyo, q·L. Cumple ΣR = q·L y, por simetría,
 * ΣR·x = q·L²/2 con x desde el extremo libre izquierdo.
 */
export function reaccionesViga(q, s, L) {
  const v = vigaContinua(q, s, L), n = v.n, M = v.Msoporte;
  const R = new Array(n).fill(0), x = R.map((_, i) => v.a + i * s);
  if (n === 1) R[0] = q * L;
  else {
    for (let i = 0; i < n - 1; i++) {
      const d = (M[i + 1] - M[i]) / s;
      R[i] += q * s / 2 + d; R[i + 1] += q * s / 2 - d;
    }
    R[0] += q * v.a; R[n - 1] += q * v.a;
  }
  let iMax = 0;
  R.forEach((r, i) => { if (r > R[iMax] + 1e-9) iMax = i; });
  return { n, a: v.a, L, s, q, R, x, max: R[iMax], iMax };
}

/**
 * Cuánto recibe la pieza más cargada frente a q·s (≥ 1: q·s se conserva como mínimo, por la
 * envolvente con el tramo interior). Solo depende de la geometría: s y L. Sin longitud, 1, con
 * el alcance declarado (tramo interior).
 */
export function factorApoyo(s, L) {
  if (!(L > 0) || !(s > 0)) return { f: 1, n: null, iMax: null, R: null };
  const r = reaccionesViga(1, s, L);
  return { f: Math.max(1, r.max / s), n: r.n, iMax: r.iMax, a: r.a, R: r.R.map(x => x / s) };
}
