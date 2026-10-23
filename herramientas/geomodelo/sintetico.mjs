/* ============================================================
   Informes geotécnicos sintéticos para entrenar el modelo
   ------------------------------------------------------------
   Con unos pocos informes reales el modelo aprendería el estilo de
   unos pocos laboratorios. Esto fabrica páginas con la VARIEDAD de
   los informes de verdad —fichas por unidad con la tabla en
   vertical, listas con viñetas, bloques de parámetros recomendados,
   prosa, columnas de sondeo, el nivel freático dicho de veinte
   maneras— y, sobre todo, con los ERRORES que hay que aprender a no
   cometer: la densidad seca no es el peso específico, el N20 del
   penetrómetro no es el N del SPT, la fórmula de Brinch-Hansen
   habla del ángulo de rozamiento sin dar ninguno.

   También mete ruido de OCR: acentos que se caen, «º» leída como
   «o», comas por puntos, etiqueta y valor partidos en dos renglones.

   Cada renglón sale con su etiqueta, que aquí sí es exacta.
   ============================================================ */

export function crearAzar(semilla = 1) {
  let s = semilla >>> 0 || 1;
  const r = () => ((s = (Math.imul(s, 1664525) + 1013904223) >>> 0) / 4294967296);
  r.int = (a, b) => a + Math.floor(r() * (b - a + 1));
  r.de = xs => xs[Math.floor(r() * xs.length)];
  r.si = p => r() < p;
  return r;
}

const ROMANOS = ['I', 'II', 'III', 'IV', 'V', 'VI', 'VII', 'VIII'];
const SUELOS = [
  { n: 'Tierra vegetal', dr: 'gran', g: [15, 17], phi: [18, 24], c: [0, 5] },
  { n: 'Rellenos antrópicos', dr: 'gran', g: [15, 18.5], phi: [20, 28], c: [0, 2] },
  { n: 'Rellenos antrópicos heterogéneos', dr: 'gran', g: [15, 18], phi: [20, 26], c: [0, 0] },
  { n: 'Arenas limosas', dr: 'gran', g: [17.5, 19.5], phi: [26, 32], c: [0, 5], N: [6, 25] },
  { n: 'Arenas finas', dr: 'gran', g: [17, 19], phi: [28, 33], c: [0, 0], N: [8, 30] },
  { n: 'Gravas arenosas', dr: 'gran', g: [19.5, 21.5], phi: [33, 38], c: [0, 0], N: [20, 50] },
  { n: 'Gravas en matriz areno-arcillosa', dr: 'gran', g: [19.5, 22], phi: [30, 36], c: [0, 10], N: [15, 45] },
  { n: 'Arcillas limosas', dr: 'coh', g: [18.5, 20.5], phi: [18, 26], c: [5, 25], cu: [25, 120], N: [5, 20] },
  { n: 'Arcillas margo-arenosas', dr: 'coh', g: [19.5, 21], phi: [20, 28], c: [10, 40], cu: [80, 250], N: [15, 45] },
  { n: 'Limos arcillosos', dr: 'coh', g: [18, 20], phi: [22, 28], c: [5, 20], cu: [30, 100], N: [6, 20] },
  { n: 'Margas', dr: 'coh', g: [20, 22.5], phi: [24, 30], c: [20, 60], cu: [150, 400], N: [30, 50] },
  { n: 'Arcillas rojizas duras', dr: 'coh', g: [20, 21.5], phi: [22, 28], c: [15, 40], cu: [100, 300], N: [25, 50] },
];

/* ---------- ruido de OCR ---------- */
function ocr(t, az) {
  if (!az.si(0.12)) return t;
  let s = t;
  if (az.si(0.5)) s = s.normalize('NFD').replace(/[̀-ͯ]/g, '');
  if (az.si(0.3)) s = s.replace(/º/g, az.de(['o', '°', ' º', '']));
  if (az.si(0.25)) s = s.replace(/(\d),(\d)/g, '$1.$2');
  if (az.si(0.15)) s = s.replace(/l/g, () => (az.si(0.1) ? '1' : 'l'));
  if (az.si(0.15)) s = s.replace(/ /g, () => (az.si(0.06) ? '' : ' '));
  if (az.si(0.1)) s = s.replace(/[φϕ]/g, az.de(['ф', 'o', '(p', '']));
  if (az.si(0.1)) s = s.replace(/γ/g, az.de(['y', '7', 'Y', '']));
  return s;
}

