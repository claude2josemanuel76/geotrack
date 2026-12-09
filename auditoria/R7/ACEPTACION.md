# R7 · GT-08 · Winkler no fiable

- Prueba del plan: excavación de 3 m con hinca D = 0,1, 0,5, 1, 2 y 3 m (y automática), en voladizo y
  con codal a 0,5 y 1,5 m, con tablestaca y con carril. Se añade H = 5 m con codal (barrido.mjs).
- Defecto reproducido (rojo.log, 37/76):
  - la convergencia del modelo de Winkler (conv) no llegaba ni a la elección del carril ni al dictamen;
  - con el modelo de servicio no representativo (plastifica 69–73 % del empotramiento, fiable = false),
    la pantalla salía «cumple» con solo un rótulo «modelo poco representativo» en el gráfico
    (servicio-rojo.log);
  - con la iteración agotada a la fuerza, nada lo decía.
- Cambio (calculo.js):
  - winkler devuelve el residuo; sus iteraciones máximas (80) se pueden bajar en las pruebas
    (OPC_WINKLER);
  - elección de carril: a la separación en la que Winkler no converge no hay solución, y se prueba
    otra; en la verificación, sin convergencia no hay equilibrio;
  - dictamen, línea nueva «Modelo de Winkler (convergencia)»: esfuerzos, carril, servicio y servicio
    del carril. Bloquea el resultado;
  - dictamen, línea nueva «Representatividad del modelo en servicio», de servicio: ≤ 60 % plastificado
    y ≤ 2 % de H, el mismo criterio fiable que ya tenía el programa. Bloquea el servicio.
- Criterio que se mantiene, y por qué: en el Winkler de cálculo, con el pasivo dividido por FS, que
  plastifique es justo el estado límite que se busca. Ahí fiable = false no es un defecto, y por eso
  no bloquea. Bloquearlo dejaría sin solución 15 de las 72 pantallas con codal del barrido
  (barrido.mjs).
- Verde (verde.log, 76/76). servicio-verde.log: H = 5 m ya no se acepta («plastifica el 69 % del
  empotramiento»).
- 15 baterías: iguales a R6 salvo nucleo.log, donde la agrupación cuenta 7 líneas del sistema en vez
  de 5: son las dos nuevas. La prueba sigue en verde.
