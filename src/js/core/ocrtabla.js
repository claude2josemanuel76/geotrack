/* ============================================================
   HINCA Suite · De las palabras de un OCR a una tabla
   ------------------------------------------------------------
   El reconocimiento óptico no devuelve una tabla: devuelve
   palabras con su caja. Rehacer las filas parece trivial —basta
   agrupar por la altura— y no lo es, por dos motivos:

   1 · EL PAPEL VIENE TORCIDO. Un escaneo a mano tiene medio
       grado o uno de giro. Sobre una hoja A4 eso son veinte o
       treinta píxeles de deriva de un borde al otro, más que el
       alto de una fila: agrupando por «y» a secas, la primera
       columna cae en una fila y la última en la siguiente. Hay
       que medir la inclinación y corregirla antes de agrupar.

   2 · LAS CELDAS LLEGAN SUELTAS. En una tabla con líneas, el
       motor agrupa cada celda como una «línea» propia, porque
       entre columna y columna hay mucho blanco. Eso en realidad
       viene bien: cada celda llega ya con su caja y no hay que
       adivinar dónde corta una columna.

   La inclinación se estima con la MEDIANA de las pendientes de
   las líneas largas —las de texto corrido, que las tablas casi
   siempre tienen arriba o abajo—, que es robusta frente a una
   línea mal reconocida.
   ============================================================ */

/** Palabras del OCR agrupadas en celdas, una por línea reconocida. */
export function celdasDeOcr(palabras) {
  const porLinea = new Map();
  (palabras || []).forEach(p => {
    if (!p || !p.t || !String(p.t).trim()) return;
    const l = p.l === undefined ? 0 : p.l;
    if (!porLinea.has(l)) porLinea.set(l, []);
    porLinea.get(l).push(p);
  });
  return [...porLinea.values()].map(ps => {
    const q = ps.slice().sort((a, b) => a.x - b.x);
    const x1 = Math.min(...q.map(p => p.x));
    const x2 = Math.max(...q.map(p => p.x + p.w));
    const y1 = Math.min(...q.map(p => p.y));
    const y2 = Math.max(...q.map(p => p.y + p.h));
    return { t: q.map(p => String(p.t).trim()).join(' '), x: x1, x2,
             y: (y1 + y2) / 2, h: Math.max(y2 - y1, 1), n: q.length };
  });
}

/**
 * Inclinación del papel, en pendiente (Δy/Δx). Se mide sobre las líneas de
 * varias palabras y suficientemente largas, y se toma la mediana.
 */
export function inclinacionDeOcr(palabras, minAncho = 150) {
  const porLinea = new Map();
  (palabras || []).forEach(p => {
    const l = p.l === undefined ? 0 : p.l;
    if (!porLinea.has(l)) porLinea.set(l, []);
    porLinea.get(l).push(p);
  });
  const pend = [];
  porLinea.forEach(ps => {
    if (ps.length < 5) return;
    const q = ps.slice().sort((a, b) => a.x - b.x);
    const a = q[0], b = q[q.length - 1];
    const dx = (b.x + b.w / 2) - (a.x + a.w / 2);
    if (dx < minAncho) return;
    pend.push(((b.y + b.h / 2) - (a.y + a.h / 2)) / dx);
  });
  if (!pend.length) return 0;
  pend.sort((x, y) => x - y);
  const m = pend.length >> 1;
  const med = pend.length % 2 ? pend[m] : (pend[m - 1] + pend[m]) / 2;
  /* Más de tres grados no es un escaneo torcido, es otra cosa: no se toca. */
  return Math.abs(med) < 0.055 ? med : 0;
}

/**
 * Agrupa las celdas en renglones.
 *
 * No vale con restar una inclinación única a toda la página: el caso peor no
 * es el folio torcido entero, sino el informe escrito a ordenador con la
 * tabla pegada DE FOTO en medio, donde el texto va recto y la tabla torcida.
 * Así que cada renglón se va encadenando de izquierda a derecha: una celda se
 * añade al renglón cuya última celda, prolongada con la pendiente que ese
 * mismo renglón lleve, pase más cerca de ella. Al ser la referencia local, da
 * igual cuánto gire cada trozo de la página, y hasta si gira de forma
 * irregular, como en un escaneo de libro abierto.
 */
