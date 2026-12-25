// Verifiche delle membrature in acciaio allo SLU secondo le NTC 2018 §4.2, con i passi di calcolo.
// Classificazione §4.2.3.1 (Tab. 4.2.III, 4.2.IV, 4.2.V), resistenze §4.2.4.1.2, aste compresse §4.2.4.1.3.1 (Tab. 4.2.VIII).
// Le tabelle sono state lette sulle pagine del D.M. 17/01/2018 (Suppl. ord. G.U. n. 42 del 20/02/2018, pp. 94, 95, 97, 102).
// Unità: mm, mm², N/mm²; momenti in kNm, forze in kN. Funzioni pure, provate in strumenti/prova_verifiche.ts.
import { CATALOGO_PROFILI } from "./profili_catalogo.js";

import { torsioneMista, puntiI } from "./torsione_mista.js";
import { animaTaglio, curvaSaldato, curvaSaldatoLT, nomeSaldato, proprietaSaldato } from "./saldati.js";
import { parteSporgente, sezioneEfficaceInflessa } from "./classe4.js";
const NTC = "NTC 2018";
const f = (v, d = 2) => Number(v).toLocaleString("it-IT", { maximumFractionDigits: d });
const passo = (cosa, formula, fonte = "") => ({ cosa, formula, fonte });
// E, ν e G: C. Bernuzzi, «Progetto e verifica delle strutture in acciaio secondo le NTC 2018 e l'Eurocodice 3», pagg. 3-4
// (valori di EN 1993-1-1 §3.2.6; nel testo delle NTC 2018 non si trovano).
export const E = 210000;      // N/mm²
export const NU = 0.3, G = E / (2 * (1 + NU));   // G = 80 769 N/mm²

/** Coefficienti parziali, Tab. 4.2.VII. γM1 = 1,10 per i ponti stradali e ferroviari. */
export const GAMMA = { M0: 1.05, M1: 1.05, M1ponti: 1.10, M2: 1.25 };

/** Acciai laminati a caldo, Tab. 4.2.I (UNI EN 10025-2): fyk e ftk per t ≤ 40 mm e 40 < t ≤ 80 mm. */
export const ACCIAI_CARPENTERIA = {
  S235: { fyk: [235, 215], ftk: [360, 360] },
  S275: { fyk: [275, 255], ftk: [430, 410] },
  S355: { fyk: [355, 335], ftk: [510, 470] },
};
export function acciaioCarpenteria(nome, t = 0) {
  const a = ACCIAI_CARPENTERIA[nome];
  if (!a) throw new Error(`Acciaio ${nome} sconosciuto: ${Object.keys(ACCIAI_CARPENTERIA).join(", ")}.`);
  if (t > 80) throw new Error("La Tab. 4.2.I arriva a 80 mm di spessore.");
  const i = t > 40 ? 1 : 0, fyk = a.fyk[i];
  return { nome, fyk, ftk: a.ftk[i], eps: Math.sqrt(235 / fyk), fonte: `${NTC} Tab. 4.2.I` };
}

/**
 * Proprietà di un profilo a I o H laminato, dalla geometria (h, b, tw, tf, r in mm), integrando la larghezza strato per strato:
 * ali, raccordi a quarto di cerchio fra anima e ali, anima. Risultati in mm², mm⁴, mm³, mm.
 */
export function proprietaI({ h, b, tw, tf, r }) {
  const N = 4000, h2 = h / 2, yf = h2 - tf;
  const larghezza = (y) => {                                  // larghezza a distanza y dal baricentro (asse forte)
    const a = Math.abs(y);
    if (a >= yf) return b;
    const u = yf - a;                                          // distanza dalla faccia interna dell'ala
    return u < r ? tw + 2 * (r - Math.sqrt(r * r - (r - u) ** 2)) : tw;
  };
  const altezza = (z) => {                                     // altezza a distanza z dal baricentro (asse debole)
    const a = Math.abs(z);
    if (a <= tw / 2) return h;
    const v = a - tw / 2;
    return v < r ? 2 * tf + 2 * (r - Math.sqrt(r * r - (r - v) ** 2)) : 2 * tf;
  };
  // Simpson su [0, L] con i punti di cambio inclusi negli estremi dei tratti
  const integra = (g, tratti) => tratti.reduce((s, [a, c]) => {
    const n = N, k = (c - a) / n; let t = g(a) + g(c);
    for (let i = 1; i < n; i++) t += (i % 2 ? 4 : 2) * g(a + i * k);
    return s + t * k / 3;
  }, 0);
  const ty = [[0, yf - r], [yf - r, yf], [yf, h2]], tz = [[0, tw / 2], [tw / 2, tw / 2 + r], [tw / 2 + r, b / 2]];
  const A = 2 * integra(larghezza, ty);
  const Iy = 2 * integra((y) => larghezza(y) * y * y, ty), Iz = 2 * integra((z) => altezza(z) * z * z, tz);
  const Wply = 2 * integra((y) => larghezza(y) * y, ty), Wplz = 2 * integra((z) => altezza(z) * z, tz);
  const Avz = A - 2 * b * tf + (tw + 2 * r) * tf;              // [4.2.18]
  return { A, Iy, Iz, Wely: Iy / h2, Welz: Iz / (b / 2), Wply, Wplz, Avz, iy: Math.sqrt(Iy / A), iz: Math.sqrt(Iz / A) };
}

/**
 * Profili laminati: geometria [mm] e valori di catalogo [cm², cm⁴, cm³, cm] per il confronto.
 * Fonte: ArcelorMittal, «Sales programme – Sections and merchant bars», tabelle IPE e HE (dimensioni secondo EN 10365);
 * ogni valore di catalogo è ricontrollato con la geometria in strumenti/prova_verifiche.ts.
 * Gli altri IPE e HE vengono da app/profili_catalogo.js; questi quattro tengono i valori con più cifre.
 */
export const PROFILI = {
  ...CATALOGO_PROFILI,
  "IPE 220": { tipo: "I", h: 220, b: 110, tw: 5.9, tf: 9.2, r: 12, cat: { A: 33.37, Iy: 2772, Iz: 204.9, Wely: 252.0, Wply: 285.4, Welz: 37.25, Wplz: 58.11, Avz: 15.88, iy: 9.11, iz: 2.48 } },
  "IPE 270": { tipo: "I", h: 270, b: 135, tw: 6.6, tf: 10.2, r: 15, cat: { A: 45.94, Iy: 5790, Iz: 419.9, Wely: 428.9, Wply: 484.0, Welz: 62.20, Wplz: 96.95, Avz: 22.14, iy: 11.23, iz: 3.02 } },
  "IPE 330": { tipo: "I", h: 330, b: 160, tw: 7.5, tf: 11.5, r: 18, cat: { A: 62.61, Iy: 11770, Iz: 788.1, Wely: 713.1, Wply: 804.3, Welz: 98.52, Wplz: 153.7, Avz: 30.81, iy: 13.71, iz: 3.55 } },
  "HE 200 B": { tipo: "I", h: 200, b: 200, tw: 9, tf: 15, r: 18, cat: { A: 78.08, Iy: 5696, Iz: 2003, Wely: 569.6, Wply: 642.5, Welz: 200.3, Wplz: 305.8, Avz: 24.83, iy: 8.54, iz: 5.07 } },
};
export function profilo(nome) {
  const p = PROFILI[nome], s = p ? null : nomeSaldato(nome);
  if (s) return { ...s, ...proprietaSaldato(s) };
  if (!p) throw new Error(`Profilo ${nome} non in archivio: ci sono IPE 80-600, HE 100-1000 A, B, M e i saldati come IS 600x250x8x15.`);
  return { nome, ...p, ...proprietaI(p) };
}

