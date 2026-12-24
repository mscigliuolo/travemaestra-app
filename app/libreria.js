import { formeSezione, funicolare, geometriaSezione, mohr, schemiNotevoli, scriptSchema, treMomenti } from "./teoria.js";
import { num } from "./disegno.js";
import { ACCIAI, acciaio, calcestruzzo, CLASSI_CLS } from "./materiali.js";
import { CLASSI_LEGNO, travelegno } from "./legno.js";

const NS = "http://www.w3.org/2000/svg";
const $ = (id) => document.getElementById(id);
function tela(contenitore, W, H, etichetta) {
  const svg = document.createElementNS(NS, "svg");
  svg.setAttribute("viewBox", `0 0 ${W} ${H}`); svg.setAttribute("role", "img"); svg.setAttribute("aria-label", etichetta);
  const el = (tipo, attr, testo) => { const e = document.createElementNS(NS, tipo); for (const k in attr) e.setAttribute(k, attr[k]); if (testo != null) e.textContent = testo; return svg.appendChild(e); };
  contenitore.replaceChildren(svg);
  return el;
}
const valoriDi = (id) => Object.fromEntries([...$(id).querySelectorAll("input, select")].map((e) => [e.name, e.value]));
const lista = (t) => t.split(";").map((v) => v.trim()).filter(Boolean);
const numero = (t) => Number(String(t).replace(",", "."));

