// Strumenti per disegnare con il mouse. Ogni gesto diventa comandi Python, consegnati a esegui(comandi).
import * as comandi from "./comandi.js";
import { ingombro, num } from "./disegno.js";

const vincoli = {
  "incastro": "Incastro: non si sposta e non ruota", "cerniera": "Cerniera: non si sposta, può ruotare",
  "carrello": "Carrello: può scorrere in orizzontale e ruotare", "carrello verticale": "Carrello verticale: può scorrere in verticale e ruotare",
  "pattino": "Pattino: può scorrere in orizzontale, non ruota", "libero": "Nessun vincolo",
};
const numero = (nome, testo, valore, attr = {}) => ({ nome, testo, valore, tipo: "number", attr: { step: "any", ...attr } });
const casoDi = (d) => ({ nome: "caso", testo: "Caso", valore: d.casi[0] ?? "Carichi", tipo: "text", attr: {} });
const strumenti = {
  Asta: { guida: "Clicca il punto iniziale e poi quello finale. Le aste si collegano solo nei nodi.", campi: (d) => [
    { nome: "sezione", testo: "Profilo", scelte: Object.fromEntries(d.profili.map((p) => [p, p])) },
    { nome: "cernieraInizio", testo: "Cerniera all'inizio", tipo: "checkbox" }, { nome: "cernieraFine", testo: "Cerniera alla fine", tipo: "checkbox" }] },
  Vincolo: { guida: "Chiediti: qui la struttura può spostarsi? Può ruotare? Scegli il vincolo e clicca sul punto.", campi: () => [{ nome: "tipo", testo: "Vincolo", scelte: vincoli }], comando: comandi.vincolo },
  Molla: { guida: "Vincolo elastico: cede in proporzione alla forza. Scrivi le rigidezze e clicca sul punto; si somma al vincolo già presente.", campi: () => [
    numero("kx", "Orizzontale kN/m", 0, { min: 0 }), numero("kz", "Verticale kN/m", 1000, { min: 0 }), numero("kr", "Rotazione kNm/rad", 0, { min: 0 })], comando: comandi.molla },
  Carico: { guida: "Carico distribuito: clicca sull'asta. Verso il basso e verso sinistra è negativo. Con due valori diversi varia in modo lineare dall'inizio alla fine dell'asta.", campi: (d) => [
    numero("q", "kN/m", -10), numero("q2", "alla fine kN/m", null, { placeholder: "uguale", "data-vuoto": "" }), { nome: "direzione", testo: "Direzione", scelte: { z: "Verticale", x: "Orizzontale", asta: "Perpendicolare all'asta" } }, casoDi(d)], comando: comandi.carico },
  Forza: { guida: "Forza concentrata: clicca su un nodo o lungo un'asta.", campi: (d) => [
    numero("fx", "Orizzontale kN", 0), numero("fz", "Verticale kN", -10), numero("m", "Momento kNm", 0), casoDi(d)], comando: comandi.forza },
  Temperatura: { guida: "Variazione di temperatura: clicca sull'asta. «Lembo inferiore» è quanto il lato di sotto è più caldo di quello di sopra.", campi: (d) => [
    numero("uniforme", "Uniforme °C", 25), numero("farfalla", "Lembo inferiore °C", 0), casoDi(d)], comando: comandi.temperatura },
  Cancella: { guida: "Clicca su ciò che vuoi togliere.", campi: () => [{ nome: "cosa", testo: "Togli", scelte: { asta: "L'asta", carichi: "I suoi carichi" } }], comando: comandi.cancella },
  Foto: { guida: "Scegli una foto scattata di fronte. Poi clicca due punti di cui conosci la distanza: il primo diventa il punto (0; 0). La foto resta sul tuo computer.", campi: () => [
    { nome: "file", testo: "Foto", tipo: "file", attr: { accept: "image/*" } }, numero("distanza", "Distanza nota m", 3, { min: 0.01 }),
    { nome: "opacita", testo: "Intensità", tipo: "range", valore: 0.6, attr: { min: 0, max: 1, step: 0.05 } }] },
};

