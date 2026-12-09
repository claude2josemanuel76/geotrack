/* ============================================================
   HINCA Suite · Muros de hormigón · Dimensionado del armado
   ------------------------------------------------------------
   ALZADO: ménsula empotrada en la zapata, con el empuje sobre su
   propio trasdós. Armadura vertical principal en el trasdós, con
   refuerzo de arranque si sale a cuenta; vertical de la cara vista
   igual que la del trasdós (o a su misma separación), horizontal por
   cuantía mínima y la cabeza cerrada con patillas y dos redondos.
   Todas las separaciones salen de la de la vertical del trasdós.
   ZAPATA: la puntera flecta hacia arriba por la reacción del
   terreno (armadura inferior); el talón, hacia abajo por el peso de
   las tierras (armadura superior). Esfuerzos de cálculo con
   1,35·G + 1,5·Q; fisuración con G + ψ2·Q.
   ============================================================ */
import { empujePlano, GW } from './empujes.js';
import { espesorAlzado } from './modelo.js';
import { estratoEn, alturaTerreno } from '../calculo.js';
import { fuerzasMuro, tensionesBase, combinacionesQ, pesoQ } from './estabilidad.js';
import { armaduraFlexion, momentoUltimo, minimaMecanica, cortanteSinArmadura, aberturaFisura,
         elegirBarras } from './seccion.js';
import { areaPorMetro, anclajeConPatilla, solape, cuantiasMinimas, masaBarra, SEPARACIONES } from './materiales.js';
import { pareja } from '../formato.js';

/* cifras con coma decimal, como en el resto de la nota */
const fx = n => x => x.toFixed(n).replace('.', ',');
const f1 = fx(1), f2 = fx(2), f3 = fx(3);

/* ---------------- esfuerzos en el alzado ---------------- */
/**
 * Momentos y cortantes por metro en secciones del alzado, a s m de la coronación.
 * @returns {{s:number[], MG:number[], MQ:number[], VG:number[], VQ:number[]}}
 */
export function esfuerzosAlzado(ctx, fase, paso = 0.02) {
  const { G, cargas } = ctx;
  const E = empujePlano(ctx, 0, G.hz, fase, paso);
  const nod = E.nodos;                                 // de la coronación (s = 0) hacia abajo
  /* MC y VC: la parte de MQ y VQ que sale de las cargas de coronación (Hc, Mc), que
     pueden tener cualquier signo; se separa para la envolvente de las dos caras (GT-03) */
  const out = { s: [], MG: [], MQ: [], VG: [], VQ: [], MC: [], VC: [], MW: [], VW: [] };
  /* GT-04: el agua de delante empuja la cara vista hacia el trasdós (signo negativo).
     Lámina a la cota ywF; sobre una sección a la cota y, con h = ywF − y:
     V = −γw·h²/2 y M = −γw·h³/6. */
  const ywF = ctx.agua && isFinite(+ctx.agua.nfI) ? G.yF - +ctx.agua.nfI : -Infinity;
  let VG = 0, VQ = 0, MG = 0, MQ = 0;
  const Hc = +cargas.Hc || 0, Mc = +cargas.Mc || 0;
  for (let i = 0; i < nod.length; i++) {
    const s = E.yTop - nod[i].y;
    if (i > 0) {
      const ds = nod[i - 1].y - nod[i].y;
      /* el momento crece con el cortante que ya traía más el del tramo */
      const dVG = (nod[i - 1].ehG + nod[i].ehG) / 2 * ds, dVQ = (nod[i - 1].ehQ + nod[i].ehQ) / 2 * ds;
      MG += VG * ds + (nod[i - 1].ehG * ds * ds / 3 + nod[i].ehG * ds * ds / 6);
      MQ += VQ * ds + (nod[i - 1].ehQ * ds * ds / 3 + nod[i].ehQ * ds * ds / 6);
      VG += dVG; VQ += dVQ;
    }
    out.s.push(s);
    out.MG.push(MG); out.MQ.push(MQ + Hc * s + Mc);
    out.VG.push(VG); out.VQ.push(VQ + Hc);
    out.MC.push(Hc * s + Mc); out.VC.push(Hc);
    const hw = Math.max(0, ywF - nod[i].y);
    out.MW.push(-GW * hw ** 3 / 6); out.VW.push(-GW * hw ** 2 / 2);
  }
  return out;
}

/* ---------------- esfuerzos en la zapata ---------------- */
/* Reparto de tensiones bajo la zapata con las fuerzas de una fase multiplicadas
   por sus coeficientes (gG en las permanentes, gQ en las variables). Sin conQv
   no cuentan las variables verticales, que pesan pero estabilizan. */
