/* ============================================================
   HINCA Suite · Lo común a todos los módulos
   ------------------------------------------------------------
   La interfaz es la misma en todos los módulos —el raíl de pasos
   a la izquierda, el lienzo con sus pestañas y el formulario en el
   centro, el resultado a la derecha—, y es la de la hinca de
   muros pantalla, que es la que manda. Aquí vive todo lo que no
   depende del módulo:

   · el estado S, con el módulo activo en S.mod;
   · los campos del formulario y los bloques del panel de resultados;
   · el ciclo teclear → redibujar → calcular, que pregunta al
     módulo activo qué pasos, qué vistas y qué resultado pintar.

   Un módulo es un objeto con: id, nombre, modeloPorDefecto,
   migrar, validar, ESQUEMA, pasos(), vistas(), calcular(),
   pintarVista(c), pintarResultados(p) y, si los necesita,
   trasCalcular(), aplicarEstudio(r) y textoCatalogos().
   ============================================================ */

export const $ = s => document.querySelector(s);
export const f1 = x => (x === null || x === undefined || !isFinite(x) ? '—' : x.toFixed(1).replace('.', ','));
export const f2 = x => (x === null || x === undefined || !isFinite(x) ? '—' : x.toFixed(2).replace('.', ','));
export const f0 = x => (x === null || x === undefined || !isFinite(x) ? '—' : String(Math.round(x)));

export const S = {
  mod: null,        // módulo activo
  m: null,          // modelo del proyecto
  R: null,          // último resultado válido
  F: null,          // resultado del foso, cuando el proyecto de hinca es un foso
  cam: { az: 0.72, el: 0.62, zoom: 1, px: 0, py: 0 },        // punto de vista del foso
  camMuro: { az: null, el: null, zoom: 1, px: 0, py: 0 },    // y el de la pantalla corrida
  errores: [],
  avisos: [],
  paso: 'proyecto',
  vista: 'seccion',
  version: '',
  sucio: false,
  caducado: true,   // hay cambios sin calcular
  ruta: null,
};

/* ============================================================
   Utilidades de formulario
   ============================================================ */
export function campo(cont, etiqueta, obj, clave, o = {}) {
  const lab = document.createElement('label');
  lab.className = 'campo' + (o.ancho ? ' ancho' : '');
  const sp = document.createElement('span');
  sp.textContent = etiqueta;
  lab.appendChild(sp);

  let ctrl;
  if (o.opciones) {
    ctrl = document.createElement('select');
    /* cada opción es [valor, texto]; { grupo, opciones } las agrupa */
    const poner = (dentro, [v, txt]) => {
      const op = document.createElement('option');
      op.value = v; op.textContent = txt;
      if (String(obj[clave] ?? '') === String(v)) op.selected = true;
      dentro.appendChild(op);
    };
    o.opciones.forEach(x => {
      if (Array.isArray(x)) { poner(ctrl, x); return; }
      const g = document.createElement('optgroup');
      g.label = x.grupo;
      x.opciones.forEach(y => poner(g, y));
      ctrl.appendChild(g);
    });
  } else {
    ctrl = document.createElement('input');
    ctrl.type = o.tipo || 'text';
    if (o.paso) ctrl.step = o.paso;
    if (o.marcador) ctrl.placeholder = o.marcador;
    ctrl.value = obj[clave] ?? '';
  }
  ctrl.addEventListener('input', () => {
    let v = ctrl.value;
    if (o.tipo === 'number') v = v === '' ? null : +v;
    else if (o.numerico) v = v === '' ? null : +v;
    obj[clave] = o.texto === false ? v : (o.tipo === 'number' || o.numerico ? v : ctrl.value);
    marcarSucio();
    alCambiar();
  });
  lab.appendChild(ctrl);
  cont.appendChild(lab);
  return ctrl;
}

