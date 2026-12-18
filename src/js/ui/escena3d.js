/* ============================================================
   HINCA Suite · Escena 3D con órbita libre
   ------------------------------------------------------------
   Lo común a las perspectivas de los muros y de las zapatas:
   · una cámara que gira alrededor de un punto, con acimut libre,
     elevación de casi cenital a algo por debajo del horizonte y
     acercamiento;
   · sólidos cerrados (prismas de sección cualquiera) cuyas caras
     ocultas se descartan antes de pintar, y el resto se pinta de
     la más lejana a la más cercana;
   · el terreno por estratos, cortando cada bloque por bandas
     horizontales;
   · el manejo con el ratón, común a las cuatro perspectivas: arrastrar
     para girar, botón derecho o Mayús para desplazar, rueda para
     acercar hacia el ratón y doble clic para volver.

   Ejes: x e y en planta, z hacia arriba.
   ============================================================ */
import { norma, cruz, esc3 } from './vista3d.js';
import { tono, ARISTA } from './formas.js';
import { prepararEscena, pintarEscena, tapado, colocarRotulos, cota3D, flecha, brujula } from './pintor3d.js';

/* ---------- cámara ---------- */
export function camaraOrbita(obj, dist, az, el) {
  const o = { x: obj[0] - dist * Math.sin(az) * Math.cos(el),
              y: obj[1] - dist * Math.cos(az) * Math.cos(el),
              z: obj[2] + dist * Math.sin(el) };
  const d = norma([obj[0] - o.x, obj[1] - o.y, obj[2] - o.z]);
  /* mirando casi en vertical, la derecha se toma del acimut para que no salte */
  const r0 = cruz(d, [0, 0, 1]);
  const r = Math.hypot(...r0) > 1e-6 ? norma(r0) : [Math.cos(az), -Math.sin(az), 0];
  return { o, d, r, u: cruz(r, d) };
}

export function proyectar3(C, p) {
  const v = [p[0] - C.o.x, p[1] - C.o.y, p[2] - C.o.z];
  const prof = Math.max(esc3(v, C.d), 0.05);
  return [esc3(v, C.r) / prof, -esc3(v, C.u) / prof, prof];
}

/* ---------- sólidos ---------- */
const area2 = pol => pol.reduce((a, p, i) => { const q = pol[(i + 1) % pol.length]; return a + p[0] * q[1] - q[0] * p[1]; }, 0) / 2;
const antihorario = pol => (area2(pol) < 0 ? pol.slice().reverse() : pol.slice());

/**
 * Prisma de una sección plana cualquiera (convexa o no), extruida en perpendicular.
 * @param {number[][]} sec  polígono [u, v] de la sección
 * @param {(u, v, t) => number[]} a3  lleva (u, v) y la coordenada de extrusión t a 3D
 * @param {number} t0, t1   extremos de la extrusión
 * @param {number[]} eje    dirección 3D de la extrusión (de t0 a t1)
 * @param {object} o        {color, orden, op, trazo, tapa: color de las caras de la sección}
 */
