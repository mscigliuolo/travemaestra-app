// Grafici dei risultati a schermo. Le funzioni "serie*" preparano i dati e si provano con strumenti/prova_grafici.ts;
// "disegnaGrafico" li disegna in SVG con assi, valori estremi e lettura al passaggio del puntatore.

export const GRANDEZZE = {
  N: { nome: "Sforzo normale N", unita: "kN", colonna: 1, k: 1, colore: "var(--col-N)" },
  V: { nome: "Taglio V", unita: "kN", colonna: 2, k: 1, colore: "var(--col-V)" },
  M: { nome: "Momento M", unita: "kNm", colonna: 3, k: 1, colore: "var(--col-M)" },
  dz: { nome: "Spostamento verticale", unita: "mm", colonna: 5, k: 1000, colore: "var(--col-D)" },
  dx: { nome: "Spostamento orizzontale", unita: "mm", colonna: 4, k: 1000, colore: "var(--col-D)" },
};

/** Andamento lungo un'asta: punti {x, y} con x in metri dall'inizio dell'asta. */
export function serieAsta(asta, grandezza) {
  const g = GRANDEZZE[grandezza];
  if (!g) throw new Error(`Grandezza sconosciuta: ${grandezza}`);
  if (!asta?.punti?.length) throw new Error("Questa asta non ha risultati: calcola prima la struttura.");
  return asta.punti.map((p) => ({ x: p[0], y: p[g.colonna] * g.k }));
}

/** Più aste una dopo l'altra (per esempio le campate di una trave continua): x progressiva, un salto segna il cambio d'asta. */
export function serieFila(aste, grandezza) {
  let inizio = 0;
  const punti = [], confini = [0];
  for (const a of aste) {
    for (const p of serieAsta(a, grandezza)) punti.push({ x: inizio + p.x, y: p.y, asta: a.nome });
    inizio += a.L;
    confini.push(inizio);
  }
  return { punti, confini };
}

/** Confronto fra aste: per ognuna il minimo e il massimo della grandezza. */
export function serieConfronto(aste, grandezza) {
  return aste.filter((a) => a.punti?.length).map((a) => {
    const ys = serieAsta(a, grandezza).map((p) => p.y);
    return { nome: a.nome, min: Math.min(...ys), max: Math.max(...ys) };
  });
}

/** Valori estremi di una serie, con la posizione. */
export function estremi(punti) {
  let min = punti[0], max = punti[0];
  for (const p of punti) { if (p.y < min.y) min = p; if (p.y > max.y) max = p; }
  return { min, max };
}

/** Divisioni "tonde" dell'asse: 1, 2 o 5 per una potenza di 10. */
export function divisioni(a, b, quante = 5) {
  if (a === b) { a -= 1; b += 1; }
  const grezzo = (b - a) / quante, p = 10 ** Math.floor(Math.log10(grezzo));
  const passo = [1, 2, 5, 10].map((k) => k * p).find((s) => s >= grezzo);
  const out = [];
  for (let v = Math.ceil(a / passo) * passo; v <= b + passo * 1e-9; v += passo) out.push(Math.abs(v) < passo * 1e-9 ? 0 : +v.toPrecision(12));
  return { passo, valori: out };
}

const NS = "http://www.w3.org/2000/svg";
const fmt = (v, d = 2) => v.toLocaleString("it-IT", { maximumFractionDigits: d });

/**
 * Disegna un grafico in un contenitore.
 * tipo "linea": dati = { punti, confini? }; tipo "barre": dati = [{ nome, min, max }].
 * Restituisce l'elemento svg (per esportarlo).
 */
