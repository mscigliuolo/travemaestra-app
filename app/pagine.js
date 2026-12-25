// Pagine delle fonti citate nei passi: la norma (Gazzetta Ufficiale) e i manuali. Funzioni pure, provate in strumenti/prova_scheda.ts.
// Norma: D.M. 17/01/2018, S.O. n. 8 alla G.U. n. 42 del 20/02/2018; il numero è quello stampato in fondo alla pagina.
// Manuali: solo numeri di pagina e di paragrafo, letti sull'indice e sulle pagine.
//   Bernuzzi, «Progetto e verifica delle strutture in acciaio», 2ª ed. (NTC 2018 ed EC3)
//   Cosenza, Manfredi, Pecce, «Strutture in cemento armato. Basi della progettazione» (scritto sulle NTC 2008: stessi argomenti, numeri di formula diversi)

/** pagina della Gazzetta: riferimenti che vi si trovano */
const NORMA = {
  37: "[2.4.1]|§2.5|§2.5.1|§2.5.1.1|§2.5.1.2|§2.5.1.3",
  38: "§2.5.2|Tab. 2.5.I",
  39: "§2.5.3|[2.5.1]|[2.5.2]|[2.5.3]|[2.5.4]|[2.5.5]|[2.5.6]|[2.5.7]|§2.6|§2.6.1",
  40: "Tab. 2.6.I|§2.6.2",
  42: "§3.1|§3.1.1|§3.1.2|Tab. 3.1.I|§3.1.3",
  43: "§3.1.4|Tab. 3.1.II",
  44: "§3.1.4.1|[3.1.1]|[3.1.2]|§3.1.4.2",
  45: "§3.1.4.3",
  52: "§3.3|§3.3.1|[3.3.1]|Tab. 3.3.I",
  53: "Fig. 3.3.1|§3.3.2|[3.3.2]|[3.3.3]|§3.3.3",
  54: "§3.3.4|[3.3.4]|§3.3.5|[3.3.5]|§3.3.6|[3.3.6]|§3.3.7|[3.3.7]|Tab. 3.3.II",
  55: "Tab. 3.3.III|Fig. 3.3.2",
  56: "Fig. 3.3.3|§3.3.8|§3.3.9|§3.3.10",
  57: "§3.4|§3.4.1|[3.4.1]|§3.4.2|Fig. 3.4.1",
  58: "[3.4.2]|[3.4.3]|[3.4.4]|[3.4.5]|§3.4.3|§3.4.3.1|Tab. 3.4.II",
  59: "§3.4.3.2|Fig. 3.4.2|§3.4.3.3|Fig. 3.4.3|§3.4.4|Tab. 3.4.I|§3.4.5",
  70: "§4.1|Tab. 4.1.I|Tab. 4.1.II|§4.1.1",
  71: "§4.1.1.1|[4.1.1]|[4.1.2]|§4.1.1.2|§4.1.1.3",
  72: "§4.1.1.4|§4.1.2|§4.1.2.1|§4.1.2.1.1|§4.1.2.1.1.1|[4.1.3]|§4.1.2.1.1.2|[4.1.4]|§4.1.2.1.1.3|[4.1.5]",
  73: "§4.1.2.1.1.4|[4.1.6]|[4.1.7]|§4.1.2.1.2|§4.1.2.1.2.1|Fig. 4.1.1",
  74: "[4.1.8]|[4.1.9]|[4.1.10]|[4.1.11]|[4.1.12]|Fig. 4.1.2",
  75: "§4.1.2.1.2.2|Fig. 4.1.3|§4.1.2.2|§4.1.2.2.1|§4.1.2.2.2|§4.1.2.2.3",
  76: "§4.1.2.2.4|[4.1.13]|§4.1.2.2.4.1|§4.1.2.2.4.2|Tab. 4.1.III|§4.1.2.2.4.3|§4.1.2.2.4.4|Tab. 4.1.IV|§4.1.2.2.4.5",
  77: "[4.1.14]|§4.1.2.2.5|§4.1.2.2.5.1|[4.1.15]|[4.1.16]|§4.1.2.2.5.2|[4.1.17]|§4.1.2.3|§4.1.2.3.1|§4.1.2.3.2|§4.1.2.3.3|§4.1.2.3.4|§4.1.2.3.4.1",
  78: "§4.1.2.3.4.2|Fig. 4.1.4|[4.1.18a]|[4.1.18b]|[4.1.19]|[4.1.20]|[4.1.21]",
  79: "§4.1.2.3.5|§4.1.2.3.5.1|[4.1.22]|[4.1.24]|§4.1.2.3.5.2|[4.1.23]",
  80: "[4.1.25]|[4.1.26]|[4.1.27]|[4.1.28]|[4.1.29]|[4.1.30]|§4.1.2.3.5.3|[4.1.31]|[4.1.32]",
  81: "[4.1.33]|§4.1.2.3.5.4|§4.1.2.3.6|[4.1.34]|[4.1.35]|[4.1.36]|[4.1.37]",
  82: "[4.1.38]|[4.1.39]|[4.1.40]|§4.1.2.3.7|§4.1.2.3.8|§4.1.2.3.9|§4.1.2.3.9.1",
  83: "§4.1.2.3.9.2|[4.1.41]|[4.1.42]|[4.1.43]|§4.1.2.3.9.3|[4.1.44]",
  84: "§4.1.2.3.10|§4.1.3|§4.1.4|§4.1.5|§4.1.6|§4.1.6.1|§4.1.6.1.1|[4.1.45]",
  85: "§4.1.6.1.2|[4.1.46]|§4.1.6.1.3|§4.1.6.1.4",
  86: "§4.1.7|§4.1.8|§4.1.8.1|§4.1.8.1.1|§4.1.8.1.2|§4.1.8.1.3",
  87: "§4.1.8.1.4|[4.1.47]|[4.1.48]|§4.1.8.1.5|[4.1.49]|§4.1.8.2|§4.1.8.2.1|§4.1.8.2.2|§4.1.8.3",
  88: "§4.1.9|§4.1.9.1|§4.1.9.2|§4.1.9.3|§4.1.10",
  89: "§4.1.10.1|§4.1.10.2|§4.1.10.2.1|§4.1.10.2.2|§4.1.10.3",
  90: "§4.1.10.4|§4.1.10.5|§4.1.10.5.1|§4.1.10.5.2|§4.1.10.5.3|§4.1.11|§4.1.11.1|[4.1.50]",
  91: "§4.1.12|§4.1.12.1|§4.1.13|§4.2|§4.2.1|§4.2.1.1",
  92: "Tab. 4.2.I|Tab. 4.2.II|§4.2.1.2",
  93: "§4.2.1.3|§4.2.1.4|§4.2.2|§4.2.2.1|§4.2.3|§4.2.3.1|[4.2.0]",
  94: "Tab. 4.2.III",
  95: "Tab. 4.2.IV|Tab. 4.2.V|§4.2.3.2|§4.2.3.3",
  96: "Tab. 4.2.VI|§4.2.3.4|[4.2.1]|§4.2.3.5|[4.2.2]",
  97: "§4.2.4|§4.2.4.1|§4.2.4.1.1|[4.2.3]|Tab. 4.2.VII|§4.2.4.1.2|[4.2.4]",
  98: "§4.2.4.1.2.1|[4.2.5]|[4.2.6]|[4.2.7]|[4.2.8]|§4.2.4.1.2.2|[4.2.9]|[4.2.10]|§4.2.4.1.2.3|[4.2.11]|[4.2.12]|[4.2.13]|[4.2.14]",
  99: "[4.2.15]|§4.2.4.1.2.4|[4.2.16]|[4.2.17]|[4.2.18]|[4.2.19]|[4.2.20]|[4.2.21]|[4.2.23]|[4.2.24]|[4.2.25]|[4.2.26]|[4.2.22]",
  100: "[4.2.27]|§4.2.4.1.2.5|[4.2.28]|[4.2.29]|§4.2.4.1.2.6|[4.2.30]|[4.2.31]|[4.2.32]|§4.2.4.1.2.7|[4.2.33]|[4.2.34]|[4.2.35]|[4.2.36]|[4.2.37]",
  101: "§4.2.4.1.2.8|[4.2.38]|[4.2.39]|§4.2.4.1.2.9|[4.2.40]|§4.2.4.1.3|§4.2.4.1.3.1|[4.2.41]|[4.2.42]|[4.2.43]|[4.2.44]|[4.2.45]|[4.2.46]",
  102: "Tab. 4.2.VIII|[4.2.47]",
  103: "§4.2.4.1.3.2|[4.2.48]|[4.2.49]|[4.2.50]|[4.2.51]|[4.2.52]|Tab. 4.2.IX",
  104: "[4.2.53]|§4.2.4.1.3.3|§4.2.4.1.3.4|§4.2.4.1.4|[4.2.54]|Tab. 4.2.X",
  105: "Tab. 4.2.XI|[4.2.55]|[4.2.56]|[4.2.57]|§4.2.4.1.5|[4.2.58]",
  106: "[4.2.59]|§4.2.4.1.6|§4.2.4.1.7|§4.2.4.2|§4.2.4.2.1|[4.2.60]|Fig. 4.2.3|§4.2.4.2.2",
  107: "Tab. 4.2.XII|Tab. 4.2.XIII|Fig. 4.2.4|§4.2.4.2.3|§4.2.4.2.3.1|§4.2.4.2.3.2|§4.2.4.2.3.3",
  108: "§4.2.4.2.4|§4.2.5|§4.2.6|§4.2.7|§4.2.8|Tab. 4.2.XIV",
  109: "§4.2.8.1|§4.2.8.1.1|[4.2.61]|Tab. 4.2.XVI|Tab. 4.2.XVII|Tab. 4.2.XV",
  110: "[4.2.62]|Tab. 4.2.XVIII|Fig. 4.2.5",
  111: "[4.2.63]|[4.2.64]|[4.2.65]|[4.2.66]|[4.2.67]|[4.2.68]|[4.2.69]|[4.2.70]|[4.2.71]|[4.2.72]",
  112: "[4.2.73]|[4.2.74]|§4.2.8.1.2|[4.2.75]|[4.2.76]|[4.2.77]|[4.2.78]|[4.2.79]|[4.2.80]|§4.2.8.2|§4.2.8.2.1",
  113: "§4.2.8.2.2|§4.2.8.2.3|Fig. 4.2.6|§4.2.8.2.4|[4.2.81]|[4.2.82]",
  114: "[4.2.83]|[4.2.84]|[4.2.85]|Tab. 4.2.XIX|§4.2.8.3|§4.2.8.4|§4.2.9|§4.2.9.1|§4.2.9.2|§4.2.9.3|§4.2.9.4",
  115: "§4.2.9.5|§4.2.9.6|§4.2.10|§4.2.11",
  312: "Tab. 11.2.IV",
  313: "[11.2.3]|[11.2.1]|[11.2.2]|[11.2.3a]|[11.2.3b]|[11.2.4]|[11.2.5]|[11.2.6]",
  314: "[11.2.7]|Tab. 11.2.Va|Tab. 11.2.Vb|[11.2.8]|[11.2.9]|[11.2.10]|Tab. 11.2.VI|Tab. 11.2.VII|Tab. 11.2.V",
  338: "Tab. 11.3.XIII.b",
};
const PAGINA = new Map(Object.entries(NORMA).flatMap(([p, r]) => r.split("|").map((k) => [k, +p])));

