# R2 · GT-26 · Círculos fuera del intervalo de Bishop

Encontrado al hacer GT-05 y añadido a R2 a petición del usuario.

- Defecto:
  - bishopFS (pantalla y foso) y bishop (muro) devolvían null cuando la iteración salía de
    [0,05, 25] (pantalla) o de [0,05, 30] (muro).
  - Con ese null, el colapso no podía ser el pésimo: el FS quedaba cortado en 0,05.
  - Si todos los círculos eran muy estables, la global se quedaba sin línea en el dictamen.
  - Base 1b20205, rojo-base.log: 3/9. Con solo GT-05 aplicado, rojo.log: 5/9. Faltaba
    escribir la cota: la cifra que se ve no es un FS convergido.
- Cambio:
  - Los círculos fuera del intervalo se devuelven con acotado = 'colapso' | 'alto' y su cota.
  - Dictamen, comprobaciones del muro, nota (pantalla y muro) y figuras de Bishop escriben
    «FS < 0,05» o «FS > 25/30» con textoFS (core/formato.js).
  - El colapso nunca cumple. El caso normal no cambia.
- Verde (verde.log): 9/9, con humo de figuras y nota en humo.log. GT-05 sigue en 8/8.
- La búsqueda de hinca sin resistencia termina y no llega.
- 15 baterías: idénticas a R2 (GT-05).
- Pendiente para R5 (GT-06): el FS que se devuelve al agotar las iteraciones sin converger.
