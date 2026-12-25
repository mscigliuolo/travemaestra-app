// Pagina «Lavoro»: nastro di comandi a gruppi, layer, finestre affiancate (pianta, 3D, modello, verifiche, studio, norme),
// proprietà, riga di comando e note. Disciplina come in un programma BIM: calcestruzzo, acciaio, legno o misto.
import * as P from "./progetto.js";
import { CLASSI_CLS, areaBarra } from "./materiali.js";
import { CLASSI_LEGNO } from "./legno.js";
import { NORME, norma, confrontaCombinazioni } from "./normative.js";
import { icona } from "./icone.js";
import { traveCA } from "./verifiche_ca.js";
import { AZIONI, GAMMA } from "./combinazioni.js";
import { CATEGORIE_ESPOSIZIONE, ESPOSIZIONE_NEVE, FASCE_COSTA, RUGOSITA, SOVRACCARICHI, ZONE_NEVE, ZONE_VENTO, caricoNeve, categoriaEsposizione, pressioneRiferimento, riduzioneArea, riduzionePiani } from "./azioni.js";
import { esercizioTrave, CATEGORIE, AMBIENTI } from "./esercizio_ca.js";
import { verificaFrecce, LIMITI_FRECCE, verificaLaterale, LIMITI_LATERALI } from "./deformabilita.js";
import { frecciaCA } from "./freccia_ca.js";
import { pilastroCA, dominioMN, svgDominio } from "./verifiche_pilastri.js";
import { astaAcciaio, ACCIAI_CARPENTERIA, PROFILI as PROFILI_VERIFICA } from "./verifiche_acciaio.js";
import { astaTubo, nomeTubo } from "./tubi_acciaio.js";
import { astaAngolare, nomeAngolare } from "./angolari_acciaio.js";
import { astaUPN, nomeUPN } from "./upn_acciaio.js";
import { SCHEMI_TORSIONE } from "./torsione_mista.js";
import { astaRettangolare, nomeRettangolare } from "./tubi_rettangolari.js";
import { nomeSaldato } from "./saldati.js";
import { creaVista3D, COLORI } from "./lavoro3d.js";
import { schedaHtml } from "./scheda.js";
import { componiFile, leggiFile, nomeFile, scaricaFile, scegliFile } from "./file.js";

const $ = (id) => document.getElementById(id);
const NS = "http://www.w3.org/2000/svg";
const MEMORIA = "travemaestra-lavoro", MEMORIA_NORME = "travemaestra-norme";
const fmt = (v, d = 2) => Number(v).toLocaleString("it-IT", { maximumFractionDigits: d });
const numero = (t) => Number(String(t).trim().replace(",", "."));
const lista = (t) => String(t).split(/[;\s]+/).filter(Boolean).map(numero);
const esc = (t) => String(t ?? "").replace(/[&<>"]/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" })[c]);
const crea = (tag, props = {}, ...figli) => { const e = Object.assign(document.createElement(tag), props); e.append(...figli); return e; };

// --- stato ---
const stato = {
  p: null, piano: null, sel: null, scheda: "Struttura", strumento: "seleziona", attesa: [], passato: [], futuro: [],
  disciplina: "ca", verifica: "ca", lato: "layer", attiva: 0, finestre: ["pianta", "3d"],
  layer: { pilastri: true, travi: true, solai: true, fili: true, aree: false },
};
const viste3d = new Map();   // indice finestra → vista 3D
function carica() { try { const t = localStorage.getItem(MEMORIA); return t ? JSON.parse(t) : null; } catch { return null; } }
function salvaMemoria() { try { localStorage.setItem(MEMORIA, JSON.stringify(stato.p)); } catch { /* memoria non disponibile */ } }
/** Esegue una modifica con annulla; se fallisce il progetto torna com'era. */
function modifica(f) {
  const prima = JSON.stringify(stato.p);
  try { const r = f(stato.p); stato.passato.push(prima); stato.futuro = []; if (stato.passato.length > 100) stato.passato.shift(); salvaMemoria(); aggiorna(); return r; }
  catch (e) { stato.p = JSON.parse(prima); eco(e.message, true); aggiorna(); return undefined; }
}
function annulla() { if (!stato.passato.length) return eco("Niente da annullare."); stato.futuro.push(JSON.stringify(stato.p)); stato.p = JSON.parse(stato.passato.pop()); salvaMemoria(); aggiorna(); eco("Annullato."); }
function ripeti() { if (!stato.futuro.length) return eco("Niente da ripetere."); stato.passato.push(JSON.stringify(stato.p)); stato.p = JSON.parse(stato.futuro.pop()); salvaMemoria(); aggiorna(); eco("Ripetuto."); }
function eco(t, errore = false) {
  const c = $("cronologia");
  c.append(crea("span", { className: errore ? "errore" : "", textContent: t + "\n" }));
  while (c.childNodes.length > 200) c.firstChild.remove();
  c.scrollTop = c.scrollHeight;
}
const pianoAttivo = () => stato.p.piani.find((x) => x.id === stato.piano) ?? stato.p.piani.at(-1);
function seleziona(id) { stato.sel = id; aggiorna(); }
const elemento = (p, id) => p.pilastri.find((x) => x.id === id) ?? p.travi.find((x) => x.id === id) ?? p.solai.find((x) => x.id === id);

// --- materiale degli elementi nuovi secondo la disciplina ---
const DEF = {
  ca: { pilastro: { b: 30, h: 30 }, trave: { b: 30, h: 50 } },
  acciaio: { pilastro: { materiale: "acciaio", profilo: "HE 200 B" }, trave: { materiale: "acciaio", profilo: "IPE 270" } },
  legno: { pilastro: { materiale: "legno", b: 20, h: 20 }, trave: { materiale: "legno", b: 16, h: 32 } },
};
const nuovo = (tipo) => DEF[stato.disciplina === "misto" ? "ca" : stato.disciplina][tipo];
const NOMI_DISC = { ca: "Calcestruzzo", acciaio: "Acciaio", legno: "Legno", misto: "Misto" };
function disciplina(d) {
  stato.disciplina = d;
  eco(d === "misto" ? "Disciplina Misto: tutti i materiali sono attivi; il materiale si cambia per elemento nelle Proprietà." : `Disciplina ${NOMI_DISC[d]}: i nuovi pilastri e travi sono in ${P.MATERIALI[d].toLowerCase()}; gli altri materiali restano visibili ma attenuati.`);
  aggiorna();
}

// --- strumenti del mouse ---
const STRUMENTI = {
  seleziona: "Fai clic su un elemento per vederne e cambiarne le proprietà.",
  filo: "Fai clic sulla pianta: nasce un filo fisso (passo 0,5 m). I fili sono le verticali dove stanno i pilastri.",
  pilastro: "Fai clic su un filo: il pilastro va dal piano sotto al piano attivo.",
  trave: "Fai clic su due fili: la trave li unisce alla quota del piano attivo.",
  solaio: "Fai clic su due fili, angoli opposti del campo: il solaio scarica sulle travi dove appoggiano i travetti.",
  cancella: "Fai clic su un elemento per eliminarlo.",
};
function strumento(s) { stato.strumento = s; stato.attesa = []; aiuto(STRUMENTI[s]); if (!stato.finestre.includes("pianta")) vista(stato.attiva, "pianta"); disegnaNastro(); }
function prepara(t) { $("comando").value = t; $("comando").focus(); }
function aiuto(t) { $("aiuto-comando").textContent = t; }

// --- nastro: schede, gruppi, comandi [nome, icona, aiuto, azione, {strumento, prossimo, disc}] ---
const C = (nome, ic, testo, f, x = {}) => ({ nome, ic, testo, f, ...x });
const PRESTO = (cosa) => () => eco(`${cosa}: è nel piano di lavoro, non ancora pronto.`);
const SCHEDE = {
  File: [["Lavoro", [
    C("Nuovo", "nuovo", "Nuovo lavoro: norma, materiali, sito e piani.", () => preferenze(true)),
    C("Esempio", "esempio", "Carica un edificio di esempio nella disciplina attiva.", () => scrivi("esempio")),
    C("Apri", "apri", "Apri un lavoro salvato (.json).", () => apriFile()),
    C("Salva", "salva", "Scarica il lavoro in un file .json.", () => salvaFile()),
    C("Esporta IFC", "esporta", "Esportazione IFC georeferenziata: attività IFC.1-IFC.7.", PRESTO("Esportazione IFC"), { prossimo: true }),
  ]]],
  Struttura: [
    ["Documento", [
      C("Preferenze", "preferenze", "Norma, vita nominale, classe d'uso, materiali, combinazioni.", () => preferenze(false)),
      C("Sito", "piano", "Località e coordinate per la georeferenziazione.", () => preferenze(false, "Sito")),
      C("Norme", "casi", "Norme del mondo: confronto e aggiornamento.", () => vista(stato.attiva, "norme")),
    ]],
    ["Disciplina", ["ca", "acciaio", "legno", "misto"].map((d) => C(NOMI_DISC[d], { ca: "pilastro", acciaio: "sezioni", legno: "legno", misto: "materiali" }[d], `Lavora in ${NOMI_DISC[d].toLowerCase()}${d === "misto" ? ": materiali diversi che interagiscono" : ""}.`, () => disciplina(d), { disc: d }))],
    ["Disegna", [
      C("Filo", "filo", STRUMENTI.filo, () => strumento("filo"), { strumento: "filo" }),
      C("Griglia", "griglia", "Fili fissi a ogni incrocio: «griglia 0;5;10 0;4,5».", () => prepara("griglia ")),
      C("Piano", "piano", "Nuovo piano: «piano Nome quota».", () => prepara("piano ")),
      C("Pilastro", "pilastro", STRUMENTI.pilastro, () => strumento("pilastro"), { strumento: "pilastro" }),
      C("Trave", "trave", STRUMENTI.trave, () => strumento("trave"), { strumento: "trave" }),
      C("Solaio", "solaio", STRUMENTI.solaio, () => strumento("solaio"), { strumento: "solaio" }),
    ]],
    ["Strumenti", [
      C("Crea modello", "crea-modello", "Il modello di calcolo nasce dal disegno: nodi, aste, incastri alla base.", () => vista(stato.attiva, "modello")),
      C("Calcola", "calcola", "Elenca i telai piani e li manda al motore di calcolo.", () => vista(stato.attiva, "verifiche")),
      C("Interroga", "interroga", "Spiega l'elemento selezionato: da dove vengono i suoi numeri.", () => vista(stato.attiva, "studio")),
    ]],
    ["Modifica", [
      C("Seleziona", "seleziona", STRUMENTI.seleziona, () => strumento("seleziona"), { strumento: "seleziona" }),
      C("Cancella", "cancella", STRUMENTI.cancella, () => strumento("cancella"), { strumento: "cancella" }),
      C("Copia a piani", "copia-piani", "Copia il piano attivo su un altro: «copia P1 P2».", () => prepara(`copia ${pianoAttivo().id} `)),
      C("Annulla", "annulla", "Torna indietro di una modifica (Ctrl+Z).", annulla),
      C("Ripeti", "ripeti", "Rifà la modifica annullata (Ctrl+Y).", ripeti),
    ]],
  ],
  Modello: [["Carichi", [
    C("Aree di carico", "aree", "Mostra in pianta come i solai caricano le travi.", () => { stato.layer.aree = !stato.layer.aree; aggiorna(); }),
    C("Modello", "crea-modello", "Nodi e aste del modello di calcolo.", () => vista(stato.attiva, "modello")),
    C("Telai", "telai", "Telai piani da calcolare.", () => vista(stato.attiva, "verifiche")),
  ]]],
  Verifiche: [["Elementi", [
    C("Telai", "telai", "Calcolo dei telai piani con diagrammi e grafici.", () => vista(stato.attiva, "verifiche")),
    C("Travi c.a.", "verifica", "Flessione e taglio delle travi in c.a. (NTC 2018 §4.1): ferri e staffe proposti, sfruttamento e passi.", () => { stato.verifica = "ca"; vista(stato.attiva, "elementi"); }),
    C("Calcola telai", "calcola", "Calcola tutti i telai piani caso per caso e porta nelle verifiche l'inviluppo SLU, con i variabili a scacchiera.", () => { if (!stato.finestre.includes("elementi")) vista(stato.attiva, "elementi"); calcolaTelai(); }),
    C("Aste acciaio", "sezioni", "Classe, resistenza e instabilità dei profili in acciaio (NTC 2018 §4.2), con i passi.", () => { stato.verifica = "acciaio"; vista(stato.attiva, "elementi"); }),
    C("Scheda", "relazione", "Scheda di verifica: tutti i risultati in un documento solo, con formula, numeri, articolo e pagina.", () => vista(stato.attiva, "scheda")),
    C("Travi legno", "legno", "La verifica di una trave in legno è nella Libreria.", () => { location.href = "libreria.html#legno"; }),
  ]]],
  Archivio: [["Archivi", [
    C("Materiali", "materiali", "Classi di calcestruzzo e acciai da armatura.", () => { location.href = "libreria.html#materiali"; }),
    C("Legno", "legno", "Classi di legno e trave in legno.", () => { location.href = "libreria.html#legno"; }),
    C("Norme", "casi", "Archivio delle norme del mondo.", () => vista(stato.attiva, "norme")),
    C("Aggiorna norme", "ripeti", "Controlla se ci sono norme nuove o aggiornate.", () => aggiornaNorme(true)),
  ]]],
  Elaborati: [["Elaborati", [
    C("Scheda", "verifica", "Scheda di verifica del lavoro, da stampare o salvare in PDF dal browser.", () => vista(stato.attiva, "scheda")),
    C("Ferri", "ferri", "Armature, distinta e tavola: attività A.4-A.8.", PRESTO("Esecutivi delle armature"), { prossimo: true }),
    C("Relazione", "relazione", "Relazione di calcolo in PDF: attività 1.12.", PRESTO("Relazione in PDF"), { prossimo: true }),
    C("Grafici", "grafici", "I grafici si aprono nella pagina di calcolo, dopo il calcolo di un telaio.", () => vista(stato.attiva, "verifiche")),
  ]]],
  Finestre: [["Viste", [
    C("Pianta", "pianta", "Pianta del piano attivo nella finestra attiva.", () => vista(stato.attiva, "pianta")),
    C("3D", "vista3d", "Struttura in 3D: trascina per ruotare, rotella per lo zoom.", () => vista(stato.attiva, "3d")),
    C("Affianca", "affianca", "Una o due finestre affiancate.", () => { stato.finestre = stato.finestre.length > 1 ? [stato.finestre[stato.attiva]] : [stato.finestre[0], stato.finestre[0] === "3d" ? "pianta" : "3d"]; stato.attiva = 0; chiudi3d(); aggiorna(); }),
    C("Studio", "studio", "Passi di calcolo dell'elemento selezionato.", () => vista(stato.attiva, "studio")),
  ]]],
  Aiuto: [["Aiuto", [
    C("Comandi", "aiuto", "Elenco dei comandi da scrivere.", () => scrivi("aiuto")),
    C("Libreria", "libreria", "Teoria, formule ed esercizi.", () => { location.href = "libreria.html"; }),
    C("Aggiorna norme", "ripeti", "Controlla se ci sono norme nuove o aggiornate.", () => aggiornaNorme(true)),
  ]]],
};

