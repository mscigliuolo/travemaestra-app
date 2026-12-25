// Sezioni di classe 4 inflesse: larghezze efficaci e modulo efficace Weff, NTC 2018 §4.2.3.1 e [4.2.14], che rimandano alla UNI EN 1993-1-5.
// Procedimento e formule da C. Bernuzzi, «Progetto e verifica delle strutture in acciaio», 2ª ed., §12.4 (pagg. 309-314), (12.21)-(12.24) e
// Tab. 12.4; esempio di confronto: applicazione A12.3 (pagg. 321-325). Unità: mm. Funzioni pure, provate in strumenti/prova_classe4.ts.

/** Coefficiente di imbozzamento kσ di una parte interna (Tab. 12.4a); ψ = σ2/σ1, con σ1 la compressione massima. */
export function kInterna(psi) {
  if (psi >= 0) return 8.2 / (1.05 + psi);
  if (psi > -1) return 7.81 - 6.29 * psi + 9.78 * psi * psi;
  return 5.98 * (1 - psi) ** 2;                                                       // 23,9 per ψ = −1
}
/** Snellezza relativa (12.21): λp = (b/t)/(28,4 ε √kσ). */
export const snellezzaPiatto = (bt, eps, k) => bt / (28.4 * eps * Math.sqrt(k));
/** ρ di una parte interna (12.23). */
export const rhoInterna = (lp, psi) => (lp <= 0.673 ? 1 : Math.min(1, (lp - 0.055 * (3 + psi)) / (lp * lp)));

/**
 * Sezione efficace inflessa attorno a un asse di simmetria. La sezione lorda ha area A, momento d'inerzia I e altezza h; le due «anime» sono date
 * insieme: altezza c (centrata), spessore di una t, numero n. ala: larghezza cb e spessore t del lato compresso, a distanza y dal baricentro lordo.
 * Dalla sezione lorda si tolgono la parte inattiva dell'ala compressa (ψ = 1, kσ = 4) e quella delle anime, fra be1 = 0,4 beff (dal bordo compresso)
 * e be2 = 0,6 beff (dall'asse neutro); la posizione dell'asse neutro cambia e si ripete fino a ψ costante.
 */
export function sezioneEfficaceInflessa({ A, I, h, anime, ala, eps }) {
  const la = snellezzaPiatto(ala.cb / ala.t, eps, 4), ra = rhoInterna(la, 1), Aala = (1 - ra) * ala.cb * ala.t;
  const { c, t, n } = anime, iterazioni = [];
  let psi = -1, r;
  for (let i = 0; i < 100; i++) {
    const k = kInterna(psi), lp = snellezzaPiatto(c / t, eps, k), rho = rhoInterna(lp, psi);
    const bc = c / (1 - Math.min(0, psi)), beff = rho * bc, buco = bc - beff;          // zona compressa, parte efficace, parte inattiva
    const yb = c / 2 - 0.4 * beff - buco / 2, Ab = n * t * buco;                       // baricentro (dal centro lordo, verso il lembo compresso) e area tolta
    const Aeff = A - Aala - Ab, yG = -(Aala * ala.y + Ab * yb) / Aeff;                 // yG < 0: l'asse neutro scende verso il lembo teso
    const Ieff = I - Aala * (ala.t ** 2 / 12 + ala.y ** 2) - Ab * (buco * buco / 12 + yb * yb) - Aeff * yG * yG;
    const Wc = Ieff / (h / 2 - yG), Wt = Ieff / (h / 2 + yG);
    r = { Aeff, Ieff, yG, Wc, Wt, Weff: Math.min(Wc, Wt), psi, k, lamAnima: lp, rhoAnima: rho, beff, be1: 0.4 * beff, be2: 0.6 * beff, buco, lamAla: la, rhoAla: ra };
    iterazioni.push(r);
    const nuovo = -(c / 2 + yG) / (c / 2 - yG);
    if (Math.abs(nuovo - psi) < 1e-7) break;
    psi = nuovo;
  }
  return { ...r, iterazioni };
}
