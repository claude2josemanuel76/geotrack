# GeoTrack 3.17.0 · Auditoría VIII · resultados

Auditoría VIII sobre la 3.16.0 (commit aa097e0), del 14 de diciembre de 2026. La corrección está en la rama `auditoria7`, que es la línea de trabajo.

Los casos son los proyectos sintéticos de la auditoría que usa la prueba, copiados en `test/a8/casos`. No contienen datos de obra.

La prueba propia es `test/a8/auditoria8.test.mjs`:
- en la 3.16.0 da **5/21** (con `A2_RAIZ=<copia aa097e0>`);
- en la rama da **21/21**.

## Decisiones del usuario (14 de diciembre de 2026)

- **VIII-02.** La viga de atado se calcula como viga continua exacta, en **envolvente** con el tramo interior (q·s²/10, q·s²/14 y 0,6·q·s): se toma el mayor. El cálculo exacto puede quedar por debajo de la regla anterior: en M2-21, V 501,6 frente a 531,1 kN. Con la envolvente, ningún resultado baja respecto a la 3.16.0, por si la viga tiene empalmes.
- **VIII-03.** Se mantienen las dos versiones. En producción no se comprueba el cortante de la viga de atado, y ahora se declara.

## Hallazgos

| ID | Prioridad | Qué pasaba | Corrección | Cierre |
|---|---|---|---|---|
| VIII-01 | P0 | Una Q repartida cuya suma es cero (zonas que se compensan) no activaba G sola | `hayQ` mira cada celda de la malla, no solo el total | Z30: σmáx 175 kPa > 168,75 con G y con G+Q; no cumple |
| VIII-02 | P0 | El atado se calculaba siempre con M = q·s²/10, sin extremos | Viga continua exacta con la ecuación de los tres momentos: n = L/s apoyos hacia arriba, centrados, con vuelos iguales; envolvente con el tramo interior, tomando el mayor. Sin longitud de pantalla, q·s²/10 con su alcance declarado | A1: M = 84,17 kN·m = q·a²/2; la pareja elegida lo resiste |
| VIII-03 | P0 de alcance | En producción no se comprueba el cortante de la viga y la viga aparecía como comprobada sin más | Decisión del usuario: se mantiene, y la comprobación, la nota y el resumen dicen «cortante no comprobado en esta versión» | Queda abierto a propósito: el verificador exige que A3 falle también en producción |
| VIII-04 | P1 | La distorsión solo con G+Q | Distorsión de cada estado con sus propios asientos (sin mezclar estados); se guarda la mayor con su combinación | D10000_0: β = 0,002842 con G; el aviso de servicio se mantiene |
| VIII-05 | P1 | Reacción del pilote de un estado y asiento de otro | El asiento sale del estado que manda; la traza dice la combinación y la nota declara la envolvente | P200: R = K·w con 484,84 kN y 2,424 mm |
| VIII-06 | P1 | La tabla escribía q·s/2 y se comprobaba 0,6·q·s | Un solo cortante: el de la viga continua, el mismo que se comprueba y se escribe | V = VEd comprobado |
| VIII-07 | P1 | fy = 0 se cambiaba por 275 y un hueco de −20 mm por 170 sin avisar | La validación rechaza fy ≤ 0 y hueco ≤ 0; solo el vacío es automático | A9 y A10 dan error; A5 avisa; A6 automático |
| VIII-08 | P1 | 8,40 / 1,40 daba 7 chapas | Recuento estable: `numeroApoyos` | A7: 6; A8: 7; 1.380 múltiplos y sus vecinos con 1 cm más, bien |

**Consecuencia de VIII-02.** Con vuelos de medio paso en los extremos, el arranque del vuelo (q·s²/8) gobierna casi siempre. El momento de cálculo de la viga de atado sube en torno a un 25 % respecto al tramo interior, y con él el perfil elegido. Afecta a tirantes y a codales de la pantalla. Nunca baja, por la envolvente.

## Pruebas

**Aceptación de la Auditoría VIII** (`aceptacion_VIII.mjs`, sobre la salida de la rama): **7/8**. El que no pasa es VIII-03, que queda abierto por decisión del usuario.

**Serie de selección del atado.** El guion original falla, como se esperaba: `serie_atado.mjs` afirma una selección hecha con q·s²/10, el criterio que se ha sustituido. Para generar los registros de conteo (1.380) se ha usado una copia de la serie que solo omite esa aserción. El guion original no se ha modificado.

**Prueba antigua actualizada por el cambio de criterio.** `test/anclaje.test.mjs` (apartado 16) afirmaba M = q·s²/10, M de vano = q·s²/14 y V = q·s/2. Ahora comprueba:
- apoyos centrados con vuelos iguales;
- M = máx(apoyo, vano) ≥ q·a²/2;
- V = VEd comprobado;
- un caso independiente de dos vanos sin vuelos: q·s²/8, 9/128·q·s² y 5/8·q·s.

**Auditorías anteriores**, sobre esta rama:
- VII (límites): sin divergencias;
- V: 12/12;
- VI: 8/8;
- cruce: 11/11.

**Otras series:**
- Tirantes: 1.440 casos, 922 aceptados y 0 déficits.
- Tráfico con agua, punzonamiento con el canto real, guardado y agua: sin errores.
