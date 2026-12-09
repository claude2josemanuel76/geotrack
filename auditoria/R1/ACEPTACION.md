# R1 · GT-03 · Armado con momento negativo en el alzado del muro

- Base: 1b20205. Rama: auditoria-r1-r5 (copia en C:\GeoTrack-auditoria; C:\HINCA sin tocar).
- Defecto reproducido (rojo.log): Mc = −50/−100/−200 kN·m/m → cara vista Ø10 con Mu 28–34 kN·m/m
  frente a 80/160/320 kN·m/m de cálculo, y el alzado salía «cumple». 2/8.
- Cambio (src/js/core/muro/armado.js):
  - esfuerzosAlzado separa MC/VC (cargas de coronación).
  - Envolvente del trasdós: las cargas de coronación solo cuentan si desfavorecen.
  - Envolvente de la cara vista: 1,0·MG + γQ·mín(MC, 0), sin la sobrecarga del trasdós.
  - La cara vista se dimensiona a flexión, mínima mecánica y fisura en todas las secciones.
  - Comprobaciones nuevas: «Flexión de la cara vista (momento negativo)», fisura y cortante.
  - Sin armado posible: no cumple y aviso.
- Verde (verde.log): 8/8. Mc = −200 → Ø25 c/12,5, Mu/Md 1,07.
- 15 baterías originales: iguales a la base (solo cambian tiempos de losa). Registros en baterias/.
- Sin momento negativo (Mc ≥ 0) el armado no cambia.
- Pendiente fuera de alcance: anclaje de la cara vista en coronación con Mc grande (GT-11 cubrirá combinaciones).