/** formule dei manuali citate nei passi: pagina */
const FORMULE = {
  Bernuzzi: { "5.5a": 143, "6.4c": 152, "6.5a": 152, "6.13": 155, "6.15": 156, "6.16": 156, "6.46": 166, "6.53": 167, "6.54": 167, "6.55": 168, "6.58": 169, "6.60": 169, "7.31": 189, "7.32": 189, "8.12": 205, "8.13": 206, "8.18": 208, "8.20": 208, "8.31a": 215, "8.34a": 216, "8.34b": 216, "9.20b": 254, "9.38": 264, "9.39": 264, "9.40": 264, "9.41": 264, "12.21": 309, "12.22": 310, "12.23": 310, "12.24": 311 },
  Cosenza: { "3.18": 70, "3.19": 70, "3.81": 108, "3.82": 108, "3.88": 110, "3.89": 110, "3.91": 111, "8.41b": 292 },
  Mazzolani: {},
};
const NOMI = { Bernuzzi: "Bernuzzi", Cosenza: "Cosenza, Manfredi, Pecce", Mazzolani: "Mazzolani" };

/** dove il manuale tratta l'argomento di un articolo: [libro, paragrafo, pagina, riferimenti della norma] */
const ARGOMENTI = [
  ["Bernuzzi", "2.4.1", 55, "[2.5.1]-[2.5.7]"],
  ["Bernuzzi", "4.2.2", 129, "§4.2.3.1|Tab. 4.2.III|Tab. 4.2.IV|Tab. 4.2.V"],
  ["Bernuzzi", "5.3", 144, "§4.2.4.1.2.1|[4.2.5]-[4.2.8]"],
  ["Bernuzzi", "7.2.2", 172, "§4.2.4.1.2.2|[4.2.9]-[4.2.10]"],
  ["Bernuzzi", "8.3", 220, "§4.2.4.1.2.3|§4.2.4.1.2.4|[4.2.11]-[4.2.23]|[4.2.27]|[4.2.30]-[4.2.32]|§4.2.4.1.3.2|[4.2.48]-[4.2.52]|Tab. 4.2.IX"],
  ["Bernuzzi", "6.5", 169, "[4.2.24]-[4.2.26]|[4.2.28]-[4.2.29]"],
  ["Bernuzzi", "9.3", 263, "§4.2.4.1.2.8|[4.2.33]-[4.2.40]|§4.2.4.1.3.3"],
  ["Bernuzzi", "7.3.3", 189, "§4.2.4.1.3.1|[4.2.41]-[4.2.47]|Tab. 4.2.VIII"],
  ["Bernuzzi", "8.1.1", 199, "§4.2.4.2.1|[4.2.60]|Tab. 4.2.XII"],
  ["Cosenza", "4.1", 121, "§4.1.2.1.2.1|[4.1.3]-[4.1.4]|Fig. 4.1.1"],
  ["Cosenza", "4.2", 125, "§4.1.2.1.2.2|[4.1.5]|Fig. 4.1.3"],
  ["Cosenza", "4.3", 128, "§4.1.2.3.4|§4.1.2.3.4.1|§4.1.2.3.4.2|[4.1.18a]"],
  ["Cosenza", "4.9", 158, "[4.1.19]-[4.1.21]"],
  ["Cosenza", "4.6", 136, "[4.1.45]"],
  ["Cosenza", "6.2", 210, "§4.1.2.3.5.1|[4.1.22]-[4.1.24]"],
  ["Cosenza", "6.3.2", 221, "§4.1.2.3.5.2|[4.1.25]-[4.1.30]"],
  ["Cosenza", "8.4", 279, "[4.1.41]-[4.1.43]"],
  ["Cosenza", "8.5.2", 290, "[4.1.44]|§4.1.2.3.9.3"],
  ["Cosenza", "3.3.5", 72, "[4.1.15]-[4.1.17]"],
  ["Cosenza", "3.5", 90, "§4.1.2.2.4|[4.1.13]-[4.1.14]|Tab. 4.1.IV"],
  ["Cosenza", "3.6", 100, "§4.1.2.2.2"],
];

