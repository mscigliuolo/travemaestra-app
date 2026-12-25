// Azioni sulle costruzioni, NTC 2018 cap. 3: pesi (Tab. 3.1.I), tramezzi (§3.1.3), sovraccarichi (Tab. 3.1.II, αA e αn),
// neve (§3.4) e vento (§3.3). I coefficienti di pressione del vento non sono nelle NTC (§3.3.8): sono quelli globali
// della Circolare 21/1/2019 n. 7, §C3.3.8.1, per edifici a pianta rettangolare con copertura piana.
// Unità: m, kN/m², kN; la pressione cinetica qr anche in N/m². Funzioni pure, provate in strumenti/prova_azioni.ts.
import { AZIONI } from "./combinazioni.js";

const NTC = "NTC 2018", CIRC = "Circ. 7/2019";
const f = (v, d = 3) => Number(v).toLocaleString("it-IT", { maximumFractionDigits: d });
const passo = (cosa, formula, fonte) => ({ cosa, formula, fonte });
const errore = (t) => { throw new Error(t); };
const numero = (v, nome, min = 0) => (Number.isFinite(v) && v >= min ? v : errore(`${nome}: serve un numero non minore di ${f(min)}.`));

// --- pesi e permanenti ---
/** Pesi dell'unità di volume [kN/m³], Tab. 3.1.I. Con due valori: intervallo da precisare caso per caso. */
export const PESI_VOLUME = {
  "Calcestruzzo ordinario": 24, "Calcestruzzo armato (e/o precompresso)": 25, "Calcestruzzi leggeri": [14, 20], "Calcestruzzi pesanti": [28, 50],
  "Malta di calce": 18, "Malta di cemento": 21, "Calce in polvere": 10, "Cemento in polvere": 14, "Sabbia": 17,
  "Acciaio": 78.5, "Ghisa": 72.5, "Alluminio": 27,
  "Tufo vulcanico": 17, "Calcare compatto": 26, "Calcare tenero": 22, "Gesso": 13, "Granito": 27, "Laterizio (pieno)": 18,
  "Conifere e pioppo": [4, 6], "Latifoglie (escluso pioppo)": [6, 8],
  "Acqua dolce (chiara)": 9.81, "Acqua di mare (chiara)": 10.1, "Carta": 10, "Vetro": 25,
};
/** Peso a m² di una stratigrafia: strati = [{ nome, s [m], peso [kN/m³] }]. */
export function pesoStrati(strati) {
  const passi = strati.map((x) => passo(x.nome, `${f(numero(x.s, x.nome), 4)} m × ${f(numero(x.peso, x.nome))} kN/m³ = ${f(x.s * x.peso)} kN/m²`, `${NTC} §3.1.3`));
  const g = strati.reduce((t, x) => t + x.s * x.peso, 0);
  passi.push(passo("Totale", `Σ = ${f(g)} kN/m²`, `${NTC} §3.1.3`));
  return { g, passi };
}
/** Tramezzi: carico uniforme g2 [kN/m²] equivalente al peso G2 [kN/m] della parete (abitazioni e uffici, §3.1.3). */
export function tramezzi(G2) {
  numero(G2, "Peso del tramezzo");
  if (G2 > 5) errore("Oltre 5 kN/m il tramezzo si mette nella sua posizione effettiva (NTC 2018 §3.1.3).");
  const g2 = G2 === 0 ? 0 : 0.4 * Math.max(1, Math.ceil(G2 - 1e-9));
  return { g2, passi: [passo("Tramezzi: carico uniforme equivalente", `G2 = ${f(G2)} kN/m → g2 = ${f(g2)} kN/m²`, `${NTC} §3.1.3`)] };
}

// --- sovraccarichi ---
/**
 * Sovraccarichi della Tab. 3.1.II: qk [kN/m²], Qk [kN] (due: su due impronte), Hk [kN/m]; cat è la categoria della Tab. 2.5.I per i ψ.
 * minimo: la norma dà un limite inferiore, il valore si decide caso per caso. Le voci senza numeri nella tabella non ci sono.
 */
