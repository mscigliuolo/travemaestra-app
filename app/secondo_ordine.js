// Effetti del secondo ordine nei pilastri snelli in c.a., NTC 2018 §4.1.2.3.9.2-§4.1.2.3.9.3, con i passi.
// Analisi elastica pseudolineare: rigidezza EI = 0,3 Ecd Ic/(1 + 0,5 φ) [4.1.44], Ecd = Ecm/1,2; viscosità φ(∞, t0) dalle
// Tab. 11.2.VI e 11.2.VII (lette sulla pagina della Gazzetta), con interpolazione lineare ammessa dalla norma.
// Amplificazione del momento del primo ordine M = M1/(1 − NEd/NB), NB = π² EI/l0²: E. Cosenza, G. Manfredi, M. Pecce,
// «Strutture in cemento armato. Basi della progettazione», §8.5.2, pagg. 291-292, formula (8.41b), che il libro indica
// come l'approccio pseudolineare delle NTC con π²/c0 ≈ 1. Difetto di rettilineità 1/300 dell'altezza (§4.1.2.3.9.3).
import { calcestruzzo } from "./materiali.js";

const NTC = "NTC 2018";
const f = (v, d = 2) => Number(v).toLocaleString("it-IT", { maximumFractionDigits: d });
const passo = (cosa, formula, fonte = "") => ({ cosa, formula, fonte });

const H0 = [75, 150, 300, 600], T0 = [3, 7, 15, 30, 60];
/** Tab. 11.2.VI (umidità circa 75 %) e 11.2.VII (circa 55 %): righe t0 = 3, 7, 15, 30, ≥ 60 giorni; colonne h0 ≤ 75, 150, 300, ≥ 600 mm. */
export const VISCOSITA = {
  75: [[3.5, 3.2, 3.0, 2.8], [2.9, 2.7, 2.5, 2.3], [2.6, 2.4, 2.2, 2.1], [2.3, 2.1, 1.9, 1.8], [2.0, 1.8, 1.7, 1.6]],
  55: [[4.5, 4.0, 3.6, 3.3], [3.7, 3.3, 3.0, 2.8], [3.3, 3.0, 2.7, 2.5], [2.9, 2.6, 2.3, 2.2], [2.5, 2.3, 2.1, 1.9]],
};
const tra = (xs, x) => {
  const v = Math.min(Math.max(x, xs[0]), xs.at(-1));
  let i = 0; while (i < xs.length - 2 && v > xs[i + 1]) i++;
  return [i, (v - xs[i]) / (xs[i + 1] - xs[i])];
};
/** φ(∞, t0) con interpolazione lineare in h0 [mm] e t0 [giorni]; fuori tabella si prende il bordo. umidita: 75 o 55. */
export function viscosita({ h0, t0 = 30, umidita = 55 }) {
  const t = VISCOSITA[umidita] ?? (() => { throw new Error(`Umidità ${umidita} %: la norma dà le tabelle per 75 % e 55 %.`); })();
  const [i, a] = tra(T0, t0), [j, b] = tra(H0, h0);
  const riga = (r) => r[j] + (r[j + 1] - r[j]) * b;
  return riga(t[i]) + (riga(t[i + 1]) - riga(t[i])) * a;
}

/**
 * Momento del secondo ordine di un pilastro in una direzione. b: larghezza, h: altezza della sezione nella direzione della
 * flessione [mm]; NEd [kN] di compressione; M1 [kNm] momento del primo ordine già con l'eccentricità minima; l0, altezza [m].
 */
export function secondoOrdine({ b, h, NEd, M1, l0, altezza = l0, cls = "C25/30", phi }) {
  const cl = calcestruzzo(cls), Ecd = cl.Ecm / 1.2, Ic = b * h ** 3 / 12;
  const EI = 0.3 * Ecd * Ic / (1 + 0.5 * phi);                    // N mm²
  const NB = Math.PI ** 2 * EI / (l0 * 1000) ** 2 / 1000;          // kN
  const Mi = NEd * altezza * 1000 / 300 / 1000, Mp = Math.abs(M1) + Mi;
  const instabile = NEd >= NB, M = instabile ? Infinity : Mp / (1 - NEd / NB);
  return {
    EI, NB, Mi, M1: Mp, M, instabile, amplificazione: instabile ? Infinity : 1 / (1 - NEd / NB),
    passi: [
      passo("Rigidezza flessionale", `Ecd = Ecm/1,2 = ${f(Ecd, 0)} N/mm²; Ic = b h³/12 = ${f(Ic / 1e6, 1)}·10⁶ mm⁴; EI = 0,3 Ecd Ic/(1 + 0,5 φ) = 0,3 × ${f(Ecd, 0)} × ${f(Ic / 1e6, 1)}·10⁶/(1 + 0,5 × ${f(phi)}) = ${f(EI / 1e9, 2)} kNm²`, `${NTC} [4.1.44], §4.1.2.3.9.3`),
      passo("Carico critico", `NB = π² EI/l0² = π² × ${f(EI / 1e9, 2)}/${f(l0)}² = ${f(NB, 1)} kN`, "Cosenza, Manfredi, Pecce, §8.5.2"),
      passo("Difetto di rettilineità", `e = altezza/300 = ${f(altezza * 1000 / 300, 1)} mm → ΔM = NEd e = ${f(Mi, 2)} kNm; M1 = ${f(Math.abs(M1), 2)} + ${f(Mi, 2)} = ${f(Mp, 2)} kNm (aggiunto sempre, a favore di sicurezza)`, `${NTC} §4.1.2.3.9.3`),
      instabile
        ? passo("Amplificazione", `NEd = ${f(NEd, 1)} ≥ NB = ${f(NB, 1)} kN: il pilastro è instabile, va irrigidito`, "Cosenza, Manfredi, Pecce, (8.41b)")
        : passo("Amplificazione", `M = M1/(1 − NEd/NB) = ${f(Mp, 2)}/(1 − ${f(NEd, 1)}/${f(NB, 1)}) = ${f(M, 2)} kNm (× ${f(1 / (1 - NEd / NB), 3)})`, "Cosenza, Manfredi, Pecce, (8.41b)"),
    ],
  };
}
