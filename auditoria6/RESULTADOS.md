# GeoTrack · Auditoría VI acumulada · resultados por hallazgo

Base auditada: 3.14.1 (aa56bf5). Rama: auditoria6 (desde 74e74ac, nota de cálculo con 3D).
Commits: b9a5a1f «Auditoría VI (1)» y el siguiente «Auditoría VI (2)».

Cada cambio tiene su prueba en `test/a6`. La prueba falla sobre la base y pasa en la rama
(`A2_RAIZ=<copia de aa56bf5> node test/a6/<prueba>`). `npm test` ejecuta ahora también
`test/a2` y `test/a6`, a través de `test/auditorias.mjs`.

Baterías de la propia auditoría, ejecutadas sobre la rama:

| Batería | Base 3.14.1 | Rama |
|---|---|---|
| V/pruebas/aceptacion_V.mjs | 1/11 | 12/12 (V09, V11 y V12 son manuales) |
| V/cruce/aceptacion.mjs | 3/8 | 11/11 |
| VI/pruebas/aceptacion.mjs | 3/8 | 8/8 |

Pruebas propias de test/a6:

| Prueba | Base | Rama |
|---|---|---|
| bloque-a-entradas.test.mjs | 9/21 | 21/21 |
| gt3-04-cobertura.test.mjs | 1/3 | 3/3 |
| gt3-07-guardado.cjs (Electron) | 3/7 | 7/7 |
| bloque-bcd-cimientos.test.mjs | 2/20 | 20/20 |
| bloque-b-losa.test.mjs | 4/12 | 12/12 |
| bloque-efg-pantallas-losas.test.mjs | 2/27 | 27/27 |

## A · Datos y guardado

| ID | Corrección | Prueba |
|---|---|---|
| VI02 | El anclaje se valida antes de calcular y al abrir el archivo: β de 0 a 60°, separación ≥ 0,5 m, diámetro de perforación de 60 a 400 mm, τ > 0 o vacía. Ya no se sustituye ningún dato sin avisar. | bloque-a |
| V03 | La losa exige cu > 0 en los estratos cohesivos. | bloque-a |
| V10 | Los codales exigen una luz finita mayor que 0 y no mayor que 60 m. | bloque-a |
| GT3-07 | Guardado serializado. El proyecto solo queda limpio si es el mismo y en la misma revisión; un error avisa. | gt3-07-guardado.cjs |
| GT3-04 | `npm test` ejecuta test/a2 y test/a6. | gt3-04-cobertura |
| GT3-02 | Cortante: una ley de cortante vacía, de longitud errónea o con valores no finitos da «no resuelto». Se aceptan los vectores tipados. | bloque-a |

## B · Acciones y cimentaciones

| ID | Corrección | Prueba |
|---|---|---|
| VI01 | Zapata: el deslizamiento se comprueba con G + Q, con G + Q sin el axil variable y con G sola; manda el FS mínimo. | bloque-bcd |
| V02 | Losa: deslizamiento y hundimiento con G + Q y con G sola. | bloque-b-losa |
| V05 | Flotación: 0,9·G ≥ U + 1,5·Q ascendente. | bloque-b-losa |
| V01 | Hundimiento de la losa con los factores de inclinación iq, iγ e ic, los mismos que en las zapatas. | bloque-b-losa |
| V04 | La resultante sobre el terreno descuenta la fuerza y el momento de cada pilote. | bloque-b-losa |
| GT4-12 | Zapata: la combinación con G sola en todas las comprobaciones. | bloque-bcd |
| GT4-13 | Una zapata con N ≤ 0 en alguna combinación no cumple el contacto con el terreno. Antes daba una excepción o un éxito falso. | bloque-bcd |
| R63-01 | El estrato débil inferior se comprueba en todas las variantes. | bloque-bcd |
| V11 | **Criterio del usuario: se mantiene.** Sin drenaje, se compara la presión neta de subpresión con una resistencia en tensiones totales (q0 total). La hipótesis se declara en la línea de hundimiento de la zapata y de la losa. | manual |
| GT4-07 | Asiento: las subcapas se parten en los contactos entre estratos. Una capa blanda de 25 mm ya cuenta (6,47 → 8,34 mm, referencia 8,34). | bloque-efg |
| GT4-08 | El asiento y el giro son la envolvente de todos los casos. | bloque-bcd |

## C · Anclajes