// --- Mohr ---
function disegnaMohr() {
  const v = valoriDi("mohr-dati"), sx = numero(v.sx), sy = numero(v.sy), t = numero(v.txy), th = numero(v.theta) * Math.PI / 180;
  if (![sx, sy, t].every(Number.isFinite)) return ($("mohr-valori").textContent = "Scrivi tre numeri.");
  const r = mohr(sx, sy, t, th), W = 760, H = 340, el = tela($("mohr-figura"), W, H, "Elemento ruotato e cerchio di Mohr");
  // elemento a sinistra
  const ex = 140, ey = 165, l = 90, deg = -numero(v.theta);
  el("text", { x: ex, y: 24, "text-anchor": "middle", class: "titolo" }, `Elemento ruotato di ${num(numero(v.theta), 1)}°`);
  const g = el("g", { transform: `rotate(${deg} ${ex} ${ey})` });
  const metti = (tipo, attr, testo) => { const e = el(tipo, attr, testo); g.appendChild(e); return e; };
  metti("rect", { x: ex - l / 2, y: ey - l / 2, width: l, height: l, class: "elemento" });
  const fr = (x1, y1, x2, y2, cl) => { metti("line", { x1, y1, x2, y2, class: cl, "marker-end": "url(#punta)" }); };
  const sn = Math.sign(r.sigma) || 1, lun = 18 + 30 * Math.min(1, Math.abs(r.sigma) / (Math.abs(r.C) + r.R || 1));
  if (Math.abs(r.sigma) > 1e-9) { if (sn > 0) fr(ex + l / 2, ey, ex + l / 2 + lun, ey, "fs"); else fr(ex + l / 2 + lun, ey, ex + l / 2 + 2, ey, "fs"); }
  const lt = 14 + 26 * Math.min(1, Math.abs(r.tau) / (r.R || 1));
  if (Math.abs(r.tau) > 1e-9) fr(ex + l / 2 + 12, ey + 22 + Math.sign(r.tau) * lt / 2, ex + l / 2 + 12, ey + 22 - Math.sign(r.tau) * lt / 2, "ft");
  el("defs", {}).innerHTML = '<marker id="punta" viewBox="0 0 10 10" refX="9" refY="5" markerWidth="7" markerHeight="7" orient="auto-start-reverse"><path d="M0,0L10,5L0,10z" class="punta-m"/></marker>';
  el("text", { x: ex, y: H - 40, "text-anchor": "middle" }, `σθ = ${num(r.sigma, 1)} MPa`);
  el("text", { x: ex, y: H - 20, "text-anchor": "middle" }, `τθ = ${num(r.tau, 1)} MPa`);
  // cerchio a destra
  const cx0 = 520, cy0 = 175, scala = 130 / Math.max(Math.abs(r.C) + r.R, 1e-9);
  const Y = (tt) => cy0 + tt * scala * 0.9, sX = (s) => cx0 + s * scala * 0.9;
  el("line", { x1: 330, x2: 740, y1: cy0, y2: cy0, class: "asse" }); el("line", { x1: cx0, x2: cx0, y1: 30, y2: 320, class: "asse" });
  el("text", { x: 732, y: cy0 - 6, "text-anchor": "end" }, "σ"); el("text", { x: cx0 + 8, y: 316 }, "τ ↓");
  el("circle", { cx: sX(r.C), cy: cy0, r: r.R * scala * 0.9, class: "cerchio" });
  const pX = [sX(sx), Y(t)], pY = [sX(sy), Y(-t)], pT = [sX(r.sigma), Y(r.tau)], pP = [sX(r.sigmaPerp), Y(-r.tau)];
  el("line", { x1: pX[0], y1: pX[1], x2: pY[0], y2: pY[1], class: "diametro" });
  el("line", { x1: pT[0], y1: pT[1], x2: pP[0], y2: pP[1], class: "diametro attivo" });
  for (const [p, n] of [[pX, "X"], [pY, "Y"]]) { el("circle", { cx: p[0], cy: p[1], r: 4, class: "punto" }); el("text", { x: p[0] + 7, y: p[1] - 7 }, n); }
  el("circle", { cx: pT[0], cy: pT[1], r: 6, class: "punto attivo" });
  for (const [s, n] of [[r.s1, "σ1"], [r.s2, "σ2"]]) { el("circle", { cx: sX(s), cy: cy0, r: 3.5, class: "punto" }); el("text", { x: sX(s), y: cy0 + 18, "text-anchor": "middle" }, n); }
  $("mohr-valori").textContent = `C = ${num(r.C, 2)} MPa · R = ${num(r.R, 2)} MPa · σ1 = ${num(r.s1, 2)} MPa · σ2 = ${num(r.s2, 2)} MPa · τmax = ${num(r.R, 2)} MPa · direzione di σ1: θp = ${num(r.thetaP * 180 / Math.PI, 1)}°`;
}
let animazione = null;
$("mohr-anima").onclick = () => {
  const s = $("mohr-dati").querySelector("[name=theta]");
  if (animazione) { cancelAnimationFrame(animazione); animazione = null; $("mohr-anima").textContent = "Anima la rotazione"; return; }
  if (matchMedia("(prefers-reduced-motion: reduce)").matches) { s.value = 90; return disegnaMohr(); }
  $("mohr-anima").textContent = "Ferma";
  const passo = () => { s.value = (numero(s.value) + 0.5) % 180; disegnaMohr(); animazione = requestAnimationFrame(passo); };
  animazione = requestAnimationFrame(passo);
};
$("mohr-principali").onclick = () => {
  const v = valoriDi("mohr-dati"), r = mohr(numero(v.sx), numero(v.sy), numero(v.txy));
  $("mohr-dati").querySelector("[name=theta]").value = ((r.thetaP * 180 / Math.PI) + 180) % 180;
  disegnaMohr();
};
for (const e of $("mohr-dati").querySelectorAll("input")) e.oninput = disegnaMohr;

