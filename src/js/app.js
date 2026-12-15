/* ============================================================
   HINCA Suite · Arranque, módulos y archivos
   ------------------------------------------------------------
   Al abrir la aplicación se elige el módulo con el que trabajar;
   cada módulo pone sus pasos, sus vistas y su resultado dentro de
   la misma interfaz (ui/comun.js). Aquí queda lo que no es de
   ningún módulo: la pantalla de inicio, los archivos, los
   catálogos y el menú.
   ============================================================ */
import { leerProyecto } from './core/esquema.js';
import { opciones } from './core/variante.js';
import { cargarCatalogos, ORIGENES, SUELOS } from './core/catalogos.js';
import { abrirImportador } from './ui/importador.js';
import { S, $, hacerCalculo, calcularConAviso, ajustarModo, exportarPDF, avisoLectura, importarGeotecnico,
         registrarImportador } from './ui/comun.js';
import { MODULOS, moduloPorId } from './modulos/registro.js';
import { montarAyudaFlotante, abrirAyuda } from './ui/ayuda.js';
import { bulboExportar, bulboImportar, bulboQuitar } from './ui/bulbo.js';

registrarImportador(abrirImportador);

/* ============================================================
   Pantalla de inicio: el selector de módulo
   ============================================================ */
/* Un croquis por módulo, con la misma paleta que las secciones. */
const CROQUIS = {
  hinca: `<svg viewBox="0 0 200 120" aria-hidden="true">
    <path d="M10 30 H100 V112 H10 Z" fill="#efe0b4"/>
    <path d="M100 70 H190 V112 H100 Z" fill="#e6d39c"/>
    <path d="M10 30 H100 M100 70 H190" stroke="#6b5f49" stroke-width="2" fill="none"/>
    <rect x="97" y="26" width="6" height="74" fill="#4a5a6a"/>
    <path d="M100 44 L48 70" stroke="#9c3d2e" stroke-width="2.5"/>
    <path d="M62 63 L40 74" stroke="#9c3d2e" stroke-width="7" stroke-linecap="round" opacity=".55"/>
    <rect x="103" y="40" width="8" height="8" fill="#9c3d2e"/>
  </svg>`,
  muro: `<svg viewBox="0 0 200 120" aria-hidden="true">
    <path d="M10 26 H112 V96 H10 Z" fill="#efe0b4"/>
    <path d="M10 96 H190 V114 H10 Z" fill="#dcc584"/>
    <path d="M124 80 H190 V96 H124 Z" fill="#e6d39c"/>
    <path d="M10 26 H112 M124 80 H190" stroke="#6b5f49" stroke-width="2" fill="none"/>
    <path d="M112 22 H124 V82 H150 V98 H62 V82 H104 Z" fill="#b9c2cc" stroke="#4a5a6a" stroke-width="1.5"/>
    <path d="M115 28 V92 H68 M121 34 V92 H146" stroke="#9c3d2e" stroke-width="1.6" fill="none"/>
  </svg>`,
  losa: `<svg viewBox="0 0 200 120" aria-hidden="true">
    <path d="M10 84 H190 V114 H10 Z" fill="#e6d39c"/>
    <rect x="22" y="70" width="156" height="14" fill="#b9c2cc" stroke="#4a5a6a" stroke-width="1.5"/>
    <rect x="44" y="30" width="8" height="40" fill="#c8d0d8" stroke="#4a5a6a"/>
    <rect x="96" y="30" width="8" height="40" fill="#c8d0d8" stroke="#4a5a6a"/>
    <rect x="148" y="30" width="8" height="40" fill="#c8d0d8" stroke="#4a5a6a"/>
    <path d="M48 26 v-8 M100 26 v-8 M152 26 v-8" stroke="#4a5c70" stroke-width="2"/>
  </svg>`,
  zapata: `<svg viewBox="0 0 200 120" aria-hidden="true">
    <path d="M10 60 H190 V114 H10 Z" fill="#e6d39c"/>
    <path d="M10 60 H190" stroke="#8a7d63" stroke-width="1.2"/>
    <rect x="62" y="80" width="76" height="18" fill="#b9c2cc" stroke="#4a5a6a" stroke-width="1.5"/>
    <rect x="92" y="22" width="16" height="58" fill="#c8d0d8" stroke="#4a5a6a"/>
    <path d="M100 6 v12" stroke="#4a5c70" stroke-width="2"/><path d="M100 20 l-4 -7 h8 z" fill="#4a5c70"/>
    <path d="M62 98 L62 106 Q100 118 138 106 L138 98 Z" fill="rgba(126,155,110,.55)" stroke="#5d7a4f"/>
  </svg>`,
};

