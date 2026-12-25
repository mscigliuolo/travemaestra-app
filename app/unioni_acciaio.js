// Unioni bullonate e saldate in acciaio secondo le NTC 2018 §4.2.8.1.1 e §4.2.8.2, con i passi di calcolo.
// Formule [4.2.62]-[4.2.72] e Tab. 4.2.XIV lette sulle pagine 108 e 111 della G.U. (Suppl. ord. n. 8, n. 42 del 20/02/2018);
// classi delle viti dalla Tab. 11.3.XIII.b; aree resistenti dalla Tab. 4.2.XVI.
// Unità: mm, mm², N/mm²; forze in kN. Funzioni pure, provate in strumenti/prova_unioni.ts.

import { acciaioCarpenteria } from "./verifiche_acciaio.js";

const NTC = "NTC 2018";
const f = (v, d = 2) => Number(v).toLocaleString("it-IT", { maximumFractionDigits: d });
const passo = (cosa, formula, fonte = "") => ({ cosa, formula, fonte });

/** Tab. 4.2.XIV: coefficienti parziali delle unioni. */
export const GAMMA_UNIONI = { M2: 1.25, M3slu: 1.25, M3sle: 1.10, M7controllato: 1.0, M7: 1.10 };

/** Tab. 11.3.XIII.b: tensioni di snervamento e rottura delle viti [N/mm²]. */
export const CLASSI_BULLONI = {
  "4.6": { fyb: 240, ftb: 400 }, "4.8": { fyb: 320, ftb: 400 }, "5.6": { fyb: 300, ftb: 500 }, "5.8": { fyb: 400, ftb: 500 },
  "6.8": { fyb: 480, ftb: 600 }, "8.8": { fyb: 640, ftb: 800 }, "10.9": { fyb: 900, ftb: 1000 },
};

/** Tab. 4.2.XVI: area resistente della vite [mm²]. */
export const ARES = { 12: 84.3, 14: 115, 16: 157, 18: 192, 20: 245, 22: 303, 24: 353, 27: 459, 30: 561, 36: 817 };

function classe(c) {
  const k = CLASSI_BULLONI[c];
  if (!k) throw new Error(`Classe di bullone ${c} non prevista: ${Object.keys(CLASSI_BULLONI).join(", ")} (Tab. 11.3.XIII.b).`);
  return k;
}
function area(d) {
  const a = ARES[d];
  if (!a) throw new Error(`Diametro M${d} non in Tab. 4.2.XVI: ${Object.keys(ARES).map((x) => "M" + x).join(", ")}.`);
  return a;
}

/** Resistenza a taglio di un bullone per piano di taglio [4.2.63], [4.2.64], [4.2.66]. filettato: il piano taglia la parte filettata. */
export function taglioBullone({ classe: c, d, filettato = true }) {
  const { ftb } = classe(c), A = filettato ? area(d) : Math.PI * d * d / 4;
  const coeff = !filettato ? 0.6 : (c === "6.8" || c === "10.9" ? 0.5 : 0.6);
  const rif = !filettato ? "[4.2.66]" : coeff === 0.5 ? "[4.2.64]" : "[4.2.63]";
  const Fv = coeff * ftb * A / GAMMA_UNIONI.M2 / 1000;
  return { Fv, passo: passo("Taglio del bullone", `Fv,Rd = ${f(coeff, 1)} ftb ${filettato ? "Ares" : "A"} / γM2 = ${f(coeff, 1)} × ${ftb} × ${f(A, 1)} / 1,25 = ${f(Fv, 2)} kN per piano di taglio`, `${NTC} ${rif}, Tab. 4.2.XIV, Tab. 11.3.XIII.b`) };
}

/**
 * Rifollamento della piastra [4.2.67]: Fb,Rd = k α ftk d t / γM2.
 * bordo: il bullone è di bordo nella direzione del carico (usa e1) o interno (usa p1); lato: di bordo in direzione perpendicolare (usa e2) o interno (usa p2).
 */
