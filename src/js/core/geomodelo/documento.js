/* ============================================================
   HINCA Suite · Modelo geotécnico · La página como renglones
   ------------------------------------------------------------
   Todo lo que el modelo lee pasa antes por aquí: una página es
   una lista de RENGLONES, y cada renglón, una lista de CELDAS con
   su posición. Da igual que la página venga de la capa de texto
   de un PDF o del OCR: sale lo mismo.

   Dos cosas que hay que arreglar al construirlos, porque si no
   el modelo aprende basura:

   · Los SUPERÍNDICES. En «t/m³» o «Kp/cm²» el exponente va en un
     cuerpo de letra menor y un poco más alto, y la capa de texto
     lo da como fragmento suelto: sin cuidado acaba en el renglón
     de arriba y el «3» se lee como un dato. Aquí se pega a su
     renglón.

   · Las CELDAS. Dentro de un renglón, dos fragmentos separados por
     mucho blanco son dos celdas («Densidad aparente | 1,80 – 2,00»).
     Esa separación es lo que permite leer una tabla de dos
     columnas —etiqueta y valor— aunque la etiqueta ocupe dos líneas.
   ============================================================ */

const mediana = xs => {
  if (!xs.length) return 0;
  const s = xs.slice().sort((a, b) => a - b);
  return s[s.length >> 1];
};

/**
 * Renglones de una página a partir de fragmentos con coordenadas de
 * pantalla (y hacia abajo, en la línea base).
 * @param {{t:string, x:number, x2:number, y:number, h:number}[]} fr
 * @param {{n?:number, ancho?:number, alto?:number}} op
 */
export function paginaDeFragmentos(fr, op = {}) {
  const frag = (fr || []).filter(f => f && f.t && String(f.t).trim())
    .map(f => ({ ...f, t: String(f.t), h: Math.max(+f.h || 0, 1) }));
  const pagina = { n: op.n || 1, ancho: op.ancho || 0, alto: op.alto || 0, renglones: [] };
  if (!frag.length) return pagina;

  const hMed = mediana(frag.map(f => f.h));
  const normales = frag.filter(f => f.h >= 0.72 * hMed);
  const menudos = frag.filter(f => f.h < 0.72 * hMed);

  /* renglones por línea base */
  const grupos = [];
  normales.sort((a, b) => a.y - b.y || a.x - b.x).forEach(f => {
    const g = grupos.find(r => Math.abs(r.y - f.y) <= 0.45 * Math.min(r.h, f.h));
    if (g) { g.fs.push(f); g.h = Math.max(g.h, f.h); }
    else grupos.push({ y: f.y, h: f.h, fs: [f] });
  });

  /* exponentes y subíndices: a su renglón, no al de arriba */
  menudos.forEach(f => {
    let mejor = null, d = Infinity;
    grupos.forEach(g => {
      const x1 = Math.min(...g.fs.map(q => q.x)) - g.h, x2 = Math.max(...g.fs.map(q => q.x2)) + 2 * g.h;
      if (f.x < x1 || f.x > x2) return;
      if (f.y < g.y - 0.8 * g.h || f.y > g.y + 0.5 * g.h) return;
      const dd = Math.abs(f.y - g.y);
      if (dd < d) { d = dd; mejor = g; }
    });
    if (mejor) mejor.fs.push({ ...f, menudo: true });
    else grupos.push({ y: f.y, h: f.h, fs: [f] });
  });

  grupos.sort((a, b) => a.y - b.y);
  pagina.renglones = grupos.map(g => {
    const fs = g.fs.sort((a, b) => a.x - b.x);
    const celdas = [];
    fs.forEach(f => {
      const u = celdas[celdas.length - 1];
      const hueco = u ? f.x - u.x2 : Infinity;
      if (u && hueco <= 0.9 * g.h) {
        /* un exponente va pegado; entre palabras, un espacio si hay blanco */
        const junto = f.menudo || hueco < 0.12 * g.h;
        u.t += (junto ? '' : ' ') + f.t.trim();
        u.x2 = Math.max(u.x2, f.x2);
      } else {
        celdas.push({ x: f.x, x2: f.x2, t: f.t.trim() });
      }
    });
    celdas.forEach(c => { c.t = c.t.replace(/\s+/g, ' ').trim(); });
    const limpias = celdas.filter(c => c.t);
    return { y: g.y, h: g.h, celdas: limpias, texto: limpias.map(c => c.t).join(' | ') };
  }).filter(r => r.celdas.length);
  pagina.renglones = fusionarFilasPartidas(pagina.renglones, op.ancho || 0);
  return pagina;
}

