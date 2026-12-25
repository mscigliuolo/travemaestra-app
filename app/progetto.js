// Progetto per piani, come nei programmi professionali: piani e quote, fili fissi, pilastri, travi, solai.
// Il modello di calcolo nasce dal disegno: nodi dove i fili incontrano i piani, aste dagli elementi,
// carichi dei solai ripartiti sulle travi che li sostengono. Funzioni pure, provate in strumenti/prova_progetto.ts.
import { calcestruzzo } from "./materiali.js";
import { CLASSI_LEGNO } from "./legno.js";
import { combinazioniEsercizio } from "./esercizio_ca.js";
import { AZIONI, GAMMA, combinazioniVariabili, elencoCombinazioni } from "./combinazioni.js";
import { norma } from "./normative.js";
import { CATALOGO_PROFILI } from "./profili_catalogo.js";
import { nomeTubo, proprietaTubo } from "./tubi_acciaio.js";
import { nomeAngolare } from "./angolari_acciaio.js";
import { CATALOGO_ANGOLARI } from "./profili_angolari.js";
import { CATALOGO_UPN } from "./profili_upn.js";
import { nomeRettangolare, proprietaRettangolare } from "./tubi_rettangolari.js";
import { nomeSaldato, proprietaSaldato } from "./saldati.js";
import { caricoNeve, categoriaEsposizione, ventoEdificio } from "./azioni.js";

const TOLL = 1e-6;
const arrot = (v) => Math.round(v * 1e6) / 1e6;
const uguale = (a, b) => Math.abs(a - b) <= TOLL;
/** Pesi dell'unità di volume [kN/m³], NTC 2018 Tab. 3.1.I: per il legno il valore alto dell'intervallo. */
export const PESI = { ca: 25, acciaio: 78.5, conifere: 6, latifoglie: 8 };
/** Materiali degli elementi e discipline (come le categorie di un programma BIM). */
export const MATERIALI = { ca: "Calcestruzzo armato", acciaio: "Acciaio", legno: "Legno" };
export const DISCIPLINE = { ca: "Calcestruzzo", acciaio: "Acciaio", legno: "Legno", misto: "Misto" };
/**
 * Profili in acciaio disponibili nel motore: A [cm²], I [cm⁴] attorno all'asse forte, h e b [mm].
 * I primi quattro come in motore/travemaestra/profili.py; gli altri IPE e HE dall'archivio app/profili_catalogo.js, gli UPN da app/profili_upn.js.
 */
export const PROFILI_ACCIAIO = {
  ...Object.fromEntries(Object.entries(CATALOGO_PROFILI).map(([k, p]) => [k, { A: p.cat.A, I: p.cat.Iy, h: p.h, b: p.b }])),
  "IPE 220": { A: 33.37, I: 2772, h: 220, b: 110 },
  "IPE 270": { A: 45.94, I: 5790, h: 270, b: 135 },
  "IPE 330": { A: 62.61, I: 11770, h: 330, b: 160 },
  "HE 200 B": { A: 78.1, I: 5696, h: 200, b: 200 },
  ...Object.fromEntries(Object.entries(CATALOGO_UPN).map(([k, p]) => [k, { A: p.cat.A, I: p.cat.Iy, h: p.h, b: p.b }])),
};
const ELENCO = "ci sono IPE 80-600, HE 100-1000 A, B, M, UPN 50-400, gli angolari come L 100x10, i saldati a I come IS 600x250x8x15 (h, b, tw, tf in mm) e i tubi scritti come CHS 168,3x8, RHS 200x100x8, SHS 100x5 (CFRHS e CFSHS se formati a freddo)";
/** Dati di un profilo per il modello: dall'archivio (anche gli angolari, con I attorno all'asse parallelo all'ala), oppure un tubo scritto come «CHS 168,3x8» o «RHS 200x100x8». */
export function datiProfilo(nome) {
  if (PROFILI_ACCIAIO[nome]) return PROFILI_ACCIAIO[nome];
  const an = nomeAngolare(nome), L = an && CATALOGO_ANGOLARI[an.nome];
  if (L) return { A: L.cat.A, I: L.cat.Iy, h: L.h, b: L.b, angolare: true };
  const sa = nomeSaldato(nome);
  if (sa) { const q = proprietaSaldato(sa); return { A: Math.round(q.A) / 100, I: Math.round(q.Iy / 100) / 100, h: sa.h, b: sa.b }; }
  const re = nomeRettangolare(nome);
  if (re) { const q = proprietaRettangolare(re); return { A: Math.round(q.A) / 100, I: Math.round(q.Iy / 100) / 100, h: re.h, b: re.b, tubo: true }; }
  const tb = nomeTubo(nome);
  if (!tb) return null;
  const q = proprietaTubo(tb.D, tb.t);
  return { A: Math.round(q.A) / 100, I: Math.round(q.I / 100) / 100, h: tb.D, b: tb.D, tubo: true };
}
export const E_ACCIAIO = 210000;   // N/mm², NTC 2018 §11.3.4.1

/** Sezione di calcolo di un pilastro o di una trave secondo il suo materiale: A [m²], I [m⁴], E [kN/m²], peso [kN/m], misure in cm. */
export function sezioneElemento(p, e) {
  const materiale = e.materiale ?? "ca";
  if (materiale === "acciaio") {
    const nome = e.profilo ?? "IPE 270", s = datiProfilo(nome) ?? errore(`Profilo ${nome} non in archivio: ${ELENCO}.`);
    const A = s.A * 1e-4;
    return { nome, materiale, A, I: s.I * 1e-8, E: E_ACCIAIO * 1e3, peso: PESI.acciaio * A, b: s.b / 10, h: s.h / 10, contoPeso: `78,5 × ${s.A} cm² = ${arrot(PESI.acciaio * A)} kN/m` };
  }
  const b = e.sez ? e.sez.b : e.b, h = e.sez ? e.sez.h : e.h, A = b * h * 1e-4, I = b * h ** 3 / 12 * 1e-8;
  if (!(b > 0 && h > 0)) errore(`${e.id}: la sezione deve avere b e h positivi.`);
  if (materiale === "legno") {
    const classe = e.classe ?? p.legno ?? "GL24h", k = CLASSI_LEGNO.find((x) => x.nome === classe) ?? errore(`Classe di legno ${classe} sconosciuta.`);
    const g = classe.startsWith("D") ? PESI.latifoglie : PESI.conifere;
    return { nome: `${b}×${h} ${classe}`, materiale, A, I, E: k.E0 * 1e3, peso: g * A, b, h, contoPeso: `${g} × ${b / 100} × ${h / 100} = ${arrot(g * A)} kN/m` };
  }
  if (materiale !== "ca") errore(`Materiale ${materiale} sconosciuto.`);
  return { nome: `${b}×${h} c.a.`, materiale, A, I, E: calcestruzzo(p.cls).Ecm * 1e3, peso: PESI.ca * A, b, h, contoPeso: `25 × ${b / 100} × ${h / 100} = ${arrot(PESI.ca * A)} kN/m` };
}
const opzioniMateriale = ({ materiale = "ca", profilo, classe } = {}) => {
  if (!MATERIALI[materiale]) errore(`Materiale ${materiale} sconosciuto: ca, acciaio o legno.`);
  if (materiale === "acciaio" && profilo && !datiProfilo(profilo)) errore(`Profilo ${profilo} non in archivio: ${ELENCO}.`);
  return { materiale, ...(materiale === "acciaio" ? { profilo: profilo ?? "IPE 270" } : {}), ...(materiale === "legno" && classe ? { classe } : {}) };
};

