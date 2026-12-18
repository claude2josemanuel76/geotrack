/* ============================================================
   GeoTrack · Pintor 3D común (3.20.0)
   ------------------------------------------------------------
   Las cinco perspectivas (pantalla, foso, muro, zapata y losa)
   pintan con este mismo motor.

   1 · ORDEN EXACTO. Antes cada cara se pintaba por capas fijas
       («orden») y, dentro de cada capa, por su distancia media a la
       cámara. Las capas solo valían para la vista de partida: al
       girar, los codales se veían a través de la pared, los tirantes
       por delante de la pantalla y el terreno cortaba la losa en
       tiras. Aquí las caras se ordenan con un árbol BSP: cada cara
       parte en dos a las que la cruzan, y el recorrido del árbol
       desde el ojo da el orden de atrás hacia delante sin un solo
       error, desde cualquier ángulo. Las transparencias se mezclan
       entonces en el orden correcto.

   2 · SOLO LAS ARISTAS DE VERDAD. Los trozos que salen de partir
       caras (y de triangular las cóncavas) no llevan arista: se ven
       las aristas del sólido y no una cuadrícula.

   3 · LÍNEAS EN EL MISMO ORDEN. Las líneas 3D (ejes de flechas,
       nivel freático, coronación) entran en el árbol como segmentos
       y quedan tapadas por lo que tengan delante.

   4 · RÓTULOS Y COTAS SIN MONTARSE. Van encima del dibujo, pero:
       un rótulo cuyo punto queda tapado se retira; los que chocan se
       apartan y se unen a su punto con una línea fina; ninguno se
       sale del marco; y una cota se pone en la primera de sus
       posiciones posibles que se vea entera, y no se dibuja si en
       ese ángulo queda tan escorzada que no se puede leer.
   ============================================================ */

const EPS = 1e-6;
const n1 = v => v.toFixed(1);
const esc = s => String(s).replace(/[&<>"]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
const resta = (a, b) => [a[0] - b[0], a[1] - b[1], a[2] - b[2]];
const prod = (a, b) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
const cruz = (a, b) => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]];
const unit = v => { const l = Math.hypot(v[0], v[1], v[2]) || 1; return [v[0] / l, v[1] / l, v[2] / l]; };
const mezcla = (a, b, t) => [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t, a[2] + (b[2] - a[2]) * t];

/* ---------------- planos y polígonos ---------------- */

/** Normal de Newell (robusta con polígonos de muchos lados o casi degenerados). */
function newell(P) {
  let x = 0, y = 0, z = 0;
  for (let i = 0; i < P.length; i++) {
    const a = P[i], b = P[(i + 1) % P.length];
    x += (a[1] - b[1]) * (a[2] + b[2]);
    y += (a[2] - b[2]) * (a[0] + b[0]);
    z += (a[0] - b[0]) * (a[1] + b[1]);
  }
  const l = Math.hypot(x, y, z);
  return l > 1e-12 ? [x / l, y / l, z / l] : null;
}

/** Coordenadas 2D del polígono en su plano (se descarta el eje dominante de la normal). */
function en2D(P, n) {
  const ax = Math.abs(n[0]), ay = Math.abs(n[1]), az = Math.abs(n[2]);
  const k = ax >= ay && ax >= az ? 0 : ay >= az ? 1 : 2;
  const i = (k + 1) % 3, j = (k + 2) % 3;
  const s = n[k] >= 0 ? 1 : -1;            // mantiene el sentido antihorario visto desde la normal
  return P.map(p => [p[i], s * p[j]]);
}

const area2 = Q => Q.reduce((a, p, i) => { const q = Q[(i + 1) % Q.length]; return a + p[0] * q[1] - q[0] * p[1]; }, 0) / 2;
const giro = (a, b, c) => (b[0] - a[0]) * (c[1] - a[1]) - (b[1] - a[1]) * (c[0] - a[0]);

function esConvexo(Q) {
  let sg = 0;
  for (let i = 0; i < Q.length; i++) {
    const g = giro(Q[i], Q[(i + 1) % Q.length], Q[(i + 2) % Q.length]);
    if (Math.abs(g) < 1e-12) continue;
    if (!sg) sg = Math.sign(g); else if (Math.sign(g) !== sg) return false;
  }
  return true;
}

