/* ============================================================
   HINCA Suite · Losas · Planta
   ------------------------------------------------------------
   La planta se define por su forma y unas pocas medidas, con el
   origen en la esquina inferior izquierda de la caja que la
   envuelve:
   · rectangular: Lx × Ly;
   · en L: Lx × Ly menos el rectángulo a × b de una esquina;
   · en T: un ala de canto b a lo largo de un lado y un alma de
     ancho a centrada;
   · en U: Lx × Ly menos una entalla a × b centrada en un lado;
   · por contorno: los vértices en orden, con lados inclinados si
     hace falta.
   Los huecos y las zonas de canto distinto se dan por su centro y
   sus medidas, como los pilares. De aquí sale la geometría con la
   que trabaja el motor (unión de rectángulos y polígono, menos
   huecos); los proyectos anteriores, que la traían así, siguen
   valiendo con la forma «varios rectángulos».
   ============================================================ */

export const FORMAS = [
  ['rect', 'Rectangular'],
  ['L', 'En L'],
  ['T', 'En T'],
  ['U', 'En U'],
  ['contorno', 'Por su contorno (vértices)'],
];

/* rectángulo por su centro y medidas → por sus esquinas */
export const esquinas = r => ({ x0: +r.x - +r.bx / 2, y0: +r.y - +r.by / 2, x1: +r.x + +r.bx / 2, y1: +r.y + +r.by / 2 });
/* y al revés */
export const centrado = r => ({ x: (+r.x0 + +r.x1) / 2, y: (+r.y0 + +r.y1) / 2, bx: Math.abs(+r.x1 - +r.x0), by: Math.abs(+r.y1 - +r.y0) });

/** Rectángulos de una forma de plantilla (rect, L, T, U). */
export function rectangulosDeForma(g) {
  const Lx = +g.Lx, Ly = +g.Ly, a = +g.a, b = +g.b, lado = g.lado;
  const R = (x0, y0, x1, y1) => ({ x0, y0, x1, y1 });
  if (g.forma === 'L') {
    /* la esquina que se recorta: ne, no, se, so */
    const c = ['ne', 'no', 'se', 'so'].includes(lado) ? lado : 'ne';
    const norte = c[0] === 'n', este = c[1] === 'e';
    const banda = norte ? R(0, 0, Lx, Ly - b) : R(0, b, Lx, Ly);
    const resto = norte ? (este ? R(0, Ly - b, Lx - a, Ly) : R(a, Ly - b, Lx, Ly))
                        : (este ? R(0, 0, Lx - a, b) : R(a, 0, Lx, b));
    return [banda, resto];
  }
  if (g.forma === 'T') {
    /* el ala a lo largo del lado n, s, e u o; el alma centrada en el lado contrario */
    const l = ['n', 's', 'e', 'o'].includes(lado) ? lado : 'n';
    if (l === 'n') return [R(0, Ly - b, Lx, Ly), R((Lx - a) / 2, 0, (Lx + a) / 2, Ly - b)];
    if (l === 's') return [R(0, 0, Lx, b), R((Lx - a) / 2, b, (Lx + a) / 2, Ly)];
    if (l === 'e') return [R(Lx - b, 0, Lx, Ly), R(0, (Ly - a) / 2, Lx - b, (Ly + a) / 2)];
    return [R(0, 0, b, Ly), R(b, (Ly - a) / 2, Lx, (Ly + a) / 2)];
  }
  if (g.forma === 'U') {
    /* la entalla a × b, centrada en el lado n, s, e u o */
    const l = ['n', 's', 'e', 'o'].includes(lado) ? lado : 'n';
    if (l === 'n') return [R(0, 0, Lx, Ly - b), R(0, Ly - b, (Lx - a) / 2, Ly), R((Lx + a) / 2, Ly - b, Lx, Ly)];
    if (l === 's') return [R(0, b, Lx, Ly), R(0, 0, (Lx - a) / 2, b), R((Lx + a) / 2, 0, Lx, b)];
    if (l === 'e') return [R(0, 0, Lx - b, Ly), R(Lx - b, 0, Lx, (Ly - a) / 2), R(Lx - b, (Ly + a) / 2, Lx, Ly)];
    return [R(b, 0, Lx, Ly), R(0, 0, b, (Ly - a) / 2), R(0, (Ly + a) / 2, b, Ly)];
  }
  return [R(0, 0, Lx, Ly)];
}

/**
 * Geometría para el motor: {partes, poligono, huecos, zonas, h, D, malla}, con los
 * rectángulos por sus esquinas. Una geometría que ya viene así se devuelve tal cual.
 */