export function disegnaGrafico(contenitore, tipo, dati, { titolo = "", asseX = "x [m]", asseY = "", colore = "currentColor", lettura } = {}) {
  const W = 760, H = 340, m = { s: 70, d: 20, a: 52, b: 46 };
  const svg = document.createElementNS(NS, "svg");
  svg.setAttribute("viewBox", `0 0 ${W} ${H}`); svg.setAttribute("role", "img"); svg.setAttribute("aria-label", titolo);
  svg.classList.add("grafico");
  const el = (t, a, testo, padre = svg) => { const e = document.createElementNS(NS, t); for (const k in a) e.setAttribute(k, a[k]); if (testo != null) e.textContent = testo; padre.appendChild(e); return e; };
  el("text", { x: m.s, y: 20, class: "titolo" }, titolo);
  const ys = tipo === "linea" ? dati.punti.map((p) => p.y) : dati.flatMap((d) => [d.min, d.max]);
  const yMin = Math.min(0, ...ys), yMax = Math.max(0, ...ys), dy = divisioni(yMin, yMax);
  const y0 = Math.min(yMin, dy.valori[0]), y1 = Math.max(yMax, dy.valori.at(-1));
  const Y = (v) => m.a + (y1 - v) / (y1 - y0 || 1) * (H - m.a - m.b);
  const fineX = tipo === "linea" ? Math.max(...dati.punti.map((p) => p.x)) : dati.length;
  const X = (v) => m.s + v / (fineX || 1) * (W - m.s - m.d);
  for (const v of dy.valori) { el("line", { x1: m.s, x2: W - m.d, y1: Y(v), y2: Y(v), class: v === 0 ? "zero" : "griglia" }); el("text", { x: m.s - 6, y: Y(v) + 4, "text-anchor": "end" }, fmt(v)); }
  el("text", { x: 14, y: (H - m.b + m.a) / 2, transform: `rotate(-90 14 ${(H - m.b + m.a) / 2})`, "text-anchor": "middle" }, asseY);
  if (tipo === "linea") {
    for (const v of divisioni(0, fineX, 8).valori) { el("line", { x1: X(v), x2: X(v), y1: m.a, y2: H - m.b, class: "griglia" }); el("text", { x: X(v), y: H - m.b + 16, "text-anchor": "middle" }, fmt(v)); }
    for (const c of dati.confini ?? []) el("line", { x1: X(c), x2: X(c), y1: m.a, y2: H - m.b, class: "confine" });
    el("text", { x: (W + m.s) / 2, y: H - 8, "text-anchor": "middle" }, asseX);
    const d = dati.punti.map((p, i) => `${i ? "L" : "M"}${X(p.x).toFixed(1)},${Y(p.y).toFixed(1)}`).join("");
    el("path", { d: `${d}L${X(dati.punti.at(-1).x)},${Y(0)}L${X(dati.punti[0].x)},${Y(0)}Z`, class: "area", style: `fill:${colore}` });
    el("path", { d, class: "linea", style: `stroke:${colore}` });
    const e = estremi(dati.punti);
    for (const [p, nome] of [[e.max, "max"], [e.min, "min"]]) {
      if (p.y === 0 && nome === "min" && e.max.y === 0) continue;
      el("circle", { cx: X(p.x), cy: Y(p.y), r: 4, class: "estremo" });
      el("text", { x: X(p.x) + 6, y: Y(p.y) + (nome === "max" ? -6 : 14), class: "valore" }, `${nome} ${fmt(p.y)} a x = ${fmt(p.x)}`);
    }
    const cursore = el("line", { x1: 0, x2: 0, y1: m.a, y2: H - m.b, class: "cursore", visibility: "hidden" });
    const punto = el("circle", { r: 4, class: "estremo", visibility: "hidden" });
    svg.addEventListener("pointermove", (ev) => {
      const r = svg.getBoundingClientRect(), xv = ((ev.clientX - r.left) / r.width * W - m.s) / (W - m.s - m.d) * fineX;
      let vicino = dati.punti[0];
      for (const p of dati.punti) if (Math.abs(p.x - xv) < Math.abs(vicino.x - xv)) vicino = p;
      cursore.setAttribute("x1", X(vicino.x)); cursore.setAttribute("x2", X(vicino.x)); punto.setAttribute("cx", X(vicino.x)); punto.setAttribute("cy", Y(vicino.y));
      cursore.setAttribute("visibility", "visible"); punto.setAttribute("visibility", "visible");
      lettura?.(`x = ${fmt(vicino.x, 3)} m${vicino.asta ? " (asta " + vicino.asta + ")" : ""}: ${fmt(vicino.y, 3)} ${asseY.match(/\[(.*)\]/)?.[1] ?? ""}`);
    });
  } else {
    const n = dati.length, larg = (W - m.s - m.d) / n;
    dati.forEach((d, i) => {
      const x = m.s + i * larg + larg * 0.2, w = larg * 0.6;
      for (const [v, cl] of [[d.max, "barra-max"], [d.min, "barra-min"]]) {
        if (!v) continue;
        const r = el("rect", { x, width: w, y: Math.min(Y(v), Y(0)), height: Math.abs(Y(v) - Y(0)), class: cl, style: `fill:${colore}` });
        el("title", {}, `${d.nome}: min ${fmt(d.min)}, max ${fmt(d.max)}`, r);
        el("text", { x: x + w / 2, y: Y(v) + (v > 0 ? -4 : 13), "text-anchor": "middle", class: "valore" }, fmt(v, 1));
      }
      el("text", { x: x + w / 2, y: H - m.b + 16, "text-anchor": "middle" }, d.nome);
    });
    el("text", { x: (W + m.s) / 2, y: H - 8, "text-anchor": "middle" }, asseX);
  }
  contenitore.replaceChildren(svg);
  return svg;
}

/** Scarica il grafico come immagine SVG (si apre in ogni programma di disegno e si inserisce nella relazione). */
export function esportaSVG(svg, nome = "grafico.svg") {
  const copia = svg.cloneNode(true), stile = getComputedStyle(svg);
  copia.setAttribute("xmlns", NS);
  for (const [sel, regola] of [["text", `font:12px sans-serif;fill:${stile.color}`], [".griglia", "stroke:#ccc"], [".zero", "stroke:#555"], [".linea", "fill:none;stroke-width:2"], [".area", "opacity:.15"]])
    for (const e of copia.querySelectorAll(sel)) e.setAttribute("style", (e.getAttribute("style") ?? "") + ";" + regola.replace(/var\([^)]*\)/g, "#c2185b"));
  const url = URL.createObjectURL(new Blob([new XMLSerializer().serializeToString(copia)], { type: "image/svg+xml" }));
  Object.assign(document.createElement("a"), { href: url, download: nome }).click();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}