/** Limiti c/t di una parte interna compressa (Tab. 4.2.III); alfa e psi descrivono la distribuzione delle tensioni. */
export function limitiInterna({ eps, alfa = 1, psi = 1 }) {
  const l1 = alfa > 0.5 ? 396 * eps / (13 * alfa - 1) : 36 * eps / alfa;
  const l2 = alfa > 0.5 ? 456 * eps / (13 * alfa - 1) : 41.5 * eps / alfa;
  const l3 = psi > -1 ? 42 * eps / (0.67 + 0.33 * psi) : 62 * eps * (1 - psi) * Math.sqrt(-psi);
  return [l1, l2, l3];
}
const classeDa = (ct, lim) => (lim.findIndex((l) => ct <= l + 1e-9) + 1) || 4;

/**
 * Classe di un profilo a I o H (§4.2.3.1). Sollecitazione: NEd [kN] (compressione positiva) e MEd [kNm] attorno all'asse forte.
 * Anima: parte interna (Tab. 4.2.III); ali: piattabande esterne compresse (Tab. 4.2.IV). La classe è la peggiore delle due.
 */
export function classifica(nome, acc, { NEd = 0, MEd = 0 } = {}) {
  const p = profilo(nome), a = acciaioCarpenteria(acc, p.tmax ?? p.tf), eps = a.eps;
  const cw = p.h - 2 * p.tf - 2 * p.r, ctw = cw / p.tw, cf = (p.b - p.tw - 2 * p.r) / 2, ctf = cf / p.tf;
  const N = Math.max(0, NEd) * 1000, M = Math.abs(MEd) * 1e6;
  let alfa, psi;
  if (M === 0 && N > 0) { alfa = 1; psi = 1; }
  else {
    alfa = Math.min(1, 0.5 * (1 + N / (cw * p.tw * a.fyk)));    // asse neutro plastico nell'anima
    const s1 = N / p.A + M / p.Iy * cw / 2, s2 = N / p.A - M / p.Iy * cw / 2;
    psi = s1 > 0 ? s2 / s1 : -1;
  }
  const limW = limitiInterna({ eps, alfa, psi }), limF = [9 * eps, 10 * eps, 14 * eps];  // ali compresse, prudente anche in flessione
  const kw = classeDa(ctw, limW), kf = classeDa(ctf, limF), classe = Math.max(kw, kf);
  const passi = [
    passo("Acciaio", `${acc}: fyk = ${a.fyk} N/mm² (t = ${f(p.tmax ?? p.tf)} mm); ε = √(235/fyk) = ${f(eps, 3)}`, `${NTC} Tab. 4.2.I, Tab. 4.2.III`),
    passo("Anima", `c = h − 2tf − 2r = ${f(cw, 1)} mm; c/t = ${f(ctw, 2)}; α = ${f(alfa, 3)}, ψ = ${f(psi, 3)}; limiti classi 1-2-3: ${limW.map((l) => f(l, 2)).join(" · ")} → classe ${kw}`, `${NTC} Tab. 4.2.III`),
    passo("Ali", `c = (b − tw − 2r)/2 = ${f(cf, 1)} mm; c/t = ${f(ctf, 2)}; limiti 9ε · 10ε · 14ε = ${limF.map((l) => f(l, 2)).join(" · ")} → classe ${kf}`, `${NTC} Tab. 4.2.IV`),
    passo("Classe della sezione", `la peggiore fra anima e ali: classe ${classe}`, `${NTC} §4.2.3.1`),
  ];
  return { classe, anima: { c: cw, ct: ctw, limiti: limW, classe: kw }, ali: { c: cf, ct: ctf, limiti: limF, classe: kf }, alfa, psi, eps, passi };
}

/**
 * Resistenza della sezione a sforzo normale, flessione retta nel piano dell'anima e taglio, con le interazioni del §4.2.4.1.2.
 * NEd positivo = compressione, negativo = trazione [kN]; MEd [kNm]; VEd [kN]. Classe 4: verifica tensionale con Aeff e Weff.
 */
/**
 * Area efficace di un profilo a I o H uniformemente compresso (classe 4), NTC 2018 §4.2.3.1 con rimando a UNI EN 1993-1-5;
 * procedimento come in Bernuzzi (op. cit., pagg. 310-311 e applicazione A12.1 a pagg. 315-316):
 * λp = (c/t) / (28,4 ε √kσ); anima (parte interna, ψ = 1, kσ = 4): ρ = (λp − 0,055 (3 + ψ))/λp² ≤ 1 se λp > 0,673 (12.23);
 * ali (parti sporgenti, kσ = 0,43): ρ = (λp − 0,188)/λp² ≤ 1 se λp > 0,748 (12.24). Aeff = A − Σ (1 − ρ) c t.
 * p: geometria {h, b, tw, tf, r, A}; eps = √(235/fyk).
 */
export function areaEfficaceCompressa(p, eps) {
  const cw = p.h - 2 * p.tf - 2 * p.r, cf = (p.b - p.tw - 2 * p.r) / 2;
  const lw = cw / p.tw / (28.4 * eps * Math.sqrt(4)), lf = cf / p.tf / (28.4 * eps * Math.sqrt(0.43));
  const rw = lw <= 0.673 ? 1 : Math.min(1, (lw - 0.055 * 4) / (lw * lw)), rf = lf <= 0.748 ? 1 : Math.min(1, (lf - 0.188) / (lf * lf));
  const persa = (1 - rw) * cw * p.tw + 4 * (1 - rf) * cf * p.tf, Aeff = p.A - persa;
  return {
    Aeff, rhoAnima: rw, rhoAli: rf, lamAnima: lw, lamAli: lf,
    passi: [passo("Area efficace (classe 4)", `anima: λp = (c/t)/(28,4 ε √4) = ${f(cw / p.tw, 2)}/(28,4 × ${f(eps, 3)} × 2) = ${f(lw, 3)} → ρ = ${f(rw, 3)}; ali: λp = ${f(lf, 3)} → ρ = ${f(rf, 3)}; area persa ${f(persa, 1)} mm² → Aeff = ${f(Aeff, 0)} mm²`, `${NTC} §4.2.3.1, [4.2.10]; UNI EN 1993-1-5 secondo Bernuzzi (12.22)-(12.24)`)],
  };
}

/**
 * Modulo di resistenza a flessione per la classe 4, [4.2.14]. La classe 4 dei profili a I e H in archivio nasce solo dalla compressione dell'anima:
 * con la sola flessione sono tutti di classe 3 o migliore fino all'S355 (provato in prova_classe4.ts), quindi nulla è inattivo e Weff = Wel.
 */
function moduloFlessioneClasse4(p, nome, acc) {
  const k = classifica(nome, acc, { MEd: 1 }).classe;
  if (k === 4 && p.saldato) return moduloSaldato(p, acc);
  if (k === 4) throw new Error(`${nome} in ${acc} è di classe 4 con la sola flessione: modulo efficace non disponibile per i profili a I.`);
  return { Weff: p.Wely, passo: passo("Modulo di resistenza (classe 4)", `con la sola flessione la sezione è di classe ${k}, nessuna parte è inattiva: Weff,y = Wel,y = ${f(p.Wely / 1000, 1)}·10³ mm³`, `${NTC} [4.2.13], [4.2.14]; Bernuzzi, pag. 313`) };
}

/**
 * Moduli efficaci di un profilo saldato, Bernuzzi §12.4 (Tab. 12.4a-b): attorno a y si tolgono le punte dell'ala compressa (kσ = 0,43, ψ = 1) e la parte
 * inattiva dell'anima, con l'asse neutro che si sposta fino a ψ costante. Attorno a z si tolgono le punte di tutte e quattro le mezze ali, come se
 * fossero compresse in modo uniforme: a favore di sicurezza (la sezione resta simmetrica e si tiene b/2 come distanza del lembo).
 */
