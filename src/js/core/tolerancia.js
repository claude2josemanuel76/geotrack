/* V13 · GT3-01 (Auditoría VI): tolerancia de las comprobaciones de resistencia.
   Antes se admitía un 0,1 % de más (× 1,001, y × 1,0005 en la elección de la hinca): un perfil al
   100,05 % cumplía. Ahora solo se absorbe el error de redondeo de la coma flotante, y la tabla,
   el color de la cifra y el veredicto usan la misma comparación. */
export const TOL = 1 + 1e-9;
/** demanda ≤ capacidad, con el margen del error numérico solamente */
export const cabe = (demanda, capacidad) => demanda <= capacidad * TOL;
