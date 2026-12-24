// Verifiche delle travi in cemento armato allo SLU secondo le NTC 2018 (D.M. 17/01/2018), con i passi di calcolo.
// Flessione: §4.1.2.3.4 con il modello rettangolo (stress block) della Fig. 4.1.1(c) e l'acciaio elastico-perfettamente
// plastico indefinito della Fig. 4.1.3(b). Taglio: §4.1.2.3.5. Armature minime e massime delle travi: §4.1.6.1.1.
// Unità: mm, mm², N/mm² (MPa); momenti in kNm, forze in kN. Funzioni pure, provate in strumenti/prova_verifiche.ts.
import { calcestruzzo, acciaio, DIAMETRI, areaBarra } from "./materiali.js";

const NTC = "NTC 2018";
const f = (v, d = 2) => Number(v).toLocaleString("it-IT", { maximumFractionDigits: d });
const passo = (cosa, formula, fonte = "") => ({ cosa, formula, fonte });
const positivi = (o) => { for (const [k, v] of Object.entries(o)) if (!(v > 0)) throw new Error(`${k} deve essere un numero positivo.`); };

/** Materiali di progetto con le deformazioni ultime (in valore assoluto, non in ‰). */
function materiali(cls, acc) {
  const c = calcestruzzo(cls), s = acciaio(acc);
  const ecu = c.ecu / 1000, ec4 = c.ec4 / 1000, beta = 1 - ec4 / ecu; // profondità del rettangolo: da εc4 a εcu
  return { c, s, ecu, ec4, beta, eyd: s.fyd / s.Es };
}
const sigmaAcciaio = (e, s) => Math.max(-s.fyd, Math.min(s.fyd, s.Es * e));

/**
 * Momento resistente di una sezione rettangolare con armatura tesa As e compressa Asp (flessione semplice).
 * Ipotesi del §4.1.2.3.4.1: sezioni piane, aderenza perfetta, calcestruzzo teso nullo. Rottura lato calcestruzzo (εc = εcu),
 * che con l'acciaio elastico-perfettamente plastico indefinito è sempre il caso. L'area dei ferri compressi non si toglie dal
 * calcestruzzo compresso (semplificazione usuale, a vantaggio di poco).
 */
