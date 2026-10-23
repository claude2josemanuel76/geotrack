/* ============================================================
   HINCA Suite · Modelo geotécnico · Columnas de sondeo
   ------------------------------------------------------------
   La fuente más fiable de profundidades de un informe no es la
   prosa, son las columnas de sondeo y de calicata. Vienen de dos
   maneras:

   · ESCRITAS: «De 0,60 a 2,10 m. Arenas limosas ocres», «DE 0,25 A
     7,65 m: FORMACIÓN M2-2». Se leen tal cual.

   · DIBUJADAS: la cota de cada contacto («0,30», «2,40», «4,70»)
     va rotulada a la altura del contacto, y la unidad («UG-III»)
     en medio del estrato. Ahí lo que manda es la GEOMETRÍA: se
     busca la columna de cotas —números con dos decimales,
     alineados en vertical y que crecen hacia abajo en proporción a
     la altura—, se ajusta la recta altura→profundidad y cada
     etiqueta de unidad cae entre el contacto de encima y el de
     debajo. Los resultados de laboratorio que salen en la misma
     hoja también tienen dos decimales, pero no crecen con la
     altura: la recta los descarta.
   ============================================================ */
import { normalizar } from './rasgos.js';

const aNum = s => parseFloat(String(s).replace(',', '.'));
const ROM = { i: 1, ii: 2, iii: 3, iv: 4, v: 5, vi: 6, vii: 7, viii: 8, ix: 9, x: 10 };

/** Clave normalizada de una unidad: «UG-III» → «3», «NG Ia» → «1a», «M 1-2» → «M1-2». */
export function claveUnidad(txt) {
  /* sin la viñeta de una lista: « | QT3 – N1.- Terraza…» */
  const t = String(txt || '').replace(/^[\s|•·➢>]+/, '').trim();
  /* niveles de una formación de obra lineal: «QT3 - N1», «QT3 - NIVEL 2» (va
     antes que lo demás: si no, «… nivel 1» se quedaría en un «1» a secas) */
  const fn = t.match(/^\s*([A-Z][A-Za-z]{0,4}\d{1,3})\s*[-–]\s*N(?:IVEL)?\s?(\d{1,2})\b/i);
  if (fn) return fn[1].toUpperCase() + '-N' + (+fn[2]);
  let m = t.match(/\b(?:U\.?\s*G\.?|N\.?\s*G\.?|nivel(?:\s+geot[eé]cnico)?|unidad(?:\s+geot[eé]cnica)?|estrato|capa|horizonte(?:\s+H)?)\s*-?\s*([IVXivx]+|\d+)([a-dA-D])?\b/i)
    /* «Parámetros | H1 | H2»: horizontes por su código, solos en la celda */
    || t.match(/^\s*H\s?-?\s?(\d{1,2})()\s*$/);
  if (m) {
    const base = /^\d+$/.test(m[1]) ? String(+m[1]) : String(ROM[m[1].toLowerCase()] || m[1].toUpperCase());
    return base + (m[2] ? m[2].toLowerCase() : '');
  }
  /* formaciones de los estudios de obra lineal: «M1-2», «M 2-1», «Fm. M1-2»,
     «QAL», «QT». Hace falta el guion entre cifras, o que la celda sea solo el
     código: «M1» a secas es casi siempre una muestra, y «MN/m2», una unidad */
  m = t.match(/\b([MQ])\s?(\d)\s?-\s?(\d)\b/);
  if (m) return (m[1] + m[2] + '-' + m[3]).toUpperCase();
  m = t.match(/^\s*(?:(?:formaci[oó]n|fm\.?)\s+)?(Q\s?(?:AA|AL|T|CO|C|E))\s*$/i)
    || t.match(/(?:formaci[oó]n|fm\.)\s+(Q\s?(?:AA|AL|T|CO|C|E))\b/i);
  if (m) return m[1].replace(/\s/g, '').toUpperCase();
  return null;
}

