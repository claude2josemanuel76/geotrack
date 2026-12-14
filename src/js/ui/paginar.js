/* ============================================================
   Paginación de la nota de cálculo (3.13.6)
   ------------------------------------------------------------
   generarInforme entrega una hoja por capítulo. Así, un capítulo corto deja media
   página en blanco, y uno largo desborda a una página casi vacía. Aquí se vuelve a
   repartir el contenido en hojas A4 llenas, midiendo cada bloque con el ancho y
   el alto útil de la impresión:

   · los capítulos siguen uno tras otro, sin saltar de página si caben;
   · un título (h2, h3) nunca se queda solo al pie: pasa a la hoja siguiente con
     su bloque;
   · las tablas, las listas de datos (dl) y las listas (ul) se parten por filas
     cuando no caben (al menos 2 filas a cada lado; la tabla repite su cabecera);
   · las figuras y los bloques «.junto» (perspectiva y sección del foso) no se
     parten nunca;
   · las hojas de los planos de taller (figure.plano-taller) siguen siendo hojas
     propias, al final.

   En pantalla, las hojas paginadas tienen el ancho útil de la impresión, para
   que lo que se ve sea lo que sale en el PDF.
   ============================================================ */

/* A4 con los márgenes del @page de app.css (0,6 in arriba y abajo): 297 − 30,48 =
   266,5 mm. Se dejan 3 mm de holgura para los redondeos del motor de impresión. */
const ALTO_UTIL_MM = 263.5;
const MIN_FILAS = 2;

function mmAPx(mm, ref) {
  const d = document.createElement('div');
  d.style.cssText = `position:absolute;height:${mm}mm;width:1px`;
  ref.appendChild(d);
  const h = d.getBoundingClientRect().height;
  d.remove();
  return h;
}

const esTitulo = e => /^H[1-6]$/.test(e.tagName);

/* Las «filas» de un bloque que se puede partir: [contenedor, filas, grupo] (el
   grupo es cuántos hijos forman una fila: 2 en un dl, dt + dd). */
function filasDe(e) {
  if (e.tagName === 'TABLE' && e.tBodies.length === 1) return { cont: e.tBodies[0], filas: [...e.tBodies[0].rows], grupo: 1 };
  if (e.tagName === 'DL') {
    const h = [...e.children];
    if (h.length % 2 || !h.every((x, i) => x.tagName === (i % 2 ? 'DD' : 'DT'))) return null;
    return { cont: e, filas: h, grupo: 2 };
  }
  if (e.tagName === 'UL' || e.tagName === 'OL') return { cont: e, filas: [...e.children], grupo: 1 };
  return null;
}

/* Copia vacía del bloque (la tabla conserva su cabecera). */
function copiaVacia(e) {
  const c = e.cloneNode(false);
  if (e.tagName === 'TABLE') {
    if (e.tHead) c.appendChild(e.tHead.cloneNode(true));
    c.appendChild(document.createElement('tbody'));
  }
  return c;
}

/**
 * Reparte las hojas de un .informe en hojas llenas.
 * @param {HTMLElement} informe  el div.informe ya en el documento
 */
export function paginarInforme(informe) {
  if (!informe || !informe.querySelector('.hoja')) return;
  const hojas = [...informe.children].filter(x => x.classList.contains('hoja'));
  const fijas = hojas.filter(h => h.querySelector('figure.plano-taller'));
  const fluyen = hojas.filter(h => !fijas.includes(h));
  if (!fluyen.length) return;

  /* el banco de medida: hojas con el ancho y las reglas de la impresión */
  /* 3.14.2: el banco va junto a la nota, no al final del documento: así le valen las mismas
     reglas de estilo que a la nota impresa (las de #lienzo cambiaban el alto de las figuras a
     media hoja, que se medían más bajas de lo que se imprimían) */
  const banco = document.createElement('div');
  banco.className = 'informe paginando';
  (informe.parentNode || document.body).appendChild(banco);
  const LIMITE = mmAPx(ALTO_UTIL_MM, banco);

  const cabecera = fluyen[0].querySelector('.hoja-cab');
  const nueva = () => {
    const h = document.createElement('section');
    h.className = 'hoja';
    if (cabecera) h.appendChild(cabecera.cloneNode(true));
    const c = document.createElement('div');
    c.className = 'hoja-cuerpo';
    h.appendChild(c);
    banco.appendChild(h);
    return { h, c };
  };
  const cabe = p => p.h.getBoundingClientRect().height <= LIMITE;

  const bloques = [];
  fluyen.forEach(h => {
    const c = h.querySelector('.hoja-cuerpo');
    if (c) bloques.push(...c.children);
  });

  let p = nueva();
  const pasarTitulos = () => {
    /* los títulos que han quedado al pie se van con su bloque a la hoja nueva */
    const sueltos = [];
    while (p.c.lastElementChild && esTitulo(p.c.lastElementChild)) {
      sueltos.unshift(p.c.lastElementChild);
      p.c.lastElementChild.remove();
    }
    if (p.c.children.length) p = nueva();
    sueltos.forEach(t => p.c.appendChild(t));
  };

  for (let i = 0; i < bloques.length; i++) {
    let b = bloques[i];
    p.c.appendChild(b);
    if (cabe(p)) continue;

    /* no cabe: se intenta partir por filas */
    const f = filasDe(b);
    if (f && f.filas.length >= 2 * MIN_FILAS * f.grupo) {
      b.remove();
      const trozo = copiaVacia(b);
      const destino = trozo.tagName === 'TABLE' ? trozo.tBodies[0] : trozo;
      p.c.appendChild(trozo);
      let n = 0;
      const total = f.filas.length / f.grupo;
      while (n < total - MIN_FILAS) {
        const fila = f.filas.slice(n * f.grupo, (n + 1) * f.grupo);
        fila.forEach(x => destino.appendChild(x));
        if (!cabe(p)) { [...fila].reverse().forEach(x => f.cont.insertBefore(x, f.cont.firstChild)); break; }
        n++;
      }
      /* las filas que no han cabido siguen en el original, en su orden */
      if (n >= MIN_FILAS) {
        const resto = f.filas.slice(n * f.grupo);
        resto.forEach(x => f.cont.appendChild(x));
        p = nueva();
        bloques.splice(i + 1, 0, b);   // lo que queda del bloque, en la hoja siguiente
        continue;
      }
      /* no caben ni 2 filas: el bloque entero pasa a la hoja siguiente */
      [...destino.children].forEach(x => f.cont.appendChild(x));
      f.filas.forEach(x => f.cont.appendChild(x));
      trozo.remove();
    } else {
      b.remove();
    }
    if (p.c.children.length) pasarTitulos();
    p.c.appendChild(b);
    /* un bloque que no cabe ni en una hoja entera se queda (desborda como antes) */
  }
  if (!p.c.children.length) p.h.remove();

  /* el informe queda con las hojas nuevas y, al final, las fijas */
  informe.textContent = '';
  [...banco.children].forEach(h => informe.appendChild(h));
  fijas.forEach(h => informe.appendChild(h));
  informe.classList.add('paginado');
  banco.remove();
}