export function casilla(cont, etiqueta, obj, clave) {
  const lab = document.createElement('label');
  lab.className = 'casilla';
  const i = document.createElement('input');
  i.type = 'checkbox'; i.checked = !!obj[clave];
  i.addEventListener('change', () => { obj[clave] = i.checked; marcarSucio(); alCambiar(); });
  lab.appendChild(i);
  lab.appendChild(document.createTextNode(etiqueta));
  cont.appendChild(lab);
  return i;
}

export const rejilla = cont => {
  const d = document.createElement('div');
  d.className = 'rejilla';
  cont.appendChild(d);
  return d;
};

export const titulo = (cont, t, ayuda) => {
  const h = document.createElement('h2');
  h.textContent = t;
  cont.appendChild(h);
  if (ayuda) {
    const p = document.createElement('p');
    p.className = 'ayuda'; p.textContent = ayuda;
    cont.appendChild(p);
  }
};

export function subtitulo(c, t) {
  const h = document.createElement('h3');
  h.className = 'subtitulo';
  h.textContent = t;
  c.appendChild(h);
}

/* Mete un control ya construido en una etiqueta ancha de la rejilla. */
export function envolver(r, etiqueta, ctrl) {
  const l = document.createElement('label');
  l.className = 'campo ancho';
  const s = document.createElement('span');
  s.textContent = etiqueta;
  l.append(s, ctrl);
  r.appendChild(l);
  return l;
}

/* Un párrafo de ayuda bajo los campos. */
export function ayuda(c, texto) {
  const p = document.createElement('p');
  p.className = 'ayuda';
  p.textContent = texto;
  c.appendChild(p);
  return p;
}

/* ============================================================
   Bloques del panel de resultados
   ============================================================ */
/* Cabecera de bloque con su propio veredicto. */
export function seccion(p, t, ok) {
  const h = document.createElement('div');
  h.className = 'seccion ' + (ok ? 'ok' : 'mal');
  const n = document.createElement('span');
  n.className = 'nombre'; n.textContent = t;
  const v = document.createElement('span');
  v.className = 'sello'; v.textContent = ok ? '✔ Cumple' : '✖ No cumple';
  h.append(n, v);
  p.appendChild(h);
  return h;
}

export function cuerpo(p) {
  const d = document.createElement('div');
  d.className = 'bloque';
  p.appendChild(d);
  return d;
}

export function comprobaciones(cont, lista) {
  if (!lista.length) return;
  const h = document.createElement('h3');
  h.textContent = 'Comprobaciones';
  h.style.marginTop = '10px';
  cont.appendChild(h);
  lista.forEach(x => {
    const d = document.createElement('div');
    const rec = x.recom && !x.ok;
    d.className = 'comprob ' + (x.off ? 'nc' : x.ok ? 'ok' : rec ? 'rec' : 'mal');
    const cab = document.createElement('div');
    cab.className = 'cab';
    const mk = document.createElement('span');
    mk.className = 'marca'; mk.textContent = x.off ? '–' : x.ok ? '✔' : rec ? '!' : '✖';
    const cc = document.createElement('span');
    cc.className = 'c'; cc.textContent = x.c + (x.els ? ' (servicio)' : '') + (x.off ? ' (no se tiene en cuenta)' : '') + (rec ? ' (recomendación)' : '');
    cab.append(mk, cc);
    const vv = document.createElement('div');
    vv.className = 'v';
    vv.textContent = x.v + (x.e && x.e !== '—' ? (rec ? ' · recomendado ' : ' · exigido ') + x.e : '');
    d.append(cab, vv);
    if (rec && x.n) { const nn = document.createElement('div'); nn.className = 'v'; nn.textContent = x.n; d.append(nn); }
    cont.appendChild(d);
  });
}

export function dato(cont, etiqueta, valor, grande) {
  const d = document.createElement('div');
  d.className = 'dato' + (grande ? ' grande' : '');
  const s = document.createElement('span');
  s.textContent = etiqueta;
  const b = document.createElement('b');
  b.textContent = valor;
  d.append(s, b);
  cont.appendChild(d);
  return d;
}