/** Tipi di costruzione e vita nominale minima VN in anni: NTC 2018 Tab. 2.4.I. */
export const TIPI_COSTRUZIONE = [
  { tipo: 1, nome: "Costruzioni temporanee e provvisorie", VN: 10 },
  { tipo: 2, nome: "Costruzioni con livelli di prestazioni ordinari", VN: 50 },
  { tipo: 3, nome: "Costruzioni con livelli di prestazioni elevati", VN: 100 },
];
/** Coefficiente d'uso CU per classe d'uso: NTC 2018 §2.4.2 e Tab. 2.4.II. */
export const CLASSI_USO = {
  I: { CU: 0.7, nome: "Presenza solo occasionale di persone, edifici agricoli" },
  II: { CU: 1.0, nome: "Normali affollamenti, industrie non pericolose" },
  III: { CU: 1.5, nome: "Affollamenti significativi, industrie pericolose" },
  IV: { CU: 2.0, nome: "Funzioni pubbliche o strategiche importanti" },
};
/** Periodo di riferimento per l'azione sismica VR = VN · CU [2.4.1]. VN non può scendere sotto il minimo del tipo. */
export function periodoRiferimento({ tipo = 2, VN = null, classe = "II" } = {}) {
  const t = TIPI_COSTRUZIONE.find((x) => x.tipo === Number(tipo)) ?? errore("Tipo di costruzione 1, 2 o 3.");
  const u = CLASSI_USO[classe] ?? errore("Classe d'uso I, II, III o IV.");
  const vn = VN == null ? t.VN : Number(VN);
  if (!(vn >= t.VN)) errore(`Per il tipo ${t.tipo} la vita nominale non può essere minore di ${t.VN} anni (Tab. 2.4.I).`);
  return { VN: vn, CU: u.CU, VR: vn * u.CU };
}

/** Dati generali del lavoro, come escono dalla procedura guidata. */
export function nuovoProgetto({ titolo = "Nuovo lavoro", norma = "NTC 2018", cls = "C25/30", acciaio = "B450C",
  sito = { nome: "", lat: null, lon: null, quota: 0, nord: 0, crs: "EPSG:6707", est: 0, nordM: 0 },
  combinazione = { G: 1.3, Q: 1.5 }, uso = { tipo: 2, VN: 50, classe: "II" }, legno = "GL24h", carpenteria = "S275", esercizio = ESERCIZIO_BASE, clima = null } = {}) {
  calcestruzzo(cls);   // controlla che la classe esista
  periodoRiferimento(uso); combinazioniEsercizio(esercizio.categoria);
  return {
    titolo, norma, cls, acciaio, legno, carpenteria, sito: { ...sito }, combinazione: { ...combinazione }, uso: { ...uso }, esercizio: { ...esercizio }, ...(clima ? { clima } : {}),
    piani: [{ id: "P0", nome: "Fondazione", quota: 0 }],
    fili: [], pilastri: [], travi: [], solai: [], contatore: 1,
  };
}
const nuovoId = (p, prefisso) => `${prefisso}${p.contatore++}`;
const errore = (t) => { throw new Error(t); };

// --- piani e fili fissi ---
export function aggiungiPiano(p, nome, quota) {
  if (!Number.isFinite(quota)) errore("La quota del piano deve essere un numero.");
  if (p.piani.some((x) => uguale(x.quota, quota))) errore(`Esiste già un piano a quota ${quota} m.`);
  const piano = { id: nuovoId(p, "P"), nome: nome || `Piano a ${quota} m`, quota };
  p.piani.push(piano); p.piani.sort((a, b) => a.quota - b.quota);
  return piano;
}
export const piano = (p, id) => p.piani.find((x) => x.id === id) ?? errore(`Piano ${id} inesistente.`);
export const pianoSotto = (p, id) => { const i = p.piani.findIndex((x) => x.id === id); return i > 0 ? p.piani[i - 1] : null; };

export function aggiungiFilo(p, x, y) {
  if (!Number.isFinite(x) || !Number.isFinite(y)) errore("Le coordinate del filo devono essere numeri.");
  const c = p.fili.find((f) => uguale(f.x, x) && uguale(f.y, y));
  if (c) return c;
  const f = { id: `F${p.fili.length + 1}`, x: arrot(x), y: arrot(y) };
  p.fili.push(f);
  return f;
}
export const filo = (p, id) => p.fili.find((x) => x.id === id) ?? errore(`Filo ${id} inesistente.`);
/** Griglia di fili alle ascisse xs e ordinate ys (in metri, assolute). */
export const grigliaFili = (p, xs, ys) => ys.flatMap((y) => xs.map((x) => aggiungiFilo(p, x, y)));

// --- elementi ---
/** Pilastro sul filo, dal piano sotto fino al piano indicato. Sezione b × h in cm. */
export function pilastro(p, idFilo, idPiano, { b = 30, h = 30, ...mat } = {}) {
  filo(p, idFilo);
  if (!pianoSotto(p, idPiano)) errore("Un pilastro va dal piano sotto a quello scelto: sotto la fondazione non c'è niente.");
  if (p.pilastri.some((e) => e.filo === idFilo && e.piano === idPiano)) errore(`Sul filo ${idFilo} c'è già un pilastro a questo piano.`);
  const e = { id: nuovoId(p, "C"), filo: idFilo, piano: idPiano, b, h, ...opzioniMateriale(mat) };
  p.pilastri.push(e);
  return e;
}
/** Trave fra due fili, alla quota del piano. Sezione b × h in cm. */
export function trave(p, idA, idB, idPiano, { b = 30, h = 50, ...mat } = {}) {
  if (idA === idB) errore("Una trave unisce due fili diversi.");
  filo(p, idA); filo(p, idB); piano(p, idPiano);
  const stessa = (e) => e.piano === idPiano && ((e.a === idA && e.b === idB) || (e.a === idB && e.b === idA));
  if (p.travi.some(stessa)) errore(`Fra ${idA} e ${idB} c'è già una trave a questo piano.`);
  const e = { id: nuovoId(p, "T"), a: idA, b: idB, piano: idPiano, sez: { b, h }, ...opzioniMateriale(mat) };
  p.travi.push(e);
  return e;
}
/**
 * Solaio rettangolare fra i fili di due angoli opposti. Orditura "x" o "y": la direzione in cui corrono i travetti.
 * g = permanenti portati più peso proprio del solaio, q = variabile, in kN/m².
 */
/**
 * Solaio con i carichi in kN/m²: g permanente strutturale (G1, e i portati ben definiti: Tab. 2.6.I, nota 1), g2 permanente non strutturale,
 * q carico d'uso con la sua categoria (se manca, quella delle Preferenze), neve carico neve in copertura già calcolato (§3.4).
 */
export function solaio(p, idA, idB, idPiano, { g = 5, q = 2, orditura = "x", g2 = 0, categoria = "", neve = 0 } = {}) {
  const A = filo(p, idA), B = filo(p, idB); piano(p, idPiano);
  if (uguale(A.x, B.x) || uguale(A.y, B.y)) errore("I due fili devono essere angoli opposti di un rettangolo.");
  if (!["x", "y"].includes(orditura)) errore('Orditura "x" oppure "y".');
  if (![g, q, g2, neve].every((v) => v >= 0)) errore("I carichi del solaio devono essere numeri non negativi.");
  if (categoria && AZIONI[categoria]?.gruppo !== "carichi d'uso") errore(`Categoria ${categoria} sconosciuta: da A a H (Tab. 2.5.I).`);
  const e = { id: nuovoId(p, "S"), piano: idPiano, x0: Math.min(A.x, B.x), x1: Math.max(A.x, B.x), y0: Math.min(A.y, B.y), y1: Math.max(A.y, B.y), g, q, orditura, ...(g2 ? { g2 } : {}), ...(categoria ? { categoria } : {}), ...(neve ? { neve } : {}) };
  p.solai.push(e);
  return e;
}
export function elimina(p, id) {
  for (const k of ["pilastri", "travi", "solai"]) {
    const i = p[k].findIndex((e) => e.id === id);
    if (i >= 0) return p[k].splice(i, 1)[0];
  }
  errore(`Elemento ${id} inesistente.`);
}
/** Copia pilastri, travi e solai di un piano su un altro (comando «copia a piani»). */
export function copiaPiano(p, da, a) {
  piano(p, da); piano(p, a);
  if (da === a) errore("Scegli due piani diversi.");
  let n = 0;
  for (const e of p.pilastri.filter((x) => x.piano === da)) { try { pilastro(p, e.filo, a, e); n++; } catch { /* già presente */ } }
  for (const e of p.travi.filter((x) => x.piano === da)) { try { trave(p, e.a, e.b, a, { ...e.sez, materiale: e.materiale, profilo: e.profilo, classe: e.classe }); n++; } catch { /* già presente */ } }
  for (const e of p.solai.filter((x) => x.piano === da)) { p.solai.push({ ...e, id: nuovoId(p, "S"), piano: a }); n++; }
  return n;
}
/** Edificio di partenza: campate in x e y (m), altezze di interpiano (m). */
export function edificioTipo(p, { lx = [5, 5], ly = [4.5], h = [3.2, 3], materiale = "ca" } = {}) {
  const tipo = { ca: [{}, {}, { b: 30, h: 40 }], acciaio: [{ materiale, profilo: "HE 200 B" }, { materiale, profilo: "IPE 330" }, { materiale, profilo: "IPE 270" }], legno: [{ materiale, b: 24, h: 24 }, { materiale, b: 20, h: 44 }, { materiale, b: 16, h: 36 }] }[materiale === "misto" ? "ca" : materiale];
  if (!tipo) errore("Materiale: ca, acciaio, legno o misto.");
  const cum = (v) => v.reduce((s, d) => [...s, arrot(s.at(-1) + d)], [0]);
  const X = cum(lx), Y = cum(ly);
  grigliaFili(p, X, Y);
  let quota = 0;
  h.forEach((d, i) => { quota = arrot(quota + d); aggiungiPiano(p, i === h.length - 1 ? "Copertura" : `Piano ${i + 1}`, quota); });
  for (const pi of p.piani.slice(1)) {
    for (const f of p.fili) pilastro(p, f.id, pi.id, tipo[0]);
    const idDi = (x, y) => p.fili.find((f) => uguale(f.x, x) && uguale(f.y, y)).id;
    for (const y of Y) for (let i = 0; i < X.length - 1; i++) trave(p, idDi(X[i], y), idDi(X[i + 1], y), pi.id, { ...tipo[1], ...(materiale === "misto" ? { materiale: "acciaio", profilo: "IPE 330" } : {}) });
    for (const x of X) for (let j = 0; j < Y.length - 1; j++) trave(p, idDi(x, Y[j]), idDi(x, Y[j + 1]), pi.id, materiale === "misto" ? { materiale: "legno", b: 16, h: 36 } : tipo[2]);
    for (let i = 0; i < X.length - 1; i++) for (let j = 0; j < Y.length - 1; j++) solaio(p, idDi(X[i], Y[j]), idDi(X[i + 1], Y[j + 1]), pi.id, { orditura: "y" });
  }
  return p;
}

