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
    npm run dist       # instalador de Windows en dist/ (en Windows; en Linux hace falta Wine)

Sin Wine (Linux), con el makensis que descarga electron-builder, una vez hecho
`npm run dist` (aunque falle en el paso del instalador, deja dist/win-unpacked):

    cd build && makensis -DVERSION=1.0.0 -DSRC=../dist/win-unpacked \
      -DOUT=../dist/GeoTrack-Bulbo-1.0.0-Instalador.exe instalador.nsi

`build/instalador.nsi` instala para el usuario, sin administrador, en
`%LOCALAPPDATA%\Programs\GeoTrack Bulbo`, con accesos directos, asociación de los
`.bulbo` y desinstalador. El icono es `build/icono.svg` (PNG e ICO generados de él).

## Enlace con GeoTrack

Siempre por archivo `.bulbo`, en los dos sentidos (menú de GeoTrack *Archivo ›
GeoTrack Bulbo*):

1. **Exportar tirantes a GeoTrack Bulbo…** — GeoTrack escribe un `.bulbo` con un
   anclaje por nivel de tirantes: P_N, cordones, D_N, situación, geometría (z, β,
   s_h, longitud libre, bulbo) y el bulbo partido por los estratos que atraviesa
   (N en granulares, q_u = 2·c_u en cohesivos, c′, φ′ y σ′v en el centro de cada
   tramo). Se propone inyección IU, la más prudente: hay que revisarla.
2. En GeoTrack Bulbo se revisa, se calcula y se **guarda**: el archivo lleva la
   sección `enlace` con la a_adm de cada tramo que vino de un estrato de GeoTrack.
3. **Importar adherencias de GeoTrack Bulbo…** — GeoTrack guarda en cada estrato
   τ = a_adm · F3 (el menor si el estrato sale en varios tirantes) y lo vuelve a
   minorar con F_R al dimensionar el bulbo. La nota de cálculo dice de dónde sale τ.
   Cada adherencia lleva la huella del estrato (tipo, N, c_u, c′, φ′): si el estrato
   cambia, deja de usarse y vuelve el rozamiento presuntivo.
4. **Quitar las adherencias de GeoTrack Bulbo** — vuelve al presuntivo.
