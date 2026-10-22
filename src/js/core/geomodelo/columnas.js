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
  const t = String(txt || '').trim();
  let m = t.match(/\b(?:U\.?\s*G\.?|N\.?\s*G\.?|nivel(?:\s+geot[eé]cnico)?|unidad(?:\s+geot[eé]cnica)?|estrato|capa|horizonte)\s*-?\s*([IVXivx]+|\d+)([a-dA-D])?\b/i);
  if (m) {
    const base = /^\d+$/.test(m[1]) ? String(+m[1]) : String(ROM[m[1].toLowerCase()] || m[1].toUpperCase());
    return base + (m[2] ? m[2].toLowerCase() : '');
  }
  m = t.match(/\b([MQ])\s*([A-Z]{0,2})\s*(\d)?\s*[-.]?\s*(\d)?\b/);
  if (m && (m[2] || m[3])) return (m[1] + (m[2] || '') + (m[3] || '') + (m[4] ? '-' + m[4] : '')).toUpperCase();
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
export function tramosEscritos(pagina) {
  const out = [];
  const R = pagina.renglones || [];
  R.forEach((r, i) => {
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
                 pagina: pagina.n, fuente: c.t });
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
    .map(c => ({ x: (c.x + c.x2) / 2, y: c.y, d: aNum(c.t) })).filter(c => c.d > 0 && c.d < 80);
  if (cand.length < 2) return null;
  /* agrupar por columna (x) y quedarse con la que crece con la altura */
  const grupos = [];
  cand.sort((a, b) => a.x - b.x).forEach(c => {
    const g = grupos.find(q => Math.abs(q.x - c.x) < 22);
    if (g) { g.ps.push(c); g.x = (g.x * (g.ps.length - 1) + c.x) / g.ps.length; } else grupos.push({ x: c.x, ps: [c] });
  });
  let mejor = null;
  for (const g of grupos) {
    const unicos = [];
    g.ps.sort((a, b) => a.y - b.y).forEach(p => { if (!unicos.some(u => Math.abs(u.d - p.d) < 0.005)) unicos.push(p); });
    if (unicos.length < 2) continue;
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
      if (k) etiquetas.push({ k, y: c.y, d: prof(c.y) });
    }
  });
  if (!etiquetas.length) return null;
  /* fin del sondeo: «FIN DE SONDEO» o la última cota */
  let fin = contactos[contactos.length - 1];
  const finR = pagina.renglones.find(r => /fin de (sondeo|calicata|cata)/i.test(r.texto));
  if (finR) fin = Math.max(fin, prof(finR.y));

  const tramos = [];
  etiquetas.sort((a, b) => a.d - b.d).forEach(e => {
    const techo = Math.max(...contactos.filter(c => c <= e.d + 0.05));
    const bajo = contactos.filter(c => c > e.d + 0.05);
    const muro = bajo.length ? Math.min(...bajo) : fin;
    if (muro <= techo) return;
    const u = tramos[tramos.length - 1];
    if (u && u.unidad === e.k) { u.hasta = Math.max(u.hasta, muro); return; }
    tramos.push({ desde: techo, hasta: Math.round(muro * 100) / 100, unidad: e.k, pagina: pagina.n,
                  fuente: `columna dibujada, contactos ${contactos.slice(1).map(c => String(c).replace('.', ',')).join(' · ')}` });
  });
  return tramos.length ? { nombre: nombreDeHoja(pagina), tramos, pagina: pagina.n } : null;
}

/**
 * Todas las columnas de sondeo de un documento, juntando las hojas de un
 * mismo sondeo.
 */
export function columnasDelDocumento(doc) {
  const porNombre = new Map();
  for (const p of doc.paginas || []) {
    const hoja = esHojaDeSondeo(p);
    let col = hoja ? columnaDibujada(p) : null;
    const escritos = tramosEscritos(p);
    if (!col && escritos.length >= 2) col = { nombre: hoja ? nombreDeHoja(p) : 'Página ' + p.n, tramos: escritos, pagina: p.n };
    if (!col) continue;
    const prev = porNombre.get(col.nombre);
    if (prev) {
      col.tramos.forEach(t => { if (!prev.tramos.some(q => Math.abs(q.desde - t.desde) < 0.02)) prev.tramos.push(t); });
      prev.tramos.sort((a, b) => a.desde - b.desde);
    } else porNombre.set(col.nombre, col);
  }
  return [...porNombre.values()];
}
