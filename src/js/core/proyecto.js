/* ============================================================
   HINCA Suite · Modelo de proyecto, versionado y migraciones
   ------------------------------------------------------------
   ESQUEMA se incrementa cada vez que cambia la forma del modelo.
   Cada migración lleva un proyecto del esquema n al n+1, de modo
   que los archivos guardados con versiones antiguas se siguen
   abriendo en las nuevas.
   ============================================================ */
import { validarProyecto } from './esquema.js';
import { validarEstratos } from './estratos.js';
import { coeficientesPantalla } from './coeficientes.js';
import { SUELOS } from './catalogos.js';
import { PERFILES_1X, CARRILES_1X } from './catalogos-1x.js';

export const ESQUEMA = 15;

/* Suelos de arranque, referenciados por nombre y no por posición. */
const SUELOS_INICIALES = [
  ['Relleno antrópico suelto', 2.0],
  ['Arena media densa (SP/SW)', 4.0],
  ['Grava arenosa (GW)', 8.0],
];

function sueloInicial(nombre, e, i) {
  const s = SUELOS.find(x => x.n === nombre) || SUELOS[i] || SUELOS[0];
  if (!s) throw new Error('No hay catálogo de suelos cargado: llama antes a cargarCatalogos().');
  return { ...s, e };
}

export function modeloPorDefecto() {
  return {
    esquema: ESQUEMA,
    /* tipo: 'pantalla' (muro corrido) o 'foso' (perímetro cerrado) */
    tipo: 'pantalla',
    obra: { obra:'', cliente:'', ubic:'', expte:'', nnc:'NC-01',
            elem:'Pantalla provisional de contención', redactor:'',
            fecha: new Date().toISOString().slice(0, 10) },
    /* terreno: forma del trasdós (ver calculo.js · FORMAS_TERRENO): β en grados,
       ht altura del talud y b ancho de la berma, en metros */
    geom: { H:3.0, Lm:20, apoyos:[], terreno: { forma:'horizontal', beta:20, ht:2.0, b:1.0 } },
    estratos: SUELOS_INICIALES.map(([n, e], i) => sueloInicial(n, e, i === 0 ? 0 : i === 1 ? 3 : 7)),
    agua: { nfT:2.0, nfI:0.5, sif:true },
    cargas: { q:10 },
    /* Verificación de una solución dada: con activa, el programa no busca la
       longitud sino que comprueba L (m, longitud total del elemento) y, en
       carriles y perfiles, la separación s (m). */
    verif: { activa:false, L:null, s:null },
    /* elemento: con qué se resuelve la contención, 'tablestaca' (pantalla
       continua), 'carril' o 'perfil' (elementos discretos hincados).
       perfil y carril se guardan por NOMBRE; null = elección automática. */
    /* orientacion: hacia dónde mira la cara ancha del sombrero de la
       tablestaca, 'intrados' (a la excavación) o 'trasdos' (al terreno). */
    acero: { elemento:'tablestaca', orientacion:'intrados',
             fyT:270, fyC:300, gM:1.5, sMax:2.5,
             perfil:null, carril:null, perfilH:null, soloSBH:true,
             /* elegir el perfil también por el desplazamiento en cabeza (servicio) */
             porDesp:false },
    /* cortaDuracion (3.21.0): obra provisional de corta duración, con cohesivos solo corto plazo */
    hip: { alfa:0.5, optMin:true, optGrieta:false, cortaDuracion:false },
    /* Tirantes: lo que no sale del cálculo de la pantalla y hay que decidir
       en obra. tau nulo = se deduce del estrato que atraviesa el bulbo. */
    anclaje: { beta:25, sh:2.5, dp:150, tau:null, situacion:'provisional', libreMin:5.0 },   // GT-09: gA sale de la situación
    /* Codales: luz libre que cruzan —el ancho de la excavación— y cada
       cuánto. sep nulo = la elige el programa buscando el mínimo de acero. */
    codal: { luz:6.0, sep:0, perfil:null, fy:275, sepMax:6.0, lambdaMax:150 },
    /* Viga de atado: reparte la reacción del muro entre codales o tirantes.
       El modelo de apoyo repartido de la pantalla la da por supuesta. */
    atado: { usar:true, perfil:null, fy:275, hueco:null },
    /* Foso de perímetro cerrado. B y L son las luces libres en planta.
       niveles: los niveles de arriostramiento por debajo de la coronación,
       cada uno { z, arriostramiento, nB, nL, perfil, perfilCodal, posCelosia, escuadra, perfilEscuadra }.
       escuadra: distancia (m) de la esquina a la que se pone una escuadra a 45°
       en cada esquina del anillo; 0, sin escuadras. perfilEscuadra, como el del codal.
       posCelosia: '' (tumbada) o 'pie', la de la celosía plana si el codal la lleva. */
    foso: { B:6.0, L:8.0, zViga:0.30, viga:true, perfil:null, fy:275,
            arriostramiento:'ninguno', nB:0, nL:0, perfilCodal:null, posCelosia:'',
            escuadra:0, perfilEscuadra:null, niveles:[] },
    /* marco: cte · asd (factor de seguridad) · lsd (estados límite)
              · ec7 (EN 1997, con enfoque da) · man (criterios del redactor) */
    normativa: { marco:'cte', da:'2', daGlobal:'3', situa:'pt', sensibles:true,
                 glo:1.8, sif:2.0, fon:2.5, pas:1.67, des:0.5,
                 gPhi:1.25, gC:1.25, gCu:1.40, gG:1.35, gQ:1.50, gR:1.40,
                 /* GEO5 · Diseño de muros pantalla: FS del voladizo, coeficiente de
                    reducción de la pasiva, presión mínima de dimensionamiento,
                    teoría de la pasiva, pie de las ancladas y las demás exigencias */
                 g5: { fs:1.0, reduc:0.6, minimo:true, pasiva:'caquot', pie:'empotrado', glo:1.5, sif:2.0, fon:2.0 } },
  };
}

