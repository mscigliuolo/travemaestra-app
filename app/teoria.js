// Formule della Libreria. Funzioni pure: si provano con strumenti/prova_teoria.ts.

/** Stato di tensione piano ruotato di θ (radianti, antiorario). Trazione positiva. */
export function mohr(sx, sy, txy, theta = 0) {
  const C = (sx + sy) / 2, a = (sx - sy) / 2, R = Math.hypot(a, txy);
  const c = Math.cos(2 * theta), s = Math.sin(2 * theta);
  return {
    C, R, s1: C + R, s2: C - R,
    thetaP: 0.5 * Math.atan2(txy, a),          // direzione di σ1
    sigma: C + a * c + txy * s,
    tau: -a * s + txy * c,
    sigmaPerp: C - a * c - txy * s,             // faccia a 90°
  };
}

/**
 * Equazione dei tre momenti per una trave continua appoggiata agli estremi, EI costante.
 * campate: lunghezze [m]; q: carichi uniformi verso il basso [kN/m].
 * Restituisce i momenti sugli appoggi (negativi = fibre superiori tese), le equazioni e le reazioni.
 */
export function treMomenti(campate, q) {
  const n = campate.length;
  if (n < 1 || q.length !== n || campate.some((L) => !(L > 0)) || q.some((v) => !Number.isFinite(v))) throw new Error("Servono campate positive e un carico per ognuna.");
  const k = n - 1, A = Array.from({ length: k }, () => Array(k).fill(0)), b = Array(k).fill(0), equazioni = [];
  for (let i = 0; i < k; i++) {
    const L1 = campate[i], L2 = campate[i + 1];
    if (i > 0) A[i][i - 1] = L1;
    A[i][i] = 2 * (L1 + L2);
    if (i < k - 1) A[i][i + 1] = L2;
    b[i] = -(q[i] * L1 ** 3 + q[i + 1] * L2 ** 3) / 4;
    equazioni.push({ appoggio: i + 1, sinistra: L1, centro: 2 * (L1 + L2), destra: L2, termine: b[i] });
  }
  const M = [0, ...risolviTridiagonale(A, b), 0];
  const reazioni = Array(n + 1).fill(0), campi = [];
  for (let i = 0; i < n; i++) {
    const L = campate[i], Va = q[i] * L / 2 + (M[i + 1] - M[i]) / L, Vb = q[i] * L - Va;
    reazioni[i] += Va; reazioni[i + 1] += Vb;
    const x = Va / q[i];                         // dove il taglio si annulla
    campi.push({ Va, Vb, xMax: q[i] && x > 0 && x < L ? x : null, Mmax: q[i] && x > 0 && x < L ? M[i] + Va * x - q[i] * x * x / 2 : null });
  }
  return { M, equazioni, reazioni, campi };
}

function risolviTridiagonale(A, b) {
  const n = b.length, c = [], d = [];
  for (let i = 0; i < n; i++) {
    const m = A[i][i] - (i ? (A[i][i - 1] ?? 0) * c[i - 1] : 0);
    c[i] = (A[i][i + 1] ?? 0) / m;
    d[i] = (b[i] - (i ? (A[i][i - 1] ?? 0) * d[i - 1] : 0)) / m;
  }
  for (let i = n - 2; i >= 0; i--) d[i] -= c[i] * d[i + 1];
  return d;
}

/**
 * Metodo grafico per una trave appoggiata di luce L con forze verticali P (kN, verso il basso) in x.
 * Polo a distanza H dalla linea delle forze e ad altezza h dall'inizio della linea (stesse unità delle forze).
 * Restituisce i poligoni e il momento: M(x) = H · distanza verticale fra funicolare e linea di chiusura.
 */