const coma = x => String(x).replace('.', ',');
const red = (x, d = 2) => Math.round(x * 10 ** d) / 10 ** d;
const entre = (az, [a, b]) => a + (b - a) * az();

/* ---------- cómo se dice cada valor ---------- */
function valorPeso(az, kN) {
  const u = az.de(['t/m3', 't/m3', 'kN/m3', 'g/cm3', 'gr/cm3', 'T/m3', 'kN/m³', 't/m³']);
  const k = /kn/i.test(u) ? 1 : 1 / 9.81;
  const v = kN * k;
  const d = /kn/i.test(u) ? 1 : 2;
  if (az.si(0.35)) return { txt: `${coma(red(v - 0.1 * k * 10 / 10, d))} – ${coma(red(v + 0.1 * k * 10 / 10, d))}`, u };
  return { txt: coma(red(v, d)), u };
}
function valorPresion(az, kPa) {
  const u = az.de(['kPa', 'kN/m2', 'Kp/cm2', 'kg/cm2', 't/m2', 'kp/cm²', 'T/m2', 'kPa']);
  const k = /kpa|kn/i.test(u) ? 1 : /cm/i.test(u) ? 1 / 98.07 : 1 / 9.81;
  const v = kPa * k;
  const d = /kpa|kn/i.test(u) ? 0 : 2;
  if (kPa === 0 && az.si(0.4)) return { txt: az.de(['0', '0,0', '≤ 0,00', '0,00']), u };
  if (az.si(0.3)) return { txt: `${coma(red(v, d))} – ${coma(red(v * 1.6, d))}`, u };
  return { txt: coma(red(v, d)), u };
}
function valorAngulo(az, g) {
  const a = Math.round(g);
  return az.si(0.35) ? `${a} – ${a + az.int(2, 5)}º` : `${a}º`;
}

const ETIQ = {
  g: ['Densidad aparente', 'Densidad aparente del terreno', 'Densidad natural', 'Peso específico aparente',
      'Peso específico natural', 'Peso específico (γ)', 'Densidad (γ)', 'γ', 'γap', 'Peso unitario', 'Densidad húmeda',
      'Peso específico', 'Densidad'],
  gs: ['Densidad saturada', 'Peso específico saturado', 'γsat', 'Densidad saturada (γsat)'],
  phi: ['Ángulo de rozamiento interno', 'Ángulo de fricción (φ) estimado', 'Rozamiento interno (φ’)', 'φ’', 'φ',
        'Ángulo de rozamiento interno (φ)', 'Fricción interna', 'Ángulo de rozamiento efectivo (φ’)', 'Angulo de friccion'],
  c: ['Cohesión', 'Cohesión efectiva', 'Cohesión estimada', 'c’', 'Cohesión (c’)', 'Cohesión efectiva (c’)', 'Cohesión (c)'],
  cu: ['Cohesión sin drenaje', 'Resistencia al corte sin drenaje', 'cu', 'Cohesión sin drenaje (Cu)', 'Su', 'Cohesión no drenada'],
  qu: ['Resistencia a compresión simple', 'Compresión simple', 'qu', 'Resistencia a la compresión simple (qu)', 'RCS'],
  N: ['Golpeos NSPT', 'N SPT', 'N30', 'Ensayo de penetración S.P.T: N30', 'Golpeo SPT', 'NSPT medio', 'Índice N del SPT'],
};
const OTROS = [
  az => ['Límite Líquido', String(20 + Math.round(az() * 40))],
  az => ['Índice de Plasticidad', String(5 + Math.round(az() * 25))],
  az => ['% Finos (Limos y arcillas)', coma(red(az() * 90, 1))],
  az => ['% Gravas', coma(red(az() * 60, 1))],
  az => ['Permeabilidad (K) (m/s)', '10-8 a 10-6'],
  az => ['Sulfatos (mg/Kg SO4=)', String(Math.round(az() * 900))],
  az => ['Golpeos NDPSH', `Entre ${Math.round(az() * 10)} y ${10 + Math.round(az() * 30)}`],
  az => ['Ensayo de penetración D.P.S.H: N20', `De ${Math.round(az() * 9)} a ${10 + Math.round(az() * 9)}`],
  az => ['Módulo de deformación', `Eo = ${100 + Math.round(az() * 300)} kg/cm2`],
  az => ['Coeficiente de balasto K30 (30 x 30 cm.)', `K30 = ${coma(red(2 + az() * 8, 2))} kg/cm3`],
  az => ['Densidad seca (g/cm3)', coma(red(1.5 + az() * 0.4, 2))],
  az => ['Densidad máxima Proctor', coma(red(1.8 + az() * 0.3, 2)) + ' t/m3'],
  az => ['Humedad natural (%)', coma(red(8 + az() * 20, 1))],
  az => ['Clasificación USCS', 'CL (Cohesivo)'],
  az => ['Grado de excavabilidad', 'Fácil (retroexcavadora convencional)'],
  az => ['Compacidad/Consistencia', 'Media'],
  az => ['Estabilidad de taludes', 'Baja'],
];