const dentroTri = (p, a, b, c) => {
  const d1 = giro(a, b, p), d2 = giro(b, c, p), d3 = giro(c, a, p);
  return !((d1 < -1e-12 || d2 < -1e-12 || d3 < -1e-12) && (d1 > 1e-12 || d2 > 1e-12 || d3 > 1e-12));
};

/**
 * Triangulación por orejas de un polígono cóncavo. Devuelve trozos {P, E}: E[i] dice si el
 * lado P[i]→P[i+1] es un lado del polígono original (lleva arista) o una diagonal (no).
 */
function orejas(P, E) {
  const n0 = P.length;
  let Q = en2D(P, newell(P) || [0, 0, 1]);
  let idx = P.map((_, i) => i);
  if (area2(Q) < 0) { idx.reverse(); }
  const lado = (a, b) => (b === (a + 1) % n0 ? E[a] : a === (b + 1) % n0 ? E[b] : false);
  const out = [];
  let guarda = 0;
  while (idx.length > 3 && guarda++ < 10000) {
    let hecho = false;
    for (let k = 0; k < idx.length; k++) {
      const ia = idx[(k + idx.length - 1) % idx.length], ib = idx[k], ic = idx[(k + 1) % idx.length];
      const a = Q[ia], b = Q[ib], c = Q[ic];
      if (giro(a, b, c) <= 1e-12) continue;
      if (idx.some(j => j !== ia && j !== ib && j !== ic && dentroTri(Q[j], a, b, c))) continue;
      out.push({ P: [P[ia], P[ib], P[ic]], E: [lado(ia, ib), lado(ib, ic), lado(ic, ia)] });
      idx.splice(k, 1);
      hecho = true;
      break;
    }
    if (!hecho) break;                     // polígono raro: lo que quede, en abanico
  }
  for (let k = 1; k + 1 < idx.length; k++) {
    const ia = idx[0], ib = idx[k], ic = idx[k + 1];
    out.push({ P: [P[ia], P[ib], P[ic]], E: [k === 1 ? lado(ia, ib) : false, lado(ib, ic), k + 2 === idx.length ? lado(ic, ia) : false] });
  }
  return out;
}

/* ---------------- árbol BSP ---------------- */

function clasifica(P, n, d) {
  let fr = 0, bk = 0;
  const s = P.map(p => { const v = prod(n, p) - d; if (v > EPS) fr++; else if (v < -EPS) bk++; return v; });
  return { s, fr, bk };
}

/**
 * Parte un trozo convexo por un plano (s: distancia firmada de cada vértice). Cada vértice de
 * salida lleva la marca del lado que sale de él: si va por un lado original, la de ese lado;
 * si va por el corte, ninguna (el corte no es una arista del sólido).
 */
function partir(t, s) {
  const F = [], FE = [], B = [], BE = [];
  const P = t.P, n = P.length;
  const cl = v => (v > EPS ? 1 : v < -EPS ? -1 : 0);
  for (let i = 0; i < n; i++) {
    const a = P[i], b = P[(i + 1) % n], ca = cl(s[i]), cb = cl(s[(i + 1) % n]), e = t.E[i];
    if (ca >= 0) { F.push(a); FE.push(cb >= 0 || ca > 0 ? e : false); }
    if (ca <= 0) { B.push(a); BE.push(cb <= 0 || ca < 0 ? e : false); }
    if (ca * cb < 0) {
      const q = mezcla(a, b, s[i] / (s[i] - s[(i + 1) % n]));
      F.push(q); FE.push(ca > 0 ? false : e);
      B.push(q); BE.push(ca < 0 ? false : e);
    }
  }
  const limpio = (Q, QE) => {
    const R = [], RE = [];
    Q.forEach((p, i) => {
      const prev = R[R.length - 1];
      if (prev && Math.hypot(p[0] - prev[0], p[1] - prev[1], p[2] - prev[2]) < 1e-9) { RE[RE.length - 1] = QE[i]; return; }
      R.push(p); RE.push(QE[i]);
    });
    while (R.length > 1 && Math.hypot(...resta(R[0], R[R.length - 1])) < 1e-9) { R.pop(); RE.pop(); }
    return R.length >= 3 ? { ...t, P: R, E: RE } : null;
  };
  return [limpio(F, FE), limpio(B, BE)];
}

