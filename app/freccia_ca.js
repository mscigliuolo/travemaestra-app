// Freccia a lungo termine delle travi in c.a. con fessurazione, viscosità e ritiro.
// E. Cosenza, G. Manfredi, M. Pecce, «Strutture in cemento armato. Basi della progettazione», §3.6, pagg. 100-117 (appunti rielaborati):
// f = f1 (1 − ζ) + f2 ζ, ζ = 1 − β (Mcr/M)² (3.81)-(3.82), forma dell'EC2; modulo efficace Ec/(1 + φ) (3.91); ritiro (3.88)-(3.89).
// Ritiro e viscosità dalla norma: NTC 2018 §11.2.10.6 (Tab. 11.2.Va e 11.2.Vb) e §11.2.10.7. Unità: mm, N/mm², kNm; L in m.
import { calcestruzzo, acciaio } from "./materiali.js";
import { sezioneFessurata } from "./esercizio_ca.js";
import { viscosita } from "./secondo_ordine.js";

const LIBRO = "Cosenza, Manfredi, Pecce";
const f = (v, d = 2) => Number(v).toLocaleString("it-IT", { maximumFractionDigits: d });
const passo = (cosa, formula, fonte = "") => ({ cosa, formula, fonte });

const FCK = [20, 40, 60, 80], UR = [20, 40, 60, 80, 90, 100];
/** Tab. 11.2.Va: accorciamento per ritiro da essiccamento εc0 [‰], righe fck, colonne umidità relativa. */
export const RITIRO = [[0.62, 0.58, 0.49, 0.30, 0.17, 0], [0.48, 0.46, 0.38, 0.24, 0.13, 0], [0.38, 0.36, 0.30, 0.19, 0.10, 0], [0.30, 0.28, 0.24, 0.15, 0.07, 0]];
const H0 = [100, 200, 300, 500], KH = [1, 0.85, 0.75, 0.7];
/** Interpolazione lineare; fuori tabella si prende il bordo. */
const interpola = (xs, ys, x) => {
  const v = Math.min(Math.max(x, xs[0]), xs.at(-1));
  let i = 0; while (i < xs.length - 2 && v > xs[i + 1]) i++;
  return ys[i] + (ys[i + 1] - ys[i]) * (v - xs[i]) / (xs[i + 1] - xs[i]);
};
/** Accorciamento per ritiro a tempo infinito, in valore assoluto: εcs = kh εc0 + 2,5 (fck − 10)·10⁻⁶ [11.2.6]-[11.2.10]. */
export function ritiro({ fck, h0, umidita = 55 }) {
  const ec0 = interpola(FCK, RITIRO.map((r) => interpola(UR, r, umidita)), fck) / 1000, kh = interpola(H0, KH, h0), eca = 2.5 * (fck - 10) * 1e-6;
  return { ec0, kh, eca, ecs: kh * ec0 + eca };
}

/** Sezione intera omogeneizzata (stadio 1): baricentro x1 dal lembo compresso e inerzia I1 (pag. 113). */
export function sezioneIntera({ b, h, d, dp, As, Asp = 0, n }) {
  const x = (b * h * h / 2 + n * As * d + n * Asp * dp) / (b * h + n * (As + Asp));
  return { x, I: b * h ** 3 / 12 + b * h * (h / 2 - x) ** 2 + n * Asp * (x - dp) ** 2 + n * As * (d - x) ** 2 };
}

/**
 * Freccia di una campata. fel: freccia elastica [mm] calcolata con Ecm e l'inerzia della sola sezione di calcestruzzo b h³/12;
 * M: momento massimo in campata nella stessa combinazione; Mrara: momento caratteristico, che decide se la trave si è già fessurata.
 * β = 1 per carichi brevi, 0,5 per carichi di lunga durata. φ ed εcs: se mancano, dalla norma (umidità 55 %, carico a 30 giorni).
 * c1 = 1/8 è il coefficiente del ritiro per la trave appoggiata: per le travi continue è a favore di sicurezza.
 */
