/* ============================================================
   HINCA Suite · Temas de la ayuda
   ------------------------------------------------------------
   La ayuda del menú, por módulos y con una parte general. Cada
   tema es una lista de bloques: párrafos (p), listas (l), pares
   de definición (d) y avisos (nota). El texto es el del manual,
   resumido para consultarlo con el programa abierto.
   ============================================================ */

export const TEMAS = [
  /* ---------------- general ---------------- */
  { id: 'pantalla', grupo: 'General', t: 'La pantalla de trabajo', b: [
    { p: 'Todos los módulos se manejan igual. La pantalla tiene seis partes:' },
    { d: [
      ['Barra superior', 'Versión, botón Módulos (vuelve al inicio, Ctrl+M), módulo y obra, botón Ayuda y, a la derecha, Calcular · F9 / Calculado.'],
      ['Pasos (izquierda)', 'Los apartados de datos en el orden en que conviene rellenarlos. Se puede ir y volver tantas veces como se quiera.'],
      ['Vistas (pestañas)', 'Dibujos, mapas y la nota de cálculo. Se actualizan con los datos.'],
      ['Zona de datos (abajo)', 'Los campos del paso elegido, con una explicación gris debajo de cada apartado. Tiene su propia barra de desplazamiento.'],
      ['Panel de resultados (derecha)', 'Bloques con ✓ Cumple o ✖ No cumple, los valores principales y cada comprobación con lo obtenido y lo exigido.'],
      ['Barra de estado (abajo)', 'Catálogos cargados y la ruta del proyecto, o «Sin guardar».'],
    ] },
    { nota: 'Si cambias un dato, el botón pasa a «Calcular · F9»: los resultados que ves son de los datos anteriores hasta que calcules.' },
  ] },
  { id: 'trabajar', grupo: 'General', t: 'Cómo se trabaja', b: [
    { l: [
      'Elige el módulo en la pantalla de inicio (o con el botón Módulos).',
      'Rellena los pasos de arriba abajo. Todos traen valores de partida razonables: cambia los que no valgan.',
      'Pulsa F9 para calcular.',
      'Revisa el panel de resultados: si algo no cumple, la comprobación dice cuánto falta.',
      'Mira las vistas para comprobar que la geometría, el terreno y el agua están como esperas.',
      'Guarda (Ctrl+S) y exporta la nota de cálculo a PDF (Ctrl+P).',
    ] },
    { nota: 'Números con decimales: vale la coma o el punto.' },
  ] },
  { id: 'atajos', grupo: 'General', t: 'Menús y atajos', b: [
    { d: [
      ['F1', 'Esta ayuda.'], ['F9', 'Calcular.'], ['Ctrl+M', 'Pantalla de módulos.'], ['Ctrl+N', 'Proyecto nuevo del módulo activo.'],
      ['Ctrl+O', 'Abrir un proyecto .hinca (cambia solo de módulo).'], ['Ctrl+S', 'Guardar.'], ['Ctrl+Shift+S', 'Guardar como (variantes).'],
      ['Ctrl+P', 'Exportar la nota de cálculo a PDF.'], ['F5', 'Recargar los catálogos.'], ['Ctrl+Z / Ctrl+Y', 'Deshacer y rehacer en los campos.'],
      ['Ctrl+ + / Ctrl+ −', 'Acercar y alejar toda la pantalla.'], ['F11', 'Pantalla completa.'],
    ] },
    { p: 'Archivo: módulos, nuevo, abrir, importar estudio geotécnico, guardar, guardar como, exportar a PDF. Catálogos: abrir tu carpeta de catálogos y recargarlos. Ayuda: esta ayuda, actualizar desde un archivo .hiu y acerca de.' },
  ] },
  { id: 'ayudaFlotante', grupo: 'General', t: 'La ayuda de cada campo', b: [
    { p: 'Deja el ratón quieto tres segundos sobre cualquier campo (un dato, un coeficiente, una casilla, una celda de una tabla) y aparece un recuadro con lo que es y lo que hace en el cálculo. Se quita al mover el ratón, al hacer clic o al escribir.' },
    { p: 'Se puede apagar y encender con la casilla de abajo de esta ventana. Todos los campos de cada módulo están también en su tema, en «Campos», y se encuentran con el buscador.' },
  ] },
  { id: 'proyectos', grupo: 'General', t: 'Proyectos', b: [
    { p: 'Cada proyecto es un archivo .hinca con todos los datos de un elemento: una pantalla, un foso, un muro, una losa o una zapata. Los resultados no se guardan: se recalculan al abrir con la versión que tengas.' },
    { p: 'El paso Obra (obra, cliente, emplazamiento, expediente, nº de nota, redactor, fecha y elemento) solo sirve para la cabecera de la nota; no cambia el cálculo.' },
    { nota: 'Los proyectos de versiones anteriores se abren solos y se convierten al formato actual. Guárdalos de nuevo para conservarlo. Un proyecto guardado con una versión nueva puede no abrirse en una anterior.' },
  ] },
  { id: 'terreno', grupo: 'General', t: 'El terreno', b: [
    { p: 'El paso Terreno es igual en todos los módulos. Los estratos se escriben de arriba abajo; el último se prolonga hasta donde haga falta.' },
    { d: [
      ['Añadir estrato', 'Con un suelo del desplegable de la biblioteca (unos 47 suelos típicos y los tuyos). Son valores de partida: sustitúyelos por los del estudio.'],
      ['Ficha…', 'Todos los parámetros del suelo, en los grupos de GEO5: identificación, datos básicos, reposo (K0), levantamiento, sin drenaje, deformabilidad. «Tomar del catálogo» copia uno de la biblioteca; «Guardar en mi catálogo» lo guarda en «Suelos propios».'],
      ['Importar estudio geotécnico…', 'Lee la tabla de estratos de un PDF (también escaneado, con «Leer las páginas como imagen»). Las celdas en ámbar llevan aviso: pasa el ratón para ver de dónde sale cada valor. Si falla, pega la tabla a mano.'],
      ['Forma del trasdós', 'En hinca y muros: horizontal, talud, talud y meseta, o berma, talud y meseta.'],
      ['Fichas de cimentación', 'El terreno, el agua y la σadm de una zapata calculada («Guardar ficha»), para traerlos a muros y losas sin escribirlos otra vez.'],
    ] },
    { nota: 'Revisa siempre lo importado: la responsabilidad de los parámetros es del redactor.' },
  ] },
  { id: 'catalogos', grupo: 'General', t: 'Catálogos y actualizaciones', b: [
    { p: 'Catálogos › Abrir mi carpeta de catálogos: ahí van tus perfiles, suelos y vehículos propios. Cualquier .json de esa carpeta se carga al arrancar (F5 recarga sin cerrar). Un perfil propio con el mismo nombre que uno de fábrica lo sustituye.' },
    { p: 'Los suelos guardados desde la ficha van a suelos-propios.json; los vehículos guardados desde el paso Tráfico de las losas, a vehiculos-propios.json.' },
    { p: 'Las versiones nuevas llegan como un archivo .hiu firmado: Ayuda › Actualizar desde archivo…, elegir el .hiu y Actualizar ahora.' },
  ] },

  /* ---------------- hinca ---------------- */
  { id: 'hinca', grupo: 'Módulos', modulo: 'hinca', t: 'Hinca · muros pantalla', b: [
    { p: 'Pantallas hincadas de tablestacas, carriles o perfiles, en voladizo o con codales y tirantes. Da la hinca, el perfil, los esfuerzos, la deformada, la estabilidad global, el sifonamiento y el fondo de excavación. Con «Tipo de cálculo: Foso» calcula recintos cerrados (tema siguiente).' },
    { h: 'Pasos' },
    { d: [
      ['Obra', 'Tipo de cálculo (pantalla corrida o foso) y los datos de la nota.'],
      ['Geometría', 'Altura libre H, longitud de pantalla y forma del terreno del trasdós.'],
      ['Terreno', 'Estratos con γ, γsat, φ′, c′, cu, N SPT, δ y kh.'],
      ['Agua', 'Nivel freático en el trasdós y bajo el fondo: su diferencia da el sifonamiento. Con «Tener en cuenta el sifonamiento» desmarcada, su FS se da solo como información.'],
      ['Cargas', 'Sobrecarga en el trasdós, empuje activo mínimo en cohesivos, grieta con agua.'],
      ['Codales y tirantes', 'Apoyos por niveles: codal o tirante, con su cota, rigidez y datos; viga de atado. Sin apoyos, voladizo.'],
      ['Material', 'Tablestacas, carriles (solo en cohesivos sin agua) o perfiles; acero y γM.'],
      ['Verificación', 'Dimensionar (el programa busca la hinca y el perfil) o verificar una solución dada.'],
      ['Criterios', 'CTE, Eurocódigos 7 y 3, GEO5 o criterios del redactor, con sus coeficientes.'],
    ] },
    { h: 'Vistas' },
    { p: 'Sección transversal, perspectiva 3D, esfuerzos y deformada, estabilidad global, sección del perfil y nota de cálculo.' },
    { h: 'Lo que el programa alarga solo' },
    { p: 'Cada codal o tirante de más acorta la hinca que pide el equilibrio, y el círculo de estabilidad global, que pasa bajo la punta, empeora. Al dimensionar, si la global no llega, la hinca se alarga de 5 en 5 cm de longitud hasta cumplir; el panel lo indica con «por estabilidad global» y da también la hinca del equilibrio.' },
    { p: 'Lo mismo con el sifonamiento: si el agua del trasdós está más alta que la del intradós y la hinca del equilibrio deja un camino de agua demasiado corto, la hinca se alarga hasta que el FS frente al sifonamiento llegue a lo exigido; el panel lo indica con «por sifonamiento». Si lo piden las dos, se adopta la mayor y se dice cuál gobierna.' },
    { p: 'Con tirantes, si el bloque de Kranz (estabilidad del conjunto anclado) no llega a 1,30 en obra provisional o 1,50 en definitiva, se alarga la longitud libre del tirante que falla de 0,5 en 0,5 m; el panel lo indica con «alargada por Kranz».' },
    { p: 'Con EN 1997 y el enfoque 1, las dos combinaciones se comprueban con la misma pantalla: la longitud de la que pide más hinca, la menor de las dos separaciones y la tablestaca más resistente. El panel lo indica con «común a las dos combinaciones».' },
    { p: 'Al verificar una longitud dada no se alarga la hinca: lo que no llegue sale «No cumple».' },
    { h: 'La elección del perfil' },
    { p: 'El perfil se elige por resistencia: el más ligero que aguanta el momento, del catálogo propio si está marcada «Limitar la elección automática al catálogo propio». Si ninguno aguanta, se enseña el más resistente con «No cumple» y un aviso; si el límite es el catálogo propio, el aviso dice qué perfil de fuera valdría.' },
    { p: 'El desplazamiento en cabeza es de servicio. Si no llega, el programa dice qué perfil más rígido lo cumpliría. Con «Elegir el perfil también por el desplazamiento» marcada en el paso Material (útil con edificios o servicios cerca), lo adopta y lo explica en un aviso.' },
    { h: 'Si no cumple' },
    { l: ['Momento excesivo: deja dimensionar o elige un perfil mayor.', 'Mucho movimiento en cabeza: un perfil más rígido (la casilla de Material) o un codal o un tirante cerca de la coronación.',
          'Tirante: la línea dice el motivo. Bulbo de más de 10 m: juntar los tirantes; bulbo en terreno flojo: inclinarlo más o bajarlo.',
          'Sifonamiento: al dimensionar se alarga la hinca sola; si ni así llega, rebajar el agua del trasdós (pozos) o empotrar la pantalla en un estrato impermeable. Si el proyecto lo justifica, se puede dejar de tener en cuenta en el paso Agua.', 'Estabilidad global: al dimensionar se alarga sola; si ni así llega, reducir la excavación, la sobrecarga o el agua.'] },
    { nota: 'Con la metodología GEO5 los resultados coinciden con los de GEO5 (diferencias menores del 2 % en los casos contrastados).' },
  ] },
  { id: 'foso', grupo: 'Módulos', modulo: 'hinca', t: 'Hinca · fosos', b: [
    { p: 'Recinto rectangular de tablestacas con viga de coronación (anillo) que arriostra la cabeza. Se elige en el paso Obra con «Tipo de cálculo: Foso».' },
    { d: [
      ['Foso', 'Altura libre H, luces B y L, viga de coronación (cota, acero, perfil) y arriostramiento interior: solo el anillo o codales que cruzan.'],
      ['Niveles inferiores', '«Añadir nivel» pone otro anillo de viga de reparto más abajo, con su cota, su perfil y, si se quiere, sus codales. Hay tantos como haga falta; «Quitar» elimina uno.'],
      ['Resto de pasos', 'Terreno, agua, cargas, material, verificación y criterios, como en la pantalla.'],
      ['Verificación', 'Dimensionar (el programa busca la hinca) o verificar una longitud de tablestaca que das tú.'],
      ['Vistas', 'Las de la pantalla y la planta del foso, con el anillo y los codales a escala. Con varios niveles la planta enseña el más cargado, y la sección y la perspectiva, todos.'],
    ] },
    { h: 'Codales de celosía' },
    { p: 'Un codal largo no lo resiste ningún perfil laminado: pandea por su eje débil, que tiene poco radio de giro. Para esos casos hay un catálogo de celosías planas, de la P500 (dos IPE 200) a la P1200 (dos IPE 600). Van tumbadas: dos cordones IPE, uno a cada lado, con el alma vertical, y diagonales de angular en el plano horizontal. Como último recurso, para los codales más largos, hay celosías cuadradas, de la C300 a la C1400: cuatro angulares en las esquinas y diagonales en las cuatro caras.' },
    { d: [
      ['Automático', 'El laminado más ligero que no pandea; si ninguno llega, la celosía plana más ligera que cumple, y si tampoco, la cuadrada más ligera que cumple. Cuando no va en laminado, se avisa.'],
      ['Siempre en celosía', 'La celosía plana más ligera que cumple, aunque un laminado valga; si ninguna plana llega, o el codal es corto para ellas, la cuadrada. Si es tan corto que ninguna celosía tiene tres recuadros, va laminado y se avisa.'],
      ['Un perfil o una celosía', 'Se calcula con el que se elija.'],
      ['Celosía plana del codal', 'Tumbada, por defecto, o de pie. Se elige en cada nivel y vale para las celosías planas de ese nivel.'],
    ] },
    { p: 'En su plano la celosía se comprueba como barra compuesta según EN 1993-1-1, 6.4: imperfección L/500 (en la cuadrada, también el peso propio), momento de segundo orden con la carga crítica y la rigidez a cortante de las diagonales, el cordón más comprimido a pandeo entre nudos y la diagonal con su cortante. En la plana, tumbada, el ancho de la celosía recoge el pandeo horizontal; en vertical, el cordón más comprimido pandea con toda la longitud del codal por su eje fuerte y lleva la mitad del peso propio; casi siempre es lo que manda. La cuadrada es igual en las dos direcciones y no tiene ese pandeo: el angular más comprimido se comprueba entre nudos por su radio de giro mínimo. El panel da el axil del codal frente a su axil útil y cada pieza; la nota, todas las cifras.' },
    { nota: 'Solo se usan como codales del foso, nunca como vigas ni en la pantalla corrida. Se pueden añadir celosías propias con un archivo .json en la carpeta de catálogos del usuario, con el mismo formato que celosias.json.' },
    { h: 'Varios niveles de arriostramiento' },
    { p: 'La pared se calcula con todos los niveles como apoyos rígidos, con la excavación terminada. A cada nivel le llega la mayor de dos cargas: la reacción del modelo elástico y el reparto por áreas tributarias, con una rótula en el fondo de la excavación para el último nivel. Con escuadras, los codales se reparten en vanos iguales entre ellas. Con esa carga se dimensionan su anillo y sus codales.' },
    { nota: 'No se comprueban las fases intermedias, cuando se excava por debajo de un nivel antes de colocar el siguiente. En excavaciones profundas conviene revisar aparte la fase de mayor voladizo.' },
    { h: 'La hinca y la estabilidad global' },
    { p: 'Cuantos más niveles, menos hinca pide el equilibrio de la pared. Pero el círculo de deslizamiento pasa por debajo de la punta, así que una tablestaca más corta tiene menos estabilidad global. Al dimensionar, si la hinca del equilibrio no llega a la estabilidad global exigida, el programa la alarga (de 5 en 5 cm de longitud) hasta cumplir y lo dice en el panel: «por estabilidad global». Con agua, igual con el sifonamiento: «por sifonamiento».' },
    { p: 'Al verificar una longitud dada no se alarga nada: si la global o el sifonamiento no llegan, sale «No cumple».' },
  ] },

  /* ---------------- muros ---------------- */
  { id: 'muro', grupo: 'Módulos', modulo: 'muro', t: 'Muros en voladizo', b: [
    { p: 'Muros de hormigón armado en ménsula: dimensiones de zapata y alzado, estabilidad (vuelco, deslizamiento, hundimiento, estabilidad global), esfuerzos y armado con su plano.' },
    { h: 'Pasos' },
    { d: [
      ['Geometría', 'Dimensiones automáticas (por menor coste) o manuales; altura, espesores, puntera, diente y forma del trasdós.'],
      ['Terreno', 'Estratos; «Traer los estratos» de una ficha de cimentación.'],
      ['Agua', 'En el trasdós y delante.'],
      ['Cargas', 'Sobrecarga, franja cargada y cargas en coronación (N, H, M).'],
      ['Material', 'Hormigón, acero, exposición, recubrimientos y diámetros.'],
      ['Criterios', 'Coeficientes de seguridad, comprobación del terreno, empujes, rozamiento en la base y armado.'],
    ] },
    { h: 'Vistas' },
    { p: 'Sección del muro, perspectiva 3D (arrastra para girar, rueda para acercar, doble clic para volver), fuerzas y estabilidad, plano de armado, esfuerzos y nota.' },
  ] },

  /* ---------------- losas ---------------- */
  { id: 'losa', grupo: 'Módulos', modulo: 'losa', t: 'Losas de cimentación', b: [
    { p: 'Losa sobre terreno elástico (Winkler-Pasternak) por elementos finitos: asientos, presiones, momentos, punzonamiento, armado simplificado y plano de armado. Comprueba un canto dado o calcula el menor que cumple.' },
    { h: 'Pasos' },
    { d: [
      ['Planta', 'Forma (rectangular, L, T, U o contorno), medidas, canto, profundidad, malla, huecos y zonas de canto (recrecidos).'],
      ['Terreno', 'Estratos con E, ν y, en arcillas, Cc, e0 y OCR; nivel freático (subpresión).'],
      ['Subsuelo', 'C1 y C2 del perfil (recomendado), dados, balasto o ensayo de placa; sin tracciones; pilotes.'],
      ['Cargas', 'Repartida, pilares (con momentos y cortantes), muros (rígidos con t y hw) y zonas cargadas.'],
      ['Tráfico', 'Vehículos que circulan por encima (tema siguiente).'],
      ['Material', 'Hormigón, acero, exposición, recubrimientos, cercos de punzonamiento y diámetros.'],
      ['Criterios', 'Acciones, σadm, asiento y distorsión, ψ2, momentos bajo apoyos y esquema de armado.'],
    ] },
    { h: 'Armado' },
    { p: 'El más sencillo que no pase del acero del más ajustado más el porcentaje admitido (25 %): misma malla en las dos caras, una por cara, malla con refuerzo, o por capas. Siempre igual en x y en y.' },
    { h: 'Vistas' },
    { p: 'Planta, sección transversal, asientos, momentos, presiones, tráfico, cortes, armado, plano de armado y nota.' },
    { nota: 'En las esquinas entrantes y en las de huecos y recrecidos el modelo da picos que no son reales: se toma el momento a una distancia igual al canto, como en la cara de los pilares.' },
  ] },
  { id: 'trafico', grupo: 'Módulos', modulo: 'losa', t: 'Losas · tráfico rodado', b: [
    { p: 'Camiones, carretillas, grúas o cualquier vehículo sobre la losa. Cada vehículo se coloca en todas las posiciones en que cabe (en x y en y, en los dos sentidos) y en cada punto se toma lo peor: momentos y armado, fisuración, cortante, presión sobre el terreno y punzonamiento bajo las ruedas y en los pilares con ruedas al lado.' },
    { d: [
      ['Activar', 'Paso Tráfico › «Comprobar el tráfico rodado sobre la losa».'],
      ['Catálogo', '34 vehículos: modelos del CTE, del Eurocódigo y de la IAP-11; camiones y autobuses; bomberos; carretillas FL1 a FL6; equipos de almacén; maquinaria de obra; grúas, estabilizadores y plataformas.'],
      ['Vehículo propio', 'Por ejes (vía, gemelas, huellas) o por huellas libres (orugas, estabilizadores…). «Guardar en mi catálogo» para otros proyectos.'],
      ['φ, ψ2 y q', 'Impacto (1 en los de norma, 1,2 real, 1,4/2,0 carretillas), parte en la casi permanente y repartida que va con el vehículo.'],
      ['Por dónde circulan', 'Sentido, distancia al borde, pavimento, paso entre posiciones y zonas de circulación. Ni ruedas ni gálibo pisan pilares o muros.'],
      ['Resultados', 'Bloque «El tráfico» del panel, vista Tráfico (a momento abajo, b arriba, c presión, d punzonamiento), envolventes en Momentos y Presiones, y tres hojas en la nota.'],
    ] },
    { nota: 'No entran los asientos, la distorsión ni la consolidación (son de las cargas que se quedan), ni el frenado. Bajo las ruedas no se admiten cercos: si no basta el hormigón, hace falta más canto.' },
  ] },

  /* ---------------- zapatas ---------------- */
  { id: 'zapata', grupo: 'Módulos', modulo: 'zapata', t: 'Zapatas', b: [
    { p: 'Zapatas aisladas y corridas: hundimiento, deslizamiento, vuelco, excentricidad, asiento, giro, armado y punzonamiento, con dimensionado automático. La capacidad portante se guarda en una ficha para muros y losas.' },
    { d: [
      ['Geometría', 'Tipo, dimensiones automáticas o dadas, profundidad, pilar o muro, relleno y relación L/B.'],
      ['Terreno', 'Estratos y nivel freático; «Traer el terreno» de una ficha.'],
      ['Cargas', 'Casos con N, Mx, My, Hx, Hy permanentes y variables. Cada caso se comprueba también sin el axil variable.'],
      ['Material y Criterios', 'Hormigón, acero, recubrimiento; comprobación del terreno, seguridades, asiento y giro admitidos.'],
      ['Ficha', '«Guardar ficha» y «Exportar…» en el panel de resultados.'],
    ] },
    { nota: 'Módulo en pruebas: contrasta los resultados antes de usarlos en un proyecto.' },
  ] },
];
