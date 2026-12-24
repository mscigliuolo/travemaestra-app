// Pagina «Lavoro»: input per piani con finestre collegate Disegno, Modello, Verifiche e Studio.
import * as P from "./progetto.js";
import { CLASSI_CLS } from "./materiali.js";

const $ = (id) => document.getElementById(id);
const NS = "http://www.w3.org/2000/svg";
const MEMORIA = "travemaestra-lavoro";
const fmt = (v, d = 2) => Number(v).toLocaleString("it-IT", { maximumFractionDigits: d });
const numero = (t) => Number(String(t).trim().replace(",", "."));
const lista = (t) => String(t).split(/[;\s]+/).filter(Boolean).map(numero);
const esc = (t) => String(t).replace(/[&<>"]/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" })[c]);

// --- stato ---
const stato = { p: null, piano: null, sel: null, finestra: "disegno", scheda: "Input", strumento: "seleziona", attesa: [], passato: [], futuro: [] };
function carica() { try { const t = localStorage.getItem(MEMORIA); return t ? JSON.parse(t) : null; } catch { return null; } }
function salvaMemoria() { try { localStorage.setItem(MEMORIA, JSON.stringify(stato.p)); } catch { /* memoria non disponibile */ } }
/** Esegue una modifica con annulla; se fallisce il progetto torna com'era. */
function modifica(f) {
  const prima = JSON.stringify(stato.p);
  try { const r = f(stato.p); stato.passato.push(prima); stato.futuro = []; if (stato.passato.length > 100) stato.passato.shift(); salvaMemoria(); aggiorna(); return r; }
  catch (e) { stato.p = JSON.parse(prima); eco(e.message, true); aggiorna(); return undefined; }
}
function annulla() { if (!stato.passato.length) return eco("Niente da annullare."); stato.futuro.push(JSON.stringify(stato.p)); stato.p = JSON.parse(stato.passato.pop()); salvaMemoria(); aggiorna(); }
function ripeti() { if (!stato.futuro.length) return eco("Niente da ripetere."); stato.passato.push(JSON.stringify(stato.p)); stato.p = JSON.parse(stato.futuro.pop()); salvaMemoria(); aggiorna(); }
function eco(t, errore = false) { $("eco").textContent = t; $("eco").classList.toggle("errore", errore); }
const pianoAttivo = () => stato.p.piani.find((x) => x.id === stato.piano) ?? stato.p.piani.at(-1);
function seleziona(id) { stato.sel = id; aggiorna(); }

