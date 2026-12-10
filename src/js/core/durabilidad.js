/* ============================================================
   Durabilidad · matriz de clases de exposición (GT-16)
   ------------------------------------------------------------
   Edición: EN 1992-1-1:2004, tabla 4.4N (cmín,dur, clase estructural
   S4, 50 años) + Δc,dev = 10 mm → recubrimiento nominal; EN 206:2013,
   anexo F (valores recomendados de resistencia mínima y a/c máxima);
   abertura de fisura de la tabla 5.1.1.2 de la EHE-08 / Código
   Estructural (combinación casi permanente), la que ya usaba GeoTrack.
   XM: capa de sacrificio de EN 1992-1-1, 4.4.1.2(13): +5/+10/+15 mm.
   XF y XA toman el recubrimiento de la clase de carbonatación asociada
   (XC4).
   Lo que el programa comprueba: recubrimiento ≥ nominal de la clase,
   resistencia ≥ la mínima y abertura de fisura ≤ wmáx. La dosificación
   (a/c, contenido de cemento, aire ocluido, tipo de cemento) no la puede
   comprobar: se escribe como requisito.
   Clases no soportadas (bloquean el cálculo): XF2, XF3 y XF4 (hielo con
   sales fundentes o saturación: aire ocluido y áridos heladizos) y XA3
   (ataque químico fuerte: protección adicional). Hay que justificarlas
   fuera del programa.
   ============================================================ */
/* R27 (decisión del redactor, 2026-12-10): el recubrimiento es SIEMPRE 50 mm en todas las caras
   y la clase de exposición no interviene en el cálculo. La fisura se limita a wmáx = 0,3 mm.
   La matriz de abajo queda solo como referencia; el cálculo no la usa. */
export const RECUBRIMIENTO_FIJO = 50;     // mm
export const WMAX_FIJO = 0.3;             // mm
export const AMBIENTE_FIJO = Object.freeze({ id: 'rec. 50 mm', nom: 'Recubrimiento fijo de 50 mm (sin clase de exposición)', rec: RECUBRIMIENTO_FIJO, wmax: WMAX_FIJO });
export const EDICION_DURABILIDAD = 'EN 1992-1-1:2004 (tabla 4.4N, S4, 50 años) + EN 206:2013 anexo F · wmáx EHE-08/CE 5.1.1.2';

export const CLASES_EXPOSICION = [
  { id: 'XC1', nom: 'XC1 · seco o siempre sumergido', rec: 25, wmax: 0.4, fck: 20, ac: 0.65 },
  { id: 'XC2', nom: 'XC2 · húmedo, contra el terreno', rec: 35, wmax: 0.3, fck: 25, ac: 0.60 },
  { id: 'XC3', nom: 'XC3 · humedad moderada', rec: 35, wmax: 0.3, fck: 30, ac: 0.55 },
  { id: 'XC4', nom: 'XC4 · ciclos de humedad y secado', rec: 40, wmax: 0.3, fck: 30, ac: 0.50 },
  { id: 'XD1', nom: 'XD1 · cloruros no marinos, humedad moderada', rec: 45, wmax: 0.2, fck: 30, ac: 0.55 },
  { id: 'XD2', nom: 'XD2 · cloruros no marinos, húmedo', rec: 50, wmax: 0.2, fck: 30, ac: 0.55 },
  { id: 'XD3', nom: 'XD3 · cloruros no marinos, ciclos', rec: 55, wmax: 0.2, fck: 35, ac: 0.45 },
  { id: 'XS1', nom: 'XS1 · aire con sales marinas', rec: 45, wmax: 0.2, fck: 30, ac: 0.50 },
  { id: 'XS2', nom: 'XS2 · sumergido en agua de mar', rec: 50, wmax: 0.2, fck: 35, ac: 0.45 },
  { id: 'XS3', nom: 'XS3 · zona de mareas y salpicaduras', rec: 55, wmax: 0.2, fck: 35, ac: 0.45 },
  { id: 'XF1', nom: 'XF1 · hielo, saturación moderada sin fundentes', rec: 40, wmax: 0.3, fck: 30, ac: 0.55 },
  { id: 'XA1', nom: 'XA1 · ataque químico débil', rec: 40, wmax: 0.2, fck: 30, ac: 0.55 },
  { id: 'XA2', nom: 'XA2 · ataque químico moderado', rec: 40, wmax: 0.2, fck: 30, ac: 0.50, req: 'cemento resistente a sulfatos' },
  { id: 'XM1', nom: 'XM1 · desgaste moderado', rec: 45, wmax: 0.3, fck: 30, ac: 0.55, req: 'capa de sacrificio de 5 mm incluida' },
  { id: 'XM2', nom: 'XM2 · desgaste fuerte', rec: 50, wmax: 0.3, fck: 30, ac: 0.55, req: 'capa de sacrificio de 10 mm incluida' },
  { id: 'XM3', nom: 'XM3 · desgaste extremo', rec: 55, wmax: 0.3, fck: 35, ac: 0.45, req: 'capa de sacrificio de 15 mm incluida' },
];
export const CLASES_NO_SOPORTADAS = {
  XF2: 'hielo con sales fundentes: requiere aire ocluido',
  XF3: 'hielo con saturación alta: requiere aire ocluido y áridos resistentes a la helada',
  XF4: 'hielo con sales fundentes y saturación alta: requiere aire ocluido y áridos resistentes a la helada',
  XA3: 'ataque químico fuerte: requiere protección adicional del hormigón',
};

export const claseExposicion = id => CLASES_EXPOSICION.find(a => a.id === id) || null;

/** Errores que bloquean: clase desconocida o no soportada. */
export function validarAmbiente(id) {
  if (CLASES_NO_SOPORTADAS[id]) return [`La clase de exposición ${id} no la cubre GeoTrack (${CLASES_NO_SOPORTADAS[id]}): hay que justificar la durabilidad fuera del programa.`];
  if (!claseExposicion(id)) return [`Clase de exposición desconocida: «${id}».`];
  return [];
}

/**
 * Comprobaciones de durabilidad.
 * @param {string} id  clase
 * @param {number} fck  del hormigón (MPa)
 * @param {{nom:string, rec:number}[]} recs  recubrimientos dispuestos (mm)
 * @param {string} g  grupo de la comprobación
 */
export function comprobarDurabilidad(id, fck, recs, g = 'armado') {
  const a = claseExposicion(id);
  /* no soportada o desconocida: bloquea (el cálculo no puede tomar otra clase en su lugar) */
  if (!a) return [{ g, c: `Durabilidad ${id || '(sin clase)'}`, ok: false, noResuelto: true,
    v: 'Clase no soportada', e: 'clase cubierta por el programa', n: validarAmbiente(id)[0] }];
  const req = `a/c ≤ ${a.ac.toFixed(2).replace('.', ',')}` + (a.req ? ' · ' + a.req : '') + ' (dosificación: no la comprueba el programa)';
  const out = [{ g, c: `Durabilidad ${a.id} · resistencia mínima`, ok: fck >= a.fck - 1e-9,
    v: `fck ${fck} MPa`, e: `≥ ${a.fck} MPa`, n: EDICION_DURABILIDAD + ' · ' + req }];
  for (const r of recs) out.push({ g, c: `Durabilidad ${a.id} · recubrimiento${r.nom ? ' ' + r.nom : ''}`, ok: r.rec >= a.rec - 1e-9,
    v: `${r.rec} mm`, e: `≥ ${a.rec} mm`, n: 'Recubrimiento nominal: cmín,dur (S4, 50 años) + 10 mm' });
  return out;
}
