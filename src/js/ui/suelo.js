/* ============================================================
   HINCA Suite · Ficha del suelo
   ------------------------------------------------------------
   El cuadro «Suelo» de GEO5: todos los parámetros de un estrato,
   agrupados como allí (identificación, datos básicos, presión en
   reposo, levantamiento, sin drenaje, deformabilidad y asiento,
   pantallas). Se puede partir de un suelo del catálogo y guardar
   el resultado en el catálogo propio, que se carga al arrancar
   junto con el de fábrica.
   ============================================================ */
import { SUELOS } from '../core/catalogos.js';
import { CLASES_SUELO, GRUPOS_SUELO, k0Suelo, gammaSumergido, deltaGrados, eoedSuelo, limpiarSuelo } from '../core/suelos.js';
import { deformabilidad } from '../core/losa/subsuelo.js';

const f2 = x => (x === null || x === undefined || !isFinite(x) ? '—' : x.toFixed(2).replace('.', ','));
const rad = g => g * Math.PI / 180;

/** Selector del catálogo agrupado por familias. */
export function selectorCatalogo(valor) {
  const sel = document.createElement('select');
  sel.setAttribute('aria-label', 'Suelo del catálogo');
  [...GRUPOS_SUELO, 'Otros'].forEach(g => {
    const lista = SUELOS.map((s, i) => [s, i]).filter(([s]) => (GRUPOS_SUELO.includes(s.grupo) ? s.grupo : 'Otros') === g);
    if (!lista.length) return;
    const og = document.createElement('optgroup');
    og.label = g;
    lista.forEach(([s, i]) => {
      const op = document.createElement('option');
      op.value = i; op.textContent = s.n + (s.clase && !s.n.includes('(' + s.clase) ? ` · ${s.clase}` : '');
      if (String(valor) === String(i)) op.selected = true;
      og.appendChild(op);
    });
    sel.appendChild(og);
  });
  return sel;
}

/**
 * Abre la ficha de un suelo y resuelve con la copia editada, o null si se cancela.
 * @param {object} suelo  el estrato (no se toca hasta aceptar)
 * @param {{conEspesor?: boolean}} o
 */