// --- comandi: ogni comando ha un aiuto, un'azione e un nome da scrivere ---
const STRUMENTI = {
  seleziona: "Fai clic su un elemento per vederne e cambiarne le proprietà.",
  filo: "Fai clic sulla pianta: nasce un filo fisso (passo 0,5 m). I fili sono le verticali dove stanno i pilastri.",
  pilastro: "Fai clic su un filo: il pilastro va dal piano sotto al piano attivo.",
  trave: "Fai clic su due fili: la trave li unisce alla quota del piano attivo.",
  solaio: "Fai clic su due fili, angoli opposti del campo: il solaio scarica sulle travi dei due lati dove appoggiano i travetti.",
  cancella: "Fai clic su un elemento per eliminarlo.",
};
const SCHEDE = {
  Lavoro: [
    ["Nuovo", "Procedura guidata: norma, materiali, sito, piani.", () => apriGuidata()],
    ["Esempio", "Carica un edificio di due piani già disegnato.", () => scrivi("esempio")],
    ["Apri file", "Apri un lavoro salvato (.json).", () => apriFile()],
    ["Salva file", "Scarica il lavoro in un file .json.", () => salvaFile()],
    ["Dati generali", "Rivedi norma, materiali e sito.", () => apriGuidata(true)],
  ],
  Input: [
    ["Piano", "Aggiunge un piano: scrivi «piano Nome quota», per esempio «piano Secondo 9,4».", () => prepara("piano ")],
    ["Griglia di fili", "Fili fissi a ogni incrocio: «griglia 0;5;10 0;4,5».", () => prepara("griglia ")],
    ...["filo", "pilastro", "trave", "solaio"].map((s) => [s[0].toUpperCase() + s.slice(1), STRUMENTI[s], () => strumento(s)]),
  ],
  Modifica: [
    ["Seleziona", STRUMENTI.seleziona, () => strumento("seleziona")],
    ["Cancella", STRUMENTI.cancella, () => strumento("cancella")],
    ["Copia a piani", "Copia pilastri, travi e solai del piano attivo su un altro: «copia P1 P2».", () => prepara(`copia ${pianoAttivo().id} `)],
    ["Annulla", "Torna indietro di una modifica (Ctrl+Z).", annulla],
    ["Ripeti", "Rifà la modifica annullata (Ctrl+Y).", ripeti],
  ],
  Carichi: [
    ["Aree di carico", "Mostra in pianta come i solai caricano le travi.", () => { stato.aree = !stato.aree; aggiorna(); }],
    ["Carichi delle travi", "Apre lo Studio con il conto dei carichi della trave selezionata.", () => finestra("studio")],
  ],
  Modello: [["Genera e mostra", "Il modello di calcolo nasce dal disegno: nodi, aste e incastri alla base.", () => finestra("modello")]],
  Analisi: [["Telai", "Elenca i telai piani e li manda al calcolo.", () => finestra("verifiche")]],
  Grafici: [["Grafici", "I grafici di N, V, M e spostamenti si aprono nella pagina di calcolo, dopo il calcolo del telaio.", () => finestra("verifiche")]],
  Verifiche: [["Stato", "Verifiche degli elementi: in arrivo con il modulo del cemento armato (attività A.1-A.3).", () => finestra("verifiche")]],
  Esecutivi: [["Ferri", "Armature, distinta e tavola: in arrivo (attività A.4-A.8).", () => eco("Gli esecutivi arrivano dopo le verifiche in c.a.: vedi il piano.")]],
  Relazione: [["Relazione", "Relazione di calcolo in PDF: in arrivo (attività 1.12).", () => eco("La relazione in PDF è nel piano, attività 1.12.")]],
  Studio: [["Passi", "Spiega l'elemento selezionato: da dove vengono i suoi numeri.", () => finestra("studio")]],
};
function strumento(s) { stato.strumento = s; stato.attesa = []; $("aiuto-comando").textContent = STRUMENTI[s]; finestra("disegno"); }
function prepara(t) { $("comando").value = t; $("comando").focus(); }

function disegnaNastro() {
  $("schede").replaceChildren(...Object.keys(SCHEDE).map((k) => {
    const b = document.createElement("button"); b.role = "tab"; b.textContent = k; b.setAttribute("aria-selected", k === stato.scheda);
    b.onclick = () => { stato.scheda = k; disegnaNastro(); };
    return b;
  }));
  $("comandi").replaceChildren(...SCHEDE[stato.scheda].map(([nome, aiuto, f]) => {
    const b = document.createElement("button"); b.type = "button"; b.textContent = nome; b.title = aiuto;
    const s = nome.toLowerCase(); if (STRUMENTI[s]) b.setAttribute("aria-pressed", stato.strumento === s);
    b.onclick = () => { $("aiuto-comando").textContent = aiuto; f(); disegnaNastro(); };
    b.onmouseenter = () => { $("aiuto-comando").textContent = aiuto; };
    return b;
  }));
}