export function flessione({ b, h, d, dp = 40, As, Asp = 0, cls = "C25/30", acc = "B450C", MEd = 0 }) {
  positivi({ b, h, d, As });
  if (d >= h) throw new Error("L'altezza utile d deve essere minore di h.");
  const m = materiali(cls, acc), { c, s, ecu, beta } = m, fcd = c.fcd;
  const eps = (x, y) => ecu * (x - y) / x;                 // deformazione alla profondità y (positiva = compressione)
  const forze = (x) => {
    const Cc = beta * x * b * fcd, ss = sigmaAcciaio(eps(x, dp), s), st = -sigmaAcciaio(eps(x, d), s);
    return { Cc, ss, st, R: Cc + Asp * ss - As * st };
  };
  let a = 1e-6 * d, z = h;                                  // bisezione: R(x) cresce con x
  if (forze(z).R < 0) throw new Error("Nessun equilibrio entro l'altezza della sezione: troppa armatura tesa.");
  for (let i = 0; i < 200 && z - a > 1e-9 * d; i++) { const x = (a + z) / 2; if (forze(x).R < 0) a = x; else z = x; }
  const x = (a + z) / 2, { Cc, ss, st } = forze(x);
  const es = -eps(x, d), esp = eps(x, dp);
  const MRd = (Cc * (d - beta * x / 2) + Asp * ss * (d - dp)) / 1e6;
  const snerva = es >= m.eyd;
  const avvisi = [...c.avvisi];
  if (c.fck > 50) avvisi.push("Classe oltre C50/60: la norma ammette il modello rettangolo solo con «opportune limitazioni» (§4.1.2.1.2.1).");
  if (!snerva) avvisi.push("L'acciaio teso non snerva (εs < εyd): rottura fragile lato calcestruzzo. Conviene alzare la sezione o aggiungere armatura compressa.");
  const passi = [
    passo("Resistenza del calcestruzzo", `fcd = αcc fck / γc = 0,85 × ${f(c.fck)} / 1,5 = ${f(fcd, 3)} N/mm²`, `${NTC} [4.1.3]`),
    passo("Resistenza dell'acciaio", `fyd = fyk / γs = ${f(s.fyk)} / 1,15 = ${f(s.fyd, 2)} N/mm²; εyd = fyd / Es = ${f(m.eyd * 1000, 3)} ‰`, `${NTC} [4.1.5]`),
    passo("Modello rettangolo", `tensione fcd da εc4 = ${f(m.ec4 * 1000, 3)} ‰ a εcu = ${f(ecu * 1000, 3)} ‰: altezza del rettangolo (1 − εc4/εcu) x = ${f(beta, 3)} x`, `${NTC} §4.1.2.1.2.1, Fig. 4.1.1(c)`),
    passo("Equilibrio alla traslazione", `${f(beta, 3)} x b fcd + As' σs' = As σs  →  x = ${f(x, 2)} mm (x/d = ${f(x / d, 3)})`, `${NTC} §4.1.2.3.4.1`),
    passo("Deformazioni dell'acciaio", `εs = εcu (d − x)/x = ${f(es * 1000, 3)} ‰ ${snerva ? "≥" : "<"} εyd: l'acciaio teso ${snerva ? "snerva" : "non snerva"}, σs = ${f(st, 1)} N/mm²; εs' = ${f(esp * 1000, 3)} ‰, σs' = ${f(ss, 1)} N/mm²`, `${NTC} §4.1.2.1.2.2, Fig. 4.1.3(b)`),
    passo("Momento resistente", `MRd = ${f(beta, 3)} x b fcd (d − ${f(beta / 2, 3)} x) + As' σs' (d − d') = ${f(Cc / 1000, 1)} kN × ${f(d - beta * x / 2, 1)} mm + ${f(Asp * ss / 1000, 1)} kN × ${f(d - dp, 0)} mm = ${f(MRd, 2)} kNm`, `${NTC} §4.1.2.3.4.2`),
  ];
  if (MEd) passi.push(passo("Verifica", `MRd = ${f(MRd, 2)} ${MRd >= MEd ? "≥" : "<"} MEd = ${f(MEd, 2)} kNm: sfruttamento ${f(100 * MEd / MRd, 1)} %`, `${NTC} [4.1.18a]`));
  return { x, xd: x / d, es, esp, ss, st, Cc, MRd, snerva, sfruttamento: MEd ? Math.abs(MEd) / MRd : 0, passi, avvisi, fcd, fyd: s.fyd };
}

/** Armatura longitudinale minima e massima delle travi [4.1.45] e §4.1.6.1.1. bt = larghezza media della zona tesa. */
export function limitiTrave({ b, h, d, cls = "C25/30", acc = "B450C", bt = b }) {
  const c = calcestruzzo(cls), s = acciaio(acc);
  const a1 = 0.26 * c.fctm / s.fyk * bt * d, a2 = 0.0013 * bt * d, Asmin = Math.max(a1, a2), Asmax = 0.04 * b * h;
  return {
    Asmin, Asmax,
    passi: [
      passo("Armatura minima tesa", `As,min = max(0,26 fctm/fyk bt d; 0,0013 bt d) = max(0,26 × ${f(c.fctm, 3)}/${f(s.fyk)} × ${f(bt)} × ${f(d)}; 0,0013 × ${f(bt)} × ${f(d)}) = max(${f(a1, 1)}; ${f(a2, 1)}) = ${f(Asmin, 1)} mm²`, `${NTC} [4.1.45]`),
      passo("Armatura massima", `As,max = 0,04 Ac = 0,04 × ${f(b)} × ${f(h)} = ${f(Asmax, 0)} mm² (tesa e compressa, ciascuna, fuori dalle sovrapposizioni)`, `${NTC} §4.1.6.1.1`),
    ],
  };
}

/**
 * Barre in un solo strato: per ogni diametro il numero che copre l'area, con l'interferro libero di EN 1992-1-1 §8.2(2)
 * (valori raccomandati max(φ; dg + 5 mm; 20 mm), da verificare sul testo; le NTC §4.1.6.1.3 rinviano all'EN 1992-1-1).
 * c = copriferro netto, staffa = diametro della staffa, dg = dimensione massima dell'inerte [mm].
 */