export function esHojaDeSondeo(pagina) {
  const t = (pagina.renglones || []).slice(0, 30).map(r => normalizar(r.texto)).join(' ');
  return /(columna (lito|estratigr)|registro de(l)? sondeo|hoja de sondeo|parte de sondeo|sondeo n|log de sondeo|columna geotecnica)/.test(t)
    && /(sondeo|calicata|cata|pozo)/.test(t);
}

function nombreDeHoja(pagina) {
  for (const r of pagina.renglones.slice(0, 30)) {
    const m = r.texto.match(/designaci[oó]n\s*:?\s*\|?\s*([SCP]\s*-?\s*\d+[A-Z]?)/i)
      || r.texto.match(/\b((?:SONDEO|CALICATA|CATA|S|C|SC|SD|P)\s*[-Nº.]*\s*\d+[A-Z]?)\b/);
    if (m) return m[1].replace(/\s+/g, '').replace(/^SONDEO/i, 'S-').replace(/^CALICATA/i, 'C-').replace(/--/, '-');
  }
  return 'Sondeo ' + pagina.n;
}

/** Tramos escritos en una página: «De 0,60 a 2,10 m. Arenas limosas». */
export function tramosEscritos(pagina, enHoja = false) {
  const out = [];
  const R = pagina.renglones || [];
  let grupo = null;
  R.forEach((r, i) => {
    /* en una hoja de sondeo, «A partir de 5,40 m de profundidad aparece un
       nivel de limos…»: empieza un tramo que dura hasta el siguiente */
    if (enHoja) {
      const ap = r.texto.match(/^\s*a partir de (?:los\s+)?(\d{1,3}(?:[.,]\d{1,2})?)\s*m\.?\s*(?:de profundidad)?[,\s]*(?:aparece|se reconoce|se encuentra|comienza|se observa)?\s*(?:un nivel de\s+|una?\s+)?(.*)$/i);
      if (ap) {
        const sig = R.slice(i + 1, i + 3).map(x => x.celdas.map(c => c.t).filter(t => !/^\d+([.,]\d+)?$/.test(t)).join(' ')).join(' ');
        const texto = ((ap[2] || '') + ' ' + sig).trim();
        out.push({ desde: aNum(ap[1]), hasta: null, texto, unidad: claveUnidad(texto), pagina: pagina.n, fuente: r.texto.slice(0, 120), grupo });
        return;
      }
    }
    /* «Cata 3 | NIVEL | Litología»: empieza la columna de otra calicata */
    /* «Sondeo 1: profundidad 0,00 – 10,00 m»: lo mismo, con su profundidad */
    const cab = r.texto.match(/^\s*((?:cata|calicata|sondeo|pozo|s|c)\s*[-nº.]*\s*\d+[a-z]?)\s*(?:\||$|:\s*prof(?:undidad|\.)?\b)/i);
    if (cab && r.celdas.length <= 4 && (!/\d[.,]\d/.test(r.texto) || /:\s*prof/i.test(r.texto))) {
      grupo = /:\s*prof/i.test(r.texto)
        ? cab[1].replace(/^\s*sondeo\s*[-nº.]*\s*/i, 'S-').replace(/^\s*(?:calicata|cata)\s*[-nº.]*\s*/i, 'C-').replace(/^\s*pozo\s*[-nº.]*\s*/i, 'P-')
        : cab[1].replace(/\s+/g, ' ');
    }
    /* tablas de calicatas: «0,70-2,50 m | NG Ia | Arcillas limosas…» */
    const fila = r.celdas[0] && r.celdas[0].t.match(/^(\d{1,3}(?:[.,]\d{1,2})?)\s*[-–]\s*(\d{1,3}(?:[.,]\d{1,2})?)\s*m\.?$/i);
    if (fila && r.celdas.length >= 2) {
      const k = r.celdas.slice(1, 3).map(c => claveUnidad(c.t)).find(Boolean) || null;
      const texto = r.celdas.slice(1).map(c => c.t).filter(t => !claveUnidad(t) || t.length > 12).join(' ');
      out.push({ desde: aNum(fila[1]), hasta: aNum(fila[2]), texto, unidad: k, pagina: pagina.n,
                 fuente: r.texto.slice(0, 120), grupo });
      return;
    }
    for (const c of r.celdas) {
      const m = c.t.match(/^(?:[•·\-–]\s*)?(?:de|desde)\s+(\d{1,3}(?:[.,]\d{1,2})?)\s*(?:m\.?\s*)?(?:a|-|hasta)\s*(\d{1,3}(?:[.,]\d{1,2})?)\s*m\.?\s*[:.,-]?\s*(.*)$/i);
      if (!m) continue;
      if (/muestra|intervalo/i.test(c.t)) continue;
      let texto = m[3] || '';
      /* la descripción sigue a veces en los renglones de debajo */
      for (let k = i + 1; k < Math.min(R.length, i + 3) && texto.length < 60; k++) {
        if (/^(?:de|desde)\s+\d/i.test(R[k].texto)) break;
        texto += ' ' + R[k].celdas.map(x => x.t).filter(x => !/^\d+([.,]\d+)?$/.test(x)).join(' ');
      }
      out.push({ desde: aNum(m[1]), hasta: aNum(m[2]), texto: texto.trim(), unidad: claveUnidad(texto),
                 pagina: pagina.n, fuente: c.t, grupo });
    }
  });
  return out;
}

