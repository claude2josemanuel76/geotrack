/* ============================================================
   GeoTrack Bulbo · Interfaz
   ============================================================ */
import { ABACOS, INYECCION, TABLA_33, TIPO_ANCLAJE } from './core/bulbo.js';
import { modeloPorDefecto, leerTexto, aTexto, calcular, tramoPorDefecto,
         TIRANTES, TERRENOS, ENTRADAS, METODOS } from './modelo.js';
import { svgAbaco } from './abaco.js';

/* Sin Electron (navegador, pruebas) la app funciona igual, sin archivos. */
const api = window.bulbo || {
  abrir: async () => null, guardar: async () => null, sucio: async () => true, nuevo: async () => true,
  version: async () => '', archivoInicial: async () => null, onMenu: () => {},
};

const $ = s => document.querySelector(s);
const esc = s => String(s ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const coma = (v, d = 2) => (v === null || v === undefined || !isFinite(v) ? '—' : v.toFixed(d).replace('.', ','));
const leerNum = s => { const t = String(s).trim().replace(/\s/g, '').replace(',', '.'); return t === '' ? null : (isFinite(+t) ? +t : NaN); };
const verNum = v => (v === null || v === undefined || !isFinite(v) ? '' : String(+v.toFixed(6)).replace('.', ','));

let m = modeloPorDefecto();
let activo = 0;
let sucio = false;

function marcarSucio(s = true) { if (s !== sucio) { sucio = s; api.sucio(s); } }

/* ---------- acceso por ruta «a.b» ---------- */
const get = (o, r) => r.split('.').reduce((x, k) => x?.[k], o);
function set(o, r, v) { const k = r.split('.'); const u = k.pop(); k.reduce((x, j) => x[j], o)[u] = v; }

/* ---------- panel del anclaje ---------- */
function prepararSelects() {
  $('#selTirante').innerHTML = Object.entries(TIRANTES).map(([k, t]) => `<option value="${k}">${esc(t.nom)}</option>`).join('');
  $('#selIny').innerHTML = Object.entries(INYECCION).map(([k, t]) => `<option value="${k}">${k} · ${esc(t)}</option>`).join('');
}

function pintarAnclaje() {
  for (const el of document.querySelectorAll('#panelAnclaje [data-c]')) {
    const v = get(m, el.dataset.c);
    el.value = el.hasAttribute('data-num') ? verNum(v) : (v ?? '');
    el.classList.remove('malo');
  }
  $('#nombreObra').textContent = [m.obra, m.ref].filter(Boolean).join(' · ');
}

function cambioAnclaje(el) {
  const r = el.dataset.c;
  if (el.hasAttribute('data-num')) {
    const v = leerNum(el.value);
    el.classList.toggle('malo', Number.isNaN(v));
    if (Number.isNaN(v)) return;
    set(m, r, v);
  } else set(m, r, el.value);
  if (r === 'tirante.clase' && m.tirante.clase !== 'barra') {
    const t = TIRANTES[m.tirante.clase];
    Object.assign(m.tirante, { A1: t.A1, fpk: t.fpk, fyk: t.fyk });
    pintarAnclaje();
  }
  if (r === 'obra' || r === 'ref') $('#nombreObra').textContent = [m.obra, m.ref].filter(Boolean).join(' · ');
  marcarSucio();
  if (r === 'iny') pintarTramos();
  recalcular();
}

/* ---------- tramos del bulbo ---------- */
const opciones = (obj, val, fn = v => v) => Object.entries(obj).map(([k, v]) =>
  `<option value="${k}"${k === val ? ' selected' : ''}>${esc(fn(v))}</option>`).join('');
const campoNum = (i, c, nom, ud, v, ph = '') =>
  `<label><span class="et">${nom}</span><span class="ud">${ud}</span><input data-t="${c}" data-i="${i}" data-num value="${verNum(v)}"${ph ? ` placeholder="${ph}"` : ''}></label>`;

function htmlTramo(t, i) {
  const T = TERRENOS[t.terreno];
  const f = [];
  f.push(`<label><span class="et">Nombre</span><input data-t="nom" data-i="${i}" type="text" value="${esc(t.nom)}"></label>`);
  f.push(campoNum(i, 'l', 'Longitud', 'm', t.l));
  f.push(`<label><span class="et">Terreno</span><select data-t="terreno" data-i="${i}">${opciones(TERRENOS, t.terreno, x => x.nom)}</select></label>`);
  f.push(`<label><span class="et">Método</span><select data-t="metodo" data-i="${i}">${opciones(METODOS, t.metodo)}</select></label>`);
  if (T.abaco) {
    const ents = Object.fromEntries(T.entradas.map(k => [k, ENTRADAS[k]]));
    f.push(`<label><span class="et">Dato del ábaco</span><select data-t="entrada" data-i="${i}">${opciones(ents, t.entrada, x => x.nom)}</select></label>`);
    f.push(campoNum(i, 'valor', ENTRADAS[t.entrada].corto, ENTRADAS[t.entrada].ud, t.valor));
  } else {
    const R = TABLA_33[T.roca];
    f.push(campoNum(i, 'valorRoca', 'a<sub>lim</sub> tabla 3.3', 'MPa', t.valorRoca, `${coma(R.min, 1)} a ${coma(R.max, 1)}`));
  }
  if (t.metodo === 'efectivas') {
    f.push(campoNum(i, 'c', 'c′', 'kPa', t.c));
    f.push(campoNum(i, 'phi', 'φ′', '°', t.phi));
    f.push(campoNum(i, 'sv', 'σ′<sub>v</sub> centro del bulbo', 'kPa', t.sv));
  }
  if (t.metodo === 'ensayo') f.push(campoNum(i, 'ensayo', 'a<sub>adm</sub> de ensayos', 'MPa', t.ensayo));
  return `<div class="tramo${i === activo ? ' activo' : ''}" data-tramo="${i}">
    <div class="fila1"><span class="num">${i + 1}</span><span class="res" id="res${i}"></span>
    ${m.tramos.length > 1 ? `<button class="quitar" data-quitar="${i}" type="button" title="Quitar el tramo">Quitar</button>` : ''}</div>
    <div class="rejilla">${f.join('')}</div></div>`;
}

function pintarTramos() {
  activo = Math.min(activo, m.tramos.length - 1);
  $('#tramos').innerHTML = m.tramos.map(htmlTramo).join('');
}

function cambioTramo(el) {
  const i = +el.dataset.i, c = el.dataset.t, t = m.tramos[i];
  if (el.hasAttribute('data-num')) {
    const v = leerNum(el.value);
    el.classList.toggle('malo', Number.isNaN(v));
    if (Number.isNaN(v)) return;
    t[c] = v;
  } else t[c] = el.value;
  if (c === 'terreno') { const T = TERRENOS[t.terreno]; if (T.entradas && !T.entradas.includes(t.entrada)) t.entrada = T.entradas[0]; }
  activo = i;
  marcarSucio();
  if (el.tagName === 'SELECT') pintarTramos();
  recalcular();
}

/* ---------- resultados ---------- */
function bloque(titulo, util, filas) {
  const okk = util <= 1;
  return `<div class="comp"><div class="t"><span>${titulo}</span><span class="${okk ? 'ok' : 'mal'}">${okk ? 'Cumple' : 'No cumple'} · ${coma(util * 100, 0)} %</span></div>
    ${filas.map(x => `<div class="f">${x}</div>`).join('')}
    <div class="barra-util${okk ? '' : ' mal'}"><i data-w="${Math.min(100, util * 100).toFixed(1)}"></i></div></div>`;
}

function pintarResultados(r) {
  const v = $('#veredicto');
  if (!r.ok) {
    v.className = 'veredicto error'; v.textContent = 'FALTAN DATOS';
    $('#resultados').innerHTML = `<ul class="avisos">${r.errores.map(e => `<li class="error">${esc(e)}</li>`).join('')}</ul>`;
    m.tramos.forEach((_, i) => { const e = $(`#res${i}`); if (e) e.textContent = ''; });
    return;
  }
  v.className = 'veredicto ' + (r.cumple ? 'si' : 'no'); v.textContent = r.cumple ? 'CUMPLE' : 'NO CUMPLE';
  const c = r.comp, T = TIPO_ANCLAJE[m.tipo];
  r.tramos.forEach((t, i) => {
    const e = $(`#res${i}`); if (!e) return;
    e.innerHTML = `a<sub>lim</sub> <b>${coma(t.tope, 3)}</b> · a<sub>adm</sub> <b>${coma(t.aAdm, 3)}</b> MPa${t.limitada ? ' (tope)' : ''}`;
  });
  const h = [];
  h.push(`<div class="dato"><span>P<sub>Nd</sub> = ${coma(T.F1, 2)} · ${coma(m.PN, 1)}</span><b>${coma(c.PNd, 1)} kN</b></div>`);
  h.push(`<div class="dato"><span>A<sub>T</sub> = ${m.tirante.n} × ${coma(m.tirante.A1, 1)}</span><b>${coma(r.AT, 1)} mm²</b></div>`);
  h.push(`<div class="dato"><span>L<sub>b</sub> · D<sub>N</sub></span><b>${coma(c.Lb, 2)} m · ${coma(m.DN, 0)} mm</b></div>`);
  h.push('<h3>Estabilidad del anclaje</h3>');
  h.push(bloque('Acero del tirante', c.acero.util, [
    `P<sub>Nd</sub>/A<sub>T</sub> = ${coma(c.acero.sigma, 1)} MPa ≤ ${coma(c.acero.lim, 1)} MPa`,
    c.acero.lims.map(x => `${x.nom.replace('.', ',').replace(/f_(pk|yk)/, 'f<sub>$1</sub>')} = ${coma(x.v, 1)}`).join(' · '),
  ]));
  h.push(bloque('Tendón en la lechada', c.tendon.util, [
    `P<sub>Nd</sub>/(L<sub>b</sub>·p<sub>T</sub>) = ${coma(c.tendon.tau, 3)} MPa ≤ τ<sub>lim</sub>/1,2 = ${coma(c.tendon.lim, 3)} MPa`,
    `τ<sub>lim</sub> = 6,9·(${coma(m.fck, 1)}/22,5)<sup>2/3</sup> = ${coma(c.tendon.tauLim, 3)} MPa · p<sub>T</sub> = ${coma(c.tendon.pT, 1)} mm` +
      (c.tendon.Lb < c.Lb ? ` · L<sub>b</sub> reducida ${coma(c.tendon.Lb, 2)} m` : ''),
  ]));
  h.push(bloque('Arrancamiento del bulbo', c.arranque.util, [
    `P<sub>Nd</sub> = ${coma(c.PNd, 1)} kN ≤ Σ π·D<sub>N</sub>·l<sub>i</sub>·a<sub>adm,i</sub> = ${coma(c.arranque.R, 1)} kN`,
    `P<sub>Nd</sub>/(π·D<sub>N</sub>·L<sub>b</sub>) = ${coma(c.arranque.aD, 3)} MPa · a<sub>adm</sub> media = ${coma(c.arranque.aMedia, 3)} MPa`,
  ]));
  h.push('<h3>Longitud de bulbo necesaria</h3>');
  h.push(`<div class="dato"><span>Por arrancamiento</span><b>${coma(c.LbNecesaria.arrancamiento, 2)} m</b></div>`);
  h.push(`<div class="dato"><span>Por el tendón en la lechada</span><b>${coma(c.LbNecesaria.tendon, 2)} m</b></div>`);
  if (r.tramos.length > 1) h.push('<div class="f">Con varios tramos, la necesaria por arrancamiento usa la adherencia media del bulbo.</div>');
  if (r.avisos.length) h.push(`<ul class="avisos">${r.avisos.map(a => `<li>${esc(a)}</li>`).join('')}</ul>`);
  $('#resultados').innerHTML = h.join('');
  /* la CSP no deja estilos en línea: el ancho de las barras se pone desde aquí */
  document.querySelectorAll('#resultados [data-w]').forEach(i => { i.style.width = i.dataset.w + '%'; });
}

function pintarAbaco(r) {
  const t = m.tramos[activo], T = TERRENOS[t.terreno], div = $('#abaco');
  if (T.abaco) {
    const lect = r.ok ? r.tramos[activo].lectura : null;
    div.innerHTML = `<div class="titulo">Tramo ${activo + 1} · figura ${esc(ABACO_FIG[T.abaco])}: adherencia límite en ${esc(T.nom.toLowerCase())} · curva ${m.iny}</div>` +
      svgAbaco(T.abaco, m.iny, lect && { pl: lect.pl, aLim: lect.aLim });
  } else {
    const R = TABLA_33[T.roca];
    div.innerHTML = `<div class="titulo">Tramo ${activo + 1} · tabla 3.3: adherencia límite en roca poco alterada (grado ≤ III, ISRM), inyección IU</div>
      <table><tr><th>Tipo de roca</th><th>Adherencia límite (MPa)</th></tr>
      ${Object.values(TABLA_33).map(x => `<tr${x === R ? ' class="activo"' : ''}><td>${esc(x.nom)}</td><td>${coma(x.min, 1)} – ${coma(x.max, 1)}</td></tr>`).join('')}</table>`;
  }
}
const ABACO_FIG = Object.fromEntries(Object.entries(ABACOS).map(([k, a]) => [k, a.fig]));

function recalcular() {
  const r = calcular(m);
  pintarResultados(r);
  pintarAbaco(r);
}

/* ---------- archivo ---------- */
function cargar(mm) { m = mm; activo = 0; pintarAnclaje(); pintarTramos(); recalcular(); }
const seguir = () => !sucio || confirm('Hay cambios sin guardar. ¿Continuar y perderlos?');

async function nuevo() { if (!seguir()) return; await api.nuevo(); cargar(modeloPorDefecto()); marcarSucio(false); }
async function abrir() {
  if (!seguir()) return;
  const r = await api.abrir();
  if (!r) return;
  if (r.error) return alert(r.error);
  try { cargar(leerTexto(r.texto)); marcarSucio(false); }
  catch (e) { alert(e.message); }
}
async function guardar(comoNuevo) {
  const r = await api.guardar(aTexto(m), comoNuevo);
  if (r && r.error) alert('No se ha podido guardar: ' + r.error);
  else if (r) marcarSucio(false);
}

/* ---------- arranque ---------- */
prepararSelects();
document.addEventListener('input', e => {
  const el = e.target;
  if (el.closest('#panelAnclaje') && el.dataset.c && el.tagName === 'INPUT') cambioAnclaje(el);
  else if (el.dataset.t && el.tagName === 'INPUT') cambioTramo(el);
});
document.addEventListener('change', e => {
  const el = e.target;
  if (el.tagName !== 'SELECT') return;
  if (el.closest('#panelAnclaje') && el.dataset.c) cambioAnclaje(el);
  else if (el.dataset.t) cambioTramo(el);
});
$('#tramos').addEventListener('click', e => {
  const q = e.target.closest('[data-quitar]');
  if (q) { m.tramos.splice(+q.dataset.quitar, 1); marcarSucio(); pintarTramos(); recalcular(); return; }
  const d = e.target.closest('[data-tramo]');
  if (d && +d.dataset.tramo !== activo) {
    activo = +d.dataset.tramo;
    document.querySelectorAll('.tramo').forEach(x => x.classList.toggle('activo', +x.dataset.tramo === activo));
    pintarAbaco(calcular(m));
  }
});
$('#btTramo').addEventListener('click', () => {
  const u = m.tramos[m.tramos.length - 1];
  m.tramos.push(tramoPorDefecto({ nom: `Tramo ${m.tramos.length + 1}`, l: 3, terreno: u.terreno, entrada: u.entrada, metodo: u.metodo }));
  activo = m.tramos.length - 1; marcarSucio(); pintarTramos(); recalcular();
});
$('#btNuevo').addEventListener('click', nuevo);
$('#btAbrir').addEventListener('click', abrir);
$('#btGuardar').addEventListener('click', () => guardar(false));
api.onMenu(acc => ({ nuevo, abrir, guardar: () => guardar(false), guardarComo: () => guardar(true) }[acc] || (() => {}))());

cargar(m);
api.version().then(v => { if (v) $('#version').textContent = 'v' + v; });
api.archivoInicial().then(r => {
  if (!r) return;
  if (r.error) return alert(r.error);
  try { cargar(leerTexto(r.texto)); marcarSucio(false); } catch (e) { alert(e.message); }
});
