# R3 · GT-04 · Agua delante del muro

- Defecto reproducido (rojo.log, 3/7):
  - el alzado no tenía en cuenta el agua de delante;
  - con 3 m de agua delante y el trasdós seco, la cara vista tenía Mu/Md 0,85 y el muro salía «cumple».
- Cambio (muro/armado.js):
  - esfuerzosAlzado devuelve MW y VW, el empuje del agua de delante: −γw·h³/6 y −γw·h²/2, con h = ywF − y.
  - Envolvente de la cara vista: 1,0·MG + γG·MW + γQ·mín(MC, 0); cuasipermanente con MW entero.
  - En el trasdós el agua de delante no se descuenta (puede bajar): del lado de la seguridad,
    sin doble cómputo.
- Verde (verde.log): 7/7.
  - Referencia con 2 m de agua: 13,08 kN·m/m y 19,62 kN/m, exactas.
  - Con 3 m: cara vista Ø12 c/20, Mu/Md 1,82.
  - Control con agua solo detrás: sin momento negativo.
- R1 sigue en 8/8. Las 15 baterías salen idénticas a R2.
- Fuera de alcance, queda anotado:
  - el empuje de las tierras de delante sobre la parte enterrada del alzado, en la envolvente negativa;
  - la etiqueta del campo «Agua delante, bajo el terreno» no explica que un valor negativo es agua por encima.

- Reaplicada sobre R2 con GT-26 (d3357cb): las 4 pruebas de auditoría en verde (8/8, 8/8, 9/9, 7/7) y las 15 baterías idénticas a R2 (rebase/).
