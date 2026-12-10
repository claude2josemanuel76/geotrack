/* ============================================================
   HINCA Suite · Losas · Modelo del proyecto
   ------------------------------------------------------------
   Losa de cimentación sobre terreno elástico, con zonas de canto
   distinto (recrecidos, bandas, fosos de ascensor). La planta se
   da por su forma (rectangular, en L, en T, en U o por su
   contorno) y unas pocas medidas, menos huecos rectangulares; ver
   planta.js. El canto se da y se verifica, o lo calcula el
   programa.
   Las cargas, en dos grupos —permanentes y variables—: pilares con
   su sección, su axil, sus momentos y sus cortantes; muros como
   cargas lineales, rígidos si se da su altura; zonas cargadas y una
   carga repartida en toda la losa. Bajo la losa, el terreno y, si
   los hay, pilotes.

   Coordenadas en planta en metros; los estratos se miden desde la
   superficie del terreno, y la cara inferior de la losa queda a D
   bajo ella.
   ============================================================ */
import { validarProyecto } from '../esquema.js';
import { comprobarDurabilidad, validarAmbiente } from '../durabilidad.js';
import { validarEstratos } from '../estratos.js';
import { coeficientesLosa } from '../coeficientes.js';
import { SUELOS } from '../catalogos.js';
import { validarPlanta, plantaDesdeAnterior } from './planta.js';
import { validarVehiculo } from './vehiculos.js';

export const ESQUEMA = 4;

const SUELOS_INICIALES = [
  ['Relleno antrópico suelto', 1.0],
  ['Arena media densa (SP/SW)', 6.0],
  ['Arcilla firme (CL/CH)', 12.0],
];

function sueloInicial(nombre, e, i) {
  const s = SUELOS.find(x => x.n === nombre) || SUELOS[i] || SUELOS[0];
  if (!s) throw new Error('No hay catálogo de suelos cargado: llama antes a cargarCatalogos().');
  return { ...s, e };
}

/* Una planta de tres por dos pilares: lo corriente bajo un edificio pequeño.
   Momentos en la base del pilar (kN·m): Mx el del plano xz, positivo cuando
   aprieta la cara +x; My el del plano yz, positivo cuando aprieta la cara +y.
   Cortantes (kN) en el sentido de los ejes. */
export const pilar = (x, y, G, Q) => ({ x, y, bx: 0.40, by: 0.40, G, Q,
  MxG: 0, MyG: 0, MxQ: 0, MyQ: 0, HxG: 0, HyG: 0, HxQ: 0, HyQ: 0 });