function renglones(celdas, pendiente) {
  const tope = (x, m) => Math.max(-0.06, Math.min(0.06, x || m));

  const grupos = [];
  celdas.slice().sort((a, b) => a.x - b.x || a.y - b.y).forEach(c => {
    let mejor = null, dMejor = Infinity;
    grupos.forEach(g => {
      const u = g.cs[g.cs.length - 1];
      const dx = c.x - u.x;
      if (dx < 0) return;
      /* la pendiente propia del renglón solo vale si sus celdas están lo
         bastante separadas; con dos celdas pegadas sale un disparate */
      const brazo = u.x - g.cs[0].x;
      const p = brazo >= 150 ? tope((u.y - g.cs[0].y) / brazo, pendiente) : pendiente;
      const y = u.y + p * dx;
      /* se comparan las cajas, no los centros: dentro de una misma fila unas
         columnas van pegadas arriba y otras abajo, y por medio renglón de
         diferencia no se puede partir la fila */
      const solape = Math.min(c.y + c.h / 2, y + u.h / 2)
                   - Math.max(c.y - c.h / 2, y - u.h / 2);
      const d = Math.abs(c.y - y);
      if (solape > Math.min(c.h, u.h) * 0.15 && d < dMejor) { dMejor = d; mejor = g; }
    });
    if (mejor) mejor.cs.push(c);
    else grupos.push({ cs: [c] });
  });

  grupos.forEach(g => {
    g.cs.sort((a, b) => a.x - b.x);
    g.y = g.cs.reduce((s, c) => s + c.y, 0) / g.cs.length;
  });
  grupos.sort((a, b) => a.y - b.y);
  return grupos;
}

/** Celdas a filas de texto, corrigiendo antes la inclinación. */
export function filasDeCeldas(celdas, pendiente = 0) {
  if (!celdas || !celdas.length) return [];
  return renglones(celdas, pendiente).map(g => g.cs.map(c => c.t));
}

/**
 * Columnas de la tabla, por posición: se proyectan sobre el eje horizontal
 * las cajas de las celdas de los renglones que parecen tabulares y cada
 * mancha continua es una columna. Devuelve los intervalos [x, x2].
 */
export function columnasDe(grupos) {
  const cajas = [];
  grupos.filter(g => g.cs.length >= 3)
    .forEach(g => g.cs.forEach(c => cajas.push([c.x, c.x2])));
  if (cajas.length < 6) return [];
  cajas.sort((a, b) => a[0] - b[0]);
  const bandas = [];
  cajas.forEach(([a, b]) => {
    const u = bandas[bandas.length - 1];
    if (u && a < u[1]) u[1] = Math.max(u[1], b);
    else bandas.push([a, b]);
  });
  return bandas;
}

/**
 * De las palabras del OCR a filas de celdas.
 *
 * El OCR se deja celdas por el camino: un «0» suelto, una raya de «sin
 * dato», el rótulo de una columna. Si las filas se emparejaran por el orden
 * de lectura, un hueco correría todas las columnas siguientes y la tabla
 * saldría descuadrada. Por eso las columnas se deducen de la POSICIÓN —las
 * celdas de una tabla están alineadas en vertical— y cada fila se devuelve
 * con una casilla por columna, vacía donde el OCR no leyó nada.
 */
export function filasDeOcr(ocr) {
  const palabras = (ocr && ocr.palabras) || [];
  const pend = inclinacionDeOcr(palabras);
  const celdas = celdasDeOcr(palabras);
  const salida = { filas: [], columnas: [], pendiente: pend,
                   grados: Math.atan(pend) * 180 / Math.PI };
  if (!celdas.length) return salida;

  const grupos = renglones(celdas, pend);
  const bandas = columnasDe(grupos);
  salida.columnas = bandas;
  if (bandas.length < 3) {
    salida.filas = grupos.map(g => g.cs.map(c => c.t));
    return salida;
  }

  const banda = c => {
    let mejor = -1, solapeMax = 0;
    bandas.forEach(([a, b], i) => {
      const s = Math.min(c.x2, b) - Math.max(c.x, a);
      if (s > solapeMax) { solapeMax = s; mejor = i; }
    });
    return mejor;
  };

  salida.filas = grupos.map(g => {
    /* los renglones de texto corrido no son tabla: se dejan de una pieza */
    if (g.cs.length < 2) return g.cs.map(c => c.t);
    const fila = bandas.map(() => '');
    g.cs.forEach(c => {
      const i = banda(c);
      if (i < 0) return;
      fila[i] = fila[i] ? fila[i] + ' ' + c.t : c.t;
    });
    return fila;
  });
  return salida;
}