export function scegliBarre(Areq, { b, c = 30, staffa = 8, dg = 20, diametri = DIAMETRI.filter((x) => x >= 12 && x <= 28), minimo = 2 } = {}) {
  const prove = diametri.map((phi) => {
    const n = Math.max(minimo, Math.ceil(Areq / areaBarra(phi) - 1e-9));
    const luce = b - 2 * (c + staffa), libero = n > 1 ? (luce - n * phi) / (n - 1) : luce - phi, serve = Math.max(phi, dg + 5, 20);
    return { phi, n, area: n * areaBarra(phi), libero, serve, entra: libero >= serve };
  });
  const buone = prove.filter((p) => p.entra);
  const scelta = buone.length ? buone.reduce((m, p) => (p.area < m.area - 1e-9 || (Math.abs(p.area - m.area) < 1e-9 && p.n < m.n) ? p : m)) : null;
  return { scelta, prove };
}

/** Progetto a flessione di una sezione rettangolare con sola armatura tesa: area necessaria, limiti e barre proposte. */
export function progettaFlessione({ b, h, d, MEd, cls = "C25/30", acc = "B450C", c = 30, staffa = 8 }) {
  positivi({ b, h, d, MEd });
  const m = materiali(cls, acc), fcd = m.c.fcd, fyd = m.s.fyd, beta = m.beta;
  const mu = MEd * 1e6 / (b * d * d * fcd);
  // β x b fcd (d − β x / 2) = MEd  →  β x / d = 1 − √(1 − 2 μ)
  if (1 - 2 * mu < 0) throw new Error(`μ = ${f(mu, 3)} > 0,5: la sezione non basta neppure con il calcestruzzo tutto compresso. Alza la sezione o aggiungi armatura compressa.`);
  const x = d * (1 - Math.sqrt(1 - 2 * mu)) / beta, es = m.ecu * (d - x) / x;
  const Ascalc = beta * x * b * fcd / fyd, lim = limitiTrave({ b, h, d, cls, acc });
  const Areq = Math.max(Ascalc, lim.Asmin), barre = scegliBarre(Areq, { b, c, staffa });
  const avvisi = [];
  if (es < m.eyd) avvisi.push(`Con x/d = ${f(x / d, 3)} l'acciaio non snerva: l'area calcolata non basta. Serve armatura compressa o una sezione più alta.`);
  if (Areq > lim.Asmax) avvisi.push("L'area necessaria supera As,max = 0,04 Ac.");
  if (!barre.scelta) avvisi.push("Nessun diametro entra in un solo strato: servono due strati o una sezione più larga.");
  const passi = [
    passo("Momento ridotto", `μ = MEd / (b d² fcd) = ${f(MEd)}·10⁶ / (${f(b)} × ${f(d)}² × ${f(fcd, 3)}) = ${f(mu, 4)}`, `${NTC} [4.1.3]`),
    passo("Asse neutro", `${f(beta, 3)} x / d = 1 − √(1 − 2μ)  →  x = ${f(x, 1)} mm; εs = ${f(es * 1000, 2)} ‰ ${es >= m.eyd ? "≥" : "<"} εyd = ${f(m.eyd * 1000, 3)} ‰`, `${NTC} §4.1.2.1.2.1, Fig. 4.1.1(c)`),
    passo("Area di calcolo", `As = ${f(beta, 3)} x b fcd / fyd = ${f(Ascalc, 1)} mm²`, `${NTC} §4.1.2.3.4`),
    ...lim.passi,
    passo("Barre proposte", barre.scelta ? `${barre.scelta.n} φ${barre.scelta.phi} = ${f(barre.scelta.area, 0)} mm² ≥ ${f(Areq, 0)} mm²; interferro libero ${f(barre.scelta.libero, 0)} mm ≥ ${f(barre.scelta.serve, 0)} mm` : "nessuna in un solo strato", "EN 1992-1-1 §8.2(2), da verificare"),
  ];
  return { mu, x, es, Ascalc, Areq, ...lim, barre, passi, avvisi };
}

