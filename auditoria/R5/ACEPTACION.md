# R5 · GT-06 · Convergencia de Bishop

- Defecto reproducido (rojo.log, 1/9):
  - bishopFS (pantalla y foso) y bishop (muro) devolvían el FS de la última iteración cuando se
    agotaban las 40/50 iteraciones, sin decirlo;
  - no había ni convergencia, ni iteraciones, ni residuo.
- Cambio:
  - Cada círculo devuelve convergido, iteraciones y residuo |F(FS) − FS|.
  - Tolerancia 1e-4 en FS, la de siempre. Hasta 200 iteraciones; se pueden forzar con
    {maxIt, tol} para las pruebas.
  - Un círculo sin converger no puede ser el pésimo, y la búsqueda los cuenta (noConv).
  - Si alguno sin converger iba por debajo del pésimo convergido, la global queda «No fiable»:
    no cumple, y alargar la hinca exige un pésimo fiable.
  - Sin ningún círculo convergido: «No resuelta» (R2).
- Comprobación analítica: con el FS devuelto, la ecuación de Bishop, evaluada aparte con las
  mismas rebanadas, cierra con residuo ≤ 1e-4. Con tolerancia 1e-10 el FS cambia menos de 2e-4.
- Agotamiento forzado:
  - maxIt = 1 en pantalla: ningún círculo converge, no hay pésimo y la global no cumple.
  - maxIt = 1 en muro: solo quedaban círculos con FS > 30, y sin este cambio el muro habría
    salido «FS > 30, cumple» con un FS real de 2,25. Ahora: «no fiable» (1201 círculos sin converger).
- Diagnóstico previo (diagnostico.mjs): en el ejemplo de pantalla ninguno de los 1729 círculos
  quedaba a más de 1e-3 de su FS convergido. En los casos normales no cambia ningún resultado.
- Verde (verde.log): 10/10.
- 15 baterías: idénticas a R4.
- npm test completo (npmtest.log): 25 baterías en verde, incluidos el contraste con GEO5, el OCR y
  las 6 de auditoría.
- Electron real (electron/): sin errores de consola, con las líneas nuevas en el panel y en la nota.
- regresion-auditor.jsonl: GT-01 ya en verde. Siguen en rojo GT-02 y GT-22 (pasos 09 y 10 del
  plan, fuera de R1–R5).
