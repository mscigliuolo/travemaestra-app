// Traduce i gesti del mouse in comandi Python. Nessun accesso alla pagina: si può provare da solo.
const TOL = 1e-6;
const n = (v) => String(+v.toFixed(6) || 0);
const P = (p) => `(${n(p.x)}, ${n(p.z)})`;
const T = (s) => JSON.stringify(s);
const caso = (o) => (o.caso ? `, caso=${T(o.caso)}` : "");
const posizione = (a, b, p) => {                      // distanza lungo a-b e scostamento di p
  const L = Math.hypot(b.x - a.x, b.z - a.z), c = (b.x - a.x) / L, s = (b.z - a.z) / L;
  return { L, t: c * (p.x - a.x) + s * (p.z - a.z), d: Math.abs(-s * (p.x - a.x) + c * (p.z - a.z)) };
};
const estremi = (dati, a) => [dati.nodi[a.i - 1], dati.nodi[a.j - 1]];
const dentro = (a, b, p) => { const { L, t, d } = posizione(a, b, p); return d < TOL && t > TOL && t < L - TOL; };
const dividi = (dati, v, p) => dati.aste.filter((a) => dentro(...estremi(dati, a), p)).map((a) => `${v}.dividi_asta(${T(a.nome)}, ${P(p)})`);

/** Un'asta da a a b: si collega ai nodi che incontra e divide le aste su cui arriva. */
export function asta(dati, v, a, b, o) {
  if (Math.hypot(b.x - a.x, b.z - a.z) < TOL) throw new Error("I due punti coincidono.");
  for (const e of dati.aste) {
    const [p, q] = estremi(dati, e).map((x) => posizione(a, b, x));
    if (p.d < TOL && q.d < TOL && Math.min(p.L, Math.max(p.t, q.t)) - Math.max(0, Math.min(p.t, q.t)) > TOL)
      throw new Error(`In quel tratto c'è già l'asta ${e.nome}.`);
  }
  const punti = [a, ...dati.nodi.filter((p) => dentro(a, b, p)).sort((p, q) => posizione(a, b, p).t - posizione(a, b, q).t), b];
  return [...dividi(dati, v, a), ...dividi(dati, v, b), ...punti.slice(1).map((p, i) =>
    `${v}.asta(${P(punti[i])}, ${P(p)}, ${T(o.sezione)}${o.cernieraInizio && i === 0 ? ", cerniera_inizio=True" : ""}${o.cernieraFine && i === punti.length - 2 ? ", cerniera_fine=True" : ""})`)];
}
export function vincolo(dati, v, b, o) {
  const taglio = b.nodo ? [] : dividi(dati, v, b.punto);
  if (!b.nodo && !taglio.length) throw new Error("Un vincolo va su un nodo o su un punto di un'asta.");
  return [...taglio, `${v}.vincolo(${P(b.nodo ?? b.punto)}, ${T(o.tipo)})`];
}
export function carico(dati, v, b, o) {
  if (!b.asta) throw new Error("Clicca sull'asta che porta il carico.");
  const q2 = o.q2 ?? o.q;                              // vuoto = uguale al valore iniziale
  if (!o.q && !q2) throw new Error("Scrivi un valore diverso da zero.");
  if (q2 !== o.q) return [`${v}.carico_trapezio(${T(b.asta.nome)}, ${n(o.q)}, ${n(q2)}${o.direzione === "z" ? "" : `, direzione=${T(o.direzione)}`}${caso(o)})`];
  return [`${v}.carico_distribuito(${T(b.asta.nome)}, ${n(o.q)}${o.direzione === "z" ? "" : `, direzione=${T(o.direzione)}`}${caso(o)})`];
}
export function molla(dati, v, b, o) {
  const k = [["kx", o.kx], ["kz", o.kz], ["kr", o.kr]].filter(([, x]) => x);
  if (!k.length) throw new Error("Scrivi almeno una rigidezza maggiore di zero.");
  if (k.some(([, x]) => x < 0)) throw new Error("La rigidezza di una molla non può essere negativa.");
  const taglio = b.nodo ? [] : dividi(dati, v, b.punto);
  if (!b.nodo && !taglio.length) throw new Error("Una molla va su un nodo o su un punto di un'asta.");
  return [...taglio, `${v}.molla(${P(b.nodo ?? b.punto)}, ${k.map(([c, x]) => `${c}=${n(x)}`).join(", ")})`];
}
export function temperatura(dati, v, b, o) {
  if (!b.asta) throw new Error("Clicca sull'asta che cambia temperatura.");
  const t = [["uniforme", o.uniforme], ["farfalla", o.farfalla]].filter(([, x]) => x).map(([c, x]) => `${c}=${n(x)}`).join(", ");
  if (!t) throw new Error("Scrivi almeno un valore diverso da zero.");
  return [`${v}.temperatura(${T(b.asta.nome)}, ${t}${caso(o)})`];
}
export function forza(dati, v, b, o) {
  const f = [["fx", o.fx], ["fz", o.fz], ["m", o.m]].filter(([, x]) => x).map(([k, x]) => `${k}=${n(x)}`).join(", ");
  if (!f) throw new Error("Scrivi almeno un valore diverso da zero.");
  if (b.nodo) return [`${v}.forza_nodo(${P(b.nodo)}, ${f}${caso(o)})`];
  if (!b.asta) throw new Error("Clicca su un nodo o su un'asta.");
  if (o.m) throw new Error("Un momento concentrato si applica a un nodo.");
  return [`${v}.forza_su_asta(${T(b.asta.nome)}, ${n(b.x)}, ${f}${caso(o)})`];
}
export function cancella(dati, v, b, o) {
  if (o.cosa === "carichi") {
    if (!b.nodo && !b.asta) throw new Error("Clicca su un nodo o su un'asta.");
    return [`${v}.togli_carichi(${b.nodo ? P(b.nodo) : T(b.asta.nome)})`];
  }
  if (!b.asta) throw new Error("Clicca sull'asta da togliere, lontano dai nodi.");
  return [`${v}.rimuovi_asta(${T(b.asta.nome)})`];
}

