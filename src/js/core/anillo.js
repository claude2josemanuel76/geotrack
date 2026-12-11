/* ============================================================
   HINCA Suite · El anillo del foso como pórtico cerrado
   ------------------------------------------------------------
   La viga de un nivel es un marco rectangular cerrado, cargado
   hacia dentro con la reacción q de la pared en sus cuatro lados.
   Los codales que cruzan el recinto y las escuadras de las
   esquinas son bielas que unen dos puntos del marco. Se resuelve
   por rigidez (barras de pórtico plano, flexión y axil), así que
   cada lado ve exactamente lo que tiene: el momento de esquina
   sale de la continuidad real con el lado perpendicular, sus
   codales incluidos, y el axil de cada lado es el que le llega de
   verdad, no el cortante de un lado sin apoyos.

   Codales y escuadras se toman como bielas muy rígidas, igual que
   la pared toma rígido cada nivel. Con eso los esfuerzos dependen
   de la geometría y no de la viga, y se calculan una sola vez.

   Ejes: u a lo largo de B, v a lo largo de L, como en la planta.
   Lados en el orden del recorrido: 0 (v = 0), 1 (u = B), 2 (v = L)
   y 3 (u = 0). Momentos en kN·m, axiles en kN, compresión +.
   ============================================================ */

const EI_REF = 1.2e5;     // kN·m², una HEB 400: solo cuenta la relación flexión/axil
const EA_REF = 4.2e6;     // kN
const EA_BIELA = 4.2e8;   // kN, codales y escuadras: prácticamente indeformables

/** Posiciones de los codales a lo largo de un lado, repartidos por igual.
    Con escuadras a d de la esquina, los vanos iguales van entre las escuadras:
    así el vano entre la escuadra y el primer codal no es el más largo, que
    era donde estaba el punto pésimo. */
export const posicionesCodales = (largo, n, d = 0) => {
  const a = d > 0 ? d : 0;
  return Array.from({ length: Math.max(0, n | 0) }, (_, k) => a + (largo - 2 * a) * (k + 1) / (n + 1));
};

/**
 * @param {object} o  { B, L, q, nB, nL, esc }  esc: distancia de la escuadra a la esquina (m), 0 sin escuadras
 * @returns {object} nudos con sus esfuerzos, bielas con su axil y lados resumidos
 */