// --- riga di comando ---
const COMANDI = {
  aiuto: () => Object.entries({ "piano Nome quota": "nuovo piano", "filo x,y": "filo fisso", "griglia xs ys": "fili a ogni incrocio", "pilastro F1 [30x30]": "pilastro sul piano attivo", "trave F1 F2 [30x50]": "trave", "solaio F1 F5 [x|y] [g q]": "solaio", "attivo P1": "cambia piano attivo", "copia P1 P2": "copia a piani", "cancella ID": "elimina", "telaio x 0": "manda al calcolo il telaio y = 0", "esempio · nuovo · annulla · ripeti": "" }).map(([c, d]) => `${c}${d ? "  → " + d : ""}`).join("\n"),
  piano: (a) => { const quota = numero(a.at(-1)); const pi = modifica((p) => P.aggiungiPiano(p, a.slice(0, -1).join(" "), quota)); if (pi) stato.piano = pi.id; return pi && `Piano ${pi.nome} a ${fmt(quota)} m.`; },
  filo: (a) => { const [x, y] = a.join(" ").split(/[,;\s]+/).map(numero); const f = modifica((p) => P.aggiungiFilo(p, x, y)); return f && `Filo ${f.id} in (${fmt(f.x)}; ${fmt(f.y)}).`; },
  griglia: (a) => { const n = modifica((p) => P.grigliaFili(p, lista(a[0]), lista(a[1] ?? "0")).length); return n && `${n} fili.`; },
  pilastro: (a) => { const e = modifica((p) => P.pilastro(p, a[0].toUpperCase(), pianoAttivo().id, sezione(a[1], 30, 30))); return e && `Pilastro ${e.id}.`; },
  trave: (a) => { const e = modifica((p) => P.trave(p, a[0].toUpperCase(), a[1].toUpperCase(), pianoAttivo().id, sezione(a[2], 30, 50))); return e && `Trave ${e.id}.`; },
  solaio: (a) => { const e = modifica((p) => P.solaio(p, a[0].toUpperCase(), a[1].toUpperCase(), pianoAttivo().id, { orditura: a[2] ?? "x", g: a[3] ? numero(a[3]) : 5, q: a[4] ? numero(a[4]) : 2 })); return e && `Solaio ${e.id}.`; },
  attivo: (a) => { const pi = stato.p.piani.find((x) => x.id === a[0].toUpperCase()); if (!pi) throw new Error("Piano inesistente."); stato.piano = pi.id; aggiorna(); return `Piano attivo: ${pi.nome}.`; },
  copia: (a) => { const n = modifica((p) => P.copiaPiano(p, a[0].toUpperCase(), a[1].toUpperCase())); return n != null && `${n} elementi copiati.`; },
  cancella: (a) => { const e = modifica((p) => P.elimina(p, a[0].toUpperCase())); if (e) stato.sel = null; return e && `${e.id} eliminato.`; },
  telaio: (a) => mandaAlCalcolo(a[0], numero(a[1])),
  esempio: () => { modifica((p) => { Object.assign(p, P.edificioTipo(P.nuovoProgetto({ titolo: "Edificio di esempio" }))); }); stato.piano = stato.p.piani[1].id; aggiorna(); return "Edificio di due piani: 6 fili, 12 pilastri, 14 travi, 4 solai."; },
  nuovo: () => { apriGuidata(); return "Procedura guidata aperta."; },
  annulla: () => { annulla(); return "Annullato."; },
  ripeti: () => { ripeti(); return "Ripetuto."; },
};
const sezione = (t, b, h) => { if (!t) return { b, h }; const [x, y] = t.toLowerCase().split(/[x×*]/).map(numero); if (!(x > 0 && y > 0)) throw new Error("Sezione come 30x50, in cm."); return { b: x, h: y }; };
function scrivi(testo) {
  const [c, ...a] = testo.trim().split(/\s+/);
  const f = COMANDI[c?.toLowerCase()];
  if (!f) return eco(`Comando sconosciuto: «${c}». Scrivi aiuto.`, true);
  try { const r = f(a); if (r) eco(r); } catch (e) { eco(e.message, true); }
}

// --- finestre ---
function finestra(f) {
  stato.finestra = f;
  for (const b of $("finestre").children) b.setAttribute("aria-selected", b.dataset.finestra === f);
  aggiorna();
}
const el = (t, a, testo, padre) => { const e = document.createElementNS(NS, t); for (const k in a) e.setAttribute(k, a[k]); if (testo != null) e.textContent = testo; padre?.appendChild(e); return e; };