export const SOVRACCARICHI = {
  A: { cat: "A", nome: "Abitazioni, alberghi, camere di degenza", qk: 2, Qk: 2, Hk: 1 },
  "A scale": { cat: "A", nome: "Abitazioni: scale comuni, balconi, ballatoi", qk: 4, Qk: 4, Hk: 2 },
  B1: { cat: "B", nome: "Uffici non aperti al pubblico", qk: 2, Qk: 2, Hk: 1 },
  B2: { cat: "B", nome: "Uffici aperti al pubblico", qk: 3, Qk: 2, Hk: 1 },
  "B scale": { cat: "B", nome: "Uffici: scale comuni, balconi, ballatoi", qk: 4, Qk: 4, Hk: 2 },
  C1: { cat: "C", nome: "Aree con tavoli: scuole, caffè, ristoranti", qk: 3, Qk: 3, Hk: 1 },
  C2: { cat: "C", nome: "Posti a sedere fissi: chiese, teatri, aule universitarie", qk: 4, Qk: 4, Hk: 2 },
  C3: { cat: "C", nome: "Senza ostacoli al movimento: musei, atri", qk: 5, Qk: 5, Hk: 3 },
  C4: { cat: "C", nome: "Attività fisiche: sale da ballo, palestre", qk: 5, Qk: 5, Hk: 3 },
  C5: { cat: "C", nome: "Grandi affollamenti: sale da concerto, tribune", qk: 5, Qk: 5, Hk: 3 },
  "C scale": { cat: "C", nome: "Affollamento: scale comuni, balconi, ballatoi", qk: 4, Qk: 4, Hk: 2, minimo: true },
  D1: { cat: "D", nome: "Negozi", qk: 4, Qk: 4, Hk: 2 },
  D2: { cat: "D", nome: "Centri commerciali, mercati, grandi magazzini", qk: 5, Qk: 5, Hk: 2 },
  E1: { cat: "E", nome: "Biblioteche, archivi, magazzini, depositi", qk: 6, Qk: 7, Hk: 1, minimo: true },
  F: { cat: "F", nome: "Rimesse, veicoli leggeri (fino a 30 kN)", qk: 2.5, Qk: 10, due: true, Hk: 1 },
  G: { cat: "G", nome: "Veicoli medi (da 30 a 160 kN)", qk: 5, Qk: 50, due: true, Hk: 1, minimo: true },
  H: { cat: "H", nome: "Coperture per sola manutenzione", qk: 0.5, Qk: 1.2, Hk: 1 },
};
/** αA [3.1.1]: riduzione del sovraccarico su un elemento di orizzontamento (trave) con area di influenza A [m²]. */
export function riduzioneArea(cat, A) {
  if (!["A", "B", "C", "D", "H"].includes(cat)) return { alfa: 1, passi: [passo("Riduzione per area", `categoria ${cat}: non ammessa, αA = 1`, `${NTC} §3.1.4.1`)] };
  if (!(A > 0)) errore("L'area di influenza deve essere positiva.");
  const psi = AZIONI[cat].psi[0], a = 5 / 7 * psi + 10 / A, min = "CD".includes(cat) ? 0.6 : 0, alfa = Math.min(1, Math.max(min, a));
  return { alfa, passi: [passo("Riduzione per area", `αA = 5/7 × ${f(psi)} + 10/${f(A)} = ${f(a)}${a > 1 ? " → 1" : a < min ? " → 0,6 (minimo per C e D)" : ""}`, `${NTC} [3.1.1]`)] };
}
/** αn [3.1.2]: riduzione su pilastri e setti, categorie A-D, edifici con più di 2 piani; n = piani caricati. Non si combina con αA. */
export function riduzionePiani(cat, n) {
  if (!Number.isInteger(n) || n < 1) errore("Il numero di piani caricati deve essere un intero positivo.");
  if (!["A", "B", "C", "D"].includes(cat) || n <= 2) return { alfa: 1, passi: [passo("Riduzione per piani", `categoria ${cat}, n = ${n}: αn = 1`, `${NTC} §3.1.4.1`)] };
  const psi = AZIONI[cat].psi[0], alfa = (2 + (n - 2) * psi) / n;
  return { alfa, passi: [passo("Riduzione per piani", `αn = (2 + (${n} − 2) × ${f(psi)})/${n} = ${f(alfa)}`, `${NTC} [3.1.2]`)] };
}

