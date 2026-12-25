import { disegna, num } from "./disegno.js";
import { casiReali, esempi, vuoto } from "./esempi.js";
import { inserisci } from "./comandi.js";
import { creaMatita } from "./matita.js";
import { componiFile, leggiFile, nomeFile, scaricaFile, scegliFile } from "./file.js";
import { disegnaGrafico, esportaSVG, GRANDEZZE, serieAsta, serieConfronto, serieFila } from "./grafici.js";

const $ = (id) => document.getElementById(id);
const crea = (tipo, testo, ...figli) => { const e = document.createElement(tipo); if (testo != null) e.textContent = testo; e.append(...figli); return e; };
const viste = { Carichi: "Carichi", Deformata: "Deformata", N: "N sforzo normale", V: "V taglio", M: "M momento" };
let worker, dati, vista = "M", occupato = false, pronto = false, fermato = false;
let ultimo = "";        // testo inviato al motore
let testoDati = null;   // testo a cui corrispondono i dati mostrati
let daLeggere = false;  // script aperto da un file: parte solo quando l'utente preme Calcola
let gesto = null;       // comandi del mouse in attesa di esito

// --- motore ---
function avvia() {
  pronto = false;
  $("stato").textContent = "Avvio del motore… la prima volta può servire qualche secondo.";
  worker = new Worker("motore.js", { type: "module" });
  worker.onmessage = ({ data }) => {
    if (data.tipo === "pronto") { pronto = true; $("stato").textContent = "Pronto."; $("calcola").disabled = false; if (!dati && !fermato && !daLeggere) calcola(); }
    else if (data.tipo === "avvio-fallito") fallito(data.errore);
    else finito(data);
  };
  worker.onerror = (e) => fallito(e.message);
}
function fallito(dettaglio) {
  $("stato").textContent = "Il motore non è partito.";
  errore(`Controlla la connessione e ricarica la pagina. Dettaglio: ${dettaglio ?? "non disponibile"}`);
}
function calcola() {
  if (!pronto || occupato) return;
  occupato = true;
  if (daLeggere) { daLeggere = false; matita.avvisa(null); salva(); }
  $("calcola").disabled = true; $("ferma").hidden = false;
  $("stato").textContent = "Calcolo in corso…";
  ultimo = $("script").value;
  worker.postMessage(ultimo);
}
function ferma() {
  worker.terminate();
  occupato = false; gesto = null; $("ferma").hidden = true; $("calcola").disabled = true;
  errore("Script fermato. Il testo è rimasto com'era.");
  superato(true);
  fermato = true;
  avvia();
}
function finito({ esito, ms }) {
  occupato = false; $("ferma").hidden = true; $("calcola").disabled = false;
  $("uscita").hidden = !esito.testo; $("uscita").textContent = esito.testo;
  const messaggio = esito.ok ? "" : (esito.riga ? `Riga ${esito.riga}. ` : "") + esito.errore;
  const comandi = gesto;
  gesto = null;
  if (!esito.dati) {
    $("stato").textContent = "Calcolo non riuscito.";
    if (comandi) { annulla(); storia.length = posizione + 1; pulsantiStoria(); matita.avvisa("Non si può fare: " + messaggio, true); }
    else { errore(messaggio); superato(true); }
    return;
  }
  if (comandi) matita.avvisa("Aggiunto allo script: " + comandi.join("   "));
  errore(esito.dati.aste.length ? messaggio : "");   // il foglio vuoto non è un errore
  dati = esito.dati; testoDati = ultimo;
  $("stato").textContent = esito.ok ? `Calcolato in ${num(ms / 1000, 2)} s.` : "Disegno aggiornato, non ancora calcolabile.";
  if (nuovo) { nuovo = false; matita.riparti(); }
  superato($("script").value !== testoDati);
  mostra(); tabelle();
}
const errore = (t) => { $("errore").hidden = !t; $("errore").textContent = t; };
function superato(si) {
  $("disegno").classList.toggle("vecchio", si && !!dati);
  $("risultati").classList.toggle("vecchio", si && !!dati);
  if (si && dati) $("lettura").textContent = "I risultati sotto non corrispondono più allo script: premi Calcola.";
  else $("lettura").textContent = "Passa il puntatore su un'asta per leggere i valori.";
}

