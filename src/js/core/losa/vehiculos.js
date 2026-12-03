/* ============================================================
   HINCA Suite · Losas · Vehículos
   ------------------------------------------------------------
   Un vehículo es un conjunto de huellas cargadas (ruedas, orugas,
   zapatas de estabilizadores) que se mueve sobre la losa. Se
   describe de una de dos maneras:

     · por ejes: cada eje con su posición desde el frontal, su
       carga, la vía (separación entre ruedas) y, si las lleva,
       ruedas gemelas; cada rueda con su huella de contacto;
     · por huellas libres: cada huella con su posición, su tamaño
       y su carga (orugas, estabilizadores, carretillas de tres
       ruedas, cualquier cosa).

   Coordenadas del vehículo: x en el sentido de la marcha, desde
   el frontal hacia atrás; y transversal, desde el eje del
   vehículo (positiva a la izquierda). Cada huella mide l en el
   sentido de la marcha y b de ancho. Cargas en kN, estáticas: el
   coeficiente de impacto φ las multiplica al calcular.
   ============================================================ */

const num = (v, d = null) => (v === null || v === undefined || v === '' || !isFinite(+v) ? d : +v);

/* grupos en el orden en que se ofrecen */
export const GRUPOS_VEHICULO = [
  'Modelos de norma', 'Camiones y autobuses', 'Bomberos', 'Carretillas elevadoras (UNE-EN 1991-1-1)',
  'Equipos de almacén', 'Maquinaria de obra', 'Grúas, bombas y plataformas', 'Propios',
];

/**
 * Las huellas de un vehículo en sus coordenadas: x hacia delante desde su centro,
 * y a la izquierda; l en la marcha, b de ancho; P estática (kN).
 * @returns {{x, y, l, b, P, eje?}[]}
 */
export function huellasDe(v) {
  const L = largoDe(v);
  const out = [];
  if ((v.modo || 'ejes') === 'huellas') {
    (v.huellas || []).forEach(h => {
      const P = num(h.P, 0), l = num(h.l, 0), b = num(h.b, 0);
      if (!(P > 0 && l > 0 && b > 0)) return;
      out.push({ x: L / 2 - num(h.x, 0), y: num(h.y, 0), l, b, P });
    });
    return out;
  }
  (v.ejes || []).forEach((e, k) => {
    const P = num(e.P, 0), l = num(e.l, 0), b = num(e.b, 0), via = Math.max(num(e.via, 0), 0);
    if (!(P > 0 && l > 0 && b > 0)) return;
    const x = L / 2 - num(e.x, 0);
    const gem = !!e.gemelas, sep = Math.max(num(e.sep, 0.35), b);
    /* una sola rueda centrada si no hay vía; si no, una (o dos gemelas) a cada lado */
    const lados = via > 0 ? [via / 2, -via / 2] : [0];
    const porLado = gem ? [sep / 2, -sep / 2] : [0];
    const n = lados.length * porLado.length;
    lados.forEach(yl => porLado.forEach(yg => out.push({ x, y: yl + yg, l, b, P: P / n, eje: k })));
  });
  return out;
}

/* El largo del vehículo: el dado o el que piden sus ejes y huellas. */
export function largoDe(v) {
  const L = num(v.largo, 0);
  const pos = (v.modo || 'ejes') === 'huellas'
    ? (v.huellas || []).map(h => num(h.x, 0) + num(h.l, 0) / 2)
    : (v.ejes || []).map(e => num(e.x, 0) + num(e.l, 0) / 2);
  return Math.max(L, ...pos, 0.05);
}

/**
 * El gálibo (largo × ancho) con que el vehículo no puede pisar pilares ni muros;
 * sin datos, el rectángulo que envuelve sus huellas.
 */
export function galiboDe(v) {
  const H = huellasDe(v);
  const xs = H.flatMap(h => [h.x - h.l / 2, h.x + h.l / 2]), ys = H.flatMap(h => [h.y - h.b / 2, h.y + h.b / 2]);
  const largoH = H.length ? Math.max(...xs) - Math.min(...xs) : 0.1;
  const anchoH = H.length ? 2 * Math.max(...ys.map(Math.abs)) : 0.1;
  const largo = Math.max(num(v.largo, 0), largoH), ancho = Math.max(num(v.ancho, 0), anchoH);
  return { largo, ancho };
}

/** Carga total del vehículo (kN, estática). */
export const cargaTotal = v => huellasDe(v).reduce((t, h) => t + h.P, 0);

/* ¿Es igual si se le da la vuelta (delante y detrás)? Entonces basta con dos giros. */
export function simetricoAtras(v) {
  const H = huellasDe(v);
  const r3 = x => (Math.round(x * 1000) / 1000 || 0).toFixed(3);
  const clave = h => `${r3(h.x)}|${r3(h.y)}|${r3(h.l)}|${r3(h.b)}|${r3(h.P)}`;
  const a = H.map(clave).sort().join(';');
  const b = H.map(h => clave({ ...h, x: -h.x, y: -h.y })).sort().join(';');
  return a === b;
}

/**
 * El vehículo girado en planta: 0° con la marcha en +x, 90° en +y, 180° en −x y
 * 270° en −y. Las huellas quedan como rectángulos de la losa (dx, dy desde el
 * centro del vehículo; sx, sy sus medidas en x y en y).
 * @param {'ambas'|'x'|'y'} direccion
 */