function disegnaNastro() {
  $("schede").replaceChildren(...Object.keys(SCHEDE).map((k) => crea("button", { role: "tab", textContent: k, onclick: () => { stato.scheda = k; disegnaNastro(); } })));
  for (const b of $("schede").children) b.setAttribute("aria-selected", b.textContent === stato.scheda);
  $("gruppi").replaceChildren(...SCHEDE[stato.scheda].map(([nome, comandi]) => {
    const g = crea("div", { className: "gruppo" });
    const riga = crea("div", { className: "gruppo-comandi" });
    for (const c of comandi) {
      const b = crea("button", { type: "button", className: "comando-grande" + (c.prossimo ? " prossimo" : ""), title: c.testo }, icona(c.ic, 26), crea("span", { textContent: c.nome }));
      if (c.strumento) b.setAttribute("aria-pressed", stato.strumento === c.strumento);
      if (c.disc) b.setAttribute("aria-pressed", stato.disciplina === c.disc);
      b.onclick = () => { aiuto(c.testo); c.f(); disegnaNastro(); };
      b.onmouseenter = () => aiuto(c.testo);
      riga.append(b);
    }
    g.append(riga, crea("div", { className: "gruppo-nome", textContent: nome }));
    return g;
  }));
}
function disegnaRapidi() {
  $("rapidi").replaceChildren(...[["nuovo", "Nuovo", () => preferenze(true)], ["apri", "Apri", () => apriFile()], ["salva", "Salva", () => salvaFile()], ["annulla", "Annulla", annulla], ["ripeti", "Ripeti", ripeti]]
    .map(([ic, t, f]) => crea("button", { type: "button", title: t, ariaLabel: t, onclick: f }, icona(ic, 18))));
}

// --- riga di comando ---
const COMANDI = {
  aiuto: () => Object.entries({ "piano Nome quota": "nuovo piano", "filo x,y": "filo fisso", "griglia xs ys": "fili a ogni incrocio", "pilastro F1 [30x30|HE 200 B]": "pilastro sul piano attivo", "trave F1 F2 [30x50|IPE 270]": "trave", "solaio F1 F5 [x|y] [g q g2 categoria neve]": "solaio, carichi in kN/m²", "neve": "applica la neve del sito ai solai di copertura", "attivo P1": "cambia piano attivo", "copia P1 P2": "copia a piani", "cancella ID": "elimina", "disciplina ca|acciaio|legno|misto": "materiale dei nuovi elementi", "norma NOME": "cambia norma", "telaio x 0": "calcola il telaio y = 0", "esempio · nuovo · annulla · ripeti": "" }).map(([c, d]) => `${c}${d ? "  → " + d : ""}`).join("\n"),
  piano: (a) => { const quota = numero(a.at(-1)); const pi = modifica((p) => P.aggiungiPiano(p, a.slice(0, -1).join(" "), quota)); if (pi) stato.piano = pi.id; return pi && `Piano ${pi.nome} a ${fmt(quota)} m.`; },
  filo: (a) => { const [x, y] = a.join(" ").split(/[,;\s]+/).map(numero); const f = modifica((p) => P.aggiungiFilo(p, x, y)); return f && `Filo ${f.id} in (${fmt(f.x)}; ${fmt(f.y)}).`; },
  griglia: (a) => { const n = modifica((p) => P.grigliaFili(p, lista(a[0]), lista(a[1] ?? "0")).length); return n && `${n} fili.`; },
  pilastro: (a) => { const e = modifica((p) => P.pilastro(p, a[0].toUpperCase(), pianoAttivo().id, sezione(a.slice(1).join(" "), nuovo("pilastro")))); return e && `Pilastro ${e.id}.`; },
  trave: (a) => { const e = modifica((p) => P.trave(p, a[0].toUpperCase(), a[1].toUpperCase(), pianoAttivo().id, sezione(a.slice(2).join(" "), nuovo("trave")))); return e && `Trave ${e.id}.`; },
  solaio: (a) => { const e = modifica((p) => P.solaio(p, a[0].toUpperCase(), a[1].toUpperCase(), pianoAttivo().id, { orditura: a[2] ?? "x", g: a[3] ? numero(a[3]) : 5, q: a[4] ? numero(a[4]) : 2, g2: a[5] ? numero(a[5]) : 0, categoria: (a[6] ?? "").toUpperCase(), neve: a[7] ? numero(a[7]) : 0 })); return e && `Solaio ${e.id}.`; },
  neve: () => { const e = modifica((p) => P.applicaNeve(p)); return e && `Neve ${fmt(e.qs, 3)} kN/m² sui solai di copertura: ${e.solai.join(", ")}.`; },
  attivo: (a) => { const pi = stato.p.piani.find((x) => x.id === a[0]?.toUpperCase()); if (!pi) throw new Error("Piano inesistente."); stato.piano = pi.id; aggiorna(); return `Piano attivo: ${pi.nome}.`; },
  copia: (a) => { const n = modifica((p) => P.copiaPiano(p, a[0].toUpperCase(), a[1].toUpperCase())); return n != null && `${n} elementi copiati.`; },
  cancella: (a) => { const e = modifica((p) => P.elimina(p, a[0].toUpperCase())); if (e) stato.sel = null; return e && `${e.id} eliminato.`; },
  disciplina: (a) => { const d = { ca: "ca", calcestruzzo: "ca", acciaio: "acciaio", legno: "legno", misto: "misto" }[a[0]?.toLowerCase()]; if (!d) throw new Error("Disciplina: ca, acciaio, legno o misto."); disciplina(d); disegnaNastro(); return ""; },
  norma: (a) => { const t = a.join(" ").toLowerCase(), n = NORME.find((x) => x.id.toLowerCase().includes(t) || x.paese.toLowerCase().includes(t)); if (!t || !n) throw new Error(`Norme: ${NORME.map((x) => x.paese).join(", ")}.`); cambiaNorma(n.id); return ""; },
  telaio: (a) => mandaAlCalcolo(a[0], numero(a[1])),
  esempio: () => { const d = stato.disciplina; modifica((p) => { for (const k of Object.keys(p)) delete p[k]; Object.assign(p, P.edificioTipo(P.nuovoProgetto({ titolo: `Edificio di esempio (${NOMI_DISC[d].toLowerCase()})` }), { materiale: d })); }); stato.piano = stato.p.piani.at(-1).id; stato.sel = null; aggiorna(); return `Edificio di due piani in ${NOMI_DISC[d].toLowerCase()}: 6 fili, 12 pilastri, 14 travi, 4 solai.`; },
  nuovo: () => { preferenze(true); return "Nuovo lavoro."; },
  annulla: () => { annulla(); return ""; },
  ripeti: () => { ripeti(); return ""; },
};
/** Sezione scritta: «30x50» in cm, oppure il nome di un profilo («IPE 330»); altrimenti quella della disciplina. */
function sezione(t, base) {
  t = t.trim();
  if (!t) return { ...base };
  const profilo = Object.keys(P.PROFILI_ACCIAIO).find((k) => k.replace(/\s/g, "").toLowerCase() === t.replace(/\s/g, "").toLowerCase());
  if (profilo) return { materiale: "acciaio", profilo };
  const tb = nomeRettangolare(t) ?? nomeTubo(t);
  if (tb) return { materiale: "acciaio", profilo: tb.nome };
  const sa = nomeSaldato(t);
  if (sa) return { materiale: "acciaio", profilo: sa.nome };
  const an = nomeAngolare(t);
  if (an) return { materiale: "acciaio", profilo: an.nome };
  const [x, y] = t.toLowerCase().split(/[x×*]/).map(numero);
  if (!(x > 0 && y > 0)) throw new Error(`Sezione come 30x50 in cm, o un profilo come IPE 300, HE 240 B, UPN 200, CHS 168,3x8, RHS 200x100x8, SHS 100x5, L 100x10, L 150x100x10 o un saldato IS 600x250x8x15 (h, b, tw, tf in mm).`);
  return { ...base, profilo: undefined, materiale: base.materiale === "acciaio" ? "ca" : base.materiale ?? "ca", b: x, h: y };
}
function scrivi(testo) {
  const [c, ...a] = testo.trim().split(/\s+/);
  if (!c) return;
  eco("Comando: " + testo.trim());
  const f = COMANDI[c.toLowerCase()];
  if (!f) return eco(`Comando sconosciuto: «${c}». Scrivi aiuto.`, true);
  try { const r = f(a); if (r) eco(r); } catch (e) { eco(e.message, true); }
}

// --- finestre ---
const VISTE = { pianta: "Pianta", "3d": "3D", modello: "Modello", verifiche: "Verifiche", elementi: "Elementi", scheda: "Scheda", studio: "Studio", norme: "Norme" };
function chiudi3d() { for (const v of viste3d.values()) v.distruggi(); viste3d.clear(); }
function vista(i, v) { if (stato.finestre[i] === "3d" && v !== "3d") { viste3d.get(i)?.distruggi(); viste3d.delete(i); } stato.finestre[i] = v; stato.attiva = i; aggiorna(); }
function disegnaFinestre() {
  const cont = $("finestre");
  if (cont.children.length !== stato.finestre.length) { chiudi3d(); cont.replaceChildren(...stato.finestre.map(() => crea("section", { className: "finestra" }))); }
  stato.finestre.forEach((v, i) => {
    const f = cont.children[i];
    f.classList.toggle("attiva", i === stato.attiva);
    f.onpointerdown = () => { if (stato.attiva !== i) { stato.attiva = i; for (const [k, x] of [...cont.children].entries()) x.classList.toggle("attiva", k === i); } };
    let titolo = f.querySelector(".finestra-titolo"), corpo = f.querySelector(".finestra-corpo"), piede = f.querySelector(".finestra-piede");
    if (!titolo) { titolo = crea("div", { className: "finestra-titolo" }); corpo = crea("div", { className: "finestra-corpo" }); piede = crea("div", { className: "finestra-piede" }); f.append(titolo, corpo, piede); }
    titolo.replaceChildren(...Object.entries(VISTE).map(([k, t]) => { const b = crea("button", { type: "button", textContent: t, onclick: () => vista(i, k) }); b.setAttribute("aria-pressed", k === v); return b; }));
    corpo.classList.toggle("tre-d", v === "3d");
    if (v === "3d") {
      if (!viste3d.has(i)) { corpo.replaceChildren(); viste3d.set(i, creaVista3D(corpo, { seleziona: (id) => seleziona(id) })); }
      viste3d.get(i).aggiorna(stato.p, stato.layer, stato.sel, stato.disciplina);
      piede.textContent = `Struttura · trascina per ruotare, rotella per lo zoom, clic per selezionare · pilastri, travi e solai colorati per tipo`;
      return;
    }
    try {
      const contenuto = { pianta: vistaPianta, modello: vistaModello, verifiche: vistaVerifiche, elementi: vistaElementi, scheda: vistaScheda, studio: vistaStudio, norme: vistaNorme }[v]();
      corpo.replaceChildren(contenuto);
    } catch (e) { corpo.replaceChildren(crea("p", { className: "testo-vista", textContent: e.message })); }
    piede.textContent = v === "pianta" ? `Pianta · ${pianoAttivo().nome}, quota ${fmt(pianoAttivo().quota)} m · strumento: ${stato.strumento}` : VISTE[v];
  });
}
const el = (t, a, testo, padre) => { const e = document.createElementNS(NS, t); for (const k in a) e.setAttribute(k, a[k]); if (testo != null) e.textContent = testo; padre?.appendChild(e); return e; };
const attenuato = (e) => stato.disciplina !== "misto" && (e.materiale ?? "ca") !== stato.disciplina;
const sezTesto = (e) => e.materiale === "acciaio" ? e.profilo : e.sez ? `${e.sez.b}×${e.sez.h}` : `${e.b}×${e.h}`;

function vistaPianta() {
  const p = stato.p, pi = pianoAttivo(), L = stato.layer;
  const xs = [0, 10, ...p.fili.map((f) => f.x)], ys = [0, 8, ...p.fili.map((f) => f.y)];
  const x0 = Math.min(...xs) - 2, x1 = Math.max(...xs) + 2, y0 = Math.min(...ys) - 2, y1 = Math.max(...ys) + 2;
  const svg = el("svg", { viewBox: `${x0} ${-y1} ${x1 - x0} ${y1 - y0}`, class: "pianta", role: "img", "aria-label": `Pianta di ${pi.nome}` });
  const k = (x1 - x0) / 60;
  for (let x = Math.ceil(x0); x <= x1; x++) el("line", { x1: x, x2: x, y1: -y1, y2: -y0, class: x % 5 ? "lv-g1" : "lv-g5" }, null, svg);
  for (let y = Math.ceil(y0); y <= y1; y++) el("line", { y1: -y, y2: -y, x1: x0, x2: x1, class: y % 5 ? "lv-g1" : "lv-g5" }, null, svg);
  const rip = P.ripartizione(p).carichi;
  if (L.solai) for (const s of p.solai.filter((x) => x.piano === pi.id)) {
    const r = el("rect", { x: s.x0, y: -s.y1, width: s.x1 - s.x0, height: s.y1 - s.y0, class: "lv-solaio" + (stato.sel === s.id ? " lv-scelto" : ""), "data-id": s.id }, null, svg);
    el("title", {}, `${s.id}: ${carichiSolaio(s)}, orditura ${s.orditura}`, r);
    const cx = (s.x0 + s.x1) / 2, cy = -(s.y0 + s.y1) / 2, d = 0.35 * Math.min(s.x1 - s.x0, s.y1 - s.y0);
    el("line", s.orditura === "x" ? { x1: cx - d, x2: cx + d, y1: cy, y2: cy, class: "lv-orditura" } : { x1: cx, x2: cx, y1: cy - d, y2: cy + d, class: "lv-orditura" }, null, svg);
    el("text", { x: cx, y: cy - k * 0.8, "font-size": k * 1.6, "text-anchor": "middle" }, s.id, svg);
    if (L.aree) el("rect", { ...(s.orditura === "x" ? { x: s.x0, y: -s.y1, width: (s.x1 - s.x0) / 2, height: s.y1 - s.y0 } : { x: s.x0, y: -s.y1, width: s.x1 - s.x0, height: (s.y1 - s.y0) / 2 }), class: "lv-area-a" }, null, svg);
  }
  if (L.travi) for (const t of p.travi.filter((x) => x.piano === pi.id)) {
    const A = P.filo(p, t.a), B = P.filo(p, t.b), c = rip.get(t.id), s = P.sezioneElemento(p, t);
    const l = el("line", { x1: A.x, y1: -A.y, x2: B.x, y2: -B.y, class: `lv-trave lv-${s.materiale}` + (stato.sel === t.id ? " lv-scelto" : ""), style: `stroke-width:${s.b / 100}; opacity:${attenuato(t) ? 0.3 : 1}`, "data-id": t.id }, null, svg);
    el("title", {}, `${t.id}: ${s.nome}; dai solai g ${fmt(c.g)}${c.g2 ? `, g2 ${fmt(c.g2)}` : ""}, q ${fmt(c.q)} kN/m`, l);
    el("text", { x: (A.x + B.x) / 2, y: -(A.y + B.y) / 2 - k * 0.6, "font-size": k * 1.3, "text-anchor": "middle", class: "lv-etichetta" }, `${t.id} ${sezTesto(t)}`, svg);
  }
  for (const f of p.fili) {
    const c = L.pilastri && p.pilastri.find((e) => e.filo === f.id && e.piano === pi.id);
    if (c) { const s = P.sezioneElemento(p, c); const r = el("rect", { x: f.x - s.b / 200, y: -f.y - s.h / 200, width: s.b / 100, height: s.h / 100, class: `lv-pilastro lv-${s.materiale}` + (stato.sel === c.id ? " lv-scelto" : ""), style: `opacity:${attenuato(c) ? 0.3 : 1}`, "data-id": c.id }, null, svg); el("title", {}, `${c.id}: ${s.nome} sul filo ${f.id}`, r); }
    if (!L.fili) continue;
    const g = el("circle", { cx: f.x, cy: -f.y, r: k * 0.3, class: "lv-filo" + (stato.attesa.includes(f.id) ? " atteso" : ""), "data-filo": f.id }, null, svg);
    el("title", {}, `${f.id} (${fmt(f.x)}; ${fmt(f.y)})`, g);
    el("text", { x: f.x + k * 0.7, y: -f.y + k * 1.6, "font-size": k * 1.3, class: "lv-nomefilo" }, f.id, svg);
  }
  svg.addEventListener("click", (ev) => clicPianta(ev, svg));
  svg.addEventListener("pointermove", (ev) => { const q = punto(ev, svg); $("coordinate").textContent = `x ${fmt(q.x, 2)} · y ${fmt(q.y, 2)} · z ${fmt(pi.quota, 2)} m`; });
  return svg;
}
function punto(ev, svg) { const m = svg.getScreenCTM().inverse(), q = new DOMPoint(ev.clientX, ev.clientY).matrixTransform(m); return { x: q.x, y: -q.y }; }
function clicPianta(ev, svg) {
  const id = ev.target.dataset?.id, idFilo = ev.target.dataset?.filo, s = stato.strumento;
  if (s === "seleziona") return seleziona(id ?? null);
  if (s === "cancella") { if (id) scrivi(`cancella ${id}`); return; }
  if (s === "filo") { const q = punto(ev, svg); return scrivi(`filo ${Math.round(q.x * 2) / 2},${Math.round(q.y * 2) / 2}`); }
  if (!idFilo) return eco("Fai clic su un filo (i cerchi).", true);
  if (s === "pilastro") return scrivi(`pilastro ${idFilo}`);
  stato.attesa.push(idFilo);
  if (stato.attesa.length < 2) { eco(`${idFilo} scelto: ora il secondo filo.`); return aggiorna(); }
  const [a, b] = stato.attesa; stato.attesa = [];
  const A = P.filo(stato.p, a), B = P.filo(stato.p, b);
  scrivi(s === "trave" ? `trave ${a} ${b}` : `solaio ${a} ${b} ${Math.abs(A.x - B.x) <= Math.abs(A.y - B.y) ? "x" : "y"}`);
}

