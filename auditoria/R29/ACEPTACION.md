# R29 · Decisión del redactor: el estado de servicio no limita la valoración final (pantalla y foso)

- Petición del usuario (2026-12-10): «El estado de servicio no quiero que sea una limitación, quítalo para la valoración final».
- Antes:
  - El desplazamiento en cabeza ya era una línea de servicio (`els`) y no entraba en el dictamen.
  - Lo que sí limitaba era la convergencia de los Winkler de servicio, que iba en la misma línea que la de los de cálculo (GT-08). Por eso un proyecto real pasaba de «cumple» en la 3.12.8 a «no cumple».
- Cambio:
  - La línea se separa en dos.
    - «Modelo de Winkler (convergencia)»: solo los modelos de cálculo (esfuerzos); sigue limitando.
    - «Modelo de Winkler de servicio (convergencia)»: marcada `els`, informativa; no entra en el dictamen.
  - El dictamen (`todo`) excluye todas las líneas de servicio.
- Prueba gt08 (rojo.log 100/136, verde.log 136/136):
  - En todos los casos, el dictamen coincide con las líneas que no son de servicio.
  - La convergencia de servicio es `els`.
  - Con la iteración agotada, la pantalla sigue sin cumplir por el modelo de cálculo.
- Comprobado fuera del repositorio con el proyecto del escritorio del usuario (no se guarda): pasa de «no cumple» a «cumple».
- Baterías: núcleo 20 pasa de 6 a 7 líneas de sistema (la línea nueva de servicio). El resto, idénticas a R28.
- Muro, zapata y losa no cambian: allí la fisuración y los asientos siguen contando. Queda pendiente de que el usuario lo decida.
