# R12 · GT-09 · Anclajes según el CTE

- Caso del plan: 150 kN/m, separación 2,5 m, β = 25° → carga nominal PN = 413,77 kN.
- Defecto reproducido (rojo.log, 1/25):
  - No había carga nominal ni mayorada: el bulbo se dimensionaba con N·γA (γA = 1,35, editable).
  - En EC7 y LSD, N ya llegaba mayorada por γG = 1,35 y volvía a multiplicarse: la mayoración
    salía duplicada.
  - En el marco CTE, la seguridad del arrancamiento era 1,35 frente a los 1,20 × 1,45 = 1,74 del
    anclaje provisional.
  - El tendón se dimensionaba con N y fp0,1k/1,15; la adherencia tendón-lechada no se comprobaba.
- Cambio (core/anclaje.js, calculo.js, proyecto.js, interfaz):
  - PN = Rh/γF·s/cos β, quitando el factor de las acciones que ya llevaba la reacción. Pd = F·PN
    una sola vez:
    - provisional: F = 1,20, FR = 1,45;
    - permanente: F = 1,50, FR = 1,65;
    - (CTE DB SE-C, anclajes, y la Guía de anclajes del Ministerio de Fomento).
  - Las tres comprobaciones con Pd:
    - arrancamiento: π·D·Lb·τ/FR;
    - tendón: n·Ap·mín(fpk/1,30; fp0,1k/1,15);
    - adherencia tendón-lechada: n·π·φ·Lb·fbpd, con fbpd de UNE-EN 1992-1-1 8.10.2.3 y
      lechada de 25 MPa.
  - El bulbo es el mayor de: arrancamiento, adherencia y 3 m.
  - Kranz con la carga nominal.
  - Situación del anclaje:
    - campo nuevo «Situación del anclaje», en lugar de «Seguridad al arrancamiento»;
    - por defecto, la del elemento («Contención definitiva» → permanente);
    - el dictamen escribe PN, Pd y las tres resistencias;
    - la nota de cálculo añade columnas PN, Pd, tendón y adherencia.
- Verde (verde.log, 25/25):
  - PN = 413,77 kN con γF = 1 y 1,35;
  - Pd = 496,52 (provisional) y 620,65 kN (permanente), una sola mayoración;
  - en EC7, Pd = 1,20 × N/1,35.
- Baterías: cambian anclaje.log y coherencia.log, por el criterio nuevo:
  - test 5: Ra,d se compara con Pd y no con N; prueba original actualizada;
  - test 18: con el bulbo correcto, el caso de 2,5 m ya pasaba Kranz; ahora se ejecuta con
    separación de 1,5 m, que sigue necesitando alargar (5,00 → 6,00 m);
  - bulbos más largos (5,93 → 7,64 m) y Kranz más holgado;
  - el resto, igual.
- Importante para el usuario: en el marco CTE los bulbos salen más largos (de 1,35 a 1,74 de
  seguridad global en provisional y 2,48 en permanente). Es lo que pide la norma, y la
  revisión final del especialista lo tiene que confirmar.
