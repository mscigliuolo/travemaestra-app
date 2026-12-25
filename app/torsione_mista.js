// Torsione mista di profili aperti (I, H, UPN): parte uniforme Tt e parte per ingobbamento impedito Tw, NTC 2018 [4.2.29], bimomento B e tensioni
// σw = B ω/Iw, τw = Tw Sω/(Iw t), verifica elastica col criterio [4.2.4].
// Fonti: C. Bernuzzi, «Progetto e verifica delle strutture in acciaio», 2ª ed., §6.2-6.3 (pagg. 154-169); F.M. Mazzolani, «La torsione nei
// profilati e nelle travi metalliche», 1972, pagg. 16-18 (equazione e soluzioni) e 27-31 (esempi 1-3). Unità interne: N, mm. Provato in strumenti/prova_torsione.ts.
const NTC = "NTC 2018";
const f = (v, d = 2) => Number(v).toLocaleString("it-IT", { maximumFractionDigits: d });
const passo = (cosa, formula, fonte = "") => ({ cosa, formula, fonte });

/** Schemi: vincoli torsionali e carico. «ingobbamento libero» = appoggio torsionale; «incastro» = ingobbamento impedito. */
export const SCHEMI_TORSIONE = {
  mensola: "mensola incastrata, coppia all'estremo libero",
  "appoggi-centro": "estremi con ingobbamento libero, coppia in mezzeria",
  "appoggi-uniforme": "estremi con ingobbamento libero, coppia uniforme",
  "incastri-centro": "estremi con ingobbamento impedito, coppia in mezzeria",
  "incastri-uniforme": "estremi con ingobbamento impedito, coppia uniforme",
};
// rapporti di funzioni iperboliche senza numeri enormi (0 ≤ a ≤ b)
const shch = (a, b) => (Math.exp(a - b) - Math.exp(-a - b)) / (1 + Math.exp(-2 * b));
const chch = (a, b) => (Math.exp(a - b) + Math.exp(-a - b)) / (1 + Math.exp(-2 * b));
const shsh = (a, b) => (Math.exp(a - b) - Math.exp(-a - b)) / (1 - Math.exp(-2 * b));
const chsh = (a, b) => (Math.exp(a - b) + Math.exp(-a - b)) / (1 - Math.exp(-2 * b));

/**
 * Soluzione di G It φ' − E Iw φ''' = T(x). T0 [N·mm]: momento torcente interno massimo (all'incastro o all'appoggio); L [mm] luce.
 * Con B = −E Iw φ'' vale Tw = B', Tt = T − B' e G It Δφ = ∫T dx − ΔB. Le funzioni valgono fra x = 0 e ell (tutta la mensola, metà delle travi).
 */
export function ripartizioneTorsione(schema, { T0, L, It, Iw, E, G }) {
  if (!SCHEMI_TORSIONE[schema]) throw new Error(`Schema di torsione «${schema}» non previsto: ${Object.keys(SCHEMI_TORSIONE).join(", ")}.`);
  if (!(L > 0 && It > 0 && Iw > 0)) throw new Error("Torsione mista: servono luce, It e Iw positivi.");
  const l = Math.sqrt(G * It / (E * Iw)), ell = schema === "mensola" ? L : L / 2, m = T0 / ell, k = l * ell;
  const uniforme = schema.endsWith("uniforme"), T = uniforme ? (x) => m * (ell - x) : () => T0;
  const [B, Tw] = {
    mensola: [(x) => -T0 / l * shch(l * (L - x), l * L), (x) => T0 * chch(l * (L - x), l * L)],                                   // Bernuzzi (6.54)-(6.55)
    "appoggi-centro": [(x) => T0 / l * shch(l * x, k), (x) => T0 * chch(l * x, k)],                                                // Bernuzzi (6.58)-(6.60)
    "appoggi-uniforme": [(x) => m / l ** 2 * (1 - chch(l * (ell - x), k)), (x) => m / l * shch(l * (ell - x), k)],                 // Mazzolani, caso 1
    // per simmetria ogni metà fra incastro e mezzeria è fatta di due mensole lunghe L/4, col bimomento nullo nel quarto
    "incastri-centro": [(x) => { const u = ell / 2 - x; return -Math.sign(u) * T0 / l * shch(l * Math.abs(u), k / 2); }, (x) => T0 * chch(l * Math.abs(ell / 2 - x), k / 2)],
    "incastri-uniforme": [(x) => m / l ** 2 * (1 - k * chsh(l * (ell - x), k)), (x) => m * ell * shsh(l * (ell - x), k)],
  }[schema];
  const phiMax = ((uniforme ? m * ell * ell / 2 : T0 * ell) - (B(ell) - B(0))) / (G * It);
  return { lambda: l, k: l * L, ell, T, B, Tw, Tt: (x) => T(x) - Tw(x), phiMax };
}