// --- dal disegno al modello di calcolo ---
/** Estremi di una trave in coordinate. */
const estremi = (p, t) => { const A = filo(p, t.a), B = filo(p, t.b); return { A, B, z: piano(p, t.piano).quota }; };

// --- azioni e coefficienti ---
/** γG2 sfavorevole e favorevole (Tab. 2.6.I, colonna A1); null se la norma del lavoro non distingue G2: allora sta insieme a G1. */
export function coefficientiG2(p) {
  if (p.combinazione.G2 != null) return [p.combinazione.G2, GAMMA.A1.G2[1]];
  return p.norma === "NTC 2018" ? GAMMA.A1.G2 : null;
}
/**
 * Azioni variabili presenti nei solai: id è il suffisso dei casi di carico ("" per la categoria delle Preferenze, altrimenti la categoria o la neve).
 * Con una norma diversa dalle NTC i ψ0 non si applicano: una sola azione con tutti i variabili a γQ.
 */
export function azioniProgetto(p) {
  const base = esercizioDi(p).categoria, id = new Set();
  for (const s of p.solai) for (const c of Object.keys(variabiliSolaio(p, s))) id.add(c);
  if (haVento(p)) id.add("vento");
  return [...id].sort((a, b) => ordineAzioni.indexOf(a) - ordineAzioni.indexOf(b)).map((k) => ({ id: k, tipo: k || base }));
}
const ordineAzioni = ["", ...Object.keys(AZIONI)];
function variabiliSolaio(p, s) {
  const base = esercizioDi(p).categoria, out = {};
  if (s.q > 0) out[(s.categoria ?? base) === base ? "" : s.categoria] = s.q;
  if (s.neve > 0) out[(p.sito?.quota ?? 0) > 1000 ? "neveAlta" : "neve"] = s.neve;
  return out;
}
// --- neve e vento (app/azioni.js) dai dati del sito: p.clima = { neve: { zona, esposizione, falde, trattenuta }, vento: { zona, classe, costa, categoria } } ---
/** I quattro versi del vento: sono casi di carico che si escludono a vicenda. */
export const VERSI_VENTO = { ventoXp: { dir: "x", segno: 1, nome: "vento +x" }, ventoXm: { dir: "x", segno: -1, nome: "vento −x" }, ventoYp: { dir: "y", segno: 1, nome: "vento +y" }, ventoYm: { dir: "y", segno: -1, nome: "vento −y" } };
const haVento = (p) => p.norma === "NTC 2018" && p.clima?.vento != null;
/** Ogni combinazione con il vento diventa quattro, una per verso (gli altri tre a zero). */
function versiVento(combi) {
  const versi = Object.keys(VERSI_VENTO);
  return combi.flatMap((c) => {
    if (c.k.vento == null) return [c];
    const { vento, ...k } = c.k, zero = Object.fromEntries(versi.map((v) => [v, 0]));
    return vento === 0 ? [{ ...c, k: { ...k, ...zero } }] : versi.map((v) => ({ ...c, verso: v, k: { ...k, ...zero, [v]: vento } }));
  });
}
/** Carico neve in copertura dai dati del sito (§3.4); null se la zona non è scelta. */
export const neveProgetto = (p) => p.norma === "NTC 2018" && p.clima?.neve ? caricoNeve({ ...p.clima.neve, quota: p.sito?.quota ?? 0 }) : null;
/** Solai di copertura: quelli non coperti per intero dai solai di un piano più alto. */
export function solaiCopertura(p) {
  const quota = (s) => piano(p, s.piano).quota, lato = (a0, a1, b0, b1) => Math.max(0, Math.min(a1, b1) - Math.max(a0, b0));
  return p.solai.filter((s) => !p.piani.some((q) => q.quota > quota(s) + TOLL
    && p.solai.filter((t) => t.piano === q.id).reduce((A, t) => A + lato(s.x0, s.x1, t.x0, t.x1) * lato(s.y0, s.y1, t.y0, t.y1), 0) >= (s.x1 - s.x0) * (s.y1 - s.y0) - TOLL));
}
/** Scrive la neve calcolata nei solai di copertura; restituisce i solai cambiati e il valore [kN/m²]. */
export function applicaNeve(p) {
  const n = neveProgetto(p) ?? errore("Scegli prima la zona di neve nelle Preferenze, scheda Neve e vento."), qs = Math.round(n.qs * 1000) / 1000, solai = solaiCopertura(p);
  if (!solai.length) errore("Non ci sono solai di copertura.");
  for (const s of solai) { if (qs > 0) s.neve = qs; else delete s.neve; }
  return { qs, solai: solai.map((s) => s.id) };
}
/**
 * Vento sull'edificio (§3.3) e forze sui telai piani. Ogni telaio parallelo al vento prende la facciata fino a metà della distanza dai telai vicini;
 * a ogni solaio la pressione sopravento va sul nodo della facciata investita, la depressione sul nodo opposto. Mezzo interpiano terreno va in fondazione.
 * Dimensioni fra gli assi dei fili; il suolo è alla quota del primo piano della lista (la fondazione).
 * Restituisce { categoria, x, y, note }; x e y: ventoEdificio più b, d, h, forze = [{ telaio (valore), z, larghezza, a0, a1, Fsopra, Fsotto }] e totale [kN].
 */
