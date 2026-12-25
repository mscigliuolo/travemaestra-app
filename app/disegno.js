// Disegno della struttura e dei diagrammi in SVG. x verso destra, z verso l'alto.
const NS = "http://www.w3.org/2000/svg";
export const num = (v, d = 2) => (Math.abs(v) < 0.5 * 10 ** -d ? 0 : v).toLocaleString("it-IT", { maximumFractionDigits: d, useGrouping: false });
const unita = { N: "kN", V: "kN", M: "kNm" }, indice = { N: 1, V: 2, M: 3 };

/** opz: { finestra: {x0, x1, z0, z1} e passo mentre si disegna, foto: {url, x, z, larghezza, altezza, opacita} } */
export function disegna(contenitore, dati, vista, leggi, { finestra, passo, foto } = {}) {
  const W = contenitore.clientWidth || 600, H = contenitore.clientHeight || 400, margine = finestra ? 24 : 90;
  const svg = document.createElementNS(NS, "svg");
  svg.setAttribute("viewBox", `0 0 ${W} ${H}`);
  svg.setAttribute("role", "img");
  svg.setAttribute("aria-label", `${dati.nome}: ${vista}. I valori sono nelle tabelle sotto.`);
  const el = (tipo, attr, testo) => {
    const e = document.createElementNS(NS, tipo);
    for (const k in attr) e.setAttribute(k, attr[k]);
    if (testo != null) e.textContent = testo;
    return svg.appendChild(e);
  };
  const { x0, x1, z0, z1 } = finestra ?? ingombro(dati.nodi);
  const k = Math.min((W - 2 * margine) / (x1 - x0 || 1e-9), (H - 2 * margine) / (z1 - z0 || 1e-9));
  const X = (x) => W / 2 + (x - (x0 + x1) / 2) * k, Y = (z) => H / 2 - (z - (z0 + z1) / 2) * k;
  if (foto) el("image", { href: foto.url, x: X(foto.x), y: Y(foto.z), width: foto.larghezza * k, height: foto.altezza * k, opacity: foto.opacita, preserveAspectRatio: "none" });
  if (finestra) griglia(el, X, Y, k, W, H, passo);
  const nodo = (n) => dati.nodi[n - 1];
  const aste = dati.aste.map((a) => {
    const i = nodo(a.i), j = nodo(a.j), c = (j.x - i.x) / a.L, s = (j.z - i.z) / a.L;
    // a distanza x lungo l'asta, spostato di d pixel dal lato positivo
    return { ...a, c, s, p: (x, d = 0) => [X(i.x + c * x) - s * d, Y(i.z + s * x) - c * d] };
  });
  const linea = (p) => p.map((q) => q.map((v) => v.toFixed(1)).join(",")).join(" ");
  const freccia = (x, y, dx, dy, classe = "car") => {      // arriva in (x, y)
    const l = Math.hypot(dx, dy), ux = dx / l, uy = dy / l;
    el("line", { class: classe, x1: x - dx, y1: y - dy, x2: x - ux * 5, y2: y - uy * 5 });
    el("polygon", { class: "punta", points: linea([[x, y], [x - ux * 8 - uy * 3.5, y - uy * 8 + ux * 3.5], [x - ux * 8 + uy * 3.5, y - uy * 8 - ux * 3.5]]) });
  };

  const etichette = [], testi = document.createElementNS(NS, "g");   // i testi stanno sopra a tutto
  testi.setAttribute("pointer-events", "none");
  const scrivi = (x, y, testo, classe = "") => {
    const w = testo.length * 6.6;
    x = Math.min(Math.max(x, w / 2 + 3), W - w / 2 - 3);
    if (etichette.some((e) => e[4] === testo && Math.abs(e[0] + w / 2 - x) < 20 && Math.abs(e[1] + 11 - y) < 20)) return;
    for (const dy of [0, -15, 15, -30, 30]) {
      const r = [x - w / 2, y + dy - 11, x + w / 2, y + dy + 3, testo];
      if (r[0] < 2 || r[2] > W - 2 || r[1] < 2 || r[3] > H - 2) continue;
      if (etichette.some((e) => r[0] < e[2] && r[2] > e[0] && r[1] < e[3] && r[3] > e[1])) continue;
      etichette.push(r);
      testi.append(el("text", { x, y: y + dy, "text-anchor": "middle", class: classe }, testo));
      return;
    }
  };

  const forma = dati.calcolato && vista === "Deformata", diagramma = dati.calcolato && indice[vista];
  if (diagramma) {
    const massimo = Math.max(...aste.flatMap((a) => a.estremi[vista].map((e) => Math.abs(e[1]))));
    const altezza = Math.max(16, Math.min(48, 0.25 * k * Math.min(...aste.map((a) => a.L))));
    const tot = massimo > 1e-6 ? altezza / massimo : 0;
    const verso = vista === "M" ? -1 : 1;                  // momenti dal lato delle fibre tese
    for (const a of aste) {
      el("polygon", { class: "dia", points: linea([a.p(0), ...a.punti.map((q) => a.p(q[0], q[diagramma] * tot * verso)), a.p(a.L)]) });
    }
    for (const a of aste) for (const [x, v, sullAsta] of valoriDaScrivere(a, vista)) {
      if (Math.abs(v) < 0.02 * massimo || !tot) continue;
      const d = v * tot * verso, [px, py] = a.p(x, sullAsta ? 0 : d + Math.sign(d) * 12);
      scrivi(px, py + 4, num(v));
    }
  }
  for (const a of aste) {
    const [p, q] = [a.p(0), a.p(a.L)];
    el("line", { class: "asta", x1: p[0], y1: p[1], x2: q[0], y2: q[1], ...(forma && { "stroke-opacity": 0.3 }) });
  }
  if (forma) {
    const massimo = Math.max(...aste.map((a) => a.spostamento));
    const amp = massimo > 0 ? 40 / (massimo * k) : 0;
    for (const a of aste) el("polyline", { class: "def", points: linea(a.punti.map((q) => {
      const [px, py] = a.p(q[0]);
      return [px + q[4] * amp * k, py - q[5] * amp * k];
    })) });
    if (amp) scrivi(W / 2, 20, `Spostamenti ingranditi ${num(amp, 0)} volte`);
  }
  for (const n of dati.nodi) { simboloVincolo(el, n, X(n.x), Y(n.z), X((x0 + x1) / 2)); if (n.molla) simboloMolla(el, n.molla, X(n.x), Y(n.z), X((x0 + x1) / 2)); }
  for (const n of dati.nodi) el("circle", { class: "nodo", cx: X(n.x), cy: Y(n.z), r: 3 });
  for (const a of aste) a.cerniere.forEach((c, i) => {
    if (c) { const [cx, cy] = a.p(i ? a.L - 8 / k : 8 / k); el("circle", { class: "cern", cx, cy, r: 4 }); }
  });

  if (vista === "Carichi") {
    const sommaQ = new Map();
    for (const [n, qx, qz] of dati.carichi.distribuiti) { const s = sommaQ.get(n) ?? [0, 0]; sommaQ.set(n, [s[0] + qx, s[1] + qz]); }
    for (const [n, [qx, qz]] of sommaQ) {
      const a = aste[n - 1], q = Math.hypot(qx, qz);
      if (q < 1e-9) continue;
      const d = [qx / q * 26, -qz / q * 26], parti = Math.max(2, Math.round(a.L * k / 30));
      const code = [];
      for (let i = 0; i <= parti; i++) {
        const [x, y] = a.p(a.L * i / parti);
        freccia(x, y, ...d);
        code.push([x - d[0], y - d[1]]);
      }
      el("polyline", { class: "car", points: linea([code[0], code.at(-1)]) });
      const [mx, my] = a.p(a.L / 2);
      scrivi(mx - d[0] * 1.5 - (Math.abs(d[0]) > 20 ? Math.sign(d[0]) * 30 : 0), my - d[1] * 1.5 + 4, `${num(q)} kN/m`, "tc");
    }
    // carichi trapezi: frecce lunghe in proporzione al valore, dalla parte da cui arrivano
    const trapezi = dati.carichi.trapezi ?? [], qmax = Math.max(...trapezi.flatMap(([, , , ax, az, bx, bz]) => [Math.hypot(ax, az), Math.hypot(bx, bz)]), 0);
    for (const [n, da, fine, ax, az, bx, bz] of trapezi) {
      const a = aste[n - 1], parti = Math.max(3, Math.round((fine - da) * k / 24)), code = [];
      for (let i = 0; i <= parti; i++) {
        const t = i / parti, d = [(ax + (bx - ax) * t) / qmax * 34, -(az + (bz - az) * t) / qmax * 34], [x, y] = a.p(da + (fine - da) * t);
        if (Math.hypot(...d) > 9) freccia(x, y, ...d);
        code.push([x - d[0], y - d[1]]);
      }
      if (qmax > 1e-9) el("polyline", { class: "car", points: linea([a.p(da), ...code, a.p(fine)]) });
      for (const [i, qx, qz] of [[0, ax, az], [parti, bx, bz]]) if (Math.hypot(qx, qz) > 1e-9) {
        const q = Math.hypot(qx, qz);
        scrivi(code[i][0] - qx / q * 34, code[i][1] + qz / q * 12 + 4, `${num(q)} kN/m`, "tc");
      }
    }
    for (const [n, e, c] of dati.carichi.termici ?? []) {
      const [x, y] = aste[n - 1].p(aste[n - 1].L / 2, -20), parti = [e && `ε = ${num(e * 1000, 3)} ‰`, c && `κ = ${num(c * 1000, 3)} ‰/m`].filter(Boolean);
      if (parti.length) scrivi(x, y + 4, `temperatura: ${parti.join(", ")}`, "tc");
    }
    const forza = (x, y, fx, fz) => {
      const F = Math.hypot(fx, fz);
      if (F < 1e-9) return;
      const d = [fx / F * 46, -fz / F * 46];
      freccia(x, y, ...d);
      scrivi(x - d[0] * 1.25 - (Math.abs(d[0]) > 20 ? Math.sign(d[0]) * 16 : 0), y - d[1] * 1.25 + 4, `${num(F)} kN`, "tc");
    };
    for (const [n, x, fx, fz] of dati.carichi.concentrati) forza(...aste[n - 1].p(x), fx, fz);
    for (const [n, fx, fz, m] of dati.carichi.nodi) {
      const x = X(nodo(n).x), y = Y(nodo(n).z);
      forza(x, y, fx, fz);
      if (m) scrivi(x + 10, y - 16, `${m > 0 ? "↺" : "↻"} ${num(Math.abs(m))} kNm`, "tc");
    }
  }

  const segno = el("circle", { class: "segno", r: 5, visibility: "hidden" });
  if (dati.calcolato && !finestra) for (const a of aste) {
    const [p, q] = [a.p(0), a.p(a.L)];
    const presa = el("line", { class: "presa", x1: p[0], y1: p[1], x2: q[0], y2: q[1] });
    presa.addEventListener("pointermove", (e) => {
      const b = svg.getBoundingClientRect();
      const r = Math.min(b.width / W, b.height / H);
      const mx = (e.clientX - b.left - (b.width - W * r) / 2) / r, my = (e.clientY - b.top - (b.height - H * r) / 2) / r;
      const x = ((mx - p[0]) * a.c - (my - p[1]) * a.s) / k;
      const v = a.punti.reduce((m, t) => (Math.abs(t[0] - x) < Math.abs(m[0] - x) ? t : m));
      const [cx, cy] = a.p(v[0]);
      segno.setAttribute("cx", cx); segno.setAttribute("cy", cy); segno.setAttribute("visibility", "visible");
      leggi(`${a.nome} (${a.sezione}), a ${num(v[0])} m: ` + ["N", "V", "M"].map((t) => `${t} = ${num(v[indice[t]])} ${unita[t]}`).join("; ") +
        `; spostamento ${num(v[4] * 1000)} mm in orizzontale, ${num(v[5] * 1000)} mm in verticale`);
    });
  }
  svg.append(testi);
  contenitore.replaceChildren(svg);
  const inMondo = (e) => {
    const p = new DOMPoint(e.clientX, e.clientY).matrixTransform(svg.getScreenCTM().inverse());
    return { x: (p.x - W / 2) / k + (x0 + x1) / 2, z: (H / 2 - p.y) / k + (z0 + z1) / 2 };
  };
  return { svg, el, X, Y, k, inMondo };
}