// --- neve ---
const elenco = (t) => t.split(", ");
/** Zone di carico della neve, [3.4.2]-[3.4.5]: base fino a 200 m, poi a [1 + (as/c)²]. */
export const ZONE_NEVE = {
  "I alpina": { base: 1.5, a: 1.39, c: 728, rif: "[3.4.2]", province: elenco("Aosta, Belluno, Bergamo, Biella, Bolzano, Brescia, Como, Cuneo, Lecco, Pordenone, Sondrio, Torino, Trento, Udine, Verbano-Cusio-Ossola, Vercelli, Vicenza") },
  "I mediterranea": { base: 1.5, a: 1.35, c: 602, rif: "[3.4.3]", province: elenco("Alessandria, Ancona, Asti, Bologna, Cremona, Forlì-Cesena, Lodi, Milano, Modena, Monza Brianza, Novara, Parma, Pavia, Pesaro e Urbino, Piacenza, Ravenna, Reggio Emilia, Rimini, Treviso, Varese") },
  II: { base: 1, a: 0.85, c: 481, rif: "[3.4.4]", province: elenco("Arezzo, Ascoli Piceno, Avellino, Bari, Barletta-Andria-Trani, Benevento, Campobasso, Chieti, Fermo, Ferrara, Firenze, Foggia, Frosinone, Genova, Gorizia, Imperia, Isernia, L'Aquila, La Spezia, Lucca, Macerata, Mantova, Massa Carrara, Padova, Perugia, Pescara, Pistoia, Prato, Rieti, Rovigo, Savona, Teramo, Trieste, Venezia, Verona") },
  III: { base: 0.6, a: 0.51, c: 481, rif: "[3.4.5]", province: elenco("Agrigento, Brindisi, Cagliari, Caltanissetta, Carbonia-Iglesias, Caserta, Catania, Catanzaro, Cosenza, Crotone, Enna, Grosseto, Latina, Lecce, Livorno, Matera, Medio Campidano, Messina, Napoli, Nuoro, Ogliastra, Olbia-Tempio, Oristano, Palermo, Pisa, Potenza, Ragusa, Reggio Calabria, Roma, Salerno, Sassari, Siena, Siracusa, Taranto, Terni, Trapani, Vibo Valentia, Viterbo") },
};
/** Coefficiente di esposizione CE della neve, Tab. 3.4.I. */
export const ESPOSIZIONE_NEVE = { "battuta dai venti": 0.9, normale: 1, riparata: 1.1 };
/** μ1 della Tab. 3.4.II per una falda inclinata di alfa gradi; se la neve non può scivolare (parapetto, barriera) non meno di 0,8. */
export function formaNeve(alfa, trattenuta = false) {
  if (!(alfa >= 0 && alfa < 90)) errore("L'inclinazione della falda va da 0 a 90 gradi.");
  return trattenuta || alfa <= 30 ? 0.8 : alfa < 60 ? 0.8 * (60 - alfa) / 30 : 0;
}
/** Carico neve al suolo qsk [kN/m²] (periodo di ritorno 50 anni). Oltre 1500 m vale come minimo quello a 1500 m. */
export function neveSuolo(zona, quota) {
  const z = ZONE_NEVE[zona] ?? errore(`Zona di neve «${zona}» sconosciuta (NTC 2018 §3.4.2).`);
  if (!Number.isFinite(quota)) errore("Serve la quota del sito sul livello del mare.");
  const as = Math.min(quota, 1500), qsk = as <= 200 ? z.base : z.a * (1 + (as / z.c) ** 2);
  return { qsk, passi: [passo(`Neve al suolo, zona ${zona}`, as <= 200 ? `as = ${f(quota)} m ≤ 200 m → qsk = ${f(qsk)} kN/m²` : `qsk = ${f(z.a)} × [1 + (${f(as)}/${z.c})²] = ${f(qsk)} kN/m²`, `${NTC} ${z.rif}`)],
    avvisi: quota > 1500 ? ["Quota oltre 1500 m: servono dati locali di clima e di esposizione; il valore a 1500 m è solo il minimo (NTC 2018 §3.4.2)."] : [] };
}
/**
 * Carico neve in copertura qs = qsk μ CE Ct [3.4.1], sulla proiezione orizzontale. falde: una o due inclinazioni in gradi.
 * casi: con una falda uno solo (Fig. 3.4.2), con due i tre casi della Fig. 3.4.3. qs è il massimo.
 */