export function frecciaCA({ b, h, d, dp = 40, As, Asp = 0, L, fel, M, Mrara = M, cls = "C25/30", acc = "B450C", beta = 0.5, phi, ecs, umidita = 55, t0 = 30, Ec, Mcr, limite = 250 }) {
  const cl = calcestruzzo(cls), Es = acciaio(acc).Es, Ecm = Ec ?? cl.Ecm, h0 = b * h / (b + h);
  const rit = ecs == null ? ritiro({ fck: cl.fck, h0, umidita }) : null, e = ecs ?? rit.ecs, fi = phi ?? viscosita({ h0, t0, umidita });
  const Eeff = Ecm / (1 + fi), n = Es / Eeff, mcr = Mcr ?? cl.fctm * b * h * h / 6 / 1e6;
  const s1 = sezioneIntera({ b, h, d, dp, As, Asp, n }), s2 = sezioneFessurata({ b, h, d, dp, As, Asp, n, M }), Ig = b * h ** 3 / 12;
  const f1 = fel * Ecm * Ig / (Eeff * s1.I), f2 = f1 * s1.I / s2.In, fessurata = Math.max(M, Mrara) > mcr;
  const zeta = fessurata && M > 0 ? Math.max(0, 1 - beta * (mcr / M) ** 2) : 0, fc = f1 * (1 - zeta) + f2 * zeta;
  // curvatura da ritiro n εcs S/I, con S momento statico delle armature: nella sezione fessurata S n = b x²/2
  const S = fessurata ? b * s2.x ** 2 / 2 : n * (As * (d - s1.x) - Asp * (s1.x - dp)), I = fessurata ? s2.In : s1.I, Lmm = L * 1000;
  const fsh = Math.max(0, e * S * Lmm ** 2 / (8 * I)), tot = fc + fsh, lim = Lmm / limite;
  return {
    phi: fi, ecs: e, Eeff, n, x1: s1.x, I1: s1.I, x2: s2.x, I2: s2.In, Mcr: mcr, f1, f2, zeta, fc, fsh, tot, lim, fessurata, sfruttamento: tot / lim,
    passi: [
      passo("Viscosità", `${phi == null ? `h0 = 2 Ac/u = ${f(h0, 0)} mm, umidità ${umidita} %, carico a ${t0} giorni: ` : ""}φ = ${f(fi)}; Ec,eff = Ecm/(1 + φ) = ${f(Ecm, 0)}/${f(1 + fi)} = ${f(Eeff, 0)} N/mm²; n = Es/Ec,eff = ${f(n, 1)}`, `NTC 2018 Tab. 11.2.VI-VII; ${LIBRO}, (3.91)`),
      passo("Sezione intera (stadio 1)", `x1 = ${f(s1.x, 1)} mm, I1 = ${f(s1.I / 1e6, 0)}·10⁶ mm⁴ → f1 = fel · Ecm Ig/(Ec,eff I1) = ${f(fel)} × ${f(Ecm * Ig / (Eeff * s1.I), 3)} = ${f(f1)} mm`, `${LIBRO}, pag. 113`),
      passo("Sezione fessurata (stadio 2)", `x2 = ${f(s2.x, 1)} mm, I2 = ${f(s2.In / 1e6, 0)}·10⁶ mm⁴ → f2 = f1 I1/I2 = ${f(f2)} mm`, `${LIBRO}, (3.18)-(3.19)`),
      passo("Fra i due stadi", fessurata ? `Mcr = ${f(mcr)} kNm, M = ${f(M)} kNm${Mrara > M ? ` (${f(Mrara)} nella combinazione caratteristica)` : ""}: ζ = 1 − β (Mcr/M)² = 1 − ${f(beta)} × ${f((mcr / M) ** 2, 3)} ${zeta ? "=" : "< 0, si prende"} ${f(zeta, 3)}` : `Mcr = ${f(mcr)} kNm ≥ ${f(Math.max(M, Mrara))} kNm: la trave non si fessura, ζ = 0`, `${LIBRO}, (3.81)-(3.82)`),
      passo("Freccia dei carichi", `f = f1 (1 − ζ) + f2 ζ = ${f(f1)} × ${f(1 - zeta, 3)} + ${f(f2)} × ${f(zeta, 3)} = ${f(fc)} mm`, `${LIBRO}, (3.81)`),
      passo("Ritiro", `${rit ? `εcs = kh εc0 + εca = ${f(rit.kh, 3)} × ${f(rit.ec0 * 1000, 3)} + ${f(rit.eca * 1000, 4)} = ${f(e * 1000, 3)} ‰` : `εcs = ${f(e * 1000, 3)} ‰`}; fsh = εcs S L²/(8 I) = ${f(fsh)} mm (coefficiente 1/8 della trave appoggiata)`, `NTC 2018 [11.2.6]-[11.2.10], Tab. 11.2.Va-Vb; ${LIBRO}, (3.89)`),
      passo("Freccia a tempo infinito", `f∞ = ${f(fc)} + ${f(fsh)} = ${f(tot)} mm ${tot <= lim ? "≤" : ">"} L/${limite} = ${f(lim)} mm`, `${LIBRO}, pag. 101 (la norma, §4.1.2.2.2, rimanda a documenti di comprovata validità)`),
    ],
  };
}