export function prismaSeccion(sec, a3, t0, t1, eje, o = {}) {
  let pol = antihorario(sec.filter((p, i, A) => i === 0 || Math.hypot(p[0] - A[i - 1][0], p[1] - A[i - 1][1]) > 1e-9));
  if (pol.length < 3) return [];
  /* 3.20.0: sin trocear los lados largos; el pintor común (árbol BSP) ordena bien caras de
     cualquier tamaño, y los trozos se veían como una cuadrícula */
  const caras = [];
  const color = o.color || '#c9ced6', orden = o.orden || 0, op = o.op ?? 1, trazo = o.trazo || ARISTA;
  /* normal de cada lado: hacia fuera de la sección, en 3D */
  const U = a3(1, 0, 0), V = a3(0, 1, 0), O = a3(0, 0, 0);
  const eu = [U[0] - O[0], U[1] - O[1], U[2] - O[2]], ev = [V[0] - O[0], V[1] - O[1], V[2] - O[2]];
  /* 3.20.0: entre dos lados casi en línea (una superficie muestreada, como un talud) no va
     arista: solo en los quiebros de verdad, de más de 6° */
  const dir = i => { const a = pol[(i + pol.length) % pol.length], b = pol[(i + 1) % pol.length], l = Math.hypot(b[0] - a[0], b[1] - a[1]) || 1; return [(b[0] - a[0]) / l, (b[1] - a[1]) / l]; };
  const quiebro = (i, j) => { const p = dir(i), q = dir(j); return p[0] * q[0] + p[1] * q[1] < Math.cos(6 * Math.PI / 180); };
  for (let i = 0; i < pol.length; i++) {
    const a = pol[i], b = pol[(i + 1) % pol.length];
    const du = b[0] - a[0], dv = b[1] - a[1], l = Math.hypot(du, dv);
    if (l < 1e-9) continue;
    const nu = dv / l, nv = -du / l;
    const nor = norma([nu * eu[0] + nv * ev[0], nu * eu[1] + nv * ev[1], nu * eu[2] + nv * ev[2]]);
    const luz = 0.70 + 0.22 * Math.abs(nor[0]) + 0.10 * Math.abs(nor[1]) + 0.30 * Math.max(nor[2], 0);
    caras.push({ pts: [a3(a[0], a[1], t0), a3(b[0], b[1], t0), a3(b[0], b[1], t1), a3(a[0], a[1], t1)],
                 nor, fill: o.lados ? o.lados(nor) : tono(color, luz), orden, op, trazo,
                 aristas: [true, quiebro(i, i + 1), true, quiebro(i - 1, i)] });
  }
  /* las tapas; un tramo intermedio de una pieza troceada no las lleva (sinTapas: [en t0, en t1]) */
  const tapa = o.tapa || tono(color, 1.08), sin = o.sinTapas || [false, false];
  if (!sin[1]) caras.push({ pts: pol.map(p => a3(p[0], p[1], t1)), nor: eje, fill: tapa, orden, op, trazo });
  if (!sin[0]) caras.push({ pts: pol.slice().reverse().map(p => a3(p[0], p[1], t0)), nor: [-eje[0], -eje[1], -eje[2]], fill: tapa, orden, op, trazo });
  return caras;
}

/** Caja de esquinas (x0, y0, z0) – (x1, y1, z1). */
export function caja(x0, y0, z0, x1, y1, z1, o = {}) {
  return prismaSeccion([[x0, y0], [x1, y0], [x1, y1], [x0, y1]], (u, v, t) => [u, v, t], z0, z1, [0, 0, 1], o);
}

/**
 * Parte de un polígono [u, v] entre dos cotas v (Sutherland-Hodgman con dos
 * semiplanos). El polígono debe ser monótono en v (cada horizontal lo corta en
 * un solo tramo), como los bloques de terreno que se le pasan.
 */
export function entreCotas(pol, vInf, vSup) {
  const corta = (P, dentro, cruce) => {
    const out = [];
    for (let i = 0; i < P.length; i++) {
      const a = P[i], b = P[(i + 1) % P.length], da = dentro(a), db = dentro(b);
      if (da) out.push(a);
      if (da !== db) out.push(cruce(a, b));
    }
    return out;
  };
  const enV = v => (a, b) => { const t = (v - a[1]) / (b[1] - a[1]); return [a[0] + t * (b[0] - a[0]), v]; };
  let P = corta(pol, p => p[1] <= vSup + 1e-9, enV(vSup));
  if (P.length) P = corta(P, p => p[1] >= vInf - 1e-9, enV(vInf));
  return P.length >= 3 && Math.abs(area2(P)) > 1e-6 ? P : null;
}

/* ---------- pintar ---------- */
/**
 * La escena en SVG.
 * @param {object[]} caras  {pts, nor, fill, orden, op, trazo}
 * @param {object} C        cámara
 * @param {object} o        {zoom, defs, rotulos: [{p, t, color, anc, tam}], titulo, pie, alto}
 */