function pintarInicio() {
  const cont = $('#tarjetasModulos');
  cont.textContent = '';
  MODULOS.forEach(mod => {
    const b = document.createElement('button');
    b.type = 'button';
    b.className = 'tarjeta-modulo' + (mod.proximamente ? ' proximamente' : '');
    b.disabled = !!mod.proximamente;
    b.innerHTML = `<div class="croquis">${CROQUIS[mod.id] || ''}</div>
      <div class="titulo-modulo">${mod.nombre}${mod.enPruebas ? ' <span class="en-pruebas">En pruebas</span>' : ''}</div>
      <div class="desc-modulo">${mod.descripcion || ''}</div>
      <div class="pie-modulo">${mod.proximamente ? 'Próximamente' : 'Empezar un proyecto nuevo'}</div>`;
    if (!mod.proximamente) b.onclick = () => nuevoProyecto(mod);
    cont.appendChild(b);
  });
  $('#btVolver').hidden = !S.mod;
}

function mostrarInicio(si) {
  document.body.classList.toggle('en-inicio', si);
  if (si) pintarInicio();
}

/* Cambiar de proyecto no debe tirar trabajo sin avisar. */
const puedeDescartar = () => !S.sucio
  || confirm('Hay cambios sin guardar en el proyecto abierto. ¿Seguir sin guardarlos?');

function activarModulo(mod, modelo, ruta) {
  S.mod = mod;
  S.m = modelo;
  S.R = null; S.F = null; S.errores = [];
  S.ruta = ruta || null;
  /* GT2-01: el proceso principal guarda en la ruta del proyecto que de verdad está cargado */
  if (window.hinca.rutaActiva) window.hinca.rutaActiva(S.ruta).catch(() => {});
  S.sucio = false;
  S.caducado = true;
  S.paso = mod.pasos()[0].id;
  S.vista = mod.vistaInicial || mod.vistas()[0].id;
  $('#nombreModulo').textContent = mod.corto || mod.nombre;
  $('#estadoArchivo').textContent = ruta || 'Sin guardar';
  textoCatalogos();
  mostrarInicio(false);
  ajustarModo();
  hacerCalculo();
}

function nuevoProyecto(mod) {
  if (!puedeDescartar()) return;
  activarModulo(mod, mod.modeloPorDefecto(), null);
}

/* ============================================================
   Archivo
   ------------------------------------------------------------
   Todos los módulos guardan en .hinca; el archivo dice de cuál es.
   ============================================================ */
const serializar = () => JSON.stringify({ ...S.m, modulo: S.mod.id, esquema: S.mod.ESQUEMA }, null, 2);

/* GT3-07: mientras se guarda (el diálogo puede tardar) el usuario puede seguir editando, abrir
   otro proyecto o volver a guardar. Al acabar solo se da por guardado lo que se escribió: el
   proyecto tiene que ser el mismo objeto y no haber cambiado desde que se serializó (S.rev); un
   segundo guardado espera al primero y un error de escritura se dice. */
let guardando = null;
async function guardar(comoNuevo) {
  if (!S.mod) return null;
  if (guardando) return guardando;
  guardando = (async () => {
    const m0 = S.m, rev0 = S.rev || 0, texto = serializar();
    let r;
    try { r = await window.hinca.guardar(texto, comoNuevo, comoNuevo ? null : S.ruta); }   // GT2-01
    catch (e) { alert('No se ha podido guardar el proyecto:\n' + ((e && e.message) || e)); return null; }
    if (!r) return null;                                     // cancelado
    if (S.m === m0) {
      S.ruta = r.ruta;
      const alDia = (S.rev || 0) === rev0;
      if (alDia) S.sucio = false;
      $('#estadoArchivo').textContent = r.ruta + (alDia ? '' : ' •');
    }
    /* el proceso principal toma como suya la ruta del proyecto que está abierto ahora */
    if (window.hinca.rutaActiva) window.hinca.rutaActiva(S.ruta).catch(() => {});
    return r;
  })();
  try { return await guardando; } finally { guardando = null; }
}

