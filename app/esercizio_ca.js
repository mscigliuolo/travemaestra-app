// Stati limite di esercizio delle travi in cemento armato, NTC 2018 §4.1.2.2, con i passi di calcolo.
// Tensioni [4.1.15]-[4.1.17] nella sezione parzializzata omogeneizzata; fessurazione [4.1.13]-[4.1.14], Tab. 4.1.III e 4.1.IV.
// La norma rimanda a «documenti di comprovata validità» per l'apertura delle fessure: si usano le formule di EN 1992-1-1 §7.3.4,
// come le riportano E. Cosenza, G. Manfredi, M. Pecce, «Strutture in cemento armato. Basi della progettazione», pagg. 93-94
// (appunti rielaborati; l'esempio 3.6 del libro, ricalcolato, è il test in strumenti/prova_esercizio.ts).
// Coefficienti di combinazione: NTC 2018 Tab. 2.5.I. Unità: mm, N/mm², kNm.
import { calcestruzzo, acciaio } from "./materiali.js";

const NTC = "NTC 2018";
const f = (v, d = 2) => Number(v).toLocaleString("it-IT", { maximumFractionDigits: d });
const passo = (cosa, formula, fonte = "") => ({ cosa, formula, fonte });

/** Coefficienti ψ0, ψ1, ψ2 della Tab. 2.5.I per le categorie degli edifici civili e industriali. */
export const CATEGORIE = {
  A: { nome: "A - Ambienti ad uso residenziale", psi: [0.7, 0.5, 0.3] },
  B: { nome: "B - Uffici", psi: [0.7, 0.5, 0.3] },
  C: { nome: "C - Ambienti suscettibili di affollamento", psi: [0.7, 0.7, 0.6] },
  D: { nome: "D - Ambienti ad uso commerciale", psi: [0.7, 0.7, 0.6] },
  E: { nome: "E - Magazzini, archivi, uso industriale", psi: [1.0, 0.9, 0.8] },
  F: { nome: "F - Rimesse e parcheggi (veicoli ≤ 30 kN)", psi: [0.7, 0.7, 0.6] },
  G: { nome: "G - Rimesse e parcheggi (veicoli > 30 kN)", psi: [0.7, 0.5, 0.3] },
  H: { nome: "H - Coperture per sola manutenzione", psi: [0, 0, 0] },
};
/** Combinazioni di esercizio [2.5.2]-[2.5.4]: coefficiente dei variabili Q (G sempre 1; i Q favorevoli si omettono, §2.5.3). */
export function combinazioniEsercizio(categoria = "A") {
  const c = CATEGORIE[categoria] ?? (() => { throw new Error(`Categoria ${categoria} sconosciuta (Tab. 2.5.I).`); })();
  return {
    rara: { Q: 1, rif: `${NTC} [2.5.2]` },
    frequente: { Q: c.psi[1], rif: `${NTC} [2.5.3], ψ1 = ${f(c.psi[1])} (Tab. 2.5.I, cat. ${categoria})` },
    quasiPermanente: { Q: c.psi[2], rif: `${NTC} [2.5.4], ψ2 = ${f(c.psi[2])} (Tab. 2.5.I, cat. ${categoria})` },
  };
}
/** Condizioni ambientali della Tab. 4.1.III, con le classi di esposizione. */
export const AMBIENTI = {
  ordinarie: "X0, XC1, XC2, XC3, XF1",
  aggressive: "XC4, XD1, XS1, XA1, XA2, XF2, XF3",
  "molto aggressive": "XD2, XD3, XS2, XS3, XA3, XF4",
};
/** Limite di apertura delle fessure per armature poco sensibili (acciai ordinari), Tab. 4.1.IV: w1 0,2, w2 0,3, w3 0,4 mm. */
export function limiteFessure(ambiente, combinazione) {
  const t = { ordinarie: { frequente: 0.4, quasiPermanente: 0.3 }, aggressive: { frequente: 0.3, quasiPermanente: 0.2 }, "molto aggressive": { frequente: 0.2, quasiPermanente: 0.2 } };
  const v = t[ambiente]?.[combinazione];
  if (v == null) throw new Error(`Condizioni ambientali «${ambiente}» o combinazione «${combinazione}» sconosciute (Tab. 4.1.IV).`);
  return v;
}