function vistaModello() {
  const m = P.modelloCalcolo(stato.p), proietta = (n) => ({ u: n.x + 0.55 * n.y, v: n.z + 0.32 * n.y });
  const pts = m.nodi.map(proietta), us = [0, ...pts.map((q) => q.u)], vs = [0, ...pts.map((q) => q.v)];
  const u0 = Math.min(...us) - 1.5, u1 = Math.max(...us) + 1.5, v0 = Math.min(...vs) - 1.5, v1 = Math.max(...vs) + 1.5, k = (u1 - u0) / 70;
  const svg = el("svg", { viewBox: `${u0} ${-v1} ${u1 - u0} ${v1 - v0}`, class: "pianta modello", role: "img", "aria-label": "Modello di calcolo" });
  for (const a of m.aste) {
    const A = proietta(m.nodi[a.i - 1]), B = proietta(m.nodi[a.j - 1]);
    const l = el("line", { x1: A.u, y1: -A.v, x2: B.u, y2: -B.v, class: `lv-asta-${a.tipo}` + (stato.sel === a.elemento ? " lv-scelto" : ""), "data-id": a.elemento }, null, svg);
    el("title", {}, `Asta ${a.id} (${a.elemento}): ${a.sez.nome}, nodi ${a.i}-${a.j}${a.tipo === "trave" ? `, G ${fmt(a.g)}${a.g2 ? ` G2 ${fmt(a.g2)}` : ""} Q ${fmt(a.q)} kN/m` : ""}`, l);
    el("text", { x: (A.u + B.u) / 2, y: -(A.v + B.v) / 2 - k * 0.4, "font-size": k * 1.2, class: "lv-etichetta", "text-anchor": "middle" }, a.id, svg);
  }
  for (const n of m.nodi) {
    const q = proietta(n);
    if (n.vincolo === "incastro") el("rect", { x: q.u - k * 0.8, y: -q.v, width: k * 1.6, height: k * 0.6, class: "lv-incastro" }, null, svg);
    el("circle", { cx: q.u, cy: -q.v, r: k * 0.3, class: "lv-nodo3" }, null, svg);
    el("text", { x: q.u + k * 0.5, y: -q.v + k * 1.3, "font-size": k * 1.1, class: "lv-nomefilo" }, n.id, svg);
  }
  svg.addEventListener("click", (ev) => seleziona(ev.target.dataset?.id ?? null));
  return crea("div", {}, crea("p", { className: "testo-vista", textContent: `Modello generato dal disegno: ${m.nodi.length} nodi, ${m.aste.length} aste, ${m.nodi.filter((n) => n.vincolo === "incastro").length} incastri alla base.` }), svg);
}

/** Combinazione SLU del lavoro in una riga: γG1, γG2 (se la norma lo distingue) e γQ. */
function testoCombinazione(p) {
  const g2 = P.coefficientiG2(p);
  return `${fmt(p.combinazione.G)} G${g2 ? `1 + ${fmt(g2[0])} G2` : ""} + ${fmt(p.combinazione.Q)} Q`;
}
const carichiSolaio = (s) => `g = ${fmt(s.g)}${s.g2 ? `, g2 = ${fmt(s.g2)}` : ""}, q = ${fmt(s.q)}${s.categoria ? ` (categoria ${s.categoria})` : ""}${s.neve ? `, neve = ${fmt(s.neve)}` : ""} kN/m²`;
/** Tabella delle combinazioni [2.5.1]-[2.5.7] generate dai carichi del lavoro. */
function tabellaCombinazioni(p) {
  const uso = { fondamentale: "verifiche di resistenza", rara: "tensioni e frecce", frequente: "fessure", quasiPermanente: "tensioni e fessure", sismica: "da calcolare: manca E", eccezionale: "da calcolare: manca Ad", masse: `${fmt(P.pesoSismico(p), 1)} kN in tutto` };
  const box = crea("div", {}), azioni = P.azioniProgetto(p);
  if (p.norma !== "NTC 2018") { box.append(crea("p", { className: "nota", textContent: "Le combinazioni automatiche seguono le NTC 2018: con un'altra norma l'inviluppo usa la sua combinazione di base, con tutti i variabili insieme." })); return box; }
  const t = crea("table", { innerHTML: "<caption>Combinazioni delle azioni (NTC 2018 §2.5.3)</caption><thead><tr><th>Combinazione</th><th>Dominante</th><th>Azioni</th><th>Uso</th><th>Formula</th></tr></thead>" }), corpo = crea("tbody");
  for (const c of P.combinazioniProgetto(p)) corpo.append(crea("tr", {}, ...[c.nome, c.dominante ?? "—", c.testo, uso[c.tipo], c.rif].map((x) => crea("td", { textContent: x }))));
  t.append(corpo);
  box.append(t, crea("p", { className: "nota", textContent: `Azioni variabili presenti: ${azioni.map((a) => AZIONI[a.tipo].nome).join("; ") || "nessuna"}. Ogni variabile entra solo dove peggiora l'effetto. I carichi d'uso di categorie diverse agiscono insieme, senza ψ0 fra loro: a favore di sicurezza. Carichi e categoria si cambiano nelle proprietà di ogni solaio.` }));
  return box;
}