export function plantaDe(g) {
  if (!g || !g.forma) return g;
  const huecos = (g.huecos || []).filter(r => +r.bx > 0 && +r.by > 0).map(esquinas);
  const zonas = (g.zonas || []).filter(r => +r.bx > 0 && +r.by > 0).map(r => ({ ...esquinas(r), h: +r.h }));
  const comun = { huecos, zonas, h: +g.h, D: +g.D, malla: +g.malla };
  if (g.forma === 'contorno') return { ...comun, partes: [], poligono: (g.contorno || []).map(v => ({ ...v })) };
  if (g.forma === 'rectangulos') return { ...comun, partes: (g.partes || []).map(r => ({ ...r })), poligono: (g.poligono || []).map(v => ({ ...v })) };
  return { ...comun, partes: rectangulosDeForma(g), poligono: [] };
}

/** Errores de la planta. */
export function validarPlanta(g) {
  const err = [];
  const pos = v => isFinite(+v) && v !== '' && v !== null && +v > 0;
  if (['rect', 'L', 'T', 'U'].includes(g.forma)) {
    if (!pos(g.Lx) || !pos(g.Ly)) err.push('La losa necesita sus dos dimensiones, Lx y Ly.');
    else if (g.forma !== 'rect') {
      const [na, nb] = { L: ['el recorte en x', 'el recorte en y'], T: ['el ancho del alma', 'el canto del ala'],
                         U: ['el ancho de la entalla', 'su profundidad'] }[g.forma];
      const largoA = g.forma !== 'L' && ['e', 'o'].includes(g.lado) ? +g.Ly : +g.Lx;
      const largoB = g.forma !== 'L' && ['e', 'o'].includes(g.lado) ? +g.Lx : +g.Ly;
      if (!pos(g.a) || +g.a >= largoA) err.push(`En la planta ${g.forma === 'L' ? 'en L' : 'en ' + g.forma}, ${na} debe ser mayor que cero y menor que el lado.`);
      if (!pos(g.b) || +g.b >= largoB) err.push(`En la planta ${g.forma === 'L' ? 'en L' : 'en ' + g.forma}, ${nb} debe ser mayor que cero y menor que el lado.`);
    }
  } else if (g.forma === 'contorno') {
    const P = (g.contorno || []).filter(v => v && (isFinite(+v.x) || isFinite(+v.y)));
    if (P.length < 3) err.push('El contorno de la planta necesita al menos tres vértices.');
    else if (!P.every(v => isFinite(+v.x) && isFinite(+v.y) && v.x !== null && v.y !== null && v.x !== '' && v.y !== '')) err.push('A algún vértice del contorno le faltan coordenadas.');
    else {
      let A = 0;
      P.forEach((v, i) => { const w = P[(i + 1) % P.length]; A += +v.x * +w.y - +w.x * +v.y; });
      if (Math.abs(A) < 1e-6) err.push('El contorno de la planta no encierra superficie.');
    }
  }
  (g.huecos || []).forEach((r, i) => {
    if (![r.x, r.y].every(v => isFinite(+v) && v !== null && v !== '') || !pos(r.bx) || !pos(r.by)) err.push(`Hueco ${i + 1}: faltan su centro o sus medidas.`);
  });
  (g.zonas || []).forEach((r, i) => {
    if (![r.x, r.y].every(v => isFinite(+v) && v !== null && v !== '') || !pos(r.bx) || !pos(r.by)) err.push(`Zona de canto ${i + 1}: faltan su centro o sus medidas.`);
    if (!(+r.h >= 0.25)) err.push(`Zona de canto ${i + 1}: el canto debe ser de 25 cm o más.`);
  });
  return err;
}

/**
 * La planta de un proyecto anterior (rectángulos y polígono por esquinas) en la
 * forma nueva: un solo rectángulo desde el origen es «rectangular», un polígono
 * solo es «por contorno», y lo demás se queda como «varios rectángulos».
 */
export function plantaDesdeAnterior(g) {
  const partes = (g.partes || []).filter(r => [r.x0, r.y0, r.x1, r.y1].every(v => isFinite(+v)));
  const pol = (g.poligono || []).filter(v => v && isFinite(+v.x) && isFinite(+v.y) && v.x !== null && v.y !== null && v.x !== '' && v.y !== '');
  const out = { h: g.h, D: g.D, malla: g.malla, Lx: 14, Ly: 10, a: 4, b: 4, lado: 'ne', contorno: [],
                huecos: (g.huecos || []).map(centrado), zonas: (g.zonas || []).map(r => ({ ...centrado(r), h: +r.h })) };
  const r0 = partes[0];
  if (!partes.length && pol.length < 3) return { ...out, forma: 'rect' };
  if (partes.length === 1 && pol.length < 3 && Math.min(+r0.x0, +r0.x1) === 0 && Math.min(+r0.y0, +r0.y1) === 0) {
    return { ...out, forma: 'rect', Lx: Math.abs(r0.x1 - r0.x0), Ly: Math.abs(r0.y1 - r0.y0) };
  }
  if (!partes.length && pol.length >= 3) return { ...out, forma: 'contorno', contorno: pol.map(v => ({ x: +v.x, y: +v.y })) };
  return { ...out, forma: 'rectangulos', partes: partes.map(r => ({ ...r })), poligono: pol.map(v => ({ x: +v.x, y: +v.y })) };
}
