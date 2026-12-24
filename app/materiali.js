// Materiali per il cemento armato. Formule e valori dalle NTC 2018 (D.M. 17/01/2018), con il paragrafo accanto.
// I valori di altre norme sono raccolti per il confronto e segnati "da verificare" finché non sono ricontrollati sul testo.

const NTC = "NTC 2018";

/** Classi di resistenza del calcestruzzo: Tab. 4.1.I e §4.1 (C28/35 e C32/40 «già in uso»). */
export const CLASSI_CLS = ["C8/10", "C12/15", "C16/20", "C20/25", "C25/30", "C28/35", "C30/37", "C32/40", "C35/45", "C40/50",
  "C45/55", "C50/60", "C55/67", "C60/75", "C70/85", "C80/95", "C90/105"];

/** Proprietà di una classe di calcestruzzo, in N/mm² e in ‰. gc = 1,5 salvo i casi del §4.1.2.1.1.1. */
export function calcestruzzo(classe, { gc = 1.5, acc = 0.85 } = {}) {
  const m = /^C(\d+)\/(\d+)$/.exec(classe);
  if (!m) throw new Error(`Classe sconosciuta: ${classe}. Scrivi per esempio C25/30.`);
  const fck = +m[1], Rck = +m[2];
  const fcm = fck + 8;                                                        // [11.2.2]
  const fctm = fck <= 50 ? 0.30 * fck ** (2 / 3) : 2.12 * Math.log(1 + fcm / 10); // [11.2.3a] e [11.2.3b]
  const fctk = 0.7 * fctm;                                                    // §11.2.10.2, frattile 5%
  const Ecm = 22000 * (fcm / 10) ** 0.3;                                      // [11.2.5]
  const alto = fck > 50;                                                       // §4.1.2.1.2.1
  const ecu = alto ? 2.6 + 35 * ((90 - fck) / 100) ** 4 : 3.5;
  const ec2 = alto ? 2.0 + 0.085 * (fck - 50) ** 0.53 : 2.0;
  const ec3 = alto ? 1.75 + 0.55 * (fck - 50) / 40 : 1.75;
  return {
    classe, fck, Rck, fcm, fctm, fctk, fctk95: 1.3 * fctm, fcfm: 1.2 * fctm, Ecm,
    fcd: acc * fck / gc, fctd: fctk / gc, ec2, ecu: Math.min(ecu, 3.5), ec3, ec4: alto ? 0.2 * Math.min(ecu, 3.5) : 0.7,
    fonti: { fcm: `${NTC} [11.2.2]`, fctm: `${NTC} [11.2.3]`, Ecm: `${NTC} [11.2.5]`, fcd: `${NTC} [4.1.3]`, fctd: `${NTC} [4.1.4]`, deformazioni: `${NTC} §4.1.2.1.2.1` },
    avvisi: [
      ...(fck > 70 ? ["Oltre C70/85 la norma rinvia al caso C) del §11.1: serve un'autorizzazione."] : []),
      ...(fck > 45 ? ["Oltre C45/55 le grandezze vanno accertate prima dei lavori (§4.1)."] : []),
      ...(["C28/35", "C32/40"].includes(classe) ? ["Classe «già in uso» ammessa oltre la Tab. 4.1.I."] : []),
    ],
  };
}