export function rifollamento({ classe: c, d, d0, t, ftk, e1, p1, e2, p2, bordo = true, lato = true }) {
  const { ftb } = classe(c);
  const aGeo = bordo ? e1 / (3 * d0) : p1 / (3 * d0) - 0.25, alfa = Math.min(aGeo, ftb / ftk, 1);
  const kGeo = lato ? 2.8 * e2 / d0 - 1.7 : 1.4 * p2 / d0 - 1.7, k = Math.min(kGeo, 2.5);
  const Fb = k * alfa * ftk * d * t / GAMMA_UNIONI.M2 / 1000;
  return {
    Fb, alfa, k,
    passi: [
      passo("Coefficienti del rifollamento", `α = min{${bordo ? "e1/(3 d0)" : "p1/(3 d0) − 0,25"}; ftb/ftk; 1} = min{${f(aGeo, 3)}; ${f(ftb / ftk, 3)}; 1} = ${f(alfa, 3)}; k = min{${lato ? "2,8 e2/d0 − 1,7" : "1,4 p2/d0 − 1,7"}; 2,5} = min{${f(kGeo, 3)}; 2,5} = ${f(k, 3)}`, `${NTC} §4.2.8.1.1`),
      passo("Rifollamento della piastra", `Fb,Rd = k α ftk d t / γM2 = ${f(k, 3)} × ${f(alfa, 3)} × ${ftk} × ${d} × ${f(t)} / 1,25 = ${f(Fb, 2)} kN`, `${NTC} [4.2.67]`),
    ],
  };
}

/** Trazione del bullone [4.2.68] e punzonamento della piastra [4.2.70]; dm = min(diametro del dado, diametro medio della testa). */
export function trazioneBullone({ classe: c, d, tp, ftk, dm }) {
  const { ftb } = classe(c), Ares = area(d);
  const Ft = 0.9 * ftb * Ares / GAMMA_UNIONI.M2 / 1000;
  const Bp = dm && tp && ftk ? 0.6 * Math.PI * dm * tp * ftk / GAMMA_UNIONI.M2 / 1000 : Infinity;
  const passi = [passo("Trazione del bullone", `Ft,Rd = 0,9 ftb Ares / γM2 = 0,9 × ${ftb} × ${f(Ares, 1)} / 1,25 = ${f(Ft, 2)} kN`, `${NTC} [4.2.68]`)];
  if (isFinite(Bp)) passi.push(passo("Punzonamento della piastra", `Bp,Rd = 0,6 π dm tp ftk / γM2 = 0,6 π × ${f(dm, 1)} × ${f(tp)} × ${ftk} / 1,25 = ${f(Bp, 2)} kN`, `${NTC} [4.2.70]`));
  return { Ft, Bp, Rd: Math.min(Ft, Bp), passi };
}

/** Taglio e trazione insieme [4.2.71]: Fv,Ed/Fv,Rd + Ft,Ed/(1,4 Ft,Rd) ≤ 1, con Ft,Ed/Ft,Rd ≤ 1. */
export function interazione({ FvEd, FvRd, FtEd, FtRd }) {
  const u = FvEd / FvRd + FtEd / (1.4 * FtRd), ut = FtEd / FtRd;
  return { u, ut, sfruttamento: Math.max(u, ut), passo: passo("Taglio e trazione", `Fv,Ed/Fv,Rd + Ft,Ed/(1,4 Ft,Rd) = ${f(FvEd / FvRd, 3)} + ${f(FtEd / (1.4 * FtRd), 3)} = ${f(u, 3)}; Ft,Ed/Ft,Rd = ${f(ut, 3)}`, `${NTC} [4.2.71]`) };
}

/** Coefficienti d'attrito del §4.2.8.1.1 per il tipo di superficie. */
export const ATTRITO = {
  sabbiata: { mu: 0.5, testo: "sabbiata meccanicamente o a graniglia, senza ruggine né vaiolature" },
  "sabbiata e verniciata": { mu: 0.4, testo: "sabbiata e verniciata a spruzzo con prodotti a base di alluminio o zinco" },
  "silicato di zinco": { mu: 0.3, testo: "sabbiata e verniciata con silicato di zinco alcalino, 50-80 μm" },
  spazzolata: { mu: 0.2, testo: "pulita con spazzolatura o alla fiamma, senza ruggine" },
};