/**
 * Sezione rettangolare parzializzata omogeneizzata (calcestruzzo teso nullo), flessione semplice.
 * Asse neutro dal momento statico nullo: b x²/2 + n As' (x − d') − n As (d − x) = 0; inerzia In; tensioni σc = M x/In,
 * σs = n M (d − x)/In, σs' = n M (x − d')/In. n = Es/Ec convenzionale, di solito 15 (Cosenza, Manfredi, Pecce, pag. 75).
 */
export function sezioneFessurata({ b, h, d, dp = 40, As, Asp = 0, n = 15, M }) {
  const A = b / 2, B = n * (As + Asp), C = -n * (As * d + Asp * dp);
  const x = (-B + Math.sqrt(B * B - 4 * A * C)) / (2 * A);
  const In = b * x ** 3 / 3 + n * Asp * (x - dp) ** 2 + n * As * (d - x) ** 2;
  const Mn = Math.abs(M) * 1e6;
  return { x, In, sc: Mn * x / In, ss: n * Mn * (d - x) / In, ssp: n * Mn * (x - dp) / In, n };
}

/**
 * Apertura caratteristica delle fessure, EN 1992-1-1 §7.3.4 (via Cosenza, Manfredi, Pecce, pagg. 93-94):
 * wk = sr,max (εsm − εcm); εsm − εcm = [σs − kt fct,eff/ρp,eff (1 + αe ρp,eff)]/Es ≥ 0,6 σs/Es;
 * sr,max = k3 c + k1 k2 k4 φ/ρp,eff con k1 = 0,8 (barre ad aderenza migliorata), k2 = 0,5 (flessione), k3 = 3,4, k4 = 0,425;
 * ρp,eff = As/Ac,eff, Ac,eff = b · min(2,5 (h − d); (h − x)/3; h/2). c = copriferro delle barre longitudinali.
 */
// La formula di sr,max vale per barre a interasse ≤ 5 (c + φ/2) (Cosenza, Manfredi, Pecce, pag. 94): oltre, avviso e risultato non valido.
export function aperturaFessure({ b, h, d, c, phi, As, x, ss, cls = "C25/30", acc = "B450C", kt = 0.4, Es, interasse }) {
  const cl = calcestruzzo(cls), E = Es ?? acciaio(acc).Es, fct = cl.fctm, ae = E / cl.Ecm;
  const hEff = Math.min(2.5 * (h - d), (h - x) / 3, h / 2), rho = As / (b * hEff);
  const sr = 3.4 * c + 0.8 * 0.5 * 0.425 * phi / rho;
  const de = Math.max((ss - kt * fct / rho * (1 + ae * rho)) / E, 0.6 * ss / E);
  const wk = sr * de, lim = 5 * (c + phi / 2), fuori = interasse != null && interasse > lim;
  return {
    wk, sr, de, rho, hEff, fuori,
    avvisi: fuori ? [`Barre a interasse ${f(interasse, 0)} mm > 5 (c + φ/2) = ${f(lim, 0)} mm: la formula di sr,max non vale e l'apertura delle fessure calcolata non è attendibile; servono barre più fitte.`] : [],
    passi: [
      passo("Area efficace tesa", `Ac,eff = b · min(2,5 (h − d); (h − x)/3; h/2) = ${f(b)} × min(${f(2.5 * (h - d), 1)}; ${f((h - x) / 3, 1)}; ${f(h / 2, 1)}) → ρp,eff = As/Ac,eff = ${f(As, 0)}/${f(b * hEff, 0)} = ${f(rho, 4)}`, "EN 1992-1-1 §7.3.2(3)"),
      passo("Distanza massima fra le fessure", `sr,max = 3,4 c + 0,8 × 0,5 × 0,425 φ/ρp,eff = 3,4 × ${f(c)} + 0,17 × ${f(phi)}/${f(rho, 4)} = ${f(sr, 1)} mm`, "EN 1992-1-1 [7.11]"),
      passo("Deformazione media", `εsm − εcm = [σs − kt fctm/ρ (1 + αe ρ)]/Es = [${f(ss, 1)} − ${f(kt, 1)} × ${f(fct, 2)}/${f(rho, 4)} × (1 + ${f(ae, 2)} × ${f(rho, 4)})]/${f(E, 0)} = ${f(de * 1000, 4)} ‰ (≥ 0,6 σs/Es = ${f(0.6 * ss / E * 1000, 4)} ‰)`, "EN 1992-1-1 [7.9]"),
      passo("Apertura caratteristica", `wk = sr,max (εsm − εcm) = ${f(sr, 1)} × ${f(de, 6)} = ${f(wk, 3)} mm`, `${NTC} [4.1.14]; EN 1992-1-1 [7.8]`),
    ],
  };
}