// --- tre momenti ---
function calcolaTM() {
  const v = valoriDi("tm-dati"), L = lista(v.campate).map(numero), q = lista(v.carichi).map(numero);
  let r;
  try { r = treMomenti(L, q); } catch { return $("tm-esito").replaceChildren(Object.assign(document.createElement("p"), { textContent: "Servono campate positive, separate da punto e virgola, e un carico per ognuna." })); }
  const p = (t) => Object.assign(document.createElement("p"), { textContent: t });
  const eq = r.equazioni.map((e) => p(`Appoggio ${e.appoggio}: ${num(e.sinistra)} · M${e.appoggio - 1} + ${num(e.centro)} · M${e.appoggio} + ${num(e.destra)} · M${e.appoggio + 1} = ${num(e.termine, 1)}`));
  const righe = r.M.map((m, i) => `<tr><td>${i}</td><td>${num(m, 2)}</td><td>${num(r.reazioni[i], 2)}</td></tr>`).join("");
  const campi = r.campi.map((c, i) => `<tr><td>${i + 1}</td><td>${c.xMax == null ? "—" : num(c.xMax, 2)}</td><td>${c.Mmax == null ? "—" : num(c.Mmax, 2)}</td></tr>`).join("");
  const d = document.createElement("div");
  d.innerHTML = `<h3>Equazioni (M0 e M${L.length} sono nulli)</h3>`;
  d.append(...(eq.length ? eq : [p("Una sola campata: non ci sono incognite, la trave è isostatica.")]));
  d.insertAdjacentHTML("beforeend", `<div class="scorri"><table><thead><tr><th>Appoggio</th><th>Momento [kNm]</th><th>Reazione [kN]</th></tr></thead><tbody>${righe}</tbody></table></div>
    <div class="scorri"><table><thead><tr><th>Campata</th><th>Massimo a x [m]</th><th>M max [kNm]</th></tr></thead><tbody>${campi}</tbody></table></div>`);
  $("tm-esito").replaceChildren(d);
  return { L, q };
}
for (const e of $("tm-dati").querySelectorAll("input")) e.oninput = calcolaTM;
$("tm-calcolo").onclick = () => {
  const d = calcolaTM(); if (!d) return;
  let x = 0;
  const righe = ["from travemaestra import Modello", "", 'm = Modello("Trave continua dalla Libreria")'], p = (v) => +v.toFixed(6);
  d.L.forEach((L, i) => { righe.push(`t = m.asta((${p(x)}, 0), (${p(x + L)}, 0), "IPE 270")`, `m.carico_distribuito(t, ${-d.q[i]})`); x += L; });
  righe.push('m.vincolo((0, 0), "cerniera")');
  x = 0;
  for (const L of d.L) { x += L; righe.push(`m.vincolo((${p(x)}, 0), "carrello")`); }
  try { localStorage.setItem("script", righe.join("\n") + "\n"); } catch { /* memoria non disponibile */ }
  location.href = "./";
};