/** Inserisce i comandi prima di calcola(), se dopo non si modifica più il modello; altrimenti in fondo. */
export function inserisci(testo, v, comandi) {
  const righe = testo.replace(/\s+$/, "").split("\n");
  const c = righe.findLastIndex((r) => new RegExp(`^(\\w+\\s*=\\s*)?${v}\\.calcola\\(`).test(r));
  let i = righe.length;
  if (c >= 0 && !righe.slice(c + 1).some((r) => new RegExp(`\\b${v}\\.`).test(r))) {
    i = c;
    while (i > 0 && /^\s*#/.test(righe[i - 1])) i--;
    while (i > 0 && !righe[i - 1].trim()) i--;
  }
  righe.splice(i, 0, ...comandi);
  return righe.join("\n") + "\n";
}

/** Che cosa c'è sotto il puntatore: nodo, asta e punto sulla griglia. k = pixel per metro. */
export function bersaglio(dati, p, k, passo) {
  const px = 14 / k, dist = (q) => Math.hypot(q.x - p.x, q.z - p.z);
  const nodo = dati.nodi.filter((q) => dist(q) < px).sort((a, b) => dist(a) - dist(b))[0] ?? null;
  const griglia = (x) => +(Math.round(x / passo) * passo).toFixed(6);
  let asta = null, x = 0, meglio = px;
  for (const a of dati.aste) {
    const { L, t, d } = posizione(...estremi(dati, a), p);
    if (d < meglio && t >= 0 && t <= L) { meglio = d; asta = a; x = Math.min(L, Math.max(0, griglia(t))); }
  }
  return { nodo, asta, x, punto: nodo ?? { x: griglia(p.x), z: griglia(p.z) } };
}