| ID | Corrección | Prueba |
|---|---|---|
| V14 | La reacción de cálculo del anclaje es la mayor de la de rotura y la de servicio mayorada. | bloque-bcd |
| GT3-08 · GT4-06 | Bulbo: la resistencia por fuste se integra estrato a estrato a lo largo de la trayectoria real. La longitud del bulbo es la mínima con Rd ≥ Pd. | bloque-bcd |
| VI03 | El valor de τ se rotula como «dato del proyecto» o «valor presuntivo estimado». | bloque-bcd |

## D · Muros

| ID | Corrección | Prueba |
|---|---|---|
| V06 | Diente: se comprueban todas las combinaciones, con las fuerzas horizontales con signo; se cubre una carga reversible. | bloque-bcd |
| VI04 | Deslizamiento: la referencia correcta en cada módulo (muro: 6.3.3.2.3; zapata y losa: 4.2.3.1 (4)). | bloque-bcd |
| V07 | δ de la base = ⅔·φ′ exacto, con una migración de 0,67 a 2/3. Las dos pruebas del propio proyecto que fijaban 0,67 se han actualizado. | bloque-bcd, muro.test |
| V08 | Celdas de la puntera y del talón con partición exacta. | bloque-bcd |

## E · Pantallas y agua

| ID | Corrección | Prueba |
|---|---|---|
| V09 | **Criterio del usuario.** En voladizo con situación extraordinaria, el equilibrio límite usa el coeficiente persistente (1/0,6). La tabla 2.1 no da el extraordinario. La nota lo explica. | bloque-efg |
| GT4-04 | Subpresión: con el nivel del trasdós sobre la coronación (nfT < 0), el agua cuenta desde ese nivel. | bloque-efg |
| V12 | **Criterio del usuario: se mantiene** el prisma o el recorrido 1D. En terreno estratificado, la nota declara que el resultado es un gradiente medio y no certifica el gradiente local. | manual |
| GT4-01 | Voladizo: integración exacta, trapecios en V y su momento en M. Antes el cortante llevaba un paso de más (+2 kN/m con 100 kPa). | bloque-efg |
| GT4-02 | Empotramiento: integración exacta entre las cotas reales, con el pasivo desde la H real. Con H = 1,009 m, D pasa de 0,697 m (FS 1,44) a 0,713 m (FS 1,500). El momento del ejemplo por defecto pasa de 114,19 a 114,01 kN·m/m (nucleo y geo5 actualizados). | bloque-efg |
| GT4-03 | Bishop: la pantalla siempre es una interfaz entre rebanadas, y la cohesión actúa sobre el arco exacto. Con 40 rebanadas el error pasa de +1,8 % a −0,2 %, del lado seguro. | bloque-efg |

## F · Armaduras y punzonamiento de losas

| ID | Corrección | Prueba |
|---|---|---|
| GT4-09 | Lo exigido a cada capa incluye la cuantía mínima, también la de los recrecidos sin flexión. | bloque-efg, cruce |
| GT4-11 | Una capa sin malla o por debajo del mínimo no cumple. | bloque-efg, cruce |
| GT4-14 | El canto útil del punzonamiento sale del diámetro armado; antes era siempre Ø16. La prueba 29 de losa.test contrasta ahora la posición y la carga pésimas, porque la búsqueda exhaustiva puede armar con otro diámetro. | bloque-efg |
| GT3-05 | La reducción de cortante dentro del perímetro lleva su signo: si la carga hacia abajo supera la reacción, el cortante sube. | bloque-efg |
| GT4-10 | Momento sin cortante: vEd = k·M/(W1·d), el límite de β·VEd/(u1·d). Antes valía 0. | bloque-efg |
| GT3-06 | Manda la comprobación que falla, también por compresión en la cara, aunque otra tenga menos margen. | bloque-efg |
| GT3-03 | Tráfico con despegue: cupo de posiciones por vehículo (antes 24/24/0), con su carga repartida. | bloque-efg |
| GT4-15 | Los cercos de los recrecidos entran en la medición. | bloque-efg |

## G · Acero y foso

| ID | Corrección | Prueba |
|---|---|---|
| GT3-01 | Una tolerancia única de error numérico (`core/tolerancia.js`, 1 + 10⁻⁹) sustituye a 1,001, 1,0005 y 0,999. Con resistencia residual nula, el uso es infinito. | bloque-a |
| V13 | Codal: se acepta 0,999 y 1,000; se rechaza 1,0005 y 1,002. | aceptacion_V |
| GT4-05 | Una pieza con axil útil nulo (la celosía que no resiste su peso) no cumple aunque N = 0. | bloque-efg |