function moduloSaldato(p, acc) {
  const eps = acciaioCarpenteria(acc, p.tmax).eps, c = (p.b - p.tw) / 2, hw = p.h - 2 * p.tf, ala = parteSporgente({ c, t: p.tf, eps, sa: 1, sb: 1 });
  const e = sezioneEfficaceInflessa({ A: p.A, I: p.Iy, h: p.h, eps, anime: { c: hw, t: p.tw, n: 1 }, ala: { cb: 2 * c, t: p.tf, y: (p.h - p.tf) / 2, lp: ala.lp, rho: ala.rho } });
  return { Weff: e.Weff, efficace: e, passo: passo("Modulo di resistenza (classe 4)", `ala compressa: λp = ${f(ala.lp, 3)} → ρ = ${f(ala.rho, 3)}; anima: ψ = ${f(e.psi, 3)}, kσ = ${f(e.k, 2)}, λp = ${f(e.lamAnima, 3)} → ρ = ${f(e.rhoAnima, 3)}, parte inattiva ${f(e.buco, 1)} mm; il baricentro si sposta di ${f(-e.yG, 1)} mm → Weff,y = ${f(e.Weff / 1000, 1)}·10³ mm³ (Wel,y = ${f(p.Wely / 1000, 1)}·10³)`, `${NTC} [4.2.14]; Bernuzzi, §12.4, (12.21)-(12.24), Tab. 12.4a-b`) };
}
function moduloDebole(p, acc) {
  if (!p.saldato) return p.Welz;
  const c = (p.b - p.tw) / 2, { rho } = parteSporgente({ c, t: p.tf, eps: acciaioCarpenteria(acc, p.tmax).eps, sa: 1, sb: 1 });
  return rho === 1 ? p.Welz : 2 * p.tf * (2 * rho * c + p.tw) ** 3 / 12 / (p.b / 2);
}

/** Taglio nel piano dell'anima: Vc,Rd [4.2.17]; per i saldati con anima snella [4.2.27] anche Vb,Rd = χw hw tw fyk/(√3 γM1). Vc è il minore, in kN. */
function taglioAnima(p, fy) {
  const Vpl = p.Avz * fy / (Math.sqrt(3) * GAMMA.M0) / 1000, hw = p.h - 2 * p.tf;
  const primo = passo("Taglio", `Av = ${p.saldato ? "hw tw" : "A − 2 b tf + (tw + 2r) tf"} = ${f(p.Avz, 0)} mm²; Vc,Rd = Av fyk / (√3 γM0) = ${f(Vpl, 1)} kN`, p.saldato ? `${NTC} [4.2.17]; Bernuzzi, pag. 214 (sezioni saldate, η = 1)` : `${NTC} [4.2.17], [4.2.18]`);
  if (!p.saldato) return { Vc: Vpl, passi: [primo] };
  const s = animaTaglio({ hw, tw: p.tw, fyk: fy, E, nu: NU }), testo = `hw/tw = ${f(hw / p.tw, 1)} ${s.snella ? ">" : "≤"} 72 ε = ${f(s.limite, 1)}`;
  if (!s.snella) return { Vc: Vpl, passi: [primo, passo("Instabilità dell'anima a taglio", `${testo}: non serve la verifica`, `${NTC} [4.2.27]`)] };
  const Vb = s.chi * hw * p.tw * fy / (Math.sqrt(3) * GAMMA.M1) / 1000;
  return { Vc: Math.min(Vpl, Vb), Vb, snella: true, passi: [primo, passo("Instabilità dell'anima a taglio", `${testo}; τcr = 5,34 π² E tw²/(12 (1 − ν²) hw²) = ${f(s.tcr, 1)} N/mm²; λw = √(fyk/(√3 τcr)) = ${f(s.lam, 3)}; χw = ${s.chi < 1 ? "0,83/λw" : "1"} = ${f(s.chi, 3)}; Vb,Rd = χw hw tw fyk/(√3 γM1) = ${f(Vb, 1)} kN`, `${NTC} [4.2.27]; EN 1993-1-5 §5.3, Tab. 5.1 (commentario JRC EUR 22898); Bernuzzi, (8.31a)`)] };
}
const avvisiSaldato = (p, t, VEd) => !p.saldato ? [] : [
  "Profilo saldato: cordoni fra anima e ali e resistenza dell'anima ai carichi concentrati non verificati.",
  ...(t.snella && VEd ? ["Anima snella: la resistenza a taglio vale con irrigidimenti trasversali agli appoggi e senza irrigidimenti intermedi."] : []),
];