export function funicolare(L, forze, H, h) {
  if (!(L > 0) || !(H > 0)) throw new Error("Servono luce e distanza del polo positive.");
  const f = [...forze].filter((p) => p.x > 0 && p.x < L && p.P).sort((a, b) => a.x - b.x);
  const cumulate = [0];
  for (const p of f) cumulate.push(cumulate.at(-1) + p.P);
  // Ogni lato del funicolare è parallelo al raggio dal polo al punto della linea delle forze.
  const pendenze = cumulate.map((v) => (v - h) / H);   // y verso il basso, come un filo appeso
  const punti = [{ x: 0, y: 0 }];
  const xs = [0, ...f.map((p) => p.x), L];
  for (let i = 1; i < xs.length; i++) punti.push({ x: xs[i], y: punti[i - 1].y + pendenze[i - 1] * (xs[i] - xs[i - 1]) });
  const chiusura = punti.at(-1).y / L;           // pendenza della linea di chiusura
  const momenti = punti.map((p) => ({ x: p.x, M: H * (chiusura * p.x - p.y) }));
  const RA = h + chiusura * H;                    // il raggio parallelo alla chiusura divide la linea delle forze
  return { punti, chiusura, momenti, RA, RB: cumulate.at(-1) - RA, cumulate, pendenze };
}

/**
 * Metodo dei quattro momenti: rotazioni d'estremità di un'asta AB con EJ costante.
 * Convenzione: momenti d'estremità e rotazioni positivi se orari; psi = rotazione oraria della corda (δ/L).
 * MA, MB: momenti d'estremità incogniti; muA, muB: momenti d'incastro perfetto del carico (casi notevoli).
 * φA = L/(6EJ)·[2(MA − μA) − (MB − μB)] + ψ   e   φB = L/(6EJ)·[2(MB − μB) − (MA − μA)] + ψ
 */
export function quattroMomenti({ L, EJ = 1, MA = 0, MB = 0, muA = 0, muB = 0, psi = 0 }) {
  if (!(L > 0) || !(EJ > 0)) throw new Error("Servono L ed EJ positivi.");
  const k = L / (6 * EJ), a = MA - muA, b = MB - muB;
  return { phiA: k * (2 * a - b) + psi, phiB: k * (2 * b - a) + psi };
}

/** Momenti d'incastro perfetto (orari positivi) per carico uniforme q verso il basso e forza P a distanza a da A. */
export const incastroPerfetto = {
  uniforme: (q, L) => ({ muA: -q * L * L / 12, muB: q * L * L / 12 }),
  forza: (P, a, L) => { const b = L - a; return { muA: -P * a * b * b / (L * L), muB: P * a * a * b / (L * L) }; },
};

/**
 * Geometria delle masse di una sezione fatta di rettangoli. Ogni rettangolo: { b, h, x, y } con (x, y) spigolo in basso a sinistra.
 * Un rettangolo con vuoto: true si sottrae (fori). Unità libere, purché uguali: di solito mm.
 * Restituisce area, baricentro, momenti d'inerzia baricentrici (Jx, Jy, Jxy), assi principali e la tabella dei passi.
 */