export function ventoProgetto(p) {
  if (!haVento(p)) return null;
  const v = p.clima.vento, quota = p.sito?.quota ?? 0, categoria = v.categoria || categoriaEsposizione(v.zona, v.classe, v.costa, quota);
  const m = modelloCalcolo(p), suolo = p.piani[0].quota, tutti = telai(p), out = { categoria, note: [] };
  const quote = [...new Set(m.nodi.map((n) => arrot(n.z - suolo)))].filter((z) => z > TOLL).sort((a, b) => a - b);
  if (!quote.length) return { ...out, note: ["Vento: disegna prima pilastri e travi."] };
  const campo = (nn, c) => [Math.min(...nn.map((n) => n[c])), Math.max(...nn.map((n) => n[c]))];
  // un nodo sta nel telaio se lo tocca un'asta tutta nel piano del telaio
  const nelTelaio = (n, coord) => m.aste.some((a) => (a.i === n.id || a.j === n.id) && uguale(m.nodi[a.i - 1][coord], m.nodi[a.j - 1][coord]));
  for (const [dir, coord] of [["x", "y"], ["y", "x"]]) {
    const [b0, b1] = campo(m.nodi, coord), [d0, d1] = campo(m.nodi, dir), b = b1 - b0, d = d1 - d0, h = quote.at(-1);
    if (!(b > TOLL && d > TOLL)) { out.note.push(`Vento in direzione ${dir}: la pianta non ha due dimensioni, manca la facciata da cui prendere il carico.`); continue; }
    if (h > 5 * d) { out.note.push(`Vento in direzione ${dir}: h supera 5 volte la profondità, i coefficienti della Circolare non valgono: il carico non è calcolato.`); continue; }
    const e = ventoEdificio({ zona: v.zona, quota, categoria, b, d, h, quote }), forze = [];
    for (const pi of e.piani) {
      const alPiano = m.nodi.filter((n) => uguale(n.z - suolo, pi.z));
      const qui = tutti.filter((t) => t.direzione === dir).map((t) => ({ t, nn: alPiano.filter((n) => uguale(n[coord], t.valore) && nelTelaio(n, coord)) })).filter((x) => x.nn.length > 1);
      if (!qui.length) { out.note.push(`Vento in direzione ${dir}: a ${arrot(pi.z)} m non ci sono telai che lo portino, il carico va perso.`); continue; }
      const [q0, q1] = campo(alPiano, coord), [r0, r1] = campo(alPiano, dir);
      if (![[q0, b0], [q1, b1], [r0, d0], [r1, d1]].every(([a, c]) => uguale(a, c))) out.note.push(`Vento in direzione ${dir}: a ${arrot(pi.z)} m la pianta è diversa da quella d'ingombro. I coefficienti valgono per edifici rettangolari regolari (Circ. §C3.3.8.1).`);
      qui.forEach(({ t, nn }, i) => {
        const da = i ? (qui[i - 1].t.valore + t.valore) / 2 : b0, a = i < qui.length - 1 ? (t.valore + qui[i + 1].t.valore) / 2 : b1, larghezza = a - da, [a0, a1] = campo(nn, dir);
        forze.push({ telaio: t.valore, z: pi.z, quota: nn[0].z, larghezza, a0, a1, Fsopra: pi.pSopra * pi.fascia * larghezza, Fsotto: -pi.pSotto * pi.fascia * larghezza });
      });
    }
    out[dir] = { ...e, b, d, h, forze, totale: forze.reduce((s, x) => s + x.Fsopra + x.Fsotto, 0) };
    out.note.push(...e.avvisi);
  }
  out.note = [...new Set(out.note)];
  return out;
}

const combinaSLU = (p, azioni) => p.norma === "NTC 2018" ? versiVento(combinazioniVariabili("fondamentale", azioni, p.combinazione.Q))
  : [{ dominante: null, k: Object.fromEntries(azioni.map((a) => [a.id, p.combinazione.Q])) }];
/** Combinazioni [2.5.1]-[2.5.7] del lavoro, scritte per esteso (con i γ delle Preferenze). */
export const combinazioniProgetto = (p) => elencoCombinazioni({ g2: p.solai.some((s) => s.g2 > 0), azioni: azioniProgetto(p),
  gamma: { G1: [p.combinazione.G, 1], G2: coefficientiG2(p) ?? [p.combinazione.G, 1], Q: p.combinazione.Q } });
/** Carico delle masse sismiche [kN], G1 + G2 + Σψ2 Q [2.5.7], su tutto il modello. */
export function pesoSismico(p) {
  const m = modelloCalcolo(p), k = combinazioniVariabili("sismica", azioniProgetto(p))[0].k;
  return m.aste.reduce((s, a) => s + (a.g + a.g2 + Object.entries(a.qc).reduce((t, [c, v]) => t + k[c] * v, 0)) * lunghezza(m, a), 0);
}
const lunghezza = (m, a) => { const A = m.nodi[a.i - 1], B = m.nodi[a.j - 1]; return Math.hypot(B.x - A.x, B.y - A.y, B.z - A.z); };

/**
 * Carichi dei solai sulle travi. Un solaio ordito in x scarica sulle travi parallele a y lungo i suoi lati x0 e x1,
 * ognuna per metà della luce dei travetti (schema di travetti appoggiati). Restituisce per trave g (G1), g2, q (tutti i variabili)
 * e qc (variabili per azione) in kN/m con il conto. Se la norma non distingue G2, g2 finisce in g.
 */
export function ripartizione(p) {
  const out = new Map(p.travi.map((t) => [t.id, { g: 0, g2: 0, q: 0, qc: {}, area: 0, conti: [] }])), separa = coefficientiG2(p) != null;
  const note = [];
  for (const s of p.solai) {
    const luce = s.orditura === "x" ? s.x1 - s.x0 : s.y1 - s.y0, larghezza = luce / 2;
    const lati = s.orditura === "x" ? [s.x0, s.x1] : [s.y0, s.y1];
    let trovate = 0;
    for (const t of p.travi.filter((x) => x.piano === s.piano)) {
      const { A, B } = estremi(p, t);
      // la trave deve essere parallela ai lati di appoggio, su uno di essi, dentro il solaio
      const ok = s.orditura === "x"
        ? uguale(A.x, B.x) && lati.some((v) => uguale(v, A.x)) && Math.min(A.y, B.y) >= s.y0 - TOLL && Math.max(A.y, B.y) <= s.y1 + TOLL
        : uguale(A.y, B.y) && lati.some((v) => uguale(v, A.y)) && Math.min(A.x, B.x) >= s.x0 - TOLL && Math.max(A.x, B.x) <= s.x1 + TOLL;
      if (!ok) continue;
      trovate++;
      const r = out.get(t.id);
      const g2 = s.g2 ?? 0, neve = s.neve ?? 0;
      if (s.q > 0) r.area += larghezza * Math.hypot(B.x - A.x, B.y - A.y);
      r.g += s.g * larghezza; r.q += s.q * larghezza + neve * larghezza;
      if (g2) r[separa ? "g2" : "g"] += g2 * larghezza;
      for (const [c, v] of Object.entries(variabiliSolaio(p, s))) r.qc[c] = (r.qc[c] ?? 0) + v * larghezza;
      r.conti.push(`${s.id}: luce dei travetti ${arrot(luce)} m, metà = ${arrot(larghezza)} m → g = ${s.g} × ${arrot(larghezza)} = ${arrot(s.g * larghezza)} kN/m, q = ${s.q} × ${arrot(larghezza)} = ${arrot(s.q * larghezza)} kN/m`
        + (s.categoria ? ` (categoria ${s.categoria})` : "") + (g2 ? `, g2 = ${g2} × ${arrot(larghezza)} = ${arrot(g2 * larghezza)} kN/m` : "") + (neve ? `, neve = ${neve} × ${arrot(larghezza)} = ${arrot(neve * larghezza)} kN/m` : ""));
    }
    if (trovate < 2) note.push({ testo: `Il solaio ${s.id} non ha travi su entrambi i lati di appoggio: il suo carico va in parte perso.`, elementi: [s.id] });
  }
  return { carichi: out, note };
}

