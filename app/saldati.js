// Profili a I e H composti per saldatura, su misura: anima e due ali uguali. Unità: mm, mm², mm⁴, mm³. Funzioni pure, provate in strumenti/prova_saldati.ts.
// I cordoni di saldatura non contano né nell'area né nelle larghezze c delle parti compresse: a favore di sicurezza.
const f = (v, d = 2) => Number(v).toLocaleString("it-IT", { maximumFractionDigits: d, useGrouping: false });

/**
 * Riconosce «IS 600x250x8x15»: altezza totale h, larghezza delle ali b, spessore dell'anima tw e delle ali tf, in mm. Restituisce null se non è un
 * profilo saldato o se le misure non formano una sezione a I. Spessori fino a 80 mm (Tab. 4.2.I).
 */
export function nomeSaldato(testo) {
  const n = "(\\d+(?:[.,]\\d+)?)", m = String(testo ?? "").trim().match(new RegExp(`^IS\\s*${[n, n, n, n].join("\\s*[x×*]\\s*")}$`, "i"));
  if (!m) return null;
  const [h, b, tw, tf] = m.slice(1).map((x) => Number(x.replace(",", ".")));
  if (!(tw > 0 && tf > 0 && b > tw && h > 2 * tf && tw <= 80 && tf <= 80)) return null;
  return { tipo: "I", saldato: true, h, b, tw, tf, r: 0, nome: `IS ${f(h)}x${f(b)}x${f(tw)}x${f(tf)}` };
}

/** Proprietà della sezione, somma di tre rettangoli. Avz = hw tw (Bernuzzi, pag. 214, con η = 1). */
export function proprietaSaldato({ h, b, tw, tf }) {
  const hw = h - 2 * tf, A = 2 * b * tf + hw * tw;
  const Iy = (b * h ** 3 - (b - tw) * hw ** 3) / 12, Iz = (2 * tf * b ** 3 + hw * tw ** 3) / 12;
  return {
    A, Iy, Iz, Wely: Iy / (h / 2), Welz: Iz / (b / 2), Wply: b * tf * (h - tf) + tw * hw * hw / 4, Wplz: tf * b * b / 2 + hw * tw * tw / 4,
    Avz: hw * tw, iy: Math.sqrt(Iy / A), iz: Math.sqrt(Iz / A), tmax: Math.max(tw, tf),
  };
}

/** Curve d'instabilità delle sezioni a I saldate: aste compresse Tab. 4.2.VIII (S235-S420), travi inflesse Tab. 4.2.IX(b). */
export const curvaSaldato = (tf, asse) => (tf <= 40 ? { y: "b", z: "c" } : { y: "c", z: "d" })[asse];
export const curvaSaldatoLT = (h, b) => (h / b <= 2 ? "c" : "d");

/**
 * Instabilità per taglio di un'anima senza irrigidimenti intermedi, con irrigidimenti trasversali solo agli appoggi (montanti non rigidi).
 * Serve se hw/tw > 72 ε/η, [4.2.27]; la norma rimanda a regole di comprovata validità. τcr = kτ σE con kτ = 5,34 (Bernuzzi, (8.31a), a → ∞) e
 * σE = π² E tw²/(12 (1 − ν²) hw²) (Amadio, Costruzioni in acciaio I, (3.1)); λw = √((fyk/√3)/τcr); χw = 1 se λw ≤ 0,83, altrimenti 0,83/λw
 * (EN 1993-1-5 §5.3, Tab. 5.1; commentario JRC-ECCS EUR 22898 EN, §10.2). Contributo delle ali trascurato, η = 1: a favore di sicurezza.
 */
export function animaTaglio({ hw, tw, fyk, E = 210000, nu = 0.3, kt = 5.34 }) {
  const eps = Math.sqrt(235 / fyk), sE = Math.PI ** 2 * E * tw * tw / (12 * (1 - nu * nu) * hw * hw), tcr = kt * sE;
  const lam = Math.sqrt(fyk / Math.sqrt(3) / tcr), snella = hw / tw > 72 * eps;
  return { snella, limite: 72 * eps, sE, tcr, lam, chi: !snella || lam <= 0.83 ? 1 : 0.83 / lam };
}
