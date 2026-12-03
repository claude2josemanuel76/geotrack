# Auditoría de cálculo · GeoTrack 3.12.1

Fecha: 3 de diciembre de 2026.

Alcance: el motor de cálculo de los módulos de hinca (pantalla corrida y foso), muros en voladizo, zapatas y losas. No se revisan la interfaz ni el lector de estudios.

Pregunta de la auditoría: ¿lo que el programa da como solución cumple todas sus propias comprobaciones? Y si no cumple, ¿es porque no se puede o porque el programa no lo ha buscado bien? Se busca el mismo tipo de incongruencia que se corrigió en la 3.12.0 y la 3.12.1:

- una solución dimensionada que no cumple algo que el programa podía haber resuelto;
- una verificación que no coincide con el dimensionado;
- un número escrito que contradice su veredicto.

## Método

1. **Barrido de casos.** Cada caso se dimensiona con el motor real, sin la interfaz.

   | Módulo | Casos | Combinaciones |
   |---|---|---|
   | Hinca | 318 | H 3, 5 y 7 m; terreno granular, cohesivo, arcilla blanda o arena floja; agua seca, media o alta; voladizo, 1 o 2 codales, 1 o 2 tirantes; tablestaca, carril o perfil; CTE, EN 1997 (enfoques 2 y 1) y criterios GEO5; foso de 1 a 3 niveles |
   | Muros | 160 | H 2 a 6 m; plantillas T, L y L invertida; 3 terrenos; con y sin agua; dos sobrecargas; tensión admisible; talud en el trasdós |
   | Zapatas | 144 | Aislada y corrida; 3 terrenos; 3 estados de carga; con y sin agua; analítico o admisible; con y sin límite de giro |
   | Losas | 6 | Canto «a calcular»; con y sin cercos; cargas dobles; arcilla blanda; balasto bajo; canto dado |

2. **Remedio de cada «No cumple».** Para cada comprobación que no cumple, se prueba si lo que controla el programa la arreglaría: más hinca (de 0,5 a 8 m), otro perfil o el catálogo completo. Si la arregla, el dimensionado se ha quedado corto.
3. **Ida y vuelta.** Las dimensiones halladas se meten en modo verificación (manual) y se comparan los veredictos: lo verificado tiene que decir lo mismo que lo dimensionado. La verificación nunca alarga ni cambia nada, y así sigue.
4. **Contradicciones.** Se buscan las líneas del informe cuyo número escrito contradice el veredicto, como «FS = 1,50 · ≥ 1,50 · No cumple».
5. **Contraste de búsquedas.**
   - El círculo de deslizamiento de la hinca se busca otra vez con una malla 2,5 veces más fina y más amplia.
   - Las búsquedas de los muros y las zapatas se repiten con la precisión de la comprobación final.

Los guiones del barrido están en la carpeta temporal de la sesión, `auditoria2/`, y no se incluyen en el instalador.

## Resumen

| Módulo | Ida y vuelta | Contradicciones | Hallazgos |
|---|---|---|---|
| Hinca | Igual en 305 de 312 | 1 | 11 |
| Muros | Igual en 160 de 160 | 12 | 1 |
| Zapatas | Igual en 144 de 144 | 0 | 1 |
| Losas | Igual en 6 de 6 | 0 | 1 (aviso) |

Lo que está bien:

- La aritmética del motor está bien: en ninguna parte la verificación de una geometría da un resultado distinto según se llegue a ella.
- En la hinca, las 7 diferencias de ida y vuelta se explican por los hallazgos A2 y A11, más el redondeo de la longitud hacia arriba, que es favorable.
- En las losas, el canto hallado cumple y 5 cm menos ya no cumplen en los 5 casos.

Los hallazgos son de búsqueda (el dimensionado se para antes de tiempo o busca con menos precisión que la comprobación final) y de redacción del informe.

## Hallazgos

Gravedad:

- **Crítico:** el programa falla.
- **Importante:** la solución no cumple y se podía conseguir.
- **Moderado:** diferencias pequeñas que el informe convierte en un «No cumple».
- **Informe:** el veredicto es correcto, pero la línea no explica lo que pasa.