function construir(trozos, segs) {
  /* pila explícita: con un millar de caras la recursión es profunda */
  const raiz = { t: trozos, s: segs };
  const pila = [raiz];
  while (pila.length) {
    const nodo = pila.pop();
    const T = nodo.t, S = nodo.s;
    delete nodo.t; delete nodo.s;
    if (!T.length) { nodo.hoja = S; continue; }
    /* el plano divisor: entre unos cuantos candidatos, el que menos parte y mejor reparte */
    let mejor = 0;
    if (T.length > 2) {
      const K = Math.min(T.length, 10), paso = T.length / K;
      let pMejor = Infinity;
      for (let k = 0; k < K; k++) {
        const c = T[Math.floor(k * paso)];
        let partes = 0, fr = 0, bk = 0;
        for (let q = 0; q < T.length; q += Math.max(1, Math.floor(T.length / 60))) {
          const r = clasifica(T[q].P, c.n, c.d);
          if (r.fr && r.bk) partes++; else if (r.fr) fr++; else if (r.bk) bk++;
        }
        const p = partes * 6 + Math.abs(fr - bk);
        if (p < pMejor) { pMejor = p; mejor = Math.floor(k * paso); }
      }
    }
    const div = T[mejor];
    nodo.n = div.n; nodo.d = div.d;
    nodo.en = [div]; nodo.segEn = [];
    const fT = [], bT = [], fS = [], bS = [];
    T.forEach((t, i) => {
      if (i === mejor) return;
      const r = clasifica(t.P, div.n, div.d);
      if (!r.fr && !r.bk) nodo.en.push(t);
      else if (!r.bk) fT.push(t);
      else if (!r.fr) bT.push(t);
      else {
        const [f, b] = partir(t, r.s);
        if (f) fT.push(f);
        if (b) bT.push(b);
      }
    });
    S.forEach(sg => {
      const sa = prod(div.n, sg.a) - div.d, sb = prod(div.n, sg.b) - div.d;
      const ca = sa > EPS ? 1 : sa < -EPS ? -1 : 0, cb = sb > EPS ? 1 : sb < -EPS ? -1 : 0;
      if (!ca && !cb) nodo.segEn.push(sg);
      else if (ca >= 0 && cb >= 0) fS.push(sg);
      else if (ca <= 0 && cb <= 0) bS.push(sg);
      else {
        const q = mezcla(sg.a, sg.b, sa / (sa - sb));
        const s1 = { ...sg, a: sg.a, b: q }, s2 = { ...sg, a: q, b: sg.b };
        (ca > 0 ? fS : bS).push(s1);
        (cb > 0 ? fS : bS).push(s2);
      }
    });
    /* lo coplanario, en el orden en que llegó (la capa decide entre caras superpuestas) */
    nodo.en.sort((a, b) => (a.capa || 0) - (b.capa || 0) || a.k - b.k);
    nodo.fr = { t: fT, s: fS }; nodo.bk = { t: bT, s: bS };
    pila.push(nodo.fr, nodo.bk);
  }
  return raiz;
}

function recorrer(raiz, ojo, emitir) {
  /* de atrás hacia delante, también sin recursión */
  const pila = [[raiz, 0]];
  while (pila.length) {
    const [nodo, fase] = pila.pop();
    if (!nodo) continue;
    if (nodo.hoja) { nodo.hoja.forEach(sg => emitir(null, sg)); continue; }
    const delante = prod(nodo.n, ojo) - nodo.d > 0;
    const lejos = delante ? nodo.bk : nodo.fr, cerca = delante ? nodo.fr : nodo.bk;
    if (fase === 0) {
      pila.push([nodo, 1]);
      pila.push([lejos, 0]);
    } else {
      nodo.en.forEach(t => emitir(t, null));
      nodo.segEn.forEach(sg => emitir(null, sg));
      pila.push([cerca, 0]);
    }
  }
}

/* ---------------- escena ---------------- */