/**
 * Punti da verificare: ω area settoriale [mm²], Sw suo momento statico [mm⁴], t spessore, S momento statico per il taglio V, z e y distanze [mm]
 * dal baricentro per Mz e My. Profilo a I: Bernuzzi (6.17b), (6.18b).
 */
export function puntiI(p) {
  const h0 = p.h - p.tf;
  return [
    { nome: "punta dell'ala", w: p.b * h0 / 4, Sw: 0, t: p.tf, S: 0, y: p.h / 2, z: p.b / 2 },
    { nome: "centro dell'ala", w: 0, Sw: p.b ** 2 * p.tf * h0 / 16, t: p.tf, S: (p.b - p.tw) / 2 * p.tf * h0 / 2, y: p.h / 2, z: 0 },
    { nome: "attacco dell'anima", w: 0, Sw: 0, t: p.tw, S: p.b * p.tf * h0 / 2, y: p.h / 2 - p.tf, z: 0 },
    { nome: "mezzo dell'anima", w: 0, Sw: 0, t: p.tw, S: p.Wply / 2, y: 0, z: 0 },
  ];
}
/** Sezione a C: Bernuzzi (6.29)-(6.30), con ali di spessore medio tf; e = distanza del centro di taglio dalla linea media dell'anima. */
export function puntiU(p) {
  const h0 = p.h - p.tf, c = p.b - p.tw / 2, e = p.e0, wA = h0 / 2 * (c - e), wB = e * h0 / 2, SB = p.tf * h0 / 2 * c * (c / 2 - e);
  return [
    { nome: "punta dell'ala", w: wA, Sw: 0, t: p.tf, S: 0, y: p.h / 2, z: p.b - p.ys },
    { nome: "punto dell'ala con ω = 0", w: 0, Sw: p.tf * h0 / 4 * (c - e) ** 2, t: p.tf, S: p.tf * (c - e) * h0 / 2, y: p.h / 2, z: Math.abs(p.tw / 2 + e - p.ys) },
    { nome: "spigolo fra ala e anima", w: wB, Sw: Math.abs(SB), t: Math.min(p.tw, p.tf), S: p.tf * c * h0 / 2, y: p.h / 2, z: p.ys },
    { nome: "mezzo dell'anima", w: 0, Sw: Math.abs(SB - p.tw * e * h0 ** 2 / 8), t: p.tw, S: p.Wply / 2, y: 0, z: p.ys },
  ];
}

/**
 * Verifica elastica a torsione mista con N [kN], My, Mz [kNm], V [kN]. Tt [kNm] è il momento torcente interno massimo, Lt [m] la luce torsionale.
 * N, M e V massimi si prendono in tutte le sezioni e tutti i contributi si sommano col segno peggiore: a favore di sicurezza.
 */
