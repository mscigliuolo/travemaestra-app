// Progetto per piani, come nei programmi professionali: piani e quote, fili fissi, pilastri, travi, solai.
// Il modello di calcolo nasce dal disegno: nodi dove i fili incontrano i piani, aste dagli elementi,
// carichi dei solai ripartiti sulle travi che li sostengono. Funzioni pure, provate in strumenti/prova_progetto.ts.
import { calcestruzzo } from "./materiali.js";

const TOLL = 1e-6;
const arrot = (v) => Math.round(v * 1e6) / 1e6;
const uguale = (a, b) => Math.abs(a - b) <= TOLL;
const GAMMA_CLS = 25;   // kN/m³, peso del calcestruzzo armato (NTC 2018 Tab. 3.1.I)

/** Dati generali del lavoro, come escono dalla procedura guidata. */
export function nuovoProgetto({ titolo = "Nuovo lavoro", norma = "NTC 2018", cls = "C25/30", acciaio = "B450C",
  sito = { nome: "", lat: null, lon: null, quota: 0, nord: 0, crs: "EPSG:6707", est: 0, nordM: 0 },
  combinazione = { G: 1.3, Q: 1.5 } } = {}) {
  calcestruzzo(cls);   // controlla che la classe esista
  return {
    titolo, norma, cls, acciaio, sito: { ...sito }, combinazione: { ...combinazione },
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
export function pilastro(p, idFilo, idPiano, { b = 30, h = 30 } = {}) {
  filo(p, idFilo);
  if (!pianoSotto(p, idPiano)) errore("Un pilastro va dal piano sotto a quello scelto: sotto la fondazione non c'è niente.");
  if (p.pilastri.some((e) => e.filo === idFilo && e.piano === idPiano)) errore(`Sul filo ${idFilo} c'è già un pilastro a questo piano.`);
  const e = { id: nuovoId(p, "C"), filo: idFilo, piano: idPiano, b, h };
  p.pilastri.push(e);
  return e;
}
/** Trave fra due fili, alla quota del piano. Sezione b × h in cm. */
export function trave(p, idA, idB, idPiano, { b = 30, h = 50 } = {}) {
  if (idA === idB) errore("Una trave unisce due fili diversi.");
  filo(p, idA); filo(p, idB); piano(p, idPiano);
  const stessa = (e) => e.piano === idPiano && ((e.a === idA && e.b === idB) || (e.a === idB && e.b === idA));
  if (p.travi.some(stessa)) errore(`Fra ${idA} e ${idB} c'è già una trave a questo piano.`);
  const e = { id: nuovoId(p, "T"), a: idA, b: idB, piano: idPiano, sez: { b, h } };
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
  for (const e of p.travi.filter((x) => x.piano === da)) { try { trave(p, e.a, e.b, a, e.sez); n++; } catch { /* già presente */ } }
  for (const e of p.solai.filter((x) => x.piano === da)) { p.solai.push({ ...e, id: nuovoId(p, "S"), piano: a }); n++; }
  return n;
}
/** Edificio di partenza: campate in x e y (m), altezze di interpiano (m). */
export function edificioTipo(p, { lx = [5, 5], ly = [4.5], h = [3.2, 3] } = {}) {
  const cum = (v) => v.reduce((s, d) => [...s, arrot(s.at(-1) + d)], [0]);
  const X = cum(lx), Y = cum(ly);
  grigliaFili(p, X, Y);
  let quota = 0;
  h.forEach((d, i) => { quota = arrot(quota + d); aggiungiPiano(p, i === h.length - 1 ? "Copertura" : `Piano ${i + 1}`, quota); });
  for (const pi of p.piani.slice(1)) {
    for (const f of p.fili) pilastro(p, f.id, pi.id);
    const idDi = (x, y) => p.fili.find((f) => uguale(f.x, x) && uguale(f.y, y)).id;
    for (const y of Y) for (let i = 0; i < X.length - 1; i++) trave(p, idDi(X[i], y), idDi(X[i + 1], y), pi.id);
    for (const x of X) for (let j = 0; j < Y.length - 1; j++) trave(p, idDi(x, Y[j]), idDi(x, Y[j + 1]), pi.id, { b: 30, h: 40 });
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
  const Ecm = calcestruzzo(p.cls).Ecm * 1e3;   // N/mm² → kN/m²
  const sezione = (b, h) => ({ nome: `${b}×${h}`, A: b * h * 1e-4, I: b * h ** 3 / 12 * 1e-8, E: Ecm });
  for (const c of p.pilastri) {
    const f = filo(p, c.filo), sotto = pianoSotto(p, c.piano);
    aste.push({ id: aste.length + 1, elemento: c.id, tipo: "pilastro", i: nodoDi(f, sotto.quota).id, j: nodoDi(f, piano(p, c.piano).quota).id, sez: sezione(c.b, c.h), g: GAMMA_CLS * c.b * c.h * 1e-4, q: 0 });
  }
  const { carichi, note: noteSolai } = ripartizione(p);
  note.push(...noteSolai);
  for (const t of p.travi) {
    const { A, B, z } = estremi(p, t), r = carichi.get(t.id), pp = GAMMA_CLS * t.sez.b * t.sez.h * 1e-4;
    aste.push({ id: aste.length + 1, elemento: t.id, tipo: "trave", i: nodoDi(A, z).id, j: nodoDi(B, z).id, sez: sezione(t.sez.b, t.sez.h), g: pp + r.g, q: r.q,
      conti: [`peso proprio: 25 × ${t.sez.b / 100} × ${t.sez.h / 100} = ${arrot(pp)} kN/m`, ...r.conti] });
  }
  // nodi di piano senza pilastro sotto né sopra: la trave appoggia su un'altra trave
  for (const n of nodi) {
    const conAste = aste.filter((a) => a.i === n.id || a.j === n.id);
    if (!conAste.some((a) => a.tipo === "pilastro") && n.vincolo === "libero") note.push({ testo: `Il nodo sul filo ${n.filo} a quota ${n.z} m non ha pilastri: la trave appoggia su un'altra trave o è a sbalzo.`, elementi: conAste.map((a) => a.elemento) });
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

/** Script Python del telaio piano scelto, per il motore 2D: ascissa lungo la direzione del telaio, z in verticale. */
export function scriptTelaio(p, { direzione, valore }) {
  const m = modelloCalcolo(p), nodo = (id) => m.nodi[id - 1], coord = direzione === "x" ? "y" : "x";
  const dentro = (a) => uguale(nodo(a.i)[coord], valore) && uguale(nodo(a.j)[coord], valore);
  const aste = m.aste.filter(dentro).filter((a) => !(a.tipo === "trave" && uguale(nodo(a.i)[direzione], nodo(a.j)[direzione])));
  if (!aste.length) errore(`Nessuna asta nel telaio ${coord} = ${valore} m.`);
  const pt = (n) => `(${arrot(n[direzione])}, ${arrot(n.z)})`;
  const sezioni = [...new Map(aste.map((a) => [a.sez.nome, a.sez])).values()];
  const nomeSez = (s) => "s_" + s.nome.replace("×", "x");
  const righe = [
    "from travemaestra import Modello, Sezione", "",
    `# ${p.titolo}: telaio ${coord} = ${valore} m. Calcestruzzo ${p.cls}, E = Ecm (NTC 2018 [11.2.5]).`,
    "# Carichi: G = peso proprio + solai, Q = variabili dei solai, ripartiti per metà luce dei travetti.",
    `m = Modello(${JSON.stringify(`${p.titolo} · telaio ${coord} = ${valore} m`)})`,
    ...sezioni.map((s) => `${nomeSez(s)} = Sezione(${JSON.stringify(s.nome + " cm")}, ${arrot(s.A)}, ${s.I.toExponential(6)}, ${Math.round(s.E)})`), "",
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
  const comb = Object.entries(p.combinazione).filter(([c]) => aste.some((a) => a[c.toLowerCase()]));
  righe.push("", `# Combinazione fondamentale SLU (NTC 2018 §2.5.3): ${comb.map(([c, k]) => `${k} ${c}`).join(" + ")}`);
  righe.push(`r = m.calcola({${comb.map(([c, k]) => `${JSON.stringify(c)}: ${k}`).join(", ")}})`);
  return righe.join("\n") + "\n";
}

/** Riepilogo per l'albero del progetto. */
export function riepilogo(p) {
  return p.piani.map((pi) => ({
    ...pi,
    pilastri: p.pilastri.filter((e) => e.piano === pi.id), travi: p.travi.filter((e) => e.piano === pi.id), solai: p.solai.filter((e) => e.piano === pi.id),
  }));
}