Cada hallazgo lleva su **lectura de ingeniería**: qué significa en una obra real.

### A1 · Crítico · Hinca: el cálculo se rompe si no hay perfil que aguante fuera del catálogo propio

- **Cuándo:**
  - «Limitar al catálogo propio» está desmarcado;
  - la pantalla tiene codales o tirantes;
  - ningún perfil de los catálogos llega al momento.

  En el barrido pasa en 6 pantallas de 7 m con agua alta.
- **Qué pasa:** el motor da un error (`calculo.js`, en la iteración de rigidez) en lugar de un resultado con «No cumple».
- **Corrección:** el mismo tratamiento que sin apoyos. Se enseña el perfil más resistente con «Capacidad estructural · No cumple» y un aviso de que no hay perfil que aguante.
- **Lectura de ingeniería:** no afecta a la seguridad, porque no sale ningún resultado. Pero en un caso exigente el técnico se queda sin saber cuánto le falta. El resultado útil es «el mayor perfil no llega: M = 875 frente a 287 kN·m/m»: dice enseguida que hay que añadir un nivel de apoyo o cambiar de sistema.

### A2 · Importante · Hinca: el alargamiento por estabilidad global (3.12.1) no actúa en pantallas cortas

- **Cuándo:** pantallas de 3 m en terreno granular seco con dos niveles de codales o tirantes, o con un tirante. Son 5 casos, foso incluido.
- **Qué pasa:**
  - Para buscar la hinca, el programa prueba primero con la máxima de 25 m.
  - Con 25 m el FS supera 25, y la rutina de Bishop descarta ese valor por absurdo y devuelve «sin círculo».
  - El programa lo interpreta como que tampoco cumple, no alarga la hinca y escribe: «ni alargando la tablestaca hasta 25,00 m de hinca». Es falso: con 0,5 m más cumple.
  - En uno de los casos el FS es 1,7996 y el informe dice «FS = 1,80 · ≥ 1,80 · No cumple» (ver A4).
- **Corrección:** buscar subiendo desde la hinca del equilibrio (+0,25, +0,5, +1, +2 m…) hasta el primer FS que llega, y afinar por bisección entre los dos últimos. Un círculo descartado no se toma como fallo.
- **Lectura de ingeniería:** es el mismo error que se corrigió en la 3.12.1, ahora en su caso límite. La pantalla corta con dos apoyos es justo la que acaba con la hinca mínima (1 m) y el círculo más superficial. Los 0,5 m que faltan son baratos, pero el informe recomienda cambiar el planteamiento cuando no hace falta. Ese mensaje es peor que el FS escaso.

### A3 · Importante · Hinca: la búsqueda del círculo crítico es gruesa y sobrestima el FS global

- **Qué pasa:**
  - La malla de centros del programa va de H/4 en H/4 en horizontal y de H/5 en H/5 en vertical, con radios cada 5 %, y no se afina.
  - En 178 de 312 casos el círculo pésimo cae en la fila más baja de la malla.
  - Afinando alrededor del pésimo, sin salir de la zona que ya se explora, el FS baja hasta un 2,7 %. Ejemplos:

    | Caso | FS del programa | FS afinado |
    |---|---|---|
    | H7 con un codal | 2,115 | 2,074 |
    | H7 en arcilla blanda con 2 codales | 1,811 | 1,762 |
    | H5 granular con 2 codales | 1,803 | 1,765 |

  - En **43 casos** el informe dice «Cumple» con FS de 1,80 a 1,82, y con la búsqueda afinada el FS queda entre 1,77 y 1,80.
- **Corrección:**
  - Después de la malla, afinar alrededor de los tres mejores círculos por búsqueda de patrones, reduciendo el paso a la mitad 6 veces. El módulo de muros ya lo hace con dos rondas.
  - Coste: unos 10 ms más por evaluación y unos 0,2 s más por cálculo cuando hay que alargar.
  - Se mantiene la zona explorada: centros por encima de H/5. Por debajo salen círculos casi semicirculares con salidas muy empinadas, donde el método de Bishop pierde fiabilidad.
