/* ============================================================
   HINCA Suite · Asistente de importación del estudio geotécnico
   ------------------------------------------------------------
   Lo leído NUNCA entra solo en el proyecto: se enseña en una
   tabla editable, con los datos que no venían en el informe
   marcados como asumidos, y hasta que no se acepta no se toca
   nada. Un estudio geotécnico se interpreta, no se obedece.
   ============================================================ */
import { analizarTabla, filasDeTexto, aEstratosDeProyecto,
         normalizarDeIA } from '../core/geotecnico.js';
import { filasDeOcr } from '../core/ocrtabla.js';
import { cargarModelo, infoModelo } from '../core/geomodelo/modelo.js';
import { interpretarDocumento } from '../core/geomodelo/interprete.js';
import { documentoDeOrigen, ejemplosDeConfirmacion } from '../core/geomodelo/importacion.js';

/* de dónde sale un dato, para la ayuda emergente de su celda */
function textoFuente(f) {
  if (!f) return '';
  const partes = [];
  if (f.pagina) partes.push('Página ' + f.pagina);
  if (f.texto) partes.push('«' + String(f.texto).slice(0, 140) + '»');
  if (f.criterio) partes.push(f.criterio);
  if (f.recomendado) partes.push('valor recomendado por el informe para el cálculo');
  return partes.join(' · ');
}

/* De las palabras que ha devuelto el OCR, página a página, a filas de celdas.
   Se hace aquí y no en el proceso principal porque esto es interpretación, y
   la interpretación vive en el núcleo, donde se puede probar. */
function filasDelOcr(paginas) {
  const filas = [];
  (paginas || []).forEach(p => {
    if (p && p.palabras && p.palabras.length) filas.push(...filasDeOcr(p).filas);
  });
  return filas;
}

const f2 = x => (x === null || x === undefined || !isFinite(x) ? '' : String(x).replace('.', ','));

const CAMPOS = [
  ['n', 'Estrato', 'texto', 180],
  ['e', 'Espesor (m)', 'num', 84],
  ['dr', 'Comport.', 'dr', 92],
  ['g', 'γ', 'num', 66],
  ['gs', 'γsat', 'num', 66],
  ['phi', 'φ′ (°)', 'num', 62],
  ['c', 'c′ (kPa)', 'num', 68],
  ['cu', 'cu (kPa)', 'num', 70],
  ['N', 'N SPT', 'num', 60],
  ['dd', 'δ/φ′', 'num', 58],
  ['kh', 'kh', 'num', 80],
];

/**
 * Abre el asistente y resuelve con los estratos aceptados, o con null.
 * @param {{filas: string[][], nombre: string, avisos: string[]}} origen
 * @returns {Promise<object[]|null>}
 */
