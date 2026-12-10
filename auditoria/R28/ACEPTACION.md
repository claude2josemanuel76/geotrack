# R28 · Decisión del redactor sobre R15: sin la cota del foso estrecho

- Petición del usuario (2026-12-10): «R15 por qué alarga tanto el sifonamiento, corrígelo o no lo consideres cuando penaliza tanto».
- Causa: en un foso con el lado menor < 2·D, R15 tomaba h_a = Δh en la punta en lugar del Δh/2 de Terzaghi.
  - Esto parte el FS por la mitad y casi duplica la hinca necesaria: foso 6 × 8 m, de 4,65 a 9,25 m.
- Cambio: el foso estrecho se calcula igual que la pantalla aislada.
  - La hipótesis escrita dice que el modelo es plano y que la confluencia de los flujos de las paredes opuestas no se recoge.
  - Se mantiene el resto de R15: γ′ medio, recorrido 1D estratificado y subpresión.
- Prueba gt13: rojo.log 12/13, verde.log 13/13. El foso estrecho da el FS de Terzaghi con la limitación dicha.
- Baterías: solo cambia foso 13. Sifonamiento 9,25 → 4,65 m y q 180,84 → 183,68 kN/m, los mismos valores que en R14 (antes de R15).