function cargarTexto(texto, ruta) {
  try {
    const { datos, modulo } = leerProyecto(texto);                 // GT-25: forma comprobada antes de migrar
    const mod = moduloPorId(modulo);
    if (!mod || mod.proximamente) {
      throw new Error(`es de un módulo que esta versión no tiene («${datos.modulo}»). Actualiza GeoTrack.`);
    }
    activarModulo(mod, mod.migrar(datos), ruta);
  } catch (e) {
    alert('No se ha podido abrir el proyecto:\n' + e.message);
  }
}

async function abrir() {
  const r = await window.hinca.abrir();
  if (r && puedeDescartar()) cargarTexto(r.datos, r.ruta);
}

/* ============================================================
   Catálogos
   ============================================================ */
function textoCatalogos() {
  const propios = ORIGENES.filter(o => o.usuario).length;
  $('#estadoCatalogos').textContent =
    (S.mod && S.mod.textoCatalogos ? S.mod.textoCatalogos() : `${SUELOS.length} suelos`)
    + (propios ? ` · ${propios} catálogo${propios > 1 ? 's' : ''} propio${propios > 1 ? 's' : ''}` : '');
}

async function cargarLosCatalogos() {
  const info = await window.hinca.catalogos();
  const { avisos } = cargarCatalogos(info.catalogos);
  S.avisos = [...(info.avisos || []), ...avisos];
  textoCatalogos();
  if (S.avisos.length) console.warn('Catálogos:', S.avisos);
}

/* ============================================================
   Arranque
   ============================================================ */
async function arrancar() {
  S.version = await window.hinca.version();
  $('#version').textContent = 'v' + S.version;
  await cargarLosCatalogos();

  MODULOS.forEach(m => { if (m.montarOrbita) m.montarOrbita(); });
  montarAyudaFlotante();
  $('#btAyuda').addEventListener('click', () => abrirAyuda());

  $('#btCalcular').addEventListener('click', calcularConAviso);
  $('#btModulos').addEventListener('click', () => mostrarInicio(true));
  $('#btVolver').addEventListener('click', () => mostrarInicio(false));
  $('#btAbrirInicio').addEventListener('click', abrir);
  /* los cuadros nativos dejan a veces la ventana sin teclado: se le devuelve el foco */
  const conFoco = f => (...a) => { const r = f(...a); if (window.hinca.reenfocar) window.hinca.reenfocar(); return r; };
  window.confirm = conFoco(window.confirm.bind(window));
  window.alert = conFoco(window.alert.bind(window));
  document.addEventListener('keydown', e => {
    if (e.key === 'F9' && S.mod && !document.body.classList.contains('en-inicio')) {
      e.preventDefault(); calcularConAviso();
    }
  });

  /* 3.13.10: qué comprueba esta instalación (core/variante.js) */
  if (window.hinca.variante) Object.assign(opciones, await window.hinca.variante().catch(() => ({})));
  const ini = await window.hinca.proyectoInicial();
  if (ini) cargarTexto(ini.datos, ini.ruta);
  else mostrarInicio(true);

  window.hinca.onAbrirProyecto(p => { if (puedeDescartar()) cargarTexto(p.datos, p.ruta); });
  window.hinca.onGeoProgreso(p => avisoLectura(p));
  window.hinca.onMenu(async acc => {
    const enProyecto = !!S.mod && !document.body.classList.contains('en-inicio');
    switch (acc) {
      case 'inicio': mostrarInicio(true); break;
      case 'nuevo':
        if (S.mod) nuevoProyecto(S.mod); else mostrarInicio(true);
        break;
      case 'calcular': if (enProyecto) calcularConAviso(); break;
      case 'abrir': await abrir(); break;
      case 'geotecnico': if (enProyecto) await importarGeotecnico(); break;
      case 'bulboExportar': if (enProyecto) await bulboExportar(); break;
      case 'bulboImportar': if (enProyecto) await bulboImportar(); break;
      case 'bulboQuitar': if (enProyecto) bulboQuitar(); break;
      case 'guardar': await guardar(false); break;
      case 'guardarComo': await guardar(true); break;
      case 'pdf': if (enProyecto) await exportarPDF(); break;
      case 'ayuda': abrirAyuda(); break;
      case 'recargarCatalogos':
        await cargarLosCatalogos();
        if (enProyecto) { ajustarModo(); hacerCalculo(); }
        break;
    }
  });
}

arrancar();