export function abrirImportador(origen) {
  return new Promise(resolve => {
    const fondo = document.createElement('div');
    fondo.className = 'modal-fondo';
    const caja = document.createElement('div');
    caja.className = 'modal';
    fondo.appendChild(caja);
    document.body.appendChild(fondo);

    let estratos = [];
    let candidatas = [];
    let avisos = [...(origen.avisos || [])];
    let ia = { configurada: false };
    let trabajando = false;
    /* el modelo geotécnico propio: el documento que lee, su lectura y el
       nivel freático que propone */
    let doc = null, modelo = null, lectura = null, aplicarAgua = true;

    const cerrar = valor => { fondo.remove(); resolve(valor); };

    /* Lo que ha leído el modelo entra, como todo, por la tabla de revisión.
       Cada estrato recuerda lo que propuso el modelo y de dónde lo sacó: lo
       primero para aprender de lo que el usuario confirme, lo segundo para
       enseñárselo. */
    const desdeModelo = res => {
      lectura = res;
      const c = aEstratosDeProyecto(normalizarDeIA(res.estratos));
      estratos = c.estratos.map((e, i) => {
        const x = res.estratos[i] || {};
        e.__leido = { g: x.g, gs: x.gs, phi: x.phi, c: x.c, cu: x.cu, N: x.N };
        return e;
      });
      const pct = Math.round(100 * res.confianza);
      avisos = [
        ...(origen.avisos || []),
        ...(res.confianza < 0.5 ? ['Lectura pobre: el modelo apenas ha encontrado datos en este informe '
          + '(suele pasar con escaneos de mala calidad o con informes que dan los parámetros en '
          + 'figuras). Revisa todo con el informe delante antes de aplicar.'] : []),
        `Leído por el modelo geotécnico de HINCA a partir de ${res.origen || 'el informe'}. `
          + `Ha encontrado el ${pct} % de los datos clave (espesor, γ, φ′ y cohesión). `
          + 'Pasa el ratón por cada celda para ver de qué página y de qué texto sale.',
        ...res.avisos,
        ...c.avisos,
      ];
      pintar();
    };

    /* Intenta primero el modelo; si no saca nada, el lector de tablas de siempre. */
    const leerConModelo = async (perfil) => {
      if (!doc) return false;
      if (!modelo) {
        let propios = [];
        try { propios = await window.hinca.geoAprendido(); } catch { propios = []; }
        modelo = cargarModelo(propios || []);
      }
      const res = interpretarDocumento(doc, modelo, perfil ? { perfil } : {});
      if (!res.estratos.length) return false;
      desdeModelo(res);
      return true;
    };

    /* el botón de OCR solo tiene sentido con un PDF que no se haya leído ya así */
    const ocrPosible = () => origen.ext === '.pdf' && origen.ruta && !origen.ocr;

    /* Estratigrafía ya interpretada: entra por el mismo sitio que todo lo
       demás, o sea por la tabla de revisión. */
    const desdeEstratigrafia = (lista, notas) => {
      const c = aEstratosDeProyecto(normalizarDeIA(lista));
      estratos = c.estratos;
      avisos = [
        'Estratigrafía leída de un archivo interpretado, no del documento '
        + 'original. Revísala contra el estudio antes de aplicarla.',
        ...(notas ? ['Nota del archivo: ' + notas] : []),
        ...c.avisos,
      ];
      pintar();
    };

    const interpretar = filas => {
      const r = analizarTabla(filas);
      avisos = [...(origen.avisos || []), ...r.avisos];
      candidatas = r.candidatas || [];
      const c = aEstratosDeProyecto(r.estratos);
      avisos = [...avisos, ...c.avisos];
      estratos = c.estratos;
      pintar();
    };

    function pintar() {
      caja.textContent = '';

      const h = document.createElement('h2');
      h.textContent = 'Importar estudio geotécnico';
      caja.appendChild(h);

      const sub = document.createElement('p');
      sub.className = 'ayuda';
      sub.textContent = origen.nombre
        ? `Archivo: ${origen.nombre}${origen.paginas ? ' · ' + origen.paginas + ' páginas' : ''}`
        : 'Tabla pegada a mano';
      caja.appendChild(sub);

      avisos.forEach(a => {
        const d = document.createElement('div');
        d.className = 'aviso';
        d.textContent = a;
        caja.appendChild(d);
      });

      if (lectura && estratos.length) caja.appendChild(barraModelo());

      if (!estratos.length) {
        if (ocrPosible()) caja.appendChild(bloqueOcr());
        caja.appendChild(bloqueManual());
        caja.appendChild(bloqueIA());
        caja.appendChild(zonaPegar(interpretar, candidatas));
      } else {
        const p = document.createElement('p');
        p.className = 'ayuda';
        p.innerHTML = '';
        p.textContent = 'Revisa y corrige antes de aplicar. Las celdas en ámbar llevan un '
          + 'valor tomado de la biblioteca de suelos porque el informe no lo daba'
          + (lectura ? '; las azules, un valor leído del informe, y las verdes, uno que el informe recomienda para el cálculo.' : '.');
        caja.appendChild(p);
        caja.appendChild(tabla());
        const det = document.createElement('details');
        const sum = document.createElement('summary');
        sum.textContent = 'La tabla no es la correcta · pegar otra a mano';
        det.appendChild(sum);
        if (ocrPosible()) det.appendChild(bloqueOcr());
        det.appendChild(bloqueManual());
        det.appendChild(bloqueIA());
        det.appendChild(zonaPegar(interpretar, candidatas));
        caja.appendChild(det);
      }

      const pie = document.createElement('div');
      pie.className = 'modal-pie';
      const cancelar = document.createElement('button');
      cancelar.className = 'accion';
      cancelar.textContent = 'Cancelar';
      cancelar.onclick = () => cerrar(null);
      const aceptar = document.createElement('button');
      aceptar.className = 'accion principal';
      aceptar.textContent = `Aplicar ${estratos.length} estrato${estratos.length === 1 ? '' : 's'} al proyecto`;
      aceptar.disabled = !estratos.length;
      aceptar.onclick = () => {
        const limpios = estratos.map(e => {
          const { __asumidos, __refencia, __fuentes, __leido, ...limpio } = e;
          return limpio;
        });
        /* lo confirmado enseña al modelo de este equipo (sin esperar a que acabe) */
        if (lectura && doc) {
          const ej = ejemplosDeConfirmacion(doc, estratos, limpios);
          if (ej.length) window.hinca.geoAprender(ej).catch(() => {});
        }
        const f = lectura && lectura.freatico;
        const freatico = f && aplicarAgua ? (f.ninguno ? { ninguno: true } : { v: f.v }) : null;
        cerrar({ estratos: limpios, freatico });
      };
      pie.append(cancelar, aceptar);
      caja.appendChild(pie);
    }

    /* El perfil (qué sondeo, la tabla de cálculo del informe o el texto) y el
       nivel freático que propone el modelo. */
    function barraModelo() {
      const d = document.createElement('div');
      d.className = 'barra-modelo';
      if (lectura.perfiles && lectura.perfiles.length > 1) {
        const et = document.createElement('label');
        et.textContent = 'Perfil del terreno: ';
        const sel = document.createElement('select');
        lectura.perfiles.forEach(p => {
          const op = document.createElement('option');
          op.value = p.id; op.textContent = p.nombre;
          if (p.id === lectura.perfil) op.selected = true;
          sel.appendChild(op);
        });
        sel.onchange = async () => { await leerConModelo(sel.value); };
        et.appendChild(sel);
        d.appendChild(et);
      }
      const f = lectura.freatico;
      if (f && (f.v !== null || f.ninguno)) {
        const et = document.createElement('label');
        et.className = 'casilla';
        const cb = document.createElement('input');
        cb.type = 'checkbox';
        cb.checked = aplicarAgua;
        cb.onchange = () => { aplicarAgua = cb.checked; };
        et.appendChild(cb);
        et.appendChild(document.createTextNode(f.ninguno
          ? ' El informe no detectó nivel freático: dejar el agua por debajo de la pantalla'
          : ` Aplicar también el nivel freático: ${String(f.v).replace('.', ',')} m (página ${f.pagina})`));
        et.title = textoFuente(f);
        d.appendChild(et);
      }
      const nota = document.createElement('span');
      nota.className = 'ayuda';
      nota.textContent = `Modelo geotécnico de HINCA · entrenado el ${infoModelo.entrenado} con ${infoModelo.informes} informes · funciona en este equipo, sin conexión`;
      d.appendChild(nota);
      return d;
    }

    function tabla() {
      const t = document.createElement('table');
      t.className = 'datos importa';
      const thead = document.createElement('thead');
      const trh = document.createElement('tr');
      CAMPOS.forEach(([, et, , w]) => {
        const th = document.createElement('th');
        th.textContent = et;
        th.style.width = w + 'px';
        trh.appendChild(th);
      });
      trh.appendChild(document.createElement('th'));
      thead.appendChild(trh);
      t.appendChild(thead);

      const tb = document.createElement('tbody');
      estratos.forEach((e, i) => {
        const tr = document.createElement('tr');
        CAMPOS.forEach(([k, , tipo]) => {
          const td = document.createElement('td');
          const fuente = (e.__fuentes || {})[k === 'e' ? 'espesor' : k];
          if ((e.__asumidos || []).includes(k === 'e' ? 'espesor' : k)) {
            td.className = 'asumido';
            td.title = 'Valor tomado de la biblioteca de suelos'
              + (e.__refencia ? ' (' + e.__refencia + ')' : '');
          } else if (fuente) {
            td.className = 'leido' + (fuente.recomendado ? ' recomendado' : '');
            td.title = textoFuente(fuente);
          }
          let ctrl;
          if (tipo === 'dr') {
            ctrl = document.createElement('select');
            [['gran', 'Granular'], ['coh', 'Cohesivo']].forEach(([v, n]) => {
              const op = document.createElement('option');
              op.value = v; op.textContent = n;
              if (e.dr === v) op.selected = true;
              ctrl.appendChild(op);
            });
          } else {
            ctrl = document.createElement('input');
            if (tipo === 'num') { ctrl.type = 'number'; ctrl.step = 'any'; }
            ctrl.value = tipo === 'num' ? (isFinite(e[k]) ? e[k] : '') : (e[k] ?? '');
          }
          ctrl.addEventListener('input', () => {
            e[k] = tipo === 'num' ? (ctrl.value === '' ? null : +ctrl.value) : ctrl.value;
            e.__asumidos = (e.__asumidos || []).filter(a => a !== (k === 'e' ? 'espesor' : k));
            td.classList.remove('asumido');
          });
          td.appendChild(ctrl);
          tr.appendChild(td);
        });
        const tdx = document.createElement('td');
        const x = document.createElement('button');
        x.className = 'quitar'; x.textContent = '×'; x.title = 'No importar este estrato';
        x.onclick = () => { estratos.splice(i, 1); pintar(); };
        tdx.appendChild(x); tr.appendChild(tdx);
        tb.appendChild(tr);
      });
      t.appendChild(tb);

      const env = document.createElement('div');
      env.className = 'importa-envoltura';
      env.appendChild(t);
      return env;
    }

    /* Hay informes con texto impecable cuya tabla de estratos es una foto
       pegada en medio. Ahí no hay nada que extraer: hay que mirarla. */
    function bloqueOcr() {
      const d = document.createElement('div');
      d.className = 'bloque-ia manual';
      const t = document.createElement('b');
      t.textContent = 'Leer las páginas como imagen';
      const p = document.createElement('p');
      p.className = 'ayuda';
      p.textContent = 'Si la tabla de estratos es una imagen pegada dentro del PDF, '
        + 'del texto no sale nada. Esto pinta las páginas y las pasa por el '
        + 'reconocimiento óptico de Windows, aquí, sin mandar nada a ninguna parte.';
      const fila = document.createElement('div');
      fila.className = 'fila-ia';
      const b = document.createElement('button');
      b.className = 'accion';
      b.textContent = 'Reconocer el texto de las páginas…';
      b.onclick = async () => {
        if (trabajando) return;
        trabajando = true;
        b.disabled = true;
        b.textContent = 'Reconociendo…';
        try {
          const r = await window.hinca.geoOcr(origen.ruta);
          if (r && r.ocr) {
            origen.ocr = r.ocr;
            origen.avisos = r.avisos || [];
            origen.filas = filasDelOcr(r.ocr);
            doc = documentoDeOrigen(origen);
            if (await leerConModelo()) return;
            interpretar(origen.filas);
            return;
          }
          avisos = [...avisos, ...((r && r.avisos) || ['No se ha podido reconocer el PDF.'])];
          pintar();
        } catch (e) {
          alert('No se ha podido reconocer el PDF: ' + e.message);
        } finally { trabajando = false; }
      };
      fila.appendChild(b);
      d.append(t, p, fila);
      return d;
    }

    /* Vía sin clave ni coste: la aplicación saca el texto, lo interpreta
       quien sea fuera —una persona o un asistente— y vuelve como .hgeo. */
    function bloqueManual() {
      const d = document.createElement('div');
      d.className = 'bloque-ia manual';
      const t = document.createElement('b');
      t.textContent = 'Interpretarlo fuera, sin clave ni coste';
      const p = document.createElement('p');
      p.className = 'ayuda';
      p.textContent = 'Guarda el texto del estudio en un archivo, pídele la '
        + 'estratigrafía a quien la vaya a interpretar y vuelve aquí con el '
        + 'archivo .hgeo que te devuelva. El propio texto lleva dentro las '
        + 'instrucciones y el formato, así que no hay que explicar nada.';
      const fila = document.createElement('div');
      fila.className = 'fila-ia';
      const b = document.createElement('button');
      b.className = 'accion';
      b.textContent = 'Guardar el texto del estudio…';
      b.onclick = async () => {
        try {
          const r = await window.hinca.geoTexto(origen.filas || [], origen.nombre);
          if (r) {
            avisos = [...avisos, 'Texto guardado en ' + r.ruta + ' (' + r.lineas
              + ' líneas). Cuando tengas el .hgeo, vuelve a Importar estudio '
              + 'geotécnico y elígelo.'];
            pintar();
          }
        } catch (e) { alert('No se ha podido guardar: ' + e.message); }
      };
      fila.appendChild(b);
      d.append(t, p, fila);
      return d;
    }

    /* La interpretación asistida saca el texto del equipo, así que se presenta
       como lo que es: una excepción, explicada y con confirmación aparte. */
    function bloqueIA() {
      const d = document.createElement('div');
      d.className = 'bloque-ia';
      const t = document.createElement('b');
      t.textContent = 'Interpretar con ayuda de IA';
      d.appendChild(t);

      const p = document.createElement('p');
      p.className = 'ayuda';
      p.textContent = ia.configurada
        ? 'Envía el texto del estudio a la API de Anthropic para que extraiga la '
          + 'estratigrafía. El texto SALE DE ESTE EQUIPO. Lo que devuelva se revisa '
          + 'en esta misma tabla antes de aplicarse.'
        : 'Puedes pedirle a un modelo de lenguaje que interprete el estudio cuando la '
          + 'lectura automática no lo consiga. Hace falta una clave propia de la API de '
          + 'Anthropic, y ten en cuenta que el texto del estudio saldría de este equipo.';
      d.appendChild(p);

      if (pidiendoClave) { d.appendChild(campoClave()); return d; }

      if (trabajando) {
        const e = document.createElement('p');
        e.className = 'ayuda';
        e.textContent = 'Interpretando…';
        d.appendChild(e);
        return d;
      }

      const fila = document.createElement('div');
      fila.className = 'fila-ia';
      if (ia.configurada) {
        const b = document.createElement('button');
        b.className = 'accion principal';
        b.textContent = 'Enviar e interpretar con IA';
        b.onclick = usarIA;
        const cfg = document.createElement('button');
        cfg.className = 'accion';
        cfg.textContent = 'Cambiar clave';
        cfg.onclick = configurarIA;
        const pista = document.createElement('span');
        pista.className = 'ayuda';
        pista.textContent = 'clave ' + ia.pista + ' · modelo ' + ia.modelo;
        fila.append(b, cfg, pista);
      } else {
        const cfg = document.createElement('button');
        cfg.className = 'accion';
        cfg.textContent = 'Configurar clave de la API…';
        cfg.onclick = configurarIA;
        fila.appendChild(cfg);
      }
      d.appendChild(fila);
      return d;
    }

    /* Electron no admite window.prompt, así que la clave se pide aquí mismo. */
    let pidiendoClave = false;
    function configurarIA() { pidiendoClave = true; pintar(); }

    function campoClave() {
      const d = document.createElement('div');
      d.className = 'fila-ia';
      const i = document.createElement('input');
      i.type = 'password';
      i.placeholder = 'sk-ant-…';
      i.autocomplete = 'off';
      i.spellcheck = false;
      i.className = 'clave-ia';
      const g = document.createElement('button');
      g.className = 'accion principal';
      g.textContent = 'Guardar clave';
      g.onclick = async () => {
        try { ia = await window.hinca.iaConfigurar({ clave: i.value }); }
        catch (e) { alert('No se ha podido guardar: ' + e.message); }
        pidiendoClave = false;
        pintar();
      };
      const b = document.createElement('button');
      b.className = 'accion';
      b.textContent = 'Cancelar';
      b.onclick = () => { pidiendoClave = false; pintar(); };
      const n = document.createElement('span');
      n.className = 'ayuda';
      n.textContent = 'Se guarda en la carpeta de datos de la aplicación, nunca en el proyecto.';
      d.append(i, g, b, n);
      return d;
    }

    async function usarIA() {
      trabajando = true; pintar();
      let r;
      try { r = await window.hinca.iaInterpretar(origen.filas || [], origen.nombre); }
      catch (e) { r = { ok: false, error: String(e.message || e) }; }
      trabajando = false;
      if (!r || r.cancelado) { pintar(); return; }
      if (!r.ok) {
        avisos = [...avisos, 'La interpretación con IA no ha salido: ' + (r.error || 'motivo desconocido')];
        pintar(); return;
      }
      const leidos = normalizarDeIA(r.estratos);
      const c = aEstratosDeProyecto(leidos);
      estratos = c.estratos;
      avisos = [
        'Estratigrafía propuesta por el modelo a partir de ' + r.enviadas + ' líneas del '
        + 'estudio. Revísala entera: es una interpretación, no una lectura.',
        ...(r.notas ? ['Nota del modelo: ' + r.notas] : []),
        ...c.avisos,
      ];
      if (!estratos.length) avisos.push('El modelo no ha encontrado ninguna estratigrafía.');
      pintar();
    }

    function zonaPegar(alInterpretar, previas) {
      const d = document.createElement('div');
      d.className = 'pegar';
      const p = document.createElement('p');
      p.className = 'ayuda';
      p.textContent = 'Copia la tabla de estratos del informe o de una hoja de cálculo y '
        + 'pégala aquí. Vale separada por tabuladores, por punto y coma o por barras.';
      const ta = document.createElement('textarea');
      ta.rows = 9;
      /* Si el documento traía filas con pinta de datos de suelo se precargan:
         es mucho más cómodo corregirlas que teclear la tabla entera. */
      if (previas && previas.length) {
        ta.value = previas.map(f => f.join(String.fromCharCode(9))).join(String.fromCharCode(10));
        p.textContent = 'Estas son las filas del documento que parecen datos de suelos. '
          + 'Añade arriba una línea de cabecera con los nombres de columna '
          + '(por ejemplo: Nombre, Espesor, γ, γsat, φ′, c′, cu) y vuelve a interpretar.';
      }
      ta.placeholder = 'Nº\tLitología\tEspesor (m)\tγ\tγsat\tφ′\tc′\tcu\n'
        + '1\tRelleno antrópico\t1,80\t17,0\t19,0\t28\t0\t0';
      const b = document.createElement('button');
      b.className = 'accion';
      b.textContent = 'Interpretar lo pegado';
      b.onclick = () => alInterpretar(filasDeTexto(ta.value));
      d.append(p, ta, b);
      return d;
    }

    (async () => {
      try { ia = await window.hinca.iaEstado(); } catch { ia = { configurada: false }; }
      if (origen.hgeo) { desdeEstratigrafia(origen.hgeo, origen.notas); return; }
      if (origen.ocr && origen.ocr.length) {
        origen.filas = filasDelOcr(origen.ocr);
      }
      /* primero el modelo geotécnico propio; si no saca nada, el lector de tablas */
      try {
        doc = documentoDeOrigen(origen);
        if (await leerConModelo()) return;
      } catch (e) {
        console.error('Modelo geotécnico:', e);
      }
      interpretar(origen.filas || []);
    })();
    fondo.addEventListener('mousedown', ev => { if (ev.target === fondo) cerrar(null); });
    document.addEventListener('keydown', function esc(ev) {
      if (ev.key === 'Escape') { document.removeEventListener('keydown', esc); cerrar(null); }
    });
  });
}