/** Modello di calcolo 3D: nodi, aste e carichi in kN e m, con note che indicano gli elementi. */
export function modelloCalcolo(p) {
  const nodi = [], aste = [], note = [];
  const nodoDi = (f, z) => {
    let n = nodi.find((k) => k.filo === f.id && uguale(k.z, z));
    if (!n) { n = { id: nodi.length + 1, filo: f.id, x: f.x, y: f.y, z, vincolo: uguale(z, p.piani[0].quota) ? "incastro" : "libero" }; nodi.push(n); }
    return n;
  };
  for (const c of p.pilastri) {
    const f = filo(p, c.filo), sotto = pianoSotto(p, c.piano);
    aste.push({ id: aste.length + 1, elemento: c.id, tipo: "pilastro", i: nodoDi(f, sotto.quota).id, j: nodoDi(f, piano(p, c.piano).quota).id, sez: sezioneElemento(p, c), g: sezioneElemento(p, c).peso, g2: 0, q: 0, qc: {} });
  }
  const { carichi, note: noteSolai } = ripartizione(p);
  note.push(...noteSolai);
  for (const t of p.travi) {
    const { A, B, z } = estremi(p, t), r = carichi.get(t.id), sez = sezioneElemento(p, t), pp = sez.peso;
    aste.push({ id: aste.length + 1, elemento: t.id, tipo: "trave", i: nodoDi(A, z).id, j: nodoDi(B, z).id, sez, g: pp + r.g, g2: r.g2, q: r.q, qc: r.qc, area: r.area,
      conti: [`peso proprio (${MATERIALI[sez.materiale]}): ${sez.contoPeso}`, ...r.conti] });
  }
  // nodi di piano senza pilastro sotto né sopra: la trave appoggia su un'altra trave
  for (const n of nodi) {
    const conAste = aste.filter((a) => a.i === n.id || a.j === n.id);
    if (!conAste.some((a) => a.tipo === "pilastro") && n.vincolo === "libero") note.push({ testo: `Il nodo sul filo ${n.filo} a quota ${n.z} m non ha pilastri: la trave appoggia su un'altra trave o è a sbalzo.`, elementi: conAste.map((a) => a.elemento) });
  }
  for (const n of nodi) {
    const mats = new Set(aste.filter((a) => a.i === n.id || a.j === n.id).map((a) => a.sez.materiale));
    if (mats.size > 1) note.push({ testo: `Nodo ${n.id} sul filo ${n.filo} a quota ${n.z} m: si incontrano ${[...mats].map((m) => MATERIALI[m].toLowerCase()).join(" e ")}. Nel modello il nodo è un incastro perfetto: nella realtà va progettato il collegamento.`, elementi: aste.filter((a) => a.i === n.id || a.j === n.id).map((a) => a.elemento) });
  }
  if (!p.pilastri.length) note.push({ testo: "Non ci sono pilastri: la struttura non sta in piedi.", elementi: [] });
  return { nodi, aste, note };
}

/** Allineamenti di travi che formano telai piani: y = costante (direzione x) e x = costante (direzione y). */
export function telai(p) {
  const m = modelloCalcolo(p), nodo = (id) => m.nodi[id - 1], out = [];
  for (const [dir, coord] of [["x", "y"], ["y", "x"]]) {
    const valori = new Set(m.aste.filter((a) => a.tipo === "trave" && uguale(nodo(a.i)[coord], nodo(a.j)[coord]) && !uguale(nodo(a.i)[dir], nodo(a.j)[dir])).map((a) => nodo(a.i)[coord]));
    for (const v of [...valori].sort((a, b) => a - b)) out.push({ direzione: dir, valore: v, nome: `Telaio ${coord} = ${v} m` });
  }
  return out;
}

/**
 * Script Python del telaio piano scelto, per il motore 2D: ascissa lungo la direzione del telaio, z in verticale.
 * combinazione: coefficienti dei casi G, G2 e Q (se manca, la fondamentale con la prima azione dominante; le altre restano in un commento);
 * nome: etichetta della combinazione nel commento. Con più azioni variabili ognuna è un caso: Q, Q_H, Q_neve…
 * inviluppo: il variabile di ogni trave è un caso a sé (Q_id) e lo script stampa i valori di ogni caso calcolato da solo,
 * in PARTI_INVILUPPO + 1 sezioni per asta, per l'inviluppo per sovrapposizione degli effetti.
 */
export function scriptTelaio(p, { direzione, valore }, { combinazione = null, nome = "Combinazione fondamentale SLU (NTC 2018 §2.5.3)", inviluppo = false } = {}) {
  const m = modelloCalcolo(p), nodo = (id) => m.nodi[id - 1], coord = direzione === "x" ? "y" : "x";
  const dentro = (a) => uguale(nodo(a.i)[coord], valore) && uguale(nodo(a.j)[coord], valore);
  const aste = m.aste.filter(dentro).filter((a) => !(a.tipo === "trave" && uguale(nodo(a.i)[direzione], nodo(a.j)[direzione])));
  if (!aste.length) errore(`Nessuna asta nel telaio ${coord} = ${valore} m.`);
  const pt = (n) => `(${arrot(n[direzione])}, ${arrot(n.z)})`;
  const sezioni = [...new Map(aste.map((a) => [a.sez.nome, a.sez])).values()];
  const nomeSez = (s) => "s_" + s.nome.replace(/[^A-Za-z0-9]+/g, "_").replace(/_$/, "");
  const righe = [
    "from travemaestra import Modello, Sezione", "",
    `# ${p.titolo}: telaio ${coord} = ${valore} m. Materiali: ${[...new Set(aste.map((a) => MATERIALI[a.sez.materiale]))].join(", ")}.`,
    "# E: calcestruzzo Ecm (NTC 2018 [11.2.5]); acciaio 210 000 N/mm²; legno E0,mean della classe.",
    "# Carichi: G = peso proprio + solai, Q = variabili dei solai, ripartiti per metà luce dei travetti.",
    `m = Modello(${JSON.stringify(`${p.titolo} · telaio ${coord} = ${valore} m`)})`,
    ...sezioni.map((s) => `${nomeSez(s)} = Sezione(${JSON.stringify(s.nome)}, ${arrot(s.A)}, ${s.I.toExponential(6)}, ${Math.round(s.E)})`), "",
  ];
  for (const a of aste) {
    righe.push(`${a.elemento.toLowerCase()} = m.asta(${pt(nodo(a.i))}, ${pt(nodo(a.j))}, ${nomeSez(a.sez)}, nome=${JSON.stringify(a.elemento)})`);
    // peso proprio e solai per le travi; peso proprio per i pilastri (carico verticale per metro di asta)
    if (a.g) righe.push(`m.carico_distribuito(${a.elemento.toLowerCase()}, ${-arrot(a.g)}, caso="G")`);
    if (a.g2) righe.push(`m.carico_distribuito(${a.elemento.toLowerCase()}, ${-arrot(a.g2)}, caso="G2")`);
    for (const [c, v] of Object.entries(a.qc)) if (v) righe.push(`m.carico_distribuito(${a.elemento.toLowerCase()}, ${-arrot(v)}, caso="${inviluppo ? casoQ(a.elemento, c) : "Q" + (c && "_" + c)}")`);
  }
  const forzeVento = (ventoProgetto(p)?.[direzione]?.forze ?? []).filter((x) => uguale(x.telaio, valore)), versi = Object.keys(VERSI_VENTO).filter((k) => VERSI_VENTO[k].dir === direzione);
  const casoVento = (k) => inviluppo ? casoQ("facciata", k) : "Q_" + k;
  for (const k of versi) for (const x of forzeVento) {
    const su = VERSI_VENTO[k].segno > 0, z = arrot(x.quota);   // con il vento verso + la facciata investita è quella con l'ascissa minore
    righe.push(`m.forza_nodo((${arrot(su ? x.a0 : x.a1)}, ${z}), fx=${arrot((su ? 1 : -1) * x.Fsopra)}, caso="${casoVento(k)}")`, `m.forza_nodo((${arrot(su ? x.a1 : x.a0)}, ${z}), fx=${arrot((su ? 1 : -1) * x.Fsotto)}, caso="${casoVento(k)}")`);
  }
  const haG2 = aste.some((a) => a.g2), presenti = azioniProgetto(p).filter((z) => aste.some((a) => a.qc[z.id]) || (z.id === "vento" && forzeVento.length));
  const idCasi = presenti.flatMap((z) => z.id === "vento" ? versi : [z.id]);
  if (haG2 || presenti.some((z) => z.id)) righe.splice(righe.findIndex((x) => x.startsWith("# Carichi:")) + 1, 0,
    `# ${[...(haG2 ? ["G2 = permanenti non strutturali"] : []), ...presenti.filter((z) => z.id).map((z) => z.id === "vento" ? `suffissi _${versi.join(" e _")} = vento nei due versi (NTC 2018 §3.3), forze sui nodi di facciata` : `suffisso _${z.id} = ${AZIONI[z.tipo].nome}`)].join("; ")}.`);
  const base = new Set(aste.flatMap((a) => [a.i, a.j]).filter((id) => nodo(id).vincolo === "incastro"));
  if (!base.size) errore("Il telaio non tocca la fondazione: manca almeno un pilastro al primo piano.");
  for (const id of base) righe.push(`m.vincolo(${pt(nodo(id))}, "incastro")`);
  if (inviluppo) {
    const casi = ["G", ...(haG2 ? ["G2"] : []), ...aste.flatMap((a) => Object.keys(a.qc).filter((k) => a.qc[k]).map((k) => casoQ(a.elemento, k))), ...(forzeVento.length ? versi.map(casoVento) : [])], c = coefficientiInviluppo(p);
    righe.push("", `# Inviluppo SLU (${c.rif}): ogni caso calcolato da solo, con coefficiente 1. La pagina combina in ogni sezione`,
      `# γG = ${c.G.join(" oppure ")} e γQ = ${c.Q} sulle sole travi il cui variabile peggiora l'effetto (disposizione a scacchiera).`,
      ...(haG2 ? [`# γG2 = ${c.G2.join(" oppure ")} sui permanenti non strutturali.`] : []),
      ...(c.combi.length > 1 ? [`# Azioni variabili dominanti a turno: ${[...new Set(c.combi.map((k) => k.dominante))].join(", ")}; le altre con ψ0 (Tab. 2.5.I).`] : []),
      "import json", `casi = ${JSON.stringify(casi)}`, "ris = {c: m.calcola({c: 1}) for c in casi}",
      `valori = {c: {a.nome: [[x, *ris[c].sollecitazioni(a, x), *ris[c].spostamento(a, x)[::-1]] for x in (a.L * k / ${PARTI_INVILUPPO} for k in range(${PARTI_INVILUPPO + 1}))] for a in m.aste} for c in casi}`,
      'print("INVILUPPO " + json.dumps({"casi": valori, "equilibrio": {c: ris[c].errore_equilibrio for c in casi}}))');
    combinazione = Object.fromEntries(casi.map((k) => [k, k === "G" ? c.G[0] : k === "G2" ? c.G2[0] : c.combi[0].k[azioneCaso(k)]]));
    nome = "Per il disegno: tutti i carichi con i coefficienti sfavorevoli" + (c.combi.length > 1 ? `, dominante: ${c.combi[0].dominante}` : "");
  }
  let altre = [];
  if (!combinazione) {
    const g2 = coefficientiG2(p), [prima, ...resto] = combinaSLU(p, presenti).filter((c) => !c.verso || versi.includes(c.verso)).map((c) => ({ ...c, comb: { G: p.combinazione.G, ...(haG2 ? { G2: g2[0] } : {}), ...Object.fromEntries(idCasi.map((z) => ["Q" + (z && "_" + z), c.k[z]])) } }));
    combinazione = prima.comb; altre = resto;
    if (resto.length) nome += `, dominante: ${prima.dominante}`;
  }
  const presente = (c) => c === "G" ? aste.some((a) => a.g) : c === "Q" ? aste.some((a) => a.qc[""]) : true;
  const comb = Object.entries(combinazione).filter(([c, k]) => k > 0 && presente(c));
  righe.push("", `# ${nome}: ${comb.map(([c, k]) => `${k} ${c}`).join(" + ")}`);
  righe.push(`r = m.calcola({${comb.map(([c, k]) => `${JSON.stringify(c)}: ${k}`).join(", ")}})`);
  for (const c of altre) righe.push(`# dominante ${c.dominante}: r = m.calcola({${Object.entries(c.comb).filter(([, k]) => k > 0).map(([n, k]) => `${JSON.stringify(n)}: ${k}`).join(", ")}})`);
  return righe.join("\n") + "\n";
}