function vistaDisegno() {
  const p = stato.p, pi = pianoAttivo();
  const xs = [0, 10, ...p.fili.map((f) => f.x)], ys = [0, 8, ...p.fili.map((f) => f.y)];
  const x0 = Math.min(...xs) - 2, x1 = Math.max(...xs) + 2, y0 = Math.min(...ys) - 2, y1 = Math.max(...ys) + 2;
  const svg = el("svg", { viewBox: `${x0} ${-y1} ${x1 - x0} ${y1 - y0}`, class: "pianta", role: "img", "aria-label": `Pianta di ${pi.nome}` });
  const k = (x1 - x0) / 60;   // misura dei testi
  for (let x = Math.ceil(x0); x <= x1; x++) el("line", { x1: x, x2: x, y1: -y1, y2: -y0, class: x % 5 ? "lv-g1" : "lv-g5" }, null, svg);
  for (let y = Math.ceil(y0); y <= y1; y++) el("line", { y1: -y, y2: -y, x1: x0, x2: x1, class: y % 5 ? "lv-g1" : "lv-g5" }, null, svg);
  const rip = P.ripartizione(p).carichi;
  for (const s of p.solai.filter((x) => x.piano === pi.id)) {
    const r = el("rect", { x: s.x0, y: -s.y1, width: s.x1 - s.x0, height: s.y1 - s.y0, class: "lv-solaio" + (stato.sel === s.id ? " lv-scelto" : ""), "data-id": s.id }, null, svg);
    el("title", {}, `${s.id}: g ${fmt(s.g)}, q ${fmt(s.q)} kN/m², orditura ${s.orditura}`, r);
    const cx = (s.x0 + s.x1) / 2, cy = -(s.y0 + s.y1) / 2, d = 0.35 * Math.min(s.x1 - s.x0, s.y1 - s.y0);
    el("line", s.orditura === "x" ? { x1: cx - d, x2: cx + d, y1: cy, y2: cy, class: "lv-orditura" } : { x1: cx, x2: cx, y1: cy - d, y2: cy + d, class: "lv-orditura" }, null, svg);
    el("text", { x: cx, y: cy - k * 0.8, "font-size": k * 1.6, "text-anchor": "middle" }, s.id, svg);
    if (stato.aree) {
      const m = s.orditura === "x" ? { x: s.x0, y: -s.y1, width: (s.x1 - s.x0) / 2, height: s.y1 - s.y0 } : { x: s.x0, y: -s.y1, width: s.x1 - s.x0, height: (s.y1 - s.y0) / 2 };
      el("rect", { ...m, class: "lv-area-a" }, null, svg);
    }
  }
  for (const t of p.travi.filter((x) => x.piano === pi.id)) {
    const A = P.filo(p, t.a), B = P.filo(p, t.b), c = rip.get(t.id);
    const l = el("line", { x1: A.x, y1: -A.y, x2: B.x, y2: -B.y, class: "lv-trave" + (stato.sel === t.id ? " lv-scelto" : ""), style: `stroke-width:${t.sez.b / 100}`, "data-id": t.id }, null, svg);
    el("title", {}, `${t.id}: ${t.sez.b}×${t.sez.h} cm; dai solai g ${fmt(c.g)}, q ${fmt(c.q)} kN/m`, l);
    el("text", { x: (A.x + B.x) / 2, y: -(A.y + B.y) / 2 - k * 0.6, "font-size": k * 1.3, "text-anchor": "middle", class: "lv-etichetta" }, `${t.id} ${t.sez.b}×${t.sez.h}`, svg);
  }
  for (const f of p.fili) {
    const c = p.pilastri.find((e) => e.filo === f.id && e.piano === pi.id);
    if (c) { const r = el("rect", { x: f.x - c.b / 200, y: -f.y - c.h / 200, width: c.b / 100, height: c.h / 100, class: "lv-pilastro" + (stato.sel === c.id ? " lv-scelto" : ""), "data-id": c.id }, null, svg); el("title", {}, `${c.id}: ${c.b}×${c.h} cm sul filo ${f.id}`, r); }
    const g = el("circle", { cx: f.x, cy: -f.y, r: k * 0.3, class: "lv-filo" + (stato.attesa.includes(f.id) ? " atteso" : ""), "data-filo": f.id }, null, svg);
    el("title", {}, `${f.id} (${fmt(f.x)}; ${fmt(f.y)})`, g);
    el("text", { x: f.x + k * 0.7, y: -f.y + k * 1.6, "font-size": k * 1.3, class: "lv-nomefilo" }, f.id, svg);
  }
  svg.addEventListener("click", (ev) => clicPianta(ev, svg));
  svg.addEventListener("pointermove", (ev) => { const q = punto(ev, svg); $("coordinate").textContent = `${pi.nome}, quota ${fmt(pi.quota)} m · x ${fmt(q.x, 2)} m, y ${fmt(q.y, 2)} m · strumento: ${stato.strumento}`; });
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
  scrivi(s === "trave" ? `trave ${a} ${b}` : `solaio ${a} ${b} ${Math.abs(P.filo(stato.p, a).x - P.filo(stato.p, b).x) <= Math.abs(P.filo(stato.p, a).y - P.filo(stato.p, b).y) ? "x" : "y"}`);
}