/* --- migraciones: la clave es el esquema de origen --- */
const MIGRACIONES = {
  1: p => {                       // 1 → 2: apoyo único pasa a lista de apoyos
    p.geom.apoyos = (p.geom.modo === 'anclada' && p.geom.za != null)
      ? [{ z:+p.geom.za, tipo:'codal', k:1e6 }] : [];
    delete p.geom.modo; delete p.geom.za;
    return p;
  },
  2: p => {                       // 2 → 3: módulo de balasto por estrato
    p.estratos = (p.estratos || []).map(s => ({ kh:10000, ...s }));
    return p;
  },
  3: p => {                       // 3 → 4: el perfil y el carril dejan de ser índices
    p.acero = p.acero || {};
    const iP = p.acero.perfilSel, iC = p.acero.carrilSel;
    p.acero.perfil = (iP === null || iP === undefined) ? null : (PERFILES_1X[iP] || null);
    p.acero.carril = (iC === null || iC === undefined) ? null : (CARRILES_1X[iC] || null);
    delete p.acero.perfilSel; delete p.acero.carrilSel;
    return p;
  },
  4: p => {                       // 4 → 5: se elige explícitamente el elemento
    p.acero = p.acero || {};
    /* Hasta ahora se calculaban las dos cosas a la vez y se enseñaban juntas.
       Si el proyecto tenía carril fijado y no tablestaca, lo suyo es carriles. */
    p.acero.elemento = (p.acero.carril && !p.acero.perfil) ? 'carril' : 'tablestaca';
    return p;
  },
  5: p => {                       // 5 → 6: entre carriles no se entiba
    p.acero = p.acero || {};
    delete p.acero.sigEnt;        // no lo usaba ningún cálculo y daba idea equivocada
    return p;
  },
  6: p => {                       // 6 → 7: marcos de verificación ASD, LSD y EN 1997
    p.normativa = { da:'2', gPhi:1.25, gC:1.25, gCu:1.40,
                    gG:1.35, gQ:1.50, gR:1.40, ...(p.normativa || {}) };
    return p;
  },
  7: p => {                       // 7 → 8: orientación del perfil frente al empuje
    p.acero = p.acero || {};
    if (!p.acero.orientacion) p.acero.orientacion = 'intrados';
    return p;
  },
  13: p => {                      // 13 → 14: forma del terreno del trasdós
    p.geom = p.geom || {};
    p.geom.terreno = { forma:'horizontal', beta:20, ht:2.0, b:1.0, ...(p.geom.terreno || {}) };
    return p;
  },
  14: p => p,                     // 14 → 15: verificación de una longitud dada (la completa la fusión)
  12: p => {                      // 12 → 13: viga de atado en los apoyos
    p.atado = { usar:true, perfil:null, fy:275, ...(p.atado || {}) };
    return p;
  },
  11: p => {                      // 11 → 12: codales dimensionados y Kranz
    p.codal = { luz:6.0, sep:0, perfil:null, fy:275, sepMax:6.0, lambdaMax:150,
                ...(p.codal || {}) };
    return p;
  },
  10: p => {                      // 10 → 11: anclaje de los tirantes al terreno
    p.anclaje = { beta:25, sh:2.5, dp:150, tau:null, gA:1.35, libreMin:5.0,
                  ...(p.anclaje || {}) };
    return p;
  },
  9: p => {                       // 9 → 10: perfiles metálicos hincados
    p.acero = p.acero || {};
    if (p.acero.perfilH === undefined) p.acero.perfilH = null;
    return p;
  },
  8: p => {                       // 8 → 9: fosos de perímetro cerrado
    if (!p.tipo) p.tipo = 'pantalla';
    p.foso = { B:6.0, L:8.0, zViga:0.30, viga:true, perfil:null, fy:275,
               arriostramiento:'ninguno', nB:0, nL:0, perfilCodal:null, ...(p.foso || {}) };
    return p;
  },
};