/* GT-11: conQv puede ser la combinación de las variables {vert, empuje, coron} */
const combDe = c => (typeof c === 'object' && c ? c : { vert: c === false ? 0 : 1, empuje: 1, coron: 1 });
function repartoFactorizado(F, B, gG, gQ, conQv = true) {
  const comb = combDe(conQv);
  const f = x => (x.clase === 'Q' ? gQ * pesoQ(x, comb) : gG);
  let V = 0, Mo = 0;
  for (const x of F.lista) {
    if (x.V !== undefined) { V += f(x) * x.V; Mo += f(x) * x.V * x.x; }
    if (x.H !== undefined && x.tipo !== 'frente') Mo -= f(x) * x.H * x.y;
    if (x.M !== undefined) Mo -= f(x) * x.M;
  }
  const e = B / 2 - (V > 0 ? Mo / V : 0);
  const T = tensionesBase(V, e, B);
  /* σ(x) desde la punta: lineal, o triangular si hay despegue */
  const sigma = x => {
    if (!(V > 0)) return 0;
    if (Math.abs(e) <= B / 6) return T.smax + (T.smin - T.smax) * (e >= 0 ? x / B : (B - x) / B);
    const c = T.contacto;
    const d = e >= 0 ? x : B - x;                    // distancia al borde más cargado
    return d >= c ? 0 : T.smax * (1 - d / c);
  };
  return { V, e, ...T, sigma };
}

/**
 * Momentos y cortantes en las secciones críticas de puntera y talón.
 * @param {number} dT, dP  cantos útiles (m) de la armadura superior e inferior, para el cortante a un canto
 * @param {boolean} conQv  con las sobrecargas sobre el talón (o sin ellas: también hay que probarlo)
 */
export function esfuerzosZapata(ctx, fase, gG, gQ, dT, dP, paso = 0.02, conQv = true) {
  const { G, cargas, mat } = ctx;
  const F = fuerzasMuro(ctx, fase, paso);
  const R = repartoFactorizado(F, G.B, gG, gQ, conQv);
  const gQv = gQ * combDe(conQv).vert;
  const gc = mat.peso || 25;
  const dx = 0.01;
  /* --- puntera: sección en la cara vista del alzado; el peso propio alivia (con 1,0) --- */
  let Mp = 0, Vp = 0;
  for (let x = dx / 2; x < G.xF0; x += dx) {
    const net = R.sigma(x) - gc * G.hz;
    Mp += net * (G.xF0 - x) * dx;
    if (x < G.xF0 - dP) Vp += net * dx;
  }
  /* --- talón: sección en el trasdós; tierras, peso propio y sobrecargas hacia abajo --- */
  const ywT = G.Htot - ctx.agua.nfT;
  let Mt = 0, Vt = 0;
  const q = +cargas.q || 0, Fr = cargas.franja || {};
  const fa = G.xB1 + (+Fr.a || 0), fb = fa + (+Fr.b || 0);
  for (let x = G.xB0 + dx / 2; x < G.B; x += dx) {
    const yt = G.Htot + alturaTerreno(G.terreno, x - G.xB1);
    let wS = 0;
    for (let y = G.hz + 0.025; y < yt; y += 0.05) {
      const L = estratoEn(ctx.estratos, Math.max(G.Htot - y, 0));
      wS += (y < ywT ? L.gs : L.g) * Math.min(0.05, yt - (y - 0.025));
    }
    const wQ = q + (+Fr.q > 0 && x >= fa && x <= fb ? +Fr.q : 0);
    const net = gG * (wS + gc * G.hz) + gQv * wQ - R.sigma(x);
    Mt += net * (x - G.xB0) * dx;
    if (x > G.xB0 + dT) Vt += net * dx;
  }
  /* la componente vertical del empuje actúa en el extremo del talón */
  const EvG = F.E.EvG || 0, EvQ = F.E.EvQ || 0;
  Mt += (gG * EvG + gQv * EvQ) * (G.B - G.xB0);
  Vt += gG * EvG + gQv * EvQ;
  return { puntera: { M: Mp, V: Vp }, talon: { M: Mt, V: Vt }, reparto: R };
}

/* ---------------- dimensionado ---------------- */
/**
 * Armado completo del muro a partir de las fases calculadas.
 * @param {object} ctx  {G, estratos, agua, cargas, hip, mat: {H, A, amb, rec, recZ, diametros, peso}}
 * @param {string[]} fases
 * @param {{gG:number, gQ:number}} EX
 */