function vistaModello() {
  const m = P.modelloCalcolo(stato.p), proietta = (n) => ({ u: n.x + 0.55 * n.y, v: n.z + 0.32 * n.y });
  const pts = m.nodi.map(proietta), us = [0, ...pts.map((q) => q.u)], vs = [0, ...pts.map((q) => q.v)];
  const u0 = Math.min(...us) - 1.5, u1 = Math.max(...us) + 1.5, v0 = Math.min(...vs) - 1.5, v1 = Math.max(...vs) + 1.5, k = (u1 - u0) / 70;
  const svg = el("svg", { viewBox: `${u0} ${-v1} ${u1 - u0} ${v1 - v0}`, class: "pianta modello", role: "img", "aria-label": "Modello di calcolo" });
  for (const a of m.aste) {
    const A = proietta(m.nodi[a.i - 1]), B = proietta(m.nodi[a.j - 1]);
    const l = el("line", { x1: A.u, y1: -A.v, x2: B.u, y2: -B.v, class: `lv-asta-${a.tipo}` + (stato.sel === a.elemento ? " lv-scelto" : ""), "data-id": a.elemento }, null, svg);
    el("title", {}, `Asta ${a.id} (${a.elemento}): sezione ${a.sez.nome} cm, nodi ${a.i}-${a.j}${a.tipo === "trave" ? `, G ${fmt(a.g)} Q ${fmt(a.q)} kN/m` : ""}`, l);
    el("text", { x: (A.u + B.u) / 2, y: -(A.v + B.v) / 2 - k * 0.4, "font-size": k * 1.2, class: "lv-etichetta", "text-anchor": "middle" }, a.id, svg);
  }
  for (const n of m.nodi) {
    const q = proietta(n);
    if (n.vincolo === "incastro") el("rect", { x: q.u - k * 0.8, y: -q.v, width: k * 1.6, height: k * 0.6, class: "lv-incastro" }, null, svg);
    el("circle", { cx: q.u, cy: -q.v, r: k * 0.3, class: "lv-nodo3" }, null, svg);
    el("text", { x: q.u + k * 0.5, y: -q.v + k * 1.3, "font-size": k * 1.1, class: "lv-nomefilo" }, n.id, svg);
  }
  svg.addEventListener("click", (ev) => seleziona(ev.target.dataset?.id ?? null));
  const box = document.createElement("div");
  const testo = document.createElement("p");
  testo.textContent = `Modello generato dal disegno: ${m.nodi.length} nodi, ${m.aste.length} aste, ${m.nodi.filter((n) => n.vincolo === "incastro").length} incastri alla base. Numeri piccoli: aste (sopra) e nodi (sotto). Pilastri in blu, travi in verde.`;
  box.append(testo, svg);
  return box;
}

function vistaVerifiche() {
  const box = document.createElement("div"), p = stato.p;
  let telai = [];
  try { telai = P.telai(p); } catch (e) { box.textContent = e.message; return box; }
  box.innerHTML = `<h2>Telai piani</h2><p>Il calcolo spaziale arriva con il motore 3D (attività 3.1). Intanto ogni telaio piano si manda al motore 2D con i carichi ripartiti dai solai e la combinazione ${Object.entries(p.combinazione).map(([c, k]) => `${fmt(k)} ${c}`).join(" + ")} (NTC 2018 §2.5.3). Dopo il calcolo si vedono diagrammi, grafici e passi.</p>`;
  const t = document.createElement("table");
  t.innerHTML = `<thead><tr><th>Telaio</th><th>Aste</th><th></th></tr></thead>`;
  const corpo = document.createElement("tbody");
  for (const tl of telai) {
    const tr = document.createElement("tr"), m = P.modelloCalcolo(p);
    const c = tl.direzione === "x" ? "y" : "x", n = m.aste.filter((a) => Math.abs(m.nodi[a.i - 1][c] - tl.valore) < 1e-6 && Math.abs(m.nodi[a.j - 1][c] - tl.valore) < 1e-6).length;
    tr.innerHTML = `<td>${esc(tl.nome)}</td><td>${n}</td>`;
    const td = document.createElement("td"), b = document.createElement("button"); b.textContent = "Calcola"; b.className = "primario";
    b.onclick = () => mandaAlCalcolo(tl.direzione, tl.valore);
    td.append(b); tr.append(td); corpo.append(tr);
  }
  t.append(corpo);
  const d = document.createElement("div"); d.className = "scorri"; d.append(t);
  box.append(d);
  if (!telai.length) box.append(Object.assign(document.createElement("p"), { textContent: "Nessun telaio: disegna almeno una trave su due pilastri." }));
  return box;
}
function mandaAlCalcolo(direzione, valore) {
  const script = P.scriptTelaio(stato.p, { direzione, valore });
  try { localStorage.setItem("script", script); } catch { /* memoria non disponibile */ }
  location.href = "./";
  return "Apro il calcolo…";
}

