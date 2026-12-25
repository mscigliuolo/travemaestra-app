// Salvataggio e apertura dei lavori, uguale nelle tre pagine. Un file può arrivare da altri: prima di usarlo si controlla tutto.
// Formato: { programma, tipo, versione, salvato, dati }. Si aprono anche i file senza intestazione delle prime versioni.
export const VERSIONE = 1;
export const TIPI = {
  calcolo: { nome: "un calcolo 2D", pagina: "Calcolo" },
  lavoro: { nome: "un lavoro", pagina: "Lavoro" },
  spazio: { nome: "un modello 3D", pagina: "Spazio 3D" },
};
const LIMITE = 20e6;   // caratteri
const errore = (t) => { throw new Error(t); };
const oggetto = (v) => v !== null && typeof v === "object" && !Array.isArray(v);

/** Testo del file da scaricare. */
export const componiFile = (tipo, dati, ora = new Date()) =>
  JSON.stringify({ programma: "TraveMaestra", tipo, versione: VERSIONE, salvato: ora.toISOString(), dati }, null, 1);

/** «Edificio di via Pò» → «Edificio_di_via_Po.travemaestra.json» */
export const nomeFile = (titolo) =>
  (String(titolo ?? "").normalize("NFD").replace(/[\u0300-\u036f]/g, "").replace(/[^\w-]+/g, "_").replace(/^_+|_+$/g, "").slice(0, 80) || "senza_nome") + ".travemaestra.json";

/** Legge il testo di un file del tipo atteso e ne restituisce i dati controllati; altrimenti spiega che cosa non va. */
export function leggiFile(testo, tipo, nome = "") {
  if (testo.length > LIMITE) errore("Il file è troppo grande.");
  testo = testo.replace(/^\uFEFF/, "");
  if (tipo === "calcolo" && /\.py$/i.test(nome)) return controlla.calcolo({ script: testo });
  let f;
  try { f = JSON.parse(testo); } catch { errore("Il file non si legge: non è un file di TraveMaestra oppure è rovinato."); }
  if (!oggetto(f)) errore("Il file non è di TraveMaestra.");
  let trovato = f.tipo, dati = f.dati;
  if (f.programma !== "TraveMaestra") {   // file delle prime versioni: i dati senza intestazione
    dati = f;
    trovato = Array.isArray(f.piani) && Array.isArray(f.fili) ? "lavoro" : Array.isArray(f.nodi) && Array.isArray(f.elementi) && Array.isArray(f.layers) ? "spazio" : null;
  } else if (!(Number.isInteger(f.versione) && f.versione > 0)) errore("Il file non dice con quale versione è stato salvato.");
  else if (f.versione > VERSIONE) errore("Il file è stato salvato con una versione più recente di TraveMaestra: aggiorna la pagina e riprova.");
  if (!Object.hasOwn(TIPI, trovato ?? "")) errore("Il file non è di TraveMaestra.");
  if (trovato !== tipo) errore(`Questo file contiene ${TIPI[trovato].nome}: aprilo dalla pagina ${TIPI[trovato].pagina}.`);
  if (!oggetto(dati)) errore("Nel file mancano i dati.");
  return controlla[tipo](dati);
}