export function modeloPorDefecto() {
  return {
    modulo: 'losa',
    esquema: ESQUEMA,
    obra: { obra: '', cliente: '', ubic: '', expte: '', nnc: 'NC-01',
            elem: 'Losa de cimentación', redactor: '',
            fecha: new Date().toISOString().slice(0, 10) },
    /* forma: 'rect', 'L', 'T', 'U' o 'contorno' (y 'rectangulos', la de los
       proyectos anteriores); Lx, Ly: dimensiones (m); a, b: el recorte de la L,
       el alma y el ala de la T o la entalla de la U; lado: la esquina (ne, no,
       se, so) o el lado (n, s, e, o) donde están; contorno: vértices {x, y}.
       huecos y zonas, por su centro {x, y} y sus medidas {bx, by}; las zonas,
       con su canto h (recrecidos, bandas bajo muros, fosos de ascensor), con
       la cara superior a la cota general.
       h canto (m), D profundidad de la cara inferior bajo la superficie (m),
       malla tamaño objetivo de los elementos (m). canto: 'verificar' (el dado)
       o 'calcular' (el menor que cumple, de 5 en 5 cm); sinCercos: al
       calcularlo, sin armadura de punzonamiento. */
    geom: {
      forma: 'rect', Lx: 14, Ly: 10, a: 4, b: 4, lado: 'ne', contorno: [],
      huecos: [],
      zonas: [],
      h: 0.60, D: 1.0, malla: 0.50,
      canto: 'verificar', sinCercos: true,
    },
    estratos: SUELOS_INICIALES.map(([n, e], i) => sueloInicial(n, e, i)),
    agua: { nf: 20 },
    /* modelo: 'perfil' (C1 y C2 del perfil), 'c1c2' (dados), 'balasto'
       (Winkler con el módulo k) o 'placa' (ensayo de carga con placa).
       m: coeficiente de la resistencia estructural.
       placa: Dp diámetro (mm); entrada 'modulos' (Ev1 y Ev2, MPa) o
       'categoria' (explanada E1, E2 o E3 de la 6.1-IC); ciclo con que se
       calcula ('Ev1' o 'Ev2'); terreno 'auto', 'granular' o 'cohesivo'. */
    /* pilotes: {x, y, D diámetro (m), K rigidez de la cabeza (MN/m), Radm
       carga admisible (kN, 0 = sin comprobar)} */
    subsuelo: { modelo: 'perfil', m: 0.2, C1: 10000, C2: 5000, k: 20000,
                sinTraccion: true, borde: true,
                placa: { Dp: 300, entrada: 'modulos', Ev1: 40, Ev2: 100, categoria: 'E2',
                         ciclo: 'Ev1', terreno: 'auto' },
                pilotes: [] },
    /* G y Q: kN en pilares, kN/m en líneas, kPa en zonas y en la uniforme.
       En los muros, t y hw (m), espesor y altura: con altura, el muro
       rigidiza la losa a lo largo de su línea. */
    cargas: {
      pilares: [pilar(2, 2, 600, 200), pilar(7, 2, 1000, 400), pilar(12, 2, 600, 200),
                pilar(2, 8, 600, 200), pilar(7, 8, 1000, 400), pilar(12, 8, 600, 200)],
      lineas: [],
      zonas: [],
      uniforme: { G: 0, Q: 5 },
    },
    /* phiPunz: diámetro de los cercos de punzonamiento, si hacen falta */
    material: { hormigon: 'HA-30', acero: 'B500S', ambiente: 'XC2',
                recInf: 50, recSup: 35, diametros: [12, 16, 20, 25], peso: 25, nu: 0.2, phiPunz: 10 },
    /* armado: 'cte' γE 1,6 · 'cteReducido' 1,8 · 'ce' 1,35·G + 1,5·Q.
       sadm: tensión admisible (kPa); distorsion: límite de distorsión angular,
       como denominador (500 = 1/500); asiento: asiento máximo admitido (mm).
       picos: 'cara', bajo pilares y pilotes se arma con el momento de la cara
       (EC2 5.3.2.2); 'pico', con el de pico.
       simplificar: cuánto acero más (%) se admite para que el armado sea más
       sencillo: la misma malla en x y en y, y a ser posible sin refuerzos.
       esquema: 'auto' (el más sencillo dentro de ese porcentaje) o uno fijo:
       'unica', 'caras', 'refuerzo' o 'capas' (ver armado.js). */
    normativa: { armado: 'cte', sadm: 200, psi2: 0.3, distorsion: 500, asiento: 50, picos: 'cara', simplificar: 25, esquema: 'auto' },
    /* tráfico rodado (ver trafico.js y vehiculos.js): los vehículos se comprueban de uno en
       uno, cada uno en todas las posiciones en que cabe. vehiculos: copias completas (el
       proyecto no depende del catálogo); zonas: por donde circulan, por su centro y medidas
       (sin zonas, toda la losa); direccion: 'ambas', 'x' o 'y'; margen: distancia mínima de
       las ruedas al borde (m); pavimento: espesor sobre la losa que reparte a 45° (m); paso:
       separación de las posiciones calculadas (m, vacío: la elige el programa). */
    trafico: { activo: false, vehiculos: [], zonas: [], direccion: 'ambas', margen: 0, pavimento: 0, paso: null },
  };
}