export function creaMatita({ barra, opzioni, guida, ridisegna, esegui, dati, mostraCarichi }) {
  const stato = { strumento: null, finestra: null, foto: null, passo: 0.5 };
  const memoria = {};                     // ultimi valori scelti per ogni strumento
  let inizio = null;
  const crea = (tipo, attr = {}, ...figli) => { const e = document.createElement(tipo); Object.assign(e, attr); e.append(...figli); return e; };
  const avvisa = (testo, no = false) => { guida.hidden = !testo; guida.textContent = testo ?? ""; guida.classList.toggle("no", no); };

  function adatta() {
    const b = stato.foto && !dati()?.nodi.length
      ? { x0: stato.foto.x, x1: stato.foto.x + stato.foto.larghezza, z0: stato.foto.z - stato.foto.altezza, z1: stato.foto.z } : ingombro(dati()?.nodi ?? []);
    const mx = Math.max(1.5, (b.x1 - b.x0) * 0.2), mz = Math.max(1.5, (b.z1 - b.z0) * 0.25);
    stato.finestra = { x0: b.x0 - mx, x1: b.x1 + mx, z0: b.z0 - mz, z1: b.z1 + mz };
  }
  function ingrandisci(f) {
    const { x0, x1, z0, z1 } = stato.finestra, cx = (x0 + x1) / 2, cz = (z0 + z1) / 2, dx = (x1 - x0) / 2 * f, dz = (z1 - z0) / 2 * f;
    if (dx > 0.2 && dx < 2000) stato.finestra = { x0: cx - dx, x1: cx + dx, z0: cz - dz, z1: cz + dz };
    ridisegna();
  }
  function scegli(nome) {
    stato.strumento = nome;
    inizio = null;
    for (const b of barra.querySelectorAll("[data-strumento]")) b.setAttribute("aria-pressed", b.dataset.strumento === (nome ?? ""));
    if (nome && !stato.finestra) adatta();
    if (!nome) stato.finestra = null;
    avvisa(nome ? strumenti[nome].guida : null);
    mostraOpzioni();
    if (nome) mostraCarichi(); else ridisegna();
  }
  function mostraOpzioni() {
    const s = strumenti[stato.strumento];
    opzioni.hidden = !s;
    if (!s) return;
    const salvati = (memoria[stato.strumento] ??= {});
    const campi = s.campi(dati() ?? { profili: [], casi: [] }).map((c) => {
      const e = c.scelte ? crea("select", { name: c.nome }, ...Object.entries(c.scelte).map(([v, t]) => new Option(t, v))) : crea("input", { type: c.tipo, name: c.nome });
      for (const k in c.attr) e.setAttribute(k, c.attr[k]);
      const v = salvati[c.nome] ?? c.valore;
      if (c.tipo === "checkbox") e.checked = !!v;
      else if (c.tipo !== "file" && v != null) e.value = v;
      e.oninput = () => { if (c.tipo === "file") return apri(e.files[0]); salvati[c.nome] = c.tipo === "checkbox" ? e.checked : e.value; if (c.nome === "opacita" && stato.foto) { stato.foto.opacita = +e.value; ridisegna(); } };
      return crea("label", {}, c.testo + " ", e);
    });
    const passo = crea("select", { onchange: (e) => { stato.passo = +e.target.value; ridisegna(); } }, ...[1, 0.5, 0.25, 0.1, 0.05].map((v) => new Option(`${num(v)} m`, v)));
    passo.value = stato.passo;
    const b = (t, descrizione, f) => { const e = crea("button", { type: "button", textContent: t, onclick: f, title: descrizione }); e.setAttribute("aria-label", descrizione); return e; };
    opzioni.replaceChildren(...campi, crea("label", {}, "Griglia ", passo), b("+", "Ingrandisci", () => ingrandisci(0.75)), b("−", "Riduci", () => ingrandisci(1 / 0.75)), b("Adatta", "Mostra tutto", () => { adatta(); ridisegna(); }));
    if (stato.strumento === "Foto" && stato.foto) opzioni.append(b("Togli foto", "Togli la foto", () => { togliFoto(); ridisegna(); mostraOpzioni(); }));
  }
  const valori = () => Object.fromEntries([...opzioni.elements].filter((e) => e.name && e.type !== "file").map((e) =>
    [e.name, e.type === "checkbox" ? e.checked : e.type === "number" ? (e.value === "" && "vuoto" in e.dataset ? null : e.valueAsNumber || 0) : e.value.trim()]));

  async function apri(file) {
    if (!file) return;
    const url = URL.createObjectURL(file), img = new Image();
    img.src = url;
    try { await img.decode(); } catch { URL.revokeObjectURL(url); return avvisa("Questo file non è un'immagine leggibile dal browser.", true); }
    togliFoto();
    const altezza = 6, larghezza = altezza * img.naturalWidth / img.naturalHeight;   // provvisorie, fino alla misura nota
    stato.foto = { url, x: 0, z: altezza, larghezza, altezza, opacita: +(memoria.Foto.opacita ?? 0.6) };
    inizio = null;
    stato.finestra = { x0: -0.3, x1: larghezza + 0.3, z0: -0.3, z1: altezza + 0.3 };
    avvisa("Ora clicca il primo dei due punti di cui conosci la distanza.");
    mostraOpzioni(); ridisegna();
  }
  function togliFoto() {
    if (stato.foto) URL.revokeObjectURL(stato.foto.url);
    stato.foto = null;
  }
  function misura(a, b) {
    const reale = valori().distanza, letta = Math.hypot(b.x - a.x, b.z - a.z), f = stato.foto;
    if (!(reale > 0) || letta < 1e-6) return avvisa("Servono due punti diversi e una distanza maggiore di zero.", true);
    const s = reale / letta;
    Object.assign(f, { x: (f.x - a.x) * s, z: (f.z - a.z) * s, larghezza: f.larghezza * s, altezza: f.altezza * s });
    stato.finestra = { x0: f.x, x1: f.x + f.larghezza, z0: f.z - f.altezza, z1: f.z };
    avvisa("Foto in scala. Ora scegli Asta e ricalca la struttura.");
    ridisegna();
  }

  /** Da chiamare dopo ogni disegno: collega il puntatore al nuovo SVG. */
  function aggancia(g, leggi) {
    if (!stato.strumento) return;
    const mira = g.el("circle", { class: "mira", r: 8, visibility: "hidden" }), tratto = g.el("line", { class: "mira", visibility: "hidden" }), scelta = g.el("line", { class: "scelta", visibility: "hidden" });
    const linea = (e, a, b) => { for (const [k, v] of Object.entries({ x1: g.X(a.x), y1: g.Y(a.z), x2: g.X(b.x), y2: g.Y(b.z), visibility: "visible" })) e.setAttribute(k, v); };
    const foto = stato.strumento === "Foto";
    const trova = (e) => { const p = g.inMondo(e), d = dati(); return foto ? { punto: p } : d ? comandi.bersaglio(d, p, g.k, stato.passo) : { nodo: null, asta: null, punto: p }; };
    const suAsta = () => stato.strumento === "Carico" || stato.strumento === "Temperatura" || stato.strumento === "Forza" || stato.strumento === "Cancella";
    const muovi = (e) => {
      const b = trova(e), d = dati();
      let p = b.punto;
      if (suAsta() && !b.nodo && b.asta) { const i = d.nodi[b.asta.i - 1], j = d.nodi[b.asta.j - 1], t = b.x / b.asta.L; p = { x: i.x + (j.x - i.x) * t, z: i.z + (j.z - i.z) * t }; }
      mira.setAttribute("cx", g.X(p.x)); mira.setAttribute("cy", g.Y(p.z)); mira.setAttribute("visibility", "visible");
      if (suAsta() && b.asta) linea(scelta, d.nodi[b.asta.i - 1], d.nodi[b.asta.j - 1]); else scelta.setAttribute("visibility", "hidden");
      if (inizio) linea(tratto, inizio, p); else tratto.setAttribute("visibility", "hidden");
      if (!foto) leggi(`Punto (${num(p.x)}; ${num(p.z)}) m` + (inizio ? `, lunghezza ${num(Math.hypot(p.x - inizio.x, p.z - inizio.z))} m` : "") + (b.asta && suAsta() ? `, asta ${b.asta.nome}` : ""));
    };
    g.svg.addEventListener("pointermove", muovi);
    g.svg.addEventListener("click", (e) => {
      const b = trova(e), s = strumenti[stato.strumento];
      if (foto) {
        if (!stato.foto) return avvisa("Prima scegli una foto.", true);
        if (!inizio) { inizio = b.punto; avvisa("Ora clicca il secondo punto."); return muovi(e); }
        const a = inizio; inizio = null; return misura(a, b.punto);
      }
      if (stato.strumento === "Asta" && !inizio) { inizio = { x: b.punto.x, z: b.punto.z }; avvisa("Ora clicca il punto finale. Esc per ricominciare."); return muovi(e); }
      const d = dati();
      if (!d?.variabile) return avvisa("Lo script non crea un modello: scegli «Foglio vuoto» oppure correggilo.", true);
      try {
        const righe = s.comando ? s.comando(d, d.variabile, b, valori()) : comandi.asta(d, d.variabile, inizio, b.punto, valori());
        inizio = null;
        esegui(righe);
      } catch (err) { inizio = null; tratto.setAttribute("visibility", "hidden"); avvisa(err.message, true); }
    });
  }
  addEventListener("keydown", (e) => { if (e.key === "Escape" && inizio) { inizio = null; avvisa(strumenti[stato.strumento].guida); ridisegna(); } });
  opzioni.addEventListener("submit", (e) => e.preventDefault());

  for (const [nome, testo] of [["", "Guarda"], ...Object.keys(strumenti).map((k) => [k, k])]) {
    const b = crea("button", { type: "button", textContent: testo, onclick: () => scegli(nome || null) });
    b.dataset.strumento = nome; b.setAttribute("aria-pressed", !nome);
    barra.append(b);
  }
  return {
    stato, aggancia, avvisa,
    togliFoto,
    riparti() { inizio = null; if (stato.strumento) { adatta(); mostraOpzioni(); } },
  };
}