// --- funicolare ---
function disegnaFunicolare() {
  const v = valoriDi("fun-dati"), L = numero(v.L), H = numero(v.H), h = numero(v.h);
  const forze = lista(v.forze).map((t) => t.split(":").map(numero)).filter((a) => a.length === 2 && a.every(Number.isFinite)).map(([x, P]) => ({ x, P }));
  let g;
  try { g = funicolare(L, forze, H, h); } catch { return ($("fun-valori").textContent = "Controlla luce e forze."); }
  const valide = forze.filter((f) => f.x > 0 && f.x < L && f.P);
  const W = 760, Hs = 360, el = tela($("fun-figura"), W, Hs, "Poligono delle forze e poligono funicolare");
  const k = 430 / L, x0 = 30, X = (x) => x0 + x * k;
  const tot = g.cumulate.at(-1) || 1, basso0 = Math.min(0, h), alto0 = Math.max(tot, h), kf = 260 / Math.max(alto0 - basso0, 1);
  const yTrave = 50;
  el("line", { x1: X(0), x2: X(L), y1: yTrave, y2: yTrave, class: "trave" });
  for (const p of [0, L]) el("path", { d: `M${X(p)},${yTrave}l-8,12h16z`, class: "vinc" });
  for (const f of valide) { el("line", { x1: X(f.x), x2: X(f.x), y1: yTrave - 36, y2: yTrave - 4, class: "forza", "marker-end": "url(#pf)" }); el("text", { x: X(f.x), y: yTrave - 40, "text-anchor": "middle", class: "tc" }, `${num(f.P)} kN`); }
  el("defs", {}).innerHTML = '<marker id="pf" viewBox="0 0 10 10" refX="9" refY="5" markerWidth="7" markerHeight="7" orient="auto-start-reverse"><path d="M0,0L10,5L0,10z" class="punta-f"/></marker>';
  // funicolare in metri; la scala verticale si adatta, i momenti no
  const ys = [...g.punti.map((p) => p.y), 0, g.chiusura * L], alto = Math.min(...ys), basso = Math.max(...ys);   // disegnato capovolto, con il polo a destra: i lati restano paralleli ai raggi
  const sc = Math.min(1, 200 / Math.max(basso - alto, 1e-9) / k), FY = (y) => 105 + (basso - y) * k * sc;
  el("polygon", { points: g.punti.map((p) => `${X(p.x)},${FY(p.y)}`).join(" ") + ` ${X(L)},${FY(g.chiusura * L)} ${X(0)},${FY(0)}`, class: "area-m" });
  el("polyline", { points: g.punti.map((p) => `${X(p.x)},${FY(p.y)}`).join(" "), class: "funi" });
  el("line", { x1: X(0), y1: FY(0), x2: X(L), y2: FY(g.chiusura * L), class: "chiusa" });
  for (const m of g.momenti.slice(1, -1)) { const p = g.punti.find((q) => q.x === m.x); el("line", { x1: X(m.x), x2: X(m.x), y1: FY(g.chiusura * m.x), y2: FY(p.y), class: "ordinata" }); el("text", { x: X(m.x) + 6, y: (FY(g.chiusura * m.x) + FY(p.y)) / 2 }, `M = ${num(m.M, 1)} kNm`); }
  // poligono delle forze a destra
  const lx = 600, ly = 40, F = (v) => ly + (v - basso0) * kf;
  const polo = [lx + Math.min(110, H * kf), F(h)];
  el("line", { x1: lx, x2: lx, y1: F(0), y2: F(tot), class: "linea-forze" });
  g.cumulate.forEach((c) => { el("line", { x1: polo[0], y1: polo[1], x2: lx, y2: F(c), class: "raggio" }); el("circle", { cx: lx, cy: F(c), r: 3, class: "punto" }); });
  el("line", { x1: polo[0], y1: polo[1], x2: lx, y2: F(g.RA), class: "raggio chiusa" });
  el("circle", { cx: polo[0], cy: polo[1], r: 5, class: "punto attivo" }); el("text", { x: polo[0] + 8, y: polo[1] - 8 }, "Polo O");
  el("text", { x: lx - 8, y: (F(0) + F(g.RA)) / 2, "text-anchor": "end" }, `RA = ${num(g.RA, 2)} kN`); el("text", { x: lx - 8, y: (F(g.RA) + F(tot)) / 2, "text-anchor": "end" }, `RB = ${num(g.RB, 2)} kN`);
  el("text", { x: lx, y: Hs - 12, "text-anchor": "middle" }, "Poligono delle forze");
  el("text", { x: X(L / 2), y: Hs - 12, "text-anchor": "middle" }, "Poligono funicolare e linea di chiusura");
  const max = g.momenti.reduce((a, b) => (b.M > a.M ? b : a));
  $("fun-valori").textContent = `Reazioni: RA = ${num(g.RA, 2)} kN, RB = ${num(g.RB, 2)} kN. Momento massimo ${num(max.M, 2)} kNm a x = ${num(max.x, 2)} m. Polo a H = ${num(H)} kN.`;
}
for (const e of $("fun-dati").querySelectorAll("input")) e.oninput = disegnaFunicolare;

disegnaMohr(); calcolaTM(); disegnaFunicolare();

// --- schemi notevoli ---
const selSchema = $("ab-dati").querySelector("[name=schema]");
selSchema.replaceChildren(...schemiNotevoli.map((s) => new Option(s.nome, s.id)));
const VOCI = { RA: ["Reazione in A", "kN"], RB: ["Reazione in B", "kN"], MA: ["Momento all'incastro A", "kNm"], Mmax: ["Momento massimo in campata", "kNm"], xMax: ["a distanza da A", "m"], f: ["Freccia massima", "mm"], fMezzeria: ["Freccia in mezzeria", "mm"] };
function calcolaAbaco() {
  const v = valoriDi("ab-dati"), s = schemiNotevoli.find((x) => x.id === v.schema), L = numero(v.L), c = numero(v.valore), EJ = numero(v.EJ);
  $("ab-etichetta").textContent = s.carico === "q" ? "q [kN/m]" : "P [kN]";
  if (!(L > 0 && EJ > 0) || !Number.isFinite(c)) return $("ab-esito").replaceChildren(Object.assign(document.createElement("p"), { textContent: "Servono L ed EJ positivi e un carico." }));
  const r = s.valori(L, c, EJ);
  const righe = Object.entries(r).map(([k, x]) => `<tr><td>${VOCI[k][0]}</td><td>${num(k.startsWith("f") ? x * 1000 : x, 2)} ${VOCI[k][1]}</td></tr>`).join("");
  $("ab-esito").innerHTML = `<h3>Formule</h3><ul>${s.formule.map((t) => `<li>${t}</li>`).join("")}</ul><div class="scorri"><table><tbody>${righe}</tbody></table></div>`;
}
for (const e of $("ab-dati").querySelectorAll("input, select")) e.oninput = calcolaAbaco;
$("ab-calcolo").onclick = () => {
  const v = valoriDi("ab-dati"), s = schemiNotevoli.find((x) => x.id === v.schema);
  try { localStorage.setItem("script", scriptSchema(s, numero(v.L), numero(v.valore))); } catch { /* memoria non disponibile */ }
  location.href = "./";
};