/* 1 → 2: zonas de canto, polígono, pilotes, momentos y cortantes de los
   pilares, muros rígidos y armadura de punzonamiento. Lo que falte lo pone
   la fusión con los valores por defecto, y lo que va dentro de las filas
   (momentos, rigidez de los muros) vale cero si no está. */
const MIGRACIONES = {
  1: p => p,
  /* 2 → 3: la planta por su forma, y los huecos y zonas por su centro */
  2: p => {
    if (p.geom && !p.geom.forma) {
      const g = p.geom;
      p.geom = { ...plantaDesdeAnterior(g), canto: 'verificar', sinCercos: true };
    }
    return p;
  },
  /* 3 → 4: el tráfico rodado, que lo pone la fusión (apagado) */
  3: p => p,
};

export function migrar(p) {
  validarProyecto(p, { modulo: 'losa', ESQUEMA, secciones: ['obra', 'geom', 'agua', 'cargas', 'acero', 'hip', 'foso', 'anclaje', 'codal', 'atado', 'normativa', 'verif', 'material', 'cimiento', 'subsuelo'], listas: ['estratos'] });   // GT-25
  let v = p.esquema || 1;
  if (v > ESQUEMA) throw new Error(
    `El proyecto es de una versión más moderna del módulo de losas (esquema ${v}, esta lee hasta el `
    + `${ESQUEMA}). Actualiza GeoTrack para abrirlo.`);
  while (v < ESQUEMA) { p = MIGRACIONES[v](p); v++; }
  const d = modeloPorDefecto();
  const fusion = (a, b) => {
    for (const k of Object.keys(b)) {
      if (b[k] === undefined) continue;
      if (a[k] === undefined || a[k] === null) a[k] = b[k];
      else if (b[k] && typeof b[k] === 'object' && !Array.isArray(b[k]) && typeof a[k] === 'object') fusion(a[k], b[k]);
    }
    return a;
  };
  p = fusion(p, { ...d, estratos: undefined });
  if (!Array.isArray(p.estratos)) p.estratos = [];          // GT-24: sin terreno de ejemplo
  p.esquema = ESQUEMA;
  p.modulo = 'losa';
  return p;
}

const rect = r => [r.x0, r.y0, r.x1, r.y1].every(v => isFinite(+v)) && +r.x1 > +r.x0 && +r.y1 > +r.y0;
const finito = v => v !== null && v !== '' && isFinite(+v);