export function resistenzaSezione(nome, acc, { NEd = 0, MEd = 0, VEd = 0 } = {}) {
  const p = profilo(nome), a = acciaioCarpenteria(acc, p.tmax ?? p.tf), fy = a.fyk, g0 = GAMMA.M0;
  const cl = classifica(nome, acc, { NEd, MEd });
  const tg = taglioAnima(p, fy);
  if (cl.classe === 4 && (NEd > 0 || p.saldato)) {
    const comp = NEd > 0, ef = comp ? areaEfficaceCompressa(p, a.eps) : { Aeff: p.A, passi: [] }, Nc = ef.Aeff * fy / g0 / 1000, Vc4 = tg.Vc, N4 = Math.abs(NEd);
    const M4 = Math.abs(MEd), V4 = Math.abs(VEd) / Vc4, We = M4 ? moduloFlessioneClasse4(p, nome, acc) : null;
    const rho = V4 > 0.5 ? (2 * V4 - 1) ** 2 : 0, fr = (1 - rho) * fy / g0, s = N4 * 1000 / ef.Aeff + (M4 ? M4 * 1e6 / We.Weff : 0);
    const uso = Math.max(N4 / Nc, V4, M4 ? (fr > 0 ? s / fr : Infinity) : 0), extra = M4 ? [We.passo,
      passo("Verifica tensionale (classe 4)", `σ = N/${comp ? "Aeff" : "A"} + M/Weff = ${f(s, 1)} N/mm² rispetto a ${rho ? `(1 − ρ) fyk/γM0 con ρ = (2VEd/Vc,Rd − 1)² = ${f(rho, 3)}, cioè ` : "fyk/γM0 = "}${f(fr, 1)} N/mm² → ${f(s / fr, 3)}`, `${NTC} §4.2.4.1.2.8, [4.2.4]${rho ? ", [4.2.40]" : ""}; Bernuzzi, (9.20b) con eN = 0 (sezione simmetrica)`)] : [];
    return { profilo: p, acciaio: a, classe: 4, Aeff: comp ? ef.Aeff : undefined, Weff: We?.Weff, rho, Npl: Nc, Mc: M4 ? We.Weff * fy / g0 / 1e6 : 0, Vc: Vc4, sfruttamento: uso, avvisi: avvisiSaldato(p, tg, VEd),
      passi: [...cl.passi, ...ef.passi, passo("Sforzo normale (classe 4)", `${comp ? "Nc,Rd = Aeff" : "Npl,Rd = A"} fyk / γM0 = ${f(ef.Aeff, 0)} × ${fy} / 1,05 = ${f(Nc, 1)} kN → ${f(N4 / Nc, 3)}`, `${NTC} ${comp ? "[4.2.10]" : "[4.2.6]"}`),
        ...tg.passi, passo("Verifica a taglio", `VEd/${tg.snella ? "Vb,Rd" : "Vc,Rd"} = ${f(Math.abs(VEd), 1)}/${f(Vc4, 1)} = ${f(V4, 3)}`, `${NTC} [4.2.16]`), ...extra] };
  }
  if (cl.classe === 4) throw new Error(`${nome} in ${acc} è di classe 4 con la sola flessione: modulo efficace non disponibile per i profili a I.`);
  const N = Math.abs(NEd), M = Math.abs(MEd), V = Math.abs(VEd);
  const Npl = p.A * fy / g0 / 1000;                                   // [4.2.6] e [4.2.10]
  const plastica = cl.classe <= 2, W = plastica ? p.Wply : p.Wely;
  const Mc = W * fy / g0 / 1e6;                                       // [4.2.12] o [4.2.13]
  const Vc = tg.Vc;                                                   // [4.2.17], con l'instabilità dell'anima per i saldati
  const hw = p.h - 2 * p.tf, Aw = hw * p.tw;
  const avvisi = avvisiSaldato(p, tg, VEd);
  if (!p.saldato && hw / p.tw > 72 * a.eps) avvisi.push(`hw/tw = ${f(hw / p.tw)} > 72 ε: serve la verifica di instabilità dell'anima a taglio (§4.2.4.1.3.4) [4.2.27].`);
  const passi = [
    ...cl.passi,
    passo("Sforzo normale", `N${NEd < 0 ? "pl" : "c"},Rd = A fyk / γM0 = ${f(p.A, 0)} × ${fy} / 1,05 = ${f(Npl, 1)} kN`, `${NTC} ${NEd < 0 ? "[4.2.6]" : "[4.2.10]"}, Tab. 4.2.VII`),
    passo("Flessione", `Mc,Rd = W${plastica ? "pl" : "el"} fyk / γM0 = ${f(W / 1000, 1)}·10³ × ${fy} / 1,05 = ${f(Mc, 2)} kNm`, `${NTC} ${plastica ? "[4.2.12]" : "[4.2.13]"}`),
    ...tg.passi,
  ];
  // flessione e taglio [4.2.30]-[4.2.32]
  let Mrid = Mc, rho = 0;
  if (V > 0.5 * Vc) {
    rho = (2 * V / Vc - 1) ** 2;
    Mrid = plastica ? Math.min(Mc, (p.Wply - rho * Aw * Aw / (4 * p.tw)) * fy / g0 / 1e6) : p.saldato ? (1 - rho) * Mc : Mc;
    if (!plastica && p.saldato) passi.push(passo("Flessione e taglio", `VEd > 0,5 Vc,Rd: ρ = (2VEd/Vc,Rd − 1)² = ${f(rho, 4)}; nella verifica tensionale si usa (1 − ρ) fyk`, `${NTC} [4.2.31], [4.2.40]`));
    else passi.push(passo("Flessione e taglio", `VEd > 0,5 Vc,Rd: ρ = (2VEd/Vc,Rd − 1)² = ${f(rho, 4)}; My,V,Rd = (Wpl − ρ Aw²/(4 tw)) fyk / γM0 = ${f(Mrid, 2)} kNm`, `${NTC} [4.2.31], [4.2.32]`));
    if (!plastica && !p.saldato) avvisi.push("Classe 3 con taglio alto: la riduzione del momento è una stima; la norma chiede la verifica tensionale [4.2.4].");
  } else passi.push(passo("Flessione e taglio", `VEd = ${f(V, 1)} ≤ 0,5 Vc,Rd = ${f(0.5 * Vc, 1)} kN: il taglio non riduce il momento`, `${NTC} [4.2.30]`));
  // presso o tenso-flessione [4.2.33]-[4.2.37]
  let MN = Mrid, uso;
  const n = N / Npl;
  if (plastica) {
    const aa = Math.min(0.5, (p.A - 2 * p.b * p.tf) / p.A);
    MN = Math.min(Mrid, Mrid * (1 - n) / (1 - 0.5 * aa));
    if (N > 0) passi.push(passo("Sforzo normale e flessione", `n = NEd/Npl,Rd = ${f(n, 4)}; a = (A − 2 b tf)/A = ${f(aa, 4)} ≤ 0,5; MN,y,Rd = M (1 − n)/(1 − 0,5 a) = ${f(MN, 2)} kNm`, `${NTC} [4.2.33], [4.2.36], [4.2.37]${V > 0.5 * Vc ? ", con M ridotto per il taglio [4.2.40]" : ""}`));
    uso = Math.max(n, M && MN > 0 ? M / MN : 0, V / Vc);          // con n ≥ 1 non resta momento: decide n, già oltre il limite
  } else {
    const s = N * 1000 / p.A + M * 1e6 / p.Wely, fd = (p.saldato ? 1 - rho : 1) * fy / g0;
    passi.push(passo("Verifica tensionale (classe 3)", `σ = N/A + M/Wel = ${f(s, 1)} N/mm² rispetto a ${p.saldato && rho ? "(1 − ρ) " : ""}fyk/γM0 = ${f(fd, 1)} N/mm²`, `${NTC} §4.2.4.1.2.8, [4.2.4]`));
    uso = Math.max(s ? (fd > 0 ? s / fd : Infinity) : 0, V / Vc);
  }
  passi.push(passo("Sfruttamento della sezione", `${f(100 * uso, 1)} % (${uso <= 1 ? "verificata" : "NON verificata"})`, `${NTC} [4.2.5], [4.2.9], [4.2.11], [4.2.16]`));
  return { profilo: p, acciaio: a, classe: cl.classe, Npl, Mc, Vc, rho, Mrid, MN, n, sfruttamento: uso, passi, avvisi };
}

/** Fattore di imperfezione α delle curve d'instabilità, Tab. 4.2.VIII. */
export const ALFA_CURVE = { a0: 0.13, a: 0.21, b: 0.34, c: 0.49, d: 0.76 };
/** Curva di un profilo a I o H per l'asse y o z, Tab. 4.2.VIII (colonna S235-S420): laminato, o saldato se p.saldato. */
export function curvaLaminatoI(p, asse) {
  if (p.saldato) return curvaSaldato(p.tf, asse);
  const i = asse === "y" ? 0 : 1;
  if (p.h / p.b > 1.2) return (p.tf <= 40 ? ["a", "b"] : ["b", "c"])[i];
  return (p.tf <= 100 ? ["b", "c"] : ["d", "d"])[i];
}
/** χ dalla snellezza normalizzata [4.2.44]. */
export function chi(lam, alfa) {
  const Phi = 0.5 * (1 + alfa * (lam - 0.2) + lam * lam);
  return { Phi, chi: Math.min(1, 1 / (Phi + Math.sqrt(Phi * Phi - lam * lam))) };
}

/**
 * Presso- o tenso-flessione biassiale di un profilo a I o H (§4.2.4.1.2.8). Classi 1 e 2: MN,y,Rd [4.2.33], MN,z,Rd [4.2.34]-[4.2.35],
 * poi [4.2.38] (My/MN,y)² + (Mz/MN,z)^(5n) ≤ 1 con n ≥ 0,2, altrimenti [4.2.39] somma lineare. Classe 3: verifica elastica
 * σ = N/A + My/Wel,y + Mz/Wel,z ≤ fyk/γM0. NEd in kN (segno qualsiasi), momenti in kNm.
 */