export function aviso(cont, texto, clase = 'aviso') {
  const d = document.createElement('div');
  d.className = clase;
  d.textContent = texto;
  cont.appendChild(d);
  return d;
}

/* ============================================================
   Ciclo de cálculo
   ------------------------------------------------------------
   Al teclear solo se redibuja la vista y el resultado queda
   marcado como caducado: el cálculo lo lanza el usuario.
   ============================================================ */
let pendiente = null;

export function alCambiar() {
  S.caducado = true;
  clearTimeout(pendiente);
  pendiente = setTimeout(() => {
    pintarVista();
    $('#nombreObra').textContent = S.m.obra.obra || 'Proyecto sin título';
    pintarResultados();
    pintarBotonCalcular();
  }, 120);
}

export function hacerCalculo() {
  if (!S.mod || !S.m) return;
  clearTimeout(pendiente);
  S.errores = S.mod.validar(S.m);
  if (!S.errores.length) {
    try {
      S.mod.calcular();
    } catch (e) {
      S.R = null; S.F = null;
      S.errores = ['Error en el cálculo: ' + e.message];
      console.error(e);
    }
  } else {
    S.R = null; S.F = null;
  }
  S.caducado = false;
  /* hay pestañas que dependen del resultado (los planos de celosía del foso) */
  const vistas = S.mod.vistas ? S.mod.vistas() : [];
  if (vistas.length && !vistas.some(v => v.id === S.vista)) S.vista = vistas[0].id;
  pintarPestanas();
  pintarVista();
  pintarResultados();
  pintarBotonCalcular();
  if (S.mod.trasCalcular) S.mod.trasCalcular();
  $('#nombreObra').textContent = S.m.obra.obra || 'Proyecto sin título';
}

/* Desde el botón y F9: si el cálculo va a tardar (losas con tráfico, cantos a buscar), primero
   se dice que se está calculando y se deja pintar la ventana; el cálculo va después. */
let calculando = false;
export function calcularConAviso() {
  if (!S.mod || !S.m || calculando) return;
  const largo = S.mod.calculoLargo && S.mod.calculoLargo(S.m) && !S.mod.validar(S.m).length;
  if (!largo) { hacerCalculo(); return; }
  calculando = true;
  const b = $('#btCalcular');
  if (b) { b.textContent = 'Calculando…'; b.disabled = true; }
  document.body.classList.add('calculando');
  const p = $('#panelResultados');
  if (p) aviso(p, 'Calculando: con vehículos que recorrer o un canto que buscar puede tardar unos segundos.', 'caducado');
  setTimeout(() => {
    try { hacerCalculo(); } finally { calculando = false; document.body.classList.remove('calculando'); pintarBotonCalcular(); }
  }, 40);
}

export function pintarBotonCalcular() {
  const b = $('#btCalcular');
  if (!b) return;
  b.classList.toggle('pendiente', S.caducado);
  b.textContent = S.caducado ? 'Calcular · F9' : 'Calculado';
  b.disabled = !S.caducado;
}

/* El panel de resultados: lo común —caducado, errores— y luego el módulo. */
export function pintarResultados() {
  const p = $('#panelResultados');
  if (!p || !S.mod) return;
  p.textContent = '';

  if (S.caducado) aviso(p, 'Has cambiado datos. Pulsa Calcular para actualizar el resultado.', 'caducado');

  if (S.errores.length) {
    const d = document.createElement('div');
    d.className = 'error-lista';
    const b = document.createElement('b');
    b.textContent = 'Faltan datos o hay incoherencias:';
    d.appendChild(b);
    const ul = document.createElement('ul');
    S.errores.forEach(e => {
      const li = document.createElement('li');
      li.textContent = e;
      ul.appendChild(li);
    });
    d.appendChild(ul);
    p.appendChild(d);
    return;
  }
  S.mod.pintarResultados(p);
}