/**
 * Bullone ad attrito, classi 8.8 e 10.9 [4.2.62], [4.2.72]: Fp,Cd = 0,7 ftb Ares / γM7 (γM7 = 1 con serraggio controllato);
 * Fs,Rd = n μ Fp,Cd / γM3, γM3 = 1,25 allo SLU e 1,10 allo SLE.
 */
export function attrito({ classe: c, d, superfici = 1, superficie = "sabbiata", controllato = true, stato = "SLU" }) {
  if (c !== "8.8" && c !== "10.9") throw new Error("Le unioni ad attrito richiedono bulloni di classe 8.8 o 10.9 precaricati (§4.2.8.1.1).");
  const { ftb } = classe(c), Ares = area(d), s = ATTRITO[superficie];
  if (!s) throw new Error(`Superficie ${superficie} non prevista: ${Object.keys(ATTRITO).join(", ")}.`);
  const g7 = controllato ? GAMMA_UNIONI.M7controllato : GAMMA_UNIONI.M7, g3 = stato === "SLE" ? GAMMA_UNIONI.M3sle : GAMMA_UNIONI.M3slu;
  const Fp = 0.7 * ftb * Ares / g7 / 1000, Fs = superfici * s.mu * Fp / g3;
  return {
    Fp, Fs, mu: s.mu,
    passi: [
      passo("Precarico", `Fp,Cd = 0,7 ftb Ares / γM7 = 0,7 × ${ftb} × ${f(Ares, 1)} / ${f(g7, 2)} = ${f(Fp, 2)} kN (serraggio ${controllato ? "" : "non "}controllato)`, `${NTC} [4.2.62], Tab. 4.2.XIV`),
      passo("Scorrimento", `Fs,Rd = n μ Fp,Cd / γM3 = ${superfici} × ${f(s.mu, 1)} × ${f(Fp, 2)} / ${f(g3, 2)} = ${f(Fs, 2)} kN (superficie ${s.testo}; ${stato})`, `${NTC} [4.2.72], Tab. 4.2.XIV`),
    ],
  };
}

/**
 * Bullone a taglio non precaricato: resistenza = min(piani × Fv,Rd; Fb,Rd) [§4.2.8.1.1]. Restituisce sfruttamento e passi.
 * FvEd: forza di taglio sul bullone [kN]; piani: piani di taglio; geometria come in rifollamento().
 */
export function bulloneTaglio({ FvEd, piani = 1, filettato = true, ...g }) {
  const v = taglioBullone({ classe: g.classe, d: g.d, filettato }), b = rifollamento(g);
  const Rd = Math.min(piani * v.Fv, b.Fb), sfr = FvEd / Rd;
  return {
    Fv: v.Fv, Fb: b.Fb, Rd, sfruttamento: sfr,
    passi: [v.passo, ...b.passi, passo("Verifica del bullone a taglio", `Rd = min(${piani} × Fv,Rd; Fb,Rd) = min(${f(piani * v.Fv, 2)}; ${f(b.Fb, 2)}) = ${f(Rd, 2)} kN; Fv,Ed/Rd = ${f(FvEd, 2)}/${f(Rd, 2)} = ${f(sfr, 3)} ${sfr <= 1 ? "≤" : ">"} 1`, `${NTC} §4.2.8.1.1`)],
  };
}

/**
 * Posizione dei fori, Tab. 4.2.XVIII (pag. 110 della G.U.), e gioco foro-bullone (stessa pagina):
 * d0 ≤ d + 1 mm fino a M20, d0 ≤ d + 1,5 mm oltre. ambiente: "esposta" (fenomeni corrosivi o ambientali), "protetta" (non esposta)
 * oppure "patinabile" (acciaio resistente alla corrosione, UNI EN 10025-5). t: spessore minimo degli elementi esterni collegati.
 * Valori mancanti (null) non si controllano. La colonna dell'acciaio patinabile riporta per e1 «max(8t; 12 mm)», trascritto com'è.
 */