/** Neve e vento dai dati del sito, con i passi, il pulsante per i solai e le forze sui telai. */
function climaVista(p) {
  const box = crea("div", {}, crea("h2", { textContent: "Neve e vento" }));
  const nota = (t, classe = "nota") => box.append(crea("p", { className: classe, textContent: t }));
  const passi = (titolo, x) => box.append(crea("details", { innerHTML: `<summary>${esc(titolo)}</summary>${passiHtml({ gruppi: [["NTC 2018, cap. 3", x.passi]], avvisi: [] })}` }));
  if (p.norma !== "NTC 2018") { nota("Il calcolo di neve e vento segue le NTC 2018."); return box; }
  const apri = crea("button", { textContent: "Dati di neve e vento", onclick: () => preferenze(false, "Neve e vento") });
  try {
    const n = P.neveProgetto(p);
    if (n) {
      const cop = P.solaiCopertura(p), qs = Math.round(n.qs * 1000) / 1000, fatto = cop.length && cop.every((s) => (s.neve ?? 0) === qs);
      box.append(crea("p", { textContent: `Neve in copertura: qs = ${fmt(n.qs, 3)} kN/m². Solai di copertura: ${cop.map((s) => s.id).join(", ") || "nessuno"}${fatto ? ", già caricati con questo valore" : ""}.` }));
      if (cop.length && !fatto) box.append(crea("button", { className: "primario", textContent: "Applica la neve ai solai di copertura", onclick: () => scrivi("neve") }));
      passi("Passi della neve", n);
      if (n.casi.length > 1) nota(`Due falde, tre casi (Fig. 3.4.3): ${n.casi.map((c) => `${c.nome} ${c.q.map((v) => fmt(v, 3)).join(" e ")}`).join("; ")} kN/m². Ai solai va il valore massimo.`);
      n.avvisi.forEach((t) => nota(t));
    } else nota("Neve: scegli la zona per calcolarla, oppure scrivi il carico nelle proprietà dei solai.");
    const v = P.ventoProgetto(p);
    if (v) {
      for (const dir of ["x", "y"]) if (v[dir]) {
        const w = v[dir], t = crea("table", { innerHTML: `<caption>Vento in direzione ${dir}: categoria di esposizione ${v.categoria}, b = ${fmt(w.b)} m, d = ${fmt(w.d)} m, h = ${fmt(w.h)} m, spinta ${fmt(w.totale, 1)} kN</caption><thead><tr><th>Telaio</th><th>Solaio a [m]</th><th>Larghezza [m]</th><th>Sopravento [kN]</th><th>Sottovento [kN]</th></tr></thead>` }), corpo = crea("tbody");
        for (const x of w.forze) corpo.append(crea("tr", {}, ...[`${dir === "x" ? "y" : "x"} = ${fmt(x.telaio)} m`, fmt(x.z), fmt(x.larghezza), fmt(x.Fsopra), fmt(x.Fsotto)].map((c) => crea("td", { textContent: c }))));
        t.append(corpo); box.append(t); passi(`Passi del vento in direzione ${dir}`, w);
        nota(`Copertura piana, coefficienti globali (Circ. Tab. C3.3.III): ${fmt(w.copertura.pA, 3)} kN/m² nella fascia sopravento di ${fmt(w.copertura.fascia)} m, ±${fmt(w.copertura.pB, 3)} kN/m² altrove. Non entra nei telai: per coperture leggere il sollevamento si verifica a parte.`);
      }
      v.note.forEach((t) => nota(t));
      nota("Ogni telaio prende la facciata fino a metà della distanza dai telai vicini: non si conta la ripartizione del solaio rigido né la torsione della pianta. Le forze sono sui nodi dei solai, nei due versi; la fascia più bassa va in fondazione.");
    } else nota("Vento: scegli la zona per portarlo nei telai.");
  } catch (e) { nota(e.message, "errore"); }
  box.append(apri);
  return box;
}
/** Spostamenti laterali dei telai con i limiti della Tab. 4.2.XIII. */
/** Spostamenti laterali con limite e passi, una riga per piano e una per la sommità; null se il calcolo non vale. */
function righeLaterali(p) {
  const righe = calcoloValido(p) ? p.calcolo.spostamenti : null, tipo = P.tipoLaterale(p), fuori = [];
  if (!righe) return null;
  for (const t of righe) {
    for (const x of t.piani) {
      const v = verificaLaterale({ d: x.d, h: x.h, tipo }), nome = P.piano(p, x.piano).nome;
      fuori.push({ telaio: t.telaio, cosa: `δ, ${nome}`, luogo: nome, x, valore: x.d, limite: v.limd, sfruttamento: v.sfruttamento, passi: v.passi });
    }
    const s = t.sommita, v = verificaLaterale({ d: 0, h: s.H, D: s.D, H: s.H, tipo });
    if (v.limD) fuori.push({ telaio: t.telaio, cosa: "Δ, sommità", luogo: "sommità", x: s, valore: s.D, limite: v.limD, sfruttamento: v.sfruttamento, passi: v.passi.slice(1) });
  }
  return fuori;
}
function lateraliVista(p) {
  const box = crea("div", {}, crea("h2", { textContent: "Spostamenti laterali" })), nota = (t) => box.append(crea("p", { className: "nota", textContent: t }));
  const righe = righeLaterali(p), lim = LIMITI_LATERALI[P.tipoLaterale(p)];
  if (!righe) { nota("Calcola i telai (scheda Acciaio o Cemento armato) per avere gli spostamenti orizzontali."); return box; }
  const corpo = crea("tbody"), passi = righe.map((r) => [`${r.telaio}, ${r.luogo} (${r.x.pilastro})`, r.passi]);
  for (const r of righe) corpo.append(crea("tr", {}, ...[r.telaio, r.cosa, r.x.pilastro, fmt(r.valore, 2), fmt(r.limite, 2)].map((c) => crea("td", { textContent: c })), crea("td", {}, crea("span", { className: classeSfr(r.sfruttamento), textContent: fmt(r.sfruttamento, 3) })), crea("td", { textContent: r.x.su.join(", ") || "solo permanenti" })));
  const t = crea("table", { innerHTML: `<caption>${esc(lim.nome)}: δ ≤ h/${lim.d}${lim.D ? `, Δ ≤ H/${lim.D}` : ""} (NTC 2018 Tab. 4.2.XIII)</caption><thead><tr><th>Telaio</th><th>Spostamento</th><th>Pilastro</th><th>Valore [mm]</th><th>Limite [mm]</th><th>Sfruttamento</th><th>Variabili che lo aumentano</th></tr></thead>` });
  t.append(corpo); box.append(t, crea("details", { innerHTML: `<summary>Passi degli spostamenti laterali</summary>${passiHtml({ gruppi: passi, avvisi: [] })}` }));
  if (!P.ventoProgetto(p)) nota("Nel lavoro non c'è il vento: questi spostamenti vengono solo dai carichi verticali. Scegli la zona di vento per la verifica con le azioni orizzontali.");
  nota("Combinazione caratteristica [2.5.2], calcolo elastico del primo ordine; ogni telaio si sposta per conto suo, senza la ripartizione del solaio rigido.");
  if (p.pilastri.some((c) => (c.materiale ?? "ca") === "ca")) nota("La tabella è scritta per le costruzioni di acciaio: per il c.a. è un riferimento (§4.1.2.2.2 non dà valori) e la rigidezza è quella della sezione intera; con la fessurazione gli spostamenti crescono.");
  return box;
}
function vistaVerifiche() {
  const box = crea("div", { className: "testo-vista" }), p = stato.p;
  const telai = P.telai(p), m = P.modelloCalcolo(p);
  box.innerHTML = `<h2>Telai piani</h2><p>Ogni telaio va al motore 2D con i carichi ripartiti dai solai e la combinazione ${testoCombinazione(p)} (${esc(norma(p.norma).rifComb)}). Il calcolo spaziale arriva con il motore 3D.</p>`;
  const corpo = crea("tbody");
  for (const tl of telai) {
    const c = tl.direzione === "x" ? "y" : "x", n = m.aste.filter((a) => Math.abs(m.nodi[a.i - 1][c] - tl.valore) < 1e-6 && Math.abs(m.nodi[a.j - 1][c] - tl.valore) < 1e-6).length;
    corpo.append(crea("tr", {}, crea("td", { textContent: tl.nome }), crea("td", { textContent: n }), crea("td", {}, crea("button", { className: "primario", textContent: "Calcola", onclick: () => mandaAlCalcolo(tl.direzione, tl.valore) }))));
  }
  const t = crea("table", { innerHTML: "<thead><tr><th>Telaio</th><th>Aste</th><th></th></tr></thead>" }); t.append(corpo);
  box.append(t);
  if (!telai.length) box.append(crea("p", { textContent: "Nessun telaio: disegna almeno una trave su due pilastri." }));
  if (p.solai.length) box.append(tabellaCombinazioni(p));
  box.append(climaVista(p), lateraliVista(p));
  return box;
}
// --- verifiche degli elementi: sollecitazioni dal calcolo dei telai (inviluppo) o scritte a mano, che hanno la precedenza ---
const CARPENTERIA = () => stato.p.carpenteria ?? "S275";
/** Il calcolo salvato vale solo se gli script dei telai sono gli stessi di quando è stato fatto. */
const calcoloValido = (p) => !!p.calcolo && p.calcolo.firma === P.firmaCalcoli(p);
/** Sollecitazioni da usare: a mano (campo per campo) oppure dall'inviluppo del calcolo, se ancora valido. */
function sollecitazioni(p, e, valido = calcoloValido(p)) {
  const a = e.soll ?? {}, c = valido ? e.sollCalc : null, mano = (k) => a[k] != null && a[k] !== "";
  if (!c && !["MEd", "VEd", "NEd", "Mz", "Tt"].some(mano)) return null;
  return {
    mano: a, calc: c,
    MEd: mano("MEd") ? [{ M: a.MEd, lato: "a mano", da: "scritto a mano" }] : c ? [
      { M: c.Mpos, k: "Mpos", lato: "campata, fibre inferiori tese", da: c.da.Mpos },
      { M: c.Mneg_i, k: "Mneg_i", lato: "appoggio iniziale, fibre superiori tese", da: c.da.Mneg_i },
      { M: c.Mneg_j, k: "Mneg_j", lato: "appoggio finale, fibre superiori tese", da: c.da.Mneg_j }].filter((x) => x.M > 1e-9) : [],
    VEd: mano("VEd") ? a.VEd : c?.VEd ?? 0,
    NEd: mano("NEd") ? a.NEd : c ? (c.NEd > 1e-9 ? c.NEd : -c.Nt) : 0,
    L0: a.L0, fonte: c && !["MEd", "VEd", "NEd"].every(mano) ? `inviluppo del calcolo (${c.telai.join(", ")})` : "scritte a mano",
  };
}
/** Verifica di un elemento; null se mancano le sollecitazioni o se il materiale non ha ancora verifiche. */
/** Momenti e tagli di un pilastro per direzione: i telai «y = …» sono in direzione x (flessione con altezza bx), gli altri in y. */
function pianiPilastro(c) {
  const out = { Mx: 0, My: 0, Vx: 0, Vy: 0, telaiX: [], telaiY: [] };
  for (const [nome, v] of Object.entries(c?.piani ?? {})) {
    const k = nome.startsWith("Telaio y") ? "x" : "y";
    out["M" + k] = Math.max(out["M" + k], v.M); out["V" + k] = Math.max(out["V" + k], v.V); out["telai" + k.toUpperCase()].push(nome);
  }
  return out;
}
const CAMPI_PILASTRO = ["NEd", "Mx", "My", "Vx", "Vy", "L0"];
/** Lunghezza dell'elemento [m]: distanza fra i fili per le travi, altezza di piano per i pilastri. */
const lunghezzaElemento = (p, e) => { if (e.filo) return altezzaPiano(p, e); const a = P.filo(p, e.a), b = P.filo(p, e.b); return Math.hypot(b.x - a.x, b.y - a.y); };
const altezzaPiano = (p, e) => P.piano(p, e.piano).quota - (P.pianoSotto(p, e.piano)?.quota ?? 0);
/** Pilastro in c.a.: barre, staffe e pressoflessione deviata con le sollecitazioni del calcolo o scritte a mano. */
function verificaPilastroCA(p, e, valido) {
  const a = e.soll ?? {}, c = valido ? e.sollCalc : null, mano = (k) => a[k] != null && a[k] !== "";
  if (!c && !CAMPI_PILASTRO.slice(0, 5).some(mano)) return null;
  const pp = pianiPilastro(c), val = (k, calc) => (mano(k) ? a[k] : calc);
  const NEd = val("NEd", c?.NEd ?? 0), Nmin = mano("NEd") ? NEd : (c?.Nmin ?? NEd);
  const sz = P.sezioneElemento(p, e), L0 = mano("L0") ? a.L0 : altezzaPiano(p, e);
  const sol = { NEd, Nmin, Mx: val("Mx", pp.Mx), My: val("My", pp.My), Vx: val("Vx", pp.Vx), Vy: val("Vy", pp.Vy) };
  const r = pilastroCA({ bx: sz.b * 10, by: sz.h * 10, ...sol, L0x: L0, altezza: altezzaPiano(p, e), cls: p.cls, acc: p.acciaio });
  const avvisi = [...r.avvisi];
  if (!mano("L0")) avvisi.push(`Lunghezza libera di inflessione presa uguale all'altezza di piano, ${fmt(L0)} m (β = 1): va scelta in base ai vincoli d'estremità (§4.1.2.3.9.2).`);
  if (c) avvisi.push("Dal calcolo: N massimo e minimo con i momenti massimi dei due piani presi insieme, a favore di sicurezza. Ogni telaio piano porta i momenti del suo piano: x dai telai y = …, y dai telai x = ….");
  return {
    riassunto: `${r.barre.n} φ${r.barre.phi}; staffe φ${r.staffe.phi}/${r.staffe.s}`, sfruttamento: r.sfruttamento,
    fonte: c && !CAMPI_PILASTRO.slice(0, 5).every(mano) ? `inviluppo del calcolo (${c.telai.join(", ")})` : "scritte a mano",
    dettaglio: `NEd ${fmt(NEd)} kN (minimo ${fmt(Nmin)} kN), Mx ${fmt(sol.Mx)} kNm, My ${fmt(sol.My)} kNm, Vx ${fmt(sol.Vx)} kN, Vy ${fmt(sol.Vy)} kN, l0 = ${fmt(L0)} m → indice della pressoflessione deviata ${fmt(r.indice, 3)} (≤ 1)`,
    gruppi: r.gruppi, avvisi,
    html: () => {
      const disegno = (asse, b, h) => svgDominio(dominioMN({ b, h, strati: r.strati[asse], cls: p.cls, acc: p.acciaio, punti: 48 }),
        r.verifiche.map((x) => ({ N: x.N, M: x["M" + asse], dentro: x.indice <= 1 })));
      return `<h3>Domini M-N con i punti di verifica</h3><div class="domini"><figure>${disegno("x", sz.h * 10, sz.b * 10)}<figcaption>Flessione nel piano x-z</figcaption></figure><figure>${disegno("y", sz.b * 10, sz.h * 10)}<figcaption>Flessione nel piano y-z</figcaption></figure></div><p class="nota">Ogni punto è una coppia (NEd, MEd) di verifica in una direzione; la pressoflessione deviata [4.1.19] somma le due direzioni, quindi un punto dentro il dominio non basta da solo.</p>`;
    },
  };
}
/** Frecce di una trave dall'inviluppo del calcolo (combinazione caratteristica), con i limiti della Tab. 4.2.XII scelti nelle Preferenze. */
function frecceTrave(p, e, valido, ca) {
  const fr = valido ? e.sollCalc?.freccia : null;
  if (!fr) return null;
  const v = verificaFrecce({ d1: fr.d1, d2: fr.d2, L: fr.L, tipo: P.esercizioDi(p).frecce });
  const origine = { cosa: "Abbassamenti dal calcolo dei telai", formula: `rispetto alla corda fra gli estremi della trave, L = ${fmt(fr.L)} m: δ1 = ${fmt(fr.d1, 2)} mm dai permanenti, δ2 = ${fmt(fr.d2, 2)} mm dai variabili${fr.su.length ? ` sulle travi ${fr.su.join(", ")}` : ""} (che abbassano la sezione), a x = ${fmt(fr.x, 2)} m`, fonte: "NTC 2018 §4.2.4.2.1, [2.5.2]" };
  return {
    v, gruppo: [`Spostamenti verticali${ca ? " (freccia elastica istantanea, sezione intera)" : ""}`, [origine, ...v.passi]],
    testo: `; freccia ${fmt(v.dmax, 1)} mm (limite ${fmt(v.limMax, 1)})`,
    avvisi: ca ? ["Freccia del c.a. calcolata in campo elastico con la sezione intera di calcestruzzo (Ecm): nella combinazione caratteristica serve come primo controllo, con i limiti della Tab. 4.2.XII presi a riferimento. Fessurazione, viscosità e ritiro sono nella freccia a lungo termine, che si calcola con i momenti del calcolo dei telai."] : [],
  };
}
function verificaElemento(p, e, valido) {
  if ((e.materiale ?? "ca") === "ca" && p.pilastri.includes(e)) return verificaPilastroCA(p, e, valido);
  const s = sollecitazioni(p, e, valido), mat = e.materiale ?? "ca", trave = p.travi.includes(e);
  if (!s) return null;
  const avvisiCalc = [];
  if (s.calc && trave && !s.mano.NEd) avvisiCalc.push("Lo sforzo normale delle travi dal calcolo non entra nel taglio (σcp = 0): a favore di sicurezza se è di compressione.");
  if (s.calc && !trave) avvisiCalc.push(`Pilastro in ${s.calc.telai.length} telai piani: N è la somma dei telai; i momenti sono per piano (${Object.entries(s.calc.piani).map(([t, v]) => `${t}: ${fmt(v.M)} kNm`).join("; ")}). La flessione deviata non è ancora trattata: qui il momento maggiore è applicato attorno all'asse forte, e non è a favore di sicurezza se agisce attorno all'asse debole.`);
  if (s.calc) avvisiCalc.push("Inviluppo per sovrapposizione degli effetti: in ogni sezione il variabile di ogni trave entra solo se peggiora l'effetto (disposizione a scacchiera), con γG sfavorevole o 1,0, e γG2 1,5 o 0,8 per i permanenti non strutturali (Tab. 2.6.I). Con più azioni variabili ognuna è a turno la dominante e le altre hanno ψ0 (Tab. 2.5.I). Il variabile di un solaio è trattato trave per trave.");
  if (mat === "ca" && trave) {
    const sz = P.sezioneElemento(p, e), casi = s.MEd.length ? s.MEd : [{ M: 0, lato: "", da: "" }];
    const r = casi.map((m) => ({ m, r: traveCA({ b: sz.b * 10, h: sz.h * 10, MEd: m.M, VEd: s.VEd, NEd: trave && s.calc && !s.mano.NEd ? 0 : s.NEd, cls: p.cls, acc: p.acciaio }) }));
    const ps = r[0].r.progettoStaffe?.scelta, st = r[0].r.staffe;
    const sigla = (l) => l.startsWith("campata") ? " inf." : l.startsWith("appoggio iniziale") ? " sup. i" : l.startsWith("appoggio finale") ? " sup. j" : " tesi";
    const ferri = r.map(({ m, r: x }) => `${x.barre.n} φ${x.barre.phi}${sigla(m.lato)}`).join(" · ");
    // stati limite di esercizio con i ferri scelti: solo con i momenti del calcolo (combinazioni rara, frequente, quasi permanente)
    const sle = valido && e.sollSLE && !s.mano.MEd ? e.sollSLE : null, es = P.esercizioDi(p);
    const eser = sle ? r.filter(({ m }) => m.k).map(({ m, r: x }) => ({ m, v: esercizioTrave({ b: sz.b * 10, h: sz.h * 10, d: x.d, dp: x.dp, As: x.barre.area, Asp: x.montaggio.n * areaBarra(x.montaggio.phi), phi: x.barre.phi, c: 38, interasse: x.barre.n > 1 ? (sz.b * 10 - 2 * 38 - x.barre.phi) / (x.barre.n - 1) : sz.b * 10,
      momenti: { rara: sle.rara[m.k], frequente: sle.frequente[m.k], quasiPermanente: sle.quasiPermanente[m.k] }, cls: p.cls, acc: p.acciaio, ambiente: es.ambiente }) })) : [];
    const fc = frecceTrave(p, e, valido, true);
    // freccia a lungo termine (combinazione quasi permanente) con i ferri di campata
    const rc = sle?.quasiPermanente.freccia?.tot > 0 ? r.find(({ m }) => m.k === "Mpos")?.r : null, fq = rc ? sle.quasiPermanente.freccia : null;
    const lt = fq ? frecciaCA({ b: sz.b * 10, h: sz.h * 10, d: rc.d, dp: rc.dp, As: rc.barre.area, Asp: rc.montaggio.n * areaBarra(rc.montaggio.phi), L: fq.L, fel: fq.tot, M: sle.quasiPermanente.Mpos, Mrara: sle.rara.Mpos, cls: p.cls, acc: p.acciaio }) : null;
    const avvisiLT = lt ? ["Freccia a lungo termine: una sola sezione, quella di campata, vale per tutta la trave; umidità 55 % e carico a 30 giorni (valori di progetto del programma, da adattare al caso). Con tramezzi o finiture fragili il libro chiede L/500: quel controllo non è automatico."] : [];
    const avvisiSLE = sle ? [`Esercizio: categoria ${es.categoria} (Tab. 2.5.I), condizioni ${es.ambiente}, armatura poco sensibile; copriferro delle barre 38 mm (30 + staffa φ8); n = 15.`]
      : ["Verifiche di esercizio (tensioni e fessure) solo con i momenti del calcolo dei telai: con il momento scritto a mano mancano le combinazioni rara, frequente e quasi permanente."];
    return {
      riassunto: `${ferri}${ps ? `; staffe φ${ps.phi}/${ps.s}` : ""}`, sfruttamento: Math.max(...r.map((x) => x.r.sfruttamento), ...eser.map((x) => x.v.sfruttamento), fc?.v.sfruttamento ?? 0, lt?.sfruttamento ?? 0), fonte: s.fonte,
      dettaglio: r.map(({ m, r: x }) => `MEd ${fmt(m.M)} kNm${m.lato ? ` (${m.lato}${m.da && m.da !== "scritto a mano" ? `, da ${m.da}` : ""})` : ""} → MRd ${fmt(x.flessione.MRd)} kNm`).join("; ") + (st ? `; VEd ${fmt(s.VEd)} kN → VRd ${fmt(st.VRd)} kN` : "") + eser.map(({ m, v }) => `; esercizio ${m.lato.split(",")[0]}: σc ${fmt(v.tensioni.rara.sc, 1)} N/mm², wk ${fmt(v.fessure.quasiPermanente.wk, 2)} mm`).join("") + (fc?.testo ?? "") + (lt ? `; a lungo termine ${fmt(lt.tot, 1)} mm (limite ${fmt(lt.lim, 1)})` : ""),
      gruppi: [...r.flatMap(({ m, r: x }) => [[`Progetto dei ferri tesi${m.lato ? `, ${m.lato}` : ""}`, x.progetto.passi], [`Verifica a flessione con i ferri scelti (d = ${fmt(x.d, 1)} mm)`, x.flessione.passi]]), ["Taglio senza staffe", r[0].r.senzaStaffe.passi], ...(r[0].r.progettoStaffe ? [["Progetto delle staffe", r[0].r.progettoStaffe.passi], ["Verifica a taglio con le staffe", st.passi]] : []), ...eser.map(({ m, v }) => [`Stati limite di esercizio, ${m.lato}`, v.passi]), ...(fc ? [fc.gruppo] : []), ...(lt ? [["Freccia a lungo termine (combinazione quasi permanente)", [{ cosa: "Freccia elastica dal calcolo dei telai", formula: `fel = ${fmt(fq.tot, 2)} mm su L = ${fmt(fq.L)} m, con Ecm e la sezione intera di calcestruzzo`, fonte: "NTC 2018 [2.5.4]" }, ...lt.passi]]] : [])],
      avvisi: [...new Set(r.flatMap((x) => x.r.avvisi)), ...avvisiCalc, ...avvisiSLE, ...new Set(eser.flatMap((x) => x.v.avvisi)), ...(fc?.avvisi ?? []), ...avvisiLT],
    };
  }
  if (mat === "acciaio") {
    const nome = e.profilo ?? "IPE 270";
    if (!PROFILI_VERIFICA[nome] && !nomeUPN(nome) && !nomeTubo(nome) && !nomeRettangolare(nome) && !nomeAngolare(nome) && !nomeSaldato(nome)) throw new Error(`${nome}: geometria del profilo non ancora in archivio per le verifiche.`);
    const L0 = s.L0 ?? (trave ? 0 : P.piano(p, e.piano).quota - (P.pianoSotto(p, e.piano)?.quota ?? 0));
    const MEd = Math.max(0, ...s.MEd.map((m) => Math.abs(m.M)));
    const Llt = trave && s.L0 ? s.L0 : 0;
    if (nomeAngolare(nome)) {
      const ra = astaAngolare({ profilo: nome, acciaio: CARPENTERIA(), NEd: s.NEd, MEd, Mz: s.mano.Mz ?? 0, VEd: s.VEd, Tt: s.mano.Tt ?? 0, L0, Llt, bulloni: s.mano.fori ?? 0, d0: s.mano.d0 ?? 0, p1: s.mano.p1 ?? 0, e2: s.mano.e2 ?? 0, ala: s.mano.ala ?? 0 });
      const avvFreccia = trave ? ["Freccia della trave con angolare non verificata: con la flessione deviata lo spostamento non sta nel piano del carico."] : [];
      if (s.mano.Tt && s.mano.schemaT) avvFreccia.push("Vincoli per la torsione non usati: negli angolari le ali si incontrano nel centro di taglio, l'ingobbamento è trascurabile (Iw = 0).");
      return {
        riassunto: `${ra.nome} ${CARPENTERIA()}${s.NEd > 0 ? `, classe ${ra.sezione.classe === 3 ? "1-3" : 4} in compressione` : s.NEd < 0 ? ", trazione" : ""}${ra.flessione?.classe === 4 && (MEd || s.mano.Mz) ? ", classe 4 in flessione" : ""}`, sfruttamento: ra.sfruttamento, fonte: s.fonte,
        dettaglio: `NEd ${fmt(s.NEd)} kN${ra.trazione ? ` → Nt,Rd ${fmt(ra.trazione.Nt)} kN` : ""}${ra.instabilita ? ` → Nb,Rd ${fmt(ra.instabilita.Nb)} kN (L0 = ${fmt(L0)} m, modo ${ra.instabilita.modo})` : ""}${ra.flessione ? `, ${MEd || s.mano.Mz ? `MEd ${fmt(MEd)} kNm` : "momento N·eN"} → σ ${fmt(ra.flessione.sigma, 1)} N/mm²` : ""}${ra.svergolamento ? `, Mb,Rd ${fmt(ra.svergolamento.Mb)} kNm (L = ${fmt(Llt)} m)` : ""}${ra.pressoInflessione ? `, presso-flessione ${fmt(ra.pressoInflessione.sfruttamento, 3)}` : ""}`,
        gruppi: [["Asta con angolare", ra.passi]],
        avvisi: [...ra.avvisi, ...avvisiCalc, ...avvFreccia],
      };
    }
    const Mz = s.mano.Mz ?? 0, Tt = s.mano.Tt ?? 0, fori = s.mano.fori ?? 0, d0 = s.mano.d0 ?? 0;
    if (fori > 0 && !(d0 > 0)) throw new Error("Fori: scrivi anche il diametro d0 [mm].");
    const tubo = nomeTubo(nome) || nomeRettangolare(nome), schemaT = tubo ? "" : s.mano.schemaT ?? "";
    const Lt = s.L0 ?? lunghezzaElemento(p, e), asta = nomeRettangolare(nome) ? astaRettangolare : nomeTubo(nome) ? astaTubo : nomeUPN(nome) ? astaUPN : astaAcciaio;
    const r = asta({ profilo: nome, acciaio: CARPENTERIA(), NEd: s.NEd, MEd, Mz, VEd: s.VEd, L0, Llt, fori, d0, Tt, schemaT: Tt ? schemaT : "", Lt });
    const avvTor = Tt && s.mano.schemaT && !schemaT ? [`Schema di torsione non usato: ${nome} è una sezione chiusa, l'ingobbamento è trascurato.`] : [];
    const avvFori = fori > 0 && tubo ? ["Fori: per i tubi la sezione netta non è ancora calcolata, i fori non sono considerati."] : fori > 0 && !(s.NEd < 0) ? [`I ${fori} fori contano solo per la trazione (sezione netta [4.2.7]); in compressione e flessione di classe 1 e 2 non riducono la resistenza.`] : [];
    const avvLT = trave ? [Llt ? `Svergolamento con L = ${fmt(Llt)} m fra i ritegni torsionali, momento uniforme (C1 = 1, f = 1): a favore di sicurezza.` : "Svergolamento non verificato: si assume l'ala compressa trattenuta dal solaio. Agli appoggi è compressa l'ala inferiore: se non è trattenuta, scrivi in L0 la distanza fra i ritegni e la verifica si fa."] : [];
    const fc = trave ? frecceTrave(p, e, valido, false) : null;
    return {
      riassunto: `${nome} ${CARPENTERIA()}, classe ${r.sezione.classe}`, sfruttamento: Math.max(r.sfruttamento, fc?.v.sfruttamento ?? 0), fonte: s.fonte,
      dettaglio: `NEd ${fmt(s.NEd)} kN, MEd ${fmt(MEd)} kNm${Mz ? `, Mz ${fmt(Mz)} kNm` : ""}, VEd ${fmt(s.VEd)} kN → Mc,Rd ${fmt(r.sezione.Mc)} kNm, Vc,Rd ${fmt(r.sezione.Vc)} kN${r.instabilita ? `, Nb,Rd ${fmt(r.instabilita.Nb)} kN (L0 = ${fmt(L0)} m)` : ""}${r.svergolamento ? `, Mb,Rd ${fmt(r.svergolamento.Mb)} kNm (L = ${fmt(Llt)} m)` : ""}${r.pressoInflessione ? `, presso-flessione ${fmt(r.pressoInflessione.sfruttamento, 3)}` : ""}${r.biassiale ? `, biassiale ${fmt(r.biassiale.sfruttamento, 3)}` : ""}${r.torsione ? `, τt ${fmt(r.torsione.tau, 1)} N/mm², Vpl,T,Rd ${fmt(r.torsione.VplT)} kN${r.torsione.mista ? `, con l'ingobbamento impedito σ ${fmt(r.torsione.mista.s, 1)} N/mm² (${fmt(r.torsione.mista.sfruttamento, 3)})` : ""}` : ""}${r.trazione ? `, Nt,Rd ${fmt(r.trazione.Nt)} kN con ${fori} fori` : ""}${fc?.testo ?? ""}`,
      gruppi: [["Resistenza della sezione", r.sezione.passi], ...(r.instabilita ? [["Instabilità dell'asta compressa", r.instabilita.passiAsta ?? r.instabilita.passi.slice(4)]] : []), ...(r.svergolamento ? [["Svergolamento (instabilità flesso-torsionale)", r.svergolamento.passi]] : []), ...(r.pressoInflessione ? [["Stabilità a compressione e flessione", r.pressoInflessione.passi]] : []), ...(r.biassiale ? [["Flessione biassiale della sezione", r.biassiale.passi.filter((x) => x.cosa.startsWith("Resistenze") || x.cosa.startsWith("Verifica"))]] : []), ...(r.trazione ? [["Trazione con la sezione forata", r.trazione.passi]] : []), ...(r.torsione ? [["Torsione", r.torsione.passi]] : []), ...(fc ? [fc.gruppo] : [])],
      avvisi: [...r.avvisi, ...avvisiCalc, ...avvLT, ...avvFori, ...avvTor],
    };
  }
  return null;
}
const classeSfr = (u) => !(u <= 1) ? "sfr-ko" : u > 0.8 ? "sfr-medio" : "sfr-ok";
function passiHtml(v) {
  return v.gruppi.map(([t, ps]) => `<h3>${esc(t)}</h3><ol class="passi">${ps.map((q) => `<li><strong>${esc(q.cosa)}</strong>: ${esc(q.formula)}${q.fonte ? ` <span class="fonte">${esc(q.fonte)}</span>` : ""}</li>`).join("")}</ol>`).join("")
    + (v.avvisi.length ? `<ul class="avvisi">${v.avvisi.map((a) => `<li>${esc(a)}</li>`).join("")}</ul>` : "");
}