/** σcp = NEd / Ac [N/mm²], compressione positiva; per [4.1.23] limitata a 0,2 fcd. */
const tensioneMedia = (NEd, Ac) => NEd * 1000 / Ac;

/** Taglio di elementi senza armatura trasversale [4.1.23]. Asl = armatura tesa ancorata oltre la sezione (lbd + d). */
export function taglioSenzaStaffe({ bw, d, Asl, h = d + 40, cls = "C25/30", NEd = 0, VEd = 0 }) {
  positivi({ bw, d, Asl });
  const c = calcestruzzo(cls), fck = c.fck;
  const k = Math.min(2, 1 + Math.sqrt(200 / d)), rho = Math.min(0.02, Asl / (bw * d));
  const scp = Math.min(Math.max(0, tensioneMedia(NEd, bw * h)), 0.2 * c.fcd);
  const vmin = 0.035 * k ** 1.5 * Math.sqrt(fck);
  const v1 = 0.18 * k * (100 * rho * fck) ** (1 / 3) / 1.5 + 0.15 * scp, v2 = vmin + 0.15 * scp;
  const VRd = Math.max(v1, v2) * bw * d / 1000;
  const passi = [
    passo("Coefficiente di scala", `k = 1 + (200/d)^½ = 1 + (200/${f(d)})^½ = ${f(k, 4)} ≤ 2`, `${NTC} §4.1.2.3.5.1`),
    passo("Armatura longitudinale", `ρ1 = Asl / (bw d) = ${f(Asl, 1)} / (${f(bw)} × ${f(d)}) = ${f(rho, 5)} ≤ 0,02`, `${NTC} §4.1.2.3.5.1`),
    passo("Compressione media", `σcp = NEd / Ac = ${f(scp, 3)} N/mm² (≤ 0,2 fcd = ${f(0.2 * c.fcd, 3)})`, `${NTC} §4.1.2.3.5.1`),
    passo("Resistenza minima", `vmin = 0,035 k^(3/2) fck^(1/2) = ${f(vmin, 4)} N/mm²`, `${NTC} §4.1.2.3.5.1`),
    passo("Resistenza a taglio", `VRd = max{[0,18 k (100 ρ1 fck)^(1/3) / γc + 0,15 σcp]; vmin + 0,15 σcp} bw d = max{${f(v1, 4)}; ${f(v2, 4)}} × ${f(bw)} × ${f(d)} = ${f(VRd, 2)} kN`, `${NTC} [4.1.23]`),
  ];
  if (VEd) passi.push(passo("Verifica", `VRd = ${f(VRd, 2)} ${VRd >= VEd ? "≥" : "<"} VEd = ${f(VEd, 2)} kN${VRd >= VEd ? "" : ": servono staffe di calcolo"}`, `${NTC} [4.1.22]`));
  return { k, rho, scp, vmin, VRd, sfruttamento: VEd ? Math.abs(VEd) / VRd : 0, passi };
}

/** Coefficiente maggiorativo αc del §4.1.2.3.5.2 in funzione di σcp (compressione positiva). */
export function alfaC(scp, fcd) {
  if (scp <= 0) return 1;
  if (scp < 0.25 * fcd) return 1 + scp / fcd;
  if (scp <= 0.5 * fcd) return 1.25;
  if (scp < fcd) return 2.5 * (1 - scp / fcd);
  throw new Error("σcp ≥ fcd: la sezione è schiacciata dallo sforzo normale.");
}

/**
 * Taglio con armatura trasversale [4.1.27]-[4.1.29]. Staffe: nb bracci di diametro phi a passo s; alfa in gradi (90 = staffe).
 * ctg = ctgθ, fra 1 e 2,5 [4.1.25].
 */
