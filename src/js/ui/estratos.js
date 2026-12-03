/* ============================================================
   HINCA Suite · Tabla de estratos, común a los módulos
   ------------------------------------------------------------
   Los estratos se describen igual en todos los módulos: de
   arriba abajo desde la coronación del terreno retenido, con su
   comportamiento y sus parámetros. Cada módulo decide qué
   columnas enseña (el balasto kh, por ejemplo, solo lo usa la
   hinca) y qué hace con el estudio geotécnico importado.
   ============================================================ */
import { SUELOS } from '../core/catalogos.js';
import { S, titulo, marcarSucio, alCambiar, pintarPaso, importarGeotecnico } from './comun.js';
import { editarSuelo, selectorCatalogo } from './suelo.js';
import { deltaGrados } from '../core/suelos.js';

export const COLUMNAS_ESTRATOS = [
  ['Estrato', 'n', 'texto', 200],
  ['Espesor (m)', 'e', 'num', 78],
  ['Comport.', 'dr', 'dr', 92],
  ['γ (kN/m³)', 'g', 'num', 72],
  ['γsat', 'gs', 'num', 68],
  ['φ′ (°)', 'phi', 'num', 64],
  ['c′ (kPa)', 'c', 'num', 68],
  ['cu (kPa)', 'cu', 'num', 70],
  ['N SPT', 'N', 'num', 62],
  ['δ (°)', 'dd', 'delta', 72],
  ['kh (kN/m³)', 'kh', 'num', 86],
  /* optativas: solo salen si el módulo las pide (la deformabilidad y la
     consolidación, para las losas) */
  ['E (MPa)', 'E', 'num', 68, true],
  ['ν', 'nu', 'num', 54, true],
  ['Cc', 'Cc', 'num', 56, true],
  ['Cs', 'Cs', 'num', 56, true],
  ['e0', 'e0', 'num', 56, true],
  ['OCR', 'OCR', 'num', 56, true],
];

/**
 * @param {HTMLElement} c
 * @param {{ayuda?: string, columnas?: string[]}} o  columnas: claves a enseñar (todas si se omite)
 */
export function tablaEstratos(c, o = {}) {
  titulo(c, 'Estratos', o.ayuda
    || 'De arriba abajo, desde la coronación del terreno retenido. El último se prolonga hasta donde haga falta.');

  const añadir = document.createElement('div');
  añadir.style.cssText = 'display:flex;gap:8px;align-items:center;margin-bottom:9px;flex-wrap:wrap';
  /* el catálogo, por familias, con los parámetros de GEO5 */
  const sel = selectorCatalogo(null);
  sel.style.cssText = 'padding:4px 6px;border:1px solid var(--borde);border-radius:2px;min-width:260px';
  const bt = document.createElement('button');
  bt.className = 'accion'; bt.textContent = 'Añadir estrato';
  bt.onclick = () => {
    const { origen, ...base } = SUELOS[+sel.value];
    S.m.estratos.push({ ...base, e: 2.0 });
    marcarSucio(); pintarPaso(); alCambiar();
  };
  const btImp = document.createElement('button');
  btImp.className = 'accion';
  btImp.textContent = 'Importar estudio geotécnico…';
  btImp.onclick = importarGeotecnico;
  añadir.append(sel, bt, btImp);
  c.appendChild(añadir);

  const COLS = o.columnas
    ? o.columnas.map(k => COLUMNAS_ESTRATOS.find(c => c[1] === k)).filter(Boolean)
    : COLUMNAS_ESTRATOS.filter(c => !c[4]);
  const tab = document.createElement('table');
  tab.className = 'datos';
  const thead = document.createElement('thead');
  const trh = document.createElement('tr');
  COLS.forEach(([t, , , w]) => {
    const th = document.createElement('th');
    th.textContent = t; th.style.width = w + 'px';
    trh.appendChild(th);
  });
  trh.appendChild(document.createElement('th'));
  trh.appendChild(document.createElement('th'));
  thead.appendChild(trh); tab.appendChild(thead);

  const tb = document.createElement('tbody');
  S.m.estratos.forEach((s, i) => {
    const tr = document.createElement('tr');
    COLS.forEach(([, k, tipo]) => {
      const td = document.createElement('td');
      let ctrl;
      if (tipo === 'dr') {
        ctrl = document.createElement('select');
        [['gran', 'Granular'], ['coh', 'Cohesivo']].forEach(([v, t]) => {
          const op = document.createElement('option');
          op.value = v; op.textContent = t;
          if (s.dr === v) op.selected = true;
          ctrl.appendChild(op);
        });
      } else if (tipo === 'delta') {
        /* δ en grados, como en GEO5; se guarda como fracción de φ′ */
        ctrl = document.createElement('input');
        ctrl.type = 'number'; ctrl.step = 'any';
        ctrl.value = +s.phi > 0 && s.dd != null ? Math.round(deltaGrados(s) * 10) / 10 : '';
        ctrl.title = +s.phi > 0 ? 'δ/φ′ = ' + (+s.dd || 0).toFixed(2).replace('.', ',') : '';
      } else {
        ctrl = document.createElement('input');
        if (tipo === 'num') { ctrl.type = 'number'; ctrl.step = 'any'; }
        ctrl.value = s[k] ?? '';
      }
      ctrl.addEventListener('input', () => {
        if (tipo === 'delta') { if (+s.phi > 0 && ctrl.value !== '') s.dd = +ctrl.value / +s.phi; }
        else s[k] = tipo === 'num' ? (ctrl.value === '' ? null : +ctrl.value) : ctrl.value;
        marcarSucio(); alCambiar();
      });
      td.appendChild(ctrl);
      tr.appendChild(td);
    });
    /* la ficha completa del suelo, como el cuadro «Suelo» de GEO5 */
    const tdf = document.createElement('td');
    const fi = document.createElement('button');
    fi.className = 'accion'; fi.textContent = 'Ficha…';
    fi.title = 'Todos los parámetros del suelo (clasificación, K0, Eoed, consolidación…)';
    fi.onclick = async () => {
      const r = await editarSuelo(s, { conEspesor: true });
      if (!r) return;
      S.m.estratos[i] = r;
      marcarSucio(); pintarPaso(); alCambiar();
    };
    tdf.appendChild(fi); tr.appendChild(tdf);
    const tdx = document.createElement('td');
    const x = document.createElement('button');
    x.className = 'quitar'; x.textContent = '×'; x.title = 'Quitar estrato';
    x.onclick = () => { S.m.estratos.splice(i, 1); marcarSucio(); pintarPaso(); alCambiar(); };
    tdx.appendChild(x); tr.appendChild(tdx);
    tb.appendChild(tr);
  });
  tab.appendChild(tb);
  c.appendChild(tab);
}