// --- calcolo di tutti i telai con il motore Python, senza lasciare la pagina ---
let motorePronto = null;
function motore() {
  motorePronto ??= new Promise((ok, ko) => {
    const w = new Worker("motore.js", { type: "module" });
    w.onmessage = ({ data }) => { if (data.tipo === "pronto") ok(w); else if (data.tipo === "avvio-fallito") { motorePronto = null; ko(new Error("Il motore non è partito: " + data.errore)); } };
    w.onerror = (e) => { motorePronto = null; ko(new Error("Il motore non è partito: " + (e.message ?? "errore sconosciuto"))); };
  });
  return motorePronto;
}
const eseguiScript = (w, script) => new Promise((ok) => { w.onmessage = ({ data }) => { if (data.tipo === "esito") ok(data.esito); }; w.postMessage(script); });
async function calcolaTelai() {
  if (stato.calcolo) return eco("Il calcolo è già in corso.");
  const p = stato.p, calc = P.calcoliTelai(p), firma = P.firmaCalcoli(p), pesi = P.pesiPilastri(p), coeff = P.coefficientiInviluppo(p);
  if (!calc.length) return eco("Nessun telaio da calcolare: disegna almeno una trave su due pilastri.", true);
  stato.calcolo = "avvio del motore"; aggiorna();
  eco("Avvio del motore di calcolo… la prima volta può servire qualche secondo.");
  try {
    const w = await motore(), esiti = [];
    for (const [i, c] of calc.entries()) {
      stato.calcolo = `${c.telaio} (${i + 1} di ${calc.length})`; aggiorna();
      const r = await eseguiScript(w, c.script);
      if (!r.ok) throw new Error(`${c.telaio}: ${r.errore}`);
      const valori = P.leggiInviluppo(r.testo), male = Object.entries(valori.equilibrio).filter(([, e]) => !(e < 1e-6));
      if (male.length || !(r.dati.equilibrio < 1e-6)) throw new Error(`${c.telaio}: equilibrio fra carichi e reazioni non verificato (${male.map(([k]) => k).join(", ") || "combinazione"}), risultati scartati.`);
      esiti.push({ telaio: c.telaio, valori, casi: Object.keys(valori.casi).length });
    }
    const ctrl = P.controlloPiedi(p, esiti);
    if (!ctrl.ok) throw new Error(`Controllo globale non riuscito: al piede dei pilastri arrivano G = ${fmt(ctrl.somma.G)}, G2 = ${fmt(ctrl.somma.G2)} e Q = ${fmt(ctrl.somma.Q)} kN, i carichi sono G = ${fmt(ctrl.totale.G)}, G2 = ${fmt(ctrl.totale.G2)} e Q = ${fmt(ctrl.totale.Q)} kN. Risultati scartati.`);
    const inv = P.inviluppo(esiti, { coeff, pesi }), nCasi = esiti.reduce((s, e) => s + e.casi, 0);
    // combinazioni di esercizio: stesso inviluppo con G = 1 e i variabili moltiplicati per 1, ψ1 o ψ2 dove peggiorano l'effetto
    const sle = Object.fromEntries(Object.entries(P.coefficientiEsercizio(p)).map(([k, c]) => [k, P.inviluppo(esiti, { coeff: c, pesi })]));
    modifica((q) => {
      for (const e of [...q.travi, ...q.pilastri]) {
        if (inv[e.id]) e.sollCalc = inv[e.id]; else delete e.sollCalc;
        if (inv[e.id] && q.travi.includes(e)) e.sollSLE = Object.fromEntries(Object.entries(sle).map(([k, v]) => [k, { Mpos: v[e.id].Mpos, Mneg_i: v[e.id].Mneg_i, Mneg_j: v[e.id].Mneg_j, ...(k === "quasiPermanente" && v[e.id].freccia ? { freccia: v[e.id].freccia } : {}) }]));
        else delete e.sollSLE;
      }
      q.calcolo = { firma, spostamenti: P.spostamentiLaterali(p, esiti), data: new Date().toISOString(), telai: esiti.length, casi: nCasi, metodo: `γG = ${coeff.G.map((g) => fmt(g)).join(" o ")}, ${ctrl.totale.G2 ? `γG2 = ${coeff.G2.map((g) => fmt(g)).join(" o ")}, ` : ""}γQ = ${fmt(coeff.Q)} sui variabili che peggiorano l'effetto,${coeff.combi.length > 1 ? ` dominante a turno (${[...new Set(coeff.combi.map((c) => c.dominante))].join(", ")}), le altre con ψ0,` : ""} ${coeff.parti + 1} sezioni per asta (${coeff.rif})` };
    });
    eco(`Calcolati ${esiti.length} telai, ${nCasi} casi di carico uno per uno, equilibrio verificato in ognuno; al piede dei pilastri arrivano tutti i carichi (G = ${fmt(ctrl.totale.G)} kN${ctrl.totale.G2 ? `, G2 = ${fmt(ctrl.totale.G2)} kN` : ""}, Q = ${fmt(ctrl.totale.Q)} kN). Sollecitazioni aggiornate nella vista Elementi.`);
  } catch (e) { eco(e.message, true); }
  finally { stato.calcolo = null; aggiorna(); }
}