export function flessioneBiassiale(nome, acc, { NEd = 0, My = 0, Mz = 0 }) {
  const p = profilo(nome), a = acciaioCarpenteria(acc, p.tmax ?? p.tf), fy = a.fyk, g0 = GAMMA.M0;
  const cl = classifica(nome, acc, { NEd, MEd: My });
  if (cl.classe === 4) {
    const ef = NEd > 0 ? areaEfficaceCompressa(p, a.eps) : null, Ac = ef?.Aeff ?? p.A, We = moduloFlessioneClasse4(p, nome, acc), Wz = moduloDebole(p, acc), fd = fy / g0;
    const s = Math.abs(NEd) * 1000 / Ac + Math.abs(My) * 1e6 / We.Weff + Math.abs(Mz) * 1e6 / Wz, sfr = s / fd;
    return { classe: 4, sfruttamento: sfr, passi: [...cl.passi, passo("Verifica tensionale biassiale (classe 4)", `σ = N/Aeff + My/Weff,y + Mz/Weff,z = ${f(s, 1)} N/mm² rispetto a fyk/γM0 = ${f(fd, 1)} N/mm² → ${f(sfr, 3)} ${p.saldato ? `(Weff,y = ${f(We.Weff / 1000, 1)}·10³, Weff,z = ${f(Wz / 1000, 1)}·10³ mm³)` : "(Weff = Wel: con la sola flessione nessuna parte è inattiva)"}`, `${NTC} §4.2.4.1.2.8, [4.2.4]; Bernuzzi, (9.20b) con eN = 0`)] };
  }
  const N = Math.abs(NEd), my = Math.abs(My), mz = Math.abs(Mz);
  if (cl.classe === 3) {
    const s = N * 1000 / p.A + my * 1e6 / p.Wely + mz * 1e6 / p.Welz, fd = fy / g0, sfr = s / fd;
    return { classe: 3, sfruttamento: sfr, passi: [...cl.passi, passo("Verifica tensionale biassiale (classe 3)", `σ = N/A + My/Wel,y + Mz/Wel,z = ${f(s, 1)} N/mm² rispetto a fyk/γM0 = ${f(fd, 1)} N/mm² → ${f(sfr, 3)}`, `${NTC} §4.2.4.1.2.8, [4.2.4]`)] };
  }
  const Npl = p.A * fy / g0 / 1000, n = N / Npl, aa = Math.min(0.5, (p.A - 2 * p.b * p.tf) / p.A);
  const Mply = p.Wply * fy / g0 / 1e6, Mplz = p.Wplz * fy / g0 / 1e6;
  const MNy = Math.min(Mply, Mply * (1 - n) / (1 - 0.5 * aa)), MNz = n <= aa ? Mplz : Mplz * (1 - ((n - aa) / (1 - aa)) ** 2);
  if (n >= 1) return { classe: cl.classe, n, a: aa, MNy: 0, MNz: 0, sfruttamento: n + my / Mply + mz / Mplz, passi: [...cl.passi, passo("Verifica biassiale", `n = NEd/Npl,Rd = ${f(n, 3)} ≥ 1: lo sforzo normale esaurisce la sezione e non resta resistenza a flessione; indice n + My/Mpl,y + Mz/Mpl,z = ${f(n + my / Mply + mz / Mplz, 3)} > 1`, `${NTC} [4.2.5], [4.2.9]`)] };
  const quadratica = n >= 0.2, sfr = quadratica ? (my / MNy) ** 2 + (mz / MNz) ** (5 * n) : my / MNy + mz / MNz;
  return {
    classe: cl.classe, n, a: aa, MNy, MNz, sfruttamento: sfr,
    passi: [...cl.passi,
      passo("Resistenze ridotte dallo sforzo normale", `n = NEd/Npl,Rd = ${f(n, 4)}; a = (A − 2 b tf)/A = ${f(aa, 4)}; MN,y,Rd = Mpl,y (1 − n)/(1 − 0,5 a) ≤ Mpl,y → ${f(MNy, 2)} kNm; MN,z,Rd = ${n <= aa ? "Mpl,z (n ≤ a)" : "Mpl,z [1 − ((n − a)/(1 − a))²]"} = ${f(MNz, 2)} kNm`, `${NTC} [4.2.33]-[4.2.37]`),
      passo("Verifica biassiale", quadratica
        ? `(My/MN,y)² + (Mz/MN,z)^(5n) = (${f(my)}/${f(MNy, 2)})² + (${f(mz)}/${f(MNz, 2)})^${f(5 * n, 3)} = ${f(sfr, 3)} ${sfr <= 1 ? "≤" : ">"} 1`
        : `n < 0,2: My/MN,y + Mz/MN,z = ${f(my / MNy, 3)} + ${f(mz / MNz, 3)} = ${f(sfr, 3)} ${sfr <= 1 ? "≤" : ">"} 1`, `${NTC} ${quadratica ? "[4.2.38]" : "[4.2.39]"}`),
    ],
  };
}

/**
 * Torsione uniforme di un profilo a I (§4.2.4.1.2.5, [4.2.28]-[4.2.29]): la norma non dà TRd, si usa quanto riportato da Bernuzzi
 * (op. cit.): τt,max = Tt t/It nel piatto più spesso (6.4c, pag. 152), verifica elastica col criterio [4.2.4] con σ = 0,
 * τt ≤ fyk/(√3 γM0); con il taglio, Vpl,T,Rd = Vpl,Rd √(1 − τt,Ed/(1,25 fyk/(√3 γM0))) (8.34a, pag. 216, che è anche la [4.2.24] delle NTC), con τt massimo, a favore
 * di sicurezza. Tt in kNm, VEd in kN. Qui l'ingobbamento è libero; con l'ingobbamento impedito vedi torsione_mista.js.
 */
export function torsioneUniforme(nome, acc, { Tt, VEd = 0 }) {
  const p = profilo(nome), a = acciaioCarpenteria(acc, p.tmax ?? p.tf), fy = a.fyk, g0 = GAMMA.M0, { It } = torsionaliI(p);
  const tmax = Math.max(p.tf, p.tw), tau = Math.abs(Tt) * 1e6 * tmax / It, taud = fy / (Math.sqrt(3) * g0);
  const Vpl = taglioAnima(p, fy).Vc, rid = 1 - tau / (1.25 * taud);
  const VplT = rid > 0 ? Vpl * Math.sqrt(rid) : 0, uT = tau / taud, uV = VEd ? Math.abs(VEd) / VplT : 0;
  return {
    tau, It, Vpl, VplT, sfruttamento: Math.max(uT, uV),
    avvisi: ["Torsione: solo la parte uniforme (ingobbamento libero in tutta l'asta); se un vincolo o il carico impedisce l'ingobbamento scegli lo schema di torsione e si calcola anche Tw,Ed [4.2.29]."],
    passi: [
      passo("Tensione da torsione uniforme", `τt = Tt t/It = ${f(Math.abs(Tt), 2)}·10⁶ × ${f(tmax, 1)} / ${f(It / 1e4, 2)}·10⁴ = ${f(tau, 1)} N/mm² ≤ fyk/(√3 γM0) = ${f(taud, 1)} → ${f(uT, 3)}`, `Bernuzzi, (6.4c); ${NTC} [4.2.4], [4.2.28]`),
      passo("Taglio ridotto dalla torsione", `Vpl,T,Rd = Vpl,Rd √(1 − τt/(1,25 fyk/(√3 γM0))) = ${f(Vpl, 1)} × √${f(Math.max(rid, 0), 4)} = ${f(VplT, 1)} kN${VEd ? `; VEd/Vpl,T,Rd = ${f(uV, 3)}` : ""}`, `${NTC} [4.2.24]; Bernuzzi, (8.34a)`),
    ],
  };
}

/**
 * Trazione con fori (§4.2.4.1.2.1): Nt,Rd = min(Npl,Rd = A fyk/γM0 [4.2.6]; Nu,Rd = 0,9 Anet ftk/γM2 [4.2.7]).
 * fori: numero di fori nella stessa sezione trasversale, d0 diametro [mm], t spessore forato [mm] (default: spessore delle ali).
 * Con gerarchia delle resistenze (sisma) serve Npl,Rd ≤ Nu,Rd [4.2.8]: il risultato lo segnala.
 */