/* ============================================================
   Pasos, pestañas y vista
   ============================================================ */
export function pintarPestanas() {
  const nav = $('#vistas');
  if (!nav || !S.mod) return;
  nav.textContent = '';
  S.mod.vistas().forEach(v => {
    const b = document.createElement('button');
    b.type = 'button';
    b.className = 'pestana' + (v.id === S.vista ? ' activa' : '');
    b.textContent = v.t;
    b.setAttribute('role', 'tab');
    b.setAttribute('aria-selected', v.id === S.vista ? 'true' : 'false');
    b.onclick = () => { S.vista = v.id; pintarPestanas(); pintarVista(); };
    nav.appendChild(b);
  });
}

/* Cada vista se dibuja entera al mostrarse: no hay estado que mantener. */
export function pintarVista() {
  const c = $('#lienzoContenido');
  if (!c || !S.mod) return;
  /* GT2-40: la nota de cálculo nunca mezcla los datos de ahora con el resultado de antes */
  if (S.caducado && S.vista === (S.mod.vistaInforme || 'informe')) {
    c.innerHTML = '<div class="informe"><p class="ayuda perfil-aviso">Has cambiado datos desde el último cálculo. '
      + 'Pulsa Calcular (F9) para ver la nota de cálculo: datos y resultados tienen que ser del mismo cálculo.</p></div>';
    return;
  }
  S.mod.pintarVista(c);
}

export function pintarRail() {
  const nav = $('#pasos');
  if (!nav || !S.mod) return;
  nav.textContent = '';
  S.mod.pasos().forEach((p, i) => {
    const b = document.createElement('button');
    b.className = p.id === S.paso ? 'activo' : '';
    const n = document.createElement('span');
    n.className = 'n'; n.textContent = p.n || i + 1;
    b.append(n, document.createTextNode(p.t));
    b.onclick = () => { S.paso = p.id; pintarRail(); pintarPaso(); };
    nav.appendChild(b);
  });
}

export function pintarPaso() {
  const c = $('#entrada');
  if (!c || !S.mod) return;
  c.textContent = '';
  const pasos = S.mod.pasos();
  (pasos.find(p => p.id === S.paso) || pasos[0]).pinta(c);
}

/* Al cambiar de modo (o de módulo) cambian el raíl y las pestañas: hay que
   recolocarse en un paso y una vista que sigan existiendo. */
export function ajustarModo() {
  if (!S.mod) return;
  if (!S.mod.pasos().some(p => p.id === S.paso)) S.paso = S.mod.pasos()[0].id;
  const vs = S.mod.vistas();
  if (!vs.some(v => v.id === S.vista)) S.vista = vs[0].id;
  pintarRail(); pintarPaso(); pintarPestanas();
}

export function marcarSucio() {
  S.sucio = true;
  S.rev = (S.rev || 0) + 1;            // GT3-07: cada edición cambia la revisión
  $('#estadoArchivo').textContent = (S.ruta ? S.ruta : 'Sin guardar') + ' •';
  alCambiar();                       // el resultado deja de valer hasta recalcular
}

/* ============================================================
   Nota de cálculo a PDF
   ------------------------------------------------------------
   Para imprimir se cambia a la nota de cálculo y se oculta todo lo
   demás: printToPDF captura la ventana entera, así que la página
   ha de ser el informe.
   ============================================================ */