// --- geometria delle masse ---
const MISURE = { rettangolo: "b 300; h 500", T: "b 600; s 120; bw 250; h 500", doppioT: "b 135; h 270; tw 6,6; tf 10,2", L: "b 100; h 100; t 10", C: "b 80; h 200; tw 8; tf 12", scatolare: "b 200; h 300; t 10" };
const gmDati = $("gm-dati"), selForma = gmDati.querySelector("[name=forma]"), campoMisure = gmDati.querySelector("[name=misure]");
selForma.onchange = () => { campoMisure.value = MISURE[selForma.value]; calcolaSezione(); };
campoMisure.oninput = calcolaSezione;
function calcolaSezione() {
  const misure = Object.fromEntries(lista(campoMisure.value).map((t) => t.split(/\s+/)).filter((a) => a.length === 2).map(([k, v]) => [k, numero(v)]));
  let g;
  try { g = geometriaSezione(formeSezione[selForma.value](misure)); } catch (e) { $("gm-esito").textContent = e.message; return; }
  const W = 760, H = 320, el = tela($("gm-figura"), W, H, "Sezione con baricentro e assi principali"), b = g.ingombro;
  const k = Math.min(260 / (b.xmax - b.xmin), 260 / (b.ymax - b.ymin)), ox = 60 - b.xmin * k, oy = 290 + b.ymin * k;
  const X = (x) => ox + x * k, Y = (y) => oy - y * k;
  for (const p of g.parti) el("rect", { x: X(p.x), y: Y(p.y + p.h), width: p.b * k, height: p.h * k, class: p.vuoto ? "vuoto" : "pieno" });
  const gx = X(g.xG), gy = Y(g.yG), lungo = 170;
  el("line", { x1: gx - lungo, x2: gx + lungo, y1: gy, y2: gy, class: "asse" }); el("line", { x1: gx, x2: gx, y1: gy - lungo, y2: gy + lungo, class: "asse" });
  const ca = Math.cos(g.alfa), sa = Math.sin(g.alfa);
  if (Math.abs(g.Jxy) > 1e-9 * g.Jx) {
    el("line", { x1: gx - lungo * ca, y1: gy + lungo * sa, x2: gx + lungo * ca, y2: gy - lungo * sa, class: "chiusa" });
    el("text", { x: gx + lungo * ca + 4, y: gy - lungo * sa }, "1");
  }
  el("circle", { cx: gx, cy: gy, r: 5, class: "punto attivo" }); el("text", { x: gx + 8, y: gy - 8 }, "G");
  const tx = 420, riga = (i, t) => el("text", { x: tx, y: 40 + i * 24 }, t), c4 = (v) => num(v / 1e4, 1) + " cm⁴";
  [`A = ${num(g.A / 100, 2)} cm²`, `xG = ${num(g.xG, 1)} mm · yG = ${num(g.yG, 1)} mm`, `Jx = ${c4(g.Jx)}`, `Jy = ${c4(g.Jy)}`, `Jxy = ${c4(g.Jxy)}`, `J1 = ${c4(g.J1)} · J2 = ${c4(g.J2)}`, `assi principali ruotati di ${num(g.alfa * 180 / Math.PI, 1)}°`, `ρx = ${num(g.rx, 1)} mm · ρy = ${num(g.ry, 1)} mm`, `W sup = ${num(g.Wsup / 1e3, 1)} cm³ · W inf = ${num(g.Winf / 1e3, 1)} cm³`].forEach((t, i) => riga(i, t));
  const righe = g.parti.map((p, i) => `<tr><td>${i + 1}${p.vuoto ? " (vuoto)" : ""}</td><td>${num(p.b, 1)} × ${num(p.h, 1)}</td><td>${num(p.A, 0)}</td><td>${num(p.yg, 1)}</td><td>${num(p.dy, 1)}</td><td>${c4(p.Jx0)}</td><td>${c4(p.A * p.dy ** 2)}</td><td>${c4(p.Jx)}</td></tr>`).join("");
  $("gm-esito").innerHTML = `<h3>Passi: Huygens-Steiner rispetto all'asse x baricentrico</h3><div class="scorri"><table><thead><tr><th>Parte</th><th>b × h [mm]</th><th>A [mm²]</th><th>y<sub>i</sub> [mm]</th><th>d = y<sub>i</sub> − y<sub>G</sub></th><th>b h³/12</th><th>A d²</th><th>J<sub>x,i</sub></th></tr></thead><tbody>${righe}</tbody><tfoot><tr><td colspan="7">Totale</td><td>${c4(g.Jx)}</td></tr></tfoot></table></div>
  <p class="nota">Per i profili laminati il valore di tabella è un po' più alto: i raccordi fra anima e ali aggiungono materiale che qui non c'è.</p>`;
}