// --- risultati ---
const leggi = (t) => { if (!$("disegno").classList.contains("vecchio")) $("lettura").textContent = t; };
function mostra() {
  if (!dati) return;
  const { strumento, finestra, passo, foto } = matita.stato;
  $("disegno").classList.toggle("disegnando", !!strumento);
  $("disegno").dataset.vista = vista;   // dà il colore al diagramma
  matita.aggancia(disegna($("disegno"), dati, vista, leggi, { finestra, passo, foto }), leggi);
}
function tabella(intestazioni, righe) {
  const t = crea("table", null, crea("thead", null, crea("tr", null, ...intestazioni.map((h) => crea("th", h)))),
    crea("tbody", null, ...righe.map((r) => crea("tr", null, ...r.map((c) => crea("td", c))))));
  const d = crea("div", null, t); d.className = "scorri"; d.tabIndex = 0;
  return d;
}
// Grafici: la scelta resta fra un calcolo e l'altro
const sceltaGrafico = { tipo: "asta", grandezza: "M", asta: 0 };
function sezioneGrafici() {
  const box = crea("div"), figura = crea("div"), riga = crea("p", "Passa il puntatore sul grafico per leggere i valori.");
  figura.className = "figura"; riga.setAttribute("role", "status");
  const scelta = (etichetta, opzioni, chiave) => {
    const s = crea("select"); for (const [v, t] of opzioni) s.add(new Option(t, v));
    s.value = String(sceltaGrafico[chiave]); if (s.selectedIndex < 0) { s.selectedIndex = 0; sceltaGrafico[chiave] = s.value; }
    s.onchange = () => { sceltaGrafico[chiave] = s.value; ridisegna(); };
    return crea("label", etichetta, s);
  };
  const scelte = crea("div", null,
    scelta("Grafico", [["asta", "Lungo un'asta"], ["fila", "Tutte le aste in fila"], ["confronto", "Confronto fra aste"], ["reazioni", "Reazioni dei vincoli"]], "tipo"),
    scelta("Grandezza", Object.entries(GRANDEZZE).map(([k, g]) => [k, `${g.nome} [${g.unita}]`]), "grandezza"),
    scelta("Asta", dati.aste.map((a, i) => [String(i), `${a.nome} · ${a.sezione} · L ${num(a.L)} m`]), "asta"));
  const esporta = crea("button", "Salva come immagine"); esporta.type = "button";
  scelte.append(esporta); scelte.id = "grafici-scelte";
  let svg = null;
  esporta.onclick = () => svg && esportaSVG(svg, `grafico-${sceltaGrafico.tipo}-${sceltaGrafico.grandezza}.svg`);
  function ridisegna() {
    const g = GRANDEZZE[sceltaGrafico.grandezza], asseY = `${g.nome} [${g.unita}]`, opz = { asseY, colore: g.colore, lettura: (t) => (riga.textContent = t) };
    scelte.children[1].hidden = sceltaGrafico.tipo === "reazioni";
    scelte.children[2].hidden = sceltaGrafico.tipo !== "asta";
    try {
      if (sceltaGrafico.tipo === "asta") { const a = dati.aste[+sceltaGrafico.asta]; svg = disegnaGrafico(figura, "linea", { punti: serieAsta(a, sceltaGrafico.grandezza) }, { ...opz, titolo: `${g.nome} lungo l'asta ${a.nome}`, asseX: "x dall'inizio dell'asta [m]" }); }
      else if (sceltaGrafico.tipo === "fila") svg = disegnaGrafico(figura, "linea", serieFila(dati.aste, sceltaGrafico.grandezza), { ...opz, titolo: `${g.nome}, aste una dopo l'altra (le linee tratteggiate separano le aste)`, asseX: "x progressiva [m]" });
      else if (sceltaGrafico.tipo === "confronto") svg = disegnaGrafico(figura, "barre", serieConfronto(dati.aste, sceltaGrafico.grandezza), { ...opz, titolo: `${g.nome}: minimo e massimo di ogni asta`, asseX: "Asta" });
      else {
        const nome = (n) => `(${num(dati.nodi[n - 1].x)}; ${num(dati.nodi[n - 1].z)})`;
        svg = disegnaGrafico(figura, "barre", dati.reazioni.flatMap(([n, rx, rz]) => [{ nome: `H ${nome(n)}`, min: Math.min(0, rx), max: Math.max(0, rx) }, { nome: `V ${nome(n)}`, min: Math.min(0, rz), max: Math.max(0, rz) }]), { asseY: "Reazione [kN]", colore: "var(--carico)", titolo: "Reazioni orizzontali (H) e verticali (V) dei vincoli", asseX: "Vincolo" });
      }
    } catch (e) { figura.replaceChildren(crea("p", e.message)); svg = null; }
  }
  box.append(scelte, figura, riga);
  ridisegna();
  return box;
}