/**
 * En las tablas de dos columnas —etiqueta y valor— el valor va centrado en su
 * celda y la etiqueta no siempre: salen a alturas algo distintas y acaban en
 * renglones separados, y entonces cada valor se empareja con la etiqueta de
 * al lado. Pasa sobre todo con el OCR. Un renglón con solo la etiqueta a la
 * izquierda y otro con solo el valor a la derecha, casi a la misma altura, se
 * juntan; cada valor, con la etiqueta más cercana.
 */
export function fusionarFilasPartidas(renglones, ancho) {
  if (renglones.length < 2) return renglones;
  const W = ancho || Math.max(...renglones.flatMap(r => r.celdas.map(c => c.x2)));
  const corte = W * 0.5;
  const izq = r => r.celdas.every(c => c.x2 < corte + W * 0.08) && r.celdas[0].x < W * 0.4;
  const der = r => r.celdas.every(c => c.x > corte - W * 0.05);
  const usados = new Set();
  const pares = [];
  renglones.forEach((r, i) => {
    if (!der(r) || izq(r)) return;
    let mejor = -1, d = Infinity;
    for (let j = Math.max(0, i - 2); j <= Math.min(renglones.length - 1, i + 2); j++) {
      if (j === i || usados.has(j)) continue;
      const q = renglones[j];
      if (!izq(q) || der(q)) continue;
      const dy = Math.abs(q.y - r.y);
      if (dy < 0.75 * Math.max(q.h, r.h) && dy < d) { d = dy; mejor = j; }
    }
    if (mejor >= 0) { usados.add(mejor); usados.add(i); pares.push([mejor, i]); }
  });
  if (!pares.length) return renglones;
  const quitar = new Set(pares.map(p => p[1]));
  return renglones.map((r, i) => {
    if (quitar.has(i)) return null;
    const p = pares.find(x => x[0] === i);
    if (!p) return r;
    const celdas = [...r.celdas, ...renglones[p[1]].celdas].sort((a, b) => a.x - b.x);
    return { ...r, h: Math.max(r.h, renglones[p[1]].h), celdas, texto: celdas.map(c => c.t).join(' | ') };
  }).filter(Boolean);
}

/**
 * DOS PÁGINAS EN UNA HOJA. Hay informes maquetados a dos por hoja —una A3
 * apaisada con dos A4 de pie, con «18 | 19» al pie—, y entonces cada renglón
 * junta una frase de la página izquierda con otra de la derecha, y la tabla
 * de una se mezcla con el texto de la otra. Si la hoja es apaisada y tiene en
 * el centro una calle en blanco que el texto no cruza, se parte en dos: la
 * izquierda se queda con su número y la derecha lleva medio más (18 y 18,5).
 * Una hoja de sondeo no se parte nunca: allí la calle separa la columna de
 * cotas de su descripción, y van juntas.
 */
export function partirPaginaDoble(pagina) {
  const W = +pagina.ancho || 0, H = +pagina.alto || 0;
  const R = pagina.renglones || [];
  if (!(W > H * 1.2) || R.length < 12) return [pagina];
  const cab = R.slice(0, 30).map(r => r.texto.toLowerCase()).join(' ');
  if (/(columna (lito|estratigr)|registro de(l)? sondeo|hoja de sondeo|parte de sondeo|log de sondeo)/.test(cab)) return [pagina];
  const celdas = R.flatMap(r => r.celdas);
  /* la calle: la franja vacía más ancha entre el 38 y el 62 % del ancho; se
     tolera algún rótulo que la cruce (un título de cabecera a todo lo ancho) */
  const N = 100, ocup = new Array(N).fill(0);
  celdas.forEach(c => {
    for (let i = Math.max(0, Math.floor(c.x / W * N)); i <= Math.min(N - 1, Math.floor(c.x2 / W * N)); i++) ocup[i]++;
  });
  const tolera = Math.max(1, Math.round(celdas.length * 0.015));
  let mejor = null;
  for (let i = 38; i <= 62; i++) {
    if (ocup[i] > tolera) continue;
    let j = i;
    while (j + 1 <= 62 && ocup[j + 1] <= tolera) j++;
    if (!mejor || j - i > mejor[1] - mejor[0]) mejor = [i, j];
    i = j;
  }
  if (!mejor || mejor[1] - mejor[0] + 1 < 2) return [pagina];
  const corte = (mejor[0] + mejor[1] + 1) / 2 / N * W;
  const lados = [[], []];
  R.forEach(r => {
    const iz = r.celdas.filter(c => (c.x + c.x2) / 2 < corte);
    const de = r.celdas.filter(c => (c.x + c.x2) / 2 >= corte).map(c => ({ ...c, x: c.x - corte, x2: c.x2 - corte }));
    if (iz.length) lados[0].push({ ...r, celdas: iz, texto: iz.map(c => c.t).join(' | ') });
    if (de.length) lados[1].push({ ...r, celdas: de, texto: de.map(c => c.t).join(' | ') });
  });
  /* las dos mitades tienen que ser páginas de verdad, no un margen con notas;
     con una calle ancha basta poco texto a cada lado (una mitad puede ser casi
     toda una foto de la tabla de ensayos) */
  const n0 = lados[0].length, n1 = lados[1].length;
  const ancha = mejor[1] - mejor[0] + 1 >= 5;
  if (ancha ? Math.min(n0, n1) < 2 : (Math.min(n0, n1) < 6 || Math.min(n0, n1) < 0.25 * Math.max(n0, n1))) return [pagina];
  const n = +pagina.n || 1;
  return [
    { ...pagina, n, ancho: corte, renglones: fusionarFilasPartidas(lados[0], corte), doble: 'izquierda' },
    { ...pagina, n: n + 0.5, ancho: W - corte, renglones: fusionarFilasPartidas(lados[1], W - corte), doble: 'derecha' },
  ];
}