export function caricoNeve({ zona, quota, falde = [0], trattenuta = false, esposizione = "normale", Ct = 1 }) {
  const s = neveSuolo(zona, quota), CE = ESPOSIZIONE_NEVE[esposizione] ?? errore(`Topografia «${esposizione}» sconosciuta (Tab. 3.4.I).`);
  if (!(Ct > 0 && Ct <= 1)) errore("Il coefficiente termico Ct sta fra 0 e 1 (senza uno studio specifico vale 1).");
  if (falde.length < 1 || falde.length > 2) errore("Una o due falde: per le altre coperture la norma rimanda a documenti di comprovata validità (§3.4.3.1).");
  const mu = falde.map((a) => formaNeve(a, trattenuta)), q = (k) => mu.map((m, i) => s.qsk * m * k[i] * CE * Ct);
  const casi = falde.length === 1 ? [{ nome: "Unico", q: q([1]) }] : [{ nome: "Caso I", q: q([1, 1]) }, { nome: "Caso II", q: q([0.5, 1]) }, { nome: "Caso III", q: q([1, 0.5]) }];
  const qs = Math.max(...casi.flatMap((c) => c.q));
  const passi = [...s.passi,
    ...falde.map((a, i) => passo("Forma della copertura", `α = ${f(a)}°${trattenuta ? ", neve trattenuta" : ""} → μ1 = ${!trattenuta && a > 30 && a < 60 ? `0,8 × (60 − ${f(a)})/30 = ` : ""}${f(mu[i])}`, `${NTC} Tab. 3.4.II`)),
    passo("Neve in copertura", `qs = qsk μ1 CE Ct = ${f(s.qsk)} × ${f(Math.max(...mu))} × ${f(CE)} × ${f(Ct)} = ${f(qs)} kN/m²`, `${NTC} [3.4.1]`)];
  return { qsk: s.qsk, mu, CE, Ct, casi, qs, passi, avvisi: s.avvisi };
}

