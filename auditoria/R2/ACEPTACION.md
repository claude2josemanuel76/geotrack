# R2 · GT-05 · Estabilidad global sin solución

- Defecto reproducido (rojo.log, 5/8):
  - pantalla con glob = null → el dictamen no tenía línea de global y el sistema «cumple»;
  - el FS pésimo se cortaba en 0,05: los círculos de colapso se descartaban (null);
  - la hinca se daba por buena si Bishop no encontraba círculo (globalLlega: !g → llega).
- Cambio:
  - calculo.js bishopFS y muro/global.js bishop: FS > 25/30 → círculo marcado 'alto';
    FS < 0,05 → círculo marcado 'colapso'. Ya no son null.
  - dictamen (pantalla y foso) y comprobaciones del muro: sin círculo → línea «No resuelta»,
    ok = false, noResuelto = true.
  - globalLlega: sin círculo no llega.
- Verde (verde.log): 8/8; terreno sin resistencia FS 0,041 en pantalla y 0,03 en muro.
- 15 baterías originales: idénticas a R1 (salvo tiempos).
- «No aplicable» no existe hoy en estos módulos: toda pantalla, foso y muro lleva global.
