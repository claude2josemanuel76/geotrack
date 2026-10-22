/* ============================================================
   HINCA Suite · Modelo geotécnico · Rasgos de un renglón
   ------------------------------------------------------------
   El clasificador no ve el texto: ve una bolsa de RASGOS. Unos son
   léxicos —palabras, parejas de palabras y trozos de cuatro letras,
   que aguantan bien las erratas del OCR—, otros son de FORMA
   —cuántas celdas, si hay un rango, si aparece una unidad de peso
   o de presión, si empieza por «NIVEL»— y otros de CONTEXTO: cómo
   empiezan el renglón de arriba y el de abajo, porque «1,80 – 2,00»
   solo significa algo al lado de «Densidad aparente».

   Los números se cambian por «#» antes de nada: al modelo le
   interesa que haya un número con dos decimales, no cuál.
   ============================================================ */

const GRIEGO = { 'γ': ' gamma ', 'φ': ' phi ', 'ϕ': ' phi ', 'ɸ': ' phi ', 'τ': ' tau ',
                 'σ': ' sigma ', 'δ': ' delta ', 'ρ': ' rho ' };

export function normalizar(t) {
  return String(t || '')
    .replace(/[γφϕɸτσδρ]/g, c => GRIEGO[c] || ' ')
    .normalize('NFD').replace(/[̀-ͯ]/g, '')
    .toLowerCase()
    .replace(/[º°]/g, ' grado ')
    .replace(/[²]/g, '2').replace(/[³]/g, '3')
    .replace(/\s+/g, ' ')
    .trim();
}

/* números → «#», conservando la forma: «1,80» → «#,##», «24» → «##» */
const conAlmohadilla = t => t.replace(/\d/g, '#');

export function forma(texto, celdas) {
  const t = String(texto || '');
  const n = normalizar(t);
  const f = [];
  const nums = t.match(/\d+(?:[.,]\d+)?/g) || [];
  f.push('num=' + Math.min(nums.length, 4));
  if (/\d\s*(?:-|–|—|a|y)\s*\d/.test(t)) f.push('rango');
  if (/\d[.,]\d\d(?!\d)/.test(t)) f.push('dec2');
  if (/^\s*\d+(?:[.,]\d+)?\s*$/.test(t)) f.push('solo_num');
  if (/^\s*[<>]?\s*\d+\s*$/.test(t)) f.push('solo_entero');
  if (/kn\s*\/\s*m\s*3|t\s*\/\s*m\s*3|gr?\s*\/\s*cm\s*3|t\/m(?!\s*2)/i.test(t)) f.push('u_peso');
  if (/kpa|k[pg]f?\s*\/\s*cm|t\s*\/\s*m\s*2|kn\s*\/\s*m\s*2|mpa/i.test(t)) f.push('u_presion');
  if (/[º°]|grados/.test(t)) f.push('u_grado');
  if (/\d\s*m\b|\d\s*m\.|metros/i.test(t)) f.push('u_metro');
  if (/\b(?:ug|u\.g\.)\s*-?\s*(?:[ivx]+|\d+)\b/i.test(t)) f.push('ug');
  if (/^\s*[•·\-–>➢o]\s/.test(t) || /^\s*[•·\-–➢]\s*\|/.test(t)) f.push('vineta');
  if (/^\s*nivel\b/.test(n)) f.push('ini_nivel');
  if (/^\s*(?:de|desde)\s+\d/.test(n)) f.push('ini_de_num');
  if (/\bde\s+\d+(?:[.,]\d+)?\s*(?:a|-)\s*\d+(?:[.,]\d+)?\s*m/.test(n)) f.push('de_a_m');
  if (/:/.test(t)) f.push('dospuntos');
  if (/:\s*$/.test(t)) f.push('acaba_dospuntos');
  if (/=/.test(t)) f.push('igual');
  if (/^\s*\d+(?:\.\d+)*\.?-?\s+[A-ZÁÉÍÓÚ]/.test(t)) f.push('titulo_numerado');
  const letras = t.replace(/[^A-Za-zÁÉÍÓÚÑáéíóúñ]/g, '');
  if (letras.length >= 4 && letras === letras.toUpperCase()) f.push('mayusculas');
  const palabras = n.split(' ').filter(Boolean).length;
  f.push('larg=' + (palabras <= 1 ? 1 : palabras <= 3 ? 2 : palabras <= 7 ? 3 : palabras <= 15 ? 4 : 5));
  f.push('celdas=' + Math.min((celdas || []).length || 1, 4));
  return f;
}

function lexicos(n, pref, maxPal = 24) {
  const out = [];
  const p = conAlmohadilla(n).replace(/[^a-z0-9#,. ]/g, ' ').split(/\s+/).filter(Boolean).slice(0, maxPal);
  p.forEach(w => out.push(pref + 'w=' + w));
  for (let i = 0; i + 1 < p.length; i++) out.push(pref + 'b=' + p[i] + '_' + p[i + 1]);
  return out;
}

function letras4(n, max = 140) {
  const s = ' ' + conAlmohadilla(n).slice(0, max) + ' ';
  const out = [];
  for (let i = 0; i + 4 <= s.length; i++) out.push('c=' + s.slice(i, i + 4));
  return out;
}

const inicio = (r, k = 3) => normalizar(r ? r.texto : '').replace(/\d/g, '#').split(' ').slice(0, k);

/**
 * Rasgos de un renglón dentro de su página.
 * @param {{texto:string, celdas:object[]}} r
 * @param {{previo?:object, siguiente?:object, pos?:number}} ctx  pos en [0,1] dentro de la página
 */
export function rasgosDe(r, ctx = {}) {
  const n = normalizar(r.texto);
  const f = ['sesgo'];
  f.push(...lexicos(n, ''));
  f.push(...letras4(n));
  f.push(...forma(r.texto, r.celdas));
  /* la primera celda suele ser la etiqueta: pesa por separado */
  if (r.celdas && r.celdas.length > 1) f.push(...lexicos(normalizar(r.celdas[0].t), 'e:', 6));
  inicio(ctx.previo).forEach(w => f.push('p=' + w));
  inicio(ctx.siguiente).forEach(w => f.push('n=' + w));
  if (ctx.previo) forma(ctx.previo.texto, ctx.previo.celdas).forEach(x => f.push('pf:' + x));
  if (ctx.siguiente) forma(ctx.siguiente.texto, ctx.siguiente.celdas).forEach(x => f.push('nf:' + x));
  if (ctx.pos !== undefined) f.push('ypos=' + (ctx.pos < 0.12 ? 0 : ctx.pos > 0.88 ? 2 : 1));
  return f;
}

/** FNV-1a de 32 bits: el «hashing trick» que mantiene el modelo de tamaño fijo. */
export function hash(s) {
  let h = 0x811c9dc5;
  for (let i = 0; i < s.length; i++) {
    h ^= s.charCodeAt(i);
    h = Math.imul(h, 0x01000193);
  }
  return h >>> 0;
}

/** Índices (con repetición) de los rasgos en un espacio de tamaño dim. */
export function indices(rasgos, dim) {
  const m = dim - 1;
  return rasgos.map(x => hash(x) & m);
}