- **Lectura de ingeniería:**
  - Un 2–3 % en el FS de Bishop es menos que la incertidumbre de los parámetros: un φ′ 2° más bajo mueve el FS en torno a un 10 %.
  - Aun así, el método tiene que encontrar su propio mínimo. Si la oficina de control o la dirección facultativa contrasta con GEO5 o Slide, encuentra el círculo de 1,77, y un informe que dice 1,81 queda en entredicho.
  - Con la corrección, la hinca de estos casos crece unos centímetros o decímetros.

### A4 · Moderado · Todos los módulos: el redondeo escribe un número que contradice el veredicto

- **Qué pasa:** un FS de 1,4988 se escribe «1,50» y el informe dice «FS = 1,50 · ≥ 1,50 · No cumple».
  - Pasa en 12 muros, en el deslizamiento.
  - Pasa en 1 pantalla, en la estabilidad global.
- **Corrección:**
  - En las comprobaciones del tipo «≥», el FS se escribe truncado a dos decimales: 1,4988 → «1,49».
  - En las del tipo «≤» (asientos, tensiones, desplazamientos), lo solicitado se redondea hacia arriba.
  - Así el número escrito nunca contradice el veredicto.
- **Lectura de ingeniería:** es el defecto que más daña la credibilidad de un informe: quien lo revisa ve un «No cumple» con los dos números iguales y sospecha de todo el cálculo. Truncar es el criterio conservador habitual en las memorias.

### A5 · Moderado · Muros: el dimensionado busca con menos precisión que la comprobación final

- **Qué pasa:**
  - El ancho de la zapata se busca integrando los empujes con un paso de 4 cm y la comprobación final usa 1 cm.
  - En 11 muros automáticos el ancho elegido pasa con 4 cm (FS 1,502–1,504) y no con 1 cm (FS 1,498–1,499).
  - Con 5 cm más de zapata cumplen todos.
- **Corrección:**
  - Antes de aceptar un ancho, confirmarlo con el paso de 1 cm y, si no pasa, subir de 5 en 5 cm.
  - La búsqueda gruesa sigue siendo rápida: solo se confirma el candidato.
- **Lectura de ingeniería:** físicamente la diferencia es nula: un 0,2 % de FS al deslizamiento. Pero es incongruente que el programa proponga un muro y en la misma pantalla diga que no cumple. Los 5 cm de zapata no se notan en el coste.

### A6 · Moderado · Zapatas: el asiento se busca con una malla rápida y se comprueba con la completa

- **Qué pasa:**
  - En una zapata corrida sobre arena floja con carga grande, el dimensionado acepta el ancho con el asiento de la malla rápida (≤ 25 mm).
  - La comprobación completa da 25,5 mm y dice «No cumple (servicio)».
  - El giro admisible tampoco entra en la búsqueda. En el barrido no ha fallado ninguno, pero puede pasar con momentos grandes.
- **Corrección:**
  - Confirmar el candidato con la malla completa y, si no pasa, ensanchar de 5 en 5 cm.
  - Añadir el giro a la condición de búsqueda cuando se fija un límite.
- **Lectura de ingeniería:** medio milímetro sobre 25 no cambia nada en la obra: el método de cálculo de asientos tiene un error del orden del ±30 %. Se corrige por coherencia, igual que A5.

### A7 · Importante · Hinca con EN 1997, enfoque 1: la longitud mostrada puede no valer para la otra combinación

- **Qué pasa:**
  - Se calculan las dos combinaciones y se enseña la que tiene más comprobaciones sin cumplir y, a igualdad, la de más hinca.
  - Si la combinación 1 falla en algo más (por ejemplo, el sifonamiento), se enseña su hinca aunque la combinación 2 pida más.
  - En 2 de 12 casos: D = 1,02 m mostrada frente a 1,27 m de la combinación 2, y 2,23 m frente a 2,59 m.
  - El veredicto global sí sale «No cumple».