function tabelle() {
  const avvisi = crea("div", null, ...dati.avvisi.map((a) => crea("p", a)));
  avvisi.id = "avvisi";
  if (!dati.calcolato) {
    $("risultati").replaceChildren(avvisi, crea("p", dati.aste.length ? "I risultati compariranno quando la struttura sarà calcolabile." : "Il foglio è vuoto: scegli Asta e disegna la prima, oppure scrivi i comandi a sinistra."));
    return;
  }
  const posizione = (n) => `(${num(dati.nodi[n - 1].x)}; ${num(dati.nodi[n - 1].z)})`;
  const coppia = (a, q) => a.estremi[q].map((e) => num(e[1]));
  const comb = Object.entries(dati.combinazione).map(([c, k]) => `${num(k)} × ${c}`).join(" + ");
  const parti = [
    avvisi,
    crea("p", `Combinazione: ${comb || "nessun carico"}. Equilibrio fra carichi e reazioni: ${dati.equilibrio < 1e-8 ? "verificato" : "NON verificato, risultati da scartare"}.`),
    crea("h2", "Aste"),
    tabella(["Asta", "Sezione", "L [m]", "N min", "N max [kN]", "V min", "V max [kN]", "M min", "M max [kNm]", "Spost. [mm]"],
      dati.aste.map((a) => [a.nome, a.sezione, num(a.L), ...coppia(a, "N"), ...coppia(a, "V"), ...coppia(a, "M"), num(a.spostamento * 1000)])),
    crea("p", "N positivo è trazione; M positivo tende le fibre inferiori e si disegna dal lato teso. Lo spostamento è il maggiore fra i punti tracciati."),
    crea("h2", "Reazioni"),
    tabella(["Nodo (x; z)", "Orizzontale [kN]", "Verticale [kN]", "Momento [kNm]"], dati.reazioni.map(([n, ...r]) => [posizione(n), ...r.map((v) => num(v))])),
    crea("h2", "Grafici"),
    sezioneGrafici(),
    crea("h2", "Passo passo"),
  ];
  if (dati.passi) {
    const ol = crea("ol"); ol.className = "passi";
    for (const p of dati.passi) {
      const d = crea("details", null, crea("summary", p.titolo), crea("p", p.testo));
      d.addEventListener("toggle", () => { if (d.open && !d.dataset.fatto) { d.dataset.fatto = 1; d.append(...p.matrici.flatMap(matrice)); } });
      ol.append(crea("li", null, d));
    }
    parti.push(crea("p", "Metodo degli spostamenti: apri un passaggio per vedere i numeri."), ol);
  } else parti.push(crea("p", "Le matrici si mostrano fino a 12 nodi: prova con una struttura più piccola."));
  $("risultati").replaceChildren(...parti);
}
const scientifico = (v) => (v === 0 ? "0" : Math.abs(v) >= 1e6 || Math.abs(v) < 1e-2 ? v.toExponential(3).replace(".", ",") : num(v, 3));
function matrice(m) {
  const soglia = 1e-12 * Math.max(...m.valori.flat().map(Math.abs), 0);
  return [crea("h3", m.titolo), tabella(["", ...m.colonne], m.valori.map((r, i) => [m.righe[i], ...r.map((v) => scientifico(Math.abs(v) <= soglia ? 0 : v))]))];
}

// --- script, annulla e ripeti ---
const storia = [];
let posizione = -1, nuovo = false;
function registra() {
  const testo = $("script").value;
  if (testo !== storia[posizione]) { storia.length = ++posizione; storia.push(testo); if (storia.length > 200) { storia.shift(); posizione--; } }
  pulsantiStoria();
}
function pulsantiStoria() {
  annullaB.disabled = posizione <= 0 && $("script").value === storia[0];
  ripetiB.disabled = posizione >= storia.length - 1;
}
function scrivi(testo) { registra(); $("script").value = testo; registra(); salva(); calcola(); }
function vai(passo) {
  registra();
  if (occupato || !(posizione + passo in storia)) return;
  posizione += passo;
  $("script").value = storia[posizione];
  salva(); pulsantiStoria(); matita.avvisa(null); calcola();
}
const annulla = () => vai(-1);
function esegui(comandi) {
  if (occupato || !pronto) return matita.avvisa("Il motore è occupato: riprova fra un momento.", true);
  if ($("script").value !== testoDati) return matita.avvisa("Lo script è cambiato: premi Calcola prima di disegnare.", true);
  gesto = comandi;
  scrivi(inserisci($("script").value, dati.variabile, comandi));
}
function spiega(nome, caso) {
  $("spiegazione").hidden = !caso;
  if (caso) $("spiegazione").replaceChildren(crea("h3", nome), ...caso.spiega.map((p) => crea("p", p)));
}