function vistaStudio() {
  const box = document.createElement("div"), p = stato.p, id = stato.sel;
  if (!id) { box.innerHTML = "<h2>Studio</h2><p>Seleziona un elemento nel Disegno o nel Modello: qui compaiono i passi che portano ai suoi numeri.</p>"; return box; }
  const m = P.modelloCalcolo(p), a = m.aste.find((x) => x.elemento === id), s = p.solai.find((x) => x.id === id);
  let html = `<h2>Studio di ${esc(id)}</h2>`;
  if (a?.tipo === "trave") html += `<ol class="passi">${a.conti.map((c) => `<li>${esc(c)}</li>`).join("")}<li>Totale: G = ${fmt(a.g)} kN/m, Q = ${fmt(a.q)} kN/m</li><li>Allo SLU: q<sub>d</sub> = 1,3 × ${fmt(a.g)} + 1,5 × ${fmt(a.q)} = ${fmt(1.3 * a.g + 1.5 * a.q)} kN/m (NTC 2018 [2.5.1])</li><li>Rigidezza: E = E<sub>cm</sub> = ${fmt(a.sez.E / 1000, 0)} N/mm², J = b h³/12 = ${fmt(a.sez.I * 1e8, 0)} cm⁴</li></ol>
  <p class="nota">Il carico del solaio arriva per metà luce dei travetti: è lo schema di travetti semplicemente appoggiati. Con travetti continui la trave centrale prende di più: vedi l'equazione dei tre momenti nella Libreria.</p>`;
  else if (a?.tipo === "pilastro") html += `<p>Pilastro ${esc(a.sez.nome)} cm, peso proprio 25 × ${a.sez.A.toFixed(3)} = ${fmt(a.g)} kN/m. Nel telaio piano lavora a pressoflessione: lo sforzo normale arriva dalle travi dei piani sopra.</p>`;
  else if (s) html += `<p>Solaio ${fmt(s.x1 - s.x0)} × ${fmt(s.y1 - s.y0)} m, travetti in direzione ${s.orditura}, luce ${fmt(s.orditura === "x" ? s.x1 - s.x0 : s.y1 - s.y0)} m. Carichi: g = ${fmt(s.g)} kN/m², q = ${fmt(s.q)} kN/m². Ogni trave d'appoggio riceve il carico di una striscia larga metà luce.</p>`;
  box.innerHTML = html;
  return box;
}