export function ingombro(nodi) {
  if (!nodi.length) return { x0: 0, x1: 8, z0: 0, z1: 5 };
  const xs = nodi.map((n) => n.x), zs = nodi.map((n) => n.z);
  return { x0: Math.min(...xs), x1: Math.max(...xs), z0: Math.min(...zs), z1: Math.max(...zs) };
}

function griglia(el, X, Y, k, W, H, passo) {
  let g = passo;
  while (g * k < 9) g *= 2;
  let quote = g;
  while (quote * k < 45) quote *= 2;
  const inizio = (p) => Math.ceil(p / g - 1e-9) * g;
  const multiplo = (v) => Math.abs(v / quote - Math.round(v / quote)) < 1e-6;
  const x0 = -X(0) / k, z0 = (Y(0) - H) / k;
  for (let x = inizio(x0); X(x) <= W; x += g) {
    el("line", { class: multiplo(x) ? "griglia forte" : "griglia", x1: X(x), x2: X(x), y1: 0, y2: H });
    if (multiplo(x) && X(x) > 30) el("text", { class: "quota", x: X(x) + 3, y: H - 5 }, num(x));
  }
  for (let z = inizio(z0); Y(z) >= 0; z += g) {
    el("line", { class: multiplo(z) ? "griglia forte" : "griglia", x1: 0, x2: W, y1: Y(z), y2: Y(z) });
    if (multiplo(z) && Y(z) < H - 18) el("text", { class: "quota", x: 4, y: Y(z) - 3 }, num(z));
  }
}

