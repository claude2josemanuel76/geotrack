# R22 · GT-20 · Trazabilidad normativa

## Defecto (rojo.log, 0/1)

- Cada línea de comprobación llevaba, como mucho, un texto libre `n`.
- La memoria no registraba el estado, la edición ni el apartado.
- Tampoco recogía la fórmula, la combinación ni el residuo.
- Las líneas no resueltas o no aplicables no tenían un estado propio.

## Cambio

Nuevo `core/traza.js` con `trazar(lineas)`, que añade a cada línea un campo `traza` con:

- **estado:** cumple · no cumple · no resuelto · no aplicable · no considerado;
- **referencia:** norma, edición y apartado. Sale de la propia línea si la cita; si no, de una tabla de reglas por comprobación. Las que no tienen norma se marcan «Criterio de GeoTrack»;
- **fórmula**;
- **combinación:** ELU, servicio o la fase de la línea;
- **residuo:** en las comprobaciones iterativas (Winkler, Bishop y contacto de la losa), que ahora lo llevan;
- **entradas:** resultado y exigencia.

`tablaTrazabilidad()` añade a la memoria de los cuatro módulos (pantalla, muro, zapata y losa) la página «Trazabilidad de las comprobaciones», con todas las líneas.

## Verificación

- **Verde (verde.log, 26/26).** Se compara la memoria con el objeto de cálculo: mismo número de filas, y en cada fila coinciden el nombre, el estado y la referencia.
- **Casos incluidos:**
  - muro con una clase no soportada (no resuelto);
  - pantalla sin desnivel (no aplicable);
  - pantalla con el sifonamiento desactivado (no considerado);
  - residuos de Winkler, Bishop y del contacto de la losa.
- **15 baterías:** idénticas a R20. R21 no tiene baterías propias: comparte las de R20.