/** Categoria d'uso dei variabili (Tab. 2.5.I) e condizioni ambientali (Tab. 4.1.III) per le verifiche di esercizio. */
export const ESERCIZIO_BASE = { categoria: "A", ambiente: "ordinarie", frecce: "solaio", laterali: "monopiano" };
export const esercizioDi = (p) => ({ ...ESERCIZIO_BASE, ...(p.esercizio ?? {}) });
/** Coefficienti delle tre combinazioni di esercizio [2.5.2]-[2.5.4] per l'inviluppo: G sempre 1, Q con ψ quando peggiora. */
export function coefficientiEsercizio(p) {
  const c = combinazioniEsercizio(esercizioDi(p).categoria), azioni = azioniProgetto(p);
  return Object.fromEntries(Object.entries(c).map(([k, v]) => [k, { G: [1], G2: [1], Q: v.Q, combi: versiVento(combinazioniVariabili(k, azioni)), frecce: versiVento(combinazioniVariabili(k, azioni)), rif: v.rif, parti: PARTI_INVILUPPO }]));
}
/**
 * Coefficienti dell'inviluppo SLU, NTC 2018 [2.5.1] e Tab. 2.6.I (colonna A1): G1 sfavorevole γG, favorevole 1,0; G2 1,5 o 0,8; Q favorevole 0.
 * combi: per ogni azione variabile dominante, il coefficiente di ogni azione (γQ, oppure γQ ψ0 se accompagna). frecce: combinazione rara [2.5.2].
 */
export function coefficientiInviluppo(p) {
  const { G, Q } = p.combinazione, azioni = azioniProgetto(p);
  return { G: [G, 1], G2: coefficientiG2(p) ?? [G, 1], Q, combi: combinaSLU(p, azioni), frecce: versiVento(combinazioniVariabili("rara", azioni)),
    rif: p.norma === "NTC 2018" ? "NTC 2018 [2.5.1], Tab. 2.6.I (colonna A1)" : `${norma(p.norma).rifComb}; permanenti favorevoli con 1,0`, parti: PARTI_INVILUPPO };
}
/**
 * Sezioni in cui si leggono le sollecitazioni: parti + 1 punti per asta. Agli estremi (momenti d'appoggio, tagli) i valori sono esatti;
 * il massimo in campata cade di solito fra due punti e si trova esatto con la parabola per i tre punti vicini (carichi uniformi).
 */
const PARTI_INVILUPPO = 50;
/** Nome del caso di carico variabile di una trave nello script dell'inviluppo: Q_T9, oppure Q_T9_H, Q_T9_neve per le altre azioni. */
export const casoQ = (id, azione = "") => `Q_${id}${azione && "_" + azione}`;
const azioneCaso = (c) => c.split("_")[2] ?? "";
const nomeCaso = (c) => { const [, id, z] = c.split("_"); return z ? `${id} (${VERSI_VENTO[z]?.nome ?? AZIONI[z]?.breve ?? z})` : id; };
/** Tutti i calcoli da fare: uno script per telaio, con un caso G e un caso Q per ogni trave caricata. */
export function calcoliTelai(p) {
  return telai(p).map((tl) => ({ telaio: tl.nome, script: scriptTelaio(p, tl, { inviluppo: true }) }));
}
/** Cambia quando cambia il modo di fare l'inviluppo: i risultati salvati prima diventano superati. */
const VERSIONE_INVILUPPO = "inviluppo 8\n";
/** Firma dei calcoli (FNV-1a sugli script): se il modello o i carichi cambiano, cambia e i risultati salvati sono superati. */
export function firmaCalcoli(p) {
  let h = 0x811c9dc5;
  const combi = azioniProgetto(p).length > 1 ? JSON.stringify(coefficientiInviluppo(p).combi) : "";   // la norma decide se c'è ψ0
  for (const ch of VERSIONE_INVILUPPO + combi + JSON.stringify(p.combinazione) + JSON.stringify(esercizioDi(p)) + calcoliTelai(p).map((c) => c.script).join("\n")) { h ^= ch.charCodeAt(0); h = Math.imul(h, 0x01000193) >>> 0; }
  return h.toString(16).padStart(8, "0");
}
/** Valori dei singoli casi stampati dallo script dell'inviluppo (riga «INVILUPPO {...}» nel testo del motore). */
export function leggiInviluppo(testo) {
  const riga = (testo ?? "").split("\n").find((r) => r.startsWith("INVILUPPO "));
  if (!riga) errore("Il motore non ha restituito i valori dei casi di carico: lo script dell'inviluppo non è arrivato in fondo.");
  return JSON.parse(riga.slice(10));
}
const virgola = (v) => String(v).replace(".", ",");
/**
 * Inviluppo delle sollecitazioni per elemento, per sovrapposizione degli effetti (calcolo elastico lineare).
 * esiti: [{ telaio, valori }], valori = { casi: { G | Q_id: { asta: [[x, N, V, M], ...] } } } con ogni caso calcolato da solo.
 * Con più azioni variabili (coeff.combi) ognuna è a turno la dominante; con il caso G2, γG2 è sfavorevole o favorevole per conto suo.
 * In ogni sezione: massimo = max su γG ∈ {sfavorevole, 1,0} di γG·G + γQ·Σ(contributi Q positivi), minimo con i negativi:
 * ogni campata porta il variabile solo dove peggiora l'effetto (è l'inviluppo di tutte le disposizioni a scacchiera).
 * Convenzioni del motore: N positivo a trazione, M positivo con fibre inferiori tese.
 * Travi: Mpos (campata, inferiori tese), Mneg_i e Mneg_j (superiori tese nella metà iniziale e finale), VEd.
 * Pilastri (anche Nmin, la compressione minima al piede, che conta per la pressoflessione): stanno in due telai piani, che si scambiano solo forze verticali; lo sforzo normale è la somma dei telai con lo stesso γG,
 * togliendo i pesi propri contati più volte (pesi: id → { piede, testa } [kN], da pesiPilastri). Il piede è il primo punto (nodo i).
 * Momenti e tagli restano per telaio (piano di flessione). Restituisce valori positivi [kN, kNm] con, in «da», da dove vengono.
 */