export function torsioneMista({ p, punti, A = p.A, fyk, gM0, E, G, schema, Tt, Lt, N = 0, My = 0, Mz = 0, V = 0 }) {
  const T0 = Math.abs(Tt) * 1e6, r = ripartizioneTorsione(schema, { T0, L: Lt * 1000, It: p.It, Iw: p.Iw, E, G }), fd = fyk / gM0, n = 100;
  let peggio = null, Bmax = 0, Ttmax = 0, Twmax = 0;
  for (let i = 0; i <= n; i++) {
    const x = r.ell * i / n, B = Math.abs(r.B(x)), Tw = Math.abs(r.Tw(x)), T1 = Math.abs(r.Tt(x));
    Bmax = Math.max(Bmax, B); Ttmax = Math.max(Ttmax, T1); Twmax = Math.max(Twmax, Tw);
    for (const q of punti) {
      const s0 = Math.abs(N) * 1000 / A + Math.abs(My) * 1e6 * q.y / p.Iy + Math.abs(Mz) * 1e6 * q.z / p.Iz, sw = B * q.w / p.Iw;
      const tV = Math.abs(V) * 1000 * q.S / (p.Iy * q.t), tt = T1 * q.t / p.It, tw = Tw * q.Sw / (p.Iw * q.t), s = s0 + sw, t = tV + tt + tw, id = Math.sqrt(s * s + 3 * t * t);
      if (!peggio || id > peggio.id) peggio = { punto: q.nome, x, B, Tw, Tt: T1, s0, sw, tV, tt, tw, s, t, id };
    }
  }
  const w = peggio, u = w.id / fd, tipo = r.k < 0.5 ? "solo ingobbamento" : r.k < 2 ? "prevale l'ingobbamento" : r.k <= 5 ? "torsione mista" : r.k <= 20 ? "prevale la torsione uniforme" : "solo torsione uniforme";
  return {
    ...w, k: r.k, lambda: r.lambda, Bmax, Ttmax: Ttmax / 1e6, Twmax: Twmax / 1e6, phiMax: r.phiMax, sfruttamento: u,
    passi: [
      passo("Schema di torsione", `${SCHEMI_TORSIONE[schema]}; TEd = ${f(Math.abs(Tt), 3)} kNm (momento interno massimo), L = ${f(Lt)} m; λT = √(G It/(E Iw)) = ${f(r.lambda * 1000, 3)} 1/m, λT L = ${f(r.k)}: ${tipo}`, "Bernuzzi, (6.46) e pag. 166"),
      passo("Ripartizione del momento torcente", `TEd = Tt,Ed + Tw,Ed; massimi lungo l'asta: Tt = ${f(Ttmax / 1e6, 3)} kNm, Tw = ${f(Twmax / 1e6, 3)} kNm, bimomento B = ${f(Bmax / 1e9, 4)} kNm²; rotazione massima ${f(r.phiMax * 180 / Math.PI)}°`, `${NTC} [4.2.29]; ${schema === "appoggi-uniforme" ? "Mazzolani, pag. 18, caso 1" : schema.startsWith("incastri") ? "Mazzolani, (41), pag. 17, con φ' = 0 agli estremi e in mezzeria" : schema === "mensola" ? "Bernuzzi, (6.53)-(6.55)" : "Bernuzzi, (6.58)-(6.60)"}`),
      passo("Punto più sollecitato", `${w.punto}, a ${f(w.x / 1000)} m dall'estremo: B = ${f(w.B / 1e9, 4)} kNm², Tt = ${f(w.Tt / 1e6, 3)} kNm, Tw = ${f(w.Tw / 1e6, 3)} kNm; σ = σ(N,M) + B ω/Iw = ${f(w.s0, 1)} + ${f(w.sw, 1)} = ${f(w.s, 1)} N/mm²; τ = τ(V) + Tt t/It + Tw Sω/(Iw t) = ${f(w.tV, 1)} + ${f(w.tt, 1)} + ${f(w.tw, 1)} = ${f(w.t, 1)} N/mm²`, "Bernuzzi, (6.4c), (6.13), (6.15)"),
      passo("Verifica elastica con la torsione", `√(σ² + 3τ²) = ${f(w.id, 1)} N/mm² rispetto a fyk/γM0 = ${f(fd, 1)} N/mm² → ${f(u, 3)}`, `${NTC} [4.2.4], [4.2.28]-[4.2.29]`),
    ],
    avvisi: [
      "Torsione con ingobbamento impedito: verifica elastica con N, M e V massimi presi in tutte le sezioni e contributi sommati col segno peggiore, a favore di sicurezza.",
      "L'effetto della torsione sulla stabilità (svergolamento e presso-flessione) e il secondo ordine non sono calcolati: se la rotazione è grande serve un'analisi a parte.",
    ],
  };
}