/** Recta por mínimos cuadrados y su R². */
function recta(pts) {
  const n = pts.length;
  const mx = pts.reduce((s, p) => s + p.x, 0) / n, my = pts.reduce((s, p) => s + p.y, 0) / n;
  let sxy = 0, sxx = 0, syy = 0;
  pts.forEach(p => { sxy += (p.x - mx) * (p.y - my); sxx += (p.x - mx) ** 2; syy += (p.y - my) ** 2; });
  const b = sxx ? sxy / sxx : 0;
  return { a: my - b * mx, b, r2: sxx && syy ? (sxy * sxy) / (sxx * syy) : 0 };
}

/**
 * Columna dibujada: contactos por geometría y unidades entre contactos.
 * @returns {{nombre:string, tramos:object[], pagina:number}|null}
 */
export function columnaDibujada(pagina) {
  const celdas = [];
  pagina.renglones.forEach(r => r.celdas.forEach(c => celdas.push({ ...c, y: r.y })));
  /* candidatos a cota de contacto: «0,30», «4,70»… */
  const cand = celdas.filter(c => /^\d{1,2}[.,]\d{2}$/.test(c.t.trim()))
    .map(c => ({ x: (c.x + c.x2) / 2, y: c.y, d: aNum(c.t), sep: c.t.includes(',') ? ',' : '.' }))
    .filter(c => c.d > 0 && c.d < 80);
  if (cand.length < 2) return null;
  /* agrupar por columna (x) —y por el separador decimal: la escala de
     profundidad y las cotas de contacto a veces van en la misma columna, unas
     con punto y otras con coma— y quedarse con la que crece con la altura */
  const grupos = [];
  cand.sort((a, b) => a.x - b.x).forEach(c => {
    const g = grupos.find(q => Math.abs(q.x - c.x) < 22 && q.sep === c.sep);
    if (g) { g.ps.push(c); g.x = (g.x * (g.ps.length - 1) + c.x) / g.ps.length; } else grupos.push({ x: c.x, sep: c.sep, ps: [c] });
  });
  /* una escala (0,20 · 0,40 · 0,60…) va a paso fijo; los contactos, no */
  const esEscala = ps => {
    if (ps.length < 4) return false;
    const pasos = ps.slice(1).map((p, i) => Math.round((p.d - ps[i].d) * 100) / 100);
    /* a la escala le falta a veces algún rótulo (el «1,00» sale como «1»):
       basta con que la mayoría de los pasos sean iguales y redondos */
    return [0.1, 0.2, 0.25, 0.5, 1].some(s => pasos.filter(x => Math.abs(x - s) < 0.011).length >= 0.6 * pasos.length);
  };
  let mejor = null;
  for (const g of grupos) {
    const unicos = [];
    g.ps.sort((a, b) => a.y - b.y).forEach(p => { if (!unicos.some(u => Math.abs(u.d - p.d) < 0.005)) unicos.push(p); });
    if (unicos.length < 2 || esEscala(unicos)) continue;
    const crece = unicos.every((p, i) => i === 0 || p.d > unicos[i - 1].d);
    if (!crece) continue;
    const f = recta(unicos.map(p => ({ x: p.y, y: p.d })));
    if (f.b <= 0 || f.r2 < 0.97) continue;
    if (!mejor || unicos.length > mejor.ps.length) mejor = { ...g, ps: unicos, f };
  }
  if (!mejor) return null;
  const contactos = [0, ...mejor.ps.map(p => p.d)];
  const prof = y => mejor.f.a + mejor.f.b * y;

  /* etiquetas de unidad en la hoja */
  const etiquetas = [];
  celdas.forEach(c => {
    const t = c.t.trim();
    if (/^(?:U\.?\s*G\.?|N\.?\s*G\.?)\s*-?\s*([IVX]+|\d+)[a-d]?$/i.test(t) || /(^|\s)(?:UG|U\.G\.)\s*-\s*[IVX]+\b/.test(t)) {
      const k = claveUnidad(t);
      /* una etiqueta rotulada un pelín por encima de la boca es del primer tramo */
      if (k) etiquetas.push({ k, y: c.y, d: Math.max(0.01, prof(c.y)) });
    }
  });
  if (!etiquetas.length) return null;
  /* fin del sondeo: «FIN DE SONDEO» o la última cota */
  let fin = contactos[contactos.length - 1];
  const finR = pagina.renglones.find(r => /fin de (sondeo|calicata|cata)/i.test(r.texto));
  /* el rótulo va un poco por debajo de la última cota: si cae cerca, manda la cota */
  if (finR && prof(finR.y) > fin + 0.5) fin = Math.round(prof(finR.y) * 100) / 100;

  /* La etiqueta de cada unidad va en el CENTRO de su tramo: a menudo es una
     celda fusionada que abarca varias subcapas de la misma unidad, y las
     cotas de en medio separan esas subcapas, no unidades. Se eligen las
     fronteras —entre las cotas de la hoja— que dejan cada etiqueta lo más
     centrada posible en el suyo: programación dinámica sobre las cotas. */
  const ets = [];
  etiquetas.sort((a, b) => a.d - b.d).forEach(e => {
    const u = ets[ets.length - 1];
    if (u && u.k === e.k) return;                // la misma unidad rotulada dos veces
    ets.push(e);
  });
  const C = [...new Set([...contactos, fin].map(c => Math.round(c * 100) / 100))].sort((a, b) => a - b);
  const K = ets.length, M = C.length;
  const coste = Array.from({ length: K + 1 }, () => new Array(M).fill(Infinity));
  const desdeI = Array.from({ length: K + 1 }, () => new Array(M).fill(-1));
  coste[0][0] = 0;
  for (let j = 1; j <= K; j++) {
    const l = ets[j - 1].d;
    for (let b = 1; b < M; b++) {
      if (j === K && b !== M - 1) continue;
      for (let a = 0; a < b; a++) {
        if (!isFinite(coste[j - 1][a])) continue;
        if (l < C[a] - 0.15 || l > C[b] + 0.15) continue;
        const e = coste[j - 1][a] + (l - (C[a] + C[b]) / 2) ** 2;
        if (e < coste[j][b]) { coste[j][b] = e; desdeI[j][b] = a; }
      }
    }
  }
  let fronteras = null;
  if (isFinite(coste[K][M - 1])) {
    fronteras = [C[M - 1]];
    let b = M - 1;
    for (let j = K; j >= 1; j--) { b = desdeI[j][b]; fronteras.unshift(C[b]); }
  } else {
    /* etiquetas fuera de lo que cubren las cotas: cada una a su intervalo */
    fronteras = [0];
    for (let i = 0; i + 1 < K; i++) {
      const sig = contactos.filter(c => c > ets[i].d && c <= ets[i + 1].d);
      fronteras.push(sig.length ? sig[0] : (ets[i].d + ets[i + 1].d) / 2);
    }
    fronteras.push(Math.max(fin, fronteras[fronteras.length - 1]));
  }
  const lista = contactos.slice(1).map(c => String(c).replace('.', ',')).join(' · ');
  const tramos = [];
  ets.forEach((e, i) => {
    const desde = fronteras[i], hasta = fronteras[i + 1];
    if (!(hasta > desde)) return;
    tramos.push({ desde: Math.round(desde * 100) / 100, hasta: Math.round(hasta * 100) / 100, unidad: e.k,
                  pagina: pagina.n, fuente: `columna dibujada (cotas ${lista})` });
  });
  return tramos.length ? { nombre: nombreDeHoja(pagina), tramos, pagina: pagina.n } : null;
}