export function inviluppo(esiti, { coeff, pesi = {} } = {}) {
  const out = {}, colonne = new Map(), haG2 = esiti.some((e) => e.valori?.casi?.G2), combi = coeff.combi ?? [{ dominante: null, k: {} }];
  // varianti: γG1 × γG2 × azione dominante; lo sforzo normale dei pilastri si somma fra i telai a parità di variante
  const varianti = coeff.G.flatMap((gG) => (haG2 ? coeff.G2 ?? [1] : [0]).flatMap((gG2) => combi.map((_, c) => ({ gG, gG2, c }))));
  const testo = (v, su) => `γG = ${virgola(v.gG)}${haG2 ? `, γG2 = ${virgola(v.gG2)}` : ""}, variabili ${su.length ? "su " + su.map(nomeCaso).join(", ") + (combi.length > 1 ? `, dominante: ${combi[v.c].dominante}` : "") : "assenti"}`;
  for (const { telaio, valori } of esiti) {
    const casi = valori?.casi ?? errore(`${telaio}: mancano i valori dei casi di carico.`), G = casi.G ?? errore(`${telaio}: manca il caso G.`);
    const nomiQ = Object.keys(casi).filter((c) => c !== "G" && c !== "G2"), kQ = combi.map((k) => Object.fromEntries(nomiQ.map((c) => [c, k.k[azioneCaso(c)] ?? coeff.Q])));
    for (const [nome, pg] of Object.entries(G)) {
      const o = out[nome] ??= { Mpos: 0, Mneg_i: 0, Mneg_j: 0, Mneg: 0, VEd: 0, NEd: 0, Nt: 0, da: {}, x: {}, telai: [], piani: {} };
      if (!o.telai.includes(telaio)) o.telai.push(telaio);
      const L = pg.at(-1)[0], pg2 = casi.G2?.[nome];
      // in ogni sezione, per ogni grandezza (1 = N, 2 = V, 3 = M) e per ogni dominante: somma dei contributi Q positivi e negativi, già moltiplicati, e quali campate
      const sez = pg.map((g, i) => {
        const r = { x: g[0], G: g, G2: pg2?.[i] ?? [0, 0, 0, 0] };
        for (const j of [1, 2, 3]) r[j] = kQ.map((k) => {
          let pos = 0, neg = 0; const su = [], giu = [];
          for (const c of nomiQ) { const v = k[c] * (casi[c][nome]?.[i]?.[j] ?? 0); if (v > 0) { pos += v; su.push(c); } else if (v < 0) { neg += v; giu.push(c); } }
          return { pos, neg, su, giu };
        });
        return r;
      });
      const estremo = (s, j, segno, v) => v.gG * s.G[j] + v.gG2 * s.G2[j] + (segno > 0 ? s[j][v.c].pos : s[j][v.c].neg);
      const fonte = (x, v, su) => `${telaio}, x = ${virgola(x.toFixed(2))} m: ${testo(v, su)}`;
      let campata = null;   // sezione, coefficienti e travi caricate del massimo positivo, per il vertice della parabola
      const prova = (k, val, s, j, segno, v) => {
        if (val > o[k] + 1e-12) { o[k] = val; o.da[k] = fonte(s.x, v, segno > 0 ? s[j][v.c].su : s[j][v.c].giu); o.x[k] = s.x; if (k === "Mpos") campata = { i: sez.indexOf(s), v, su: s[j][v.c].su }; }
      };
      const pt = o.piani[telaio] ??= { M: 0, V: 0 };
      for (const s of sez) for (const v of varianti) {
        const Mmax = estremo(s, 3, 1, v), Mmin = estremo(s, 3, -1, v), Vmax = estremo(s, 2, 1, v), Vmin = estremo(s, 2, -1, v);
        prova("Mpos", Mmax, s, 3, 1, v);
        prova(s.x <= L / 2 ? "Mneg_i" : "Mneg_j", -Mmin, s, 3, -1, v);
        prova("Mneg", -Mmin, s, 3, -1, v);
        prova("VEd", Vmax, s, 2, 1, v); prova("VEd", -Vmin, s, 2, -1, v);
        pt.M = Math.max(pt.M, Mmax, -Mmin); pt.V = Math.max(pt.V, Vmax, -Vmin);
      }
      // frecce (NTC 2018 §4.2.4.2.1): abbassamento rispetto alla corda fra gli estremi, in mm, verso il basso positivo.
      // δ1 dai permanenti; δ2 dai variabili delle sole travi che abbassano quella sezione; combinazione caratteristica [2.5.2] (1, e ψ0 per le azioni d'accompagnamento).
      if (pg[0].length > 4 && !o.freccia) {
        const rel = (pts) => pts.map((g) => -(g[4] - (pts[0][4] + (pts.at(-1)[4] - pts[0][4]) * g[0] / L)) * 1000);
        const fG1 = rel(pg), fG2 = pg2 ? rel(pg2) : null, fG = fG1.map((v, i) => v + (fG2?.[i] ?? 0)), fQ = nomiQ.map((c) => ({ c, f: casi[c][nome] ? rel(casi[c][nome]) : pg.map(() => 0) }));
        const fr = { d1: 0, d2: 0, tot: 0, x: 0, L, su: [] };
        for (const { k } of coeff.frecce ?? [{ k: {} }]) fG.forEach((g, i) => {
          const giu = fQ.map((q) => ({ c: q.c, f: (k[azioneCaso(q.c)] ?? 1) * q.f[i] })).filter((q) => q.f > 0), d2 = giu.reduce((s, q) => s + q.f, 0);
          if (g + d2 > fr.tot) Object.assign(fr, { tot: g + d2, d1: g, x: pg[i][0], su: giu.map((q) => nomeCaso(q.c)) });
          fr.d2 = Math.max(fr.d2, d2);
        });
        o.freccia = fr;
      }
      // vertice della parabola per tre punti equidistanti, con la stessa disposizione dei carichi del punto di massimo
      if (campata && campata.i > 0 && campata.i < sez.length - 1) {
        const { v, su } = campata, Mc = (k) => v.gG * pg[k][3] + v.gG2 * (pg2?.[k][3] ?? 0) + su.reduce((s, c) => s + kQ[v.c][c] * casi[c][nome][k][3], 0);
        const [a, b, c] = [Mc(campata.i - 1), Mc(campata.i), Mc(campata.i + 1)], d2 = a - 2 * b + c, h = pg[campata.i][0] - pg[campata.i - 1][0];
        if (d2 < 0) {
          const u = (a - c) / (2 * d2), M = b - (c - a) ** 2 / (8 * d2);   // u in passi, fra −1/2 e 1/2 se b è il punto più alto
          if (Math.abs(u) <= 1 && M > o.Mpos) { o.Mpos = M; o.x.Mpos = pg[campata.i][0] + u * h; o.da.Mpos = fonte(o.x.Mpos, v, su); }
        }
      }
      // sforzo normale: per ogni variante, compressione al piede e trazione in testa di questo telaio, da sommare fra i telai
      const c = colonne.get(nome) ?? { id: nome, telai: [], per: varianti.map(() => ({ C: 0, T: 0, Cm: 0 })) };
      varianti.forEach((v, k) => {
        const piede = sez[0], testa = sez.at(-1), P = piede[1][v.c], T = testa[1][v.c];
        c.per[k].C += -estremo(piede, 1, -1, v); c.per[k].T += estremo(testa, 1, 1, v); c.per[k].Cm += -estremo(piede, 1, 1, v);
        c.per[k].suCm = [...(c.per[k].suCm ?? []), ...P.su];
        c.per[k].suC = [...(c.per[k].suC ?? []), ...P.giu]; c.per[k].suT = [...(c.per[k].suT ?? []), ...T.su];
      });
      c.telai.push(telaio); colonne.set(nome, c);
    }
  }
  for (const c of colonne.values()) {
    const o = out[c.id], w = pesi[c.id] ?? { piede: 0, testa: 0 }, n = c.telai.length;
    varianti.forEach((v, k) => {
      const { gG } = v, NEd = c.per[k].C - (n - 1) * gG * w.piede, Nt = c.per[k].T + (n - 1) * gG * w.testa;
      const da = (su) => `${c.telai.join(" + ")}: ${testo(v, su)}`;
      if (NEd > o.NEd + 1e-12) { o.NEd = NEd; o.da.NEd = da(c.per[k].suC); }
      if (Nt > o.Nt + 1e-12) { o.Nt = Nt; o.da.Nt = da(c.per[k].suT); }
      const Nmin = c.per[k].Cm - (n - 1) * gG * w.piede;   // compressione minima al piede (negativa = trazione)
      if (!(o.Nmin <= Nmin)) { o.Nmin = Nmin; o.da.Nmin = da(c.per[k].suCm); }
    });
  }
  return out;
}
/** Riga della Tab. 4.2.XIII: con più piani «multipiano», con uno solo quella scelta nelle Preferenze. */
export const tipoLaterale = (p) => (new Set(p.pilastri.map((c) => c.piano)).size > 1 ? "multipiano" : esercizioDi(p).laterali);
/**
 * Spostamenti laterali dei telai [mm] nella combinazione caratteristica [2.5.2], NTC 2018 §4.2.4.2.2: relativo di piano (testa meno piede
 * di ogni pilastro) e in sommità (testa dell'ultimo pilastro del filo, altezza H dalla fondazione). Permanenti sempre presenti, variabili solo
 * dove peggiorano, nei due segni. Per ogni telaio: un valore per piano e uno in sommità, quelli con il rapporto più alto.
 */
