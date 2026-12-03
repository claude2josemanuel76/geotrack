/* ============================================================
   HINCA Suite · Fichas de cimentación compartidas
   ------------------------------------------------------------
   El módulo de zapatas resume lo que ha calculado del terreno en
   una ficha: el perfil (estratos y agua), la tensión admisible de
   la cimentación (la menor de la de hundimiento y la del asiento
   admitido) y el balasto equivalente. Las fichas se guardan en
   este equipo y los otros módulos las usan: el de muros toma la
   σadm para su zapata, el de losas la σadm y el perfil, y todos
   pueden traer el terreno. También se exportan a un archivo
   .gtficha para pasarlas a otro equipo o a un compañero.
   ============================================================ */
import { S, f0, subtitulo, ayuda, marcarSucio, pintarPaso, alCambiar } from './comun.js';

const CLAVE = 'geotrack.fichas';
const MAX = 60;

export function listarFichas() {
  try {
    const v = JSON.parse(localStorage.getItem(CLAVE) || '[]');
    return Array.isArray(v) ? v.filter(f => f && f.tipo === 'cimentacion-directa') : [];
  } catch { return []; }
}

function escribir(lista) {
  try { localStorage.setItem(CLAVE, JSON.stringify(lista.slice(0, MAX))); return true; } catch { return false; }
}

/** Guarda la ficha (sustituye la que tenga el mismo nombre) y la deja la primera. */
export function guardarFicha(f) {
  const id = f.id || `f${Date.now().toString(36)}`;
  const lista = listarFichas().filter(x => x.nombre !== f.nombre && x.id !== id);
  return escribir([{ ...f, id }, ...lista]) ? id : null;
}

export function borrarFicha(id) { escribir(listarFichas().filter(x => x.id !== id)); }

/** Comprueba que un texto es una ficha y la devuelve normalizada. */
export function leerFicha(texto) {
  const f = JSON.parse(texto);
  if (!f || f.tipo !== 'cimentacion-directa') throw new Error('El archivo no es una ficha de cimentación de GeoTrack.');
  if (!Array.isArray(f.estratos)) f.estratos = [];
  return f;
}

export const resumenFicha = f => [f.nombre, f.sadm ? `σadm ${f0(f.sadm)} kPa` : null,
  f.zapata ? `${f.zapata.tipo === 'corrida' ? 'corrida' : 'aislada'} B ${String(f.zapata.B).replace('.', ',')} m` : null,
  f.fecha].filter(Boolean).join(' · ');

export async function exportarFicha(f) {
  if (!window.hinca || !window.hinca.fichaExportar) return null;
  const { id, ...limpia } = f;
  return window.hinca.fichaExportar(JSON.stringify(limpia, null, 2), f.nombre);
}

/**
 * Bloque para usar una ficha en un paso de datos.
 * @param {HTMLElement} c
 * @param {{titulo?: string, texto?: string, acciones: {t: string, f: (ficha) => void, si?: (ficha) => boolean}[]}} o
 */
export function bloqueFichas(c, o) {
  subtitulo(c, o.titulo || 'Ficha de cimentación');
  if (o.texto) ayuda(c, o.texto);
  const caja = document.createElement('div');
  caja.className = 'fichas';
  caja.style.cssText = 'display:flex;flex-wrap:wrap;gap:6px;align-items:center;margin:4px 0 8px';
  const lista = listarFichas();
  const sel = document.createElement('select');
  sel.setAttribute('aria-label', 'Ficha de cimentación');
  sel.style.cssText = 'flex:1 1 260px;min-width:0';
  if (!lista.length) {
    const op = document.createElement('option');
    op.textContent = 'No hay fichas: se crean en el módulo de zapatas o se importan de un archivo';
    op.value = '';
    sel.appendChild(op);
    sel.disabled = true;
  }
  lista.forEach(f => {
    const op = document.createElement('option');
    op.value = f.id; op.textContent = resumenFicha(f);
    sel.appendChild(op);
  });
  caja.appendChild(sel);
  const elegida = () => listarFichas().find(f => f.id === sel.value);
  const boton = (t, fn, desactivado) => {
    const b = document.createElement('button');
    b.type = 'button'; b.className = 'accion'; b.textContent = t;
    b.disabled = !!desactivado;
    b.onclick = fn;
    caja.appendChild(b);
    return b;
  };
  o.acciones.forEach(a => {
    boton(a.t, () => {
      const f = elegida();
      if (!f) return;
      a.f(f);
      marcarSucio(); pintarPaso(); alCambiar();
    }, !lista.length);
  });
  boton('Importar archivo…', async () => {
    if (!window.hinca || !window.hinca.fichaImportar) return;
    const r = await window.hinca.fichaImportar();
    if (!r) return;
    try { guardarFicha(leerFicha(r.datos)); pintarPaso(); } catch (e) { alert(e.message); }
  });
  if (lista.length) boton('Quitar', () => { const f = elegida(); if (f && confirm(`¿Quitar la ficha «${f.nombre}» de este equipo?`)) { borrarFicha(f.id); pintarPaso(); } });
  c.appendChild(caja);
  return caja;
}

/* Las acciones habituales sobre el modelo abierto. */
export const traerTerreno = (m, f, conAgua) => {
  if (f.estratos && f.estratos.length) m.estratos = f.estratos.map(s => ({ ...s }));
  if (conAgua && isFinite(f.nf)) conAgua(f.nf);
};