export function trazioneForata(nome, acc, { NEd, fori = 0, d0 = 0, t = undefined }) {
  const p = profilo(nome), a = acciaioCarpenteria(acc, p.tmax ?? p.tf), ts = t ?? p.tf;
  const Anet = p.A - fori * d0 * ts;
  if (!(Anet > 0)) throw new Error("I fori tolgono tutta la sezione: controlla numero, diametro e spessore.");
  const Npl = p.A * a.fyk / GAMMA.M0 / 1000, Nu = 0.9 * Anet * a.ftk / GAMMA.M2 / 1000, Nt = Math.min(Npl, Nu), sfr = Math.abs(NEd) / Nt;
  return {
    Anet, Npl, Nu, Nt, sfruttamento: sfr, gerarchia: Npl <= Nu,
    passi: [
      passo("Sezione netta", `Anet = A − n d0 t = ${f(p.A, 0)} − ${fori} × ${f(d0)} × ${f(ts)} = ${f(Anet, 0)} mm²`, `${NTC} §4.2.4.1.2.1`),
      passo("Resistenze a trazione", `Npl,Rd = A fyk/γM0 = ${f(Npl, 1)} kN; Nu,Rd = 0,9 Anet ftk/γM2 = 0,9 × ${f(Anet, 0)} × ${a.ftk}/1,25 = ${f(Nu, 1)} kN`, `${NTC} [4.2.6], [4.2.7], Tab. 4.2.VII`),
      passo("Verifica a trazione", `NEd/Nt,Rd = ${f(Math.abs(NEd), 1)}/${f(Nt, 1)} = ${f(sfr, 3)} ${sfr <= 1 ? "≤" : ">"} 1${Npl <= Nu ? "" : "; Npl,Rd > Nu,Rd: la gerarchia [4.2.8] richiesta in zona sismica non è rispettata"}`, `${NTC} [4.2.5], [4.2.8]`),
    ],
  };
}

/**
 * Costanti torsionali di un profilo a I con due assi di simmetria, da Bernuzzi (op. cit.):
 * It con i raccordi, formula (6.16) a pag. 156; Iw = Iz (h − tf)²/4, formula (8.18). mm⁴ e mm⁶.
 */
export function torsionaliI({ h, b, tw, tf, r, Iz, saldato = false }) {
  if (saldato) return { It: (2 * b * tf ** 3 + (h - 2 * tf) * tw ** 3) / 3, Iw: Iz * (h - tf) ** 2 / 4 };   // (6.5a): somma di b t³/3, senza cordoni
  const D = ((r + tw / 2) ** 2 + (r + tf) ** 2 - r ** 2) / (2 * r + tf);
  const It = 2 * (b - 0.63 * tf) * tf ** 3 / 3 + (h - tf) * tw ** 3 / 3 + 2 * tw / tf * (0.145 + 0.1 * r / tf) * D ** 4;
  return { It, Iw: Iz * (h - tf) ** 2 / 4 };
}
/**
 * Momento critico elastico di svergolamento [kNm] di un profilo a I doppiamente simmetrico, vincoli a forcella agli estremi
 * del tratto L [m], carico nel centro di taglio: Mcr = C1 (π² E Iz/L²) √(Iw/Iz + L² G It/(π² E Iz)) (Bernuzzi, (8.20) con
 * kz = kw = 1). Le NTC chiedono Mcr con momento uniforme (C1 = 1); la distribuzione reale entra col fattore f [4.2.52].
 */
export function momentoCritico(nome, { L, C1 = 1, It, Iw } = {}) {
  const p = profilo(nome), tor = torsionaliI(p), it = It ?? tor.It, iw = Iw ?? tor.Iw, Lm = L * 1000;
  const base = Math.PI ** 2 * E * p.Iz / Lm ** 2;
  return { Mcr: C1 * base * Math.sqrt(iw / p.Iz + Lm ** 2 * G * it / (Math.PI ** 2 * E * p.Iz)) / 1e6, It: it, Iw: iw };
}
/**
 * Trave inflessa non vincolata lateralmente (§4.2.4.1.3.2): Mb,Rd = χLT Wy fyk/γM1 [4.2.49], χLT [4.2.50] nel caso generale
 * (f = 1, β = 1, Kχ = 1, λLT,0 = 0,2), λLT = √(Wy fyk/Mcr) [4.2.51]; curva dalla Tab. 4.2.IX(b), α dalla Tab. 4.2.IX(a).
 * L: distanza fra i ritegni torsionali [m]. alfa e C1 si possono forzare (per i confronti con i libri).
 */
export function traveSvergolamento(nome, acc, { MEd, L, C1 = 1, alfa, It } = {}) {
  const p = profilo(nome), a = acciaioCarpenteria(acc, p.tmax ?? p.tf), fy = a.fyk, g1 = GAMMA.M1;
  const cl = classifica(nome, acc, { MEd });
  const m4 = cl.classe === 4 ? moduloFlessioneClasse4(p, nome, acc) : null;                 // [4.2.49]: Weff,y per la classe 4
  const W = m4 ? m4.Weff : cl.classe <= 2 ? p.Wply : p.Wely, cr = momentoCritico(nome, { L, C1, It });
  const lam = Math.sqrt(W * fy / (cr.Mcr * 1e6)), curva = p.saldato ? curvaSaldatoLT(p.h, p.b) : p.h / p.b <= 2 ? "b" : "c", al = alfa ?? ALFA_CURVE[curva];
  const Phi = 0.5 * (1 + al * (lam - 0.2) + lam * lam), chiLT = Math.min(1, 1 / (Phi + Math.sqrt(Phi * Phi - lam * lam)));
  const Mb = chiLT * W * fy / g1 / 1e6, sfr = Math.abs(MEd) / Mb;
  return {
    Mcr: cr.Mcr, It: cr.It, Iw: cr.Iw, lam, Phi, chi: chiLT, Mb, W, curva, alfa: al, sfruttamento: sfr,
    passi: [
      passo("Costanti torsionali", `It = ${f(cr.It / 1e4, 2)} cm⁴ (${p.saldato ? "Σ b t³/3" : "con i raccordi"}); Iw = Iz (h − tf)²/4 = ${f(p.Iz / 1e4, 1)}·10⁴ × ${f(p.h - p.tf, 1)}²/4 = ${f(cr.Iw / 1e9, 2)}·10⁹ mm⁶`, `Bernuzzi, ${p.saldato ? "(6.5a)" : "(6.16)"} e (8.18)`),
      passo("Momento critico", `Mcr = C1 (π² E Iz/L²) √(Iw/Iz + L² G It/(π² E Iz)), L = ${f(L)} m, C1 = ${f(C1, 3)}, G = ${f(G, 0)} N/mm² → Mcr = ${f(cr.Mcr, 1)} kNm`, "Bernuzzi, (8.20); NTC 2018 §4.2.4.1.3.2"),
      passo("Snellezza", `classe ${cl.classe}: Wy = W${m4 ? "eff" : cl.classe <= 2 ? "pl" : "el"} = ${f(W / 1000, 1)}·10³ mm³; λLT = √(Wy fyk/Mcr) = ${f(lam, 3)}`, `${NTC} [4.2.51]`),
      passo("Fattore di riduzione", `h/b = ${f(p.h / p.b, 2)} → curva ${curva}, αLT = ${f(al)}; ΦLT = 0,5 [1 + αLT (λLT − 0,2) + λLT²] = ${f(Phi, 3)}; χLT = 1/(ΦLT + √(ΦLT² − λLT²)) = ${f(chiLT, 3)}`, `${NTC} [4.2.50], Tab. 4.2.IX`),
      passo("Resistenza allo svergolamento", `Mb,Rd = χLT Wy fyk/γM1 = ${f(chiLT, 3)} × ${f(W / 1000, 1)}·10³ × ${fy}/1,05 = ${f(Mb, 1)} kNm → MEd/Mb,Rd = ${f(sfr, 3)} ${sfr <= 1 ? "≤" : ">"} 1`, `${NTC} [4.2.48], [4.2.49]`),
    ],
  };
}

/**
 * Asta compressa (§4.2.4.1.3.1): instabilità flessionale attorno ai due assi. L0y e L0z lunghezze d'inflessione in m.
 * secondaria = true per le membrature secondarie (limite di snellezza 250 invece di 200).
 */