export function editarSuelo(suelo, o = {}) {
  return new Promise(resolve => {
    const s = { ...suelo };
    const fondo = document.createElement('div');
    fondo.className = 'modal-fondo';
    const caja = document.createElement('div');
    caja.className = 'modal ficha-suelo';
    caja.style.width = 'min(760px, 96vw)';
    fondo.appendChild(caja);
    document.body.appendChild(fondo);
    const cerrar = v => { document.removeEventListener('keydown', esc); fondo.remove(); resolve(v); };
    const esc = ev => { if (ev.key === 'Escape') cerrar(null); };
    document.addEventListener('keydown', esc);

    const pintar = () => {
      caja.textContent = '';
      const h = document.createElement('h2'); h.textContent = 'Parámetros del suelo'; caja.appendChild(h);
      const p = document.createElement('p'); p.className = 'ayuda';
      p.textContent = 'Los mismos grupos de parámetros que GEO5. Los optativos se pueden dejar en blanco: sin ellos el '
        + 'cálculo usa los valores de siempre (K0 de Jaky, Eoed de E y ν, el coeficiente m general).';
      caja.appendChild(p);

      /* partir del catálogo */
      const fila = document.createElement('div');
      fila.style.cssText = 'display:flex;gap:8px;align-items:center;flex-wrap:wrap;margin:4px 0 6px';
      const sel = selectorCatalogo(null);
      sel.style.minWidth = '280px';
      const bt = boton('Tomar del catálogo', () => {
        const base = SUELOS[+sel.value];
        if (!base) return;
        const e = s.e;
        Object.keys(s).forEach(k => delete s[k]);
        Object.assign(s, { ...base, e });
        delete s.origen;
        pintar();
      });
      fila.append(sel, bt);
      caja.appendChild(fila);

      const grupo = (titulo, campos) => {
        const fs = document.createElement('fieldset');
        fs.style.cssText = 'border:1px solid var(--borde-suave);border-radius:4px;margin:8px 0;padding:6px 10px 10px';
        const lg = document.createElement('legend'); lg.textContent = titulo;
        lg.style.cssText = 'font-weight:600;color:var(--azul-oscuro);padding:0 4px';
        fs.appendChild(lg);
        const r = document.createElement('div'); r.className = 'rejilla'; fs.appendChild(r);
        campos.forEach(c => c && r.appendChild(c));
        caja.appendChild(fs);
        return fs;
      };
      const info = (etq, valor) => {
        const l = document.createElement('label'); l.className = 'campo';
        const sp = document.createElement('span'); sp.textContent = etq;
        const v = document.createElement('input'); v.value = valor; v.disabled = true;
        l.append(sp, v); return l;
      };

      grupo('Identificación', [
        campoTexto('Nombre', s, 'n', true),
        campoSelect('Clasificación (USCS)', s, 'clase', [['', '—'], ...CLASES_SUELO.map(([k, t]) => [k, `${k} · ${t}`])], null, true),
        campoSelect('Grupo del catálogo', s, 'grupo', [['', '—'], ...GRUPOS_SUELO.map(g => [g, g])]),
        campoColor('Color en las secciones', s, 'color'),
        o.conEspesor ? campoNum('Espesor (m)', s, 'e') : null,
      ]);
      grupo('Datos básicos', [
        campoSelect('Comportamiento', s, 'dr', [['gran', 'Granular · tensiones efectivas'], ['coh', 'Cohesivo · también sin drenaje (cu)']], pintar, true),
        campoNum('Peso específico γ (kN/m³)', s, 'g'),
        campoNum('Ángulo de rozamiento interno φ′ (°)', s, 'phi', pintar),
        campoNum('Cohesión c′ (kPa)', s, 'c'),
        campoDelta(s, pintar),
      ]);
      const kJaky = 1 - Math.sin(rad(+s.phi || 0));
      grupo('Presión en reposo', [
        campoSelect('Tipo de cálculo de K0', s, 'k0', [['', 'Suelo no cohesivo · Jaky (por defecto)'], ['nocoh', 'Suelo no cohesivo · Jaky con OCR'],
          ['coh', 'Suelo cohesivo · ν/(1 − ν)'], ['dado', 'K0 dado']], pintar, true),
        s.k0 === 'dado' ? campoNum('K0', s, 'K0', pintar) : null,
        campoNum('Coeficiente de Poisson ν', s, 'nu', pintar),
        campoNum('Sobreconsolidación OCR', s, 'OCR', pintar),
        info('K0 resultante', f2(k0Suelo(s, kJaky))),
      ]);
      grupo('Levantamiento', [
        campoNum('Peso específico saturado γsat (kN/m³)', s, 'gs', pintar),
        info('Sumergido γsu (kN/m³)', f2(gammaSumergido(s))),
      ]);
      if (s.dr === 'coh') grupo('Sin drenaje', [campoNum('Resistencia al corte sin drenaje cu (kPa)', s, 'cu')]);
      const d = deformabilidad(s);
      grupo('Deformabilidad y asiento', [
        campoNum('Módulo de deformación Edef (MPa)', s, 'E', pintar),
        campoNum('Módulo edométrico Eoed (MPa, optativo)', s, 'Eoed', pintar),
        info('Eoed que se usa (MPa)', f2(eoedSuelo(s, d.E, d.nu) / 1000) + (d.estimado && !(+s.Eoed > 0) ? ' (Edef estimado)' : '')),
        campoNum('Coef. de resistencia estructural m (optativo)', s, 'm'),
        campoNum('Índice de compresión Cc', s, 'Cc'),
        campoNum('Índice de entumecimiento Cs', s, 'Cs'),
        campoNum('Índice de huecos e0', s, 'e0'),
      ]);
      grupo('Pantallas y correlaciones', [
        campoNum('Módulo de reacción horizontal kh (kN/m³)', s, 'kh'),
        campoNum('Golpeo N SPT', s, 'N'),
      ]);

      const pie = document.createElement('div');
      pie.className = 'modal-pie';
      const msg = document.createElement('span');
      msg.style.cssText = 'margin-right:auto;color:var(--texto-tenue);align-self:center';
      const guardar = boton('Guardar en mi catálogo', async () => {
        if (!window.hinca || !window.hinca.sueloGuardar) return;
        const limpio = limpiarSuelo({ ...s, grupo: s.grupo || 'Propios' });
        const r = await window.hinca.sueloGuardar(limpio);
        if (r && r.ok) {
          /* ya está disponible en esta sesión, sin volver a arrancar */
          const i = SUELOS.findIndex(x => x.n === limpio.n);
          const nuevo = { ...limpio, origen: 'Suelos propios' };
          delete nuevo.e;
          if (i >= 0) SUELOS[i] = nuevo; else SUELOS.push(nuevo);
          msg.textContent = `Guardado en «Suelos propios» (${r.total} en total).`;
        } else msg.textContent = 'No se ha podido guardar: ' + ((r && r.error) || 'error desconocido');
      });
      pie.append(msg, guardar, boton('Cancelar', () => cerrar(null)), boton('Aceptar', () => cerrar(limpiarSuelo(s)), true));
      caja.appendChild(pie);
    };
    pintar();
  });
}

