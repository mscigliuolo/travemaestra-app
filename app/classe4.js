// Sezioni di classe 4 inflesse: larghezze efficaci e modulo efficace Weff, NTC 2018 §4.2.3.1 e [4.2.14], che rimandano alla UNI EN 1993-1-5.
// Procedimento e formule da C. Bernuzzi, «Progetto e verifica delle strutture in acciaio», 2ª ed., §12.4 (pagg. 309-314), (12.21)-(12.24) e
// Tab. 12.4a-b; esempio di confronto: applicazione A12.3 (pagg. 321-325). Unità: mm. Funzioni pure, provate in strumenti/prova_classe4.ts.

/** Coefficiente di imbozzamento kσ di una parte interna (Tab. 12.4a); ψ = σ2/σ1, con σ1 la compressione massima. */
export function kInterna(psi) {
  if (psi >= 0) return 8.2 / (1.05 + psi);
  if (psi > -1) return 7.81 - 6.29 * psi + 9.78 * psi * psi;
  return 5.98 * (1 - psi) ** 2;                                                       // 23,9 per ψ = −1
}
/** Snellezza relativa (12.21): λp = (b/t)/(28,4 ε √kσ). */
export const snellezzaPiatto = (bt, eps, k) => bt / (28.4 * eps * Math.sqrt(k));
/** ρ di una parte con un bordo libero (12.24). */
export const rhoSporgente = (lp) => (lp <= 0.748 ? 1 : Math.min(1, (lp - 0.188) / (lp * lp)));
/**
 * Parte con un bordo libero (Tab. 12.4b), larga c e spessa t, con tensioni sa alla radice e sb alla punta (compressione positiva).
 * Restituisce la parte inattiva [da, a] misurata dalla radice. Compressione massima alla punta: inattiva la punta; massima alla radice:
 * inattivo il tratto compresso oltre beff. Per ψ < −3 (fuori tabella) si tiene kσ di ψ = −3, a favore di sicurezza.
 */
export function parteSporgente({ c, t, eps, sa, sb }) {
  if (Math.max(sa, sb) <= 0) return { psi: null, k: null, lp: 0, rho: 1, da: c, a: c };
  const punta = sb >= sa, psi = punta ? sa / sb : sb / sa, q = Math.max(-3, psi);
  const k = punta ? 0.57 - 0.21 * q + 0.07 * q * q : psi >= 0 ? 0.578 / (psi + 0.34) : psi > -1 ? 1.7 - 5 * psi + 17.1 * psi * psi : 23.8;
  const lp = snellezzaPiatto(c / t, eps, k), rho = rhoSporgente(lp), bc = c / (1 - Math.min(0, psi));
  return { psi, k, lp, rho, punta, da: punta ? c - (1 - rho) * bc : rho * bc, a: punta ? c : bc };
}
/** ρ di una parte interna (12.23). */
export const rhoInterna = (lp, psi) => (lp <= 0.673 ? 1 : Math.min(1, (lp - 0.055 * (3 + psi)) / (lp * lp)));

/**
 * Sezione efficace inflessa attorno a un asse di simmetria. La sezione lorda ha area A, momento d'inerzia I e altezza h; le due «anime» sono date
 * insieme: altezza c (centrata), spessore di una t, numero n. ala: larghezza cb e spessore t del lato compresso, a distanza y dal baricentro lordo.
 * Se le ali sono sporgenti (profili a I) si danno anche ala.lp e ala.rho, già calcolati con la Tab. 12.4b.
 * Dalla sezione lorda si tolgono la parte inattiva dell'ala compressa (ψ = 1, kσ = 4) e quella delle anime, fra be1 = 0,4 beff (dal bordo compresso)
 * e be2 = 0,6 beff (dall'asse neutro); la posizione dell'asse neutro cambia e si ripete fino a ψ costante.
 */
export function sezioneEfficaceInflessa({ A, I, h, anime, ala, eps }) {
  const la = ala.lp ?? snellezzaPiatto(ala.cb / ala.t, eps, 4), ra = ala.rho ?? rhoInterna(la, 1), Aala = (1 - ra) * ala.cb * ala.t;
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