- **Corrección:**
  - Tomar la mayor de las dos longitudes, redondeada a 5 cm.
  - Rehacer las dos combinaciones con esa longitud, como en una verificación.
  - Enseñar la que gobierna.
  - La hinca mostrada pasa a valer siempre para las dos.
- **Lectura de ingeniería:** el enfoque 1 exige las dos combinaciones a la vez: la longitud de proyecto es la mayor. Quien lea D = 1,02 m y la lleve a planos se queda corto un 25 % respecto a la combinación 2. Es el hallazgo con más riesgo real de los de hinca, aunque solo afecta a quien use EN 1997 con el enfoque 1.

### A8 · Informe · Tirantes: «N = 811,4 frente a 811,4 kN · No cumple» sin decir por qué

- **Qué pasa:**
  - El bulbo se dimensiona para el esfuerzo, así que N y Ra,d salen siempre iguales.
  - Cuando el tirante no cumple es por otra cosa:
    - el bulbo pasa de 10 m;
    - o atraviesa terreno flojo.
  - El motivo solo aparece en los avisos.
  - En el barrido hay 72 líneas así.
- **Corrección:**
  - La línea dice el motivo, por ejemplo «bulbo de 12,4 m > 10 m» o «bulbo en Arcilla blanda (CL)».
  - Propone la separación entre tirantes con la que el bulbo baja de 10 m. El bulbo es proporcional a la separación.
- **Lectura de ingeniería:**
  - Un bulbo de más de 10 m no se moviliza entero: lo normal es juntar los tirantes o llevarlos a un estrato mejor.
  - En terreno flojo, inclinarlos más o bajarlos.
  - El informe tiene que decir cuál de las dos cosas pasa.

### A9 · Informe · Hinca: con el catálogo propio, no se dice qué perfil de fuera valdría

- **Qué pasa:**
  - Con «Limitar al catálogo propio» marcado (por defecto), si ninguno de los perfiles propios aguanta, se enseña el mayor de ellos (OMEGA 9) con «No cumple».
  - No se dice que fuera del catálogo propio sí hay solución.
  - Pasa en 45 casos. Ejemplo: H5 granular con agua, en voladizo, donde el GU 30N cumple.
- **Corrección:** un aviso del tipo «Ninguna tablestaca del catálogo propio aguanta. Fuera de él, la más ligera que cumple es GU 30N (x kg/m²)». El programa no la elige por su cuenta: el límite lo ha puesto el usuario.
- **Lectura de ingeniería:** el técnico tiene que saber si el problema es su parque de tablestacas o el planteamiento. Son decisiones distintas: alquilar o comprar perfil frente a añadir un nivel de apoyo.

### A10 · Criterio a decidir · Hinca: el desplazamiento en cabeza no interviene en la elección del perfil

- **Qué pasa:**
  - El perfil se elige por capacidad (ELU).
  - El desplazamiento es una comprobación de servicio que se informa, pero no se busca.
  - En 66 casos el desplazamiento supera el límite:
    - en 7, un perfil más rígido lo resolvería (por ejemplo, PU 22 en lugar de ZN 31/6 en una pantalla de 3 m en voladizo);
    - en 42, ni el más rígido (hace falta un apoyo).
- **Propuesta:**
  - Siempre: sugerir en el informe el perfil más ligero que cumple también el desplazamiento.
  - Opcional: una casilla en Criterios, «Elegir el perfil también por el desplazamiento». Útil con edificios o servicios cerca. Desmarcada por defecto.
- **Lectura de ingeniería:**
  - El límite del 0,5 % de H protege lo que hay detrás de la pantalla.
  - En una excavación provisional en campo abierto se acepta más movimiento. Junto a una medianera o a una tubería, no.
  - Por eso es una decisión de proyecto y no debe imponerse siempre.

### A11 · Informe · Carriles: cuando ninguno aguanta, el dimensionado enseña el más débil