/** Riferimenti alla norma scritti in un testo: formule (anche a intervalli), paragrafi, tabelle e figure. */
export function riferimenti(testo) {
  const trovati = [];
  for (const m of testo.matchAll(/\[(\d+\.\d+\.)(\d+)([a-z]?)\](?:-\[\1(\d+)[a-z]?\])?/g)) {
    trovati.push(`[${m[1]}${m[2]}${m[3]}]`);
    for (let i = +m[2] + 1; i <= +(m[4] ?? 0); i++) trovati.push(`[${m[1]}${i}]`);
  }
  for (const m of testo.matchAll(/§\d+(?:\.\d+)+/g)) trovati.push(m[0]);
  // «Tab. 4.2.IV, 4.2.V», «Tab. 11.2.VI-VII», «Tab. 11.2.Va-Vb»
  for (const m of testo.matchAll(/(Tab|Fig)\. (\d+\.\d+\.)([IVXL]+(?:\.[a-z]\b|[ab]\b)?|\d+)(?:-([IVXL]+[ab]?))?((?:, \d+\.\d+\.[IVXL]+)*)/g)) {
    trovati.push(`${m[1]}. ${m[2]}${m[3]}`);
    if (m[4]) trovati.push(`${m[1]}. ${m[2]}${m[4]}`);
    for (const x of (m[5] ?? "").split(", ").filter(Boolean)) trovati.push(`${m[1]}. ${x}`);
  }
  return [...new Set(trovati)];
}
const TEMI = ARGOMENTI.flatMap(([libro, par, pag, r]) => riferimenti(r.replaceAll("|", " ")).map((k) => [k, { libro, par, pag }]));
const unici = (a) => [...new Set(a)].sort((x, y) => x - y);