export function astaCompressa(nome, acc, { NEd, L0y, L0z = L0y, secondaria = false }) {
  if (!(NEd > 0 && L0y > 0 && L0z > 0)) throw new Error("NEd (compressione) e lunghezze d'inflessione devono essere positivi.");
  const p = profilo(nome), a = acciaioCarpenteria(acc, p.tmax ?? p.tf), fy = a.fyk, g1 = GAMMA.M1;
  const cl = classifica(nome, acc, { NEd });
  const ef = cl.classe === 4 ? areaEfficaceCompressa(p, a.eps) : null, Ac = ef ? ef.Aeff : p.A;   // [4.2.43], [4.2.46]
  const limite = secondaria ? 250 : 200, avvisi = [];
  const assi = ["y", "z"].map((asse) => {
    const I = asse === "y" ? p.Iy : p.Iz, i = asse === "y" ? p.iy : p.iz, L0 = (asse === "y" ? L0y : L0z) * 1000;
    const Ncr = Math.PI ** 2 * E * I / (L0 * L0), lam = Math.sqrt(Ac * fy / Ncr), sn = L0 / i;
    const curva = curvaLaminatoI(p, asse), al = ALFA_CURVE[curva], { Phi, chi: x } = chi(lam, al);
    const trascura = lam < 0.2 || NEd * 1000 < 0.04 * Ncr;
    const Nb = (trascura ? 1 : x) * Ac * fy / g1 / 1000;
    if (sn > limite) avvisi.push(`Snellezza λ${asse} = ${f(sn, 0)} oltre ${limite} (§4.2.4.1.3.1).`);
    return { asse, L0, Ncr: Ncr / 1000, lam, snellezza: sn, curva, alfa: al, Phi, chi: trascura ? 1 : x, trascura, Nb };
  });
  if (p.saldato) {                                                                          // modo torsionale, (7.31) con y0 = 0
    const { It, Iw } = torsionaliI(p), L = L0z * 1000, i02 = p.iy ** 2 + p.iz ** 2, Ncr = (G * It + Math.PI ** 2 * E * Iw / (L * L)) / i02;
    const lam = Math.sqrt(Ac * fy / Ncr), curva = curvaLaminatoI(p, "z"), al = ALFA_CURVE[curva], { Phi, chi: x } = chi(lam, al), trascura = lam < 0.2 || NEd * 1000 < 0.04 * Ncr;
    assi.push({ asse: "torsionale", L0: L, Ncr: Ncr / 1000, lam, It, Iw, i02, curva, alfa: al, Phi, chi: trascura ? 1 : x, trascura, Nb: (trascura ? 1 : x) * Ac * fy / g1 / 1000 });
  }
  const peggiore = assi.reduce((m, x) => (x.Nb < m.Nb ? x : m));
  const A_ = ef ? "Aeff" : "A", passi = [...cl.passi, ...(ef?.passi ?? []), ...assi.flatMap((x) => [
    x.asse === "torsionale" ? passo("Carico critico torsionale", `i0² = iy² + iz² = ${f(x.i02, 0)} mm²; Ncr,T = (G It + π² E Iw / L²)/i0² = ${f(x.Ncr, 1)} kN, It = ${f(x.It / 1e4, 2)}·10⁴ mm⁴, Iw = ${f(x.Iw / 1e9, 1)}·10⁹ mm⁶, L = L0,z`, "Bernuzzi, (7.31) con y0 = 0; NTC 2018 §4.2.4.1.3.1") : passo(`Carico critico attorno a ${x.asse}`, `Ncr = π² E I${x.asse} / L0² = π² × 210 000 × ${f((x.asse === "y" ? p.Iy : p.Iz) / 1e4, 1)}·10⁴ / ${f(x.L0, 0)}² = ${f(x.Ncr, 1)} kN; λ = L0/i = ${f(x.snellezza, 1)}`, `${NTC} §4.2.4.1.3.1, [4.2.47]`),
    passo(`Snellezza normalizzata ${x.asse}`, `λ̄ = √(${A_} fyk / Ncr) = ${f(x.lam, 4)}; curva ${x.curva} (h/b = ${f(p.h / p.b, 2)}, tf = ${f(p.tf)} mm), α = ${f(x.alfa)}`, `${NTC} ${ef ? "[4.2.46]" : "[4.2.45]"}, Tab. 4.2.VIII`),
    passo(`Coefficiente χ${x.asse}`, x.trascura ? `λ̄ < 0,2 o NEd < 0,04 Ncr: instabilità trascurabile, χ = 1` : `Φ = 0,5 [1 + α (λ̄ − 0,2) + λ̄²] = ${f(x.Phi, 4)}; χ = 1 / (Φ + √(Φ² − λ̄²)) = ${f(x.chi, 4)}`, `${NTC} [4.2.44]`),
    passo(`Resistenza all'instabilità ${x.asse}`, `Nb,Rd = χ ${A_} fyk / γM1 = ${f(x.chi, 4)} × ${f(Ac, 0)} × ${fy} / 1,05 = ${f(x.Nb, 1)} kN`, `${NTC} ${ef ? "[4.2.43]" : "[4.2.42]"}, Tab. 4.2.VII`),
  ]), passo("Verifica", `NEd / Nb,Rd = ${f(NEd, 1)} / ${f(peggiore.Nb, 1)} = ${f(NEd / peggiore.Nb, 3)} (${peggiore.asse === "torsionale" ? "modo torsionale" : `asse ${peggiore.asse}`}) ${NEd <= peggiore.Nb ? "≤ 1" : "> 1: NON verificata"}`, `${NTC} [4.2.41]`)];
  return { profilo: p, classe: cl.classe, Aeff: ef?.Aeff, assi, Nb: peggiore.Nb, sfruttamento: NEd / peggiore.Nb, passi, avvisi };
}

/**
 * Momento equivalente per la presso-flessione (metodo A della Circolare 617/2009, ripreso da Bernuzzi, op. cit., pag. 264):
 * con i soli momenti d'estremità Ma, Mb (|Ma| ≥ |Mb|) vale la (9.40), Meq = 0,6 Ma − 0,4 Mb ≥ 0,4 Ma, dove Mb ha il segno dei momenti
 * d'estremità (opposto a Ma in curvatura semplice). Qui Ma e Mb hanno lo stesso segno quando tendono le stesse fibre (curvatura semplice),
 * quindi la formula diventa Meq = 0,6 |Ma| + 0,4 Mb': momento uniforme → Meq = Ma; un estremo a zero → 0,6 Ma;
 * altrimenti Meq = Mmax, il limite superiore della (9.39), a favore di sicurezza.
 */
export function momentoEquivalente({ Mmax = 0, Ma, Mb }) {
  if (Ma === undefined || Mb === undefined) return { Meq: Math.abs(Mmax), regola: "Meq = Mmax, limite superiore della (9.39)" };
  const [a, b] = Math.abs(Ma) >= Math.abs(Mb) ? [Ma, Mb] : [Mb, Ma];
  const s = Math.sign(a) || 1, A = Math.abs(a), B = b * s;      // B > 0: curvatura semplice
  return { Meq: Math.max(0.6 * A + 0.4 * B, 0.4 * A), regola: `Meq = 0,6 Ma − 0,4 Mb ≥ 0,4 Ma (9.40), Ma = ${f(A)} kNm, Mb = ${f(-B)} kNm con il segno dei momenti d'estremità` };
}
/**
 * Membratura compressa e inflessa attorno all'asse forte. Le NTC 2018 (§4.2.4.1.3.3) rimandano a normative di comprovata validità:
 * si usa il metodo A della Circolare 617/2009, come riportato da Bernuzzi (op. cit., pagg. 263-264), formula (9.41) con Mz = 0:
 * NEd/(χmin A fyk/γM1) + Meq/(χLT Wy (1 − NEd/Ncr,y) fyk/γM1) + Mz,eq/(Wz (1 − NEd/Ncr,z) fyk/γM1) ≤ 1. Con Llt = 0 la torsione
 * si intende impedita e χLT = 1 (9.37). Mz: momento attorno all'asse debole, preso come Mz,eq = |Mz| (limite superiore della (9.39)).
 */
