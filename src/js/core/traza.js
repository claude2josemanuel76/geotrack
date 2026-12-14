/* ============================================================
   Trazabilidad normativa de cada comprobación (GT-20)
   ------------------------------------------------------------
   A cada línea de comprobación se le añade `traza`:
     estado   cumple · no cumple · no resuelto · no aplicable · no considerado
     ref      norma, edición y apartado (o «criterio de GeoTrack» si no hay)
     formula  la expresión que se comprueba
     comb     la combinación o fase, si la línea la lleva
     residuo  el de la iteración, en las comprobaciones iterativas
     entradas los valores de la línea (resultado y exigencia)
   La memoria imprime esta tabla para todas las líneas, también las no
   resueltas y las que no aplican.
   ============================================================ */
export const EDICIONES = {
  cte: 'CTE DB SE-C (2019)',
  ec7: 'UNE-EN 1997-1:2016 (EN 1997-1:2004+A1:2013)',
  ec2: 'UNE-EN 1992-1-1:2013 (EN 1992-1-1:2004)',
  ec3: 'UNE-EN 1993-1-1 / UNE-EN 1993-5:2008',
  ce: 'Código Estructural (RD 470/2021)',
  en206: 'EN 206:2013',
};

/* [patrón del nombre de la comprobación, apartado, fórmula] por módulo; el primero que casa */
const REGLAS = [
  /* GT2-38: las propias, antes de las genéricas que también casarían (Kranz y el arrancamiento con
     «tirante»; el anclaje de una armadura con «Armadura» o con «anclaje» de los tirantes) */
  [/bloque de Kranz/i, 'Guía para el diseño y la ejecución de anclajes al terreno en obras de carretera (Ministerio de Fomento, 2001) · método de Kranz',
    'FS = A posible / A ≥ 1,3 (provisional) · 1,5 (permanente); bloque hasta el centro del bulbo'],
  [/Arrancamiento del tirante/i, 'Guía de anclajes del Ministerio de Fomento (2001) · UNE-EN 1537 · ' + EDICIONES.ec2 + ', 8.10.2.3 (adherencia)',
    'Pd = F·PN ≤ mín(Ra,d bulbo = π·D·L·τ/FR, R tendón = A·mín(fpk/1,30, fp0,1k/1,15), R adherencia)'],
  [/^Anclaje\b/i, EDICIONES.ec2 + ', 8.4 y 8.7', 'lb,disp ≥ lb,nec (lb,rqd con α de la patilla)'],
  [/Vuelco/i, EDICIONES.cte + ', 4.2.2 y tabla 2.1', 'FS = ΣM estabilizadores / ΣM volcadores'],
  [/Deslizamiento/i, EDICIONES.cte + ', 4.2.2 (δ = ¾·φ′)', 'FS = (N·tan δ + a·B*) / H'],
  [/Hundimiento/i, EDICIONES.cte + ', 4.3 y anejo F (Brinch-Hansen)', 'FS = qh / σ con B* = B − 2e'],
  [/Excentricidad|núcleo central/i, EDICIONES.cte + ', 4.3.1.3', 'e = M / N ≤ B/n'],
  [/Estabilidad global/i, EDICIONES.cte + ', 4.2.2 · Bishop simplificado (o enfoque de EN 1997-1, 11)', 'FS = Σ[(c·b + (W − u·b)·tan φ)/mα] / Σ W·sen α'],
  [/Sifonamiento/i, EDICIONES.cte + ', 6.3.2.2 · EN 1997-1, 10.3 (HYD)', 'FS = γ′·D / (γw·h_a)'],
  [/Subpresión/i, EDICIONES.cte + ', 7.4.3 · EN 1997-1, 10.2 (UPL)', '0,9·G ≥ U'],
  [/levantamiento del fondo|Fondo de la excavación|Fondo/i, EDICIONES.cte + ', 6.3.2.2.2 (6.14)', 'FS = Nc·cu / σv'],
  [/Equilibrio de la pantalla|empotramiento/i, EDICIONES.cte + ', 6.3.2.1 y tabla 2.1', 'Empuje pasivo / γR ≥ acciones'],
  [/Equilibrio vertical/i, EDICIONES.cte + ', 6.3.2.2.3', 'FS = R vertical / V'],
  [/Desplazamiento|Representatividad/i, EDICIONES.cte + ', 2.4.3.1 (aptitud al servicio)', 'δ ≤ límite de proyecto'],
  [/Winkler/i, 'Criterio de GeoTrack: convergencia del terreno elastoplástico', '|Δ| / |x| ≤ tolerancia'],
  [/Contacto con el terreno/i, 'Criterio de GeoTrack: convergencia y equilibrio del contacto', '|R − P| / P ≤ 1 %'],
  [/Asiento/i, EDICIONES.cte + ', 2.4.3 y 5.2.8', 's ≤ s admisible'],
  [/Distorsión angular/i, EDICIONES.cte + ', tabla 2.2', '|s1 − s2| / L ≤ 1/n'],
  [/Giro/i, 'Límite del proyecto (no lo fija el CTE)', '|s borde − s borde opuesto| / B ≤ 1/n'],
  [/Durabilidad/i, EDICIONES.ec2 + ', 4.4 · ' + EDICIONES.en206 + ', anejo F', 'c ≥ cnom; fck ≥ fck,mín'],
  [/Fisuración/i, EDICIONES.ce + ', 49.2.4 · ' + EDICIONES.ec2 + ', 7.3', 'wk ≤ wmáx'],
  [/Punzonamiento|Compresión en la cara/i, EDICIONES.ec2 + ', 6.4', 'vEd ≤ vRd,c (vRd,máx)'],
  [/Cortante (de la tablestaca|del carril|del perfil|de la viga)/i, 'UNE-EN 1993-5:2008, 5.2.2 · UNE-EN 1993-1-1, 6.2.6 y 6.2.8 · UNE-EN 1993-1-3, 6.1.5', 'VEd ≤ Vb,Rd; si VEd > 0,5·Vb,Rd, MEd ≤ Mv,Rd con el alma a (1 − ρ)·fy'],
  [/Cortante/i, EDICIONES.ec2 + ', 6.2', 'VEd ≤ VRd'],
  [/Armadura|Flexión/i, EDICIONES.ec2 + ', 6.1 y 9 (cuantías)', 'MEd ≤ MRd; As ≥ As,mín'],
  [/Anclaje|Solape/i, EDICIONES.ec2 + ', 8.4 y 8.7', 'lb,disp ≥ lb,nec'],
  [/Tirante|Bulbo|anclaje/i, 'UNE-EN 1537 · Guía de anclajes del Ministerio de Fomento (2001)', 'Pd ≤ mín(R tendón, R adherencia, R arrancamiento)'],
  [/Codal|Celosía|Viga de atado|Atado|perfil|Tablestaca|Carril|Acero/i, EDICIONES.ec3, 'NEd/NRd + MEd/MRd ≤ 1 (y pandeo)'],
  [/Hinca|hincabilidad/i, 'Criterio de GeoTrack: hincabilidad por N SPT', 'R estimada frente a energía del equipo'],
  [/Flotación/i, EDICIONES.cte + ', 7.4.3 (UPL)', '0,9·G ≥ U'],
  [/Despegue/i, 'Criterio de GeoTrack', 'área despegada ≤ límite'],
];