// --- albero, proprietà, note ---
function disegnaAlbero() {
  const p = stato.p, ul = document.createElement("ul"); ul.className = "albero";
  for (const r of [...P.riepilogo(p)].reverse()) {
    const li = document.createElement("li"), b = document.createElement("button");
    b.textContent = `${r.id} · ${r.nome} · ${fmt(r.quota)} m`; b.setAttribute("aria-pressed", r.id === pianoAttivo().id);
    b.onclick = () => { stato.piano = r.id; finestra("disegno"); };
    const sub = document.createElement("ul");
    for (const e of [...r.pilastri, ...r.travi, ...r.solai]) {
      const x = document.createElement("li"), c = document.createElement("button"); c.className = "voce";
      c.textContent = `${e.id} ${e.filo ? "pilastro " + e.filo : e.a ? `trave ${e.a}-${e.b}` : "solaio"}`; c.setAttribute("aria-pressed", stato.sel === e.id);
      c.onclick = () => { stato.piano = r.id; seleziona(e.id); };
      x.append(c); sub.append(x);
    }
    li.append(b);
    if (sub.children.length) { const d = document.createElement("details"); d.open = r.id === pianoAttivo().id; d.append(Object.assign(document.createElement("summary"), { textContent: `${r.pilastri.length} pilastri, ${r.travi.length} travi, ${r.solai.length} solai` }), sub); li.append(d); }
    ul.append(li);
  }
  $("albero").replaceChildren(Object.assign(document.createElement("h2"), { textContent: "Progetto" }), ul,
    Object.assign(document.createElement("p"), { className: "nota", textContent: `Fili fissi: ${p.fili.map((f) => f.id).join(", ") || "nessuno"}` }));
}
function disegnaProprieta() {
  const p = stato.p, id = stato.sel, box = $("proprieta");
  const e = p.pilastri.find((x) => x.id === id) ?? p.travi.find((x) => x.id === id) ?? p.solai.find((x) => x.id === id);
  if (!e) {
    const s = p.sito;
    box.innerHTML = `<h2>Dati generali</h2><dl><dt>Lavoro</dt><dd>${esc(p.titolo)}</dd><dt>Norma</dt><dd>${esc(p.norma)}</dd><dt>Materiali</dt><dd>${esc(p.cls)} · ${esc(p.acciaio)}</dd><dt>Sito</dt><dd>${esc(s.nome || "—")}${s.lat != null && s.lat !== "" ? `<br>${fmt(s.lat, 6)}°, ${fmt(s.lon, 6)}°` : ""}<br>quota ${fmt(s.quota || 0)} m · nord ${fmt(s.nord || 0)}°<br>${esc(s.crs)}</dd></dl><p class="nota">Seleziona un elemento per vederne le proprietà.</p>`;
    return;
  }
  const campi = e.sez ? [["b", "Base b [cm]", e.sez.b], ["h", "Altezza h [cm]", e.sez.h]] : e.orditura ? [["g", "g [kN/m²]", e.g], ["q", "q [kN/m²]", e.q]] : [["b", "Base b [cm]", e.b], ["h", "Altezza h [cm]", e.h]];
  box.innerHTML = `<h2>${esc(e.id)}</h2><form id="prop" class="campi">${campi.map(([k, t, v]) => `<label>${t} <input name="${k}" type="number" step="any" min="0" value="${v}"></label>`).join("")}${e.orditura ? `<label>Orditura <select name="orditura"><option ${e.orditura === "x" ? "selected" : ""}>x</option><option ${e.orditura === "y" ? "selected" : ""}>y</option></select></label>` : ""}<button class="primario">Applica</button> <button type="button" id="prop-canc">Elimina</button></form>`;
  $("prop").onsubmit = (ev) => {
    ev.preventDefault();
    const v = Object.fromEntries(new FormData(ev.target));
    modifica((q) => {
      const x = q.pilastri.find((k) => k.id === id) ?? q.travi.find((k) => k.id === id) ?? q.solai.find((k) => k.id === id);
      for (const k of ["b", "h", "g", "q"]) if (v[k] != null) { const n = numero(v[k]); if (!(n >= 0) || ((k === "b" || k === "h") && !(n > 0))) throw new Error(`${k}: serve un numero positivo.`); if (x.sez) x.sez[k] = n; else x[k] = n; }
      if (v.orditura) x.orditura = v.orditura;
    });
    eco(`${id} aggiornato.`);
  };
  $("prop-canc").onclick = () => scrivi(`cancella ${id}`);
}
function disegnaNote() {
  let note = [];
  try { note = P.modelloCalcolo(stato.p).note; } catch (e) { note = [{ testo: e.message, elementi: [] }]; }
  $("note").replaceChildren(...(note.length ? note : [{ testo: "Nessun avviso: il modello è coerente.", elementi: [] }]).map((n) => {
    const b = document.createElement("button"); b.className = "nota-voce"; b.textContent = n.testo;
    b.disabled = !n.elementi.length; b.onclick = () => seleziona(n.elementi[0]);
    return b;
  }));
}

function aggiorna() {
  $("titolo-lavoro").textContent = `${stato.p.titolo} · ${stato.p.norma} · ${stato.p.cls}`;
  const v = { disegno: vistaDisegno, modello: vistaModello, verifiche: vistaVerifiche, studio: vistaStudio }[stato.finestra];
  try { $("vista").replaceChildren(v()); } catch (e) { $("vista").textContent = e.message; }
  disegnaAlbero(); disegnaProprieta(); disegnaNote();
}