/* ---------- controles ---------- */
function boton(t, fn, principal) {
  const b = document.createElement('button');
  b.type = 'button'; b.className = 'accion' + (principal ? ' principal' : ''); b.textContent = t;
  b.onclick = fn;
  return b;
}
function envolver(etq, ctrl, ancho) {
  const l = document.createElement('label'); l.className = 'campo' + (ancho ? ' ancho' : '');
  const sp = document.createElement('span'); sp.textContent = etq;
  l.append(sp, ctrl); return l;
}
function campoTexto(etq, s, k, ancho) {
  const i = document.createElement('input'); i.value = s[k] ?? '';
  i.addEventListener('input', () => { s[k] = i.value; });
  return envolver(etq, i, ancho);
}
function campoNum(etq, s, k, alCambiar) {
  const i = document.createElement('input'); i.type = 'number'; i.step = 'any'; i.value = s[k] ?? '';
  i.addEventListener('input', () => { s[k] = i.value === '' ? null : +i.value; });
  if (alCambiar) i.addEventListener('change', alCambiar);
  return envolver(etq, i);
}
function campoSelect(etq, s, k, opciones, alCambiar, ancho) {
  const sel = document.createElement('select');
  opciones.forEach(([v, t]) => {
    const op = document.createElement('option'); op.value = v; op.textContent = t;
    if (String(s[k] ?? '') === String(v)) op.selected = true;
    sel.appendChild(op);
  });
  sel.addEventListener('input', () => { s[k] = sel.value; if (alCambiar) alCambiar(); });
  return envolver(etq, sel, ancho);
}
function campoColor(etq, s, k) {
  const i = document.createElement('input'); i.type = 'color'; i.value = s[k] || '#e6d39c';
  i.addEventListener('input', () => { s[k] = i.value; });
  return envolver(etq, i);
}
/* δ en grados, guardado como fracción de φ′ */
function campoDelta(s, alCambiar) {
  const i = document.createElement('input'); i.type = 'number'; i.step = 'any';
  i.value = +s.phi > 0 ? Math.round(deltaGrados(s) * 100) / 100 : '';
  i.addEventListener('input', () => { if (+s.phi > 0 && i.value !== '') s.dd = +i.value / +s.phi; });
  if (alCambiar) i.addEventListener('change', alCambiar);
  const l = envolver('Rozamiento suelo-estructura δ (°)', i);
  const nota = document.createElement('small');
  nota.textContent = +s.phi > 0 ? `δ/φ′ = ${f2(+s.dd || 0)}` : '';
  nota.style.color = 'var(--texto-tenue)';
  l.appendChild(nota);
  return l;
}