/* ---------- bloques ---------- */
function codigoUnidad(az, k) {
  const r = ROMANOS[k - 1] || String(k);
  return az.de([
    () => `NIVEL GEOTÉCNICO ${k} (UG-${r})`,
    () => `NIVEL ${k} ${'%NOMBRE%'}:`,
    () => `Nivel geotécnico ${r}, %nombre%.`,
    () => `UNIDAD GEOTÉCNICA ${k} (UG-${k})`,
    () => `UG-${k}: %Nombre%`,
    () => `Estrato ${k}: %Nombre%`,
    () => `Capa ${k} – %Nombre%`,
    () => `NIVEL ${r}: %Nombre%`,
  ])();
}

function nombreEn(plantilla, nombre) {
  return plantilla.replace('%NOMBRE%', nombre.toUpperCase()).replace('%Nombre%', nombre)
    .replace('%nombre%', nombre.toLowerCase());
}

function frasesContacto(az, nombre, muro, techo) {
  const a = coma(red(muro - 0.3, 2)), b = coma(red(muro + 0.3, 2)), m = coma(red(muro, 2));
  return az.de([
    `Estos materiales presentan un contacto basal con la unidad inferior a una profundidad entre ${a} m (S-1) y ${b} m (S-2).`,
    `Nivel que alcanza los ${a}-${b} m. de profundidad respecto a la cota de la parcela.`,
    `Se extiende desde la superficie hasta una profundidad que oscila entre ${a} y ${b} m.`,
    `Su espesor máximo es de ${coma(red(muro - techo, 2))} m en la calicata C-3.`,
    `Presenta un espesor de ${coma(red(muro - techo, 2))} m.`,
    `A partir de ${coma(red(techo, 2))} m de profundidad aparece un nivel de ${nombre.toLowerCase()}.`,
    `El muro de esta unidad se sitúa en torno a los ${m} m de profundidad.`,
    `Entre ${coma(red(techo, 2))} y ${m} m de profundidad se reconocen ${nombre.toLowerCase()}.`,
    `Su techo se localiza a ${coma(red(techo, 2))} m y su base a ${m} m.`,
  ]);
}

function frasesFreatico(az) {
  const z = coma(red(1 + az() * 6, 2));
  return az.de([
    [`El nivel freático se detectó a ${z} m de profundidad en el sondeo S-1.`],
    [`El nivel piezométrico se midió estabilizado en régimen de acuífero libre a una`, `profundidad de ${z} m en el sondeo S-1 desde la cota de boca.`],
    [`Se ha identificado el nivel freático a los -${z} m de profundidad respecto a la cota de la parcela.`],
    [`No se ha detectado nivel freático hasta la profundidad investigada.`],
    [`Durante la realización de los trabajos de campo no se ha cortado el nivel freático.`],
    [`N.F. -${z} m`],
    [`Nivel freático: ${z} m`],
    [`Se observó la entrada de agua en la calicata C-2 a ${z} m de profundidad (nivel freático).`],
  ]);
}