/** Las páginas de un documento, con las hojas dobles ya partidas. */
export function prepararPaginas(paginas) {
  return (paginas || []).flatMap(partirPaginaDoble);
}

/** Cómo se nombra una página al usuario: «18», o «18 (mitad derecha)». */
export function rotuloPagina(n) {
  const v = +n;
  return Number.isInteger(v) || !(v > 0) ? String(n) : `${Math.floor(v)} (mitad derecha)`;
}

/**
 * Fragmentos de pdf.js (getTextContent) a coordenadas de pantalla. Se deja
 * aquí, sin depender de pdf.js, para poder probarlo y para usarlo igual en
 * el proceso principal que en las herramientas de entrenamiento.
 */
export function fragmentosDePdfjs(items, vista) {
  /* «vista» es la matriz del viewport de pdf.js: pasa a coordenadas de
     pantalla y tiene en cuenta el giro de la página. Sin ella, una hoja
     apaisada —las tablas resumen lo son casi siempre— parece toda girada. */
  const v = Array.isArray(vista) ? vista : [1, 0, 0, -1, 0, +vista || 0];
  const por = (m1, m2) => [
    m1[0] * m2[0] + m1[2] * m2[1], m1[1] * m2[0] + m1[3] * m2[1],
    m1[0] * m2[2] + m1[2] * m2[3], m1[1] * m2[2] + m1[3] * m2[3],
    m1[0] * m2[4] + m1[2] * m2[5] + m1[4], m1[1] * m2[4] + m1[3] * m2[5] + m1[5]];
  return (items || []).filter(it => it && it.str && it.str.trim())
    .map(it => ({ it, m: por(v, it.transform || [1, 0, 0, 1, 0, 0]) }))
    /* los rótulos girados respecto a la página («Parámetros resistentes» en
       vertical, al margen de una tabla) no son contenido: pegados a la
       primera celda la estropean */
    .filter(({ m }) => Math.abs(m[1]) <= 0.5 * Math.abs(m[0]))
    .map(({ it, m }) => {
      const h = Math.hypot(m[2], m[3]) || it.height || 10;
      /* el ancho de pdf.js ya va en unidades de página: basta la escala de la vista */
      const ancho = it.width ? it.width * Math.hypot(v[0], v[1]) : it.str.length * h * 0.5;
      return { t: it.str, x: m[4], x2: m[4] + ancho, y: m[5], h };
    });
}

/** Palabras del OCR (cajas con y arriba) a fragmentos con línea base. */
export function fragmentosDeOcr(palabras) {
  return (palabras || []).filter(p => p && p.t && String(p.t).trim())
    .map(p => ({ t: String(p.t), x: p.x, x2: p.x + p.w, y: p.y + p.h, h: p.h }));
}

/** Texto plano de un documento, renglón a renglón (para el texto exportado). */
export function textoDeDocumento(doc) {
  return (doc.paginas || []).map(p =>
    `—— página ${p.n} ——\n` + p.renglones.map(r => r.texto).join('\n')).join('\n');
}