function vistaElementi() {
  const p = stato.p, ca = stato.verifica === "ca", box = crea("div", { className: "testo-vista" }), valido = calcoloValido(p);
  const elementi = ca ? p.travi.filter((e) => (e.materiale ?? "ca") === "ca") : [...p.travi, ...p.pilastri].filter((e) => e.materiale === "acciaio");
  box.innerHTML = ca
    ? `<h2>Travi in c.a.</h2><p>Le sollecitazioni vengono dall'inviluppo del calcolo dei telai; quelle scritte a mano hanno la precedenza, campo per campo. Il programma propone ferri tesi (in campata e all'appoggio) e staffe e li verifica (NTC 2018 §4.1.2.3, §4.1.6.1.1). Calcestruzzo ${esc(p.cls)}, acciaio ${esc(p.acciaio)}, copriferro 30 mm, staffe φ8, 2 φ12 di montaggio.</p>`
    : `<h2>Aste in acciaio</h2><p>Le sollecitazioni vengono dall'inviluppo del calcolo dei telai; quelle scritte a mano (NEd positivo = compressione) hanno la precedenza. Classe della sezione, resistenze e instabilità (NTC 2018 §4.2). Per i pilastri L0 è l'altezza di piano se non la scrivi; per le travi L0 è la distanza fra i ritegni torsionali e attiva la verifica a svergolamento (§4.2.4.1.3.2).</p>`;
  const riga = crea("p", { className: "riga-calcolo" });
  riga.append(crea("button", { type: "button", className: "primario", textContent: stato.calcolo ? "Calcolo in corso…" : "Calcola i telai", disabled: !!stato.calcolo, onclick: calcolaTelai }), " ",
    crea("span", { className: !p.calcolo ? "" : valido ? "sfr-ok" : "sfr-ko", textContent: stato.calcolo ? `Calcolo: ${stato.calcolo}` : !p.calcolo ? "Telai non ancora calcolati." : valido ? `Calcolo del ${new Date(p.calcolo.data).toLocaleString("it-IT")}: ${p.calcolo.telai} telai, ${p.calcolo.casi} casi di carico; inviluppo con ${p.calcolo.metodo}.` : "Il modello è cambiato dopo l'ultimo calcolo: i risultati sono superati e non si usano. Ricalcola i telai." }));
  box.append(riga);
  if (!ca) {
    const sc = crea("select", { onchange: () => modifica((q) => { q.carpenteria = sc.value; }) });
    for (const k of Object.keys(ACCIAI_CARPENTERIA)) sc.add(new Option(k)); sc.value = CARPENTERIA();
    box.append(crea("label", { textContent: "Acciaio da carpenteria (Tab. 4.2.I) " }, sc));
  }
  if (!elementi.length) { box.append(crea("p", { textContent: ca ? "Nessuna trave in c.a.: disegnane una con la disciplina Calcestruzzo." : "Nessun elemento in acciaio: passa alla disciplina Acciaio e disegna travi o pilastri." })); return box; }
  const unita = { MEd: "kNm", Mz: "kNm", Tt: "kNm", fori: "n.", d0: "mm", p1: "mm", e2: "mm", ala: "mm", VEd: "kN", NEd: "kN", L0: "m", Mx: "kNm", My: "kNm", Vx: "kN", Vy: "kN" };
  const suggerito = (e, c, pilastroCa) => {
    const x = valido ? e.sollCalc : null;
    if (!x) return c === "L0" && pilastroCa ? fmt(altezzaPiano(p, e)) : "";
    if (pilastroCa) {
      const pp = pianiPilastro(x);
      if (c === "NEd") return `${fmt(x.NEd, 1)} / ${fmt(x.Nmin ?? x.NEd, 1)}`;
      if (c in pp) return fmt(pp[c], 1);
      return c === "L0" ? fmt(altezzaPiano(p, e)) : "";
    }
    if (c === "MEd") return ca ? `−${fmt(x.Mneg_i, 1)} / +${fmt(x.Mpos, 1)} / −${fmt(x.Mneg_j, 1)}` : fmt(Math.max(x.Mpos, x.Mneg), 1);
    if (c === "VEd") return fmt(x.VEd, 1);
    if (c === "NEd") return fmt(x.NEd > 1e-9 ? x.NEd : -x.Nt, 1);
    return "";
  };
  const tabella = (lista, campi, pilastroCa) => {
  const corpo = crea("tbody");
  for (const e of lista) {
    let v = null, err = "";
    try { v = verificaElemento(p, e, valido); } catch (x) { err = x.message; }
    const tr = crea("tr", { className: stato.sel === e.id ? "scelta" : "" });
    tr.append(crea("td", {}, crea("button", { type: "button", className: "collegamento", textContent: e.id, onclick: () => seleziona(e.id) })), crea("td", { textContent: P.sezioneElemento(p, e).nome }));
    for (const c of campi) {
      if (c === "schemaT") {
        const sc = crea("select", { title: "Vincoli e carico per la torsione: decide quanta parte di Tt va in ingobbamento impedito [4.2.29]", onchange: () => modifica((q) => { const x = elemento(q, e.id); x.soll = { ...(x.soll ?? {}), schemaT: sc.value || undefined }; }) });
        sc.add(new Option("ingobbamento libero", "")); for (const [k, t] of Object.entries(SCHEMI_TORSIONE)) sc.add(new Option(t, k));
        sc.value = e.soll?.schemaT ?? ""; tr.append(crea("td", {}, sc)); continue;
      }
      const inp = crea("input", { type: "text", inputMode: "decimal", value: e.soll?.[c] ?? "", placeholder: suggerito(e, c, pilastroCa), title: `${c} [${unita[c]}]: vuoto = valore del calcolo (in grigio)`, className: "numero-corto" });
      inp.onchange = () => modifica((q) => { const x = elemento(q, e.id); const val = inp.value.trim() === "" ? undefined : numero(inp.value); if (val !== undefined && !Number.isFinite(val)) throw new Error(`${c}: scrivi un numero.`); x.soll = { ...(x.soll ?? {}), [c]: val }; });
      tr.append(crea("td", {}, inp));
    }
    tr.append(crea("td", { textContent: err || (v ? v.riassunto : "—") }), crea("td", { className: v ? classeSfr(v.sfruttamento) : "", textContent: v ? `${fmt(100 * v.sfruttamento, 0)} %` : "" }));
    corpo.append(tr);
  }
  const t = crea("table", { className: "tabella-verifiche", innerHTML: `<thead><tr><th>Elemento</th><th>Sezione</th>${campi.map((c) => c === "schemaT" ? "<th>Vincoli per la torsione</th>" : `<th>${c} [${unita[c]}]</th>`).join("")}<th>Esito</th><th>Sfruttamento</th></tr></thead>` });
  t.append(corpo); box.append(t);
  };
  if (ca) {
    tabella(elementi, ["MEd", "VEd", "NEd"], false);
    box.append(crea("p", { className: "nota", textContent: "In grigio i valori del calcolo; per le travi: appoggio iniziale (−, fibre superiori tese) / campata (+, inferiori tese) / appoggio finale (−). Un valore scritto a mano sostituisce quello del calcolo." }));
    const pil = p.pilastri.filter((e) => (e.materiale ?? "ca") === "ca");
    box.append(crea("div", { innerHTML: `<h2>Pilastri in c.a.</h2><p>Barre lungo il perimetro, staffe e pressoflessione deviata (NTC 2018 §4.1.2.3.4.2, [4.1.19]; armature [4.1.46], §4.1.6.1.2). Per NEd in grigio la compressione massima e la minima. Mx agisce nel piano x-z (altezza b della sezione), My nel piano y-z (altezza h). L0 vuoto = altezza di piano.</p>` }));
    if (pil.length) tabella(pil, CAMPI_PILASTRO, true); else box.append(crea("p", { textContent: "Nessun pilastro in c.a." }));
  } else {
    tabella(elementi, ["NEd", "MEd", "Mz", "VEd", "Tt", "schemaT", "L0", "fori", "d0", "p1", "e2", "ala"], false);
    box.append(crea("p", { className: "nota", textContent: "MEd agisce nel piano dell'anima (asse forte), Mz nel piano delle ali (asse debole): Mz si scrive a mano e attiva la flessione biassiale [4.2.38]-[4.2.39]. Tt è il momento torcente interno massimo (all'incastro o all'appoggio: metà della coppia, se questa è in mezzeria). La colonna «Vincoli per la torsione» sceglie vincoli e carico: con un ingobbamento impedito nascono anche tensioni normali nelle ali (I, H e UPN); la luce è L0, o la lunghezza dell'elemento se L0 è vuoto. «fori» è il numero di fori nella stessa sezione trasversale, d0 il loro diametro: servono per la trazione con la sezione netta [4.2.7]. Per gli angolari (L 100x10, o L 150x100x10 a lati disuguali) collegati su una sola ala «fori» è il numero di bulloni in fila, p1 il passo, e2 la distanza del foro dal bordo (serve con un solo bullone), «ala» la larghezza dell'ala collegata quando i lati sono disuguali (vuoto = la minore, a favore di sicurezza); MEd agisce nel piano dell'ala lunga." }));
  }
  const sel = [...elementi, ...(ca ? p.pilastri.filter((e) => (e.materiale ?? "ca") === "ca") : [])].find((e) => e.id === stato.sel);
  if (sel) { try { const v = verificaElemento(p, sel, valido); if (v) box.append(crea("div", { innerHTML: `<h2>Passi di ${esc(sel.id)}</h2><p>Sollecitazioni: ${esc(v.fonte)}. ${esc(v.dettaglio)}</p>${v.html ? v.html() : ""}${passiHtml(v)}` })); } catch { /* errore già in tabella */ } }
  else box.append(crea("p", { className: "nota", textContent: "Seleziona un elemento (clic sul nome) per vederne i passi di calcolo, anche nella finestra Studio." }));
  return box;
}
function mandaAlCalcolo(direzione, valore) {
  try { localStorage.setItem("script", P.scriptTelaio(stato.p, { direzione, valore })); } catch { /* memoria non disponibile */ }
  location.href = "./";
  return "Apro il calcolo…";
}

/** Carico di progetto di una trave tutta carica, una voce per azione dominante. */
function carichiSLU(p, a) {
  const co = P.coefficientiInviluppo(p), out = [];
  for (const c of co.combi) {
    const t = [[co.G[0], a.g], ...(a.g2 ? [[co.G2[0], a.g2]] : []), ...Object.entries(a.qc).map(([z, v]) => [c.k[z], v])].filter(([k]) => k > 0);
    const conto = t.map(([k, v]) => `${fmt(k, 3)} × ${fmt(v)}`).join(" + ");
    if (!out.some((x) => x.conto === conto)) out.push({ dominante: c.dominante, conto, qd: t.reduce((s, [k, v]) => s + k * v, 0) });
  }
  return out;
}
/** Riduzioni dei sovraccarichi ammesse dal §3.1.4.1: si mostrano, il calcolo usa i carichi interi. */
function riduzioni(p, a) {
  if (p.norma !== "NTC 2018") return "";
  const base = P.esercizioDi(p).categoria;
  if (a.tipo === "trave") {
    const cat = Object.keys(a.qc).filter((k) => a.qc[k] && AZIONI[k || base].gruppo === "carichi d'uso").map((k) => k || base);
    return cat.length === 1 && a.area > 0 ? ((x) => `<li>${esc(x.passi[0].formula)} (NTC 2018 [3.1.1], area d'influenza ${fmt(a.area)} m²): ${x.alfa < 1 ? "riduzione ammessa del carico d'uso. Il calcolo non la applica, a favore di sicurezza" : "nessuna riduzione del carico d'uso"}.</li>`)(riduzioneArea(cat[0], a.area)) : "";
  }
  const e = elemento(p, a.elemento), z0 = P.piano(p, e.piano).quota, sopra = p.piani.filter((x) => x.quota >= z0 - 1e-6 && p.solai.some((s) => s.piano === x.id && s.q > 0));
  const cat = new Set(p.solai.filter((s) => s.q > 0 && sopra.some((x) => x.id === s.piano)).map((s) => s.categoria || base));
  return p.piani.length > 3 && cat.size === 1 && sopra.length > 2 ? `<li>${esc(riduzionePiani([...cat][0], sopra.length).passi[0].formula)}: riduzione ammessa per ${sopra.length} piani caricati (NTC 2018 [3.1.2]). Il calcolo non la applica, a favore di sicurezza.</li>` : "";
}
// --- scheda di verifica: raccoglie i risultati delle altre viste, senza rifare conti propri ---
function datiScheda(p) {
  const valido = calcoloValido(p), voci = [], allegati = [];
  for (const [lista, tipo] of [[p.travi, "Travi"], [p.pilastri, "Pilastri"]]) for (const e of lista) {
    const mat = e.materiale ?? "ca", voce = { nome: e.id, gruppo: `${tipo} in ${{ ca: "c.a.", acciaio: "acciaio", legno: "legno" }[mat] ?? mat}` };
    try {
      voce.sezione = P.sezioneElemento(p, e).nome;
      const v = verificaElemento(p, e, valido);
      if (v) Object.assign(voce, v, { figura: v.html?.() });
      else voce.errore = mat === "legno" ? "la verifica del legno è nella Libreria" : "mancano le sollecitazioni: calcola i telai o scrivile a mano";
    } catch (x) { voce.errore = x.message; }
    voci.push(voce);
  }
  for (const r of righeLaterali(p) ?? []) voci.push({ nome: `${r.telaio}, ${r.luogo}`, gruppo: "Spostamenti laterali", sezione: r.x.pilastro, riassunto: `${fmt(r.valore, 2)} mm (limite ${fmt(r.limite, 2)})`,
    sfruttamento: r.sfruttamento, dettaglio: `Variabili che lo aumentano: ${r.x.su.join(", ") || "nessuno, solo permanenti"}`, gruppi: [["Spostamento e limite", r.passi]], avvisi: [] });
  if (p.norma === "NTC 2018") {
    if (p.solai.length) allegati.push({ titolo: "Combinazioni delle azioni", gruppi: [["Combinazioni (NTC 2018 §2.5.3)", P.combinazioniProgetto(p).map((c) => ({ cosa: `${c.nome}${c.dominante ? `, dominante ${c.dominante}` : ""}`, formula: c.testo, fonte: c.rif }))]] });
    for (const [titolo, f] of [["Neve", () => { const n = P.neveProgetto(p); return n && [["Neve", n]]; }], ["Vento", () => { const v = P.ventoProgetto(p); return v && ["x", "y"].filter((d) => v[d]).map((d) => [`Vento in direzione ${d}`, v[d]]); }]]) {
      try { for (const [t, x] of f() ?? []) allegati.push({ titolo: t, gruppi: [[t, x.passi]], avvisi: x.avvisi }); } catch (x) { allegati.push({ titolo, gruppi: [], avvisi: [x.message] }); }
    }
  }
  const avvisi = [];
  if (!valido) avvisi.push(p.calcolo ? "Il calcolo dei telai non corrisponde più al lavoro: qui valgono solo le sollecitazioni scritte a mano. Ricalcola i telai." : "Telai non ancora calcolati: qui valgono solo le sollecitazioni scritte a mano.");
  if (p.norma !== "NTC 2018") avvisi.push(`Il lavoro è in ${p.norma}, ma le verifiche degli elementi seguono le NTC 2018.`);
  const usa = (m) => [...p.travi, ...p.pilastri].some((e) => (e.materiale ?? "ca") === m), es = P.esercizioDi(p);
  return {
    titolo: p.titolo, data: new Date().toLocaleDateString("it-IT"), avvisi, voci, allegati,
    dati: [["Norma", p.norma], ...(usa("ca") ? [["Calcestruzzo e acciaio per c.a.", `${p.cls}, ${p.acciaio}`], ["Condizioni ambientali", es.ambiente]] : []), ...(usa("acciaio") ? [["Acciaio da carpenteria", CARPENTERIA()]] : []), ["Combinazione di base", testoCombinazione(p)],
      ["Solai", p.solai.map((s) => `${s.id}: ${carichiSolaio(s)}`).join("; ") || "nessuno"], ["Calcolo", valido ? `${P.telai(p).length} telai piani, inviluppo delle combinazioni` : "non valido o non eseguito"]],
    limiti: ["Azione sismica: le combinazioni sismiche non sono ancora calcolate.", "Solai, fondazioni, nodi trave-pilastro e unioni.", "Comportamento spaziale: i telai sono piani, senza la ripartizione del solaio rigido e senza la torsione della pianta.", "Effetti del secondo ordine dell'intero telaio (P-Δ): sono considerati solo nei singoli pilastri, dove i passi lo dicono.", "Resistenza al fuoco e durabilità, salvo le voci riportate nei passi."],
  };
}
function vistaScheda() {
  const box = crea("div", { className: "testo-vista scheda" });
  box.innerHTML = schedaHtml(datiScheda(stato.p));
  const apri = (si) => box.querySelectorAll("details").forEach((x) => { x.open = si; });
  box.prepend(crea("div", { className: "scheda-comandi" },
    crea("button", { className: "primario", textContent: "Stampa o salva in PDF", onclick: () => window.print() }),
    ...(calcoloValido(stato.p) || !P.telai(stato.p).length ? [] : [crea("button", { textContent: "Calcola i telai", onclick: calcolaTelai })]),
    crea("button", { textContent: "Apri tutto", onclick: () => apri(true) }), crea("button", { textContent: "Chiudi tutto", onclick: () => apri(false) })));
  return box;
}
// In stampa esce solo la scheda, intera e con i passi aperti: si copia fuori dalle finestre, che hanno altezza fissa.
addEventListener("beforeprint", () => {
  const s = document.querySelector(".scheda"); if (!s) return;
  const copia = s.cloneNode(true); copia.id = "stampa"; copia.querySelector(".scheda-comandi")?.remove(); copia.querySelectorAll("details").forEach((x) => { x.open = true; });
  document.body.append(copia); document.body.classList.add("con-stampa");
});
addEventListener("afterprint", () => { document.getElementById("stampa")?.remove(); document.body.classList.remove("con-stampa"); });
function vistaStudio() {
  const box = crea("div", { className: "testo-vista" }), p = stato.p, id = stato.sel;
  if (!id) { box.innerHTML = "<h2>Studio</h2><p>Seleziona un elemento nella pianta, nel 3D o nel modello: qui compaiono i passi che portano ai suoi numeri.</p>"; return box; }
  const m = P.modelloCalcolo(p), a = m.aste.find((x) => x.elemento === id), s = p.solai.find((x) => x.id === id);
  let html = `<h2>Studio di ${esc(id)}</h2>`;
  if (a?.tipo === "trave") html += `<ol class="passi">${a.conti.map((c) => `<li>${esc(c)}</li>`).join("")}<li>Totale: G = ${fmt(a.g)} kN/m${a.g2 ? `, G2 = ${fmt(a.g2)} kN/m` : ""}, Q = ${fmt(a.q)} kN/m</li>${riduzioni(p, a)}${carichiSLU(p, a).map((c) => `<li>Allo SLU (${esc(p.norma)})${c.dominante ? `, dominante: ${esc(c.dominante)}` : ""}: q<sub>d</sub> = ${esc(c.conto)} = ${fmt(c.qd)} kN/m (${esc(norma(p.norma).rifComb)})</li>`).join("")}<li>Rigidezza: E = ${fmt(a.sez.E / 1000, 0)} N/mm², J = ${fmt(a.sez.I * 1e8, 0)} cm⁴ (${esc(P.MATERIALI[a.sez.materiale])})</li></ol>
  <p class="nota">Il carico del solaio arriva per metà luce dei travetti: schema di travetti semplicemente appoggiati.</p>`;
  else if (a?.tipo === "pilastro") html += `<p>Pilastro ${esc(a.sez.nome)}, ${esc(P.MATERIALI[a.sez.materiale].toLowerCase())}, peso proprio ${fmt(a.g, 3)} kN/m. Nel telaio piano lavora a pressoflessione: lo sforzo normale arriva dalle travi dei piani sopra.</p><ul>${riduzioni(p, a)}</ul>`;
  else if (s) html += `<p>Solaio ${fmt(s.x1 - s.x0)} × ${fmt(s.y1 - s.y0)} m, travetti in direzione ${s.orditura}, luce ${fmt(s.orditura === "x" ? s.x1 - s.x0 : s.y1 - s.y0)} m. Carichi: ${carichiSolaio(s)}.</p>`;
  const e = elemento(p, id);
  if (e) { try { const v = verificaElemento(p, e); if (v) html += `<h2>Verifica di ${esc(id)}</h2><p>Sollecitazioni: ${esc(v.fonte)}. ${esc(v.dettaglio)}; sfruttamento <span class="${classeSfr(v.sfruttamento)}">${fmt(100 * v.sfruttamento, 0)} %</span></p>${passiHtml(v)}`; } catch (x) { html += `<p>${esc(x.message)}</p>`; } }
  box.innerHTML = html;
  return box;
}

