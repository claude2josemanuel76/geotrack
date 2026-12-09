/* ============================================================
   HINCA Suite · Medición del elemento hincado
   ------------------------------------------------------------
   Piezas y acero reales de cada caso, no por metro ni por 100 m:

   · Pantalla corrida, un tramo abierto de longitud Lm:
       carriles   n = ⌈Lm/s⌉ + 1   (uno en cada extremo)
       tablestaca n = ⌈Lm/b⌉

   · Foso, recinto cerrado de lados B y L (luces libres):
       carriles   uno en cada esquina y, en cada lado, ⌈lado/s⌉ − 1
                  intermedios; en total Σ⌈lado/s⌉. La separación
                  real de cada lado es lado/⌈lado/s⌉ ≤ s.
       tablestaca ⌈lado/b⌉ por lado y una pieza de esquina en cada
                  vértice, que se pesa como una tablestaca más.

   Todas las piezas tienen la misma longitud, H + D.
   ============================================================ */

/**
 * @param {object} R       resultado del cálculo de la pared (calcular)
 * @param {object} donde   { cerrado:false, Lm } o { cerrado:true, B, L }
 * @returns {object|null}  medición, o null si no hay elemento elegido
 */
export function medicion(R, donde) {
  if (!R || !R.gob) return null;
  const car = R.elemento === 'carril' ? R.mejorCarril : null;
  const lados = donde.cerrado
    ? [{ nombre: 'Lados de ' + fmt(donde.B) + ' m', lg: +donde.B, veces: 2 },
       { nombre: 'Lados de ' + fmt(donde.L) + ' m', lg: +donde.L, veces: 2 }]
    : [{ nombre: 'Pantalla', lg: +donde.Lm, veces: 1 }];
  const longitudObra = lados.reduce((t, x) => t + x.lg * x.veces, 0);
  if (!(longitudObra > 0)) return null;

  if (car) {
    const s = +car.s, Le = +car.L, kgm = +car.c.kg;
    const nom = car.c.familia === 'perfil' ? 'perfil' : 'carril';
    lados.forEach(x => {
      x.vanos = Math.max(1, Math.ceil(x.lg / s - 1e-9));
      x.sep = x.lg / x.vanos;
      /* en el foso las esquinas se cuentan aparte; en la pantalla, los dos extremos van en el tramo */
      x.piezas = donde.cerrado ? x.vanos - 1 : x.vanos + 1;
    });
    const esquinas = donde.cerrado ? 4 : 0;
    const n = esquinas + lados.reduce((t, x) => t + x.piezas * x.veces, 0);
    const kgPieza = Le * kgm;
    return {
      tipo: 'carril', nom, nombre: car.c.nom, cerrado: !!donde.cerrado, longitudObra,
      lados, esquinas, n, Le, s, kgm, kgPieza, metros: n * Le, kg: n * kgPieza,
    };
  }

  const t = R.gob.tab, p = t && t.perfil;
  if (!p) return null;
  const b = (+p.b || 600) / 1000, Le = +R.inp.H + +t.D;
  lados.forEach(x => { x.piezas = Math.max(1, Math.ceil(x.lg / b - 1e-9)); });
  const esquinas = donde.cerrado ? 4 : 0;
  const n = esquinas + lados.reduce((t2, x) => t2 + x.piezas * x.veces, 0);
  /* el peso por metro de una tablestaca: el del catálogo si lo da; si no, kg/m² × ancho */
  const kgmCat = +p.kgm > 0 ? +p.kgm : 0;
  const kgm = kgmCat || +p.peso * b;
  const kgPieza = kgm * Le;
  return {
    tipo: 'tablestaca', nom: 'tablestaca', nombre: p.nom, cerrado: !!donde.cerrado, longitudObra,
    lados, esquinas, n, Le, b, peso: +p.peso, kgm, kgmCat: !!kgmCat, kgPieza,
    superficie: n * b * Le, metros: n * Le, kg: n * kgPieza,
  };
}

const fmt = v => (Math.round(v * 100) / 100).toFixed(2).replace('.', ',');

/** Texto corto del número de piezas, para el panel y la nota. */
export function textoPiezas(M) {
  if (!M) return '—';
  const pl = M.tipo === 'tablestaca' ? 'tablestacas' : M.nom + 'es';
  if (!M.cerrado) return M.n + ' ' + pl + ' en ' + fmt(M.longitudObra) + ' m de pantalla';
  const inter = M.n - M.esquinas;
  return M.n + ' ' + pl + ' en ' + fmt(M.longitudObra) + ' m de perímetro ('
    + (M.tipo === 'tablestaca' ? inter + ' en los lados + 4 piezas de esquina'
                               : '4 en las esquinas + ' + inter + ' intermedios') + ')';
}

/** Una línea por lado: cuántas piezas y a qué separación real. */
export function textoLado(M, x) {
  const pl = M.tipo === 'tablestaca' ? 'tablestacas' : M.nom + 'es';
  const cada = x.veces > 1 ? ' en cada uno' : '';
  if (M.tipo === 'tablestaca') return x.piezas + ' ' + pl + cada + ' (' + x.piezas + ' × ' + fmt(M.b) + ' m = '
    + fmt(x.piezas * M.b) + ' m)';
  return (M.cerrado ? x.piezas + ' intermedios' : x.piezas + ' ' + pl) + cada + ' · '
    + x.vanos + ' vanos de ' + fmt(x.sep) + ' m';
}

const fmt1 = v => (Math.round(v * 10) / 10).toFixed(1).replace('.', ',');
const miles = v => Math.round(v).toLocaleString('es-ES');

/**
 * Filas [concepto, valor] de la medición, las mismas en el panel, la nota y
 * la sección del perfil.
 */
export function filasMedicion(M) {
  if (!M) return [];
  const tab = M.tipo === 'tablestaca';
  const sg = tab ? 'tablestaca' : M.nom, pl = tab ? 'tablestacas' : M.nom + 'es';
  const f = [['Número de ' + pl, textoPiezas(M)]];
  if (M.cerrado) {
    M.lados.forEach(x => f.push([x.nombre + ' (×2)', textoLado(M, x)]));
    f.push(tab ? ['Piezas de esquina', '4, una en cada vértice (se pesan como una tablestaca)']
               : ['Esquinas', '4 ' + pl + ', uno en cada vértice']);
  } else if (!tab) {
    f.push(['Separación real', fmt(M.lados[0].sep) + ' m (' + M.lados[0].vanos + ' vanos; la de cálculo es '
      + fmt(M.s) + ' m)']);
  } else {
    f.push(['Ancho cubierto', M.n + ' × ' + fmt(M.b) + ' m = ' + fmt(M.n * M.b) + ' m']);
  }
  f.push(['Longitud de cada ' + sg, fmt(M.Le) + ' m']);
  f.push(['Peso de cada ' + sg, miles(M.kgPieza) + ' kg ('
    + (tab && !M.kgmCat ? fmt1(M.peso) + ' kg/m² × ' + fmt(M.b) + ' m × ' + fmt(M.Le) + ' m'
           : fmt1(M.kgm) + ' kg/m × ' + fmt(M.Le) + ' m') + ')']);
  if (tab) f.push(['Superficie de pantalla', fmt1(M.superficie) + ' m²']);
  f.push(['Metros de ' + sg, fmt1(M.metros) + ' m (' + M.n + ' × ' + fmt(M.Le) + ' m)']);
  f.push(['Acero total', fmt(M.kg / 1000) + ' t (' + M.n + ' × ' + miles(M.kgPieza) + ' kg)']);
  return f;
}
