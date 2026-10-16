/* ============================================================
   HINCA Suite · Perspectiva axonométrica
   ------------------------------------------------------------
   Punto de vista: desde el interior de la excavación y por
   encima de la coronación. Es la perspectiva en la que se ven a
   la vez la forma en planta del elemento hincado y la sucesión
   de estratos en la cara de corte.

   Vale para los dos elementos: pantalla continua de tablestacas
   o carriles hincados separados con su entibación.
   ============================================================ */
import { plantaTablestaca, tono } from './formas.js';

const f1 = x => x.toFixed(1).replace('.', ',');
const f2 = x => x.toFixed(2).replace('.', ',');
const esc = s => String(s).replace(/[&<>]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;' }[c]));

/* Base axonométrica: x recorre el muro, y entra hacia el trasdós, z hacia arriba. */
const EX = [0.93, 0.15], EY = [0.40, -0.34], EZ = [0, -1];
const P3 = (x, y, z, kz = 1) =>
  [x * EX[0] + y * EY[0], x * EX[1] + y * EY[1] + z * kz * EZ[1]];

const CG = ['#E3D3B0', '#D8C39C', '#C9B287', '#BCA478', '#AF976C'];
const CC = ['#B7BFB6', '#A8B1A7', '#9FA9A0', '#949E95', '#89948A'];
const ACERO = '#4A6572';

export function vista3D(R) {
  if (!R || !R.gob) return svgVacio('Calcula para ver la perspectiva.');

  const { inp, gob, estratos } = R;
  const esCarril = R.elemento === 'carril' && R.mejorCarril;
  const car = esCarril ? R.mejorCarril.c : null;
  const t0 = esCarril ? null : gob.tab.perfil;

  const H = inp.H, D = R.D != null ? R.D : gob.tab.D, Ztot = H + D;

  /* --- geometría en planta del elemento --- */
  const sep = esCarril ? R.mejorCarril.s : 0;
  const bEl = ((esCarril ? car.b : (t0 ? t0.b : 600))) / 1000;
  const hEl = ((esCarril ? car.h : (t0 ? t0.h : 300))) / 1000;
  const esp = (t0 ? (t0.e || 9) : 9) / 1000;

  let plan = null, tipo = '', nEl = 0, B = 0;
  if (esCarril) {
    nEl = Math.max(3, Math.min(9, Math.round(4.8 / Math.max(sep, 0.25))));
    B = nEl * sep;
    tipo = 'Carriles hincados · el terreno arquea entre perfiles';
  } else {
    nEl = Math.max(4, Math.min(8, Math.round(4.8 / bEl)));
    const r = plantaTablestaca(t0, nEl);
    plan = r.pts; tipo = r.tipo;
    B = nEl * bEl;
  }

  /* El bloque se recorta a una profundidad representable; el resto de la hinca
     se señala con símbolo de rotura y su cota real en la acotación. */
  const Zvis = Math.min(Ztot, H + Math.max(1.5, 0.55 * H));
  const recortado = Zvis < Ztot - 0.05;
  const Yd = Math.min(3.0, Math.max(1.8, 0.30 * Zvis)), Yex = Yd;
  const xExt = Math.abs(EX[0]) * B + Math.abs(EY[0]) * (Yd + Yex);
  const yPlano = Math.abs(EX[1]) * B + Math.abs(EY[1]) * (Yd + Yex);
  const kz = Math.max(0.50, Math.min(1, (0.82 * xExt - yPlano) / Math.max(Zvis, 0.1)));
  const yT = hEl / 2, yI = -hEl / 2;

  const caras = [];
  const add = (pts, fill, orden, op = 1, stroke = 'rgba(0,0,0,.25)') =>
    caras.push({ pts, fill, orden, op, stroke,
                 prof: pts.reduce((a, p) => a + p[1], 0) / pts.length });

  /* --- 1 · superficie del terreno retenido --- */
  const L0 = estratos[0];
  add([[0, yT, 0], [B, yT, 0], [B, Yd, 0], [0, Yd, 0]],
      tono((L0.dr === 'coh' ? CC : CG)[0], 1.10), 0);

  /* --- 2 · cara de corte en x = 0: los estratos --- */
  let ac = 0;
  estratos.forEach((L, i) => {
    const z1 = -ac, z2 = -Math.min(ac + L.e, Zvis); ac += L.e;
    if (-z1 >= Zvis) return;
    const col = (L.dr === 'coh' ? CC : CG)[i % 5];
    add([[0, yT, z1], [0, Yd, z1], [0, Yd, z2], [0, yT, z2]], tono(col, 0.86), 1);
    if (z2 < -H) {
      const za = Math.min(z1, -H);
      add([[0, yI, za], [0, -Yex, za], [0, -Yex, z2], [0, yI, z2]], tono(col, 0.94), 4);
    }
  });

  /* --- 3 · fondo de la excavación --- */
  let acc = 0, Lf = estratos[0], j = 0;
  estratos.forEach((L, i) => { if (H >= acc && H < acc + L.e) { Lf = L; j = i; } acc += L.e; });
  add([[0, yI, -H], [B, yI, -H], [B, -Yex, -H], [0, -Yex, -H]],
      tono((Lf.dr === 'coh' ? CC : CG)[j % 5], 1.06), 3);

  /* --- 4 · el elemento hincado --- */
  if (esCarril) {
    /* Entre carriles NO se entiba: queda a la vista el propio terreno, que
       salva el vano por arqueo. Se dibuja con sus estratos y en sombra,
       porque está retranqueado respecto de los perfiles. */
    for (let k = 0; k < nEl; k++) {
      const x1 = k * sep + bEl, x2 = (k + 1) * sep;
      if (x2 <= x1) continue;
      let za = 0;
      estratos.forEach((L, i) => {
        const z1 = -za, z2 = -Math.min(za + L.e, H); za += L.e;
        if (-z1 >= H) return;
        const col = (L.dr === 'coh' ? CC : CG)[i % 5];
        add([[x1, yI, z1], [x2, yI, z1], [x2, yI, z2], [x1, yI, z2]],
            tono(col, 0.80), 6, 1, 'rgba(0,0,0,.22)');
      });
    }
    /* cada carril, como un prisma de b × h */
    for (let k = 0; k < nEl; k++) {
      const x1 = k * sep, x2 = x1 + bEl;
      /* parte hincada, en fantasma */
      add([[x1, yI, -H], [x2, yI, -H], [x2, yI, -Zvis], [x1, yI, -Zvis]],
          tono(ACERO, 0.95), 5, 0.30, 'none');
      add([[x2, yI, -H], [x2, yT, -H], [x2, yT, -Zvis], [x2, yI, -Zvis]],
          tono(ACERO, 0.72), 5, 0.30, 'none');
      /* parte vista */
      add([[x1, yI, 0], [x2, yI, 0], [x2, yI, -H], [x1, yI, -H]],
          tono(ACERO, 1.02), 7, 1, 'rgba(0,0,0,.35)');
      add([[x2, yI, 0], [x2, yT, 0], [x2, yT, -H], [x2, yI, -H]],
          tono(ACERO, 0.74), 7, 1, 'rgba(0,0,0,.35)');
      add([[x1, yI, 0], [x2, yI, 0], [x2, yT, 0], [x1, yT, 0]],
          tono(ACERO, 1.18), 8, 1, 'rgba(0,0,0,.35)');
    }
  } else {
    const seg = [];
    for (let k = 0; k < plan.length - 1; k++) {
      const [x1, y1] = plan[k], [x2, y2] = plan[k + 1];
      const dx = x2 - x1, dy = y2 - y1, ln = Math.hypot(dx, dy) || 1;
      seg.push({ x1, y1, x2, y2, ilum: 0.72 + 0.28 * Math.abs(dx / ln), prof: (y1 + y2) / 2 });
    }
    seg.sort((a, c) => c.prof - a.prof);
    seg.forEach(s => {
      add([[s.x1, s.y1, -H], [s.x2, s.y2, -H], [s.x2, s.y2, -Zvis], [s.x1, s.y1, -Zvis]],
          tono(ACERO, s.ilum), 5, 0.30, 'none');
      add([[s.x1, s.y1, 0], [s.x2, s.y2, 0], [s.x2, s.y2, -H], [s.x1, s.y1, -H]],
          tono(ACERO, s.ilum), 6, 1, 'rgba(0,0,0,.30)');
    });
  }

  /* ---------- proyección y encuadre ---------- */
  const W = 900, mg = 46, mgIzq = 150;
  const todos = [];
  caras.forEach(c => c.pts.forEach(p => todos.push(P3(p[0], p[1], p[2], kz))));
  const xs = todos.map(p => p[0]), ys = todos.map(p => p[1]);
  const x0 = Math.min(...xs), x1m = Math.max(...xs);
  const y0 = Math.min(...ys), y1m = Math.max(...ys);
  const HS = Math.round(Math.max(420, Math.min(620,
    (W - mgIzq - mg) * (y1m - y0) / (x1m - x0) + 2 * mg + 26)));
  const es = Math.min((W - mgIzq - mg) / (x1m - x0), (HS - 2 * mg - 26) / (y1m - y0));
  const pr = (x, y, z) => {
    const q = P3(x, y, z, kz);
    return [mgIzq + (q[0] - x0) * es, mg + 20 + (q[1] - y0) * es];
  };
  const poly = pts => pts.map(p => pr(...p).map(v => v.toFixed(1)).join(',')).join(' ');

  let s = `<svg viewBox="0 0 ${W} ${HS}" preserveAspectRatio="xMidYMid meet" role="img"`
        + ` aria-label="Perspectiva del elemento hincado y del terreno">`;

  caras.sort((a, c) => a.orden - c.orden || c.prof - a.prof).forEach(c => {
    s += `<polygon points="${poly(c.pts)}" fill="${c.fill}" fill-opacity="${c.op}"`
       + ` stroke="${c.stroke}" stroke-width="0.6"/>`;
  });

  /* --- 5 · coronación: la forma del perfil, resaltada --- */
  if (!esCarril) {
    const linea = plan.map(([u, v]) => pr(u, v, 0).map(q => q.toFixed(1)).join(',')).join(' ');
    s += `<polyline points="${linea}" fill="none" stroke="${tono(ACERO, 0.55)}"`
       + ` stroke-width="${Math.max(3, esp * es * 1.35)}" stroke-linejoin="round" stroke-linecap="round"/>`;
    s += `<polyline points="${linea}" fill="none" stroke="#9FB3BD"`
       + ` stroke-width="${Math.max(1.4, esp * es * 0.55)}" stroke-linejoin="round" stroke-linecap="round"/>`;
  }

  /* --- 6 · nivel freático en la cara de corte --- */
  if (inp.nfT < Ztot) {
    const a = pr(0, yT, -inp.nfT), c = pr(0, Yd, -inp.nfT);
    s += `<line x1="${a[0]}" y1="${a[1]}" x2="${c[0]}" y2="${c[1]}" stroke="#1F7A8C"`
       + ` stroke-width="1.6" stroke-dasharray="6 3"/>`;
    const mx = (a[0] + c[0]) / 2, my = (a[1] + c[1]) / 2;
    s += `<polygon points="${mx - 6},${my - 8} ${mx + 6},${my - 8} ${mx},${my}" fill="#1F7A8C"/>`;
  }

  /* --- 7 · codales --- */
  (R.apoyosProyecto || []).forEach(ap => {
    if (ap.tipo !== 'codal') return;
    [0.28, 0.72].forEach(fx => {
      const a = pr(B * fx, yI, -ap.z), c = pr(B * fx, -Yex * 0.85, -ap.z);
      s += `<line x1="${a[0]}" y1="${a[1]}" x2="${c[0]}" y2="${c[1]}" stroke="#B23A1E"`
         + ` stroke-width="5" stroke-linecap="round"/>`;
      s += `<circle cx="${a[0]}" cy="${a[1]}" r="3" fill="#8E2C15"/>`;
    });
    const et = pr(B * 0.72, -Yex * 0.85, -ap.z);
    s += `<text x="${et[0] + 6}" y="${et[1] + 4}" font-size="9.5" fill="#B23A1E">${f1(ap.R)} kN/m</text>`;
  });

  /* --- 8 · rótulos de los estratos --- */
  ac = 0;
  estratos.forEach(L => {
    const z1 = -ac, z2 = -Math.min(ac + L.e, Zvis); ac += L.e;
    if (-z1 >= Zvis) return;
    /* Los rótulos salen hacia la izquierda del bloque: dentro se montarían
       sobre el elemento hincado y no habría quien los leyera. */
    /* El rótulo va al margen izquierdo, fuera del bloque, con línea de guía:
       dentro se montaría sobre el elemento hincado y no habría quien lo leyera. */
    const p = pr(0, Yd, (z1 + z2) / 2);
    const xTxt = 10, xGuia = mgIzq - 14;
    s += `<line x1="${xGuia}" y1="${p[1]}" x2="${p[0].toFixed(1)}" y2="${p[1]}"`
       + ` stroke="#9aa39b" stroke-width=".7" stroke-dasharray="3 2"/>`;
    s += `<circle cx="${p[0].toFixed(1)}" cy="${p[1]}" r="2" fill="#9aa39b"/>`;
    s += `<text x="${xTxt}" y="${p[1] + 1}" font-size="10" fill="#3F3A2B">${esc(L.n)}</text>`;
    s += `<text x="${xTxt}" y="${p[1] + 12}" font-size="8.5" fill="#66716B">`
       + `${f1(-z1)}–${f1(-z2)} m · ${L.dr === 'coh' ? 'cu = ' + L.cu + ' kPa' : 'φ′ = ' + L.phi + '°'}</text>`;
  });

  /* --- 9 · cotas H y D --- */
  const cot = (za, zb, txt, col) => {
    const a = pr(B, yI, za), c = pr(B, yI, zb);
    return `<line x1="${a[0] + 14}" y1="${a[1]}" x2="${c[0] + 14}" y2="${c[1]}" stroke="${col}" stroke-width="1"/>`
      + `<line x1="${a[0] + 9}" y1="${a[1]}" x2="${a[0] + 19}" y2="${a[1]}" stroke="${col}"/>`
      + `<line x1="${c[0] + 9}" y1="${c[1]}" x2="${c[0] + 19}" y2="${c[1]}" stroke="${col}"/>`
      + `<text x="${a[0] + 23}" y="${(a[1] + c[1]) / 2 + 3}" font-size="10" fill="${col}">${txt}</text>`;
  };
  s += cot(0, -H, 'H = ' + f2(H) + ' m', '#16211E');
  s += cot(-H, -Zvis, 'D = ' + f2(D) + ' m' + (recortado ? ' (recortada)' : ''), '#B23A1E');

  if (recortado) {
    /* Símbolo de rotura dibujado ya en el plano de la pantalla: en coordenadas
       del modelo el diente de sierra se deformaba con la proyección. */
    const a = pr(0, yI, -Zvis), c = pr(B, yI, -Zvis);
    const n = 14;
    let zz = '';
    for (let k = 0; k <= n; k++) {
      const u = k / n;
      const x = a[0] + (c[0] - a[0]) * u, y = a[1] + (c[1] - a[1]) * u;
      zz += `${x.toFixed(1)},${(y + (k % 2 ? 6 : -2)).toFixed(1)} `;
    }
    s += `<polyline points="${zz}" fill="none" stroke="#8A7B5C" stroke-width="1.5"`
       + ` stroke-linejoin="round"/>`;
  }

  /* --- 10 · rótulos generales --- */
  const nombre = esCarril ? car.nom : (t0 ? t0.nom : 'PANTALLA');
  s += `<text x="${mg}" y="18" font-size="14" letter-spacing="1" font-weight="600" fill="#1E3A32">`
     + `${esc(nombre.toUpperCase())} · ${esc(tipo.toUpperCase())}</text>`;
  s += `<text x="${W - mg}" y="18" text-anchor="end" font-size="9.5" fill="#66716B">`
     + (esCarril
        ? `canto ${car.h} mm · patín ${car.b} mm · cada ${f2(sep)} m · ${nEl} carriles`
        : `ancho ${t0 ? t0.b : '—'} mm · canto ${t0 ? t0.h : '—'} mm · espesor ${t0 && t0.e ? t0.e : '—'} mm · ${nEl} tablestacas`)
     + `</text>`;
  s += `<text x="${mg}" y="${HS - 8}" font-size="9" fill="#66716B">`
     + `La parte hincada se representa en transparencia. Vista desde la excavación, por encima `
     + `de la coronación${kz < 0.985 ? ' · escala vertical ×' + f2(kz) : ''}.`
     + (esCarril ? ' Entre carriles no se entiba: el terreno salva el vano por arqueo.' : '')
     + `</text>`;

  return s + '</svg>';
}

function svgVacio(texto) {
  return `<svg viewBox="0 0 900 420" preserveAspectRatio="xMidYMid meet">`
       + `<text x="450" y="210" text-anchor="middle" font-size="13" fill="#8c98a6">${esc(texto)}</text></svg>`;
}