export function armarMuro(ctx, fases, EX) {
  const { G, hip, mat } = ctx;
  const { H: Hc, A: Ac } = mat;
  const cm = cuantiasMinimas(Ac.id);
  const diam = mat.diametros && mat.diametros.length ? mat.diametros : [10, 12, 16, 20, 25];
  const wmax = mat.amb.wmax;
  const avisos = [];
  const comp = [];

  /* --- esfuerzos del alzado: envolvente de las fases --- */
  /* GT-03 · Envolvente de las dos caras. Las cargas de coronación (MC, VC) son variables
     y pueden faltar: cuentan solo donde desfavorecen.
     · Trasdós (momento positivo): γG·MG + γQ·(MQ − MC + máx(MC, 0)).
     · Cara vista (momento negativo): 1,0·MG + γG·MW + γQ·mín(MC, 0); el empuje es
       permanente y favorable, la sobrecarga del trasdós, favorable, puede faltar, y el
       agua de delante (MW, GT-04) desfavorece. En el trasdós el agua de delante no se
       descuenta: puede bajar, y quitarla queda del lado de la seguridad. */
  const porFase = fases.map(f => esfuerzosAlzado(ctx, f));
  const s = porFase[0].s;
  const sinFav = (p, i) => p.MQ[i] - p.MC[i] + Math.max(p.MC[i], 0);
  const sinFavV = (p, i) => p.VQ[i] - p.VC[i] + Math.max(p.VC[i], 0);
  const Md = s.map((_, i) => Math.max(...porFase.map(p => EX.gG * p.MG[i] + EX.gQ * sinFav(p, i))));
  const Vd = s.map((_, i) => Math.max(...porFase.map(p => EX.gG * p.VG[i] + EX.gQ * sinFavV(p, i))));
  const Mqp = s.map((_, i) => Math.max(...porFase.map(p => p.MG[i] + hip.psi2 * sinFav(p, i))));
  const MdNeg = s.map((_, i) => Math.min(0, ...porFase.map(p => p.MG[i] + EX.gG * p.MW[i] + EX.gQ * Math.min(p.MC[i], 0))));
  const VdNeg = s.map((_, i) => Math.min(0, ...porFase.map(p => p.VG[i] + EX.gG * p.VW[i] + EX.gQ * Math.min(p.VC[i], 0))));
  const MqpNeg = s.map((_, i) => Math.min(0, ...porFase.map(p => p.MG[i] + p.MW[i] + hip.psi2 * Math.min(p.MC[i], 0))));
  const hayNeg = MdNeg.some(x => x < -1e-6);
  const iB = s.length - 1;

  /* --- horizontal del alzado: cuantía mínima total, mitad en cada cara --- */
  const tB = G.tb * 1000;
  const rhoH = cm.muroHorizontal * (hip.juntas ? 0.5 : 1);
  const AsH = rhoH * tB * 1000 / 2;
  /* el diámetro de la horizontal hace falta ya para el canto útil de la vertical;
     su separación se ajusta luego a la de la vertical */
  const horiz0 = elegirBarras(AsH, { diametros: diam.filter(p => p <= 16), sMax: 30 });
  const phiH = horiz0 ? horiz0.phi : 12;

  /* --- vertical del trasdós: todos los emparrillados que valen en el arranque --- */
  const rec = mat.rec, recZ = mat.recZ;
  const dDe = (t, phiV) => t * 1000 - rec - phiH - phiV / 2;             // mm
  const cBar = rec + phiH;                                               // recubrimiento de la barra vertical
  const necesaria = (i, phiV) => {
    const t = espesorAlzado(G, s[i]);
    const d = dDe(t, phiV);
    const flex = armaduraFlexion(Md[i], d, Hc, Ac);
    return { t, d, flex, As: Math.max(flex.As, minimaMecanica(d, Hc, Ac), cm.muroVertical * t * 1e6) };
  };
  const candidatos = [];
  for (const phi of diam.slice().sort((a, b) => a - b)) {
    const nb = necesaria(iB, phi);
    if (!nb.flex.ok) continue;
    for (const sep of SEPARACIONES) {
      if (sep > 30 || sep * 10 - phi < 20) continue;                     // hueco libre entre barras ≥ 20 mm
      const As = areaPorMetro(phi, sep);
      if (As < nb.As) continue;
      if (aberturaFisura(Mqp[iB], nb.t * 1000, dDe(nb.t, phi), cBar, phi, sep, Hc).wk > wmax) continue;
      candidatos.push({ v: { phi, s: sep, As }, nb });
    }
  }
  const alz = { s, Md, Vd, Mqp, MdNeg, VdNeg, MqpNeg, horiz: horiz0, AsH, rhoH };

  /* cara vista con momento negativo: armadura necesaria y fisura en todas las secciones */
  const frenteNec = phi => {
    if (!hayNeg) return { As: 0, i: -1 };
    let peor = { As: 0, i: -1 };
    for (let i = 0; i <= iB; i++) {
      if (!(MdNeg[i] < -1e-6)) continue;
      const t = espesorAlzado(G, s[i]), d = dDe(t, phi);
      const fl = armaduraFlexion(-MdNeg[i], d, Hc, Ac);
      const As = fl.ok ? Math.max(fl.As, minimaMecanica(d, Hc, Ac)) : Infinity;
      if (As > peor.As) peor = { As, i };
    }
    return peor;
  };
  const frenteFisura = (phi, sep) => !hayNeg || s.every((_, i) => !(MqpNeg[i] < -1e-6)
    || aberturaFisura(-MqpNeg[i], espesorAlzado(G, s[i]) * 1000, dDe(espesorAlzado(G, s[i]), phi), cBar, phi, sep, Hc).wk <= wmax);
  const frenteVale = b => !!b && (!hayNeg || (b.As >= frenteNec(b.phi).As - 1e-6 && frenteFisura(b.phi, b.s)));
  if (!candidatos.length) {
    const nb = necesaria(iB, diam[diam.length - 1]);
    alz.ok = false;
    alz.motivo = nb.flex.ok ? 'no hay emparrillado que cumpla la fisura' : 'la sección no resiste a flexión sin armadura de compresión';
    comp.push({ g: 'alzado', c: 'Flexión en la base del alzado', ok: false,
      v: nb.flex.ok ? 'ningún emparrillado admitido limita la fisura' : 'μ = ' + f3(nb.flex.mu) + ': el espesor no basta',
      e: 'sección dúctil' });
    return { alzado: alz, zapata: null, comp, avisos, ok: false };
  }

  /* refuerzo de arranque: la mitad de las barras (cada 2s) arriba, si cabe; las dos
     son del mismo diámetro y en el arranque quedan a la separación s */
  const refuerzoDe = (vert, nBase) => {
    if (vert.s * 2 > 30) return {};
    const AsMitad = areaPorMetro(vert.phi, vert.s * 2);
    let iCorte = -1;
    for (let i = 0; i <= iB; i++) {
      const t = espesorAlzado(G, s[i]);
      const d = dDe(t, vert.phi);
      const basta = momentoUltimo(AsMitad, d, Hc, Ac) >= Md[i]
        && AsMitad >= Math.max(minimaMecanica(d, Hc, Ac), cm.muroVertical * t * 1e6)
        && aberturaFisura(Mqp[i], t * 1000, d, cBar, vert.phi, vert.s * 2, Hc).wk <= wmax;
      if (!basta) { iCorte = i; break; }
    }
    if (iCorte < 0) return { verticalCompleta: { phi: vert.phi, s: vert.s * 2 } };   // ni siquiera hace falta
    /* desde la sección donde ya no basta, más el decalaje (d) y el anclaje */
    const lb = anclajeConPatilla(vert.phi, Hc, Ac, true) / 1000;
    const hRef = Math.min(G.H, G.H - s[iCorte] + nBase.d / 1000 + lb);
    return hRef < 0.75 * G.H ? { refuerzo: { phi: vert.phi, s: vert.s * 2, h: Math.ceil(hRef * 20) / 20 } } : {};
  };

  /* --- esfuerzos de la zapata: no dependen del armado del alzado --- */
  const hzmm = G.hz * 1000;
  let phiZ = 16;
  const dZ = phi => hzmm - recZ - phi / 2;
  /* envolvente de las fases, con y sin las sobrecargas sobre el talón */
  /* GT-11: todas las combinaciones de las variables (con y sin cada grupo, y al revés si es reversible) */
  const casos = fases.flatMap(f => combinacionesQ(fuerzasMuro(ctx, f, 0.02).lista, ctx.cargas).map(c => [f, c]));
  const Ez = casos.map(([f, c]) => esfuerzosZapata(ctx, f, EX.gG, EX.gQ, dZ(phiZ) / 1000, dZ(phiZ) / 1000, 0.02, c));
  const Es = casos.map(([f, c]) => esfuerzosZapata(ctx, f, 1, hip.psi2, dZ(phiZ) / 1000, dZ(phiZ) / 1000, 0.02, c));
  const mx = (L, f) => Math.max(...L.map(f));
  const MpD = mx(Ez, z => z.puntera.M), VpD = mx(Ez, z => z.puntera.V);
  const MtD = mx(Ez, z => z.talon.M), VtD = mx(Ez, z => z.talon.V);
  const MtNeg = Math.max(0, -Math.min(...Ez.map(z => z.talon.M)));       // talón con tracción abajo
  const MpS = mx(Es, z => z.puntera.M), MtS = mx(Es, z => z.talon.M);
  const AsMinZ = d => Math.max(minimaMecanica(d, Hc, Ac), cm.zapataCara * hzmm * 1000);
  const disenaCara = (Mdis, Mser, seps) => {
    let mejor = null;
    for (const phi of diam.slice().sort((a, b) => a - b)) {
      const d = dZ(phi);
      const fl = armaduraFlexion(Math.max(Mdis, 0), d, Hc, Ac);
      if (!fl.ok) continue;
      const nec = Math.max(fl.As, AsMinZ(d));
      const b = elegirBarras(nec, { diametros: [phi], separaciones: seps, sMax: 30,
        fisura: (p, sep) => aberturaFisura(Math.max(Mser, 0), hzmm, dZ(p), recZ, p, sep, Hc).wk <= wmax });
      if (b && (!mejor || b.As < mejor.As - 1e-6)) mejor = { ...b, d, nec, flex: fl.As };
    }
    return mejor;
  };
  const AsF = 0.3 * cm.muroVertical * tB * 1000;
  const conSep = (As, seps, phis) => elegirBarras(As, { diametros: phis, separaciones: seps, sMax: 30 });

  /* --- unificación, para que la obra sea sencilla y siempre del lado de la seguridad ---
     Todas las separaciones salen de la de la vertical del trasdós en el arranque (S):
     · la cara vista, a la separación del trasdós corrido (Sc), con su mismo diámetro
       (o con el menor que cubre su cuantía si el mismo cuesta mucho, o si se pide);
     · la horizontal del alzado, a S o a 2S;
     · las dos caras de la zapata, a una misma separación S, S/2 o 2S, de modo que las
       esperas caen sobre sus barras; el reparto, igual en las dos caras y a la
       separación de la horizontal si vale;
     · la cabeza, cerrada con patillas de las dos caras y dos redondos longitudinales.
     Cada emparrillado del trasdós que vale arrastra así todo lo demás, y se queda el
     que cumple con menos acero medido (las mallas a menos de 15 cm, con un 4 % de castigo). */
  const solucion = ({ v: vert, nb: nBase }) => {
    const S = vert.s;
    const familia = (...k) => [...new Set(k.map(f => S * f))].filter(x => SEPARACIONES.includes(x));
    const a = { vertical: vert, refuerzo: null, ...refuerzoDe(vert, nBase) };
    /* si con la mitad de las barras basta, ese emparrillado ya es otro candidato */
    if (a.verticalCompleta && candidatos.some(c => c.v.phi === vert.phi && c.v.s === vert.s * 2)) return null;
    const corr = a.refuerzo ? { phi: vert.phi, s: vert.s * 2 } : (a.verticalCompleta || vert);
    const Sc = corr.s;
    const igual = { phi: corr.phi, s: Sc, As: areaPorMetro(corr.phi, Sc) };
    const menor = conSep(AsF, [Sc], diam.filter(p => p <= corr.phi)) || igual;
    /* con 'auto', el mismo diámetro si lo que añade no pasa del 15 % del acero vertical del trasdós */
    const AsTrasdos = igual.As + (a.refuerzo ? areaPorMetro(vert.phi, a.refuerzo.s) * a.refuerzo.h / G.H : 0);
    const modoF = hip.caraVista || 'auto';
    a.frente = modoF === 'igual' || (modoF === 'auto' && igual.As - menor.As <= 0.15 * AsTrasdos + 1e-6) ? igual : menor;
    /* GT-03: con momento negativo, la cara vista tiene que resistirlo */
    if (hayNeg && !frenteVale(a.frente)) {
      const otra = [igual, menor].find(frenteVale)
        || elegirBarras(AsF, { diametros: diam, separaciones: familia(1, 0.5, 2), sMax: 30,
             fisura: (p, sp) => frenteVale({ phi: p, s: sp, As: areaPorMetro(p, sp) }) })
        || elegirBarras(AsF, { diametros: diam, sMax: 30,
             fisura: (p, sp) => frenteVale({ phi: p, s: sp, As: areaPorMetro(p, sp) }) });
      if (otra) a.frente = otra; else a.frenteNoBasta = true;
    }
    a.horiz = conSep(AsH, familia(1, 2), diam.filter(p => p <= 16)) || horiz0;
    /* coronación: las verticales se doblan en patilla hacia la otra cara y dos redondos
       longitudinales cierran la cabeza en las esquinas de las patillas */
    const phiCor = diam.find(p => p >= Math.max(12, a.horiz ? a.horiz.phi : 12)) || 12;
    const libre = G.tc * 1000 - 2 * rec - 2 * phiH;
    a.coronacion = { n: 2, phi: phiCor, patilla: Math.max(Math.floor((libre - corr.phi) / 10) * 10, 100) };
    /* zapata */
    let inf = null, sup = null, libreZ = false;
    for (const sp of familia(1, 0.5, 2)) {
      const i = disenaCara(Math.max(MpD, MtNeg), MpS, [sp]), u = disenaCara(MtD, MtS, [sp]);
      if (i && u && (!inf || i.As + u.As < inf.As + sup.As - 1e-6)) { inf = i; sup = u; }
    }
    if (!inf || !sup) {
      inf = disenaCara(Math.max(MpD, MtNeg), MpS);
      sup = disenaCara(MtD, MtS);
      libreZ = true;
    }
    const z = { inferior: inf, superior: sup };
    if (inf && sup) {
      const AsRep = Math.max(cm.zapataCara * hzmm * 1000, 0.2 * inf.As, 0.2 * sup.As);
      z.repartoInf = z.repartoSup = (a.horiz && conSep(AsRep, [a.horiz.s], diam.filter(p => p <= 16)))
        || conSep(AsRep, familia(1, 2), diam.filter(p => p <= 16))
        || elegirBarras(AsRep, { diametros: diam.filter(p => p <= 16), sMax: 30 });
    }
    /* lo que se comprueba con este armado: cortantes y anclaje */
    const VRd = cortanteSinArmadura(nBase.d, vert.As, Hc);
    const usoAnclaje = Math.min(nBase.flex.As / vert.As, 1);
    const lbNec = anclajeConPatilla(vert.phi, Hc, Ac, true, usoAnclaje);
    const lbDisp = inf && sup ? hzmm - recZ - inf.phi - sup.phi / 2 : 0;
    const VRp = inf ? cortanteSinArmadura(inf.d, inf.As, Hc) : 0, VRt = sup ? cortanteSinArmadura(sup.d, sup.As, Hc) : 0;
    const VRdF = hayNeg ? cortanteSinArmadura(dDe(espesorAlzado(G, s[iB]), a.frente.phi), a.frente.As, Hc) : Infinity;
    const cumple = !!(inf && sup) && Vd[iB] <= VRd && lbDisp >= lbNec && !a.frenteNoBasta && -VdNeg[iB] <= VRdF
      && (!(G.Lp > 0) || VpD <= VRp) && (!(G.Lt > 0) || VtD <= VRt);
    const kg = inf && sup ? medirMuro(G, { alzado: a, zapata: z }, mat).acero : Infinity;
    const peso = kg * (S < 15 ? 1.04 : 1);
    return { a, z, nBase, VRd, usoAnclaje, lbNec, lbDisp, VRp, VRt, cumple, kg, peso, libreZ };
  };
  let el = null;
  for (const c of candidatos) {
    const r = solucion(c);
    if (!r) continue;
    if (!el || (r.cumple && !el.cumple) || (r.cumple === el.cumple && (r.peso < el.peso - 1e-6
        || (Math.abs(r.peso - el.peso) <= 1e-6 && r.a.vertical.s > el.a.vertical.s)))) el = r;
  }
  const vert = el.a.vertical, nBase = el.nBase, inf = el.z.inferior, sup = el.z.superior;
  Object.assign(alz, el.a);
  alz.dBase = nBase.d;
  alz.AsNecBase = nBase.As;
  alz.AsFlexBase = nBase.flex.As;
  alz.AsFrenteMin = AsF;

  comp.push({ g: 'alzado', c: 'Flexión en la base del alzado',
    ok: true, v: `Md = ${f1(Md[iB])} kN·m/m · As nec ${Math.round(nBase.As)} mm²/m, dispuesta ${Math.round(vert.As)} mm²/m`,
    e: 'As ≥ As nec' });
  comp.push({ g: 'alzado', c: 'Cortante en la base del alzado', ok: Vd[iB] <= el.VRd,
    v: `Vd = ${pareja(Vd[iB], el.VRd, undefined, 1).join(' kN/m frente a VRd,c = ')} kN/m`, e: 'sin armadura transversal' });
  const fis = aberturaFisura(Mqp[iB], G.tb * 1000, nBase.d, cBar, vert.phi, vert.s, Hc);
  comp.push({ g: 'alzado', c: 'Fisuración en la base del alzado', ok: fis.wk <= wmax, els: true,
    v: `wk = ${pareja(fis.wk, wmax)[0]} mm (σs = ${Math.round(fis.sigmaS)} MPa)`, e: `≤ ${pareja(fis.wk, wmax)[1]} mm` });
  alz.fisura = fis;
  alz.VRd = el.VRd;

  /* --- GT-03 · cara vista con momento negativo --- */
  if (hayNeg) {
    const fr = alz.frente;
    let peor = null;
    for (let i = 0; i <= iB; i++) {
      if (!(MdNeg[i] < -1e-6)) continue;
      const t = espesorAlzado(G, s[i]), d = dDe(t, fr.phi);
      const Mu = momentoUltimo(fr.As, d, Hc, Ac);
      const r = Mu / -MdNeg[i];
      if (!peor || r < peor.r) peor = { r, i, Mu, d };
    }
    const okF = !alz.frenteNoBasta && peor.r >= 1 - 1e-6;
    comp.push({ g: 'alzado', c: 'Flexión de la cara vista (momento negativo)', ok: okF,
      v: `Md = ${f1(-MdNeg[peor.i])} kN·m/m a ${f2(s[peor.i])} m de la coronación · Mu = ${f1(peor.Mu)} kN·m/m con ${fr.phi}/${fr.s}`,
      e: 'Mu ≥ Md' });
    let wkF = 0;
    for (let i = 0; i <= iB; i++) if (MqpNeg[i] < -1e-6) {
      const t = espesorAlzado(G, s[i]);
      wkF = Math.max(wkF, aberturaFisura(-MqpNeg[i], t * 1000, dDe(t, fr.phi), cBar, fr.phi, fr.s, Hc).wk);
    }
    if (MqpNeg.some(x => x < -1e-6)) comp.push({ g: 'alzado', c: 'Fisuración de la cara vista', ok: wkF <= wmax, els: true,
      v: `wk = ${pareja(wkF, wmax)[0]} mm`, e: `≤ ${pareja(wkF, wmax)[1]} mm` });
    if (VdNeg[iB] < -1e-6) {
      const VRdF = cortanteSinArmadura(dDe(espesorAlzado(G, s[iB]), fr.phi), fr.As, Hc);
      comp.push({ g: 'alzado', c: 'Cortante en la base con momento negativo', ok: -VdNeg[iB] <= VRdF,
        v: `Vd = ${pareja(-VdNeg[iB], VRdF, undefined, 1).join(' kN/m frente a VRd,c = ')} kN/m`, e: 'sin armadura transversal' });
    }
    if (alz.frenteNoBasta) avisos.push('La cara vista no admite armado que resista el momento negativo de las cargas de '
      + 'coronación con este espesor: hay que engrosar el alzado o reducir esas cargas.');
  }

  /* --- zapata --- */
  const zap = { puntera: { Md: MpD, Vd: VpD, Mqp: MpS }, talon: { Md: MtD, Vd: VtD, Mqp: MtS }, inferior: inf, superior: sup,
                reparto: Ez[0].reparto };
  if (!inf || !sup) {
    comp.push({ g: 'zapata', c: 'Flexión de la zapata', ok: false, v: 'el canto no basta', e: 'sección dúctil' });
    return { alzado: alz, zapata: zap, comp, avisos, ok: false };
  }
  if (el.libreZ) avisos.push('La parrilla de la zapata no cabe a la separación de las esperas del alzado ni a su '
    + 'mitad o su doble: se ha armado con la separación que mejor resuelve cada cara.');
  const VRp = el.VRp, VRt = el.VRt;
  if (G.Lp > 0) {
    comp.push({ g: 'zapata', c: 'Flexión de la puntera', ok: true,
      v: `Md = ${f1(MpD)} kN·m/m · As nec ${Math.round(inf.nec)}, dispuesta ${Math.round(inf.As)} mm²/m`, e: 'As ≥ As nec' });
    comp.push({ g: 'zapata', c: 'Cortante en la puntera', ok: VpD <= VRp,
      v: `Vd = ${pareja(VpD, VRp, undefined, 1).join(' kN/m frente a VRd,c = ')} kN/m`, e: 'sin armadura transversal' });
  }
  if (G.Lt > 0) {
    comp.push({ g: 'zapata', c: 'Flexión del talón', ok: true,
      v: `Md = ${f1(MtD)} kN·m/m · As nec ${Math.round(sup.nec)}, dispuesta ${Math.round(sup.As)} mm²/m`, e: 'As ≥ As nec' });
    comp.push({ g: 'zapata', c: 'Cortante en el talón', ok: VtD <= VRt,
      v: `Vd = ${pareja(VtD, VRt, undefined, 1).join(' kN/m frente a VRd,c = ')} kN/m`, e: 'sin armadura transversal' });
  }
  /* armadura de reparto, a lo largo del muro: la misma en las dos caras */
  zap.repartoInf = el.z.repartoInf;
  zap.repartoSup = el.z.repartoSup;
  zap.VRp = VRp; zap.VRt = VRt;

  /* --- anclaje de la armadura del alzado en la zapata (con patilla) --- */
  alz.anclaje = { necesario: el.lbNec, disponible: el.lbDisp };
  comp.push({ g: 'alzado', c: 'Anclaje del alzado en la zapata', ok: el.lbDisp >= el.lbNec,
    v: `necesarios ${Math.round(el.lbNec)} mm con patilla, caben ${Math.round(el.lbDisp)} mm`, e: 'lb,d ≤ canto disponible' });
  /* esperas en la junta de hormigonado */
  alz.solape = solape(vert.phi, Hc, Ac, true, el.usoAnclaje);

  return { alzado: alz, zapata: zap, comp, avisos, ok: comp.every(x => x.ok) };
}

