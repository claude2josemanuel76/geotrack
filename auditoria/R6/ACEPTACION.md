# R6 · GT-07 · Contacto de la losa

- Prueba del plan: losa 8 × 4 m, 400 kN a 20, 10, 5 y 1 cm del borde.
- Defecto reproducido (rojo.log, 1/17):
  - la parte de la huella del pilar que asomaba por el borde se perdía; solo quedaba un aviso:
    entraban 400, 333, 267 y 200 kN;
  - el equilibrio salía bien porque se medía con la carga ya recortada;
  - si el contacto sin tracciones no convergía, también quedaba solo un aviso: no había comprobación
    que bloquease, y la losa podía «cumplir».
- Cambio:
  - calculo.js (cargas): si el centro del pilar está dentro, su axil y sus momentos completos se
    reparten linealmente sobre la parte de la huella que queda dentro (equilibrio de fuerza y de
    momentos respecto del centro del pilar). Si el centro cae fuera, la carga se pierde con aviso,
    como antes.
  - placa.js: errorEquilibrio = |reacción de terreno y pilotes − carga| / carga. Iteraciones
    máximas: de 40 a 60, configurable para las pruebas.
  - calculo.js (comprobaciones): «Contacto con el terreno (convergencia y equilibrio)» en ELU,
    característica y casi permanente. Bloquea el resultado si alguna no convergió o su error pasa
    del 1 %.
- Verde (verde.log, 17/17): entran los 400 kN completos y el error de equilibrio es 0,000 %. Con el
  corte forzado a una iteración, la losa no cumple.
- 15 baterías: idénticas a R5.
