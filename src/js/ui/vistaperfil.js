/* ============================================================
   HINCA Suite · Sección del elemento hincado
   ------------------------------------------------------------
   La forma real del perfil adoptado, a escala y acotada, junto a
   los datos de catálogo con los que se ha calculado. Sirve para
   comprobar de un vistazo que el perfil que entra en el cálculo
   es el que se tiene pensado pedir al suministrador.
   ============================================================ */
import { plantaTablestaca, seccionCarril, envolvente, tono } from './formas.js';
import { ACEROS } from '../core/catalogos.js';

const f1 = x => (x === null || x === undefined || !isFinite(x) ? '—' : x.toFixed(1).replace('.', ','));
const f2 = x => (x === null || x === undefined || !isFinite(x) ? '—' : x.toFixed(2).replace('.', ','));
const f0 = x => (x === null || x === undefined || !isFinite(x) ? '—' : String(Math.round(x)));
const esc = s => String(s === null || s === undefined ? '—' : s)
  .replace(/[&<>"]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));

const ACERO = '#4A6572';

export function vistaPerfil(R) {
  if (!R || !R.gob) return aviso('Calcula para ver la sección del perfil.');
  const esCarril = R.elemento === 'carril' && R.mejorCarril;
  if (esCarril) return panelCarril(R);
  const t = R.gob.tab.perfil;
  if (!t) return aviso('No hay ningún perfil adoptado.');
  return panelTablestaca(R, t);
}

/* ============================================================
   Tablestaca
   ============================================================ */
function panelTablestaca(R, t) {
  const { pts, tipo } = plantaTablestaca(t, 2);
  const esp = Math.max((t.e || 8) / 1000, 0.004);
  const dibujo = dibujarForma(pts, esp, {
    cotaH: { valor: t.b / 1000, texto: 'ancho útil ' + f0(t.b) + ' mm', eje: 'u', desde: 0, hasta: t.b / 1000 },
    cotaV: { valor: t.h / 1000, texto: 'canto ' + f0(t.h) + ' mm' },
    cerrada: false,
  });

  const grado = R.inp.grado;
  const Mcat = t.M && t.M[grado] != null ? t.M[grado] : null;
  const filas = [
    ['Designación', t.nom],
    ['Serie / familia', (t.serie || '—') + ' · ' + (t.fam || '—')],
    ['Geometría del muro', tipo],
    ['Ancho útil b', f0(t.b) + ' mm'],
    ['Canto h', f0(t.h) + ' mm'],
    ['Espesor e', t.e ? f1(t.e) + ' mm' : 'no tabulado'],
    ['Momento de inercia I', f0(t.I) + ' cm⁴/m'],
    ['Módulo resistente W', f0(t.W) + ' cm³/m'],
    ['Peso por m² de muro', f1(t.peso) + ' kg/m²'],
    ['Peso por metro de perfil', t.kgm ? f1(t.kgm) + ' kg/m' : '—'],
    ['Acero', esc(nombreAcero(R))],
    ['Momento admisible', f1(R.gob.tab.cap.M) + ' kN·m/m'
      + (R.gob.tab.cap.catalogo ? ' · de catálogo' : ' · calculado como W·fy/γM')],
    ['Momento de cálculo', f1(R.gob.tab.E.Mmax) + ' kN·m/m'],
    ['Aprovechamiento', f0(100 * R.gob.tab.E.Mmax / Math.max(R.gob.tab.cap.M, 1e-9)) + ' %'],
    ['Catálogo de origen', t.origen || '—'],
  ];
  if (Mcat === null && t.M) {
    filas.push(['Nota', 'El catálogo no tabula el momento para este grado de acero']);
  }
  return armar('Sección de la tablestaca', t.nom, dibujo, filas);
}

/* ============================================================
   Carril
   ============================================================ */
function panelCarril(R) {
  const mj = R.mejorCarril, c = mj.c;
  const { pts } = seccionCarril(c);
  const dibujo = dibujarForma(pts, 0, {
    cotaH: { valor: c.b / 1000, texto: 'patín ' + f0(c.b) + ' mm' },
    cotaV: { valor: c.h / 1000, texto: 'canto ' + f0(c.h) + ' mm' },
    cerrada: true,
  });

  const Madm = c.W * R.sadmC / 1000;
  const filas = [
    ['Designación', c.nom],
    ['Masa lineal', f1(c.kg) + ' kg/m'],
    ['Área de la sección A', f1(c.A) + ' cm²'],
    ['Canto h', f0(c.h) + ' mm'],
    ['Ancho de patín b', f0(c.b) + ' mm'],
    ['Momento de inercia Ix', f0(c.Ix) + ' cm⁴'],
    ['Módulo resistente W', f0(c.W) + ' cm³'],
    ['Límite elástico', f0(R.inp.fyC) + ' MPa · γM = ' + f2(R.inp.gM)],
    ['Momento admisible', f1(Madm) + ' kN·m por carril'],
    ['Momento de cálculo', f1(mj.M) + ' kN·m por carril'],
    ['Aprovechamiento', f0(100 * mj.M / Math.max(Madm, 1e-9)) + ' %'],
    ['Separación adoptada', f2(mj.s) + ' m'],
    ['Ancho eficaz del pasivo', 'mín(3·b, s) → factor ' + f2(mj.f)],
    ['Longitud por carril', f2(mj.L) + ' m'],
    ['Número de carriles', f0(mj.nCarr) + ' en ' + f1(R.inp.Lm) + ' m de pantalla'],
    ['Acero total', f2(mj.kgTot / 1000) + ' t'],
    ['Catálogo de origen', c.origen || '—'],
  ];
  return armar('Sección del carril', c.nom, dibujo, filas);
}

/* ============================================================
   Dibujo genérico de una poligonal acotada
   ============================================================ */
function dibujarForma(pts, grosor, o) {
  const W = 430, HS = 300, mg = 54;
  const e = envolvente(pts);
  const anchoR = Math.max(e.x1 - e.x0, 1e-6), altoR = Math.max(e.y1 - e.y0, 1e-6);
  const es = Math.min((W - 2 * mg) / anchoR, (HS - 2 * mg) / altoR);
  const cx = (e.x0 + e.x1) / 2, cy = (e.y0 + e.y1) / 2;
  const pr = (u, v) => [W / 2 + (u - cx) * es, HS / 2 - (v - cy) * es];
  const cad = pts.map(p => pr(p[0], p[1]).map(n => n.toFixed(1)).join(',')).join(' ');

  let s = `<svg viewBox="0 0 ${W} ${HS}" preserveAspectRatio="xMidYMid meet" role="img"`
        + ` aria-label="Sección del perfil adoptado">`;
  s += `<rect x="0" y="0" width="${W}" height="${HS}" fill="#fbfcfd"/>`;

  if (o.cerrada) {
    s += `<polygon points="${cad}" fill="${tono(ACERO, 1.25)}" stroke="${tono(ACERO, 0.65)}" stroke-width="1.4"/>`;
  } else {
    const g = Math.max(4, grosor * es);
    s += `<polyline points="${cad}" fill="none" stroke="${tono(ACERO, 0.6)}" stroke-width="${g.toFixed(1)}"`
       + ` stroke-linejoin="round" stroke-linecap="round"/>`;
    s += `<polyline points="${cad}" fill="none" stroke="${tono(ACERO, 1.35)}" stroke-width="${(g * 0.42).toFixed(1)}"`
       + ` stroke-linejoin="round" stroke-linecap="round"/>`;
  }

  /* Cota horizontal: arranca en el borde izquierdo de la forma, no centrada,
     para que se vea a qué tramo corresponde realmente la medida. */
  if (o.cotaH) {
    const y = HS - mg + 24;
    const x1 = pr(e.x0, 0)[0];
    const x2 = x1 + o.cotaH.valor * es;
    s += cotaLinea(x1, y, x2, y, o.cotaH.texto, 'h');
  }
  /* cota vertical, a la izquierda */
  if (o.cotaV) {
    const x = mg - 26;
    const alto = o.cotaV.valor * es;
    const y1 = HS / 2 - alto / 2, y2 = HS / 2 + alto / 2;
    s += cotaLinea(x, y1, x, y2, o.cotaV.texto, 'v');
  }
  return s + '</svg>';
}

function cotaLinea(x1, y1, x2, y2, texto, orient) {
  const col = '#2f5f96';
  let s = `<line x1="${x1}" y1="${y1}" x2="${x2}" y2="${y2}" stroke="${col}" stroke-width="1"/>`;
  if (orient === 'h') {
    s += `<line x1="${x1}" y1="${y1 - 5}" x2="${x1}" y2="${y1 + 5}" stroke="${col}"/>`
       + `<line x1="${x2}" y1="${y2 - 5}" x2="${x2}" y2="${y2 + 5}" stroke="${col}"/>`
       + `<text x="${(x1 + x2) / 2}" y="${y1 + 18}" text-anchor="middle" font-size="10.5"`
       + ` font-weight="600" fill="${col}">${texto}</text>`;
  } else {
    const ym = (y1 + y2) / 2;
    s += `<line x1="${x1 - 5}" y1="${y1}" x2="${x1 + 5}" y2="${y1}" stroke="${col}"/>`
       + `<line x1="${x2 - 5}" y1="${y2}" x2="${x2 + 5}" y2="${y2}" stroke="${col}"/>`
       + `<text x="${x1 - 8}" y="${ym}" text-anchor="middle" font-size="10.5" font-weight="600"`
       + ` fill="${col}" transform="rotate(-90 ${x1 - 8} ${ym})">${texto}</text>`;
  }
  return s;
}

/* ============================================================ */
function armar(titulo, nombre, svg, filas) {
  const tabla = filas.map(([k, v]) =>
    `<tr><th scope="row">${esc(k)}</th><td>${esc(v)}</td></tr>`).join('');
  return `<div class="perfil-vista">
    <div class="perfil-dibujo">
      <h3>${esc(titulo)}</h3>
      ${svg}
    </div>
    <div class="perfil-datos">
      <h3>Caracterización · ${esc(nombre)}</h3>
      <table class="ficha"><tbody>${tabla}</tbody></table>
    </div>
  </div>`;
}

function aviso(texto) {
  return `<div class="perfil-vista"><p class="ayuda perfil-aviso">${esc(texto)}</p></div>`;
}

function nombreAcero(R) {
  const a = ACEROS.find(x => x.fy === R.inp.fyT);
  return a ? a.nom + ' · fy ' + a.fy + ' MPa' : R.inp.fyT + ' MPa';
}
