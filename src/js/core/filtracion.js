/* ============================================================
   Filtración bajo la pantalla (GT-13)
   ------------------------------------------------------------
   El agua baja por el trasdós, rodea la punta y sube por el fondo de la
   excavación. Lo que se calcula y con qué hipótesis:

   1 · Medio homogéneo en permeabilidad (todas las capas del recorrido del
       mismo orden, kmáx/kmín ≤ 10): prisma de Terzaghi de D × D/2 junto a
       la pantalla, con la carga en exceso en la punta la mitad del
       desnivel, h_a = Δh/2 (pantalla aislada en medio indefinido).
           FS = γ′·D / (γw·h_a) = 2·D·γ′ / (γw·Δh)
   2 · Terreno estratificado: además, recorrido unidimensional en serie,
       bajando por el trasdós desde el nivel freático hasta la punta y
       subiendo por delante hasta el fondo; la carga se pierde en cada
       capa en proporción a e/k. Da la carga en exceso en la punta y, con
       ella, el mismo prisma. Se toma el peor de los dos: el modelo 1D no
       es una red de flujo y no se usa para rebajar el de Terzaghi.
   3 · Subpresión (levantamiento, UPL): una capa poco permeable en el
       fondo, con otra permeable debajo, recibe por abajo la presión del
       agua del trasdós (sin pérdida de carga, del lado de la seguridad) y
       la tiene que equilibrar su peso: 0,9·G ≥ U (como CTE DB SE-C 7.4.3).
   4 · Recinto cerrado (foso): se calcula igual que la pantalla aislada,
       con el modelo plano. R28 (decisión del redactor, 2026-12-10): en el
       foso estrecho (lado menor < 2·D) NO se aplica la cota h_a ≤ Δh de
       R15, que partía el FS por la mitad y llegaba a duplicar la hinca.
       La confluencia de los flujos de las paredes opuestas no se recoge:
       se dice en las hipótesis.
   La permeabilidad: la del estrato si se da (k, m/s); si no, 1e-5 en
   granulares y 1e-9 en cohesivos.
   ============================================================ */
const GW = 9.81;                 // el mismo que calculo.js

const K_DEF = { gran: 1e-5, coh: 1e-9 };
export const kDe = s => (Number.isFinite(+s.k) && +s.k > 0 ? +s.k : K_DEF[s.dr] || 1e-5);
export const FS_UPL = 1 / 0.9;

/** Capas atravesadas entre z1 y z2 (profundidades desde la coronación), con su espesor. */
function tramos(estratos, z1, z2) {
  const out = [];
  let a = 0;
  for (const s of estratos) {
    const b = a + (+s.e || 0);
    const i1 = Math.max(a, z1), i2 = Math.min(b, z2);
    if (i2 > i1 + 1e-9) out.push({ s, e: i2 - i1, z1: i1, z2: i2 });
    a = b;
  }
  if (z2 > a + 1e-9 && estratos.length) out.push({ s: estratos[estratos.length - 1], e: z2 - Math.max(a, z1), z1: Math.max(a, z1), z2 });
  return out;
}

/**
 * @param {object} inp  {H, nfT, nfI}
 * @param {object[]} estratos  los de cálculo
 * @param {number} D  hinca bajo el fondo
 * @param {object} [o]  {foso: {B, L}} si es un recinto cerrado
 */
export function filtracion(inp, estratos, D, o = {}) {
  const H = inp.H, Lw = H + D;
  const zT = Math.min(inp.nfT, Lw), zI = Math.min(H + inp.nfI, Lw);
  const dh = Math.max(0, zI - zT);
  const hipotesis = [];
  if (!(dh > 0.01)) return { dh, FSsif: null, metodo: 'sin desnivel', hipotesis, alcance: true };

  const lado = o.foso ? Math.min(+o.foso.B || 0, +o.foso.L || 0) : Infinity;
  const estrecho = lado < 2 * D;

  /* peso sumergido medio de la columna D bajo el fondo */
  const abajo = tramos(estratos, H, Lw);
  const gSum = abajo.reduce((s, t) => s + (t.s.gs - GW) * t.e, 0) / Math.max(D, 1e-9);

  /* 1 · Terzaghi, medio homogéneo */
  const FSter = (2 * D * gSum) / (GW * dh);

  /* 2 · recorrido 1D en serie */
  const arriba = tramos(estratos, Math.max(zT, 0), Lw);
  const rUp = arriba.reduce((s, t) => s + t.e / kDe(t.s), 0);
  const rDown = abajo.reduce((s, t) => s + t.e / kDe(t.s), 0);
  const ks = [...arriba, ...abajo].map(t => kDe(t.s));
  const contraste = Math.max(...ks) / Math.min(...ks);
  const homogeneo = contraste <= 10;
  const hToe = dh * rDown / Math.max(rUp + rDown, 1e-30);
  const FS1d = hToe > 1e-9 ? (D * gSum) / (GW * hToe) : Infinity;
  /* gradiente de salida medio en la columna de delante */
  const iSal = hToe / Math.max(D, 1e-9);

  let FSsif, metodo;
  if (homogeneo) {
    FSsif = FSter; metodo = 'Terzaghi, medio homogéneo';
    hipotesis.push('Permeabilidad del mismo orden en todo el recorrido (kmáx/kmín ≤ 10)', 'Pantalla aislada en medio indefinido: h_a = Δh/2 en la punta');
  } else {
    FSsif = Math.min(FSter, FS1d); metodo = FS1d < FSter ? 'recorrido 1D en serie, terreno estratificado' : 'Terzaghi (más desfavorable que el recorrido 1D)';
    hipotesis.push('Terreno estratificado: pérdida de carga en serie por capas, en proporción a e/k', 'Se toma el peor del recorrido 1D y de Terzaghi');
  }

  /* 3 · subpresión: capa poco permeable en el fondo con otra permeable debajo */
  let upl = null;
  {
    const capas = tramos(estratos, H, H + Math.max(2 * D, 0.7 * H, 2) + 20);
    let zTope = H, G = Math.max(0, -inp.nfI) * GW;               // agua sobre el fondo, si la hay
    for (let i = 0; i < capas.length - 1; i++) {
      const t = capas[i];
      G += t.s.gs * t.e; zTope = t.z2;
      const debajo = capas[i + 1];
      if (kDe(t.s) * 100 <= kDe(debajo.s)) {
        /* GT4-04 (Auditoría VI): con el nivel del trasdós por encima de la coronación (nfT < 0)
           la carga de agua cuenta desde ese nivel; antes se recortaba a la coronación */
        const U = GW * Math.max(0, t.z2 - inp.nfT);
        if (U > 0) {
          const FS = G / U;
          if (!upl || FS < upl.FS) upl = { FS, z: t.z2, G, U, capa: t.s.n };
        }
      }
    }
    if (upl) hipotesis.push('Subpresión bajo ' + upl.capa + ' con la carga del trasdós sin pérdida (lado de la seguridad)');
  }
  if (o.foso && estrecho) hipotesis.push(`Foso con el lado menor (${lado.toFixed(2).replace('.', ',')} m) menor que 2·D: modelo plano, la confluencia de los flujos de las paredes opuestas no se recoge`);
  else if (o.foso) hipotesis.push('Modelo plano: la concentración del flujo en las esquinas del foso no se recoge');
  return { dh, FSsif, FSter, FS1d, hToe, iSal, gSum, homogeneo, contraste, estrecho, metodo, hipotesis, upl, alcance: true };
}