// Materiali
function calcolaMateriali() {
  const v = valoriDi("mat-dati"), c = calcestruzzo(v.cls, { gc: numero(v.gc) }), a = acciaio(v.acciaio);
  const riga = (n, s, val, u, f) => `<tr><td>${n}</td><td>${s}</td><td>${val}</td><td>${u}</td><td>${f}</td></tr>`;
  $("mat-esito").innerHTML = `<div class="scorri"><table><thead><tr><th>Grandezza</th><th>Formula</th><th>Valore</th><th>Unità</th><th>Fonte</th></tr></thead><tbody>
  ${riga("Resistenza cilindrica", "f<sub>ck</sub>", num(c.fck, 0), "N/mm²", "nome della classe")}
  ${riga("Resistenza cubica", "R<sub>ck</sub>", num(c.Rck, 0), "N/mm²", "nome della classe")}
  ${riga("Resistenza media", "f<sub>cm</sub> = f<sub>ck</sub> + 8", num(c.fcm, 1), "N/mm²", c.fonti.fcm)}
  ${riga("Trazione media", c.fck <= 50 ? "f<sub>ctm</sub> = 0,30 f<sub>ck</sub><sup>2/3</sup>" : "f<sub>ctm</sub> = 2,12 ln(1 + f<sub>cm</sub>/10)", num(c.fctm, 2), "N/mm²", c.fonti.fctm)}
  ${riga("Trazione caratteristica", "f<sub>ctk</sub> = 0,7 f<sub>ctm</sub>", num(c.fctk, 2), "N/mm²", "NTC 2018 §11.2.10.2")}
  ${riga("Modulo elastico", "E<sub>cm</sub> = 22 000 (f<sub>cm</sub>/10)<sup>0,3</sup>", num(c.Ecm, 0), "N/mm²", c.fonti.Ecm)}
  ${riga("Compressione di progetto", "f<sub>cd</sub> = 0,85 f<sub>ck</sub> / γ<sub>c</sub>", num(c.fcd, 2), "N/mm²", c.fonti.fcd)}
  ${riga("Trazione di progetto", "f<sub>ctd</sub> = f<sub>ctk</sub> / γ<sub>c</sub>", num(c.fctd, 2), "N/mm²", c.fonti.fctd)}
  ${riga("Deformazioni", "ε<sub>c2</sub> · ε<sub>cu</sub>", num(c.ec2, 2) + " · " + num(c.ecu, 2), "‰", c.fonti.deformazioni)}
  ${riga("Acciaio: snervamento", "f<sub>yk</sub>", num(a.fyk, 0), "N/mm²", a.norma + " " + (a.paragrafo ?? ""))}
  ${riga("Acciaio: di progetto", "f<sub>yd</sub> = f<sub>yk</sub> / 1,15", num(a.fyd, 1), "N/mm²", "NTC 2018 [4.1.5]")}
  ${riga("Acciaio: deformazione a snervamento", "ε<sub>yd</sub> = f<sub>yd</sub> / E<sub>s</sub>", num(a.eyd, 3), "‰", "E<sub>s</sub> = 200 000 N/mm²")}
  ${a.eud ? riga("Acciaio: deformazione ultima", "ε<sub>ud</sub> = 0,9 (A<sub>gt</sub>)<sub>k</sub>", num(a.eud, 1), "‰", "NTC 2018 §4.1.2.1.2.2") : ""}
  </tbody></table></div>${c.avvisi.map((t) => `<p class="nota">${t}</p>`).join("")}${a.verificato ? "" : '<p class="nota">Valori di questo acciaio da verificare sulla norma originale.</p>'}`;
}
{
  const s = $("mat-dati").querySelector("[name=cls]"); for (const k of CLASSI_CLS) s.add(new Option(k)); s.value = "C25/30";
  const a = $("mat-dati").querySelector("[name=acciaio]"); for (const x of ACCIAI) a.add(new Option(`${x.nome} · ${x.norma}`, x.nome));
  $("mat-dati").addEventListener("change", calcolaMateriali);
  $("mat-acciai").innerHTML = `<div class="scorri"><table><thead><tr><th>Acciaio</th><th>Norma</th><th>f<sub>yk</sub> [N/mm²]</th><th>f<sub>tk</sub> [N/mm²]</th><th>Stato</th></tr></thead><tbody>${ACCIAI.map((x) => `<tr><td>${x.nome}</td><td>${x.norma}</td><td>${x.fyk}</td><td>${x.ftk}</td><td>${x.verificato ? "verificato" : "da verificare"}</td></tr>`).join("")}</tbody></table></div>`;
}