/**
 * Verifiche di esercizio di una sezione di trave: tensioni nelle combinazioni rara e quasi permanente, fessure nelle combinazioni
 * frequente e quasi permanente. momenti: { rara, frequente, quasiPermanente } [kNm]. ambiente: chiave di AMBIENTI.
 */
const NOMI = { rara: "caratteristica (rara)", frequente: "frequente", quasiPermanente: "quasi permanente" };
export function esercizioTrave({ b, h, d, dp, As, Asp, phi, c, momenti, cls = "C25/30", acc = "B450C", ambiente = "ordinarie", n = 15, interasse }) {
  const cl = calcestruzzo(cls), s = acciaio(acc), fck = cl.fck, W = b * h * h / 6, Mcr = cl.fctm * W / 1e6;
  const passi = [passo("Sezione e omogeneizzazione", `b = ${f(b)}, h = ${f(h)}, d = ${f(d)} mm; As = ${f(As, 0)} mm² (φ${f(phi)}), As' = ${f(Asp, 0)} mm²; n = ${f(n)}`, "Cosenza, Manfredi, Pecce, pag. 75")];
  const uso = [], avvisi = [];
  const tens = {};
  for (const [k, lim, rif] of [["rara", 0.6, "[4.1.15]"], ["quasiPermanente", 0.45, "[4.1.16]"]]) {
    const M = Math.abs(momenti[k] ?? 0), r = sezioneFessurata({ b, h, d, dp, As, Asp, n, M });
    tens[k] = r;
    passi.push(passo(`Tensioni, combinazione ${k === "rara" ? "caratteristica (rara)" : "quasi permanente"}`, `M = ${f(M)} kNm: x = ${f(r.x, 1)} mm, In = ${f(r.In / 1e6, 1)}·10⁶ mm⁴; σc = M x/In = ${f(r.sc, 2)} ≤ ${f(lim)} fck = ${f(lim * fck, 1)} N/mm²${k === "rara" ? `; σs = n M (d − x)/In = ${f(r.ss, 1)} ≤ 0,8 fyk = ${f(0.8 * s.fyk, 0)} N/mm²` : ""}`, `${NTC} ${rif}${k === "rara" ? ", [4.1.17]" : ""}`));
    uso.push(r.sc / (lim * fck));
    if (k === "rara") uso.push(r.ss / (0.8 * s.fyk));
  }
  const fess = {};
  for (const [k, kt] of [["frequente", 0.4], ["quasiPermanente", 0.4]]) {
    const M = Math.abs(momenti[k] ?? 0), wlim = limiteFessure(ambiente, k);
    if (M <= Mcr) {
      passi.push(passo(`Fessure, combinazione ${NOMI[k]}`, `M = ${f(M)} ≤ Mcr = fctm b h²/6 = ${f(Mcr, 2)} kNm: la sezione non si fessura, wk = 0 ≤ ${f(wlim, 1)} mm`, `${NTC} §4.1.2.2.4, Tab. 4.1.IV`));
      fess[k] = { wk: 0, wlim }; uso.push(0); continue;
    }
    const r = sezioneFessurata({ b, h, d, dp, As, Asp, n, M });
    const w = aperturaFessure({ b, h, d, c, phi, As, x: r.x, ss: r.ss, cls, acc, kt, interasse });
    avvisi.push(...w.avvisi);
    passi.push(passo(`Fessure, combinazione ${NOMI[k]}`, `M = ${f(M)} kNm > Mcr = ${f(Mcr, 2)} kNm: σs = ${f(r.ss, 1)} N/mm², kt = 0,4: carichi di lunga durata, anche nella frequente che è fatta in gran parte dei permanenti (scelta prudente)`, "EN 1992-1-1 §7.3.4(1)"), ...w.passi,
      passo(`Limite, combinazione ${NOMI[k]}`, `condizioni ${ambiente}, armatura poco sensibile: wk = ${f(w.wk, 3)} ${w.wk <= wlim ? "≤" : ">"} ${f(wlim, 1)} mm`, `${NTC} Tab. 4.1.IV`));
    fess[k] = { wk: w.wk, wlim, ...w }; uso.push(w.wk / wlim);
  }
  return { Mcr, tensioni: tens, fessure: fess, sfruttamento: Math.max(...uso), passi, avvisi: [...new Set(avvisi)] };
}