export function controlloFori({ d, d0, t, fy = 235, e1 = null, e2 = null, p1 = null, p2 = null, ambiente = "esposta" }) {
  const max = {
    esposta: { e1: 4 * t + 40, e2: 4 * t + 40, p1: Math.min(14 * t, 200), p2: Math.min(14 * t, 200) },
    protetta: { e1: Infinity, e2: Infinity, p1: Math.min(14 * t, 200), p2: Math.min(14 * t, 200) },
    patinabile: { e1: Math.max(8 * t, 12), e2: Math.max(8 * t, 125), p1: Math.min(14 * t, 175), p2: Math.min(14 * t, 175) },
  }[ambiente];
  if (!max) throw new Error(`Ambiente ${ambiente} non previsto: esposta, protetta, patinabile.`);
  const min = { e1: 1.2 * d0, e2: 1.2 * d0, p1: 2.2 * d0, p2: 2.4 * d0 }, valori = { e1, e2, p1, p2 };
  const righe = [], errori = [], avvisi = [];
  for (const k of ["e1", "e2", "p1", "p2"]) {
    const v = valori[k];
    if (v === null || v === undefined) continue;
    const okMin = v >= min[k] - 1e-9, okMax = v <= max[k] + 1e-9;
    righe.push(`${k} = ${f(v, 1)} mm: minimo ${f(min[k], 1)}${isFinite(max[k]) ? `, massimo ${f(max[k], 1)}` : ""} ${okMin && okMax ? "✓" : "✗"}`);
    if (!okMin) errori.push(`${k} = ${f(v, 1)} mm è sotto il minimo ${f(min[k], 1)} mm.`);
    if (!okMax) errori.push(`${k} = ${f(v, 1)} mm supera il massimo ${f(max[k], 1)} mm.`);
  }
  const gioco = d <= 20 ? 1 : 1.5;
  if (d0 - d > gioco + 1e-9) errori.push(`Foro d0 = ${f(d0, 1)} mm: per M${d} il gioco massimo è ${f(gioco, 1)} mm (d0 ≤ ${f(d + gioco, 1)} mm), salvo i casi ammessi dalla norma; per fori maggiorati vale UNI EN 1993-1-8.`);
  const limiteInst = 9 * Math.sqrt(235 / fy), instabile = p1 !== null && p1 / t >= limiteInst;
  if (instabile) avvisi.push(`p1/t = ${f(p1 / t, 2)} ≥ 9 √(235/fy) = ${f(limiteInst, 2)}: per il piatto compresso fra i bulloni va considerata l'instabilità locale, con lunghezza libera 0,6 p1 = ${f(0.6 * p1, 1)} mm.`);
  return {
    regge: errori.length === 0, errori, avvisi, instabile,
    passi: [passo("Posizione dei fori", `${righe.join("; ")}; d0 − d = ${f(d0 - d, 1)} mm (massimo ${f(gioco, 1)})`, `${NTC} Tab. 4.2.XVIII, Fig. 4.2.5, §4.2.8.1.1`)],
  };
}

// ——— Saldature a cordone d'angolo, §4.2.8.2.3-4 (pagg. 113-114 della G.U.) ———

/** β di [4.2.81] e [4.2.83] (pag. 113); β1, β2 della Tab. 4.2.XIX (pag. 114). */
export const BETA_SALDATURE = { S235: 0.80, S275: 0.85, S355: 0.90, S420: 1.00, S460: 1.00 };
export const BETA12_SALDATURE = { S235: [0.85, 1.0], S275: [0.70, 0.85], S355: [0.70, 0.85], S420: [0.62, 0.75], S460: [0.62, 0.75] };

function betaSald(acc) {
  const b = BETA_SALDATURE[acc];
  if (!b) throw new Error(`Acciaio ${acc}: β della saldatura non previsto (S235, S275, S355, S420, S460).`);
  return b;
}