export function taglioStaffe({ bw, d, h = d + 40, phi = 8, nb = 2, s, alfa = 90, ctg = 2.5, cls = "C25/30", acc = "B450C", NEd = 0, VEd = 0 }) {
  positivi({ bw, d, phi, nb, s });
  if (ctg < 1 - 1e-12 || ctg > 2.5 + 1e-12) throw new Error("La ctgθ deve stare fra 1 e 2,5 [4.1.25].");
  const c = calcestruzzo(cls), st = acciaio(acc), fcd = c.fcd, fyd = st.fyd;
  const a = alfa * Math.PI / 180, ctga = Math.abs(alfa - 90) < 1e-9 ? 0 : 1 / Math.tan(a), sina = Math.sin(a);
  const Asw = nb * areaBarra(phi), scp = Math.max(0, tensioneMedia(NEd, bw * h)), ac = alfaC(scp, fcd), nu = 0.5;
  const VRsd = 0.9 * d * Asw / s * fyd * (ctga + ctg) * sina / 1000;
  const VRcd = 0.9 * d * bw * ac * nu * fcd * (ctga + ctg) / (1 + ctg * ctg) / 1000;
  const VRd = Math.min(VRsd, VRcd);
  const passi = [
    passo("Staffe", `Asw = ${nb} × π ${phi}²/4 = ${f(Asw, 1)} mm² a passo s = ${f(s)} mm, α = ${f(alfa)}°`, `${NTC} §4.1.2.3.5.2`),
    passo("Inclinazione dei puntoni", `ctgθ = ${f(ctg, 3)} (1 ≤ ctgθ ≤ 2,5)`, `${NTC} [4.1.25]`),
    passo("Taglio trazione", `VRsd = 0,9 d Asw/s fyd (ctgα + ctgθ) sinα = 0,9 × ${f(d)} × ${f(Asw, 1)}/${f(s)} × ${f(fyd, 2)} × ${f(ctga + ctg, 3)} × ${f(sina, 3)} = ${f(VRsd, 2)} kN`, `${NTC} [4.1.27]`),
    passo("Coefficiente αc", `σcp = ${f(scp, 3)} N/mm² → αc = ${f(ac, 3)}; ν = 0,5`, `${NTC} §4.1.2.3.5.2`),
    passo("Taglio compressione", `VRcd = 0,9 d bw αc ν fcd (ctgα + ctgθ)/(1 + ctg²θ) = 0,9 × ${f(d)} × ${f(bw)} × ${f(ac, 3)} × 0,5 × ${f(fcd, 3)} × ${f(ctga + ctg, 3)}/${f(1 + ctg * ctg, 3)} = ${f(VRcd, 2)} kN`, `${NTC} [4.1.28]`),
    passo("Resistenza", `VRd = min(VRsd, VRcd) = ${f(VRd, 2)} kN`, `${NTC} [4.1.29]`),
  ];
  if (VEd) passi.push(passo("Verifica", `VRd = ${f(VRd, 2)} ${VRd >= VEd ? "≥" : "<"} VEd = ${f(VEd, 2)} kN: sfruttamento ${f(100 * VEd / VRd, 1)} %`, `${NTC} [4.1.26]`));
  return { Asw, scp, ac, VRsd, VRcd, VRd, sfruttamento: VEd ? Math.abs(VEd) / VRd : 0, passi };
}

/**
 * Progetto delle staffe verticali (α = 90°): la ctgθ più alta che il calcestruzzo d'anima regge (meno staffe), poi diametro e passo.
 * Minimi delle travi del §4.1.6.1.1: Ast ≥ 1,5 b mm²/m, almeno tre staffe al metro, passo ≤ 0,8 d.
 */
