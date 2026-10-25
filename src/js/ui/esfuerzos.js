/* ============================================================
   HINCA Suite · Leyes de esfuerzos y deformada
   ------------------------------------------------------------
   Cinco paneles compartiendo escala de profundidad, al modo de
   las salidas de GEO5:

     Geometría   columna de estratos, excavación y apoyos
     Presión     presión neta del modelo sobre la estructura
     Momento     ley M(z) rayada, con su máximo acotado
     Corte       ley Q(z), derivada de la de momentos
     Deformación corrimientos del modelo de Winkler en servicio

   El momento es el de cálculo y la deformada la de servicio, que
   es como los produce el motor: no son la misma hipótesis y por
   eso van rotulados por separado.
   ============================================================ */
import { CAPAS, ARISTA, tramaSuelo } from './formas.js';

const f1 = x => (isFinite(x) ? x.toFixed(1).replace('.', ',') : '—');
const f2 = x => (isFinite(x) ? x.toFixed(2).replace('.', ',') : '—');
const esc = s => String(s === null || s === undefined ? '' : s)
  .replace(/[&<>"]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));

const ALTO = 470, ARRIBA = 54, ABAJO = 40;

/** Deriva el cortante de la ley de momentos: Q = dM/dz. */
function cortante(zs, Ms) {
  const n = zs.length, Q = new Array(n).fill(0);
  for (let i = 0; i < n; i++) {
    const a = Math.max(0, i - 1), b = Math.min(n - 1, i + 1);
    const dz = zs[b] - zs[a];
    Q[i] = Math.abs(dz) > 1e-9 ? (Ms[b] - Ms[a]) / dz : 0;
  }
  return Q;
}

/** Las leyes que se dibujan, para la tabla de la nota de cálculo (en carriles, por elemento). */
export function leyesEsfuerzos(R) {
  if (!R || !R.gob) return null;
  const esCarril = R.elemento === 'carril' && R.mejorCarril;
  const E = esCarril ? (R.mejorCarril.E || null) : R.gob.tab.E;
  if (!E || !E.zs || !E.zs.length) return null;
  const Ms = E.Ms.map(m => m * (esCarril ? R.mejorCarril.s : 1));
  return { zs: E.zs, Ms, Qs: cortante(E.zs, Ms), porElemento: !!esCarril };
}

export function vistaEsfuerzos(R) {
  if (!R || !R.gob) return aviso('Calcula para ver las leyes de esfuerzos.');

  const esCarril = R.elemento === 'carril' && R.mejorCarril;
  const E = esCarril ? (R.mejorCarril.E || null) : R.gob.tab.E;
  if (!E || !E.zs || !E.zs.length) return aviso('Este caso no ha producido leyes de esfuerzos.');

  const desp = R.despElem || R.desp;
  const H = R.inp.H, D = R.D != null ? R.D : R.gob.tab.D, L = H + D;

  /* Por metro de muro en tablestaca; por carril en carriles. */
  const kM = esCarril ? R.mejorCarril.s : 1;
  const uM = esCarril ? 'kN·m' : 'kN·m/m';
  const uQ = esCarril ? 'kN' : 'kN/m';

  const zs = E.zs, Ms = E.Ms.map(m => m * kM);
  const Qs = cortante(zs, Ms);

  const TR = R.estratos.map((s, i) => tramaSuelo(i, s.dr, 'est'));
  const defs = '<defs>' + TR.map(t => t.def).join('')
    + '<pattern id="rayaM" width="6" height="6" patternUnits="userSpaceOnUse" patternTransform="rotate(45)">'
    + '<line x1="0" y1="0" x2="0" y2="6" stroke="#8da2c0" stroke-width="1"/></pattern>'
    + '<pattern id="rayaQ" width="6" height="6" patternUnits="userSpaceOnUse" patternTransform="rotate(-45)">'
    + '<line x1="0" y1="0" x2="0" y2="6" stroke="#b49a7a" stroke-width="1"/></pattern>'
    + '<pattern id="rayaP" width="5" height="5" patternUnits="userSpaceOnUse">'
    + '<line x1="0" y1="2.5" x2="5" y2="2.5" stroke="#b79ac8" stroke-width="1"/></pattern>'
    + '</defs>';

  const yz = z => ARRIBA + (z / Math.max(L, 1e-6)) * (ALTO - ARRIBA - ABAJO);

  /* la presión neta del modelo (empuje menos resistencia del terreno), en kPa */
  const paneles = [
    { ancho: 250, dibuja: x => panelGeometria(x, R, yz, L, H, TR) },
    ...(Array.isArray(E.ps) && E.ps.length === zs.length
      ? [{ ancho: 180, dibuja: x => panelLey(x, 'Presión', zs, E.ps, yz, '#7a4a8c', 'url(#rayaP)', 'kPa') }] : []),
    { ancho: 200, dibuja: x => panelLey(x, 'Momento', zs, Ms, yz, '#2f5f96', 'url(#rayaM)', uM) },
    { ancho: 200, dibuja: x => panelLey(x, 'Corte', zs, Qs, yz, '#8a6a3c', 'url(#rayaQ)', uQ) },
    { ancho: 190, dibuja: x => panelDeformada(x, desp, yz, L) },
  ];
  const W = paneles.reduce((a, p) => a + p.ancho, 0) + 20;

  let s = `<svg viewBox="0 0 ${W} ${ALTO}" preserveAspectRatio="xMidYMid meet" role="img"`
        + ` aria-label="Leyes de esfuerzos y deformada">${defs}`
        + `<rect x="0" y="0" width="${W}" height="${ALTO}" fill="#ffffff"/>`;
  let x = 10;
  paneles.forEach(p => { s += p.dibuja({ x0: x, ancho: p.ancho }); x += p.ancho; });
  return `<div class="esfuerzos">${s}</svg></div>`;
}

/* ============================================================
   Panel 1 · geometría, estratos y apoyos
   ============================================================ */
function panelGeometria(P, R, yz, L, H, TR) {
  const { x0, ancho } = P;
  const xCol = x0 + 108, wCol = 56;                 // columna de terreno
  const xMuro = x0 + 86;                            // eje de la estructura
  let s = titulo(x0 + ancho / 2, 'Geometría de la estructura',
                 'Longitud de estructura = ' + f2(L) + ' m');

  /* estratos */
  let ac = 0;
  R.estratos.forEach((Lx, i) => {
    const z1 = ac, z2 = Math.min(ac + (+Lx.e || 0), L); ac += (+Lx.e || 0);
    if (z1 >= L) return;
    const y1 = yz(z1), y2 = yz(z2);
    s += `<rect x="${xCol}" y="${y1.toFixed(1)}" width="${wCol}" height="${(y2 - y1).toFixed(1)}"`
       + ` fill="url(#${TR[Math.min(i, TR.length - 1)].id})" stroke="${ARISTA}" stroke-width=".6"/>`;
    if (y2 - y1 > 14) {
      s += `<text x="${xCol + wCol + 6}" y="${((y1 + y2) / 2 + 3).toFixed(1)}" font-size="8.5"`
         + ` fill="#5d6a7a">${esc(Lx.n)}</text>`;
    }
  });

  /* estructura */
  const yTop = yz(0), yFondo = yz(H), yPunta = yz(L);
  s += `<line x1="${xMuro}" y1="${yTop}" x2="${xMuro}" y2="${yPunta}" stroke="#6b2d6b"`
     + ` stroke-width="3.5" stroke-linecap="butt"/>`;
  /* coronación y fondo de excavación */
  s += `<line x1="${xMuro - 34}" y1="${yTop}" x2="${xMuro}" y2="${yTop}" stroke="#7a2020" stroke-width="2.5"/>`;
  s += `<line x1="${xMuro - 34}" y1="${yFondo}" x2="${xMuro}" y2="${yFondo}" stroke="#7a2020" stroke-width="2.5"/>`;
  s += `<line x1="${xMuro}" y1="${yFondo}" x2="${xCol}" y2="${yFondo}" stroke="#a04ba0"`
     + ` stroke-width="1" stroke-dasharray="4 3"/>`;

  /* Apoyos con su reacción y su movimiento. El símbolo no es el mismo para
     los dos: un codal cruza la excavación y va horizontal; un tirante se
     ancla en el terreno retenido y baja hacia el trasdós. */
  (R.apoyosProyecto || []).forEach(a => {
    const y = yz(+a.z);
    const esTirante = a.tipo === 'anclaje';
    const col = esTirante ? '#9c3d2e' : '#1f6f4a';
    if (esTirante) {
      s += `<line x1="${xMuro}" y1="${y.toFixed(1)}" x2="${(xMuro + 54).toFixed(1)}"`
         + ` y2="${(y + 26).toFixed(1)}" stroke="${col}" stroke-width="1.6"/>`;
      s += `<line x1="${(xMuro + 44).toFixed(1)}" y1="${(y + 16).toFixed(1)}"`
         + ` x2="${(xMuro + 54).toFixed(1)}" y2="${(y + 30).toFixed(1)}"`
         + ` stroke="${col}" stroke-width="3.4"/>`;
    } else {
      s += `<line x1="${xMuro}" y1="${y.toFixed(1)}" x2="${(xMuro - 46).toFixed(1)}"`
         + ` y2="${y.toFixed(1)}" stroke="${col}" stroke-width="2.2"/>`;
      s += `<line x1="${(xMuro - 46).toFixed(1)}" y1="${(y - 7).toFixed(1)}"`
         + ` x2="${(xMuro - 46).toFixed(1)}" y2="${(y + 7).toFixed(1)}"`
         + ` stroke="${col}" stroke-width="2.2"/>`;
    }
    s += `<polygon points="${xMuro},${y.toFixed(1)} ${(xMuro - 7).toFixed(1)},${(y - 5).toFixed(1)} `
       + `${(xMuro - 7).toFixed(1)},${(y + 5).toFixed(1)}" fill="${col}"/>`;
    const mov = movimientoEn(R, +a.z);
    s += `<text x="${(xMuro + 5).toFixed(1)}" y="${(y - 3).toFixed(1)}" font-size="8.5" fill="#1d2733">`
       + `${f1(a.R)} kN/m</text>`;
    if (mov !== null) {
      /* junto a la reacción y no a la izquierda: ahí chocaba con el eje de cotas */
      s += `<text x="${(xMuro + 5).toFixed(1)}" y="${(y + 8).toFixed(1)}" font-size="8"`
         + ` fill="#5d6a7a">${f1(mov)} mm</text>`;
    }
  });

  s += ejeProfundidad(x0 + 16, yz, L);
  return s;
}

function movimientoEn(R, z) {
  const d = R.despElem || R.desp;
  if (!d || !d.z || !d.v) return null;
  let mejor = null, dif = Infinity;
  d.z.forEach((zz, i) => {
    const e = Math.abs(zz - z);
    if (e < dif) { dif = e; mejor = d.v[i]; }
  });
  return dif < 0.35 ? mejor : null;
}

/* ============================================================
   Panel 2 y 3 · leyes de esfuerzos
   ============================================================ */
function panelLey(P, nombre, zs, vals, yz, color, trama, unidad) {
  const { x0, ancho } = P;
  const xEje = x0 + ancho / 2;
  const semi = ancho / 2 - 42;
  let max = 0;
  vals.forEach(v => { if (Math.abs(v) > Math.abs(max)) max = v; });
  const esc1 = Math.abs(max) > 1e-9 ? semi / Math.abs(max) : 0;

  let s = titulo(xEje, nombre, 'Máx. = ' + f1(Math.abs(max)) + ' ' + unidad);

  /* área rayada entre la ley y el eje */
  const pts = zs.map((z, i) => `${(xEje + vals[i] * esc1).toFixed(1)},${yz(z).toFixed(1)}`);
  const cierre = `${xEje},${yz(zs[zs.length - 1]).toFixed(1)} ${xEje},${yz(zs[0]).toFixed(1)}`;
  s += `<polygon points="${pts.join(' ')} ${cierre}" fill="${trama}" stroke="none"/>`;
  s += `<polyline points="${pts.join(' ')}" fill="none" stroke="${color}" stroke-width="1.4"/>`;

  /* eje y extremos acotados */
  s += `<line x1="${xEje}" y1="${yz(0)}" x2="${xEje}" y2="${yz(zs[zs.length - 1])}"`
     + ` stroke="#3b4a57" stroke-width="1"/>`;

  const iMax = vals.reduce((b, v, i) => (Math.abs(v) > Math.abs(vals[b]) ? i : b), 0);
  const xm = xEje + vals[iMax] * esc1, ym = yz(zs[iMax]);
  s += `<circle cx="${xm.toFixed(1)}" cy="${ym.toFixed(1)}" r="2.4" fill="${color}"/>`;
  s += `<text x="${(xm + (vals[iMax] >= 0 ? 6 : -6)).toFixed(1)}" y="${(ym - 4).toFixed(1)}"`
     + ` text-anchor="${vals[iMax] >= 0 ? 'start' : 'end'}" font-size="9" font-weight="600"`
     + ` fill="${color}">${f1(vals[iMax])}</text>`;

  /* escala horizontal al pie */
  const yPie = ALTO - ABAJO + 14;
  s += `<line x1="${(xEje - semi).toFixed(1)}" y1="${yPie}" x2="${(xEje + semi).toFixed(1)}"`
     + ` y2="${yPie}" stroke="#9aa6b4" stroke-width=".8"/>`;
  s += `<text x="${(xEje - semi).toFixed(1)}" y="${yPie + 11}" font-size="8" fill="#8c98a6">`
     + `${f1(-Math.abs(max))}</text>`;
  s += `<text x="${(xEje + semi).toFixed(1)}" y="${yPie + 11}" text-anchor="end" font-size="8"`
     + ` fill="#8c98a6">${f1(Math.abs(max))} ${esc(unidad)}</text>`;
  return s;
}

/* ============================================================
   Panel 4 · deformada
   ============================================================ */
function panelDeformada(P, desp, yz, L) {
  const { x0, ancho } = P;
  const xEje = x0 + ancho / 2;
  if (!desp || !desp.z || !desp.v) {
    return titulo(xEje, 'Deformación', 'no disponible');
  }
  const semi = ancho / 2 - 40;
  let max = 0;
  desp.v.forEach(v => { if (Math.abs(v) > Math.abs(max)) max = v; });
  const e = Math.abs(max) > 1e-9 ? semi / Math.abs(max) : 0;

  let s = titulo(xEje, 'Deformación', 'Máx. = ' + f1(Math.abs(max)) + ' mm');
  s += `<line x1="${xEje}" y1="${yz(0)}" x2="${xEje}" y2="${yz(L)}" stroke="#9aa6b4"`
     + ` stroke-width="1" stroke-dasharray="4 3"/>`;
  const pts = desp.z.map((z, i) => `${(xEje + desp.v[i] * e).toFixed(1)},${yz(z).toFixed(1)}`);
  s += `<polyline points="${pts.join(' ')}" fill="none" stroke="#1f6f4a" stroke-width="2"/>`;

  const iMax = desp.v.reduce((b, v, i) => (Math.abs(v) > Math.abs(desp.v[b]) ? i : b), 0);
  const xm = xEje + desp.v[iMax] * e, ym = yz(desp.z[iMax]);
  /* el rótulo hacia fuera, salvo si se saldría del panel */
  const fuera = desp.v[iMax] >= 0 ? xm + 58 <= x0 + ancho : xm - 58 >= x0;
  const haciaDcha = (desp.v[iMax] >= 0) === fuera;
  s += `<circle cx="${xm.toFixed(1)}" cy="${ym.toFixed(1)}" r="2.4" fill="#1f6f4a"/>`;
  s += `<text x="${(xm + (haciaDcha ? 6 : -6)).toFixed(1)}" y="${(ym + (fuera ? -4 : 12)).toFixed(1)}"`
     + ` text-anchor="${haciaDcha ? 'start' : 'end'}" font-size="9" font-weight="600"`
     + ` fill="#1f6f4a">${f1(desp.v[iMax])} mm</text>`;

  if (desp.fiable === false) {
    s += `<text x="${xEje}" y="${ALTO - ABAJO + 26}" text-anchor="middle" font-size="8.5"`
       + ` fill="#8a6100">modelo poco representativo</text>`;
  }
  return s;
}

/* ============================================================ */
function titulo(x, t, sub) {
  let s = `<text x="${x}" y="20" text-anchor="middle" font-size="11.5" font-weight="700"`
        + ` fill="#1d2733" text-decoration="underline">${esc(t)}</text>`;
  if (sub) s += `<text x="${x}" y="34" text-anchor="middle" font-size="9" fill="#1f6f4a">`
              + `${esc(sub)}</text>`;
  return s;
}

function ejeProfundidad(x, yz, L) {
  let s = `<line x1="${x}" y1="${yz(0)}" x2="${x}" y2="${yz(L)}" stroke="#9aa6b4" stroke-width=".8"/>`;
  const paso = L <= 6 ? 1 : L <= 14 ? 2 : 5;
  for (let z = 0; z <= L + 1e-9; z += paso) {
    const y = yz(Math.min(z, L));
    s += `<line x1="${x - 3}" y1="${y.toFixed(1)}" x2="${x + 3}" y2="${y.toFixed(1)}"`
       + ` stroke="#9aa6b4" stroke-width=".8"/>`;
    s += `<text x="${x - 6}" y="${(y + 3).toFixed(1)}" text-anchor="end" font-size="8"`
       + ` fill="#8c98a6">${f1(z)}</text>`;
  }
  s += `<text x="${x - 6}" y="${(yz(L) + 16).toFixed(1)}" text-anchor="end" font-size="8"`
     + ` fill="#8c98a6">[m]</text>`;
  return s;
}

function aviso(texto) {
  return `<div class="esfuerzos"><p class="ayuda perfil-aviso">${esc(texto)}</p></div>`;
}