export function escenaSVG(caras, C, o = {}) {
  const ojo = [C.o.x, C.o.y, C.o.z];
  const E = prepararEscena(caras, o.lineas, ojo);
  const W = o.ancho || 900, mg = { izq: 40, der: 40, sup: 46, inf: 40 };
  if (!E.visibles.length) return `<svg viewBox="0 0 ${W} 300" xmlns="http://www.w3.org/2000/svg"></svg>`;
  const todos = [];
  E.visibles.forEach(v => v.c.pts.forEach(p => todos.push(proyectar3(C, p))));
  const xs = todos.map(p => p[0]), ys = todos.map(p => p[1]);
  const X0 = Math.min(...xs), X1 = Math.max(...xs), Y0 = Math.min(...ys), Y1 = Math.max(...ys);
  const HS = o.alto || Math.round(Math.max(440, Math.min(640, (W - mg.izq - mg.der) * (Y1 - Y0) / Math.max(X1 - X0, 1e-6) + mg.sup + mg.inf)));
  const zoom = Math.min(Math.max(o.zoom || 1, 0.3), 6);
  const esc = zoom * Math.min((W - mg.izq - mg.der) / Math.max(X1 - X0, 1e-6), (HS - mg.sup - mg.inf) / Math.max(Y1 - Y0, 1e-6));
  const dx = (mg.izq + W - mg.der) / 2 - (X0 + X1) / 2 * esc + (+o.px || 0),
        dy = (mg.sup + HS - mg.inf) / 2 - (Y0 + Y1) / 2 * esc + (+o.py || 0);   // desplazamiento
  const pr = p => { const q = proyectar3(C, p); return [dx + q[0] * esc, dy + q[1] * esc]; };
  const esct = t => String(t).replace(/[&<>]/g, ch => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;' }[ch]));
  let s = `<svg viewBox="0 0 ${W} ${HS}" xmlns="http://www.w3.org/2000/svg" preserveAspectRatio="xMidYMid meet" role="img"`
        + ` aria-label="${o.titulo || 'Perspectiva'}" font-family="Segoe UI, sans-serif">`
        + `<defs>${o.defs || ''}</defs><rect width="${W}" height="${HS}" fill="#ffffff"/>`;
  s += pintarEscena(E, pr);
  /* cargas: cada flecha se dibuja si su punta se ve */
  (o.flechas || []).forEach(f => { s += flecha(E, pr, f.a, f.b, f.color); });
  /* cotas: la primera posición que se vea entera; su rótulo, con los demás */
  const ocupado = [[0, 0, W, 32]], rot = [];
  (o.cotas || []).forEach(ct => {
    const r = cota3D(E, pr, ct.pos, ct.t, ct);
    if (!r) return;
    s += r.svg; ocupado.push(r.caja); rot.push(r.rotulo);
  });
  /* rótulos sueltos: fuera los que señalan algo tapado */
  (o.rotulos || []).forEach(r => {
    if (proyectar3(C, r.p)[2] <= 0.05 || (!r.siempre && tapado(E, r.p))) return;
    const [x, y] = pr(r.p);
    rot.push({ x, y, t: r.t, color: r.color || '#1d2733', tam: r.tam || 11, peso: r.peso || 600, anc: r.anc, prio: r.prio || 10 });
  });
  s += colocarRotulos(rot, W, HS, ocupado);
  if (o.ejes) s += brujula(C, 34, HS - 46, o.ejes);
  if (o.titulo) s += `<text x="${mg.izq}" y="26" font-size="12.5" font-weight="700" fill="#1e3a32">${esct(o.titulo)}</text>`;
  /* en la nota de cálculo (pie: '') no van las instrucciones de manejo */
  const pie = o.pie ?? 'Arrastra para girar · botón derecho o Mayús para desplazar · rueda para acercar · doble clic para volver';
  if (pie) s += `<text x="${W - 12}" y="${HS - 12}" font-size="10" fill="#7b8694" text-anchor="end">${esct(pie)}</text>`;
  return s + '</svg>';
}

/* ---------- órbita con el ratón ---------- */
/* Órbita libre: el picado va de algo bajo el horizonte a casi cenital. */
/* 3.20.0: hasta 15° bajo el horizonte; más abajo se veía el terreno por debajo y la escena no se entendía */
export const PICADO_LIBRE = [-0.26, 1.50];

/* 3.20.0: el terreno transparente, igual en todas las perspectivas: lo bastante para leer los
   estratos y lo bastante poco para ver lo que hay dentro */
export const OP_TERRENO = 0.62;   // 3.20.3: menos transparente (0,34 en 3.20.0; 0,48 en 3.20.1)
export const TRAZO_TERRENO = 'rgba(90,102,114,.32)';
/* ejes de la brújula de las cimentaciones (x, y en planta; z arriba) */
export const EJES_PLANTA = [{ v: [1, 0, 0], t: 'x', color: '#8a4b12' }, { v: [0, 1, 0], t: 'y', color: '#2f5f96' }, { v: [0, 0, 1], t: 'z', color: '#4a5c70' }];

/**
 * Manejo con el ratón, el mismo en las cuatro perspectivas (pantalla, foso, muro, zapata):
 *   · arrastrar con el botón izquierdo: gira (acimut y picado libres);
 *   · arrastrar con el derecho o el central, o con Mayús + izquierdo: desplaza;
 *   · rueda: acerca o aleja hacia donde está el ratón;
 *   · doble clic: vuelve a la vista inicial.
 * La cámara lleva {az, el, zoom, px, py}; px y py son el desplazamiento en unidades del
 * dibujo (el SVG tiene 900 de ancho).
 * @param {object} o {lienzo, activa, camara, reiniciar, repintar, picado, alGirar}
 */
export function montarOrbitaRaton(o) {
  const c = o.lienzo || document.querySelector('#lienzoContenido');
  if (!c) return;
  const [elMin, elMax] = o.picado || PICADO_LIBRE;
  let modo = null, ux = 0, uy = 0, pendiente = false;
  const repintar = () => {
    if (pendiente) return;
    pendiente = true;
    requestAnimationFrame(() => { pendiente = false; if (o.activa()) o.repintar(); });
  };
  const svg = () => c.querySelector('svg[viewBox]');
  const k = () => { const s = svg(); const w = s ? s.getBoundingClientRect().width : 0; return w > 0 ? 900 / w : 1; };
  const fuera = e => e.target.closest && e.target.closest('button, select, input');
  c.addEventListener('contextmenu', e => { if (o.activa()) e.preventDefault(); });
  c.addEventListener('pointerdown', e => {
    if (!o.activa() || fuera(e)) return;
    if (e.button === 0) modo = e.shiftKey ? 'mueve' : 'gira';
    else if (e.button === 1 || e.button === 2) modo = 'mueve';
    else return;
    e.preventDefault();
    ux = e.clientX; uy = e.clientY;
    try { c.setPointerCapture(e.pointerId); } catch { /* sin captura */ }
    c.style.cursor = modo === 'mueve' ? 'move' : 'grabbing';
  });
  c.addEventListener('pointermove', e => {
    if (!modo) return;
    const dx = e.clientX - ux, dy = e.clientY - uy, K = o.camara();
    if (modo === 'gira') {
      if (o.alGirar) o.alGirar(K);
      K.az += dx * 0.008;
      K.el = Math.min(Math.max(K.el + dy * 0.006, elMin), elMax);
    } else {
      const f = k();
      K.px = (K.px || 0) + dx * f;
      K.py = (K.py || 0) + dy * f;
    }
    ux = e.clientX; uy = e.clientY;
    repintar();
  });
  const soltar = e => {
    if (!modo) return;
    modo = null;
    try { c.releasePointerCapture(e.pointerId); } catch { /* ya liberado */ }
    c.style.cursor = o.activa() ? 'grab' : '';
  };
  c.addEventListener('pointerup', soltar);
  c.addEventListener('pointercancel', soltar);
  c.addEventListener('wheel', e => {
    if (!o.activa()) return;
    e.preventDefault();
    const K = o.camara();
    if (o.alGirar) o.alGirar(K);
    const z0 = K.zoom || 1, z1 = Math.min(Math.max(z0 * Math.exp(-e.deltaY * 0.0012), 0.3), 6);
    /* acercar hacia el ratón: el punto bajo el cursor se queda quieto */
    const s = svg();
    if (s) {
      const b = s.getBoundingClientRect(), f = k(), vb = s.viewBox && s.viewBox.baseVal;
      const mx = (e.clientX - b.left) * f - 450, my = (e.clientY - b.top) * f - (vb && vb.height ? vb.height / 2 : 280);
      const t = z1 / z0;
      K.px = mx - (mx - (K.px || 0)) * t;
      K.py = my - (my - (K.py || 0)) * t;
    }
    K.zoom = z1;
    repintar();
  }, { passive: false });
  c.addEventListener('dblclick', e => {
    if (!o.activa() || fuera(e)) return;
    o.reiniciar();
    repintar();
  });
}

/** Muro y zapata: el manejo común, con la cámara inicial de cada uno. */
export function montarOrbitaLibre(o) {
  montarOrbitaRaton({ activa: o.activa, camara: o.camara, repintar: o.repintar,
    reiniciar: () => Object.assign(o.camara(), { px: 0, py: 0 }, o.inicial()) });
}

/** Botones encima de la perspectiva (terreno opaco, transparente u oculto). */
export function selectorTerreno(actual) {
  return `<div class="selector-mapa">${[['opaco', 'Terreno opaco'], ['transparente', 'Terreno transparente'], ['oculto', 'Sin terreno']]
    .map(([id, t]) => `<button type="button" data-terreno="${id}" class="${id === actual ? 'activo' : ''}">${t}</button>`).join('')}</div>`;
}