export function pressoInflessa(nome, acc, { NEd, MEd = 0, Mz = 0, Ma, Mb, L0y, L0z = L0y, Llt = 0, C1 = 1 }) {
  const p = profilo(nome), a = acciaioCarpenteria(acc, p.tmax ?? p.tf), fy = a.fyk, g1 = GAMMA.M1;
  const cl = classifica(nome, acc, { NEd, MEd: Math.max(Math.abs(MEd), Math.abs(Ma ?? 0), Math.abs(Mb ?? 0)) });
  const comp = astaCompressa(nome, acc, { NEd, L0y, L0z }), ay = comp.assi.find((x) => x.asse === "y"), az = comp.assi.find((x) => x.asse === "z");
  const chiMin = Math.min(...comp.assi.map((x) => x.chi)), W = cl.classe <= 2 ? p.Wply : cl.classe === 4 && p.saldato ? moduloFlessioneClasse4(p, nome, acc).Weff : p.Wely;
  const Wz = cl.classe <= 2 ? p.Wplz : cl.classe === 4 ? moduloDebole(p, acc) : p.Welz;
  const lt = Llt > 0 && (MEd || Ma || Mb) ? traveSvergolamento(nome, acc, { MEd: MEd || Ma || Mb, L: Llt, C1 }) : null, chiLT = lt?.chi ?? 1;
  const eq = momentoEquivalente({ Mmax: MEd, Ma, Mb }), amp = 1 - NEd / ay.Ncr;
  if (amp <= 0) throw new Error(`NEd = ${f(NEd, 1)} kN supera il carico critico Ncr,y = ${f(ay.Ncr, 1)} kN.`);
  const ampz = 1 - NEd / az.Ncr;
  if (Mz && ampz <= 0) throw new Error(`NEd = ${f(NEd, 1)} kN supera il carico critico Ncr,z = ${f(az.Ncr, 1)} kN.`);
  const t1 = NEd / comp.Nb, t2 = eq.Meq * 1e6 / (chiLT * W * amp * fy / g1);
  const t3 = Mz ? Math.abs(Mz) * 1e6 / (Wz * ampz * fy / g1) : 0, sfr = t1 + t2 + t3;
  return {
    t1, t2, t3, sfruttamento: sfr, chiMin, chiLT, Meq: eq.Meq, Ncry: ay.Ncr, svergolamento: lt, compressione: comp,
    passi: [
      passo("Momento equivalente", eq.regola + ` → Meq = ${f(eq.Meq)} kNm`, "Bernuzzi, (9.38)-(9.40); Circolare 617/2009, metodo A"),
      passo("Fattori di riduzione", `χmin = ${f(chiMin, 4)} (aste compresse, [4.2.44]); χLT = ${lt ? `${f(chiLT, 3)} (svergolamento con L = ${f(Llt)} m)` : "1 (torsione impedita)"}; Ncr,y = ${f(ay.Ncr, 1)} kN${Mz ? `; Ncr,z = ${f(az.Ncr, 1)} kN` : ""}`, `${NTC} [4.2.44], [4.2.50]`),
      passo("Verifica di stabilità a presso-flessione", `NEd/(χmin ${comp.Aeff ? "Aeff" : "A"} fyk/γM1) + Meq/(χLT Wy (1 − NEd/Ncr,y) fyk/γM1)${Mz ? " + Mz,eq/(Wz (1 − NEd/Ncr,z) fyk/γM1)" : ""} = ${f(t1, 3)} + ${f(t2, 3)}${Mz ? ` + ${f(t3, 3)}` : ""} = ${f(sfr, 3)} ${sfr <= 1 ? "≤" : ">"} 1`, "Bernuzzi, (9.41); NTC 2018 §4.2.4.1.3.3"),
    ],
  };
}

const CLASSIFICA = new Set(["Acciaio", "Anima", "Ali", "Classe della sezione"]);
/** Asta in acciaio completa: resistenza della sezione e, se compressa con L0 dato, instabilità. Sfruttamento = il maggiore. */
export function astaAcciaio({ profilo: nome, acciaio: acc = "S275", NEd = 0, MEd = 0, Mz = 0, VEd = 0, L0 = 0, Llt = 0, fori = 0, d0 = 0, Tt = 0, schemaT = "", Lt = 0 }) {
  const sez = resistenzaSezione(nome, acc, { NEd, MEd, VEd });
  const lt = MEd && Llt > 0 ? traveSvergolamento(nome, acc, { MEd, L: Llt }) : null;
  const inst = NEd > 0 && L0 > 0 ? astaCompressa(nome, acc, { NEd, L0y: L0 }) : null;
  const tr = NEd < 0 && fori > 0 ? trazioneForata(nome, acc, { NEd, fori, d0 }) : null;
  const pf = inst && (MEd || Mz) ? pressoInflessa(nome, acc, { NEd, MEd, Mz, L0y: L0, Llt }) : null;
  // con uno schema di torsione la parte uniforme è solo la quota Tt,Ed di [4.2.29]
  const pt = Tt && schemaT ? { ...profilo(nome), ...torsionaliI(profilo(nome)) } : null;
  const mista = pt ? torsioneMista({ p: pt, punti: puntiI(pt), A: sez.Aeff ?? pt.A, fyk: sez.acciaio.fyk, gM0: GAMMA.M0, E, G, schema: schemaT, Tt, Lt, N: NEd, My: MEd, Mz, V: VEd }) : null;
  const uni = Tt ? torsioneUniforme(nome, acc, { Tt: mista ? mista.Ttmax : Tt, VEd }) : null;
  const to = mista ? { ...uni, mista, sfruttamento: Math.max(uni.sfruttamento, mista.sfruttamento), passi: [...mista.passi, ...uni.passi], avvisi: mista.avvisi } : uni;
  const bi = Mz ? flessioneBiassiale(nome, acc, { NEd, My: MEd, Mz }) : null;
  const avvisi = [...sez.avvisi, ...(inst?.avvisi ?? []), ...(to?.avvisi ?? [])];
  if (Mz && Math.abs(VEd) > 0.5 * sez.Vc) avvisi.push("VEd oltre 0,5 Vc,Rd: la verifica biassiale non riduce i momenti per il taglio (§4.2.4.1.2.9).");
  if (mista && sez.classe === 4 && sez.profilo.saldato) avvisi.push("Torsione con ingobbamento impedito in un profilo saldato di classe 4: le tensioni da flessione usano i moduli della sezione lorda, non quelli efficaci.");
  if (pf) avvisi.push(`Compressione con flessione: stabilità col metodo A della Circolare 617/2009 (§4.2.4.1.3.3), Meq = Mmax a favore di sicurezza${Llt ? "" : ", torsione considerata impedita (χLT = 1)"}.`);
  return { sezione: sez, instabilita: inst, svergolamento: lt, pressoInflessione: pf, sfruttamento: Math.max(sez.sfruttamento, inst?.sfruttamento ?? 0, lt?.sfruttamento ?? 0, pf?.sfruttamento ?? 0, tr?.sfruttamento ?? 0, bi?.sfruttamento ?? 0, to?.sfruttamento ?? 0), biassiale: bi, torsione: to, passi: [...sez.passi, ...(bi ? bi.passi.filter((x) => !CLASSIFICA.has(x.cosa)) : []), ...(inst ? inst.passi.slice(4).filter((x) => sez.classe !== 4 || x.cosa !== "Area efficace (classe 4)") : []), ...(lt?.passi ?? []), ...(pf?.passi ?? []), ...(tr?.passi ?? []), ...(to?.passi ?? [])], trazione: tr, avvisi };
}