- **Qué pasa:**
  - Si ningún carril llega al momento, el dimensionado enseña el más ligero (Carril 33, 28 kN·m admisibles frente a 78 solicitados).
  - La verificación de la misma longitud enseña el más fuerte (UIC 60, 66,8 kN·m).
  - Las tablestacas ya enseñan la más fuerte.
- **Corrección:** enseñar el más fuerte con la separación mínima, como las tablestacas y como la verificación.
- **Lectura de ingeniería:** enseñando el más fuerte, el «No cumple» dice cuánto falta de verdad. Con el más débil parece que bastaría con subir de carril, y no es así.

### A12 · Informe · Losas: el hundimiento no cumple y no hay aviso

- **Qué pasa:** en arcilla blanda, la losa de 10 × 14 m da hundimiento FS 2,66 < 3,00.
  - El canto hallado es correcto para la estructura.
  - Más canto solo añade peso.
  - La línea dice «No cumple», pero no hay ningún aviso que explique que el canto no lo arregla.
- **Corrección:** un aviso del tipo «El hundimiento no depende del canto: hay que ampliar la losa, mejorar el terreno o pasar a pilotes».
- **Lectura de ingeniería:** con FS 2,66 a corto plazo en arcilla blanda, lo prudente es estudiar pilotes o una mejora del terreno. El informe debe orientar hacia ahí.

### A13 · Ya conocido · Hinca: el sifonamiento no alarga la hinca

- En 31 casos el sifonamiento no cumple y se arreglaría con 0,5 a 1 m más de hinca.
- Es la tarea siguiente que ya está decidida.
- **Lectura de ingeniería:** es el modo de fallo más peligroso del grupo: el sifonamiento es súbito y arrastra el fondo de la excavación. Tiene prioridad sobre todo lo anterior salvo A1, A2 y A7.

## Observaciones que no se proponen cambiar

- **Muros sobre arcilla blanda o con talud** (18 casos): la estabilidad global no llega y ensanchar la zapata no la arregla. El programa lo dice con un aviso.
  - **Lectura de ingeniería:** el círculo pasa por el terreno, no por el muro. Las soluciones son mejorar el terreno, drenar o rebajar el talud, y no le toca al programa elegirlas.
- **Fondo de excavación en arcillas** (43 casos, FS de 0,92 a 1,29 frente a 2,50): la fórmula del CTE (5,14·cu/σv) no depende de la hinca.
  - **Lectura de ingeniería:** si debajo hay un estrato firme, empotrar la pantalla en él es la solución clásica, y el CTE no la recoge. Se podría añadir más adelante una comprobación con empotramiento (Bjerrum-Eide o Clough). No es una incongruencia, es el límite del método normativo.
- **Viga de atado** (18 casos): ni la mayor viga del catálogo (HEB 400) aguanta.
  - **Lectura de ingeniería:** la salida es juntar los codales o tirantes o ir a una viga armada. El programa no prueba separaciones por su cuenta, y es correcto que la decisión sea del técnico.
- **EN 1997, enfoque 2:** global y fondo con FS ≥ 1,0. Es el hallazgo H1 de la auditoría 3.0.0, que se dejó como estaba porque no se usan esos enfoques. Sigue igual.

## Lectura de conjunto, con criterio de ingeniero de caminos

1. **El motor calcula bien.** La aritmética es coherente: la misma geometría da el mismo resultado se llegue por el dimensionado o por la verificación.
2. **Los fallos están en la búsqueda.** El dimensionado se para con una precisión menor que la de la comprobación (A3, A5, A6) o se salta un caso límite (A2, A7). Las diferencias físicas son pequeñas:
   - del 0,2 al 3 % en factores de seguridad;
   - unos centímetros de zapata;
   - unos decímetros de hinca.