/**
 * Prepara una escena: descarta las caras que dan la espalda al ojo, trocea las cóncavas y
 * construye el árbol. Devuelve lo que hace falta para pintar y para saber qué se ve.
 * @param {object[]} caras  {pts, nor?, fill, op?, trazo?, aristas?: boolean[]|boolean, dosCaras?, capa?, ancho?}
 * @param {object[]} lineas {a, b, color, ancho?, discontinua?, op?}
 * @param {number[]} ojo    posición de la cámara
 */
export function prepararEscena(caras, lineas, ojo) {
  const trozos = [], visibles = [];
  let k = 0;
  caras.forEach(c => {
    if (!c || !c.pts || c.pts.length < 3) return;
    const n = newell(c.pts);
    if (!n) return;
    const g = c.pts.reduce((a, p) => [a[0] + p[0], a[1] + p[1], a[2] + p[2]], [0, 0, 0]).map(v => v / c.pts.length);
    /* la cara mira al ojo si su normal declarada (o la geométrica) apunta hacia él */
    const nd = c.nor || n;
    if (!c.dosCaras && prod(nd, resta(ojo, g)) <= 1e-9) return;
    const d = prod(n, c.pts[0]);
    const E0 = Array.isArray(c.aristas) ? c.aristas : c.pts.map(() => c.aristas !== false && c.trazo !== 'none');
    visibles.push({ c, n, d });
    const base = { c, n, d, capa: c.capa || 0 };
    const Q = en2D(c.pts, n);
    const piezas = esConvexo(Q) ? [{ P: c.pts.slice(), E: E0.slice() }] : orejas(c.pts, E0);
    piezas.forEach(p => trozos.push({ ...base, P: p.P, E: p.E, k: k++ }));
  });
  const segs = (lineas || []).filter(l => l && l.a && l.b).map(l => ({ ...l, l }));
  return { arbol: construir(trozos, segs), visibles, ojo, nTrozos: trozos.length };
}

/** ¿Tapa algo opaco el punto p visto desde el ojo? (rayo contra las caras que miran al ojo) */
/* 3.20.3: umbral 0,7 (antes 0,6): el terreno transparente pasa a 0,62 y no debe ocultar rótulos ni cotas */
export function tapado(E, p, opMin = 0.7) {
  const o = E.ojo, dir = resta(p, o);
  for (const v of E.visibles) {
    const c = v.c;
    if ((c.op ?? 1) < opMin || c.noTapa) continue;
    const den = prod(v.n, dir);
    if (Math.abs(den) < 1e-12) continue;
    const t = (v.d - prod(v.n, o)) / den;
    if (t <= 1e-4 || t >= 0.985) continue;
    const q = mezcla(o, p, t);
    /* ¿dentro del polígono? en 2D, por paridad */
    const Q = en2D(c.pts, v.n), [x, y] = en2D([q], v.n)[0];
    let dentro = false;
    for (let i = 0, j = Q.length - 1; i < Q.length; j = i++) {
      if ((Q[i][1] > y) !== (Q[j][1] > y) && x < (Q[j][0] - Q[i][0]) * (y - Q[i][1]) / (Q[j][1] - Q[i][1]) + Q[i][0]) dentro = !dentro;
    }
    if (dentro) return true;
  }
  return false;
}

/**
 * Pinta la escena ya preparada. pr lleva un punto 3D a la lámina.
 * Las caras opacas llevan un trazo de su propio color para tapar las costuras entre trozos.
 */
/* la última escena pintada, para las pruebas de oclusión (test/oclusion3d.test.mjs) */
let ultima = null;
export const ultimaEscena = () => ultima;

/** Los trozos de cara en el orden en que se pintan, de atrás hacia delante: [{c, P}]. */
export function ordenPintado(E) {
  const out = [];
  recorrer(E.arbol, E.ojo, t => { if (t) out.push({ c: t.c, P: t.P }); });
  return out;
}