export function orientaciones(v, direccion = 'ambas') {
  const H = huellasDe(v), G = galiboDe(v);
  const sim = simetricoAtras(v);
  let angs = direccion === 'x' ? [0, 180] : direccion === 'y' ? [90, 270] : [0, 90, 180, 270];
  if (sim) angs = angs.filter(a => a < 180);
  return angs.map(ang => {
    const t = ang * Math.PI / 180, c = Math.round(Math.cos(t)), s = Math.round(Math.sin(t));
    const rec = ang === 0 || ang === 180;
    return {
      ang,
      huellas: H.map(h => ({ dx: c * h.x - s * h.y, dy: s * h.x + c * h.y, sx: rec ? h.l : h.b, sy: rec ? h.b : h.l, P: h.P, eje: h.eje })),
      gx: rec ? G.largo : G.ancho, gy: rec ? G.ancho : G.largo,
    };
  });
}

/** Errores de un vehículo (vacío si vale). */
export function validarVehiculo(v, nombre = 'El vehículo') {
  const err = [];
  if (!String(v.nombre || '').trim()) err.push(`${nombre} necesita un nombre.`);
  const H = huellasDe(v);
  if (!H.length) err.push(`${nombre}: no tiene ninguna rueda ni huella con carga y tamaño.`);
  const filas = (v.modo || 'ejes') === 'huellas' ? v.huellas || [] : v.ejes || [];
  filas.forEach((f, i) => {
    const que = (v.modo || 'ejes') === 'huellas' ? `huella ${i + 1}` : `eje ${i + 1}`;
    if (!(num(f.P, 0) > 0)) err.push(`${nombre}, ${que}: falta la carga.`);
    if (!(num(f.l, 0) >= 0.03 && num(f.b, 0) >= 0.03)) err.push(`${nombre}, ${que}: la huella debe medir 3 cm o más en cada sentido.`);
    if ((v.modo || 'ejes') !== 'huellas' && f.gemelas && num(f.sep, 0) < num(f.b, 0)) {
      err.push(`${nombre}, ${que}: la separación entre gemelas no puede ser menor que el ancho de la huella.`);
    }
    if ((v.modo || 'ejes') !== 'huellas' && num(f.via, 0) > 0 && num(f.via, 0) < num(f.b, 0) * (f.gemelas ? 2 : 1)) {
      err.push(`${nombre}, ${que}: la vía es menor que el ancho de las ruedas.`);
    }
  });
  if (!(num(v.phi, 1) >= 1 && num(v.phi, 1) <= 3)) err.push(`${nombre}: el coeficiente de impacto φ debe estar entre 1 y 3.`);
  if (!(num(v.psi2, 0) >= 0 && num(v.psi2, 0) <= 1)) err.push(`${nombre}: ψ2 debe estar entre 0 y 1.`);
  if (!(num(v.q, 0) >= 0)) err.push(`${nombre}: la carga repartida no puede ser negativa.`);
  return err;
}

/**
 * Normaliza un vehículo de un catálogo o de un proyecto: números y valores por
 * defecto; null si no sirve para calcular.
 */
export function normalizarVehiculo(v, origen = '') {
  if (!v || typeof v !== 'object') return null;
  const modo = v.modo === 'huellas' ? 'huellas' : 'ejes';
  const eje = e => ({ x: num(e.x, 0), P: num(e.P, 0), via: num(e.via, 0), gemelas: !!e.gemelas, sep: num(e.sep, 0.35),
                      l: num(e.l, 0.2), b: num(e.b, 0.2) });
  const huella = h => ({ x: num(h.x, 0), y: num(h.y, 0), l: num(h.l, 0.2), b: num(h.b, 0.2), P: num(h.P, 0) });
  const out = {
    id: String(v.id || v.nombre || '').trim(), nombre: String(v.nombre || '').trim(),
    grupo: GRUPOS_VEHICULO.includes(v.grupo) ? v.grupo : 'Propios',
    fuente: String(v.fuente || ''), nota: String(v.nota || ''),
    largo: num(v.largo, null), ancho: num(v.ancho, null),
    phi: num(v.phi, 1), psi2: num(v.psi2, 0.3), q: num(v.q, 0),
    modo, ejes: modo === 'ejes' ? (v.ejes || []).map(eje) : [], huellas: modo === 'huellas' ? (v.huellas || []).map(huella) : [],
    origen: origen || v.origen || '',
  };
  if (!out.nombre || !huellasDe(out).length) return null;
  return out;
}

/** El vehículo con que empieza uno propio: un camión de dos ejes. */
export function vehiculoNuevo() {
  return {
    id: 'propio-' + Date.now().toString(36), nombre: 'Vehículo propio', grupo: 'Propios', fuente: 'definido en el proyecto',
    largo: 8, ancho: 2.5, phi: 1.2, psi2: 0.3, q: 0, modo: 'ejes',
    ejes: [{ x: 1.5, P: 70, via: 2.0, gemelas: false, sep: 0.35, l: 0.2, b: 0.3 },
           { x: 6.0, P: 115, via: 1.8, gemelas: true, sep: 0.35, l: 0.2, b: 0.25 }],
    huellas: [],
  };
}

/* Si un vehículo de catálogo se ha copiado al proyecto, la copia manda: el
   proyecto se calcula igual aunque el catálogo cambie. */
export const copiaVehiculo = v => JSON.parse(JSON.stringify(v));