// --- vento ---
/** Zone di vento, Tab. 3.3.I: vb0 [m/s], a0 [m], ks. */
export const ZONE_VENTO = {
  1: { nome: "Valle d'Aosta, Piemonte, Lombardia, Trentino-Alto Adige, Veneto, Friuli-Venezia Giulia (esclusa Trieste)", vb0: 25, a0: 1000, ks: 0.4 },
  2: { nome: "Emilia-Romagna", vb0: 25, a0: 750, ks: 0.45 },
  3: { nome: "Toscana, Marche, Umbria, Lazio, Abruzzo, Molise, Puglia, Campania, Basilicata, Calabria (esclusa Reggio Calabria)", vb0: 27, a0: 500, ks: 0.37 },
  4: { nome: "Sicilia e provincia di Reggio Calabria", vb0: 28, a0: 500, ks: 0.36 },
  5: { nome: "Sardegna orientale (a est della retta Capo Teulada - Isola di Maddalena)", vb0: 28, a0: 750, ks: 0.4 },
  6: { nome: "Sardegna occidentale (a ovest della stessa retta)", vb0: 28, a0: 500, ks: 0.36 },
  7: { nome: "Liguria", vb0: 28, a0: 1000, ks: 0.54 },
  8: { nome: "Provincia di Trieste", vb0: 30, a0: 1500, ks: 0.5 },
  9: { nome: "Isole (escluse Sicilia e Sardegna) e mare aperto", vb0: 31, a0: 500, ks: 0.32 },
};
/** Classi di rugosità del terreno, Tab. 3.3.III. */
export const RUGOSITA = {
  A: "Aree urbane con almeno il 15% coperto da edifici alti in media più di 15 m",
  B: "Aree urbane (non di classe A), suburbane, industriali e boschive",
  C: "Aree con ostacoli diffusi (alberi, case, muri, recinzioni)",
  D: "Coste, rive dei laghi, aperta campagna, aree senza ostacoli",
};
/** Fasce di distanza dalla costa della Fig. 3.3.2 (sulla terraferma). */
export const FASCE_COSTA = { "0-10": "entro 10 km dalla costa", "10-40": "da 10 a 40 km dalla costa", oltre: "oltre 40 km dalla costa" };
/** Parametri della Tab. 3.3.II: kr, z0 [m], zmin [m]. */
export const CATEGORIE_ESPOSIZIONE = {
  I: { kr: 0.17, z0: 0.01, zmin: 2 }, II: { kr: 0.19, z0: 0.05, zmin: 4 }, III: { kr: 0.2, z0: 0.1, zmin: 5 }, IV: { kr: 0.22, z0: 0.3, zmin: 8 }, V: { kr: 0.23, z0: 0.7, zmin: 12 },
};
// Fig. 3.3.2, sulla terraferma. Colonne: 0-10 km, 10-40 km, poi oltre 40 km fino a 500 m di quota, fino a 750 m, oltre (zona 6: oltre 500 m una colonna sola).
const FIG_1_5 = { A: ["IV", "IV", "V", "V", "V"], B: ["III", "III", "IV", "IV", "IV"], C: ["*", "III", "III", "IV", "IV"], D: ["II", "II", "II", "III", "**"] };
const FIG_6 = { A: ["III", "IV", "V", "V", "V"], B: ["II", "III", "IV", "IV", "IV"], C: ["II", "III", "III", "IV", "IV"], D: ["I", "II", "II", "III", "III"] };
const FIG_7_8 = { A: "IV", B: "IV", C: "III", D: { 7: "III", 8: "II" } };
/** Categoria di esposizione del sito, Fig. 3.3.2. Entro 40 km dalla costa non dipende dalla quota. */
export function categoriaEsposizione(zona, classe, costa, quota = 0) {
  zona = Number(zona);
  if (!ZONE_VENTO[zona]) errore(`Zona di vento ${zona} sconosciuta (Tab. 3.3.I).`);
  if (!RUGOSITA[classe]) errore(`Classe di rugosità «${classe}» sconosciuta: A, B, C o D (Tab. 3.3.III).`);
  if (!FASCE_COSTA[costa]) errore(`Fascia dalla costa «${costa}» sconosciuta (Fig. 3.3.2).`);
  if (zona === 9) return "I";
  if (zona >= 7) return classe === "D" ? FIG_7_8.D[zona] : FIG_7_8[classe];
  const col = costa === "0-10" ? 0 : costa === "10-40" ? 1 : quota <= 500 ? 2 : quota <= 750 ? 3 : 4;
  const v = (zona === 6 ? FIG_6 : FIG_1_5)[classe][col];
  return v === "*" ? (zona === 5 ? "III" : "II") : v === "**" ? (zona === 1 ? "IV" : "III") : v;
}
/** Coefficiente di ritorno cr [3.3.3]; 1 per TR = 50 anni, come dice la norma. */
export const coefficienteRitorno = (TR) => (TR === 50 ? 1 : TR > 1 ? 0.75 * Math.sqrt(1 - 0.2 * Math.log(-Math.log(1 - 1 / TR))) : errore("Il periodo di ritorno deve essere maggiore di 1 anno."));
/** Coefficiente di esposizione ce(z) [3.3.7], z in m fino a 200 m; sotto zmin vale quello di zmin. */
export function coefficienteEsposizione(categoria, z, ct = 1) {
  const c = CATEGORIE_ESPOSIZIONE[categoria] ?? errore(`Categoria di esposizione «${categoria}» sconosciuta: da I a V.`);
  if (!(z >= 0 && z <= 200)) errore("La formula di ce vale per altezze fino a 200 m (NTC 2018 §3.3.7).");
  const l = Math.log(Math.max(z, c.zmin) / c.z0);
  return c.kr ** 2 * ct * l * (7 + ct * l);
}
/** Velocità e pressione cinetica di riferimento: vb = vb0 ca, vr = vb cr, qr = ½ ρ vr² con ρ = 1,25 kg/m³. */
export function pressioneRiferimento(zona, quota, TR = 50) {
  const z = ZONE_VENTO[zona] ?? errore(`Zona di vento ${zona} sconosciuta (Tab. 3.3.I).`);
  if (!Number.isFinite(quota)) errore("Serve la quota del sito sul livello del mare.");
  const as = Math.min(quota, 1500), ca = as <= z.a0 ? 1 : 1 + z.ks * (as / z.a0 - 1), vb = z.vb0 * ca, cr = coefficienteRitorno(TR), vr = vb * cr, qr = 0.5 * 1.25 * vr ** 2;
  return { ca, vb, cr, vr, qr, passi: [
    passo("Velocità base", `vb = vb,0 ca = ${f(z.vb0)} × ${as <= z.a0 ? `1 = ${f(vb)} m/s (as = ${f(quota)} m ≤ a0 = ${z.a0} m)` : `[1 + ${f(z.ks)} × (${f(as)}/${z.a0} − 1)] = ${f(vb)} m/s`}`, `${NTC} [3.3.1], Tab. 3.3.I, zona ${zona}`),
    passo("Velocità di riferimento", `vr = vb cr = ${f(vb)} × ${f(cr)} = ${f(vr)} m/s (TR = ${f(TR)} anni)`, `${NTC} [3.3.2], [3.3.3]`),
    passo("Pressione cinetica", `qr = ½ × 1,25 × ${f(vr)}² = ${f(qr, 1)} N/m²`, `${NTC} [3.3.6]`)],
  avvisi: quota > 1500 ? ["Quota oltre 1500 m: servono dati locali; il valore a 1500 m è solo il minimo (NTC 2018 §3.3.1)."] : [] };
}
/** Coefficienti globali cpe delle pareti di un edificio rettangolare, Circ. Tab. C3.3.I (d: lato parallelo al vento). */
export function cpePareti(h, d) {
  const r = h / d;
  if (!(r > 0 && r <= 5 + 1e-9)) errore(`h/d = ${f(r)}: i coefficienti della Circolare valgono fino a 5 (Tab. C3.3.I).`);
  return { sopravento: r <= 1 ? 0.7 + 0.1 * r : 0.8, laterali: r <= 0.5 ? -0.5 - 0.8 * r : -0.9, sottovento: r <= 1 ? -0.3 - 0.2 * r : -0.5 - 0.05 * (r - 1) };
}
/**
 * Vento su un edificio a pianta rettangolare con copertura piana: b lato ortogonale al vento, d lato parallelo, h altezza [m].
 * quote: altezze dei solai sul suolo [m]. Ogni solaio prende la fascia di facciata fra le mezzerie degli interpiani; altezza di riferimento
 * ze = h se h ≤ b, altrimenti b fino a quota b e poi la quota del solaio (Circ. §C3.3.8.1.1.1, criterio 2); sottovento ze = h.
 * Le pressioni interne, uguali su pareti opposte, non cambiano la spinta d'insieme. cd = 1 (§3.3.9: edifici regolari fino a 80 m).
 * Restituisce piani [{ z, ze, fascia, pSopra, pSotto }] in kN/m² (pSotto è negativa: tira verso l'esterno) e suolo: fascia che va in fondazione.
 */