const tieneNorma = s => /CTE|EN \d|UNE|EHE|Código Estructural|EN\s?1997|EN\s?1992|EN\s?1993|tabla|anejo/i.test(s || '');

export function estadoDe(l) {
  if (l.off) return 'no considerado';
  if (l.noResuelto) return 'no resuelto';
  if (/^No procede|no aplica/i.test(String(l.v || ''))) return 'no aplicable';
  return l.ok ? 'cumple' : 'no cumple';
}

/** Añade `traza` a cada línea (sin cambiar nada más) y devuelve la misma lista. */
/* VI04 (Auditoría VI): el deslizamiento según el módulo. En los muros, el apartado de muros con el
   δ que usa el cálculo (antes se citaba δ = ¾·φ′ de las cimentaciones directas, que no es el
   que se aplica); en zapatas y losas, la interfaz de la cimentación directa. */
const f2t = x => (Math.round(x * 100) / 100).toFixed(2).replace('.', ',');
function reglaDeslizamiento(o) {
  if (o.modulo === 'muro') return [/Deslizamiento/i, EDICIONES.cte + ', 6.3.3.2.3',
    'FS = (N·tan δ + c*·B* + resistencia del frente) / H, con δ = ' + (o.deltaBase > 0 ? f2t(o.deltaBase) : 'k') + '·φ′ (dato del proyecto)'];
  if (o.modulo === 'zapata' || o.modulo === 'losa') return [/Deslizamiento/i, EDICIONES.cte + ', 4.2.3.1 (4)',
    'FS = (N·tan δ + a·B*) / H, con δ = ¾·φ′ y a = 0 con drenaje; cu·B* sin drenaje'];
  return null;
}