export function geometriaSezione(rettangoli) {
  if (!rettangoli.length) throw new Error("Aggiungi almeno un rettangolo.");
  const parti = rettangoli.map((r, i) => {
    if (!(r.b > 0 && r.h > 0) || ![r.x, r.y].every(Number.isFinite)) throw new Error(`Rettangolo ${i + 1}: servono b e h positivi e la posizione.`);
    const s = r.vuoto ? -1 : 1, A = s * r.b * r.h;
    return { ...r, A, xg: r.x + r.b / 2, yg: r.y + r.h / 2, Jx0: s * r.b * r.h ** 3 / 12, Jy0: s * r.h * r.b ** 3 / 12 };
  });
  const A = parti.reduce((a, p) => a + p.A, 0);
  if (!(A > 0)) throw new Error("L'area totale deve essere positiva: i vuoti superano i pieni.");
  const Sx = parti.reduce((a, p) => a + p.A * p.yg, 0), Sy = parti.reduce((a, p) => a + p.A * p.xg, 0);
  const xG = Sy / A, yG = Sx / A;
  for (const p of parti) { p.dy = p.yg - yG; p.dx = p.xg - xG; p.Jx = p.Jx0 + p.A * p.dy ** 2; p.Jy = p.Jy0 + p.A * p.dx ** 2; p.Jxy = p.A * p.dx * p.dy; }
  const Jx = parti.reduce((a, p) => a + p.Jx, 0), Jy = parti.reduce((a, p) => a + p.Jy, 0), Jxy = parti.reduce((a, p) => a + p.Jxy, 0);
  const C = (Jx + Jy) / 2, R = Math.hypot((Jx - Jy) / 2, Jxy);
  const ys = parti.filter((p) => !p.vuoto).flatMap((p) => [p.y, p.y + p.h]), xs = parti.filter((p) => !p.vuoto).flatMap((p) => [p.x, p.x + p.b]);
  const ySup = Math.max(...ys) - yG, yInf = yG - Math.min(...ys);
  return {
    A, Sx, Sy, xG, yG, Jx, Jy, Jxy, J1: C + R, J2: C - R,
    alfa: 0.5 * Math.atan2(-2 * Jxy, Jx - Jy),        // rotazione dell'asse principale 1 rispetto a x (antioraria)
    rx: Math.sqrt(Jx / A), ry: Math.sqrt(Jy / A),
    Wsup: Jx / ySup, Winf: Jx / yInf, ingombro: { xmin: Math.min(...xs), xmax: Math.max(...xs), ymin: Math.min(...ys), ymax: Math.max(...ys) },
    parti,
  };
}

/** Sezioni tipiche come insiemi di rettangoli (misure in mm). */
export const formeSezione = {
  rettangolo: ({ b = 300, h = 500 }) => [{ b, h, x: 0, y: 0 }],
  T: ({ b = 600, s = 120, bw = 250, h = 500 }) => [{ b: bw, h: h - s, x: (b - bw) / 2, y: 0 }, { b, h: s, x: 0, y: h - s }],
  doppioT: ({ b = 135, h = 270, tw = 6.6, tf = 10.2 }) => [{ b, h: tf, x: 0, y: 0 }, { b: tw, h: h - 2 * tf, x: (b - tw) / 2, y: tf }, { b, h: tf, x: 0, y: h - tf }],
  L: ({ b = 100, h = 100, t = 10 }) => [{ b: t, h, x: 0, y: 0 }, { b: b - t, h: t, x: t, y: 0 }],
  C: ({ b = 80, h = 200, tw = 8, tf = 12 }) => [{ b, h: tf, x: 0, y: 0 }, { b: tw, h: h - 2 * tf, x: 0, y: tf }, { b, h: tf, x: 0, y: h - tf }],
  scatolare: ({ b = 200, h = 300, t = 10 }) => [{ b, h, x: 0, y: 0 }, { b: b - 2 * t, h: h - 2 * t, x: t, y: t, vuoto: true }],
};

/**
 * Abaco degli schemi notevoli: EJ costante, carico verso il basso positivo (q in kN/m, P in kN).
 * Ogni schema dà reazioni, momenti, freccia massima e lo script per aprirlo nel calcolo.
 * Fonte delle formule: qualunque prontuario di scienza delle costruzioni; il motore le ricalcola nei test (motore/test).
 */