export function ventoEdificio({ zona, quota, categoria, b, d, h, quote, TR = 50, ct = 1 }) {
  for (const [k, v] of Object.entries({ b, d, h })) if (!(v > 0)) errore(`La dimensione ${k} dell'edificio deve essere positiva.`);
  const r = pressioneRiferimento(zona, quota, TR), cpe = cpePareti(h, d), ce = (z) => coefficienteEsposizione(categoria, z, ct), qr = r.qr / 1000;
  const c = CATEGORIE_ESPOSIZIONE[categoria], ceH = ce(h), pSotto = qr * ceH * cpe.sottovento;
  const q = [...quote].sort((x, y) => x - y);
  if (!q.length || q[0] <= 0) errore("Servono le quote dei solai sopra il suolo.");
  const piani = q.map((z, i) => {
    const sotto = i ? q[i - 1] : 0, su = i < q.length - 1 ? (q[i + 1] - z) / 2 : 0, ze = h <= b ? h : z <= b ? b : z;
    return { z, ze, fascia: (z - sotto) / 2 + su, ce: ce(ze), pSopra: qr * ce(ze) * cpe.sopravento, pSotto };
  });
  const zeDiversi = [...new Map([...piani, { ze: h, ce: ceH }].map((x) => [x.ze, x.ce])).entries()].sort((x, y) => x[0] - y[0]);
  const passi = [...r.passi,
    passo("Esposizione", `categoria ${categoria}: kr = ${f(c.kr)}, z0 = ${f(c.z0)} m, zmin = ${f(c.zmin)} m`, `${NTC} Tab. 3.3.II`),
    ...zeDiversi.map(([z, v]) => passo(`ce a ze = ${f(z)} m`, `ce = ${f(c.kr)}² × ln(${f(Math.max(z, c.zmin))}/${f(c.z0)}) × [7 + ln(${f(Math.max(z, c.zmin))}/${f(c.z0)})]${ct === 1 ? "" : ` con ct = ${f(ct)}`} = ${f(v)}`, `${NTC} [3.3.7]`)),
    passo("Altezza di riferimento", h <= b ? `h = ${f(h)} m ≤ b = ${f(b)} m → ze = h su tutta la facciata` : `h = ${f(h)} m > b = ${f(b)} m → ze = b fino a quota b, poi la quota di ogni solaio; sottovento ze = h`, `${CIRC} §C3.3.8.1.1`),
    passo("Coefficienti di pressione", `h/d = ${f(h / d)} → sopravento cpe = ${f(cpe.sopravento)}, sottovento cpe = ${f(cpe.sottovento)}`, `${CIRC} Tab. C3.3.I`),
    ...piani.map((x) => passo(`Pressione al solaio a ${f(x.z)} m`, `p = qr ce cpe cd: sopravento ${f(r.qr, 1)} × ${f(x.ce)} × ${f(cpe.sopravento)} × 1 = ${f(1000 * x.pSopra, 1)} N/m², sottovento ${f(1000 * x.pSotto, 1)} N/m²`, `${NTC} [3.3.4]`))];
  // coperture piane (Circ. Tab. C3.3.III): fascia sopravento profonda min(b/2, h) e resto con i due segni
  const copertura = { ze: h, fascia: Math.min(b / 2, h, d), pA: -0.8 * qr * ceH, pB: 0.2 * qr * ceH };
  const avvisi = [...r.avvisi];
  if (h > 80) avvisi.push("Edificio più alto di 80 m: il coefficiente dinamico cd = 1 non basta, serve un'analisi specifica (NTC 2018 §3.3.9).");
  return { ...r, qrk: qr, cpe, ceH, piani, suolo: q[0] / 2, copertura, passi, avvisi };
}