export function trazar(lineas, o = {}) {
  const rDesliz = reglaDeslizamiento(o);
  for (const l of lineas || []) {
    const regla = (rDesliz && rDesliz[0].test(l.c || '') ? rDesliz : null) || REGLAS.find(([re]) => re.test(l.c || ''));
    const ref = tieneNorma(l.n) ? String(l.n).split(' · ')[0] : (regla ? regla[1] : (o.ref || 'Criterio de GeoTrack'));
    l.traza = {
      estado: estadoDe(l),
      ref: o.edicion && !ref.includes(o.edicion) && /EN 1997/.test(o.edicion) ? ref + ' · ' + o.edicion : ref,
      formula: regla ? regla[2] : '—',
      comb: l.comb || l.fase || (l.els ? 'servicio (casi permanente)' : (o.comb || 'última (ELU)')),
      residuo: l.residuo != null ? l.residuo : null,
      entradas: { resultado: l.v != null ? String(l.v) : '', exigido: l.e != null ? String(l.e) : '' },
    };
  }
  return lineas;
}

/* GT2-41: el mismo escape que ui/informe.js, con las comillas: el nombre va también en un atributo */
const esc = s => String(s == null ? '' : s)
  .replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
/** La tabla de la memoria: una fila por comprobación, con su estado y su referencia. */
export function tablaTrazabilidad(lineas, o = {}) {
  const L = trazar(lineas, o);
  return `<h2>Trazabilidad de las comprobaciones</h2>`
    + `<p class="ayuda">Todas las comprobaciones del cálculo, también las no resueltas, las que no aplican y las no consideradas. `
    + `Estado, combinación, fórmula y referencia normativa (edición y apartado).</p>`
    + `<table class="tabla traza"><thead><tr><th>Comprobación</th><th>Resultado</th><th>Exigido</th><th>Estado</th>`
    + `<th>Combinación</th><th>Fórmula</th><th>Referencia</th></tr></thead><tbody>`
    + L.map(l => `<tr class="traza-${l.traza.estado.replace(/ /g, '-')}" data-c="${esc(l.c)}"><td>${esc(l.c)}</td><td>${esc(l.traza.entradas.resultado)}`
      + (l.traza.residuo != null ? ` · residuo ${esc(Number(l.traza.residuo).toExponential(1))}` : '')
      + `</td><td>${esc(l.traza.entradas.exigido)}</td><td>${esc(l.traza.estado)}</td><td>${esc(l.traza.comb)}</td>`
      + `<td>${esc(l.traza.formula)}</td><td>${esc(l.traza.ref)}</td></tr>`).join('')
    + `</tbody></table>`;
}