export function pintarEscena(E, pr) {
  ultima = { E, pr };
  let s = '';
  const pts = P => P.map(p => { const q = pr(p); return n1(q[0]) + ',' + n1(q[1]); }).join(' ');
  recorrer(E.arbol, E.ojo, (t, sg) => {
    if (t) {
      const c = t.c, op = c.op ?? 1, opaca = op >= 0.999;
      const trazo = c.trazo && c.trazo !== 'none' ? c.trazo : null;
      const todas = t.E.every(Boolean);
      const anchoA = c.ancho || 0.55;
      if (todas && trazo) {
        s += `<polygon points="${pts(t.P)}" fill="${c.fill}"${opaca ? '' : ` fill-opacity="${op}"`} stroke="${trazo}" stroke-width="${anchoA}" stroke-linejoin="round"/>`;
        return;
      }
      /* costura: en opaco, un trazo fino del color de la cara; en translúcido, nada (doblaría la opacidad) */
      s += `<polygon points="${pts(t.P)}" fill="${c.fill}"`
         + (opaca ? ` stroke="${c.costura || c.fill}" stroke-width="0.7" stroke-linejoin="round"` : ` fill-opacity="${op}"`) + '/>';
      if (trazo && t.E.some(Boolean)) {
        let d = '';
        t.P.forEach((p, i) => {
          if (!t.E[i]) return;
          const a = pr(p), b = pr(t.P[(i + 1) % t.P.length]);
          d += `M${n1(a[0])} ${n1(a[1])}L${n1(b[0])} ${n1(b[1])}`;
        });
        s += `<path d="${d}" fill="none" stroke="${trazo}" stroke-width="${anchoA}" stroke-linecap="round"/>`;
      }
    } else if (sg) {
      const a = pr(sg.a), b = pr(sg.b);
      s += `<line x1="${n1(a[0])}" y1="${n1(a[1])}" x2="${n1(b[0])}" y2="${n1(b[1])}" stroke="${sg.color || '#2f5f96'}"`
         + ` stroke-width="${sg.ancho || 1.2}"${sg.discontinua ? ` stroke-dasharray="${sg.discontinua === true ? '6 3' : sg.discontinua}"` : ''}`
         + `${sg.op != null && sg.op < 1 ? ` stroke-opacity="${sg.op}"` : ''} stroke-linecap="${sg.cap || 'round'}"/>`;
    }
  });
  return s;
}

/* ---------------- rótulos y cotas ---------------- */

const anchoTexto = (t, tam, peso) => String(t).length * tam * (peso >= 600 ? 0.58 : 0.54);

/**
 * Coloca los rótulos sin que se monten ni se salgan del marco.
 * Cada rótulo: {x, y, t, tam?, color?, peso?, anc?, prio?, lineas?: [texto 2.ª línea…], guia?: bool}
 * Los ya ocupados (cotas, títulos) entran en «ocupado» como cajas [x0, y0, x1, y1].
 */
