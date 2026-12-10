# R19 · GT-17 · Valores por defecto silenciosos

## Defecto (rojo.log, 2/9)

Patrones `+x || def` y `nz()` cambiaban en silencio el cero, null, NaN o texto por un valor
por defecto. Casos:

- un ψ2 o un ν = 0 legítimos se convertían en 0,3 o 0,2;
- un FS vacío se convertía en el de la norma sin decirlo.

## Cambio

Nuevo `core/valores.js` con `lector(reg)`, que distingue tres casos:

- **Ausente:** toma el valor por defecto autorizado y lo anota como «por defecto».
- **Inválido** (vacío, no numérico, ∞, cero o negativo donde no vale, fuera de rango): se
  sustituye solo para poder calcular. Queda anotado como «sustituido» y se avisa.
- **Cero legítimo** (ψ2, ν, giro, Radm, peso): se conserva.

Dónde se aplica:

- exigencias de la pantalla (todos los marcos), del muro, de la zapata y de la losa;
- materiales: recubrimientos, peso, ν y φ de punzonamiento;
- pilotes de la losa: D y Radm.

Cada cálculo añade un aviso «Datos no válidos sustituidos… (revísalos)» con el campo, el valor,
el motivo y el valor usado. `EX.sustituciones` conserva el registro, también los «por defecto».

## Comportamiento que cambia

- ν = 0 en la losa ya no se cambia por 0,2.
- En la losa, un ψ2 no numérico ya no pasa como NaN.

## Resultados

- **Verde** (verde.log): 17/17.
- **15 baterías:** idénticas a R18.
