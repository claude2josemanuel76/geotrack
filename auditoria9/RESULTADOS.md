# GeoTrack 3.18.0 · Auditoría IX · resultados

Auditoría IX sobre la 3.17.0 (commit a8e5aa4), del 14 de diciembre de 2026. La corrección está en la rama `auditoria9`.

Los casos son los proyectos sintéticos de la auditoría y su contraste independiente: T8, C8, C8F, T10 y C10, y `contraste.jsonl`. Están copiados en `test/a9` y no contienen datos de obra.

La prueba propia es `test/a9/auditoria9.test.mjs`:
- en la 3.17.0 da **6/15** (con `A2_RAIZ=<copia a8e5aa4>`);
- en la rama da **19/19**.

## IX-01 · La reacción de cada apoyo de la viga de atado llega a la pieza

**Qué pasaba.** La viga de atado se calculaba como continua, pero los tirantes y los codales se dimensionaban con q·s. En la pantalla de 8 m con tres apoyos cada 3,5 m, el central recibe 319,32 kN y se dimensionaba para 261,87 kN. Las notas de T8 y C8 daban por buenos el elemento y el sistema.

**Corrección:**

- **Módulo compartido `core/vigacontinua.js`.** Reúne `numeroApoyos`, `vigaContinua`, `reaccionesViga` y `factorApoyo`. La viga de atado, los tirantes y los codales usan la misma geometría.
  - En cada vano, los extremos reciben q·s/2 ± (M[i+1] − M[i])/s.
  - Los vuelos añaden q·a en los apoyos extremos.
  - Con un solo apoyo, la reacción es q·L.
- **Demanda de la pieza.** H = máx(q·s, máx R): q·s se conserva como mínimo, por la envolvente de la Auditoría VIII. El factor solo depende de s y de L. Sin longitud de pantalla, sin viga de atado o en un foso, la demanda es q·s.
- **Tirantes (`anclaje.js`).** N, PN y Pd salen del apoyo más cargado, con cada factor aplicado una sola vez. El bulbo, el tendón, la adherencia y la longitud se dimensionan con ese valor. La componente vertical sobre la pantalla y el bloque de Kranz siguen con la resultante repartida (`Nmed`, `PNmed`). No se multiplica el máximo por el número de tirantes. El alargamiento por Kranz usa la misma base.
- **Codales (`codal.js`).** El pandeo, incluida la interacción con el peso propio, se comprueba con el axil del más cargado. Con separación automática se toma primero la del reparto uniforme. Si con el reparto real no llega, se baja centímetro a centímetro, rehaciendo el reparto con cada separación candidata. Un perfil impuesto que no llega se rechaza, sin sustituirlo.
- **Número de codales.** Pasa a ser el de apoyos de la viga del cálculo, n = L/s redondeado hacia arriba (antes, ⌊L/s⌋ + 1). Así coincide con las chapas de los tirantes y con el modelo que da las reacciones.
- **Nota y pantalla.** El dictamen, la tabla, la ficha del tirante y la del codal dicen cuántas veces la carga repartida recibe el apoyo más cargado. Se mantienen las dos variantes de cortante acordadas.

**Cierre**, en las dos variantes:

| Caso | Resultado |
|---|---|
| T8 | Pd = 422,800 kN con 3 cordones y bulbo de 6,505 m; cumple |
| C8 | N = 319,323 kN con 2 UPN 200; cumple |
| C8F | HEB 160 impuesto, 284,77 kN frente a 319,32: NO CUMPLE, sin sustituirlo |
| T10 y C10 | Sin cambios: 261,871 kN horizontales, 2 cordones y HEB 160 |

## Pruebas

- **Aceptación de la auditoría** (`pruebas/aceptacion.mjs`): **10/10**, sale con código 0.
- **Contraste independiente**, 132 geometrías:
  - las reacciones coinciden con un error de 2·10⁻¹⁰ kN;
  - ΣR = q·L y ΣR·x = q·L²/2 con un residuo de 10⁻¹²;
  - en los 8 proyectos, eM < 5·10⁻¹³ y eV < 6·10⁻¹⁴.
- **Evidencias históricas, repetidas sobre la rama:** salen idénticas registro a registro (salvo la versión). Son:
  - atado (8 registros);
  - zonas compensadas (48);
  - límites (46);
  - cimientos (184);
  - estratos (4);
  - tirantes (1.440 combinaciones resumidas);
  - ruedas y agua (8);
  - punzonamiento (9).
- **Pruebas propias anteriores ajustadas por el cambio físico.** El motivo queda escrito en cada una:
  - `test/anclaje.test.mjs`, apartado 13: N = f·R·s, y número de codales = apoyos de la viga.
  - `test/a2/m2-21-cortante-atado.test.mjs`: el VEd de la viga era 531 kN con la separación de 3.17.0. Ahora el codal se elige con la reacción real y su separación automática baja, así que el VEd que se comprueba es el de la viga: 508,8 kN. En Pruebas sigue sin cumplir a cortante y el dictamen lo dice.

- `test/a6/bloque-bcd-cimientos.test.mjs`, V14 de la Auditoría VI:
  - Pd = máx(estabilidad, servicio)·sh/cos β·F, y ahora además por el factor del apoyo más cargado. En H8, con 2,5 m de paso en 20 m, ese factor es 1,0528.
  - Lo que se comprueba no cambia: se toma la mayor reacción de estabilidad y de servicio.

## Controles de auditorías anteriores que cambian, con su causa física

Se repitieron las aceptaciones de las auditorías anteriores, sin modificar sus guiones:

- **VII (límites):** sin divergencias.
- **VIII:** 7/8. Sigue abierto VIII-03, por la decisión del usuario sobre el cortante.
- **Cruce:** 11/11.
- **V:** 10/12. Fallan «Testigos» y V14.
- **VI:** 5/8. Fallan «Controles de un anclaje», «Control de diámetro admisible» y V14.

Todos esos fallos tienen la misma causa. Sus referencias calculan Pd = R·sh/cos β·F, es decir, el tirante con la carga repartida: justo lo que la Auditoría IX declara insuficiente.

- **Pd de los anclajes.** En todos los proyectos de anclaje de esas auditorías (20 m de pantalla, tirantes cada 2,5 m, 8 apoyos con vuelos de 1,25 m), el Pd de la aplicación es **exactamente 1,0528 veces** la referencia. Es el factor del apoyo extremo de la viga continua, igual al de la solución independiente.
- **VI02-d60 (perforación de 60 mm).** Con esa carga, el bulbo necesario pasa de 9,5 a 10,03 m, por encima de los 10 m admisibles. El sistema pasa a NO CUMPLE y la nota lo dice. Se sigue admitiendo el diámetro de 60 mm: lo que falla es la longitud del bulbo, por la carga real del tirante.

## Pendiente fuera del motor

El punto 4 del criterio de cierre pide guardar y reabrir los testigos en la compilación de Windows y regenerar las notas.

**En el motor ya está comprobado.** El proyecto guardado solo contiene los datos de entrada, así que al reabrirlo se recalcula todo: no se puede recuperar la demanda anterior. Guardado y reabierto con el mismo serializador que la aplicación:
- T8: Pd 422,800 kN y cumple;
- C8: N 319,323 kN y cumple;
- C8F: no cumple.

**Falta la prueba manual en la aplicación instalada.**