export function validar(m) {
  const err = [];
  err.push(...validarAmbiente(m.material && m.material.ambiente));   // GT-16
  const g = m.geom;
  if (g.forma === 'rectangulos') {
    /* la planta de un proyecto anterior: rectángulos y polígono por sus esquinas */
    const pol = (g.poligono || []).filter(v => finito(v.x) || finito(v.y));
    if (!(g.partes || []).length && pol.length < 3) err.push('La losa necesita al menos un rectángulo o un polígono en planta.');
    (g.partes || []).forEach((r, i) => { if (!rect(r)) err.push(`Rectángulo ${i + 1} de la losa: x1 > x0 e y1 > y0.`); });
    if (pol.length && pol.length < 3) err.push('El polígono de la planta necesita al menos tres vértices.');
    err.push(...validarPlanta({ ...g, forma: '' }));
  } else err.push(...validarPlanta(g));
  if (g.canto !== 'calcular' && !(+g.h >= 0.25)) err.push('El canto de la losa debe ser de 25 cm o más.');
  if (!(+g.D >= 0)) err.push('La profundidad de la cara inferior no puede ser negativa.');
  if (!(+g.malla >= 0.1 && +g.malla <= 2)) err.push('El tamaño de la malla debe estar entre 0,1 y 2 m.');
  /* GT-22: esquema común de los estratos */
  err.push(...validarEstratos(m.estratos, ['e', 'g']));
  const S = m.subsuelo;
  if (S.modelo === 'c1c2' && !(+S.C1 > 0)) err.push('Falta C1 del terreno.');
  if (S.modelo === 'balasto' && !(+S.k > 0)) err.push('Falta el módulo de balasto.');
  if (S.modelo === 'perfil' && !(+S.m > 0 && +S.m < 1)) err.push('El coeficiente de resistencia estructural m debe estar entre 0 y 1.');
  if (S.modelo === 'placa') {
    const P = S.placa || {};
    if (!(+P.Dp >= 150)) err.push('El diámetro de la placa de carga debe ser de 150 mm o más.');
    if (P.entrada !== 'categoria') {
      if (!(+P.Ev1 > 0)) err.push('Falta el módulo Ev1 del primer ciclo del ensayo de placa.');
      if (P.ciclo === 'Ev2' && !(+P.Ev2 > 0)) err.push('Falta el módulo Ev2 del segundo ciclo del ensayo de placa.');
      if (+P.Ev2 > 0 && +P.Ev1 > 0 && +P.Ev2 < +P.Ev1) err.push('En el ensayo de placa, Ev2 no puede ser menor que Ev1.');
    } else if (!['E1', 'E2', 'E3'].includes(P.categoria)) err.push('La categoría de explanada debe ser E1, E2 o E3.');
  }
  const c = m.cargas;
  (c.pilares || []).forEach((p, i) => {
    if (![p.x, p.y].every(v => isFinite(+v))) err.push(`Pilar ${i + 1}: faltan sus coordenadas.`);
    if (!(+p.bx > 0 && +p.by > 0)) err.push(`Pilar ${i + 1}: falta su sección.`);
  });
  (c.lineas || []).forEach((l, i) => {
    if (![l.x0, l.y0, l.x1, l.y1].every(v => isFinite(+v))) err.push(`Muro ${i + 1}: faltan sus extremos.`);
    if (+l.hw > 0 && !(+l.t > 0)) err.push(`Muro ${i + 1}: para que rigidice la losa le falta el espesor.`);
  });
  (c.zonas || []).forEach((z, i) => { if (!rect(z)) err.push(`Zona cargada ${i + 1}: x1 > x0 e y1 > y0.`); });
  (S.pilotes || []).forEach((p, i) => {
    if (![p.x, p.y].every(v => isFinite(+v))) err.push(`Pilote ${i + 1}: faltan sus coordenadas.`);
    if (!(+p.K > 0)) err.push(`Pilote ${i + 1}: falta la rigidez de su cabeza.`);
    if (!(+p.D > 0)) err.push(`Pilote ${i + 1}: falta su diámetro.`);
  });
  const T = m.trafico || {};
  if (T.activo) {
    if (!(T.vehiculos || []).length) err.push('Tráfico: añade al menos un vehículo o apaga la comprobación.');
    (T.vehiculos || []).forEach((v, i) => err.push(...validarVehiculo(v, `Vehículo ${i + 1}`)));
    (T.zonas || []).forEach((z, i) => {
      if (![z.x, z.y].every(v => isFinite(+v) && v !== null && v !== '') || !(+z.bx > 0 && +z.by > 0)) err.push(`Zona de circulación ${i + 1}: faltan su centro o sus medidas.`);
    });
    if (!(+T.margen >= 0)) err.push('Tráfico: la distancia de las ruedas al borde no puede ser negativa.');
    if (!(+T.pavimento >= 0 && +T.pavimento <= 1)) err.push('Tráfico: el espesor del pavimento debe estar entre 0 y 1 m.');
    if (T.paso !== null && T.paso !== '' && T.paso !== undefined && !(+T.paso >= 0.25)) err.push('Tráfico: el paso entre posiciones debe ser de 0,25 m o más.');
  }
  /* con el ensayo de placa la admisible sale de él */
  if (S.modelo !== 'placa' && !(+m.normativa.sadm > 0)) err.push('Falta la tensión admisible del terreno.');
  else err.push(...coeficientesLosa(m.normativa, S.modelo !== 'placa').errores);   // GT-02
  return err;
}
