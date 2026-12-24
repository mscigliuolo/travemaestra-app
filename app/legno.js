// Legno strutturale secondo le NTC 2018 §4.4. Coefficienti dalle Tab. 4.4.III, 4.4.IV e 4.4.V.
// I valori caratteristici delle classi vengono dalle norme di prodotto (UNI EN 338, UNI EN 14080): sono segnati da verificare.

/** γM, Tab. 4.4.III: colonna A (normale) e B (produzione controllata, CV ≤ 15%). */
export const GAMMA_M = {
  massiccio: { A: 1.50, B: 1.45, nome: "Legno massiccio" },
  lamellare: { A: 1.45, B: 1.35, nome: "Legno lamellare incollato" },
  xlam: { A: 1.45, B: 1.35, nome: "Pannelli di tavole incollate a strati incrociati (X-LAM)" },
  lvl: { A: 1.40, B: 1.30, nome: "LVL, compensato, OSB" },
  unioni: { A: 1.50, B: 1.40, nome: "Unioni" },
};
export const DURATE = ["permanente", "lunga", "media", "breve", "istantanea"];

/** kmod, Tab. 4.4.IV, per legno massiccio, lamellare e LVL (per X-LAM solo classi 1 e 2, nota (*)). */
const KMOD = { 1: [0.60, 0.70, 0.80, 0.90, 1.10], 2: [0.60, 0.70, 0.80, 0.90, 1.10], 3: [0.50, 0.55, 0.65, 0.70, 0.90] };
export function kmod(servizio, durata, materiale = "massiccio") {
  if (materiale === "xlam" && servizio === 3) throw new Error("Per l'X-LAM la Tab. 4.4.IV vale solo nelle classi di servizio 1 e 2.");
  const r = KMOD[servizio], i = DURATE.indexOf(durata);
  if (!r || i < 0) throw new Error("Classe di servizio 1, 2 o 3 e durata fra: " + DURATE.join(", "));
  return r[i];
}
/** kdef, Tab. 4.4.V, per legno massiccio, lamellare e LVL. */
export const kdef = (servizio) => ({ 1: 0.60, 2: 0.80, 3: 2.00 })[servizio];

/** Valore di progetto [4.4.1]: Xd = kmod Xk / γM. */
export const progetto = (Xk, km, gM) => km * Xk / gM;

/** Classi di resistenza [N/mm²; ρ in kg/m³]. Fonte: UNI EN 338:2016 e UNI EN 14080:2013, da verificare sul testo. */
export const CLASSI_LEGNO = [
  { nome: "C16", tipo: "massiccio", fm: 16, ft0: 8.5, fc0: 17, fv: 3.2, E0: 8000, E05: 5400, G: 500, rk: 310 },
  { nome: "C20", tipo: "massiccio", fm: 20, ft0: 11.5, fc0: 19, fv: 3.6, E0: 9500, E05: 6400, G: 590, rk: 330 },
  { nome: "C24", tipo: "massiccio", fm: 24, ft0: 14.5, fc0: 21, fv: 4.0, E0: 11000, E05: 7400, G: 690, rk: 350 },
  { nome: "C30", tipo: "massiccio", fm: 30, ft0: 19, fc0: 24, fv: 4.0, E0: 12000, E05: 8000, G: 750, rk: 380 },
  { nome: "D30", tipo: "massiccio", fm: 30, ft0: 18, fc0: 24, fv: 3.9, E0: 11000, E05: 9200, G: 690, rk: 530 },
  { nome: "GL24h", tipo: "lamellare", fm: 24, ft0: 19.2, fc0: 24, fv: 3.5, E0: 11500, E05: 9600, G: 650, rk: 385 },
  { nome: "GL28h", tipo: "lamellare", fm: 28, ft0: 22.3, fc0: 28, fv: 3.5, E0: 12600, E05: 10500, G: 650, rk: 425 },
  { nome: "GL32h", tipo: "lamellare", fm: 32, ft0: 25.6, fc0: 32, fv: 3.5, E0: 14200, E05: 11800, G: 650, rk: 440 },
  { nome: "GL24c", tipo: "lamellare", fm: 24, ft0: 17, fc0: 21.5, fv: 3.5, E0: 11000, E05: 9100, G: 650, rk: 365 },
];

/**
 * Trave appoggiata rettangolare con carico uniforme: flessione, taglio e frecce, passo per passo.
 * b, h in mm; L in m; carichi in kN/m (gk permanente, qk variabile); servizio 1-3; durata del variabile.
 * Le frecce finali usano w_fin = w_ist (1 + kdef) per il permanente e w_ist (1 + ψ2 kdef) per il variabile (EN 1995-1-1 §2.3.2.2).
 */
export function travelegno({ classe, b, h, L, gk, qk, servizio = 1, durata = "media", psi2 = 0.3, colonna = "A", gG = 1.3, gQ = 1.5 }) {
  const c = CLASSI_LEGNO.find((x) => x.nome === classe);
  if (!c) throw new Error("Classe sconosciuta: " + classe);
  if (!(b > 0 && h > 0 && L > 0)) throw new Error("b, h e L devono essere positivi.");
  const gM = GAMMA_M[c.tipo][colonna], km = kmod(servizio, durata, c.tipo), kd = kdef(servizio);
  const qd = gG * gk + gQ * qk;                         // combinazione fondamentale (NTC §2.5.3), G1 senza distinzione da G2
  const Md = qd * L * L / 8, Vd = qd * L / 2;           // kNm, kN
  const W = b * h * h / 6, A = b * h, J = b * h ** 3 / 12; // mm³, mm², mm⁴
  const sm = Md * 1e6 / W, tau = 1.5 * Vd * 1e3 / A;
  const fmd = progetto(c.fm, km, gM), fvd = progetto(c.fv, km, gM);
  const EJ = c.E0 * J * 1e-9;                           // kNm² (N/mm² · mm⁴ → kN·m²)
  const freccia = (q) => 5 * q * L ** 4 / (384 * EJ) * 1000; // mm
  const wG = freccia(gk), wQ = freccia(qk), wFin = wG * (1 + kd) + wQ * (1 + psi2 * kd);
  return {
    classe: c, gM, kmod: km, kdef: kd, qd, Md, Vd, W, A, J, sm, tau, fmd, fvd,
    flessione: sm / fmd, taglio: tau / fvd,
    wQ, wFin, limiteQ: L * 1000 / 300, limiteFin: L * 1000 / 200,
  };
}
