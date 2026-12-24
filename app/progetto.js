// Progetto per piani, come nei programmi professionali: piani e quote, fili fissi, pilastri, travi, solai.
// Il modello di calcolo nasce dal disegno: nodi dove i fili incontrano i piani, aste dagli elementi,
// carichi dei solai ripartiti sulle travi che li sostengono. Funzioni pure, provate in strumenti/prova_progetto.ts.
import { calcestruzzo } from "./materiali.js";
import { CLASSI_LEGNO } from "./legno.js";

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
 * A e I come in motore/travemaestra/profili.py; h e b sono le misure nominali di catalogo. L'archivio completo è l'attività PR.1.
 */
export const PROFILI_ACCIAIO = {
  "IPE 220": { A: 33.37, I: 2772, h: 220, b: 110 },
  "IPE 270": { A: 45.94, I: 5790, h: 270, b: 135 },
  "IPE 330": { A: 62.61, I: 11770, h: 330, b: 160 },
  "HE 200 B": { A: 78.1, I: 5696, h: 200, b: 200 },
};
export const E_ACCIAIO = 210000;   // N/mm², NTC 2018 §11.3.4.1

/** Sezione di calcolo di un pilastro o di una trave secondo il suo materiale: A [m²], I [m⁴], E [kN/m²], peso [kN/m], misure in cm. */
export function sezioneElemento(p, e) {
  const materiale = e.materiale ?? "ca";
  if (materiale === "acciaio") {
    const nome = e.profilo ?? "IPE 270", s = PROFILI_ACCIAIO[nome] ?? errore(`Profilo ${nome} non in archivio. Disponibili: ${Object.keys(PROFILI_ACCIAIO).join(", ")}.`);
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
  if (materiale === "acciaio" && profilo && !PROFILI_ACCIAIO[profilo]) errore(`Profilo ${profilo} non in archivio. Disponibili: ${Object.keys(PROFILI_ACCIAIO).join(", ")}.`);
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
  combinazione = { G: 1.3, Q: 1.5 }, uso = { tipo: 2, VN: 50, classe: "II" }, legno = "GL24h", carpenteria = "S275" } = {}) {
  calcestruzzo(cls);   // controlla che la classe esista
  periodoRiferimento(uso);
  return {
    titolo, norma, cls, acciaio, legno, carpenteria, sito: { ...sito }, combinazione: { ...combinazione }, uso: { ...uso },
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
export function solaio(p, idA, idB, idPiano, { g = 5, q = 2, orditura = "x" } = {}) {
  const A = filo(p, idA), B = filo(p, idB); piano(p, idPiano);
  if (uguale(A.x, B.x) || uguale(A.y, B.y)) errore("I due fili devono essere angoli opposti di un rettangolo.");
  if (!["x", "y"].includes(orditura)) errore('Orditura "x" oppure "y".');
  const e = { id: nuovoId(p, "S"), piano: idPiano, x0: Math.min(A.x, B.x), x1: Math.max(A.x, B.x), y0: Math.min(A.y, B.y), y1: Math.max(A.y, B.y), g, q, orditura };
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

/**
 * Carichi dei solai sulle travi. Un solaio ordito in x scarica sulle travi parallele a y lungo i suoi lati x0 e x1,
 * ognuna per metà della luce dei travetti (schema di travetti appoggiati). Restituisce per trave g e q in kN/m con il conto.
 */
export function ripartizione(p) {
  const out = new Map(p.travi.map((t) => [t.id, { g: 0, q: 0, conti: [] }]));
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
      r.g += s.g * larghezza; r.q += s.q * larghezza;
      r.conti.push(`${s.id}: luce dei travetti ${arrot(luce)} m, metà = ${arrot(larghezza)} m → g = ${s.g} × ${arrot(larghezza)} = ${arrot(s.g * larghezza)} kN/m, q = ${s.q} × ${arrot(larghezza)} = ${arrot(s.q * larghezza)} kN/m`);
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
    aste.push({ id: aste.length + 1, elemento: c.id, tipo: "pilastro", i: nodoDi(f, sotto.quota).id, j: nodoDi(f, piano(p, c.piano).quota).id, sez: sezioneElemento(p, c), g: sezioneElemento(p, c).peso, q: 0 });
  }
  const { carichi, note: noteSolai } = ripartizione(p);
  note.push(...noteSolai);
  for (const t of p.travi) {
    const { A, B, z } = estremi(p, t), r = carichi.get(t.id), sez = sezioneElemento(p, t), pp = sez.peso;
    aste.push({ id: aste.length + 1, elemento: t.id, tipo: "trave", i: nodoDi(A, z).id, j: nodoDi(B, z).id, sez, g: pp + r.g, q: r.q,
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
 * combinazione: coefficienti dei casi G e Q (di norma quelli del progetto); nome: etichetta della combinazione nel commento.
 */
export function scriptTelaio(p, { direzione, valore }, { combinazione = p.combinazione, nome = "Combinazione fondamentale SLU (NTC 2018 §2.5.3)" } = {}) {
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
    if (a.q) righe.push(`m.carico_distribuito(${a.elemento.toLowerCase()}, ${-arrot(a.q)}, caso="Q")`);
  }
  const base = new Set(aste.flatMap((a) => [a.i, a.j]).filter((id) => nodo(id).vincolo === "incastro"));
  if (!base.size) errore("Il telaio non tocca la fondazione: manca almeno un pilastro al primo piano.");
  for (const id of base) righe.push(`m.vincolo(${pt(nodo(id))}, "incastro")`);
  const comb = Object.entries(combinazione).filter(([c, k]) => k > 0 && aste.some((a) => a[c.toLowerCase()]));
  righe.push("", `# ${nome}: ${comb.map(([c, k]) => `${k} ${c}`).join(" + ")}`);
  righe.push(`r = m.calcola({${comb.map(([c, k]) => `${JSON.stringify(c)}: ${k}`).join(", ")}})`);
  return righe.join("\n") + "\n";
}

/**
 * Combinazioni SLU per l'inviluppo con i soli casi G e Q del modello: ogni caso con il coefficiente sfavorevole o favorevole
 * della Tab. 2.6.I, colonna A1 (NTC 2018): permanenti favorevoli 1,0, variabili favorevoli 0. Un caso Q unico per tutto
 * l'edificio: la disposizione a scacchiera dei variabili non è ancora considerata.
 */
export function combinazioniInviluppo(p) {
  const { G, Q } = p.combinazione;
  return [
    { nome: "SLU 1", descrizione: "permanenti e variabili sfavorevoli", combinazione: { G, Q } },
    { nome: "SLU 2", descrizione: "variabili assenti (favorevoli, γQ = 0)", combinazione: { G, Q: 0 } },
    { nome: "SLU 3", descrizione: "permanenti favorevoli (γG = 1,0)", combinazione: { G: 1, Q } },
  ].map((c) => ({ ...c, rif: "NTC 2018 [2.5.1], Tab. 2.6.I (colonna A1)" }));
}
/** Tutti i calcoli da fare: un telaio per ogni combinazione, con lo script pronto. */
export function calcoliTelai(p) {
  return telai(p).flatMap((tl) => combinazioniInviluppo(p).map((c) => ({
    telaio: tl.nome, combinazione: c.nome, coeff: c.combinazione, script: scriptTelaio(p, tl, { combinazione: c.combinazione, nome: `${c.nome}, ${c.descrizione} (${c.rif})` }),
  })));
}
/** Cambia quando cambia il modo di fare l'inviluppo: i risultati salvati prima diventano superati. */
const VERSIONE_INVILUPPO = "inviluppo 2\n";
/** Firma dei calcoli (FNV-1a sugli script): se il modello o i carichi cambiano, cambia e i risultati salvati sono superati. */
export function firmaCalcoli(p) {
  let h = 0x811c9dc5;
  for (const ch of VERSIONE_INVILUPPO + calcoliTelai(p).map((c) => c.script).join("\n")) { h ^= ch.charCodeAt(0); h = Math.imul(h, 0x01000193) >>> 0; }
  return h.toString(16).padStart(8, "0");
}
/**
 * Inviluppo delle sollecitazioni per elemento dai risultati del motore (esito.dati di esporta.py).
 * esiti: [{ telaio, combinazione, coeff, dati }]. Convenzioni del motore: N positivo a trazione, M positivo con fibre inferiori tese.
 * Un pilastro sta in due telai piani (uno in x e uno in y) e ognuno porta i carichi delle proprie travi: per ogni combinazione
 * lo sforzo normale è la somma dei telai, togliendo il peso proprio dei pilastri contato più volte: ogni telaio carica il pilastro
 * con il proprio peso e con quello dei pilastri sopra lo stesso filo (pesi: id → { piede, testa } [kN], da pesiPilastri, moltiplicati
 * per il γG della combinazione). Il minimo di N è al piede in tutti i telai, il massimo in testa.
 * Momenti e tagli restano per telaio (piano di flessione): il valore riportato è il maggiore, con il telaio da cui viene.
 * Restituisce per id valori positivi [kN, kNm]: Mpos (inferiori tese), Mneg (superiori tese), VEd, NEd (compressione), Nt (trazione).
 */
export function inviluppo(esiti, { pesi = {} } = {}) {
  const out = {}, perComb = new Map();
  for (const { telaio, combinazione, coeff = {}, dati } of esiti) {
    if (!dati?.calcolato) errore(`${telaio}, ${combinazione}: il motore non ha calcolato il telaio.`);
    for (const a of dati.aste) {
      const e = a.estremi, o = out[a.nome] ??= { Mpos: 0, Mneg: 0, VEd: 0, NEd: 0, Nt: 0, da: {}, telai: [], piani: {} };
      const valori = { Mpos: e.M[1][1], Mneg: -e.M[0][1], VEd: Math.max(-e.V[0][1], e.V[1][1]) };
      for (const [k, v] of Object.entries(valori)) if (v > o[k] + 1e-12) { o[k] = v; o.da[k] = `${telaio} · ${combinazione}`; }
      if (!o.telai.includes(telaio)) o.telai.push(telaio);
      const pt = o.piani[telaio] ??= { M: 0, V: 0 };
      pt.M = Math.max(pt.M, Math.abs(e.M[0][1]), Math.abs(e.M[1][1])); pt.V = Math.max(pt.V, valori.VEd);
      const c = perComb.get(`${a.nome}|${combinazione}`) ?? { id: a.nome, combinazione, G: coeff.G ?? 1, Nmin: 0, Nmax: 0, n: 0, telai: [] };
      c.Nmin += e.N[0][1]; c.Nmax += e.N[1][1]; c.n++; c.telai.push(telaio);
      perComb.set(`${a.nome}|${combinazione}`, c);
    }
  }
  for (const c of perComb.values()) {
    const o = out[c.id], w = pesi[c.id] ?? { piede: 0, testa: 0 }, k = (c.n - 1) * c.G;   // pesi contati c.n volte invece di una
    const NEd = -(c.Nmin + k * w.piede), Nt = c.Nmax + k * w.testa;
    const da = `${c.telai.join(" + ")} · ${c.combinazione}`;
    if (NEd > o.NEd + 1e-12) { o.NEd = NEd; o.da.NEd = da; }
    if (Nt > o.Nt + 1e-12) { o.Nt = Nt; o.da.Nt = da; }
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

/** Carico verticale totale [kN] del modello con i coefficienti dati: (γG g + γQ q) per la lunghezza di ogni asta. */
export function caricoTotale(p, coeff = p.combinazione) {
  const m = modelloCalcolo(p);
  return m.aste.reduce((s, a) => { const A = m.nodi[a.i - 1], B = m.nodi[a.j - 1]; return s + ((coeff.G ?? 0) * a.g + (coeff.Q ?? 0) * (a.q ?? 0)) * Math.hypot(B.x - A.x, B.y - A.y, B.z - A.z); }, 0);
}
/**
 * Controllo di equilibrio globale di una combinazione: la somma degli sforzi normali al piede dei pilastri che toccano la fondazione
 * deve uguagliare il carico verticale totale. Vale perché i telai piani si scambiano solo forze verticali nei pilastri.
 */
export function controlloPiedi(p, esitiComb, coeff) {
  const m = modelloCalcolo(p), inv = inviluppo(esitiComb, { pesi: pesiPilastri(p) });
  const base = m.aste.filter((a) => a.tipo === "pilastro" && m.nodi[a.i - 1].vincolo === "incastro").map((a) => a.elemento);
  const somma = base.reduce((s, id) => s + (inv[id]?.NEd ?? 0), 0), totale = caricoTotale(p, coeff);
  return { somma, totale, scarto: Math.abs(somma - totale), ok: Math.abs(somma - totale) <= 1e-6 * Math.max(1, totale) };
}

/** Riepilogo per l'albero del progetto. */
export function riepilogo(p) {
  return p.piani.map((pi) => ({
    ...pi,
    pilastri: p.pilastri.filter((e) => e.piano === pi.id), travi: p.travi.filter((e) => e.piano === pi.id), solai: p.solai.filter((e) => e.piano === pi.id),
  }));
}