// --- norme: confronto e aggiornamento ---
function vistaNorme() {
  const p = stato.p, box = crea("div", { className: "testo-vista" }), salvato = leggiNorme();
  box.innerHTML = `<h2>Norme del mondo</h2><p>Norma del lavoro: <strong>${esc(p.norma)}</strong>. Cambiala qui sotto o in Preferenze: cambiano la combinazione di carico e i coefficienti dei materiali. Solo le norme segnate come verificate hanno ogni numero ricontrollato sul testo ufficiale; le altre servono per confronto e studio.</p>`;
  const sel = crea("select", { ariaLabel: "Norma" }); for (const n of NORME) sel.add(new Option(`${n.paese} · ${n.id}`, n.id)); sel.value = p.norma;
  sel.onchange = () => cambiaNorma(sel.value);
  box.append(crea("p", {}, crea("label", { textContent: "Norma " }, sel), " ", crea("button", { type: "button", textContent: "Controlla aggiornamenti", onclick: () => aggiornaNorme(true) })));
  const g = 5, q = 2, righe = confrontaCombinazioni(g, q);
  const t = crea("table", { innerHTML: `<caption>Carico di progetto per g = ${g} e q = ${q} kN/m²</caption><thead><tr><th>Paese</th><th>Norma</th><th>Combinazione</th><th>q<sub>d</sub> [kN/m²]</th><th>Stato</th></tr></thead>` });
  const corpo = crea("tbody");
  for (const r of righe) corpo.append(crea("tr", { className: r.norma === p.norma ? "scelta" : "", innerHTML: `<td>${esc(r.paese)}</td><td>${esc(r.norma)}</td><td>${esc(r.formula)}</td><td>${fmt(r.qd)}</td><td>${r.verificata ? "verificata" : "da verificare"}</td>` }));
  t.append(corpo); box.append(t);
  box.append(crea("h3", { textContent: "Stato delle norme" }));
  const ul = crea("ul");
  for (const n of salvato?.norme ?? []) ul.append(crea("li", { innerHTML: `<strong>${esc(n.nome)}</strong> (${esc(n.paese)}): ${esc(n.stato)}. ${esc(n.nota)} Controllata il ${esc(n.controllata)}. <a href="${esc(n.fonte)}" target="_blank" rel="noopener">Fonte</a>` }));
  box.append(salvato ? ul : crea("p", { textContent: "Premi «Controlla aggiornamenti» per scaricare lo stato delle norme." }));
  if (salvato) box.append(crea("p", { className: "nota", textContent: `Archivio delle norme del ${salvato.aggiornato}; ultimo controllo ${new Date(salvato.controllo).toLocaleString("it-IT")}.` }));
  return box;
}
function cambiaNorma(id) {
  const n = norma(id);
  modifica((p) => { p.norma = n.id; p.combinazione = { ...n.combinazione }; });
  eco(`Norma: ${n.id} (${n.paese}). Combinazione ${n.formula}.${n.verificata ? "" : " Valori da verificare sul testo ufficiale prima dell'uso professionale."}`, !n.verificata);
}
function leggiNorme() { try { return JSON.parse(localStorage.getItem(MEMORIA_NORME)); } catch { return null; } }
/** Scarica l'archivio delle norme (prima dal sito pubblicato, poi dalla copia locale) e segnala cosa è cambiato. */
async function aggiornaNorme(esplicito = false) {
  const prima = leggiNorme();
  let dati = null;
  for (const url of ["https://mscigliuolo.github.io/travemaestra-app/app/norme.json", "norme.json"]) {
    try {
      const r = await fetch(url, { cache: "no-store", signal: AbortSignal.timeout(6000) });
      if (r.ok) { dati = await r.json(); break; }
    } catch { /* provo il successivo */ }
  }
  if (!dati) { if (esplicito) eco("Non riesco a scaricare l'archivio delle norme: controlla la connessione.", true); return; }
  const cambiate = dati.norme.filter((n) => { const v = prima?.norme?.find((x) => x.id === n.id); return !v || v.stato !== n.stato || v.versione !== n.versione || v.nota !== n.nota; });
  localStorage.setItem(MEMORIA_NORME, JSON.stringify({ ...dati, controllo: Date.now() }));
  if (prima && cambiate.length) eco(`Norme aggiornate (${dati.aggiornato}): ${cambiate.map((n) => `${n.nome} → ${n.stato}`).join("; ")}.`);
  else if (esplicito) eco(`Norme controllate: archivio del ${dati.aggiornato}, ${prima ? "nessuna novità" : `${dati.norme.length} norme`}.`);
  if (stato.finestre.includes("norme")) aggiorna();
}

// --- pannelli: layer, progetto, proprietà, note ---
function disegnaLato() {
  for (const b of document.querySelectorAll("[data-lato]")) b.setAttribute("aria-pressed", b.dataset.lato === stato.lato);
  const box = $("lato-sinistro");
  if (stato.lato === "layer") {
    const hex = (c) => "#" + c.toString(16).padStart(6, "0");
    const voci = [["pilastri", "Pilastri", hex(COLORI.pilastro)], ["travi", "Travi", hex(COLORI.trave)], ["solai", "Solai", hex(COLORI.solaio)], ["fili", "Fili fissi", hex(COLORI.filo)], ["aree", "Aree di carico", "#a594d8"]];
    const ul = crea("ul", { className: "layer" });
    for (const [k, t, c] of voci) {
      const i = crea("input", { type: "checkbox", checked: stato.layer[k], id: "layer-" + k, onchange: () => { stato.layer[k] = i.checked; aggiorna(); } });
      ul.append(crea("li", {}, i, crea("span", { className: "campione", style: `background:${c}` }), crea("label", { htmlFor: "layer-" + k, textContent: t })));
    }
    box.replaceChildren(crea("p", { className: "nota", textContent: `Disciplina: ${NOMI_DISC[stato.disciplina]}` }), ul);
    return;
  }
  const p = stato.p, ul = crea("ul", { className: "albero" });
  for (const r of [...P.riepilogo(p)].reverse()) {
    const b = crea("button", { textContent: `${r.id} · ${r.nome} · ${fmt(r.quota)} m`, onclick: () => { stato.piano = r.id; aggiorna(); } });
    b.setAttribute("aria-pressed", r.id === pianoAttivo().id);
    const sub = crea("ul");
    for (const e of [...r.pilastri, ...r.travi, ...r.solai]) {
      const c = crea("button", { textContent: `${e.id} ${e.filo ? "pilastro " + e.filo : e.a ? `trave ${e.a}-${e.b}` : "solaio"}`, onclick: () => { stato.piano = r.id; seleziona(e.id); } });
      c.setAttribute("aria-pressed", stato.sel === e.id); sub.append(crea("li", {}, c));
    }
    const li = crea("li", {}, b);
    if (sub.children.length) { const d = crea("details", { open: r.id === pianoAttivo().id }, crea("summary", { textContent: `${r.pilastri.length} pilastri, ${r.travi.length} travi, ${r.solai.length} solai` }), sub); li.append(d); }
    ul.append(li);
  }
  box.replaceChildren(ul, crea("p", { className: "nota", textContent: `Fili fissi: ${p.fili.map((f) => f.id).join(", ") || "nessuno"}` }));
}
function griglia(gruppi) {
  const dl = crea("dl", { className: "griglia-prop" });
  for (const [titolo, righe] of gruppi) {
    dl.append(crea("div", { className: "gruppo-prop", textContent: titolo }));
    for (const [k, v] of righe) dl.append(crea("dt", { textContent: k }), v instanceof Node ? crea("dd", {}, v) : crea("dd", { textContent: v }));
  }
  return dl;
}
function disegnaProprieta() {
  const p = stato.p, id = stato.sel, box = $("proprieta"), e = elemento(p, id);
  const testa = crea("div", { className: "pannello-titolo" }, crea("span", { textContent: "Proprietà" }));
  if (!e) {
    const s = p.sito, u = P.periodoRiferimento(p.uso ?? {});
    box.replaceChildren(testa, crea("div", {}, crea("h2", { textContent: p.titolo }), griglia([
      ["Norma", [["Norma", p.norma], ["Combinazione", testoCombinazione(p)], ["VN · CU · VR", `${u.VN} · ${fmt(u.CU)} · ${fmt(u.VR)} anni`]]],
      ["Materiali", [["Calcestruzzo", p.cls], ["Armatura", p.acciaio], ["Legno", p.legno ?? "GL24h"]]],
      ["Sito", [["Località", s.nome || "—"], ["Lat, lon", s.lat != null && s.lat !== "" ? `${fmt(s.lat, 6)}°, ${fmt(s.lon, 6)}°` : "—"], ["Quota, nord", `${fmt(s.quota || 0)} m, ${fmt(s.nord || 0)}°`], ["Sistema", s.crs]]],
    ]), crea("p", { className: "nota", textContent: "Seleziona un elemento per vederne le proprietà." })));
    return;
  }
  const tipo = e.orditura ? "solaio" : e.filo ? "pilastro" : "trave";
  const ingresso = (nome, valore, attr = {}) => crea("input", { name: nome, value: valore ?? "", ...attr });
  const form = crea("form", {});
  let gruppi;
  if (tipo === "solaio") gruppi = [["Carichi", [["g [kN/m²]", ingresso("g", e.g, { type: "number", step: "any", min: 0, title: "Permanente strutturale G1; anche i portati di intensità ben definita (Tab. 2.6.I, nota 1)" })],
    ["g2 [kN/m²]", ingresso("g2", e.g2 ?? 0, { type: "number", step: "any", min: 0, title: "Permanente non strutturale G2 (Tab. 2.6.I)" })], ["q [kN/m²]", ingresso("q", e.q, { type: "number", step: "any", min: 0, title: "Carico d'uso (Tab. 3.1.II)" })],
    ["Categoria", (() => { const s = crea("select", { name: "categoria" }); s.add(new Option(`Come nelle Preferenze (${P.esercizioDi(p).categoria})`, "")); for (const [k, c] of Object.entries(CATEGORIE)) s.add(new Option(c.nome, k)); s.value = e.categoria ?? ""; return s; })()],
    ["Tab. 3.1.II", (() => { const s = crea("select", { name: "uso", title: "Scrive q e categoria con i valori della Tab. 3.1.II" }); s.add(new Option("Scegli per compilare q…", "")); for (const [k, u] of Object.entries(SOVRACCARICHI)) s.add(new Option(`${k} · ${u.nome}: ${u.minimo ? "≥ " : ""}${fmt(u.qk)}`, k)); return s; })()],
    ["Neve [kN/m²]", ingresso("neve", e.neve ?? 0, { type: "number", step: "any", min: 0, title: "Carico neve sulla copertura (§3.4): si scrive a mano o con il comando neve" })], ["Orditura", (() => { const s = crea("select", { name: "orditura" }); s.add(new Option("x")); s.add(new Option("y")); s.value = e.orditura; return s; })()]]]];
  else {
    const mat = e.materiale ?? "ca", sez = P.sezioneElemento(p, e);
    const sm = crea("select", { name: "materiale" }); for (const [k, t] of Object.entries(P.MATERIALI)) sm.add(new Option(t, k)); sm.value = mat;
    const righe = [["Materiale", sm]];
    if (mat === "acciaio") { const sp = crea("select", { name: "profilo" }); for (const k of Object.keys(P.PROFILI_ACCIAIO)) sp.add(new Option(k)); if (e.profilo && !P.PROFILI_ACCIAIO[e.profilo]) sp.add(new Option(e.profilo)); sp.value = e.profilo; righe.push(["Profilo", sp]); }
    else {
      const b = e.sez ? e.sez.b : e.b, h = e.sez ? e.sez.h : e.h;
      righe.push(["Base b [cm]", ingresso("b", b, { type: "number", step: "any", min: 1 })], ["Altezza h [cm]", ingresso("h", h, { type: "number", step: "any", min: 1 })]);
      if (mat === "legno") { const sc = crea("select", { name: "classe" }); for (const c of CLASSI_LEGNO) sc.add(new Option(c.nome)); sc.value = e.classe ?? p.legno ?? "GL24h"; righe.push(["Classe", sc]); }
    }
    gruppi = [["Sezione", righe], ["Calcolo", [["A", `${fmt(sez.A * 1e4, 1)} cm²`], ["J", `${fmt(sez.I * 1e8, 0)} cm⁴`], ["E", `${fmt(sez.E / 1000, 0)} N/mm²`], ["Peso proprio", `${fmt(sez.peso, 3)} kN/m`]]],
      ["Posizione", tipo === "pilastro" ? [["Filo", e.filo], ["Piano", e.piano]] : [["Fili", `${e.a} – ${e.b}`], ["Piano", e.piano]]]];
  }
  form.append(griglia(gruppi), crea("div", { className: "azioni" }, crea("button", { className: "primario", textContent: "Applica" }), crea("button", { type: "button", textContent: "Elimina", onclick: () => scrivi(`cancella ${id}`) })));
  form.onchange = (ev) => { if (ev.target.name === "materiale") form.requestSubmit(); const u = ev.target.name === "uso" && SOVRACCARICHI[ev.target.value]; if (u) { form.q.value = u.qk; form.categoria.value = u.cat === P.esercizioDi(p).categoria ? "" : u.cat; } };
  form.onsubmit = (ev) => {
    ev.preventDefault();
    const v = Object.fromEntries(new FormData(form));
    const fatto = modifica((q) => {
      const x = elemento(q, id);
      for (const k of ["g", "q", "g2", "neve"]) if (v[k] != null) { const n = numero(v[k] || "0"); if (!(n >= 0)) throw new Error(`${k}: serve un numero non negativo.`); if (n || k in x) x[k] = n; }
      if (v.categoria != null) { if (v.categoria) x.categoria = v.categoria; else delete x.categoria; }
      if (v.orditura) x.orditura = v.orditura;
      for (const k of ["b", "h"]) if (v[k] != null && v[k] !== "") { const n = numero(v[k]); if (!(n > 0)) throw new Error(`${k}: serve un numero positivo.`); if (x.sez) x.sez[k] = n; else x[k] = n; }
      if (v.materiale) {
        x.materiale = v.materiale;
        if (v.materiale === "acciaio") x.profilo = v.profilo ?? x.profilo ?? (tipo === "pilastro" ? "HE 200 B" : "IPE 270"); else delete x.profilo;
        if (v.materiale === "legno") x.classe = v.classe ?? x.classe ?? q.legno ?? "GL24h"; else delete x.classe;
      }
      if (tipo !== "solaio") P.sezioneElemento(q, x);
      return true;
    });
    if (fatto) eco(`${id} aggiornato.`);
  };
  box.replaceChildren(testa, crea("div", {}, crea("h2", { textContent: `${id} · ${tipo}` }), form));
}
function disegnaNote() {
  let note = [];
  try { note = P.modelloCalcolo(stato.p).note; } catch (e) { note = [{ testo: e.message, elementi: [] }]; }
  $("conta-note").textContent = note.length ? `${note.length} avvisi` : "nessun avviso";
  $("note").replaceChildren(...(note.length ? note : [{ testo: "Il modello è coerente.", elementi: [], ok: true }]).map((n) =>
    crea("button", { className: "nota-voce" + (n.ok ? " ok" : ""), textContent: n.testo, disabled: !n.elementi.length, onclick: () => seleziona(n.elementi[0]) })));
}