/**
 * Todas las columnas de sondeo de un documento, juntando las hojas de un
 * mismo sondeo.
 */
export function columnasDelDocumento(doc) {
  const porNombre = new Map();
  let ultimoGrupo = null;
  for (const p of doc.paginas || []) {
    const hoja = esHojaDeSondeo(p);
    const dibujada = hoja ? columnaDibujada(p) : null;
    const cols = [];
    if (dibujada) { cols.push(dibujada); ultimoGrupo = null; }
    else {
      /* tramos escritos, separados por calicata si la página trae varias */
      const escritos = tramosEscritos(p, hoja);
      /* los de arriba de la página que no empiezan en la superficie siguen el
         sondeo de la página anterior («De 3,80 a 6,00 m» tras el salto) */
      if (!hoja && ultimoGrupo && escritos.length && !escritos[0].grupo && escritos[0].desde > 0) {
        for (const t of escritos) { if (t.grupo) break; t.grupo = ultimoGrupo; }
      }
      ultimoGrupo = escritos.length ? (escritos[escritos.length - 1].grupo || null) : ultimoGrupo;
      const grupos = new Map();
      escritos.forEach(t => {
        const k = t.grupo || (hoja ? nombreDeHoja(p) : 'Página ' + p.n);
        if (!grupos.has(k)) grupos.set(k, []);
        grupos.get(k).push(t);
      });
      for (const [k, ts] of grupos) {
        const conProf = ts.length >= 2 || (ts.length === 1 && ts[0].unidad);
        if (conProf) cols.push({ nombre: k, tramos: ts, pagina: p.n });
      }
    }
    for (const col of cols) {
      const prev = porNombre.get(col.nombre);
      if (prev) {
        col.tramos.forEach(t => { if (!prev.tramos.some(q => Math.abs(q.desde - t.desde) < 0.02)) prev.tramos.push(t); });
        prev.tramos.sort((a, b) => a.desde - b.desde);
      } else porNombre.set(col.nombre, col);
    }
  }
  /* los tramos abiertos («a partir de…») acaban donde empieza el siguiente o
     en el fondo del sondeo, si la hoja lo dice */
  for (const col of porNombre.values()) {
    col.tramos.sort((a, b) => a.desde - b.desde);
    const hoja = (doc.paginas || []).find(q => q.n === col.pagina);
    const tot = hoja && hoja.renglones.map(r => r.texto.match(/profundidad total[^\d]{0,12}(\d{1,3}(?:[.,]\d{1,2})?)\s*m/i)).find(Boolean);
    col.tramos.forEach((t, i) => {
      if (t.hasta !== null) return;
      const sig = col.tramos.slice(i + 1).find(q => q.desde > t.desde);
      t.hasta = sig ? sig.desde : (tot ? aNum(tot[1]) : null);
    });
    col.tramos = col.tramos.filter((t, i, ts) => !(t.hasta === null && i < ts.length - 1));
    /* tramos repetidos o solapados por venir de dos hojas: fuera */
    col.tramos = col.tramos.filter((t, i, ts) => i === 0 || t.desde >= ts[i - 1].desde + 0.02 || t.unidad !== ts[i - 1].unidad);
  }
  return [...porNombre.values()];
}