// Minimo e massimo; se il diagramma è costante, un solo valore a metà asta.
function valoriDaScrivere(a, vista) {
  const [min, max] = a.estremi[vista];
  return Math.abs(max[1] - min[1]) < 1e-6 * Math.abs(max[1]) ? [[a.L / 2, max[1], true]] : [min, max];
}

// Molle: zig-zag nella direzione in cui agiscono, spirale per la rotazione.
function simboloMolla(el, [kx, kz, kr], x, y, centro) {
  const v = (d) => el("path", { class: "vinc molla", d }), l = x <= centro ? -1 : 1;
  if (kz) v(`M${x},${y}v5l6,3l-12,5l12,5l-12,5l6,3v4M${x - 11},${y + 30}h22`);
  if (kx) v(`M${x},${y}h${5 * l}l${3 * l},-6l${5 * l},12l${5 * l},-12l${5 * l},12l${3 * l},-6h${4 * l}M${x + 30 * l},${y - 11}v22`);
  if (kr) v(`M${x},${y}a4,4 0 0 1 8,0a7,7 0 0 1 -14,0a10,10 0 0 1 20,0`);
}

function simboloVincolo(el, n, x, y, centro) {
  const v = (d) => el("path", { class: "vinc", d });
  const tratti = (y0) => { let d = `M${x - 14},${y0}h28`; for (let i = -12; i <= 12; i += 6) d += `M${x + i},${y0}l-5,6`; return d; };
  const lato = x <= centro ? -1 : 1;
  if (n.vincolo === "incastro") v(tratti(y));
  if (n.vincolo === "cerniera") v(`M${x},${y}l-9,14h18z` + tratti(y + 14));
  if (n.vincolo === "carrello") v(`M${x},${y}l-9,12h18z` + tratti(y + 17));
  if (n.vincolo === "carrello verticale") v(`M${x},${y}l${lato * 12},-9v18zM${x + lato * 17},${y - 14}v28`);
  if (n.vincolo === "pattino") v(`M${x - 12},${y + 3}h24` + tratti(y + 8));
}
