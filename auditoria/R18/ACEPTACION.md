# R18 · GT-16 · Durabilidad

- Defecto: solo había 7 clases, sin edición ni requisitos.
  - No se comprobaban el recubrimiento dispuesto ni la resistencia mínima.
  - Una clase desconocida se sustituía en silencio por XC2.
  - La rojo.log da 18/31 porque el archivo de la matriz (`core/durabilidad.js`) entró por
    error en el commit de R17, sin usarse. La conexión y las comprobaciones son de R18.
- Cambio: `core/durabilidad.js` con la matriz de clases y su edición (EDICION_DURABILIDAD).
  - Clases y fuentes:
    - XC1–4, XD1–3 y XS1–3: recubrimiento nominal de EN 1992-1-1, tabla 4.4N (S4 + 10).
    - XF1 y XA1–2: toman el XC4 asociado.
    - XM1–3: XC4 más la capa de sacrificio (4.4.1.2(13)).
    - Resistencia mínima y a/c de EN 206, anexo F; wmáx de la EHE/CE como antes.
  - Las 7 clases que había antes conservan sus valores.
  - No soportadas: XF2, XF3, XF4 y XA3.
    - Las bloquea validar en los tres módulos.
    - El cálculo da una línea no resuelta.
    - No se sustituyen por otra clase.
  - Comprobaciones nuevas «Durabilidad X · resistencia mínima» y «· recubrimiento …»:
    - muro: alzado y zapata;
    - zapata;
    - losa: inferior y superior.
  - La dosificación (a/c, cemento, capa de sacrificio) se escribe como requisito que el programa
    no comprueba.
  - AMBIENTES (los desplegables) sale de la matriz.
- Verde: verde.log, 31/31.
- Baterías: las 15, idénticas a R17.
- **Cambio de criterio:**
  - Un recubrimiento por debajo del nominal de la clase, o un hormigón por debajo de la resistencia
    mínima, ahora no cumple.
  - Ejemplo: una zapata XC3 con HA-25.