3. **La regla que debe cumplir el programa:** lo que el programa propone tiene que pasar sus propias comprobaciones y las de un revisor independiente con el mismo método. Si no las pasa, el informe pierde valor aunque la estructura fuera segura. Un «No cumple» en la solución propuesta obliga a justificar en cada revisión de la oficina de control, y quita confianza en el resto de números.
4. **Lo que afecta de verdad a la seguridad**, por orden:
   1. sifonamiento (A13);
   2. hinca del enfoque 1 (A7);
   3. global sin alargar en pantallas cortas (A2);
   4. global sobrestimado (A3).

   A1 no afecta a la seguridad, pero deja al técnico sin resultado.
5. **Lo que afecta a la claridad del informe:** A4, A8, A9, A11 y A12. Ninguno cambia un veredicto, pero los cinco evitan que quien revise saque conclusiones equivocadas.
6. **La verificación se mantiene en todo:**
   - Ninguna corrección toca el modo verificación: nunca alarga, nunca cambia el perfil dado y comprueba exactamente lo que el usuario introduce.
   - Las correcciones solo hacen que el dimensionado proponga algo que su propia verificación da por bueno.
   - La ida y vuelta (dimensionar → verificar lo mismo → mismo veredicto) se añadiría a `npm test` como prueba permanente.

## Correcciones propuestas

| Orden | Hallazgo | Cambio | Cambia resultados |
|---|---|---|---|
| 1 | A1 | Sin perfil que aguante, «No cumple» en lugar de error | Solo donde antes fallaba |
| 2 | A2 | Búsqueda de la hinca por global subiendo desde el equilibrio | Pantallas cortas: +0,5 m |
| 3 | A3 | Afinado local del círculo crítico | Hinca algo mayor en ~14 % de los casos |
| 4 | A7 | Enfoque 1: longitud máxima de las dos combinaciones | Solo EN 1997, enfoque 1 |
| 5 | A4 | FS truncado y solicitación redondeada hacia arriba | Solo la escritura |
| 6 | A5, A6 | Confirmar el candidato con la precisión final | Muros y zapatas: +5 cm ocasionalmente |
| 7 | A8, A9, A11, A12 | Motivo en la línea y avisos con la salida | Solo el informe |
| 8 | A10 | Sugerencia de perfil por desplazamiento; casilla opcional | Solo con la casilla |
| 9 | A13 | Alargar la hinca por sifonamiento | Solo donde el sifonamiento no llegaba |

Cada corrección irá con su prueba en `npm test` y se volverá a pasar este barrido antes de empaquetar.

## Correcciones aplicadas

Aplicadas las nueve correcciones sobre la 3.12.1; salen juntas en la 3.12.2.

| Hallazgo | Qué se ha hecho |
|---|---|
| A1 | Si ningún perfil aguanta, el cálculo no se rompe: se muestra el más resistente con «No cumple» y un aviso que dice que ningún perfil del catálogo cumple. |
| A2 | La hinca por estabilidad global se busca subiendo desde la del equilibrio (+0,25, +0,5, +1, +2 m…) y luego se afina por bisección. |
| A3 | El círculo crítico se afina alrededor de los tres mejores de la malla, reduciendo el paso a la mitad seis veces. |
| A4 | Lo que se compara con «≥» se escribe truncado; lo que se compara con «≤», redondeado hacia arriba. Vale para todos los módulos: líneas de comprobación, panel, nota de cálculo y dibujos. Las dos cifras de cada comprobación («N frente a Nb,Rd», «Vd frente a VRd,c», «e frente a B/6»…) se escriben juntas. Si el redondeo conservador las cruzaría, se añaden decimales: un codal con N = Nb,Rd = 246,24 kN ya no sale como «246,3 frente a 246,2 · Cumple». El panel y la nota de cálculo escriben las mismas cifras que la línea. |
| A5 | Muros: cada ancho candidato se confirma con la misma precisión que la comprobación final. |
| A6 | Zapatas: tras la búsqueda rápida, el ancho se confirma con el asiento y el giro completos y se amplía de 5 en 5 cm si hace falta. |
| A7 | Enfoque 1: la hinca es la mayor de las dos combinaciones, las dos se comprueban con la misma pantalla y el aviso dice cuál gobierna. |
| A8 | Tirantes: la línea dice por qué no cumple y qué separación lo arreglaría. |
| A9 | Con el catálogo propio, el aviso nombra el perfil de fuera que sí valdría y la casilla que hay que desmarcar. |
| A10 | Casilla opcional en Material: «Elegir el perfil también por el desplazamiento». Desmarcada (por defecto), el resultado no cambia y un aviso sugiere el perfil que cumpliría. Marcada, se adopta ese perfil. |
| A11 | Carriles: si ninguno aguanta, se muestra el de más módulo resistente, con aviso. |
| A12 | Losas: aviso cuando el hundimiento no llega y más canto no lo arregla. |
| A13 | Al dimensionar, si el sifonamiento no llega, la hinca se alarga hasta que llegue, igual que con la estabilidad global: se sube desde la del equilibrio, se afina por bisección y la longitud se redondea a 5 cm. Si lo piden las dos, se adopta la mayor y se comprueba que con ella lleguen ambas. El panel («por sifonamiento»), la línea del equilibrio y la nota de cálculo dicen cuál gobierna y con qué FS se partía. Si ni con la hinca máxima llega, aviso con la salida (rebajar el agua del trasdós, empotrar en un estrato impermeable o lastrar el fondo). Al verificar una longitud dada no se alarga. |

