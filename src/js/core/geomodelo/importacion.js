/* ============================================================
   HINCA Suite · Modelo geotécnico · De la lectura a la revisión
   ------------------------------------------------------------
   Lo que la pantalla de importación necesita del modelo, sin nada
   de pantalla, para poder probarlo:

   · montar el documento —páginas en renglones— con lo que haya
     devuelto la lectura: la capa de texto del PDF o el OCR;
   · y, cuando el usuario aplica, sacar de lo que ha confirmado los
     ejemplos con los que el modelo aprende en este equipo.
   ============================================================ */
import { paginaDeFragmentos, fragmentosDePdfjs, fragmentosDeOcr, prepararPaginas } from './documento.js';
import { normalizar } from './rasgos.js';

/** El documento que lee el modelo, o null si la lectura no trae páginas. */
export function documentoDeOrigen(origen) {
  if (!origen) return null;
  if (Array.isArray(origen.paginasPdf) && origen.paginasPdf.length) {
    return { nombre: origen.nombre || '', paginas: prepararPaginas(origen.paginasPdf.map(p =>
      paginaDeFragmentos(fragmentosDePdfjs(p.items, p.vista), { n: p.n, ancho: p.ancho, alto: p.alto }))) };
  }
  if (Array.isArray(origen.ocr) && origen.ocr.length) {
    return { nombre: origen.nombre || '', ocr: true, paginas: prepararPaginas(origen.ocr.map(p =>
      paginaDeFragmentos(fragmentosDeOcr(p.palabras || []), { n: p.pagina, ancho: p.ancho, alto: p.alto }))) };
  }
  return null;
}

/* el renglón del documento del que salió un dato */
function renglonDe(doc, fuente) {
  if (!fuente || !fuente.pagina || !fuente.texto) return null;
  const p = (doc.paginas || []).find(x => x.n === fuente.pagina);
  if (!p) return null;
  const pref = String(fuente.texto).slice(0, 60);
  const i = p.renglones.findIndex(r => r.texto.startsWith(pref) || pref.startsWith(r.texto.slice(0, 60)));
  return i >= 0 ? { p, i } : null;
}

const ejemplo = ({ p, i }, clase) => {
  const R = p.renglones;
  const ctx = r => (r ? { texto: r.texto, celdas: r.celdas.map(c => ({ t: c.t })) } : null);
  return { texto: R[i].texto, celdas: R[i].celdas.map(c => ({ t: c.t })),
           previo: ctx(R[i - 1]), siguiente: ctx(R[i + 1]),
           pos: R.length > 1 ? i / (R.length - 1) : 0, clase };
};

const LEX = {
  g: /densidad|peso (especifico|unitario)|gamma/, phi: /rozamiento|friccion|phi/,
  c: /cohesion/, cu: /sin drenaje|\bcu\b/, N: /spt|n\s*30|golpe/,
};

/**
 * Ejemplos de aprendizaje a partir de lo que el usuario aplica.
 * - Un dato que el modelo leyó y el usuario dejó igual: su renglón es un
 *   buen ejemplo de ese parámetro.
 * - Un dato que el modelo no encontró y el usuario tecleó: se busca en el
 *   informe un renglón que nombre el parámetro y lleve ese número.
 * Lo que el usuario cambió no enseña nada seguro y no se usa.
 */
export function ejemplosDeConfirmacion(doc, propuestos, aplicados) {
  if (!doc) return [];
  const out = [];
  (aplicados || []).forEach((a, i) => {
    const pr = propuestos[i];
    if (!pr) return;
    const fuentes = pr.__fuentes || {};
    for (const campo of ['g', 'gs', 'phi', 'c', 'cu', 'N']) {
      const vModelo = pr.__leido ? pr.__leido[campo] : undefined;
      const vFinal = a[campo];
      if (vFinal === null || vFinal === undefined || !isFinite(vFinal)) continue;
      if (vModelo !== undefined && vModelo !== null && Math.abs(vModelo - vFinal) < 1e-6 && fuentes[campo]) {
        const r = renglonDe(doc, fuentes[campo]);
        if (r) out.push(ejemplo(r, 'p_' + campo));
      } else if ((vModelo === undefined || vModelo === null) && LEX[campo]) {
        /* tecleado por el usuario: ¿dónde lo dice el informe? */
        const txt = String(vFinal).replace('.', ',');
        for (const p of doc.paginas || []) {
          const i = p.renglones.findIndex(r => LEX[campo].test(normalizar(r.texto))
            && (r.texto.includes(txt) || r.texto.includes(String(vFinal))));
          if (i >= 0) { out.push(ejemplo({ p, i }, 'p_' + campo)); break; }
        }
      }
    }
  });
  return out;
}
