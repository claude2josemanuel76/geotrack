/**
 * Variante de la aplicación (3.13.10).
 * Hay dos instalaciones con el mismo código:
 *  · «GeoTrack» (producción): el cortante se comprueba en la pared (tablestacas) y en
 *    los carriles o perfiles; no en las vigas de reparto o de coronación.
 *  · «GeoTrack Pruebas»: además comprueba el cortante de las vigas de reparto
 *    (VEd frente a Vb,Rd e interacción con la flexión, cortante.js).
 * El proceso principal dice cuál es por el nombre de la aplicación; fuera de Electron
 * (pruebas de Node) vale la completa.
 */
export const opciones = { cortanteVigas: true };