### Barrido repetido con el motor corregido

Mismos casos que el barrido de la auditoría.

| Comprobación | Antes | Después |
|---|---|---|
| Hinca: cálculos que terminan en error | 6 | 0 |
| Hinca: número escrito que contradice el veredicto | 1 | 0 |
| Hinca: global sin alargar pudiendo arreglarse | 5 | 0 |
| Hinca: «cumple» con la malla del programa y no con una malla fina | 43 | 0 |
| Hinca: diferencias dimensionar → verificar (de 318) | 7 | 1 (*) |
| Enfoque 1: la hinca mostrada vale para las dos combinaciones | 10 de 12 | 12 de 12 |
| Muros: número escrito que contradice el veredicto | 12 | 0 |
| Muros: dimensionados que cumplen todo | 74 | 80 |
| Zapatas: dimensionado «bueno» que luego no cumple | 2 | 0 |
| Losas: incoherencias | 0 | 0 |
| Todos: «A frente a B · Cumple» con A > B escrito (comprobador ampliado) | — | 0 |
| Hinca: sifonamiento «No cumple» que se arreglaba con más hinca (A13) | 29 | 0 |

(*) La única diferencia es favorable. Al verificar, la separación redondeada de 0,48 a 0,45 m quita un sifonamiento justo.

El último barrido usa el comprobador ampliado, que también revisa las parejas «A frente a B» en las líneas que cumplen. Sin errores ni contradicciones en 318 casos de hinca, 304 de muros y zapatas y 6 de losas.

Con A13 (barrido v4, los mismos 318 casos de hinca):
- sin errores ni contradicciones; la ida y vuelta, sin diferencias;
- 29 hincas más largas por el sifonamiento y ninguna más corta; 16 casos pasan de «No cumple» a cumplir todo;
- el sifonamiento ya no falla en ningún caso.

Sin cambio:
- Los muros con estabilidad global sin resolver (18 casos) siguen con su aviso.

### Pruebas permanentes

`npm test` incluye ahora `test/coherencia.test.mjs`, con 51 comprobaciones:
- escritura de cifras, sola y en pareja;
- ninguna línea que cumpla puede escribir «A frente a B» con A > B;
- perfil que no aguanta;
- avisos de catálogo;
- global en pantallas cortas;
- círculo crítico frente a malla fina;
- enfoque 1;
- motivo del tirante;
- carriles;
- desplazamiento con y sin la casilla;
- ida y vuelta en 32 casos de hinca;
- foso de dos niveles;
- muros, zapatas y losa;
- sifonamiento: alarga al dimensionar, no al verificar, y avisa cuando con hinca no se arregla.

Pasan las 17 baterías.

Las cifras de este informe proceden del barrido automático y de la lectura del código. No sustituyen la revisión y firma del técnico responsable de cada proyecto.
