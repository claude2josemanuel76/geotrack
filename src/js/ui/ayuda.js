/* ============================================================
   HINCA Suite · Ayuda
   ------------------------------------------------------------
   · Ayuda flotante: con el ratón quieto tres segundos sobre un
     campo (un dato, una casilla, una celda de una tabla) sale un
     recuadro con lo que es y lo que hace. El campo se reconoce
     por su etiqueta, o por la cabecera de su columna en las
     tablas, y por el apartado y el módulo en que está.
   · Ventana de ayuda (botón Ayuda, menú Ayuda o F1): temas
     generales y por módulos, con buscador y la lista de campos.
   ============================================================ */
import { S } from './comun.js';
import { buscarAyuda, camposDe, CAMPOS_COMUNES } from './ayudaCampos.js';
import { TEMAS } from './ayudaTemas.js';

const ESPERA = 3000, TOLERANCIA = 4;
const CLAVE_ACTIVA = 'geotrack.ayudaFlotante';
const limpio = t => String(t || '').replace(/[\s ]+/g, ' ').replace(/[:：]\s*$/, '').trim();
const esc = s => String(s ?? '').replace(/[&<>"]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));

export function flotanteActiva() {
  try { return localStorage.getItem(CLAVE_ACTIVA) !== 'no'; } catch { return true; }
}
function fijarFlotante(si) {
  try { localStorage.setItem(CLAVE_ACTIVA, si ? 'si' : 'no'); } catch { /* sin almacenamiento, siempre activa */ }
}

/* ---------- de qué campo se trata ---------- */
/** El control rellenable bajo el puntero (o null). */
export function campoBajo(t) {
  if (!t || !t.closest) return null;
  if (t.closest('.ayuda-ventana, .ayuda-flotante')) return null;
  const c = t.closest('input, select, textarea');
  if (c && c.type !== 'button' && c.type !== 'submit') return c;
  const lab = t.closest('label.campo, label.casilla');
  if (lab) return lab.querySelector('input, select, textarea');
  const td = t.closest('td');
  if (td) return td.querySelector('input, select, textarea');
  return null;
}

/** Etiqueta, apartado y módulo de un control. */
export function claveDe(el) {
  let etiqueta = '';
  const lab = el.closest('label.campo, label.casilla');
  if (lab) {
    const sp = lab.querySelector('span');
    etiqueta = lab.classList.contains('casilla') ? lab.textContent : (sp ? sp.textContent : '');
  } else {
    const td = el.closest('td'), tab = el.closest('table');
    const cab = tab && (tab.querySelector('thead tr') || tab.querySelector('tr'));
    if (td && cab && cab !== td.parentElement) {
      const th = cab.children[[...td.parentElement.children].indexOf(td)];
      if (th) etiqueta = th.textContent;
    }
  }
  if (!limpio(etiqueta)) etiqueta = el.getAttribute('aria-label') || el.title || el.placeholder || '';
  /* el apartado: la leyenda del grupo, o el título más cercano por encima */
  let seccion = '';
  const fs = el.closest('fieldset');
  if (fs && fs.querySelector('legend')) seccion = fs.querySelector('legend').textContent;
  for (let n = el; !seccion && n && n.id !== 'entrada' && !(n.classList && n.classList.contains('modal')); n = n.parentElement) {
    for (let p = n.previousElementSibling; p && !seccion; p = p.previousElementSibling) {
      if (p.matches('h2, h3')) seccion = p.textContent;
      else { const hs = p.querySelectorAll ? p.querySelectorAll('h2, h3') : []; if (hs.length) seccion = hs[hs.length - 1].textContent; }
    }
  }
  return { modulo: S.mod ? S.mod.id : '', seccion: limpio(seccion), etiqueta: limpio(etiqueta) };
}

/** El texto de ayuda de un control, o null. */
export function ayudaDe(el) {
  const k = claveDe(el);
  const texto = buscarAyuda(k);
  return texto ? { titulo: k.etiqueta, texto } : null;
}

/* ---------- el recuadro flotante ---------- */
let caja = null, reloj = null, objetivo = null, x0 = 0, y0 = 0, visible = false;
function ocultar() {
  clearTimeout(reloj); reloj = null;
  if (caja) caja.hidden = true;
  visible = false;
}
function mostrar(el, x, y) {
  if (!document.body.contains(el)) return;
  const a = ayudaDe(el);
  if (!a) return;
  if (!caja) {
    caja = document.createElement('div');
    caja.className = 'ayuda-flotante';
    caja.setAttribute('role', 'tooltip');
    document.body.appendChild(caja);
  }
  caja.innerHTML = `<b>${esc(a.titulo)}</b><span>${esc(a.texto)}</span>`;
  caja.hidden = false;
  const w = caja.offsetWidth, h = caja.offsetHeight;
  let left = x + 16, top = y + 18;
  if (left + w > innerWidth - 8) left = Math.max(8, x - w - 12);
  if (top + h > innerHeight - 8) top = Math.max(8, y - h - 12);
  caja.style.left = left + 'px'; caja.style.top = top + 'px';
  visible = true;
}

export function montarAyudaFlotante() {
  document.addEventListener('mousemove', e => {
    const lejos = Math.hypot(e.clientX - x0, e.clientY - y0) > TOLERANCIA;
    if (visible) { if (lejos) ocultar(); else return; }
    const el = flotanteActiva() ? campoBajo(e.target) : null;
    if (el !== objetivo || lejos) {
      objetivo = el; x0 = e.clientX; y0 = e.clientY;
      clearTimeout(reloj);
      if (el) reloj = setTimeout(() => mostrar(el, x0, y0), ESPERA);
    }
  }, true);
  const cortar = () => { ocultar(); objetivo = null; };
  ['mousedown', 'keydown', 'wheel'].forEach(ev => document.addEventListener(ev, cortar, true));
  document.addEventListener('scroll', cortar, true);
  document.addEventListener('mouseleave', cortar);
  window.addEventListener('blur', cortar);
}

/* ---------- la ventana de ayuda ---------- */
function bloquesHTML(b) {
  return b.map(x => {
    if (x.p) return `<p>${esc(x.p)}</p>`;
    if (x.h) return `<h4>${esc(x.h)}</h4>`;
    if (x.l) return `<ol>${x.l.map(i => `<li>${esc(i)}</li>`).join('')}</ol>`;
    if (x.d) return `<dl>${x.d.map(([k, v]) => `<dt>${esc(k)}</dt><dd>${esc(v)}</dd>`).join('')}</dl>`;
    if (x.nota) return `<p class="ayuda-nota">${esc(x.nota)}</p>`;
    return '';
  }).join('');
}

/* los campos de un tema de módulo, y los comunes en el de terreno */
function camposTema(t) {
  if (t.modulo) {
    if (t.id === 'foso' || t.id === 'trafico') return [];
    return camposDe(t.modulo);
  }
  if (t.id === 'terreno') return Object.entries(CAMPOS_COMUNES.terreno).map(([etiqueta, texto]) => ({ etiqueta, texto }));
  if (t.id === 'proyectos') return Object.entries(CAMPOS_COMUNES.obra).map(([etiqueta, texto]) => ({ etiqueta, texto }));
  return [];
}
const camposHTML = cs => (cs.length
  ? `<h4>Campos</h4><dl class="ayuda-campos">${cs.map(c => `<dt>${esc(c.etiqueta)}</dt><dd>${esc(c.texto)}</dd>`).join('')}</dl>` : '');

let ventana = null;
/** Abre la ayuda; con un módulo activo, por su tema. */
export function abrirAyuda(tema) {
  if (ventana) { ventana.remove(); ventana = null; }
  const inicial = tema || (S.mod && !document.body.classList.contains('en-inicio')
    ? (S.mod.id === 'hinca' && S.m && S.m.tipo === 'foso' ? 'foso' : S.mod.id) : 'pantalla');
  const fondo = document.createElement('div');
  fondo.className = 'modal-fondo ayuda-ventana';
  fondo.innerHTML = `<div class="modal ayuda-modal" role="dialog" aria-label="Ayuda de GeoTrack">
    <div class="ayuda-cab"><h2>Ayuda de GeoTrack</h2>
      <input type="search" class="ayuda-buscar" placeholder="Buscar en la ayuda y en los campos…">
      <button type="button" class="accion ayuda-cerrar" title="Cerrar (Esc)">Cerrar</button></div>
    <div class="ayuda-cuerpo"><nav class="ayuda-indice"></nav><article class="ayuda-texto"></article></div>
    <div class="ayuda-pie"><label class="casilla"><input type="checkbox" class="ayuda-flot"> Ayuda de cada campo al dejar el ratón quieto 3 segundos</label></div>
  </div>`;
  document.body.appendChild(fondo);
  ventana = fondo;
  const nav = fondo.querySelector('.ayuda-indice'), art = fondo.querySelector('.ayuda-texto');
  const buscar = fondo.querySelector('.ayuda-buscar');
  const cerrar = () => { fondo.remove(); ventana = null; document.removeEventListener('keydown', tecla, true); };
  const tecla = e => { if (e.key === 'Escape') { e.preventDefault(); cerrar(); } };
  document.addEventListener('keydown', tecla, true);
  fondo.querySelector('.ayuda-cerrar').onclick = cerrar;
  fondo.addEventListener('mousedown', e => { if (e.target === fondo) cerrar(); });
  const flot = fondo.querySelector('.ayuda-flot');
  flot.checked = flotanteActiva();
  flot.onchange = () => fijarFlotante(flot.checked);

  let actual = TEMAS.find(t => t.id === inicial) || TEMAS[0];
  const pintarIndice = () => {
    let s = '', grupo = '';
    TEMAS.forEach(t => {
      if (t.grupo !== grupo) { grupo = t.grupo; s += `<div class="ayuda-grupo">${esc(grupo)}</div>`; }
      s += `<button type="button" data-tema="${t.id}" class="${t.id === actual.id ? 'activo' : ''}">${esc(t.t)}</button>`;
    });
    nav.innerHTML = s;
    nav.querySelectorAll('[data-tema]').forEach(b => { b.onclick = () => { buscar.value = ''; actual = TEMAS.find(t => t.id === b.dataset.tema); pintarIndice(); pintarTema(); }; });
  };
  const pintarTema = () => {
    art.innerHTML = `<h3>${esc(actual.t)}</h3>${bloquesHTML(actual.b)}${camposHTML(camposTema(actual))}`;
    art.scrollTop = 0;
  };
  /* el buscador: temas cuyo texto contiene todas las palabras, y campos de cualquier módulo */
  const pintarBusqueda = q => {
    const pal = q.toLowerCase().normalize('NFD').replace(/[̀-ͯ]/g, '').split(/\s+/).filter(Boolean);
    const cumple = t => { const s = t.toLowerCase().normalize('NFD').replace(/[̀-ͯ]/g, ''); return pal.every(p => s.includes(p)); };
    const temas = TEMAS.filter(t => cumple(t.t + ' ' + JSON.stringify(t.b)));
    const campos = [];
    const vistos = new Set();
    ['hinca', 'muro', 'losa', 'zapata'].forEach(m => camposDe(m).forEach(c => {
      const k = c.etiqueta + c.texto;
      if (!vistos.has(k) && cumple(c.etiqueta + ' ' + c.texto)) { vistos.add(k); campos.push({ ...c, m }); }
    }));
    Object.values(CAMPOS_COMUNES).forEach(o => Object.entries(o).forEach(([etiqueta, texto]) => {
      const k = etiqueta + texto;
      if (!vistos.has(k) && cumple(etiqueta + ' ' + texto)) { vistos.add(k); campos.push({ etiqueta, texto, m: '' }); }
    }));
    const NOM = { hinca: 'hinca', muro: 'muros', losa: 'losas', zapata: 'zapatas' };
    art.innerHTML = `<h3>Resultados de «${esc(q)}»</h3>`
      + (temas.length ? `<h4>Temas</h4><ul class="ayuda-lista">${temas.map(t => `<li><a href="#" data-ir="${t.id}">${esc(t.t)}</a></li>`).join('')}</ul>` : '')
      + (campos.length ? `<h4>Campos</h4><dl class="ayuda-campos">${campos.slice(0, 80).map(c => `<dt>${esc(c.etiqueta)}${c.m ? ` <small>· ${NOM[c.m]}</small>` : ''}</dt><dd>${esc(c.texto)}</dd>`).join('')}</dl>` : '')
      + (!temas.length && !campos.length ? '<p>No hay nada con esas palabras.</p>' : '');
    art.querySelectorAll('[data-ir]').forEach(a => { a.onclick = e => { e.preventDefault(); buscar.value = ''; actual = TEMAS.find(t => t.id === a.dataset.ir); pintarIndice(); pintarTema(); }; });
  };
  buscar.addEventListener('input', () => { const q = buscar.value.trim(); if (q) pintarBusqueda(q); else pintarTema(); });
  pintarIndice(); pintarTema();
  buscar.focus();
}