export function resolverAnillo({ B, L, q, nB = 0, nL = 0, esc = 0 }) {
  const d = esc > 0 ? esc : 0;
  const vB = posicionesCodales(L, nB, d);  // codales que cruzan B: a lo largo de L
  const uL = posicionesCodales(B, nL, d);  // codales que cruzan L: a lo largo de B
  const per = 2 * (B + L);
  const paso = Math.max(0.2, per / 320);

  /* lados, con los puntos que han de ser nudo: apoyos de codales y escuadras */
  const lados = [
    { a: [0, 0], b: [B, 0], largo: B, apoyos: [...uL, ...(d ? [d, B - d] : [])] },
    { a: [B, 0], b: [B, L], largo: L, apoyos: [...vB, ...(d ? [d, L - d] : [])] },
    { a: [B, L], b: [0, L], largo: B, apoyos: [...uL.map(u => B - u), ...(d ? [d, B - d] : [])] },
    { a: [0, L], b: [0, 0], largo: L, apoyos: [...vB.map(v => L - v), ...(d ? [d, L - d] : [])] },
  ];
  const nudos = [];
  lados.forEach((ld, il) => {
    const n = Math.max(2, Math.ceil(ld.largo / paso));
    /* GT2-19: los puntos de reparto que caen a menos de un cuarto de paso de un apoyo se
       quitan (el apoyo es el nudo): antes quedaban tramos de décimas de milímetro, la
       rigidez 12·EI/l³ se disparaba y el sistema salía con momentos de 1e30 o más */
    const apo = ld.apoyos.filter(s => s > 1e-6 && s < ld.largo - 1e-6), tol = paso / 4;
    let ss = [];
    for (let i = 0; i < n; i++) {
      const s = ld.largo * i / n;
      if (i === 0 || !apo.some(p => Math.abs(p - s) < tol)) ss.push(s);
    }
    ss.push(...apo);
    ss = ss.sort((x, y) => x - y).filter((s, i, t) => !i || s - t[i - 1] > 1e-6);
    const apoyos = [0, ld.largo, ...ld.apoyos].sort((x, y) => x - y);
    ss.forEach(s => {
      const t = s / ld.largo;
      /* tramo entre apoyos que contiene el punto: su luz de pandeo en el plano */
      let a0 = 0, a1 = ld.largo;
      apoyos.forEach(p => { if (p <= s + 1e-6) a0 = Math.max(a0, p); if (p >= s - 1e-6 && p < a1 + 1e-9) a1 = Math.min(a1, p); });
      const enApoyo = apoyos.some(p => Math.abs(p - s) < 1e-6);
      if (enApoyo) {   // en un apoyo, el tramo más largo de los dos que llegan
        const antes = apoyos.filter(p => p < s - 1e-6).pop(), despues = apoyos.find(p => p > s + 1e-6);
        a0 = antes !== undefined ? antes : s; a1 = despues !== undefined ? despues : s;
        const izq = s - a0, der = a1 - s;
        if (izq >= der) a1 = s; else a0 = s;
      }
      nudos.push({ lado: il, s, u: ld.a[0] + t * (ld.b[0] - ld.a[0]), v: ld.a[1] + t * (ld.b[1] - ld.a[1]),
                   apoyo: enApoyo, esquina: s < 1e-6, tramo: a1 - a0 });
    });
  });
  const N = nudos.length, nd = 3 * N;
  const buscar = (u, v) => nudos.findIndex(p => Math.abs(p.u - u) < 1e-6 && Math.abs(p.v - v) < 1e-6);

  /* rigidez global, simétrica, en banda completa (las bielas la abren) */
  const K = new Float64Array(nd * nd), F = new Float64Array(nd);
  const barra = (i, j, ea, ei, w) => {
    const [x1, y1] = [nudos[i].u, nudos[i].v], [x2, y2] = [nudos[j].u, nudos[j].v];
    const l = Math.hypot(x2 - x1, y2 - y1), c = (x2 - x1) / l, s = (y2 - y1) / l;
    const a = ea / l, b12 = 12 * ei / l ** 3, b6 = 6 * ei / l ** 2, b4 = 4 * ei / l, b2 = 2 * ei / l;
    const k = [[a, 0, 0, -a, 0, 0], [0, b12, b6, 0, -b12, b6], [0, b6, b4, 0, -b6, b2],
               [-a, 0, 0, a, 0, 0], [0, -b12, -b6, 0, b12, -b6], [0, b6, b2, 0, -b6, b4]];
    const T = [[c, s, 0, 0, 0, 0], [-s, c, 0, 0, 0, 0], [0, 0, 1, 0, 0, 0],
               [0, 0, 0, c, s, 0], [0, 0, 0, -s, c, 0], [0, 0, 0, 0, 0, 1]];
    const g = [3 * i, 3 * i + 1, 3 * i + 2, 3 * j, 3 * j + 1, 3 * j + 2];
    const kT = k.map(r => T[0].map((_, bb) => r.reduce((t, v, m) => t + v * T[m][bb], 0)));
    for (let p = 0; p < 6; p++) for (let r = 0; r < 6; r++) {
      let t = 0; for (let m = 0; m < 6; m++) t += T[m][p] * kT[m][r];
      K[g[p] * nd + g[r]] += t;
    }
    const fl = w ? [0, w * l / 2, w * l * l / 12, 0, w * l / 2, -w * l * l / 12] : null;
    if (fl) for (let p = 0; p < 6; p++) { let t = 0; for (let m = 0; m < 6; m++) t += T[m][p] * fl[m]; F[g[p]] += t; }
    return { i, j, k, T, g, fl, l };
  };
  /* el recorrido es antihorario: la y local de cada barra mira hacia dentro */
  const vigas = nudos.map((_, i) => barra(i, (i + 1) % N, EA_REF, EI_REF, q));
  const bielas = [];
  vB.forEach(v => bielas.push({ tipo: 'codal', direccion: 'B', pos: v, e: barra(buscar(0, v), buscar(B, v), EA_BIELA, 1e-6) }));
  uL.forEach(u => bielas.push({ tipo: 'codal', direccion: 'L', pos: u, e: barra(buscar(u, 0), buscar(u, L), EA_BIELA, 1e-6) }));
  if (d) [[[d, 0], [0, d]], [[B - d, 0], [B, d]], [[B, L - d], [B - d, L]], [[d, L], [0, L - d]]]
    .forEach(([p1, p2], k) => bielas.push({ tipo: 'escuadra', esquina: k, e: barra(buscar(...p1), buscar(...p2), EA_BIELA, 1e-6) }));
  /* muelles despreciables que quitan el movimiento de sólido rígido: la carga está en equilibrio */
  for (let i = 0; i < nd; i++) K[i * nd + i] += 1e-3;

  /* Cholesky. GT2-19: un pivote que se anula frente a su diagonal (o no es finito) es un
     sistema singular o mal condicionado: se señala, no se tapa con un mínimo */
  let singular = false;
  for (let j = 0; j < nd; j++) {
    const fj = j * nd;
    const d0 = K[fj + j];
    let sum = d0;
    for (let k = 0; k < j; k++) sum -= K[fj + k] * K[fj + k];
    if (!(sum > 1e-12 * Math.abs(d0))) singular = true;
    const djj = Math.sqrt(Math.max(sum, 1e-30));
    K[fj + j] = djj;
    for (let i = j + 1; i < nd; i++) {
      const fi = i * nd;
      let t = K[fi + j];
      for (let k = 0; k < j; k++) t -= K[fi + k] * K[fj + k];
      K[fi + j] = t / djj;
    }
  }
  const y = new Float64Array(nd);
  for (let i = 0; i < nd; i++) { let t = F[i]; for (let k = 0; k < i; k++) t -= K[i * nd + k] * y[k]; y[i] = t / K[i * nd + i]; }
  const x = new Float64Array(nd);
  for (let i = nd - 1; i >= 0; i--) { let t = y[i]; for (let k = i + 1; k < nd; k++) t -= K[k * nd + i] * x[k]; x[i] = t / K[i * nd + i]; }

  const fuerzas = e => {
    const ug = e.g.map(k => x[k]);
    const ul = e.T.map(r => r.reduce((t, v, m) => t + v * ug[m], 0));
    const f = e.k.map(r => r.reduce((t, v, m) => t + v * ul[m], 0));
    if (e.fl) for (let p = 0; p < 6; p++) f[p] -= e.fl[p];
    return f;
  };
  vigas.forEach(e => {
    const f = fuerzas(e), n = nudos[e.i];
    n.M = Math.abs(f[2]); n.Mf = -f[2];   // Mf > 0: tracciona la cara interior
    n.N = f[0];                           // compresión positiva
    n.V = Math.abs(f[1]);
    /* 3.13.9: el cortante en el otro extremo del tramo; con la carga repartida difiere en
       q·l del de arranque y el mayor puede estar ahí */
    nudos[e.j].Vfin = Math.abs(f[4]);
  });
  const bi = bielas.map(({ e, ...b }) => ({ ...b, N: fuerzas(e)[0], longitud: e.l }));

  /* y los resultados, finitos */
  if (!x.every(Number.isFinite) || nudos.some(n => !Number.isFinite(n.M) || !Number.isFinite(n.N))) singular = true;
  return { nudos, bielas: bi, paso, d, singular };
}