// --- controlli ---
const LIBERI = new Set(["titolo", "nome", "info", "note"]);   // testi scritti dall'utente: la pagina li mostra come testo
/** Nessun carattere che possa diventare codice della pagina o una riga in più nello script Python. */
function testi(v, dove = "", libero = false) {
  if (typeof v === "string") {
    if (libero !== "info" && /[\u0000-\u001f\u2028\u2029]/.test(v)) errore(`Testo non valido in «${dove}».`);
    if (!libero && /[<>"`\\]/.test(v)) errore(`Testo non valido in «${dove}».`);
  } else if (v !== null && typeof v === "object") for (const [k, x] of Object.entries(v)) {
    if (k === "__proto__" || (!libero && /[<>"`\\\u0000-\u001f]/.test(k))) errore("Il file contiene un nome di campo non valido.");
    testi(x, k, libero || (LIBERI.has(k) ? k : false));
  }
}
const elenco = (d, k) => { const v = d[k] ?? []; if (!Array.isArray(v) || !v.every(oggetto)) errore(`Nel file l'elenco «${k}» non è valido.`); return (d[k] = v); };
const numeri = (e, ...campi) => { for (const k of campi) if (!Number.isFinite(e[k])) errore(`${e.id ?? "Un elemento"}: «${k}» deve essere un numero.`); };
function identificativi(...elenchi) {
  const visti = new Set();
  for (const e of elenchi.flat()) {
    if (typeof e.id !== "string" || !/^[A-Z]\d+$/.test(e.id)) errore("Il file contiene un elemento con un nome non valido.");
    if (visti.has(e.id)) errore(`Nel file ${e.id} compare due volte.`);
    visti.add(e.id);
  }
}
const esiste = (e, k, insieme) => { if (!insieme.has(e[k])) errore(`${e.id ?? "Un carico"}: «${k}» indica ${e[k]}, che nel file non c'è.`); };
const ids = (v) => new Set(v.map((e) => e.id));
const massimo = (v) => Math.max(0, ...v.map((e) => +e.id.slice(1)));

const controlla = {
  calcolo(d) {
    if (typeof d.script !== "string" || !d.script.trim()) errore("Nel file manca lo script.");
    if (d.script.includes("\u0000")) errore("Lo script non è un testo.");
    return { script: d.script.replace(/\r\n?/g, "\n") };
  },
  lavoro(d) {
    testi(d);
    const [piani, fili, pilastri, travi, solai] = ["piani", "fili", "pilastri", "travi", "solai"].map((k) => elenco(d, k));
    if (!piani.length) errore("Nel file non c'è nessun piano.");
    if (typeof (d.titolo ??= "Senza titolo") !== "string") errore("Il titolo non è un testo.");
    for (const k of ["sito", "combinazione", "uso", "esercizio", "clima", "calcolo"]) if (d[k] != null && !oggetto(d[k])) errore(`Nel file «${k}» non è valido.`);
    for (const [k, v] of Object.entries(d.combinazione ?? {})) if (!(Number.isFinite(v) && v > 0)) errore(`Il coefficiente di combinazione ${k} deve essere un numero positivo.`);
    identificativi(piani, fili, pilastri, travi, solai);
    const P = ids(piani), F = ids(fili);
    for (const e of piani) numeri(e, "quota");
    for (const e of fili) numeri(e, "x", "y");
    for (const e of pilastri) { numeri(e, "b", "h"); esiste(e, "filo", F); esiste(e, "piano", P); }
    for (const e of travi) { if (!oggetto(e.sez)) errore(`${e.id}: manca la sezione.`); numeri({ id: e.id, ...e.sez }, "b", "h"); esiste(e, "a", F); esiste(e, "b", F); esiste(e, "piano", P); }
    for (const e of solai) { numeri(e, "x0", "x1", "y0", "y1", "g", "q"); esiste(e, "piano", P); }
    piani.sort((a, b) => a.quota - b.quota);
    d.contatore = Math.max(Number.isInteger(d.contatore) ? d.contatore : 1, 1 + massimo([...piani, ...pilastri, ...travi, ...solai]));   // i nomi nuovi non ripetono i vecchi
    return d;
  },
  spazio(d) {
    testi(d);
    const [nodi, elementi, carichi, layers] = ["nodi", "elementi", "carichi", "layers"].map((k) => elenco(d, k));
    identificativi(nodi, elementi);
    const N = ids(nodi), E = ids(elementi), L = new Set(layers.map((l) => l.nome));
    for (const e of nodi) numeri(e, "x", "y", "z");
    for (const e of elementi) { esiste(e, "i", N); esiste(e, "j", N); esiste(e, "layer", L); if (!oggetto(e.info ??= {})) errore(`${e.id}: le note non sono valide.`); }
    for (const c of carichi) { numeri(c, "q"); esiste(c, "elemento", E); }
    d.contatore = { N: Math.max(d.contatore?.N || 0, massimo(nodi)), E: Math.max(d.contatore?.E || 0, massimo(elementi)) };
    return d;
  },
};

// --- pagina ---
export function scaricaFile(nome, testo) {
  const url = URL.createObjectURL(new Blob([testo], { type: "application/json" }));
  Object.assign(document.createElement("a"), { href: url, download: nome }).click();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}
/** Fa scegliere un file e consegna { nome, testo }. */
export function scegliFile(consegna, accept = ".json,application/json") {
  const i = Object.assign(document.createElement("input"), { type: "file", accept });
  i.onchange = async () => { const f = i.files[0]; if (f) consegna({ nome: f.name, testo: await f.text() }); };
  i.click();
}