function aggiorna() {
  $("titolo-lavoro").textContent = `${stato.p.titolo} · ${stato.p.norma} · ${NOMI_DISC[stato.disciplina]}`;
  disegnaFinestre(); disegnaLato(); disegnaProprieta(); disegnaNote();
}

// --- preferenze (anche per un lavoro nuovo) ---
let prefNuovo = false;
function schedaPref(nome) {
  for (const b of $("pref-schede").children) b.setAttribute("aria-selected", b.textContent === nome);
  for (const fs of $("pref").querySelectorAll("fieldset")) fs.hidden = fs.dataset.scheda !== nome;
}
function preferenze(nuovoLavoro, scheda = "Generali") {
  prefNuovo = nuovoLavoro;
  const f = $("pref"), p = stato.p;
  $("pref-titolo").textContent = nuovoLavoro ? "Nuovo lavoro" : `Preferenze · ${p.norma}`;
  const nomi = ["Generali", "Sito", "Neve e vento", "Materiali", "Combinazioni", ...(nuovoLavoro ? ["Piani"] : [])];
  $("pref-schede").replaceChildren(...nomi.map((n) => crea("button", { type: "button", role: "tab", textContent: n, onclick: () => schedaPref(n) })));
  if (!nuovoLavoro) {
    f.titolo.value = p.titolo; f.norma.value = p.norma; f.cls.value = p.cls; f.acciaio.value = p.acciaio; f.legno.value = p.legno ?? "GL24h";
    f.gG.value = p.combinazione.G; f.gG2.value = P.coefficientiG2(p)?.[0] ?? ""; f.gQ.value = p.combinazione.Q;
    const es = P.esercizioDi(p); f.categoria.value = es.categoria; f.ambiente.value = es.ambiente; f.frecce.value = es.frecce; f.laterali.value = es.laterali;
    const u = p.uso ?? {}; f.tipo.value = u.tipo ?? 2; f.VN.value = u.VN ?? 50; f.classe.value = u.classe ?? "II";
    for (const k of ["nome", "lat", "lon", "quota", "nord", "crs"]) f[k].value = p.sito[k] ?? "";
  }
  if (!nuovoLavoro || !f.nZona.dataset.pronto) scriviClima(nuovoLavoro ? null : p.clima);
  f.nZona.dataset.pronto = "si"; mostraClima();
  mostraVR(); schedaPref(scheda); $("preferenze").showModal();
}
function scriviClima(c) {
  const f = $("pref"), n = c?.neve, v = c?.vento;
  f.nZona.value = n?.zona ?? ""; f.nEsp.value = n?.esposizione ?? "normale"; f.nFalde.value = (n?.falde ?? [0]).map((x) => fmt(x)).join("; "); f.nTratt.checked = n?.trattenuta ?? true;
  f.vZona.value = v?.zona ?? ""; f.vClasse.value = v?.classe ?? "B"; f.vCosta.value = v?.costa ?? "oltre"; f.vCat.value = v?.categoria ?? "";
}
function leggiClima() {
  const f = $("pref"), c = {};
  if (f.nZona.value) c.neve = { zona: f.nZona.value, esposizione: f.nEsp.value, falde: f.nFalde.value.split(";").map((x) => numero(x.trim())), trattenuta: f.nTratt.checked };
  if (f.vZona.value) c.vento = { zona: Number(f.vZona.value), classe: f.vClasse.value, costa: f.vCosta.value, categoria: f.vCat.value };
  return Object.keys(c).length ? c : null;
}
/** Anteprima di neve e vento nella finestra; dà errore se i dati non vanno bene. */
function provaClima() {
  const f = $("pref"), c = leggiClima(), quota = f.quota.value === "" ? 0 : numero(f.quota.value), t = [];
  if (c?.neve) { const n = caricoNeve({ ...c.neve, quota }); t.push(`Neve: qsk = ${fmt(n.qsk, 3)}, qs = ${fmt(n.qs, 3)} kN/m²`); }
  if (c?.vento) t.push(`Vento: categoria ${c.vento.categoria || categoriaEsposizione(c.vento.zona, c.vento.classe, c.vento.costa, quota)}, qr = ${fmt(pressioneRiferimento(c.vento.zona, quota).qr, 1)} N/m²`);
  return t.length ? `A quota ${fmt(quota)} m. ${t.join(". ")}.` : "Scegli le zone per calcolare neve e vento.";
}
function mostraClima() {
  const f = $("pref"), z = ZONE_NEVE[f.nZona.value];
  $("pref-province").textContent = z ? `Province: ${z.province.join(", ")}.` : "";
  try { $("pref-clima").textContent = provaClima(); $("pref-clima").classList.remove("errore"); } catch (e) { $("pref-clima").textContent = e.message; $("pref-clima").classList.add("errore"); }
}
function mostraVR() {
  const f = $("pref");
  try { const u = P.periodoRiferimento({ tipo: numero(f.tipo.value), VN: numero(f.VN.value), classe: f.classe.value }); $("pref-vr").textContent = `VR = VN · CU = ${fmt(u.VN)} × ${fmt(u.CU)} = ${fmt(u.VR)} anni (NTC 2018 [2.4.1]).`; $("pref-vr").classList.remove("errore"); }
  catch (e) { $("pref-vr").textContent = e.message; $("pref-vr").classList.add("errore"); }
}
/** γG2 si scrive nel lavoro solo se è diverso da quello della norma (1,5 per le NTC); vuoto con le altre norme = come γG1. */
const gammaG2 = (f) => { const v = f.gG2.value === "" ? null : numero(f.gG2.value); return v == null || (f.norma.value === "NTC 2018" && v === GAMMA.A1.G2[0]) ? {} : { G2: v }; };
function confermaPref() {
  const f = $("pref"), n = (k) => (f[k].value === "" ? null : numero(f[k].value));
  const uso = { tipo: numero(f.tipo.value), VN: numero(f.VN.value), classe: f.classe.value };
  const dati = { titolo: f.titolo.value || "Nuovo lavoro", norma: f.norma.value, cls: f.cls.value, acciaio: f.acciaio.value, legno: f.legno.value, uso,
    combinazione: { G: numero(f.gG.value), ...gammaG2(f), Q: numero(f.gQ.value) }, esercizio: { categoria: f.categoria.value, ambiente: f.ambiente.value, frecce: f.frecce.value, laterali: f.laterali.value },
    sito: { nome: f.nome.value, lat: n("lat"), lon: n("lon"), quota: n("quota") ?? 0, nord: n("nord") ?? 0, crs: f.crs.value } };
  try {
    dati.clima = leggiClima(); provaClima();
    P.periodoRiferimento(uso);
    if (!(dati.combinazione.G > 0 && dati.combinazione.Q > 0 && (dati.combinazione.G2 ?? 1) > 0)) throw new Error("I coefficienti γG1, γG2 e γQ devono essere positivi.");
    if ((dati.sito.lat != null && Math.abs(dati.sito.lat) > 90) || (dati.sito.lon != null && Math.abs(dati.sito.lon) > 180)) throw new Error("Latitudine fra -90 e 90, longitudine fra -180 e 180.");
  } catch (e) { eco(e.message, true); mostraVR(); mostraClima(); return; }
  if (!prefNuovo) modifica((p) => { Object.assign(p, dati); if (!dati.clima) delete p.clima; return true; });
  else {
    modifica((p) => {
      const nuovoP = P.nuovoProgetto(dati);
      if (!f.vuoto.checked) P.edificioTipo(nuovoP, { lx: lista(f.lx.value), ly: lista(f.ly.value), h: lista(f.h.value), materiale: stato.disciplina });
      for (const k of Object.keys(p)) delete p[k];
      Object.assign(p, nuovoP);
    });
    stato.piano = stato.p.piani.at(-1).id; stato.sel = null; aggiorna();
  }
  $("preferenze").close();
  eco(prefNuovo ? `Nuovo lavoro «${dati.titolo}».` : "Preferenze aggiornate.");
}

// --- file ---
function salvaFile() {
  scaricaFile(nomeFile(stato.p.titolo), componiFile("lavoro", stato.p));
  eco(`Lavoro «${stato.p.titolo}» salvato fra i file scaricati.`);
}
const apriFile = () => scegliFile(({ nome, testo }) => {
  try {
    const d = leggiFile(testo, "lavoro", nome), base = P.nuovoProgetto();
    const nuovoP = { ...base, ...d, sito: { ...base.sito, ...d.sito }, combinazione: { ...base.combinazione, ...d.combinazione }, uso: { ...base.uso, ...d.uso }, esercizio: { ...base.esercizio, ...d.esercizio } };   // i campi nati dopo il file prendono il valore normale
    if (!NORME.some((n) => n.id === nuovoP.norma)) throw new Error(`Il file usa una norma che non conosco: ${nuovoP.norma}.`);
    if (!CLASSI_CLS.includes(nuovoP.cls)) throw new Error(`Classe di calcestruzzo sconosciuta: ${nuovoP.cls}.`);
    P.nuovoProgetto(nuovoP); P.modelloCalcolo(nuovoP);          // prova prima di toccare il lavoro aperto
    stato.sel = null;
    const fatto = modifica((p) => { for (const k of Object.keys(p)) delete p[k]; Object.assign(p, nuovoP); return true; });
    if (!fatto) return salvaMemoria();
    stato.piano = stato.p.piani.at(-1).id; aggiorna(); eco(`Aperto ${nome}. Con Annulla torni al lavoro di prima.`);
  } catch (e) { eco(`${nome}: ${e.message}`, true); }
});

// --- avvio ---
const f = $("pref");
for (const k of CLASSI_CLS) f.cls.add(new Option(k));
f.cls.value = "C25/30";
f.norma.replaceChildren(...NORME.map((n) => new Option(`${n.paese} · ${n.id}${n.verificata ? "" : " (da verificare)"}`, n.id)));
f.norma.onchange = () => { const n = norma(f.norma.value); f.gG.value = n.combinazione.G; f.gG2.value = n.id === "NTC 2018" ? GAMMA.A1.G2[0] : ""; f.gQ.value = n.combinazione.Q; };
f.nZona.add(new Option("Non calcolare la neve", "")); for (const k of Object.keys(ZONE_NEVE)) f.nZona.add(new Option(`Zona ${k}`, k));
for (const [k, c] of Object.entries(ESPOSIZIONE_NEVE)) f.nEsp.add(new Option(`${k[0].toUpperCase()}${k.slice(1)} (CE = ${fmt(c)})`, k));
f.vZona.add(new Option("Non calcolare il vento", "")); for (const [k, z] of Object.entries(ZONE_VENTO)) f.vZona.add(new Option(`${k} · ${z.nome}`, k));
for (const [k, t] of Object.entries(RUGOSITA)) f.vClasse.add(new Option(`${k} · ${t}`, k));
for (const [k, t] of Object.entries(FASCE_COSTA)) f.vCosta.add(new Option(t[0].toUpperCase() + t.slice(1), k));
f.vCat.add(new Option("Dalla zona e dal terreno (Fig. 3.3.2)", "")); for (const k of Object.keys(CATEGORIE_ESPOSIZIONE)) f.vCat.add(new Option(`Categoria ${k}`, k));
f.addEventListener("input", (e) => { if (/^[nv][A-Z]/.test(e.target.name) || e.target.name === "quota") mostraClima(); });
for (const t of P.TIPI_COSTRUZIONE) f.tipo.add(new Option(`${t.tipo} · ${t.nome} (VN ≥ ${t.VN})`, t.tipo));
for (const [k, u] of Object.entries(P.CLASSI_USO)) f.classe.add(new Option(`${k} · ${u.nome} (CU ${fmt(u.CU)})`, k));
f.tipo.value = 2; f.classe.value = "II";
for (const [k, c] of Object.entries(CATEGORIE)) f.categoria.add(new Option(`${c.nome} (ψ0 ${fmt(c.psi[0])}, ψ1 ${fmt(c.psi[1])}, ψ2 ${fmt(c.psi[2])})`, k));
for (const [k, v] of Object.entries(AMBIENTI)) f.ambiente.add(new Option(`${k[0].toUpperCase() + k.slice(1)} (${v})`, k));
for (const [k, t] of Object.entries(LIMITI_FRECCE)) f.frecce.add(new Option(`${t.nome} (L/${t.max}${t.d2 ? `, δ2 L/${t.d2}` : ""})`, k));
for (const k of ["monopiano", "industriale"]) f.laterali.add(new Option(`${LIMITI_LATERALI[k].nome} (h/${LIMITI_LATERALI[k].d})`, k));
f.categoria.value = "A"; f.ambiente.value = "ordinarie"; f.frecce.value = "solaio";
f.tipo.onchange = () => { f.VN.value = P.TIPI_COSTRUZIONE.find((t) => t.tipo === numero(f.tipo.value)).VN; mostraVR(); };
f.VN.oninput = f.classe.onchange = mostraVR;
const sl = crea("label", { textContent: "Legno strutturale " }), sLegno = crea("select", { name: "legno" });
for (const c of CLASSI_LEGNO) sLegno.add(new Option(c.nome)); sLegno.value = "GL24h"; sl.append(sLegno);
f.querySelector('[data-scheda="Materiali"]').insertBefore(sl, f.querySelector('[data-scheda="Materiali"] .nota'));
$("pref-ok").onclick = confermaPref;
for (const b of document.querySelectorAll("[data-lato]")) b.onclick = () => { stato.lato = b.dataset.lato; disegnaLato(); };
$("riga").onsubmit = (ev) => { ev.preventDefault(); scrivi($("comando").value); $("comando").value = ""; };
document.addEventListener("keydown", (ev) => {
  if (ev.ctrlKey && ev.key === "s") { ev.preventDefault(); return salvaFile(); }
  if (ev.target.closest?.("input, select, textarea, dialog")) return;
  if (ev.ctrlKey && ev.key === "z") { ev.preventDefault(); annulla(); }
  else if (ev.ctrlKey && ev.key === "y") { ev.preventDefault(); ripeti(); }
  else if (ev.key === "Escape") { stato.attesa = []; strumento("seleziona"); }
  else if (ev.key === "Delete" && stato.sel) scrivi(`cancella ${stato.sel}`);
});
stato.p = carica() ?? P.edificioTipo(P.nuovoProgetto({ titolo: "Edificio di esempio" }));
stato.piano = stato.p.piani.at(-1).id;
disegnaRapidi(); disegnaNastro(); aggiorna();
aiuto("Scegli un comando nel nastro qui sopra, oppure scrivilo nella riga Comando: prova «aiuto».");
eco("TraveMaestra pronto. Scrivi «aiuto» per l'elenco dei comandi.");
// controllo automatico delle norme una volta a settimana
const ultimo = leggiNorme()?.controllo ?? 0;
if (Date.now() - ultimo > 7 * 864e5) aggiornaNorme(false);
globalThis.lavoro = { stato, scrivi, P };