export function colocarRotulos(lista, W, HS, ocupado = [], mg = { izq: 4, der: 4, sup: 30, inf: 18 }) {
  const cajas = ocupado.slice();
  const choca = b => cajas.some(c => b[0] < c[2] && b[2] > c[0] && b[1] < c[3] && b[3] > c[1]);
  const dentro = b => b[0] >= mg.izq && b[2] <= W - mg.der && b[1] >= mg.sup && b[3] <= HS - mg.inf;
  const caja = (r, x, y) => {
    const tam = r.tam || 10, peso = r.peso || 600, lin = [r.t, ...(r.lineas || [])];
    const w = Math.max(...lin.map((t, i) => anchoTexto(t, i ? tam - 1 : tam, peso))) + 4;
    const h = lin.length * (tam + 3) + 2;
    const x0 = r.anc === 'end' ? x - w : r.anc === 'start' ? x : x - w / 2;
    return [x0, y - tam - 1, x0 + w, y - tam - 1 + h];
  };
  const pasos = [[0, 0]];
  for (const rad of [12, 22, 34, 48, 64, 84]) {
    for (let k = 0; k < 12; k++) {
      const a = -Math.PI / 2 + k * Math.PI / 6;
      pasos.push([Math.round(rad * Math.cos(a) * 1.6), Math.round(rad * Math.sin(a))]);
    }
  }
  let s = '';
  lista.slice().sort((a, b) => (b.prio || 0) - (a.prio || 0)).forEach(r => {
    /* 3.20.0: si lo que rotula ha quedado fuera de la lámina (al acercar o desplazar), el
       rótulo no se arrastra al borde: no se pone */
    const [px0, py0] = r.ancla || [r.x, r.y];
    if (px0 < -2 || px0 > W + 2 || py0 < -2 || py0 > HS + 2) return;
    let elegido = null;
    for (const [dx, dy] of pasos) {
      const b = caja(r, r.x + dx, r.y + dy);
      if (dentro(b) && !choca(b)) { elegido = [dx, dy, b]; break; }
    }
    if (!elegido) {
      /* sin hueco: dentro del marco, aunque se monte (no se pierde el dato) */
      let b = caja(r, r.x, r.y), dx = 0, dy = 0;
      if (b[0] < mg.izq) dx = mg.izq - b[0]; else if (b[2] > W - mg.der) dx = W - mg.der - b[2];
      if (b[1] < mg.sup) dy = mg.sup - b[1]; else if (b[3] > HS - mg.inf) dy = HS - mg.inf - b[3];
      b = caja(r, r.x + dx, r.y + dy);
      elegido = [dx, dy, b];
    }
    const [dx, dy, b] = elegido;
    cajas.push(b);
    const x = r.x + dx, y = r.y + dy, tam = r.tam || 10, col = r.color || '#1d2733', peso = r.peso || 600;
    if ((Math.hypot(dx, dy) > 6 || r.ancla) && r.guia !== false) {
      /* línea guía del punto (o de su ancla) al rótulo apartado */
      const [ax, ay] = r.ancla || [r.x, r.y];
      const cx = Math.min(Math.max(ax, b[0]), b[2]), cy = Math.min(Math.max(ay, b[1]), b[3]);
      s += `<line x1="${n1(ax)}" y1="${n1(ay)}" x2="${n1(cx)}" y2="${n1(cy)}" stroke="${col}" stroke-width=".7" stroke-opacity=".7"/>`;
      if (!r.ancla) s += `<circle cx="${n1(ax)}" cy="${n1(ay)}" r="1.8" fill="${col}"/>`;
    }
    s += `<text x="${n1(x)}" y="${n1(y)}" font-size="${tam}" fill="${col}" font-weight="${peso}" text-anchor="${r.anc || 'middle'}"`
       + ` stroke="#ffffff" stroke-width="3" stroke-linejoin="round" paint-order="stroke">${esc(r.t)}`
       + (r.lineas || []).map((t, i) => `<tspan x="${n1(x)}" dy="${tam + 3}" font-size="${tam - 1}" font-weight="${r.peso2 || 500}">${esc(t)}</tspan>`).join('')
       + '</text>';
  });
  return s;
}

/**
 * Cota 3D: la primera de sus posiciones que se vea entera y no quede escorzada.
 * Cada posición: {a, b, off} — los dos puntos medidos y el desplazamiento de la línea de cota.
 * Devuelve {svg, rotulo, caja} o null. El rótulo va aparte, para colocarlo con los demás.
 */