export async function exportarPDF() {
  if (!S.mod) return;
  if (S.caducado || !S.R) hacerCalculo();
  /* GT2-40: si el recálculo falla no se imprime nada (ni la nota anterior ni una a medias); un
     resultado válido aunque no cumpla sí se exporta */
  if (!S.R || S.caducado || (S.errores && S.errores.length)) {
    const motivo = S.errores && S.errores.length ? S.errores.join('\n') : 'no hay resultado del cálculo';
    (globalThis.alert || (() => {}))('No se ha exportado la nota de cálculo:\n' + motivo);
    return false;
  }
  const vistaPrevia = S.vista;
  S.vista = S.mod.vistaInforme || 'informe';
  pintarPestanas(); pintarVista();
  document.body.classList.add('imprimiendo');
  await new Promise(r => setTimeout(r, 350));
  try { await window.hinca.pdf((S.m.obra.nnc || 'nota-de-calculo') + '.pdf'); return true; }
  finally {
    document.body.classList.remove('imprimiendo');
    S.vista = vistaPrevia;
    pintarPestanas(); pintarVista();
  }
}

/* ============================================================
   Estudio geotécnico
   ------------------------------------------------------------
   Reconocer un estudio escaneado lleva su tiempo —una página por
   segundo, más o menos—, así que mientras tanto hay que decir en
   qué va. Lo leído se revisa y solo entonces entra en el proyecto:
   nada de volcar en silencio lo que diga un PDF.
   ============================================================ */
export function avisoLectura(p) {
  let caja = $('#avisoLectura');
  if (!p) { if (caja) caja.remove(); return; }
  if (!caja) {
    caja = document.createElement('div');
    caja.id = 'avisoLectura';
    caja.className = 'modal-fondo';
    caja.innerHTML = '<div class="modal estrecho"><h2>Leyendo el estudio</h2>'
      + '<p class="ayuda" id="avisoLecturaTexto"></p></div>';
    document.body.appendChild(caja);
  }
  const verbo = p.fase === 'pintando' ? 'Pintando la página' : 'Reconociendo el texto de la página';
  $('#avisoLecturaTexto').textContent = `${verbo} ${p.n} de ${p.total}…`;
}

let abrirImportadorFn = null;
/* El importador se carga aparte (pesa: lleva el modelo geotécnico). */
export function registrarImportador(fn) { abrirImportadorFn = fn; }

export async function importarGeotecnico() {
  if (!S.mod || !abrirImportadorFn) return;
  let origen = null;
  try { origen = await window.hinca.geotecnico(); }
  catch (e) { alert('No se ha podido abrir el estudio: ' + e.message); return; }
  finally { avisoLectura(null); }
  if (!origen) return;
  const r = await abrirImportadorFn(origen);
  const aceptados = Array.isArray(r) ? r : (r && r.estratos);
  if (!aceptados || !aceptados.length) return;
  S.m.estratos = aceptados;
  /* El nivel freático, si el usuario lo dejó marcado: cada módulo sabe a qué
     campos de su proyecto corresponde. */
  if (r && r.freatico && S.mod.aplicarFreatico) S.mod.aplicarFreatico(r.freatico);
  marcarSucio();
  pintarPaso();
  hacerCalculo();
}

/* ============================================================
   Logo de la nota de cálculo (3.13.6)
   ------------------------------------------------------------
   Se elige una imagen (PNG, JPG, SVG…) y se guarda dentro del proyecto como
   PNG: se le recortan los bordes blancos o transparentes y se reduce a 720 ×
   240 px como mucho. En la nota va arriba a la derecha de cada hoja, ajustado
   a la caja de la cabecera sin deformarse.
   ============================================================ */
