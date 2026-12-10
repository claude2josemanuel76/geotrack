# R30 · Decisión del redactor: el estado de servicio no limita la valoración final (muro, zapata y losa)

- Petición del usuario (2026-12-10): «sí», a la pregunta de quitar también la fisuración y los asientos de la valoración final en muro, zapata y losa.
- Cambio:
  - Muro: `ok` y los parciales (estabilidad, alzado, zapata) cuentan solo las líneas que no son de servicio.
  - Zapata: `ok`, terreno y armado, igual.
    - «El asiento» se rotula «(servicio, no limita)» en pantalla y en la memoria.
  - Losa: el veredicto pasa de `ok && okServicio` a `ok`.
  - Las tres: `okServicio` informa y la memoria añade una nota si hay líneas de servicio sin cumplir.
- No cambia el dimensionado automático, que sigue buscando cumplir el servicio:
  - la zapata en modo automático crece hasta cumplir el asiento;
  - el armado del muro y el canto de la losa limitan la fisura.
  - Queda pendiente de que lo decida el usuario.
- Prueba auditoria-r30 (rojo.log 5/9, verde.log 9/9):
  - Zapata manual con 1 mm de asiento admitido: el asiento no cumple y la zapata sí.
  - Losa: el dictamen no cuenta el servicio.
  - Muros de 3 y 5 m: igual.
- Baterías: idénticas a R29.