// Legno
function calcolaLegno() {
  const v = valoriDi("lg-dati"), n = (k) => numero(v[k]);
  let r;
  try { r = travelegno({ classe: v.classe, b: n("b"), h: n("h"), L: n("L"), gk: n("gk"), qk: n("qk"), servizio: n("servizio"), durata: v.durata, psi2: n("psi2") }); }
  catch (e) { $("lg-esito").textContent = e.message; return; }
  const esito = (u) => `<strong>${num(u * 100, 0)}%</strong> ${u <= 1 ? "✓ verificata" : "✗ NON verificata"}`;
  const li = (t) => `<li>${t}</li>`;
  $("lg-esito").innerHTML = `<ol class="passi">
  ${li(`Carico di progetto: q<sub>d</sub> = 1,3 · ${num(n("gk"))} + 1,5 · ${num(n("qk"))} = ${num(r.qd, 2)} kN/m`)}
  ${li(`Momento e taglio massimi: M<sub>d</sub> = q<sub>d</sub> L²/8 = ${num(r.Md, 2)} kNm; V<sub>d</sub> = q<sub>d</sub> L/2 = ${num(r.Vd, 2)} kN`)}
  ${li(`Coefficienti: γ<sub>M</sub> = ${num(r.gM, 2)}, k<sub>mod</sub> = ${num(r.kmod, 2)}, k<sub>def</sub> = ${num(r.kdef, 2)}`)}
  ${li(`Flessione: σ<sub>m,d</sub> = M<sub>d</sub>/W = ${num(r.sm, 2)} N/mm²; f<sub>m,d</sub> = k<sub>mod</sub> f<sub>m,k</sub>/γ<sub>M</sub> = ${num(r.fmd, 2)} N/mm² → ${esito(r.flessione)}`)}
  ${li(`Taglio: τ<sub>d</sub> = 1,5 V<sub>d</sub>/A = ${num(r.tau, 2)} N/mm²; f<sub>v,d</sub> = ${num(r.fvd, 2)} N/mm² → ${esito(r.taglio)}`)}
  ${li(`Freccia istantanea del variabile: ${num(r.wQ, 1)} mm, limite L/300 = ${num(r.limiteQ, 1)} mm → ${esito(r.wQ / r.limiteQ)}`)}
  ${li(`Freccia finale: w<sub>G</sub>(1 + k<sub>def</sub>) + w<sub>Q</sub>(1 + ψ<sub>2</sub> k<sub>def</sub>) = ${num(r.wFin, 1)} mm, limite L/200 = ${num(r.limiteFin, 1)} mm → ${esito(r.wFin / r.limiteFin)}`)}
  </ol>`;
}
{
  const s = $("lg-dati").querySelector("[name=classe]"); for (const c of CLASSI_LEGNO) s.add(new Option(`${c.nome} (${c.tipo})`, c.nome)); s.value = "C24";
  $("lg-dati").addEventListener("input", calcolaLegno);
}
calcolaAbaco(); calcolaSezione(); calcolaMateriali(); calcolaLegno();
