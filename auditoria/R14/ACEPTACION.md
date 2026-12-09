# R14 · GT-11 · Acciones variables favorables

- Defecto reproducido (rojo.log, 3/8):
  - Una fuerza variable en coronación hacia atrás (Hc < 0) contaba en el deslizamiento como
    «resistencia del frente»: FS de 1,18 a 1,41.
  - Un momento variable favorable (Mc < 0) aliviaba el vuelco: de 2,71 a 4,13.
  - En el armado de la zapata, las variables entraban siempre con γQ, también cuando favorecían.
    Con Mc = −30, el talón se armaba para 18,7 kN·m/m en vez de 46,0, y la puntera para 17,1 en
    vez de 25,8.
  - No había cargas reversibles.
- Cambio:
  - muro/estabilidad.js: combinacionesQ agrupa las variables y cada grupo está (1), falta (0) o,
    si es reversible, actúa al revés (−1). Los grupos:
    - vert: verticales sobre el talón y componente vertical de su empuje;
    - empuje: el horizontal de la sobrecarga;
    - coron: Hc y Mc.
  - Vuelco, resultante (excentricidad, tensiones, hundimiento) y deslizamiento toman la combinación
    peor. Solo resiste el frente (tipo 'frente').
  - muro/armado.js: la zapata se arma con la envolvente de todas las combinaciones, por fase.
  - modelo y interfaz: cargas.reversible, con la casilla «Las cargas variables de coronación son
    reversibles».
- Comprobación: el vuelco se rehace a mano con las mismas fuerzas (envolvente independiente) y
  coincide (1,697).
- Verde (verde.log, 8/8): ausente, desfavorable, favorable (no mejora vuelco, deslizamiento ni
  excentricidad), reversible (−10 al revés = +10) y armado de la zapata con la favorable ≥ sin ella.
- 15 baterías: idénticas a R13, con muro.test 6 bis actualizada:
  - se prueban cuatro disposiciones en vez de dos (con y sin el peso de la sobrecarga y con y sin
    su empuje);
  - la excentricidad (0,323 m) no cambia.
- npm test completo de R13 (npmtest.txt): EXIT 0.
