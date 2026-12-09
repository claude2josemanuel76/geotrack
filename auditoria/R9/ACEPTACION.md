# R9 · GT-02 · Coeficientes inválidos

- Defecto reproducido:
  - con regresion.mjs del auditor, las 5 de GT-02 en rojo: zapata con hund −3, desliz −1, vuelco −2,
    asiento −25 o ψ2 = 2;
  - rojo.log, 11/63: en los cuatro módulos se aceptaban negativos, cero, NaN, infinito, texto y ψ2
    fuera de [0, 1].
- Cambio:
  - core/coeficientes.js (nuevo), validación común por tipo:
    - fs y parcial: finito, ≥ 1 y acotado;
    - ψ: [0, 1];
    - fracción: (0, 1];
    - positivo y no negativo.
  - Lista por módulo y según el modo: en el muro solo con los criterios del redactor; en la pantalla
    por marco (man, asd, lsd, geo5). Un coeficiente guardado que el marco no usa no bloquea.
  - Los errores van a validar() de los cuatro módulos, que es lo que la interfaz usa para no calcular
    (ui/comun.js).
  - Excepción justificada: un valor válido por debajo del mínimo del CTE DB SE-C, tabla 2.1 (p. ej.
    hundimiento 2,5) se admite y se avisa en el resultado, como criterio del redactor que debe
    justificarse.
- Verde (verde.log, 63/63). En regresion-auditor.jsonl, GT-02 ya está en verde; quedan las 4 de GT-22
  (R10).
- 15 baterías: idénticas a R8.