const NEGATIVOS = [
  'c = Cohesión característica del terreno',
  'Nc, Nq, Nγ = Factores de capacidad de carga que dependen del ángulo de rozamiento del terreno.',
  'γ= Peso específico del terreno bajo el elemento de apoyo',
  'Qh = c ⋅ Nc ⋅ Sc ⋅dc ⋅ic ⋅tc + q ⋅ Nq ⋅ Sq ⋅dq ⋅iq ⋅tq + ½ ⋅ B ⋅γ ⋅ Nγ',
  'τf = 2·N’SPT (kPa)',
  'Siendo cu la resistencia al corte sin drenaje en kPa.',
  'q adm = 20,92 t/m2 ≈ 2,09 Kp/cm2 = 205 KN/m2',
  'El objetivo del presente estudio es determinar los parámetros resistentes del terreno.',
  'Los ensayos de laboratorio realizados han sido los siguientes:',
  'A lo largo del Informe todas las cotas están referidas al nivel de embocadura de la respectiva prospección.',
  'El ángulo de rozamiento se ha estimado mediante correlaciones con el golpeo del SPT.',
  'Según el Documento Básico HS, la presencia de agua se considera baja.',
  'La carga admisible para zapatas aisladas será de 2,0 kp/cm2.',
  'Se recomienda una cimentación mediante losa de hormigón armado.',
  'Estudio geotécnico para el proyecto de construcción de viviendas',
  'Página 12 de 35',
  'INF-2930-11-17',
  'Los testigos obtenidos a partir del sondeo se colocan en cajas.',
  'Se tomó muestra del intervalo de 0,10 m a 1,60 m de profundidad',
  'PROCEDENCIA: SONDEO 1 A 3,00-4,20 M DE PROFUNDIDAD',
  'La profundidad de cimentación será de 1,50 m bajo la rasante actual.',
  'Se deberá prever el agotamiento del agua durante la excavación del sótano.',
  'El penetrómetro dinámico superpesado DPSH se hincó hasta el rechazo.',
  'Densidad seca máxima del ensayo Proctor Modificado: 2,05 t/m3',
  'Ensayo de corte directo sobre muestra remoldeada',
  'Tabla 5.7.- Parámetros adoptados para las distintas unidades geotécnicas',
  /* lo que ha confundido al modelo en informes reales */
  '8.1 | Terraplenes. Clasificación de materiales según PG-3................................. 30',
  '9.2 | Estabilidad de taludes...................................................................... 42',
  '5.1 | Estimación de carga admisible a partir de los resultados de los ensayos de',
  '5.2.2 | Parámetros geotécnicos....................................... | 5-9',
  'C2M1 (2,00-2,50 m) | Ensayo de carga puntual y contenido en sulfatos (NG II).',
  'C7M1 (1,00-2,10 m) | Granulometría, Límites de Atterberg, contenido en sulfatos.',
  'Número de referencia | N10100 | N10099 | N10097 | N10098 | N10096',
  'Muestra | Grado de alteración | Resistencia a carga puntual | Resistencia a compresión',
  'NSPT = golpeo en el ensayo SPT (corregido para una energía relativa del 60%)',
  'qd = 8⋅ NSPT ⋅ (1 + D/3B)',
  'F = coeficiente de seguridad (se ha adoptado un valor de 3).',
  'ANEXO 3: Registro de los ensayos de penetración dinámica.',
  'Cata 4 | NIVEL | Litología',
  'S-1 | 20,40 | 12/03/2024 | 907,07 | 1,60 | 1,75 | 1,98 | 895,87',
  'Sondeo | Profundidad (m) | Muestra | Tipo | Golpeo SPT | Humedad (%) | Densidad seca (g/cm3)',
  'R.Q.D. | 15',
  'Figura 4.4 Materiales del nivel III: arcillas arenosas',
  'Tabla 4.2 Parámetros nivel III: arcilla limoarenosas',
  'En la geofísica sísmica se ha obtenido un valor de Vp medio en este nivel de 2105 m/s',
  'La resistencia por punta se ha limitado a 12 MPa.',
];