export function migrar(p) {
  /* GT-25: forma, módulo, versión y secciones antes de migrar */
  validarProyecto(p, { modulo: 'hinca', ESQUEMA, secciones: ['obra', 'geom', 'agua', 'cargas', 'acero', 'hip', 'foso', 'anclaje', 'codal', 'atado', 'normativa', 'verif', 'material', 'cimiento', 'subsuelo'], listas: ['estratos'] });
  let v = p.esquema || 1;
  if (v > ESQUEMA) throw new Error(
    `El proyecto se guardó con un esquema más nuevo (${v}) que el que entiende esta versión `
    + `(${ESQUEMA}). Actualiza GeoTrack para abrirlo.`);
  while (v < ESQUEMA) {
    const f = MIGRACIONES[v];
    if (!f) throw new Error('No existe migración desde el esquema ' + v);
    p = f(p); v++;
  }
  /* GT2-02: listas significativas con otra forma: error, no se cambian por una vacía
     (unos apoyos perdidos convierten la pantalla en un voladizo) */
  if (p.geom && p.geom.apoyos != null && !Array.isArray(p.geom.apoyos))
    throw new Error('Los apoyos del proyecto no son una lista: el archivo está dañado.');
  if (p.foso && p.foso.niveles != null && !Array.isArray(p.foso.niveles))
    throw new Error('Los niveles de arriostramiento del foso no son una lista: el archivo está dañado.');
  const base = modeloPorDefecto();
  const out = {
    ...base, ...p, esquema: ESQUEMA,
    obra: { ...base.obra, ...(p.obra || {}) },
    geom: { ...base.geom, ...(p.geom || {}) },
    agua: { ...base.agua, ...(p.agua || {}) },
    cargas: { ...base.cargas, ...(p.cargas || {}) },
    acero: { ...base.acero, ...(p.acero || {}) },
    hip: { ...base.hip, ...(p.hip || {}) },
    foso: { ...base.foso, ...(p.foso || {}) },
    anclaje: { ...base.anclaje, ...(p.anclaje || {}) },
    codal: { ...base.codal, ...(p.codal || {}) },
    atado: { ...base.atado, ...(p.atado || {}) },
    normativa: { ...base.normativa, ...(p.normativa || {}),
                 g5: { ...base.normativa.g5, ...((p.normativa || {}).g5 || {}) } },
    verif: { ...base.verif, ...(p.verif || {}) },
  };
  if (!Array.isArray(out.geom.apoyos)) out.geom.apoyos = [];
  if (!Array.isArray(out.foso.niveles)) out.foso.niveles = [];
  /* GT-24: un proyecto sin terreno se abre sin terreno; nunca se le pone el de ejemplo.
     validar() lo pide y el cálculo no se hace hasta que el usuario lo defina. */
  out.estratos = Array.isArray(p.estratos) ? p.estratos : [];
  /* GT-09: la situación del anclaje, en los proyectos anteriores, la del elemento */
  if (!(p.anclaje && p.anclaje.situacion)) out.anclaje.situacion = /definitiva/i.test(out.obra.elem || '') ? 'permanente' : 'provisional';
  return out;
}

