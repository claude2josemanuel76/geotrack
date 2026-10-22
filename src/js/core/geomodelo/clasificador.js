/* ============================================================
   HINCA Suite · Modelo geotécnico · El clasificador
   ------------------------------------------------------------
   Regresión logística multiclase sobre rasgos dispersos con el
   «hashing trick»: cada rasgo cae en una de DIM casillas y cada
   clase tiene un peso por casilla. Predecir es sumar pesos y
   pasar por un softmax; entrenar, descenso por gradiente con
   AdaGrad. Nada más: se entiende, se entrena en segundos sobre
   decenas de miles de renglones y cabe en un archivo pequeño.

   Se escogió esto y no una red mayor porque lo que hay que
   decidir —«este renglón da el peso específico de una unidad»—
   depende de pocas palabras y de la forma del renglón, y porque
   tiene que poder volver a entrenarse dentro de la aplicación con
   las correcciones del usuario, en su propio ordenador.
   ============================================================ */
import { rasgosDe, indices } from './rasgos.js';

export const CLASES = ['otro', 'unidad', 'contacto', 'freatico', 'recomendado', 'tramo',
  'p_g', 'p_gs', 'p_phi', 'p_c', 'p_cu', 'p_qu', 'p_N', 'p_otro'];

export class Clasificador {
  constructor({ clases = CLASES, dim = 1 << 16, w = null } = {}) {
    this.clases = clases;
    this.dim = dim;
    this.K = clases.length;
    this.w = w || new Float32Array(this.K * dim);
  }

  puntuaciones(idx) {
    const s = new Float64Array(this.K);
    for (let k = 0; k < this.K; k++) {
      const base = k * this.dim;
      let a = 0;
      for (let i = 0; i < idx.length; i++) a += this.w[base + idx[i]];
      s[k] = a;
    }
    return s;
  }

  probabilidades(idx) {
    const s = this.puntuaciones(idx);
    let mx = -Infinity;
    for (const v of s) if (v > mx) mx = v;
    let z = 0;
    for (let k = 0; k < this.K; k++) { s[k] = Math.exp(s[k] - mx); z += s[k]; }
    for (let k = 0; k < this.K; k++) s[k] /= z;
    return s;
  }

  /** Clase más probable de un renglón en su contexto. */
  clasificar(renglon, ctx) {
    const p = this.probabilidades(indices(rasgosDe(renglon, ctx), this.dim));
    let best = 0;
    for (let k = 1; k < this.K; k++) if (p[k] > p[best]) best = k;
    return { clase: this.clases[best], p: p[best], dist: p };
  }

  /**
   * Entrena (o sigue entrenando) con ejemplos {idx, y, peso}.
   * @param {{idx:Int32Array|number[], y:number, peso?:number}[]} ejemplos
   */
  entrenar(ejemplos, { epocas = 10, tasa = 0.3, l2 = 1e-6, semilla = 7, alCambiar } = {}) {
    const g2 = new Float32Array(this.w.length).fill(1e-8);
    let s = semilla >>> 0;
    const azar = () => ((s = (Math.imul(s, 1664525) + 1013904223) >>> 0) / 4294967296);
    const orden = ejemplos.map((_, i) => i);
    for (let ep = 0; ep < epocas; ep++) {
      for (let i = orden.length - 1; i > 0; i--) {
        const j = Math.floor(azar() * (i + 1));
        [orden[i], orden[j]] = [orden[j], orden[i]];
      }
      let perdida = 0;
      for (const o of orden) {
        const e = ejemplos[o];
        const p = this.probabilidades(e.idx);
        const peso = e.peso || 1;
        perdida -= peso * Math.log(Math.max(p[e.y], 1e-12));
        for (let k = 0; k < this.K; k++) {
          const grad = peso * (p[k] - (k === e.y ? 1 : 0));
          if (Math.abs(grad) < 1e-5) continue;
          const base = k * this.dim;
          for (let i = 0; i < e.idx.length; i++) {
            const q = base + e.idx[i];
            const gr = grad + l2 * this.w[q];
            g2[q] += gr * gr;
            this.w[q] -= tasa * gr / Math.sqrt(g2[q]);
          }
        }
      }
      if (alCambiar) alCambiar(ep + 1, perdida / ejemplos.length);
    }
    return this;
  }

  /** A JSON compacto: pesos cuantizados a 8 bits por clase. */
  serializar(meta = {}) {
    const partes = [];
    const escalas = [];
    for (let k = 0; k < this.K; k++) {
      const fila = this.w.subarray(k * this.dim, (k + 1) * this.dim);
      let mx = 0;
      for (const v of fila) if (Math.abs(v) > mx) mx = Math.abs(v);
      const esc = mx / 127 || 1;
      const q = new Int8Array(this.dim);
      for (let i = 0; i < this.dim; i++) q[i] = Math.round(fila[i] / esc);
      escalas.push(esc);
      partes.push(aBase64(new Uint8Array(q.buffer)));
    }
    return { formato: 'hinca-geomodelo-1', clases: this.clases, dim: this.dim, escalas, pesos: partes, ...meta };
  }

  static cargar(j) {
    if (!j || j.formato !== 'hinca-geomodelo-1') throw new Error('formato de modelo desconocido');
    const m = new Clasificador({ clases: j.clases, dim: j.dim });
    j.pesos.forEach((b64, k) => {
      const q = new Int8Array(deBase64(b64).buffer);
      const esc = j.escalas[k];
      for (let i = 0; i < m.dim; i++) m.w[k * m.dim + i] = q[i] * esc;
    });
    return m;
  }
}

/* base64 que vale igual en Node y en el navegador */
function aBase64(u8) {
  if (typeof Buffer !== 'undefined') return Buffer.from(u8).toString('base64');
  let s = '';
  for (let i = 0; i < u8.length; i += 0x8000) s += String.fromCharCode(...u8.subarray(i, i + 0x8000));
  return btoa(s);
}
function deBase64(b64) {
  if (typeof Buffer !== 'undefined') return new Uint8Array(Buffer.from(b64, 'base64'));
  const s = atob(b64);
  const u8 = new Uint8Array(s.length);
  for (let i = 0; i < s.length; i++) u8[i] = s.charCodeAt(i);
  return u8;
}

/** Recorre un documento y clasifica todos sus renglones. */
export function clasificarDocumento(modelo, doc) {
  const out = [];
  for (const p of doc.paginas || []) {
    const R = p.renglones || [];
    R.forEach((r, i) => {
      const ctx = { previo: R[i - 1], siguiente: R[i + 1], pos: R.length > 1 ? i / (R.length - 1) : 0 };
      out.push({ pagina: p.n, i, r, ...modelo.clasificar(r, ctx) });
    });
  }
  return out;
}

/** Ejemplos de entrenamiento a partir de renglones etiquetados. */
export function ejemplosDe(doc, etiquetas, dim, pesoClase = {}) {
  const ej = [];
  for (const p of doc.paginas || []) {
    const R = p.renglones || [];
    R.forEach((r, i) => {
      const lab = etiquetas(p, i, r);
      if (!lab) return;
      const y = CLASES.indexOf(lab);
      if (y < 0) return;
      const ctx = { previo: R[i - 1], siguiente: R[i + 1], pos: R.length > 1 ? i / (R.length - 1) : 0 };
      ej.push({ idx: Int32Array.from(indices(rasgosDe(r, ctx), dim)), y, peso: pesoClase[lab] || 1 });
    });
  }
  return ej;
}