/* ---------------- mediciones ---------------- */
/** Hormigón, encofrado y acero por metro de muro (acero con un 10 % de solapes y despuntes). */
export function medirMuro(G, arm, mat) {
  const gc = mat.peso || 25;
  const hormigon = (G.tc + G.tb) / 2 * G.H + G.B * G.hz + (G.diente ? G.diente.b * G.diente.h : 0);
  const limpieza = G.B * 0.10;
  const caraV = Math.hypot(G.H, G.xF1 - G.xF0), caraT = Math.hypot(G.H, G.xB1 - G.xB0);
  const encofrado = caraV + caraT + 2 * G.hz + (G.diente ? 2 * G.diente.h : 0);
  let kg = 0;
  const partidas = [];
  const barras = (nombre, b, porMetro, largo) => {
    if (!b) return;
    const k = porMetro * largo * masaBarra(b.phi);
    kg += k;
    partidas.push({ nombre, phi: b.phi, s: b.s, porMetro, largo, kg: k });
  };
  if (arm && arm.alzado && arm.alzado.vertical) {
    const A = arm.alzado, rec = mat.rec / 1000, recZ = mat.recZ / 1000;
    const pata = phi => 12 * phi / 1000;
    const enZap = G.hz - recZ;
    const v = A.refuerzo ? { phi: A.vertical.phi, s: A.refuerzo.s } : (A.verticalCompleta || A.vertical);
    const cor = A.coronacion ? A.coronacion.patilla / 1000 : 0;
    barras('Alzado · vertical del trasdós', v, 100 / v.s, G.H - rec + cor + enZap + pata(v.phi));
    if (A.refuerzo) barras('Alzado · refuerzo de arranque', A.refuerzo, 100 / A.refuerzo.s, A.refuerzo.h + enZap + pata(A.refuerzo.phi));
    barras('Alzado · vertical de la cara vista', A.frente, 100 / A.frente.s, G.H - rec + cor + enZap + pata(A.frente.phi));
    if (A.horiz) barras('Alzado · horizontal, dos caras', A.horiz, 2 * G.H * 100 / A.horiz.s, 1);
    if (A.coronacion) barras('Alzado · longitudinal de coronación', A.coronacion, A.coronacion.n, 1);
    const Z = arm.zapata;
    if (Z && Z.inferior) barras('Zapata · inferior transversal', Z.inferior, 100 / Z.inferior.s, G.B - 2 * recZ + 2 * pata(Z.inferior.phi));
    if (Z && Z.superior) barras('Zapata · superior transversal', Z.superior, 100 / Z.superior.s, G.B - 2 * recZ + 2 * pata(Z.superior.phi));
    if (Z && Z.repartoInf) barras('Zapata · reparto inferior', Z.repartoInf, (G.B - 2 * recZ) * 100 / Z.repartoInf.s, 1);
    if (Z && Z.repartoSup) barras('Zapata · reparto superior', Z.repartoSup, (G.B - 2 * recZ) * 100 / Z.repartoSup.s, 1);
  }
  const acero = kg * 1.10;
  return { hormigon, limpieza, encofrado, acero, cuantia: hormigon > 0 ? acero / hormigon : 0,
           partidas, pesoMuro: hormigon * gc };
}