// --- procedura guidata ---
let passoGuidata = 1, soloDati = false;
function apriGuidata(dati = false) {
  soloDati = dati; passoGuidata = 1;
  const f = $("guidata-form"), p = stato.p;
  if (dati && p) { f.titolo.value = p.titolo; f.cls.value = p.cls; f.acciaio.value = p.acciaio; for (const k of ["nome", "lat", "lon", "quota", "nord", "crs"]) f[k].value = p.sito[k] ?? ""; }
  mostraPasso(); $("guidata").showModal();
}
function mostraPasso() {
  const ultimo = soloDati ? 3 : 4;
  for (const fs of $("guidata-form").querySelectorAll("fieldset")) fs.hidden = Number(fs.dataset.passo) !== passoGuidata;
  $("guidata-passo").textContent = `· passo ${passoGuidata} di ${ultimo}`;
  $("guidata-indietro").disabled = passoGuidata === 1;
  $("guidata-avanti").textContent = passoGuidata === ultimo ? "Fine" : "Avanti";
}
function fineGuidata() {
  const f = $("guidata-form"), n = (k) => (f[k].value === "" ? null : numero(f[k].value));
  const dati = { titolo: f.titolo.value || "Nuovo lavoro", norma: f.norma.value, cls: f.cls.value, acciaio: f.acciaio.value, sito: { nome: f.nome.value, lat: n("lat"), lon: n("lon"), quota: n("quota") ?? 0, nord: n("nord") ?? 0, crs: f.crs.value } };
  if (dati.sito.lat != null && Math.abs(dati.sito.lat) > 90 || dati.sito.lon != null && Math.abs(dati.sito.lon) > 180) { eco("Latitudine fra -90 e 90, longitudine fra -180 e 180.", true); return false; }
  if (soloDati) { modifica((p) => Object.assign(p, dati, { sito: dati.sito })); return true; }
  modifica((p) => {
    const nuovo = P.nuovoProgetto(dati);
    if (!f.vuoto.checked) P.edificioTipo(nuovo, { lx: lista(f.lx.value), ly: lista(f.ly.value), h: lista(f.h.value) });
    for (const k of Object.keys(p)) delete p[k];
    Object.assign(p, nuovo);
  });
  stato.piano = stato.p.piani.at(-1).id; stato.sel = null; aggiorna();
  return true;
}

// --- file ---
function salvaFile() {
  const url = URL.createObjectURL(new Blob([JSON.stringify(stato.p, null, 1)], { type: "application/json" }));
  Object.assign(document.createElement("a"), { href: url, download: `${stato.p.titolo.replace(/[^\w-]+/g, "_")}.travemaestra.json` }).click();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}
function apriFile() {
  const i = Object.assign(document.createElement("input"), { type: "file", accept: ".json,application/json" });
  i.onchange = async () => {
    try {
      const d = JSON.parse(await i.files[0].text());
      if (!Array.isArray(d.piani) || !Array.isArray(d.fili)) throw new Error("Il file non è un lavoro di TraveMaestra.");
      modifica((p) => { for (const k of Object.keys(p)) delete p[k]; Object.assign(p, d); });
      stato.piano = stato.p.piani.at(-1).id; aggiorna(); eco(`Aperto ${i.files[0].name}.`);
    } catch (e) { eco(e.message, true); }
  };
  i.click();
}

// --- avvio ---
for (const k of CLASSI_CLS) $("guidata-form").cls.add(new Option(k));
$("guidata-form").cls.value = "C25/30";
$("guidata-avanti").onclick = () => { const ultimo = soloDati ? 3 : 4; if (passoGuidata < ultimo) { passoGuidata++; mostraPasso(); } else if (fineGuidata()) $("guidata").close(); };
$("guidata-indietro").onclick = () => { passoGuidata = Math.max(1, passoGuidata - 1); mostraPasso(); };
for (const b of $("finestre").children) b.onclick = () => finestra(b.dataset.finestra);
$("riga").onsubmit = (ev) => { ev.preventDefault(); scrivi($("comando").value); $("comando").value = ""; };
document.addEventListener("keydown", (ev) => {
  if (ev.target.closest?.("input, select, textarea")) return;
  if (ev.ctrlKey && ev.key === "z") { ev.preventDefault(); annulla(); }
  else if (ev.ctrlKey && ev.key === "y") { ev.preventDefault(); ripeti(); }
  else if (ev.key === "Escape") { stato.attesa = []; strumento("seleziona"); disegnaNastro(); }
  else if (ev.key === "Delete" && stato.sel) scrivi(`cancella ${stato.sel}`);
});
stato.p = carica() ?? P.edificioTipo(P.nuovoProgetto({ titolo: "Edificio di esempio" }));
stato.piano = stato.p.piani.at(-1).id;
disegnaNastro(); aggiorna();
$("aiuto-comando").textContent = "Scegli un gruppo di comandi qui sopra. Ogni comando si può anche scrivere nella riga in basso: prova «aiuto».";
globalThis.lavoro = { stato, scrivi, P };