export function spostamentiLaterali(p, esiti) {
  const m = modelloCalcolo(p), combi = coefficientiInviluppo(p).frecce, col = m.aste.filter((a) => a.tipo === "pilastro"), out = [];
  for (const { telaio, valori: { casi } } of esiti) {
    const nomiQ = Object.keys(casi).filter((c) => c !== "G" && c !== "G2"), t = { telaio, piani: [], sommita: null };
    const estremo = (val) => {
      const g = val("G") + (casi.G2 ? val("G2") : 0); let best = { v: 0, su: [] };
      for (const { k } of combi) for (const s of [1, -1]) {
        const su = nomiQ.map((c) => ({ c, v: (k[azioneCaso(c)] ?? 1) * val(c) })).filter((q) => q.v * s > 0), v = g + su.reduce((a, q) => a + q.v, 0);
        if (Math.abs(v) > Math.abs(best.v)) best = { v, su: su.map((q) => nomeCaso(q.c)) };
      }
      return best;
    };
    for (const a of col) {
      const pts = casi.G[a.elemento]; if (!pts || pts[0].length < 6) continue;
      const A = m.nodi[a.i - 1], B = m.nodi[a.j - 1], dx = (c, i) => (casi[c][a.elemento]?.at(i)[5] ?? 0) * 1000, h = B.z - A.z;
      const r = estremo((c) => dx(c, -1) - dx(c, 0)), piano = p.pilastri.find((c) => c.id === a.elemento).piano, d = Math.abs(r.v);
      const gia = t.piani.find((x) => x.piano === piano), riga = { piano, pilastro: a.elemento, h, d, su: r.su };
      if (!gia) t.piani.push(riga); else if (d / h > gia.d / gia.h) Object.assign(gia, riga);
      if (!col.some((c) => c.i === a.j)) {
        const s = estremo((c) => dx(c, -1)), H = B.z - p.piani[0].quota, D = Math.abs(s.v);
        if (!t.sommita || D / H > t.sommita.D / t.sommita.H) t.sommita = { pilastro: a.elemento, H, D, su: s.su };
      }
    }
    if (t.piani.length) out.push(t);
  }
  return out;
}
/**
 * Pesi propri [kN] che ogni telaio applica a un pilastro: al piede il suo peso più quello dei pilastri sopra lo stesso filo,
 * in testa solo quello dei pilastri sopra.
 */
export function pesiPilastri(p) {
  const m = modelloCalcolo(p), col = m.aste.filter((x) => x.tipo === "pilastro"), out = {};
  const info = col.map((a) => { const A = m.nodi[a.i - 1], B = m.nodi[a.j - 1]; return { id: a.elemento, x: A.x, y: A.y, top: Math.max(A.z, B.z), peso: a.g * Math.abs(B.z - A.z) }; });
  for (const c of info) {
    const sopra = info.filter((d) => d !== c && uguale(d.x, c.x) && uguale(d.y, c.y) && d.top > c.top + TOLL).reduce((s, d) => s + d.peso, 0);
    out[c.id] = { piede: c.peso + sopra, testa: sopra };
  }
  return out;
}

/** Carico verticale totale [kN] del modello con i coefficienti dati: (γG g + γG2 g2 + γQ q) per la lunghezza di ogni asta (q: tutti i variabili). */
export function caricoTotale(p, coeff = { G2: coefficientiG2(p)?.[0], ...p.combinazione }) {
  const m = modelloCalcolo(p);
  return m.aste.reduce((s, a) => s + ((coeff.G ?? 0) * a.g + (coeff.G2 ?? 0) * a.g2 + (coeff.Q ?? 0) * a.q) * lunghezza(m, a), 0);
}
/**
 * Controllo di equilibrio globale, caso per caso: la somma degli sforzi normali al piede dei pilastri che toccano la fondazione
 * deve uguagliare il carico verticale totale, per i permanenti G, per i non strutturali G2 e per la somma di tutti i variabili Q.
 * Vale perché i telai piani si scambiano solo forze verticali nei pilastri.
 */
export function controlloPiedi(p, esiti) {
  const m = modelloCalcolo(p), pesi = pesiPilastri(p);
  const base = m.aste.filter((a) => a.tipo === "pilastro" && m.nodi[a.i - 1].vincolo === "incastro").map((a) => a.elemento);
  const somma = { G: 0, G2: 0, Q: 0 }, quanti = {};
  for (const { valori } of esiti) for (const [caso, aste] of Object.entries(valori.casi)) for (const id of base) {
    if (!aste[id]) continue;
    somma[caso === "G" || caso === "G2" ? caso : "Q"] -= aste[id][0][1];
    if (caso === "G") quanti[id] = (quanti[id] ?? 0) + 1;
  }
  for (const id of base) somma.G -= ((quanti[id] ?? 1) - 1) * (pesi[id]?.piede ?? 0);   // peso proprio contato in ogni telaio
  const totale = { G: caricoTotale(p, { G: 1 }), G2: caricoTotale(p, { G2: 1 }), Q: caricoTotale(p, { Q: 1 }) };
  const ok = ["G", "G2", "Q"].every((k) => Math.abs(somma[k] - totale[k]) <= 1e-6 * Math.max(1, totale[k]));
  return { somma, totale, ok };
}

/** Riepilogo per l'albero del progetto. */
export function riepilogo(p) {
  return p.piani.map((pi) => ({
    ...pi,
    pilastri: p.pilastri.filter((e) => e.piano === pi.id), travi: p.travi.filter((e) => e.piano === pi.id), solai: p.solai.filter((e) => e.piano === pi.id),
  }));
}