export function progettaStaffe({ bw, d, h = d + 40, VEd, nb = 2, cls = "C25/30", acc = "B450C", NEd = 0, diametri = [6, 8, 10, 12], passoMinimo = 50 }) {
  positivi({ bw, d, VEd });
  const c = calcestruzzo(cls), fcd = c.fcd, fyd = acciaio(acc).fyd;
  const ac = alfaC(Math.max(0, tensioneMedia(NEd, bw * h)), fcd);
  const K = 0.9 * d * bw * ac * 0.5 * fcd / 1000;            // VRcd = K ctgθ/(1 + ctg²θ), massimo K/2 per ctgθ = 1
  if (VEd > K / 2) throw new Error(`VEd = ${f(VEd)} kN supera VRcd massimo = ${f(K / 2)} kN (ctgθ = 1): l'anima del calcestruzzo non regge. Allarga o alza la sezione.`);
  const ctg = Math.min(2.5, Math.max(1, (K + Math.sqrt(K * K - 4 * VEd * VEd)) / (2 * VEd)));
  const aswS = VEd * 1000 / (0.9 * d * fyd * ctg);            // Asw/s necessario [mm²/mm], da [4.1.27]
  const aswMin = 1.5 * bw / 1000, sMax = Math.min(0.8 * d, 1000 / 3);
  const prove = diametri.map((phi) => {
    const Asw = nb * areaBarra(phi), s = Math.floor(Math.min(Asw / aswS, Asw / aswMin, sMax) / 10) * 10;
    return { phi, Asw, s };
  });
  const scelta = prove.find((p) => p.s >= 100) ?? prove.filter((p) => p.s >= passoMinimo).at(-1) ?? null;
  const passi = [
    passo("Inclinazione più conveniente", `VRcd(ctgθ) = ${f(K, 1)} ctgθ/(1 + ctg²θ) ≥ VEd = ${f(VEd)} kN → ctgθ = ${f(ctg, 3)} (fra 1 e 2,5)`, `${NTC} [4.1.25], [4.1.28]`),
    passo("Staffe necessarie", `Asw/s = VEd / (0,9 d fyd ctgθ) = ${f(VEd)}·10³ / (0,9 × ${f(d)} × ${f(fyd, 2)} × ${f(ctg, 3)}) = ${f(aswS * 1000, 0)} mm²/m`, `${NTC} [4.1.27]`),
    passo("Minimi delle travi", `Ast ≥ 1,5 b = ${f(aswMin * 1000, 0)} mm²/m; almeno 3 staffe al metro; passo ≤ 0,8 d = ${f(0.8 * d, 0)} mm`, `${NTC} §4.1.6.1.1`),
    passo("Staffe proposte", scelta ? `φ${scelta.phi} a ${nb} bracci (${f(scelta.Asw, 1)} mm²) passo ${scelta.s} mm = ${f(scelta.Asw / scelta.s * 1000, 0)} mm²/m` : `nessun diametro fra ${diametri.join(", ")} dà un passo di almeno ${passoMinimo} mm`, `${NTC} §4.1.6.1.1`),
  ];
  return { ctg, aswS, aswMin, sMax, scelta, prove, passi };
}

/**
 * Trave rettangolare completa: progetta i ferri tesi e le staffe per MEd e VEd, poi verifica la sezione con i ferri scelti.
 * Ferri compressi di montaggio 2 φ12 (presi in conto). d = h − (c + staffa + φ/2).
 */
export function traveCA({ b, h, MEd, VEd = 0, NEd = 0, cls = "C25/30", acc = "B450C", c = 30, staffa = 8, montaggio = { n: 2, phi: 12 } }) {
  positivi({ b, h });
  const M = Math.abs(MEd), V = Math.abs(VEd);
  const d0 = h - (c + staffa + 10);                           // prima stima con φ20
  const prog = progettaFlessione({ b, h, d: d0, MEd: Math.max(M, 1e-6), cls, acc, c, staffa });
  const sc = prog.barre.scelta ?? { n: 2, phi: 20, area: 2 * areaBarra(20) };
  const d = h - (c + staffa + sc.phi / 2), dp = c + staffa + montaggio.phi / 2;
  const fl = flessione({ b, h, d, dp, As: sc.area, Asp: montaggio.n * areaBarra(montaggio.phi), cls, acc, MEd: M });
  const sen = taglioSenzaStaffe({ bw: b, d, Asl: sc.area, h, cls, NEd, VEd: V });
  let st = null, stp = null;
  if (V > 0) {
    stp = progettaStaffe({ bw: b, d, h, VEd: V, cls, acc, NEd });
    const s = stp.scelta ?? { phi: 8, s: Math.floor(Math.min(0.8 * d, 333) / 10) * 10 };
    st = taglioStaffe({ bw: b, d, h, phi: s.phi, s: s.s, ctg: stp.ctg, cls, acc, NEd, VEd: V });
  }
  return {
    d, dp, barre: sc, montaggio, progetto: prog, flessione: fl, senzaStaffe: sen, progettoStaffe: stp, staffe: st,
    sfruttamento: Math.max(fl.sfruttamento, st ? st.sfruttamento : 0),
    avvisi: [...prog.avvisi, ...fl.avvisi],
  };
}
