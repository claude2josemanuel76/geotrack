# R13 · GT-10 · Enfoques del EC7

- Defecto reproducido (rojo.log, 6/12):
  - Los vectores A/M/R de cada enfoque eran correctos (EN 1997-1, anexo A), pero:
    - no se fijaba la edición ni el Anejo Nacional;
    - el enfoque no se asignaba por comprobación.
  - La estabilidad global se hacía con el terreno del enfoque de la pantalla y FS ≥ 1,0. Con el
    enfoque 2 (M1), el suelo quedaba sin minorar y FS ≥ 1,0: global sin ningún margen.
- Cambio (calculo.js, interfaz, nota):
  - EC7_EDICION: UNE-EN 1997-1:2016 (EN 1997-1:2004 + A1:2013) con su Anejo Nacional.
  - EC7_GLOBAL, la global con su propio enfoque:
    - 3 (A2 + M2 + R3), por defecto, el del Anejo Nacional español;
    - 1, combinación 2 (A2 + M2 + R1);
    - 2 (A1 + M1 + R2 con γR;e = 1,1, tabla A.14).
  - globalDe(R, D): la global con el terreno minorado de su enfoque, la sobrecarga con su γQ y el FS
    exigido. La usan el resultado y la hinca alargada por la global.
  - Asignación por comprobación, en EX.asignacion, en la nota de cálculo y en la referencia:
    - STR/GEO: el enfoque elegido;
    - acero: UNE-EN 1993-5;
    - global: su enfoque;
    - HYD: 1,35/0,90;
    - UPL.
  - Campo nuevo «Enfoque de la estabilidad global».
- Verde (verde.log, 12/12): con DA2, la global pasa de FS 3,805 (M1) a 2,990 (M2), cociente 1,27 ≈
  la minoración de tan φ′; el CTE no cambia.
- 15 baterías: idénticas a R12, que no usan el EC7 en la global.
- Para la revisión del especialista: la asignación sigue el Anejo Nacional español tal como se
  entiende aquí (DA2 para pantallas, DA3 para la global). Hay que confirmarla con la edición vigente.
