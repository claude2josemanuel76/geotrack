/* ============================================================
   HINCA Suite · Sección del elemento hincado
   ------------------------------------------------------------
   La forma real del perfil adoptado, a escala y acotada, junto a
   los datos de catálogo con los que se ha calculado. Sirve para
   comprobar de un vistazo que el perfil que entra en el cálculo
   es el que se va a pedir al suministrador.

   La tablestaca se dibuja como sección cerrada con su espesor y
   con los enclavamientos señalados, no como un trazo; el carril,
   con las cotas de su norma (EN 13674 o DIN 536).
   ============================================================ */
import { plantaTablestaca, seccionElemento, engrosar, envolvente,
         tono } from './formas.js';
import { ACEROS } from '../core/catalogos.js';
import { filasMedicion } from '../core/medicion.js';
import { abajo, arriba } from '../core/formato.js';

const f1 = x => (x === null || x === undefined || !isFinite(x) ? '—' : x.toFixed(1).replace('.', ','));
const f2 = x => (x === null || x === undefined || !isFinite(x) ? '—' : x.toFixed(2).replace('.', ','));
const f0 = x => (x === null || x === undefined || !isFinite(x) ? '—' : String(Math.round(x)));
const esc = s => String(s === null || s === undefined ? '—' : s)
  .replace(/[&<>"]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));

const ACERO = '#4A6572';

export function vistaPerfil(R) {
  if (!R || !R.gob) return aviso('Calcula para ver la sección del perfil.');
  if (R.elemento === 'carril' && R.mejorCarril) return panelCarril(R);
  const t = R.gob.tab.perfil;
  if (!t) return aviso('No hay ningún perfil adoptado.');
  return panelTablestaca(R, t);
}

/* ============================================================
   Tablestaca
   ============================================================ */
function panelTablestaca(R, t) {
  const orient = (R.modelo && R.modelo.acero && R.modelo.acero.orientacion) || 'intrados';
  const { pts, tipo, nudos } = plantaTablestaca(t, 2, orient);
  const e = Math.max((t.e || 8) / 1000, 0.003);

  const dibujo = dibujar({
    linea: pts, espesor: e,
    nudos,
    cotas: [
      { tipo: 'h', desdeBorde: true, largo: t.b / 1000, texto: 'ancho útil ' + f0(t.b) + ' mm' },
      { tipo: 'v', largo: t.h / 1000, texto: 'canto ' + f0(t.h) + ' mm' },
    ],
    pie: (t.e ? 'espesor de chapa ' + f1(t.e) + ' mm · ' : 'espesor no tabulado · ')
       + 'dos tablestacas enclavadas',
    nota: t.e || 8,
  });

  const filas = [
    ['Designación', t.nom],
    ['Serie / familia', (t.serie || '—') + ' · ' + (t.fam || '—')],
    ['Geometría del muro', tipo],
    ['Cara ancha', orient === 'trasdos' ? 'contra el terreno' : 'hacia la excavación'],
    ['Ancho útil b', f0(t.b) + ' mm'],
    ['Canto h', f0(t.h) + ' mm'],
    ['Espesor e', t.e ? f1(t.e) + ' mm' : 'no tabulado'],
    ['Momento de inercia I', f0(t.I) + ' cm⁴/m'],
    ['Módulo resistente W', f0(t.W) + ' cm³/m'],
    ['Peso por m² de muro', f1(t.peso) + ' kg/m²'],
    ['Peso por metro de perfil', t.kgm ? f1(t.kgm) + ' kg/m' : '—'],
    ['Acero', nombreAcero(R)],
    ['Momento admisible', f1(R.gob.tab.cap.M) + ' kN·m/m'
      + (R.gob.tab.cap.catalogo ? ' · de catálogo' : ' · calculado como W·fy/γM')],
    ['Momento de cálculo', f1(R.gob.tab.E.Mmax) + ' kN·m/m'],
    ['Aprovechamiento', f0(100 * R.gob.tab.E.Mmax / Math.max(R.gob.tab.cap.M, 1e-9)) + ' %'],
    ...filasMedicion(R.medicion),
    ['Catálogo de origen', t.origen || '—'],
  ];
  return armar('Sección de la tablestaca', t.nom, dibujo, filas);
}

/* ============================================================
   Elemento hincado discreto: carril o perfil metálico
   ============================================================ */
function panelCarril(R) {
  const mj = R.mejorCarril, c = mj.c;
  const esPerfil = c.familia === 'perfil';
  const nEl = esPerfil ? 'perfil' : 'carril';
  const { pts, tipo, cotas } = seccionElemento(c);

  const dibujo = dibujar({
    contorno: pts,
    cotas: esPerfil
      ? [
          { tipo: 'h', largo: c.b / 1000, texto: 'ala ' + f0(c.b) + ' mm' },
          { tipo: 'v', largo: c.h / 1000, texto: 'canto ' + f0(c.h) + ' mm' },
        ]
      : [
          { tipo: 'h', largo: c.b / 1000, texto: 'patín ' + f0(c.b) + ' mm' },
          { tipo: 'v', largo: c.h / 1000, texto: 'canto ' + f0(c.h) + ' mm' },
          { tipo: 'hSup', largo: cotas.cab / 1000, texto: 'cabeza ' + f0(cotas.cab) + ' mm' },
        ],
    pie: esPerfil
      ? 'alma ' + f1(cotas.tw) + ' mm · ala ' + f1(cotas.tf) + ' mm'
        + (c.conicidad ? ' (en b/4; ' + f1(cotas.tAlma) + ' junto al alma y '
                         + f1(cotas.tPunta) + ' en la punta)' : '')
      : 'alma ' + f1(cotas.ea) + ' mm · patín ' + f1(cotas.ep) + ' mm',
  });

  const Madm = c.W * R.sadmC / 1000;
  const filas = [
    ['Designación', c.nom],
    ['Tipo de sección', tipo],
    ['Masa lineal', f1(c.kg) + ' kg/m'],
    ['Área de la sección A', f1(c.A) + ' cm²'],
    ['Canto h', f0(c.h) + ' mm'],
    [esPerfil ? 'Ancho de ala b' : 'Ancho de patín b', f0(c.b) + ' mm'],
    ...(esPerfil
      ? [['Espesor de ala', f1(c.tf) + ' mm'], ['Espesor de alma', f1(c.tw) + ' mm']]
      : [['Ancho de cabeza', f0(cotas.cab) + ' mm'],
         ['Espesor de alma', f1(cotas.ea) + ' mm']]),
    ['Momento de inercia Ix', f0(c.Ix) + ' cm⁴'],
    ['Módulo resistente W', f0(c.W) + ' cm³'],
    ['Límite elástico', f0(R.inp.fyC) + ' MPa · γM = ' + f2(R.inp.gM)],
    ['Momento admisible', f1(Madm) + ' kN·m por ' + nEl],
    ['Momento de cálculo', f1(mj.M) + ' kN·m por ' + nEl],
    ['Aprovechamiento', f0(100 * mj.M / Math.max(Madm, 1e-9)) + ' %'],
    ['Separación adoptada', abajo(mj.s) + ' m'],
    ['Ancho eficaz del pasivo', (R.EX && R.EX.geo5 ? '(1,5·b + 0,5 m)/s ≤ 1' : 'mín(3·b, s)') + ' → factor ' + f2(mj.f)],
    ['Longitud por ' + nEl, arriba(mj.L) + ' m'],
    ...filasMedicion(R.medicion).filter(([k]) => !/^Longitud de cada/.test(k)),
    ['Catálogo de origen', c.origen || '—'],
  ];
  return armar('Sección del ' + nEl, c.nom, dibujo, filas);
}

/* ============================================================
   Dibujo de un contorno cerrado, acotado
   ============================================================ */
function dibujar(o) {
  const W = 520, HS = 330, mg = 64;
  /* Con la línea media se calcula primero la escala y después el engrosado:
     a escala real una chapa de 6 mm en un perfil de 825 no llega a un píxel,
     así que se garantiza un trazo mínimo visible y se avisa en el pie. */
  let contorno = o.contorno, realzado = false;
  if (o.linea) {
    const ePrev = envolvente(engrosar(o.linea, o.espesor));
    const esPrev = Math.min((W - 2 * mg) / Math.max(ePrev.x1 - ePrev.x0, 1e-6),
                            (HS - 2 * mg) / Math.max(ePrev.y1 - ePrev.y0, 1e-6));
    const eMin = 2.4 / esPrev;
    realzado = eMin > o.espesor * 1.05;
    contorno = engrosar(o.linea, Math.max(o.espesor, eMin));
  }
  o = { ...o, contorno };
  const e = envolvente(contorno);
  const anchoR = Math.max(e.x1 - e.x0, 1e-6), altoR = Math.max(e.y1 - e.y0, 1e-6);
  const es = Math.min((W - 2 * mg) / anchoR, (HS - 2 * mg) / altoR);
  const cx = (e.x0 + e.x1) / 2, cy = (e.y0 + e.y1) / 2;
  const pr = (u, v) => [W / 2 + (u - cx) * es, HS / 2 - (v - cy) * es];
  const cad = pts => pts.map(p => pr(p[0], p[1]).map(n => n.toFixed(1)).join(',')).join(' ');

  let s = `<svg viewBox="0 0 ${W} ${HS}" preserveAspectRatio="xMidYMid meet" role="img"`
        + ` aria-label="Sección del perfil adoptado">`;
  s += `<defs><pattern id="rayado" width="6" height="6" patternUnits="userSpaceOnUse"`
     + ` patternTransform="rotate(45)">`
     + `<line x1="0" y1="0" x2="0" y2="6" stroke="${tono(ACERO, 1.5)}" stroke-width="1.7"/>`
     + `</pattern></defs>`;
  s += `<rect x="0" y="0" width="${W}" height="${HS}" fill="#fbfcfd"/>`;

  /* el acero, rayado a 45° como en una sección de taller */
  s += `<polygon points="${cad(o.contorno)}" fill="${tono(ACERO, 1.45)}" stroke="none"/>`;
  s += `<polygon points="${cad(o.contorno)}" fill="url(#rayado)" stroke="${tono(ACERO, 0.6)}"`
     + ` stroke-width="1.3" stroke-linejoin="round"/>`;

  /* enclavamientos */
  (o.nudos || []).forEach(([u, v]) => {
    const q = pr(u, v);
    s += `<circle cx="${q[0].toFixed(1)}" cy="${q[1].toFixed(1)}" r="6" fill="none"`
       + ` stroke="#b5651d" stroke-width="1.6"/>`;
  });
  if (o.nudos && o.nudos.length) {
    const u = o.nudos[o.nudos.length - 1];
    const q = pr(u[0], u[1]);
    s += `<text x="${(q[0] + 10).toFixed(1)}" y="${(q[1] - 9).toFixed(1)}" font-size="9.5"`
       + ` fill="#b5651d">enclavamiento</text>`;
  }

  /* cotas */
  (o.cotas || []).forEach(ct => {
    const largo = ct.largo * es;
    if (ct.tipo === 'h') {
      const y = HS - mg + 34;
      const x1 = ct.desdeBorde ? pr(e.x0, 0)[0] : W / 2 - largo / 2;
      s += cota(x1, y, x1 + largo, y, ct.texto, 'h');
    } else if (ct.tipo === 'hSup') {
      const y = mg - 34, x1 = W / 2 - largo / 2;
      s += cota(x1, y, x1 + largo, y, ct.texto, 'h');
    } else {
      const x = mg - 36;
      s += cota(x, HS / 2 - largo / 2, x, HS / 2 + largo / 2, ct.texto, 'v');
    }
  });

  const pie = (o.pie || '') + (realzado ? ' · trazo realzado para que se aprecie' : '');
  if (pie) {
    s += `<text x="${W / 2}" y="${HS - 7}" text-anchor="middle" font-size="9.5" fill="#66716B">`
       + `${esc(pie)}</text>`;
  }
  return s + '</svg>';
}

function cota(x1, y1, x2, y2, texto, orient) {
  const col = '#2f5f96';
  let s = `<line x1="${x1}" y1="${y1}" x2="${x2}" y2="${y2}" stroke="${col}" stroke-width="1"/>`;
  if (orient === 'h') {
    s += `<line x1="${x1}" y1="${y1 - 5}" x2="${x1}" y2="${y1 + 5}" stroke="${col}"/>`
       + `<line x1="${x2}" y1="${y2 - 5}" x2="${x2}" y2="${y2 + 5}" stroke="${col}"/>`
       + `<text x="${(x1 + x2) / 2}" y="${y1 - 8}" text-anchor="middle" font-size="10.5"`
       + ` font-weight="600" fill="${col}">${esc(texto)}</text>`;
  } else {
    const ym = (y1 + y2) / 2;
    s += `<line x1="${x1 - 5}" y1="${y1}" x2="${x1 + 5}" y2="${y1}" stroke="${col}"/>`
       + `<line x1="${x2 - 5}" y1="${y2}" x2="${x2 + 5}" y2="${y2}" stroke="${col}"/>`
       + `<text x="${x1 - 8}" y="${ym}" text-anchor="middle" font-size="10.5" font-weight="600"`
       + ` fill="${col}" transform="rotate(-90 ${x1 - 8} ${ym})">${esc(texto)}</text>`;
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