export const schemiNotevoli = [
  { id: "appoggiata-q", nome: "Trave appoggiata, carico uniforme", carico: "q",
    formule: ["RA = RB = qL/2", "Mmax = qL²/8 in mezzeria", "f = 5qL⁴/(384EJ)", "φA = qL³/(24EJ)"],
    valori: (L, q, EJ) => ({ RA: q * L / 2, RB: q * L / 2, Mmax: q * L * L / 8, xMax: L / 2, f: 5 * q * L ** 4 / (384 * EJ) }),
    vincoli: ["cerniera", "carrello"], tipoCarico: "distribuito" },
  { id: "appoggiata-P", nome: "Trave appoggiata, forza in mezzeria", carico: "P",
    formule: ["RA = RB = P/2", "Mmax = PL/4", "f = PL³/(48EJ)", "φA = PL²/(16EJ)"],
    valori: (L, P, EJ) => ({ RA: P / 2, RB: P / 2, Mmax: P * L / 4, xMax: L / 2, f: P * L ** 3 / (48 * EJ) }),
    vincoli: ["cerniera", "carrello"], tipoCarico: "forza" },
  { id: "mensola-q", nome: "Mensola, carico uniforme", carico: "q",
    formule: ["RA = qL", "MA = −qL²/2 all'incastro", "f = qL⁴/(8EJ) all'estremo libero", "φ = qL³/(6EJ)"],
    valori: (L, q, EJ) => ({ RA: q * L, RB: 0, MA: -q * L * L / 2, f: q * L ** 4 / (8 * EJ) }),
    vincoli: ["incastro", null], tipoCarico: "distribuito" },
  { id: "mensola-P", nome: "Mensola, forza all'estremo", carico: "P",
    formule: ["RA = P", "MA = −PL", "f = PL³/(3EJ)", "φ = PL²/(2EJ)"],
    valori: (L, P, EJ) => ({ RA: P, RB: 0, MA: -P * L, f: P * L ** 3 / (3 * EJ) }),
    vincoli: ["incastro", null], tipoCarico: "forza-estremo" },
  { id: "incastro-appoggio-q", nome: "Incastro e appoggio, carico uniforme", carico: "q",
    formule: ["RA = 5qL/8 · RB = 3qL/8", "MA = −qL²/8", "Mmax = 9qL²/128 a x = 5L/8", "f in mezzeria = qL⁴/(192EJ)"],
    valori: (L, q, EJ) => ({ RA: 5 * q * L / 8, RB: 3 * q * L / 8, MA: -q * L * L / 8, Mmax: 9 * q * L * L / 128, xMax: 5 * L / 8, fMezzeria: q * L ** 4 / (192 * EJ) }),
    vincoli: ["incastro", "carrello"], tipoCarico: "distribuito" },
  { id: "incastro-incastro-q", nome: "Doppio incastro, carico uniforme", carico: "q",
    formule: ["RA = RB = qL/2", "MA = MB = −qL²/12", "M in mezzeria = qL²/24", "f = qL⁴/(384EJ)"],
    valori: (L, q, EJ) => ({ RA: q * L / 2, RB: q * L / 2, MA: -q * L * L / 12, Mmax: q * L * L / 24, xMax: L / 2, f: q * L ** 4 / (384 * EJ) }),
    vincoli: ["incastro", "incastro"], tipoCarico: "distribuito" },
];

/** Script Python per aprire uno schema dell'abaco nel calcolo. */
export function scriptSchema(schema, L, valore, sezione = "IPE 270") {
  const r = [`from travemaestra import Modello`, ``, `m = Modello(${JSON.stringify(schema.nome)})`, `t = m.asta((0, 0), (${L}, 0), ${JSON.stringify(sezione)})`];
  if (schema.tipoCarico === "distribuito") r.push(`m.carico_distribuito(t, ${-valore})`);
  if (schema.tipoCarico === "forza") r.push(`m.forza_su_asta(t, ${L / 2}, fz=${-valore})`);
  if (schema.tipoCarico === "forza-estremo") r.push(`m.forza_nodo((${L}, 0), fz=${-valore})`);
  const [a, b] = schema.vincoli;
  if (a) r.push(`m.vincolo((0, 0), ${JSON.stringify(a)})`);
  if (b) r.push(`m.vincolo((${L}, 0), ${JSON.stringify(b)})`);
  return r.join("\n") + "\n";
}