/**
 * Un documento sintético: {doc, etiquetas} con etiquetas por «página:renglón».
 */
export function documentoSintetico(az, idDoc = 0) {
  const paginas = [];
  const etiquetas = {};
  let pag = null;
  const nuevaPagina = () => {
    pag = { n: paginas.length + 1, renglones: [] };
    paginas.push(pag);
    if (az.si(0.5)) pon(az.de(['Estudio geotécnico para el proyecto de construcción', 'INF-' + az.int(1000, 4000) + '-01-2' + az.int(0, 5)]), 'otro');
  };
  const pon = (texto, clase, celdas) => {
    const cs = celdas || [texto];
    const t = cs.map(c => ocr(c, az));
    pag.renglones.push({ texto: t.join(' | '), celdas: t.map((x, i) => ({ x: i * 200, x2: i * 200 + 150, t: x })) });
    etiquetas[pag.n + ':' + (pag.renglones.length - 1)] = clase;
  };
  const relleno = k => { for (let i = 0; i < k; i++) pon(az.de(NEGATIVOS), 'otro'); };

  const nU = az.int(2, 6);
  const unidades = [];
  let z = 0;
  for (let k = 1; k <= nU; k++) {
    const s = az.de(SUELOS);
    const e = k === 1 ? 0.3 + az() * 1.5 : 0.8 + az() * 4;
    unidades.push({ k, s, techo: z, muro: z + e,
      g: entre(az, s.g), phi: entre(az, s.phi), c: entre(az, s.c),
      cu: s.cu ? entre(az, s.cu) : null, N: s.N ? Math.round(entre(az, s.N)) : null });
    z += e;
  }

  nuevaPagina();
  relleno(az.int(1, 4));
  const estilo = az.de(['ficha', 'vinetas', 'prosa', 'ficha', 'vinetas']);

  for (const u of unidades) {
    if (estilo === 'ficha' || az.si(0.2)) nuevaPagina();
    const cab = nombreEn(codigoUnidad(az, u.k), u.s.n);
    const cabSola = /^NIVEL GEOTÉCNICO|^UNIDAD GEOTÉCNICA/.test(cab);
    if (estilo === 'vinetas' && !cabSola) {
      pon((az.si(0.5) ? '• | ' : '') + cab + ' ' + frasesContacto(az, u.s.n, u.muro, u.techo), 'unidad');
    } else {
      pon(cab, 'unidad');
      if (cabSola) pon(`Está formado por ${u.s.n.toUpperCase()} de color marrón.`, 'otro');
      pon(frasesContacto(az, u.s.n, u.muro, u.techo), 'contacto');
    }
    if (estilo === 'ficha') {
      pon('Los parámetros característicos de esta Unidad Geotécnica son:', 'otro');
      pon('Descripción | Valores', 'otro', ['Descripción', 'Valores']);
    }
    const filas = [];
    const peso = valorPeso(az, u.g);
    filas.push(['g', `${az.de(ETIQ.g)} (${peso.u})`, peso.txt, `${peso.txt} ${peso.u}`]);
    if (az.si(0.3)) { const ps = valorPeso(az, u.g + 1.5); filas.push(['gs', `${az.de(ETIQ.gs)} (${ps.u})`, ps.txt, `${ps.txt} ${ps.u}`]); }
    const an = valorAngulo(az, u.phi);
    filas.push(['phi', az.de(ETIQ.phi), an, an]);
    const co = valorPresion(az, u.c);
    filas.push(['c', `${az.de(ETIQ.c)} (${co.u})`, co.txt, `${co.txt} ${co.u}`]);
    if (u.cu) { const cu = valorPresion(az, u.cu); filas.push(['cu', `${az.de(ETIQ.cu)} (${cu.u})`, cu.txt, `${cu.txt} ${cu.u}`]); }
    if (u.cu && az.si(0.4)) { const qu = valorPresion(az, u.cu * 2); filas.push(['qu', `${az.de(ETIQ.qu)} (${qu.u})`, qu.txt, `${qu.txt} ${qu.u}`]); }
    if (u.N) filas.push(['N', az.de(ETIQ.N), az.si(0.3) ? `Entre ${u.N - 3} y ${u.N + 9} | Valor medio: ${u.N}` : String(u.N), String(u.N)]);
    for (let i = 0, k = az.int(1, 5); i < k; i++) { const [et, v] = az.de(OTROS)(az); filas.push(['otro', et, v, v]); }
    filas.sort(() => az() - 0.5);

    for (const [campo, et, v, vu] of filas) {
      const clase = campo === 'otro' ? 'p_otro' : 'p_' + campo;
      if (estilo === 'ficha') {
        if (az.si(0.08)) { pon(v, 'otro'); pon(et, clase); }          // el valor se fue al renglón de arriba
        else pon(et + ' | ' + v, clase, [et, v]);
      } else if (estilo === 'vinetas') {
        const sep = az.de([': ', ' = ', ': ', ' ']);
        pon((az.si(0.7) ? '- | ' : '') + et.replace(/\s*\([^)]*\)$/, '') + sep + vu, clase);
      } else {
        pon(`${az.de(['Presenta un', 'Se ha estimado un', 'Se adopta un', 'Tiene un'])} valor de ${et.replace(/\s*\([^)]*\)$/, '').toLowerCase()} de ${vu}.`, clase);
      }
    }
    if (az.si(0.4)) relleno(az.int(1, 3));
  }

  /* el bloque de recomendados para el cálculo, en la mitad de los informes */
  if (az.si(0.5)) {
    nuevaPagina();
    relleno(az.int(0, 3));
    pon(az.de([
      'De cara al dimensionamiento de cualquier elemento de contención provisional, se recomienda emplear los siguientes parámetros:',
      'Parámetros geotécnicos de cálculo:',
      'Se proponen los siguientes valores para el cálculo de los muros de sótano:',
      'Para el cálculo de las contenciones se adoptarán los siguientes parámetros:',
    ]), 'recomendado');
    for (const u of unidades.slice(0, az.int(1, unidades.length))) {
      pon(`NIVEL ${ROMANOS[u.k - 1]}: ${u.s.n}`, 'unidad');
      const pe = valorPeso(az, u.g);
      pon(`Densidad (γ) = ${pe.txt.split(' – ')[0]} ${pe.u}`, 'p_g');
      const co = valorPresion(az, u.c);
      pon(`Cohesión (c) = ${co.txt.split(' – ')[0]} ${co.u}`, 'p_c');
      pon(`Angulo de rozamiento interno (φ) = ${Math.round(u.phi)}º`, 'p_phi');
    }
  }

  /* freático */
  nuevaPagina();
  relleno(az.int(0, 3));
  const fr = frasesFreatico(az);
  pon(fr[0], 'freatico');
  if (fr[1]) pon(fr[1], 'otro');
  relleno(az.int(1, 4));

  /* una columna de sondeo descrita por tramos */
  if (az.si(0.4)) {
    nuevaPagina();
    for (const u of unidades) {
      pon(`${az.de(['De', 'DE', 'Desde'])} ${coma(red(u.techo, 2))} ${az.de(['a', 'A', '-'])} ${coma(red(u.muro, 2))} m${az.de(['.', ':', ''])} ${u.s.n}.`, 'tramo');
    }
  }
  return { doc: { nombre: 'sintético ' + idDoc, paginas }, etiquetas };
}

export function corpusSintetico(n, semilla = 11) {
  const az = crearAzar(semilla);
  const out = [];
  for (let i = 0; i < n; i++) out.push(documentoSintetico(az, i));
  return out;
}