/* --- validación previa al cálculo: devuelve la lista de problemas --- */
export function validar(m) {
  const err = [];
  const foso = m.tipo === 'foso';
  /* GT2-02: los datos geométricos, números finitos (la interfaz los guarda como número);
     un texto o un infinito no se convierten en silencio */
  const num = x => typeof x === 'number' && Number.isFinite(x);
  if (!num(m.geom.H) || !(m.geom.H > 0)) err.push('La altura libre H debe ser un número mayor que cero.');
  if (!foso && (!num(m.geom.Lm) || !(m.geom.Lm > 0))) err.push('La longitud de pantalla debe ser un número mayor que cero.');
  /* GT-22: esquema común de los estratos */
  err.push(...validarEstratos(m.estratos, ['e', 'g', 'gs', 'phi', 'c', 'N', 'dd', 'kh'], { cuCoh: true }));
  (m.estratos || []).forEach((s, i) => { if (s && s.dr === undefined) err.push(`Estrato ${i + 1}: comportamiento no definido.`); });
  const V = m.verif || {};
  if (V.activa) {
    if (!(+V.L > +m.geom.H)) err.push('Verificación: la longitud del elemento debe ser mayor que la altura libre H.');
    if (m.acero && m.acero.elemento !== 'tablestaca' && !(+V.s >= 0.30))
      err.push('Verificación: la separación entre elementos debe ser de 0,30 m o más.');
  }
  /* VIII-07 (Auditoría VIII): un cero o un negativo no son «automático»: solo el vacío lo es */
  const AT = m.atado || {}, vacio = x => x === null || x === undefined || x === '';
  if (AT.usar !== false && !foso) {
    if (!vacio(AT.fy) && (!num(AT.fy) || !(AT.fy > 0))) err.push('Viga de atado: el límite elástico fy debe ser un número mayor que cero (vacío: 275 MPa).');
    if (!vacio(AT.hueco) && (!num(AT.hueco) || !(AT.hueco > 0))) err.push('Viga de atado: el hueco entre los dos perfiles debe ser un número mayor que cero (vacío: Ø de perforación + 20 mm).');
  }
  const esp = m.estratos.reduce((a, s) => a + ((s && +s.e) || 0), 0);
  if (esp < m.geom.H) err.push('Los estratos definidos no alcanzan el fondo de excavación.');
  if (foso) {
    /* En un foso los apoyos sueltos no se usan: la cabeza la sujeta el anillo. */
    const F = m.foso || {};
    if (!num(F.B) || !num(F.L) || !(F.B > 0) || !(F.L > 0))
      err.push('El foso necesita sus dos luces en planta, B y L.');
    if (F.viga !== false) {
      if (!(+F.zViga >= 0)) err.push('La cota de la viga de coronación debe ser positiva.');
      if (+F.zViga >= m.geom.H)
        err.push(`La viga de coronación (z = ${F.zViga} m) queda por debajo del fondo de excavación (${m.geom.H} m).`);
      if (F.arriostramiento === 'codales' && !(+F.nB > 0) && !(+F.nL > 0))
        err.push('Se han pedido codales interiores pero no se ha puesto ninguno.');
    }
    /* Niveles de arriostramiento por debajo de la coronación */
    const extra = Array.isArray(F.niveles) ? F.niveles : [];
    extra.forEach((x, i) => {
      if (!x || typeof x !== 'object') { err.push(`Nivel de arriostramiento ${i + 1}: no es válido.`); return; }
      const t = `Nivel de arriostramiento ${i + 1} (z = ${x.z} m)`;
      if (!num(x.z) || !(x.z > 0)) err.push(`${t}: la cota debe ser un número mayor que cero.`);
      else if (+x.z >= m.geom.H) err.push(`${t}: queda por debajo del fondo de excavación (${m.geom.H} m).`);
      else if (F.viga !== false && +x.z <= +F.zViga)
        err.push(`${t}: debe quedar por debajo de la viga de coronación (z = ${F.zViga} m).`);
      if (x.arriostramiento === 'codales' && !(+x.nB > 0) && !(+x.nL > 0))
        err.push(`${t}: se han pedido codales pero no se ha puesto ninguno.`);
    });
    const zs = [...(F.viga !== false ? [+F.zViga] : []), ...extra.filter(x => x && num(x.z)).map(x => +x.z)].sort((a, b) => a - b);
    for (let i = 1; i < zs.length; i++) if (zs[i] - zs[i - 1] < 0.5) {
      err.push('Hay dos niveles de arriostramiento a menos de 50 cm: no caben dos vigas de reparto.');
      break;
    }
  } else {
    (m.geom.apoyos || []).forEach((a, i) => {
      if (!a || typeof a !== 'object') { err.push(`Apoyo ${i + 1}: no es un apoyo válido.`); return; }
      if (!num(a.z) || !(a.z >= 0)) err.push(`Apoyo ${i + 1}: la cota debe ser un número positivo.`);
      /* k vacío o 0: apoyo rígido, como hasta ahora (calculo.js: +a.k || 1e6) */
      if (a.k != null && a.k !== 0 && (!num(a.k) || !(a.k > 0))) err.push(`Apoyo ${i + 1}: la rigidez debe ser un número mayor que cero (vacía: apoyo rígido).`);
      if (a.z >= m.geom.H) err.push(`Apoyo ${i + 1}: está por debajo del fondo de excavación (${a.z} ≥ ${m.geom.H} m).`);
    });
    const T = m.geom.terreno || {};
    if (T.forma && T.forma !== 'horizontal') {
      if (!(+T.beta > 0) || +T.beta > 60) err.push('Terreno del trasdós: el ángulo del talud β debe estar entre 0 y 60°.');
      if ((T.forma === 'talud-meseta' || T.forma === 'berma-talud') && !(+T.ht > 0))
        err.push('Terreno del trasdós: falta la altura del talud.');
      if (T.forma === 'berma-talud' && !(+T.b > 0)) err.push('Terreno del trasdós: falta el ancho de la berma.');
    }
    const zs = (m.geom.apoyos || []).filter(a => a && num(a.z)).map(a => +a.z).sort((x, y) => x - y);
    for (let i = 1; i < zs.length; i++) if (zs[i] - zs[i - 1] < 0.2)
      err.push('Hay dos apoyos a menos de 20 cm de separación.');
  }
  /* VI02: los datos del anclaje, dentro del intervalo del motor (core/anclaje.js); antes se
     sustituían en silencio (50 mm → 60 mm, 70° → 60°, separación 0 → 1 m) y la nota daba por
     buenos unos tirantes distintos de los pedidos */
  if (!foso && (m.geom.apoyos || []).some(a => a && a.tipo === 'anclaje')) err.push(...validarAnclaje(m.anclaje || {}));
  /* V10: los codales de la pantalla, con su luz real (antes una luz vacía o nula se tomaba como
     0,5 m y el pandeo no significaba nada) */
  if (!foso && (m.geom.apoyos || []).some(a => a && a.tipo !== 'anclaje')) {
    const L = (m.codal || {}).luz;
    if (!num(L) || !(L > 0) || L > 60) err.push('Codales: falta la luz del codal (el ancho de la excavación que cruza), entre 0 y 60 m.');
  }
  err.push(...coeficientesPantalla(m.normativa).errores);         // GT-02
  return err;
}

/** VI02: errores de los datos del anclaje (vacío si valen tal cual). */
export function validarAnclaje(A) {
  const err = [], num = x => typeof x === 'number' && Number.isFinite(x);
  if (!num(A.beta) || A.beta < 0 || A.beta > 60)
    err.push('Anclaje: la inclinación de los tirantes debe estar entre 0 y 60° sobre la horizontal.');
  if (!num(A.sh) || A.sh < 0.5)
    err.push('Anclaje: la separación horizontal entre tirantes debe ser de 0,5 m o más.');
  if (!num(A.dp) || A.dp < 60 || A.dp > 400)
    err.push('Anclaje: el diámetro de perforación debe estar entre 60 y 400 mm.');
  if (A.tau != null && A.tau !== '' && (!num(A.tau) || !(A.tau > 0)))
    err.push('Anclaje: el rozamiento unitario impuesto debe ser mayor que cero (vacío: se estima del terreno).');
  if (A.libreMin != null && (!num(A.libreMin) || A.libreMin < 0))
    err.push('Anclaje: la longitud libre mínima no puede ser negativa.');
  return err;
}