export function cota3D(E, pr, posiciones, texto, o = {}) {
  const col = o.color || '#16211E', minPx = o.minPx || 26;
  for (const pos of posiciones) {
    const off = pos.off || [0, 0, 0];
    const A = pos.a, Bp = pos.b, A2 = [A[0] + off[0], A[1] + off[1], A[2] + off[2]], B2 = [Bp[0] + off[0], Bp[1] + off[1], Bp[2] + off[2]];
    const a = pr(A2), b = pr(B2), L = Math.hypot(b[0] - a[0], b[1] - a[1]);
    if (!(L >= minPx)) continue;
    if (!o.siempre && (tapado(E, A2) || tapado(E, B2) || tapado(E, mezcla(A2, B2, 0.5)))) continue;
    const ux = (b[0] - a[0]) / L, uy = (b[1] - a[1]) / L, nx = -uy, ny = ux;
    const t = 4.5;
    let g = '';
    /* líneas de referencia, del punto medido a la línea de cota */
    if (Math.hypot(off[0], off[1], off[2]) > 1e-9) {
      [[A, a], [Bp, b]].forEach(([P, q]) => {
        const p0 = pr(P);
        g += `<line x1="${n1(p0[0])}" y1="${n1(p0[1])}" x2="${n1(q[0])}" y2="${n1(q[1])}" stroke="#9aa6b4" stroke-width=".7" stroke-dasharray="3 2"/>`;
      });
    }
    g += `<line x1="${n1(a[0])}" y1="${n1(a[1])}" x2="${n1(b[0])}" y2="${n1(b[1])}" stroke="${col}" stroke-width="1"/>`;
    /* trazos oblicuos de extremo, como en los planos */
    [a, b].forEach(q => {
      g += `<line x1="${n1(q[0] - (ux + nx) * t)}" y1="${n1(q[1] - (uy + ny) * t)}" x2="${n1(q[0] + (ux + nx) * t)}" y2="${n1(q[1] + (uy + ny) * t)}" stroke="${col}" stroke-width="1.2"/>`;
    });
    /* el rótulo, al lado de la línea, por el lado de fuera (el contrario al objeto) */
    const m = [(a[0] + b[0]) / 2, (a[1] + b[1]) / 2];
    const p0 = pr(A);
    const fuera = (m[0] - p0[0]) * nx + (m[1] - p0[1]) * ny >= 0 ? 1 : -1;
    const sep = 9;
    const rx = m[0] + nx * sep * fuera, ry = m[1] + ny * sep * fuera + 3.5;
    const anc = Math.abs(nx) > 0.5 ? (nx * fuera > 0 ? 'start' : 'end') : 'middle';
    return {
      svg: g,
      rotulo: { x: rx, y: ry, t: texto, color: col, tam: o.tam || 10, peso: 600, anc, prio: 50 + (o.prio || 0), guia: true },
      caja: [Math.min(a[0], b[0]) - 3, Math.min(a[1], b[1]) - 3, Math.max(a[0], b[0]) + 3, Math.max(a[1], b[1]) + 3],
    };
  }
  return null;
}

/** Flecha de carga: eje 3D de a (arriba) a b (punta), con su punta, si la punta se ve. */
export function flecha(E, pr, a, b, col = '#4a5c70') {
  if (tapado(E, b) && tapado(E, a)) return '';
  const p = pr(a), q = pr(b), L = Math.hypot(q[0] - p[0], q[1] - p[1]);
  if (L < 6) return '';
  const ux = (q[0] - p[0]) / L, uy = (q[1] - p[1]) / L;
  return `<line x1="${n1(p[0])}" y1="${n1(p[1])}" x2="${n1(q[0] - ux * 5)}" y2="${n1(q[1] - uy * 5)}" stroke="${col}" stroke-width="1.2"/>`
       + `<polygon points="${n1(q[0] - ux * 7 - uy * 3.4)},${n1(q[1] - uy * 7 + ux * 3.4)} ${n1(q[0] - ux * 7 + uy * 3.4)},${n1(q[1] - uy * 7 - ux * 3.4)} ${n1(q[0])},${n1(q[1])}" fill="${col}"/>`;
}

/**
 * Indicador de orientación, abajo a la izquierda: los ejes del modelo vistos desde la cámara,
 * con el nombre de cada dirección (p. ej. «terreno» / «excavación»).
 */
export function brujula(C, x, y, ejes) {
  let s = `<g font-size="9" font-weight="600">`;
  s += `<circle cx="${x}" cy="${y}" r="24" fill="#ffffff" fill-opacity=".85" stroke="#d5dbe1"/>`;
  ejes.forEach(({ v, t, color }) => {
    const sx = prod(v, C.r), sy = -prod(v, C.u);
    const l = Math.hypot(sx, sy);
    if (l < 0.18) { s += `<circle cx="${x}" cy="${y}" r="2.5" fill="${color}"/>`; return; }
    const ex = x + sx / l * 18 * Math.min(1, l), ey = y + sy / l * 18 * Math.min(1, l);
    s += `<line x1="${x}" y1="${y}" x2="${n1(ex)}" y2="${n1(ey)}" stroke="${color}" stroke-width="1.6"/>`;
    const tx = x + sx / l * 27, ty = y + sy / l * 27 + 3;
    s += `<text x="${n1(tx)}" y="${n1(ty)}" fill="${color}" text-anchor="${sx / l > 0.3 ? 'start' : sx / l < -0.3 ? 'end' : 'middle'}"`
       + ` stroke="#ffffff" stroke-width="2.5" paint-order="stroke">${esc(t)}</text>`;
  });
  return s + '</g>';
}

export { newell, unit, cruz as cruz3, prod as prod3, resta as resta3 };