function cambiaVista(k) {
  vista = k;
  for (const b of $("scelta").children) b.setAttribute("aria-pressed", b.dataset.vista === k);
  mostra();
}

// --- pagina ---
const matita = creaMatita({ barra: $("strumenti"), opzioni: $("opzioni"), guida: $("guida"), ridisegna: () => mostra(), esegui, dati: () => dati, mostraCarichi: () => cambiaVista("Carichi") });
const annullaB = crea("button", "Annulla"), ripetiB = crea("button", "Ripeti"), separa = crea("span");
separa.className = "separa";
annullaB.onclick = annulla; ripetiB.onclick = () => vai(1);
$("strumenti").append(separa, annullaB, ripetiB);
for (const [k, testo] of Object.entries(viste)) {
  const b = crea("button", testo);
  b.setAttribute("aria-pressed", k === vista);
  b.dataset.vista = k;
  b.onclick = () => cambiaVista(k);
  $("scelta").append(b);
}
const gruppo = (nome, voci) => { const g = crea("optgroup", null, ...voci.map((n) => new Option(n))); g.label = nome; return g; };
$("esempi").append(new Option("Scegli…", ""), new Option("Foglio vuoto"), gruppo("Dal vero al modello", Object.keys(casiReali)), gruppo("Schemi", Object.keys(esempi)));
const leggiMemoria = () => { try { return localStorage.getItem("script"); } catch { return null; } };
const salva = () => { try { localStorage.setItem("script", $("script").value); } catch { /* memoria non disponibile */ } };
$("script").value = leggiMemoria() ?? esempi["Portale con vento"];
$("esempi").onchange = (e) => {
  const nome = e.target.value, caso = casiReali[nome], testo = nome === "Foglio vuoto" ? vuoto : caso?.testo ?? esempi[nome];
  e.target.value = "";
  const mio = $("script").value.trim() && ![vuoto, ...Object.values(esempi), ...Object.values(casiReali).map((c) => c.testo)].includes($("script").value);
  if (!testo || occupato || (mio && !confirm("Sostituire il tuo script con l'esempio? Potrai tornare indietro con Annulla."))) return;
  spiega(nome, caso);
  matita.avvisa(null);
  if (testo !== vuoto) matita.togliFoto();
  nuovo = true;
  scrivi(testo);
};
$("salva").onclick = () => {
  const testo = $("script").value;
  if (!testo.trim()) return errore("Lo script è vuoto: non c'è niente da salvare.");
  const nome = testo === testoDati ? dati?.nome : testo.match(/Modello\(\s*(["'])(.*?)\1/)?.[2];
  scaricaFile(nomeFile(nome || "calcolo"), componiFile("calcolo", { script: testo }));
};
$("apri").onclick = () => scegliFile(({ nome, testo }) => {
  try {
    if (occupato) throw new Error("il calcolo è in corso, riprova quando è finito.");
    const { script } = leggiFile(testo, "calcolo", nome);
    registra(); $("script").value = script; registra();
    daLeggere = nuovo = true;
    spiega(); errore(""); superato(true);
    matita.avvisa(`Aperto ${nome}. È un programma: leggilo e, se ti fidi di chi l'ha scritto, premi Calcola. Con Annulla torni a quello di prima.`);
  } catch (e) { errore(`${nome}: ${e.message}`); }
}, ".json,.py,application/json");
addEventListener("keydown", (e) => { if (e.key === "s" && (e.ctrlKey || e.metaKey)) { e.preventDefault(); $("salva").click(); } });
registra();
$("script").oninput = () => { salva(); pulsantiStoria(); annullaB.disabled = false; if (dati) superato($("script").value !== testoDati); };
$("script").onkeydown = (e) => { if (e.key === "Enter" && (e.ctrlKey || e.metaKey)) { e.preventDefault(); calcola(); } };
$("calcola").onclick = calcola;
$("calcola").title = "Ctrl + Invio";
$("ferma").onclick = ferma;
new ResizeObserver(mostra).observe($("disegno"));
avvia();
