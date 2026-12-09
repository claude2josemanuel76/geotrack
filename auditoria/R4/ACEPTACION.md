# R4 · GT-01 · Contacto de la zapata con despegue

- Defecto reproducido (rojo.log, 12/34):
  - el reparto con despegue se resolvía con una cuadrícula de 48×48 celdas, sin comprobar el equilibrio ni
    declarar la convergencia;
  - con la carga cerca de la esquina, N salía +1,9 %, +2,8 % y +8,9 % y se aceptaba;
  - con ex = 0,99 m en B = 2 m (carga a 1 cm del borde) no resolvía.
- Cambio (core/zapata/calculo.js, contacto):
  - la zona comprimida se toma exacta, como el rectángulo recortado por el plano a + b·x + c·y > 0
    (Sutherland–Hodgman), con sus momentos de área exactos (Green);
  - se itera hasta que el plano no cambia, con amortiguación si oscila, y al final se comprueba el
    residuo de N, N·ex y N·ey (≤ 1e-6);
  - si no cierra: ok = false y convergido = false; si cierra: convergido, residuo e iteraciones;
  - núcleo central y zapata corrida: fórmulas cerradas, marcadas como convergidas;
  - armarZapata: un caso sin contacto resuelto bloquea el armado en vez de apartarse en silencio.
    Es preventivo: no se ha podido reproducir porque el dimensionado ya rechazaba esos casos
    (rojo-armado.log).
- Verde (verde.log, 36/36):
  - error de equilibrio ≤ 0,04 % en todos los casos, contra la integración independiente;
  - simetría y Navier exactos;
  - la solución analítica de esquina se cumple exacta (ex 0,9 / ey 1,2 → 12 500 kPa;
    ex 0,95 / ey 1,4 → 75 000 kPa).
- Regresión del auditor (regresion-auditor-GT01.log): los 5 casos GT-01 en ok.
- 15 baterías: iguales a R3 salvo zapata.log, donde el caso de despegue de la prueba original pasa de 544,7 a
  544,5 kPa, el valor exacto. La prueba original sigue pasando con su propia integración.
- R1, R2 (GT-05 y GT-26) y R3 siguen en verde.
