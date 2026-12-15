# GeoTrack Bulbo

Aplicación aparte de GeoTrack, con su propio instalador, para el rozamiento del
bulbo con el terreno en anclajes según la *Guía para el diseño y la ejecución de
anclajes al terreno en obras de carretera* (DGC, 2001), apartado 3.2.2.2.

- `src/js/core/bulbo.js` · núcleo de cálculo (ábacos 3.2–3.5, tabla 3.3, presiones
  efectivas, acero, tendón en la lechada y arrancamiento).
- `src/js/modelo.js` · archivo `.bulbo` y cálculo completo.
- `src/js/app.js`, `src/js/abaco.js` · interfaz.
- `electron/` · proceso principal.
- `docs/abacos-digitalizados.png` · curvas digitalizadas sobre las figuras de la Guía.

## Uso

En esta carpeta (`bulbo/`):

    npm install        # una vez
    npm test           # pruebas del núcleo y del modelo
    npm start          # abrir la aplicación
    npm run dist       # instalador de Windows en dist/ (generarlo en Windows)
