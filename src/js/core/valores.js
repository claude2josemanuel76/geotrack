/* ============================================================
   Lectura de valores numéricos con registro (GT-17)
   ------------------------------------------------------------
   Un dato numérico puede estar:
     · presente y válido   → se usa tal cual (el cero, si el campo lo admite);
     · ausente (undefined) → se toma el valor por defecto AUTORIZADO del
       modelo y queda anotado como «por defecto»;
     · inválido (null, '', texto, NaN, ∞, fuera de rango, cero donde no
       vale) → también se sustituye para poder calcular, pero queda anotado
       como «sustituido» y el cálculo lo avisa: no es silencioso.
   ============================================================ */

/**
 * @param {object[]} reg  donde se anotan las sustituciones
 * @returns {(v:any, def:number, campo:string, o?:{cero?:boolean, min?:number, max?:number}) => number}
 */
export function lector(reg) {
  return (v, def, campo, o = {}) => {
    if (v === undefined) { reg.push({ campo, tipo: 'por defecto', valor: v, usado: def }); return def; }
    const n = typeof v === 'number' ? v : (typeof v === 'string' && v.trim() !== '' ? Number(v.replace(',', '.')) : NaN);
    let motivo = null;
    if (!Number.isFinite(n)) motivo = v === null ? 'vacío' : 'no es un número';
    else if (n === 0 && !o.cero) motivo = 'cero no admitido';
    else if (n < 0 && !(o.min < 0)) motivo = 'negativo';
    else if (o.min != null && n < o.min) motivo = 'por debajo de ' + o.min;
    else if (o.max != null && n > o.max) motivo = 'por encima de ' + o.max;
    if (motivo) { reg.push({ campo, tipo: 'sustituido', valor: v, usado: def, motivo }); return def; }
    return n;
  };
}

const txt = x => (typeof x === 'number' ? String(x).replace('.', ',') : JSON.stringify(x));
/** Avisos de las sustituciones de valores inválidos (los «por defecto» solo se anotan). */
export function avisosSustitucion(reg) {
  const s = (reg || []).filter(r => r.tipo === 'sustituido');
  return s.length ? ['Datos no válidos sustituidos para poder calcular (revísalos): '
    + s.map(r => `${r.campo} = ${txt(r.valor)} (${r.motivo}) → ${txt(r.usado)}`).join('; ') + '.'] : [];
}