export function prepararLogo(archivo) {
  return new Promise((ok, mal) => {
    const lector = new FileReader();
    lector.onerror = () => mal(new Error('No se ha podido leer la imagen.'));
    lector.onload = () => {
      const img = new Image();
      img.onerror = () => mal(new Error('El archivo no es una imagen que se pueda abrir.'));
      img.onload = () => {
        /* a un tamaño de trabajo (los SVG sin tamaño se dibujan a 1200 px de ancho) */
        let w = img.naturalWidth || 1200, h = img.naturalHeight || 400;
        const k0 = Math.min(1, 1600 / Math.max(w, h));
        w = Math.max(1, Math.round(w * k0)); h = Math.max(1, Math.round(h * k0));
        const c = document.createElement('canvas'); c.width = w; c.height = h;
        const g = c.getContext('2d'); g.drawImage(img, 0, 0, w, h);
        /* el recuadro de lo que se ve: ni transparente ni casi blanco */
        const d = g.getImageData(0, 0, w, h).data;
        let x0 = w, y0 = h, x1 = -1, y1 = -1;
        for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) {
          const i = (y * w + x) * 4;
          if (d[i + 3] < 16 || (d[i] > 242 && d[i + 1] > 242 && d[i + 2] > 242)) continue;
          if (x < x0) x0 = x; if (x > x1) x1 = x; if (y < y0) y0 = y; if (y > y1) y1 = y;
        }
        if (x1 < 0) { x0 = 0; y0 = 0; x1 = w - 1; y1 = h - 1; }   // imagen en blanco: entera
        const m = Math.round(0.02 * Math.max(x1 - x0, y1 - y0));
        x0 = Math.max(0, x0 - m); y0 = Math.max(0, y0 - m); x1 = Math.min(w - 1, x1 + m); y1 = Math.min(h - 1, y1 + m);
        const cw = x1 - x0 + 1, ch = y1 - y0 + 1;
        const k = Math.min(1, 720 / cw, 240 / ch);
        const s = document.createElement('canvas');
        s.width = Math.max(1, Math.round(cw * k)); s.height = Math.max(1, Math.round(ch * k));
        const gs = s.getContext('2d');
        gs.imageSmoothingQuality = 'high';
        gs.drawImage(c, x0, y0, cw, ch, 0, 0, s.width, s.height);
        ok(s.toDataURL('image/png'));
      };
      img.src = lector.result;
    };
    lector.readAsDataURL(archivo);
  });
}

/** El campo «Logo de la nota de cálculo» de los datos de la obra. */
export function campoLogo(cont, obra) {
  const lab = document.createElement('div');
  lab.className = 'campo ancho campo-logo';
  const sp = document.createElement('span');
  sp.textContent = 'Logo de la nota de cálculo (arriba a la derecha de cada hoja)';
  lab.appendChild(sp);
  const fila = document.createElement('div');
  fila.className = 'logo-fila';
  const vista = document.createElement('div');
  vista.className = 'logo-vista';
  const archivo = document.createElement('input');
  archivo.type = 'file';
  archivo.accept = 'image/png,image/jpeg,image/svg+xml,image/gif,image/bmp,image/webp';
  archivo.hidden = true;
  const elegir = document.createElement('button');
  elegir.type = 'button'; elegir.className = 'accion';
  const quitar = document.createElement('button');
  quitar.type = 'button'; quitar.className = 'accion'; quitar.textContent = 'Quitar';
  const pintar = () => {
    vista.textContent = '';
    if (obra.logo) {
      const i = document.createElement('img'); i.src = obra.logo; i.alt = 'Logo';
      vista.appendChild(i);
    } else vista.textContent = 'Sin logo';
    elegir.textContent = obra.logo ? 'Cambiar imagen…' : 'Elegir imagen…';
    quitar.hidden = !obra.logo;
  };
  elegir.addEventListener('click', () => archivo.click());
  archivo.addEventListener('change', async () => {
    const f = archivo.files && archivo.files[0];
    archivo.value = '';
    if (!f) return;
    try { obra.logo = await prepararLogo(f); }
    catch (e) { vista.textContent = e.message; return; }
    pintar(); marcarSucio(); alCambiar();
  });
  quitar.addEventListener('click', () => { delete obra.logo; pintar(); marcarSucio(); alCambiar(); });
  fila.append(vista, elegir, quitar, archivo);
  lab.appendChild(fila);
  cont.appendChild(lab);
  pintar();
}