/**
 * Pagine di una fonte scritta in un passo. Restituisce:
 * norma: pagine della Gazzetta; citate: [{ libro, pagine }] per i manuali da cui viene la formula;
 * argomenti: [{ libro, par, pag }] dove il manuale tratta lo stesso argomento; mancanti: riferimenti senza pagina.
 */
export function pagineFonte(fonte) {
  const norma = [], mancanti = [], temi = [], citate = {};
  let libro = null, attiva = "";
  // si divide sulle opere: i numeri degli Eurocodici e della Circolare non sono quelli delle NTC
  for (const pezzo of (fonte ?? "").split(/(?=NTC 2018|EN 199\d|UNI EN|Circ|Bernuzzi|Cosenza|Mazzolani|AISC)/)) {
    libro = ["Bernuzzi", "Cosenza", "Mazzolani"].find((x) => pezzo.startsWith(x)) ?? null;
    attiva = pezzo.startsWith("NTC") ? "norma" : libro ? "libro" : "";
    if (attiva === "norma") for (const k of riferimenti(pezzo)) {
      const p = PAGINA.get(k);
      if (p) norma.push(p); else mancanti.push(k);
      temi.push(...TEMI.filter(([r]) => r === k).map(([, x]) => x));
    }
    if (attiva === "libro") {
      const pag = citate[libro] ??= [];
      for (const m of pezzo.matchAll(/\((\d+\.\d+[a-c]?)\)/g)) { const p = FORMULE[libro][m[1]]; if (p) pag.push(p); else mancanti.push(`${libro} (${m[1]})`); }
      for (const m of pezzo.matchAll(/pagg?\. (\d+)(?:-(\d+))?/g)) pag.push(+m[1], ...(m[2] ? [+m[2]] : []));
    }
  }
  const libri = Object.entries(citate).filter(([, p]) => p.length).map(([l, p]) => ({ libro: NOMI[l], pagine: unici(p) }));
  const argomenti = [];
  for (const t of temi) if (!citate[t.libro]?.length && !argomenti.some((x) => x.libro === NOMI[t.libro] && x.par === t.par)) argomenti.push({ libro: NOMI[t.libro], par: t.par, pag: t.pag });
  return { norma: unici(norma), citate: libri, argomenti, mancanti };
}

const elenco = (p) => `${p.length > 1 ? "pagg." : "pag."} ${p.join(", ")}`;
/** Le pagine in una riga: «G.U. pag. 99 · Bernuzzi §8.3, pag. 220». Vuota se non c'è una pagina. */
export function testoPagine(fonte) {
  const r = pagineFonte(fonte);
  return [r.norma.length ? `G.U. ${elenco(r.norma)}` : "", ...r.citate.map((x) => `${x.libro}, ${elenco(x.pagine)}`), ...r.argomenti.map((x) => `vedi ${x.libro}, §${x.par}, pag. ${x.pag}`)].filter(Boolean).join(" · ");
}