/**
 * Cordone d'angolo con la sezione di gola nella posizione effettiva [4.2.81]: tensioni in N/mm².
 * √(σ⊥² + 3 (τ⊥² + τ∥²)) ≤ ftk/(β γM2) e σ⊥ ≤ 0,9 ftk/γM2; ftk del più debole fra gli elementi collegati.
 */
export function cordoneEffettivo({ acciaio: acc, t = 0, sigmaPerp = 0, tauPerp = 0, tauPar = 0 }) {
  const a = acciaioCarpenteria(acc, t), b = betaSald(acc), g = GAMMA_UNIONI.M2;
  const id = Math.sqrt(sigmaPerp ** 2 + 3 * (tauPerp ** 2 + tauPar ** 2)), lim1 = a.ftk / (b * g), lim2 = 0.9 * a.ftk / g;
  const u1 = id / lim1, u2 = Math.abs(sigmaPerp) / lim2;
  return {
    sfruttamento: Math.max(u1, u2), u1, u2,
    passi: [passo("Cordone d'angolo, sezione di gola effettiva", `√(σ⊥² + 3(τ⊥² + τ∥²)) = ${f(id, 1)} ≤ ftk/(β γM2) = ${a.ftk}/(${f(b, 2)} × 1,25) = ${f(lim1, 1)} N/mm² → ${f(u1, 3)}; |σ⊥| = ${f(Math.abs(sigmaPerp), 1)} ≤ 0,9 ftk/γM2 = ${f(lim2, 1)} → ${f(u2, 3)}`, `${NTC} [4.2.81], Tab. 4.2.XIV`)],
  };
}

/** Criterio semplificato [4.2.82]-[4.2.83]: Fw,Rd = a ftk/(√3 β γM2) per unità di lunghezza [N/mm]; FwEd in N/mm. */
export function cordoneSemplificato({ acciaio: acc, t = 0, a, FwEd }) {
  const s = acciaioCarpenteria(acc, t), b = betaSald(acc), Fw = a * s.ftk / (Math.sqrt(3) * b * GAMMA_UNIONI.M2), u = FwEd / Fw;
  return { FwRd: Fw, sfruttamento: u, passi: [passo("Cordone d'angolo, criterio semplificato", `Fw,Rd = a ftk/(√3 β γM2) = ${f(a, 1)} × ${s.ftk}/(√3 × ${f(b, 2)} × 1,25) = ${f(Fw, 1)} N/mm; Fw,Ed/Fw,Rd = ${f(FwEd, 1)}/${f(Fw, 1)} = ${f(u, 3)}`, `${NTC} [4.2.82], [4.2.83]`)] };
}

/** Sezione di gola ribaltata [4.2.84]-[4.2.85]: √(n⊥² + t⊥² + τ∥²) ≤ β1 fyk e |n⊥| + |t⊥| ≤ β2 fyk (Tab. 4.2.XIX). */
export function cordoneRibaltato({ acciaio: acc, t = 0, nPerp = 0, tPerp = 0, tauPar = 0 }) {
  const s = acciaioCarpenteria(acc, t), bb = BETA12_SALDATURE[acc];
  if (!bb) throw new Error(`Acciaio ${acc}: β1 e β2 non previsti dalla Tab. 4.2.XIX.`);
  const r1 = Math.sqrt(nPerp ** 2 + tPerp ** 2 + tauPar ** 2), r2 = Math.abs(nPerp) + Math.abs(tPerp);
  const u1 = r1 / (bb[0] * s.fyk), u2 = r2 / (bb[1] * s.fyk);
  return {
    sfruttamento: Math.max(u1, u2), u1, u2,
    passi: [passo("Cordone d'angolo, sezione di gola ribaltata", `√(n⊥² + t⊥² + τ∥²) = ${f(r1, 1)} ≤ β1 fyk = ${f(bb[0], 2)} × ${s.fyk} = ${f(bb[0] * s.fyk, 1)} → ${f(u1, 3)}; |n⊥| + |t⊥| = ${f(r2, 1)} ≤ β2 fyk = ${f(bb[1] * s.fyk, 1)} → ${f(u2, 3)}`, `${NTC} [4.2.84], [4.2.85], Tab. 4.2.XIX`)],
  };
}