/** Acciai da armatura. NTC: §11.3.2.1 (B450C) e §11.3.2.2 (B450A). gs = 1,15 (§4.1.2.1.1.3). */
export const ACCIAI = [
  { nome: "B450C", norma: NTC, paragrafo: "§11.3.2.1, Tab. 11.3.Ia-b", fyk: 450, ftk: 540, k: "1,15 ≤ (ft/fy)k < 1,35", Agt: 7.5, verificato: true, uso: "Tutte le strutture; obbligatorio in zona sismica (§7.4.2.2)" },
  { nome: "B450A", norma: NTC, paragrafo: "§11.3.2.2, Tab. 11.3.Ic", fyk: 450, ftk: 540, k: "(ft/fy)k ≥ 1,05", Agt: 2.5, verificato: true, uso: "Reti e tralicci, diametri da 5 a 10 mm" },
  { nome: "B500A", norma: "EN 1992-1-1 / EN 10080", paragrafo: "Appendice C", fyk: 500, ftk: 525, k: "≥ 1,05", Agt: 2.5, verificato: false },
  { nome: "B500B", norma: "EN 1992-1-1 / EN 10080", paragrafo: "Appendice C", fyk: 500, ftk: 540, k: "≥ 1,08", Agt: 5, verificato: false },
  { nome: "B500C", norma: "EN 1992-1-1 / EN 10080", paragrafo: "Appendice C", fyk: 500, ftk: 575, k: "1,15 ÷ 1,35", Agt: 7.5, verificato: false },
  { nome: "ASTM A615 Grade 40", norma: "ASTM A615 (USA)", fyk: 280, ftk: 420, verificato: false },
  { nome: "ASTM A615 Grade 60", norma: "ASTM A615 (USA)", fyk: 420, ftk: 620, verificato: false },
  { nome: "ASTM A615 Grade 80", norma: "ASTM A615 (USA)", fyk: 550, ftk: 690, verificato: false },
  { nome: "ASTM A615 Grade 100", norma: "ASTM A615 (USA)", fyk: 690, ftk: 790, verificato: false },
  { nome: "ASTM A706 Grade 60", norma: "ASTM A706 (USA, saldabile)", fyk: 420, ftk: 550, verificato: false },
  { nome: "ASTM A706 Grade 80", norma: "ASTM A706 (USA, saldabile)", fyk: 550, ftk: 690, verificato: false },
  { nome: "HPB300", norma: "GB 1499.1 (Cina)", fyk: 300, ftk: 420, verificato: false },
  { nome: "HRB400", norma: "GB 1499.2 (Cina)", fyk: 400, ftk: 540, verificato: false },
  { nome: "HRB500", norma: "GB 1499.2 (Cina)", fyk: 500, ftk: 630, verificato: false },
  { nome: "HRB600", norma: "GB 1499.2 (Cina)", fyk: 600, ftk: 730, verificato: false },
  { nome: "Fe 415", norma: "IS 1786 (India)", fyk: 415, ftk: 485, verificato: false },
  { nome: "Fe 500", norma: "IS 1786 (India)", fyk: 500, ftk: 545, verificato: false },
  { nome: "Fe 550", norma: "IS 1786 (India)", fyk: 550, ftk: 585, verificato: false },
  { nome: "SD295", norma: "JIS G 3112 (Giappone)", fyk: 295, ftk: 440, verificato: false },
  { nome: "SD345", norma: "JIS G 3112 (Giappone)", fyk: 345, ftk: 490, verificato: false },
  { nome: "SD390", norma: "JIS G 3112 (Giappone)", fyk: 390, ftk: 560, verificato: false },
  { nome: "SD490", norma: "JIS G 3112 (Giappone)", fyk: 490, ftk: 620, verificato: false },
  { nome: "D500N", norma: "AS/NZS 4671 (Australia, Nuova Zelanda)", fyk: 500, ftk: 540, verificato: false },
  { nome: "D250N", norma: "AS/NZS 4671 (Australia, Nuova Zelanda)", fyk: 250, ftk: 275, verificato: false },
];

/** Resistenza di progetto dell'acciaio [4.1.5] e deformazioni del §4.1.2.1.2.2. Es = 200 000 N/mm² (EN 1992-1-1 §3.2.7(4)). */
export function acciaio(nome, { gs = 1.15 } = {}) {
  const a = ACCIAI.find((x) => x.nome === nome);
  if (!a) throw new Error(`Acciaio sconosciuto: ${nome}`);
  const Es = 200000, fyd = a.fyk / gs;
  return { ...a, Es, fyd, eyd: fyd / Es * 1000, eud: a.Agt ? 0.9 * a.Agt * 10 : null };
}

/** Diametri commerciali delle barre [mm] e aree [mm²]. */
export const DIAMETRI = [6, 8, 10, 12, 14, 16, 18, 20, 22, 24, 25, 26, 28, 30, 32, 40];
export const areaBarra = (d) => Math.PI * d * d / 4;
