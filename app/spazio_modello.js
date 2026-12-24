// Modello dello spazio 3D: dati puri, senza grafica. Si prova con strumenti/prova_spazio.ts.
// Coordinate in metri, z verso l'alto. Ogni modifica passa da qui, così annulla e salva valgono per tutto.

export const LAYER_BASE = [
  { nome: "Travi", colore: "#2f7fd0", visibile: true, bloccato: false },
  { nome: "Pilastri", colore: "#c0392b", visibile: true, bloccato: false },
  { nome: "Controventi", colore: "#8e44ad", visibile: true, bloccato: false },
  { nome: "Carichi", colore: "#e67e22", visibile: true, bloccato: false },
  { nome: "Armature", colore: "#27ae60", visibile: false, bloccato: false },
  { nome: "Architettonico", colore: "#95a5a6", visibile: false, bloccato: true },
];
export const TIPI = { trave: "Travi", pilastro: "Pilastri", controvento: "Controventi" };
export const SEZIONI = ["IPE 220", "IPE 270", "IPE 330", "HE 200 B"];
export const VINCOLI = ["libero", "incastro", "cerniera", "carrello"];
const TOLL = 1e-6;

export function nuovoModello() {
  return { nodi: [], elementi: [], carichi: [], layers: structuredClone(LAYER_BASE), contatore: { N: 0, E: 0 } };
}

const arrot = (v) => Math.round(v * 1e6) / 1e6;
export const distanza = (a, b) => Math.hypot(a.x - b.x, a.y - b.y, a.z - b.z);
export const trovaNodo = (m, p, toll = TOLL) => m.nodi.find((n) => distanza(n, p) <= toll);
const layer = (m, nome) => m.layers.find((l) => l.nome === nome);

/** Restituisce il nodo nel punto p, creandolo se manca. */
export function nodo(m, p) {
  const q = { x: arrot(p.x), y: arrot(p.y), z: arrot(p.z) };
  if (![q.x, q.y, q.z].every(Number.isFinite)) throw new Error("Coordinate non valide.");
  let n = trovaNodo(m, q);
  if (!n) { n = { id: "N" + ++m.contatore.N, ...q, vincolo: "libero" }; m.nodi.push(n); }
  return n;
}

/** Aggiunge un'asta fra due punti. tipo: trave, pilastro o controvento; il layer segue il tipo se non è indicato. */
export function asta(m, p1, p2, { tipo, sezione = "IPE 270", materiale = "S275", layer: nomeLayer, info = {} } = {}) {
  if (distanza(p1, p2) < 1e-4) throw new Error("L'asta ha lunghezza nulla: scegli due punti diversi.");
  const verticale = Math.abs(p1.x - p2.x) < 1e-9 && Math.abs(p1.y - p2.y) < 1e-9;
  tipo ??= verticale ? "pilastro" : "trave";
  if (!TIPI[tipo]) throw new Error(`Tipo sconosciuto: ${tipo}. Usa trave, pilastro o controvento.`);
  const L = layer(m, nomeLayer ?? TIPI[tipo]);
  if (!L) throw new Error(`Layer inesistente: ${nomeLayer}.`);
  if (L.bloccato) throw new Error(`Il layer ${L.nome} è bloccato.`);
  const i = nodo(m, p1), j = nodo(m, p2);
  const doppione = m.elementi.find((e) => (e.i === i.id && e.j === j.id) || (e.i === j.id && e.j === i.id));
  if (doppione) throw new Error(`Esiste già l'asta ${doppione.id} fra questi due punti.`);
  const e = { id: "E" + ++m.contatore.E, tipo, i: i.id, j: j.id, layer: L.nome, sezione, materiale, info: { ...info } };
  m.elementi.push(e);
  return e;
}

export const elemento = (m, id) => m.elementi.find((e) => e.id === id);
export const nodoDa = (m, id) => m.nodi.find((n) => n.id === id);
export const lunghezza = (m, e) => distanza(nodoDa(m, e.i), nodoDa(m, e.j));

/** Toglie elementi e i nodi rimasti senza aste (se non hanno un vincolo). */
export function elimina(m, ids) {
  const via = new Set(ids);
  for (const id of via) { const e = elemento(m, id); if (e && layer(m, e.layer)?.bloccato) throw new Error(`Il layer ${e.layer} è bloccato.`); }
  m.elementi = m.elementi.filter((e) => !via.has(e.id));
  m.carichi = m.carichi.filter((c) => !via.has(c.elemento));
  const usati = new Set(m.elementi.flatMap((e) => [e.i, e.j]));
  m.nodi = m.nodi.filter((n) => usati.has(n.id) || n.vincolo !== "libero");
}

export function caricoDistribuito(m, idElemento, q) {
  const e = elemento(m, idElemento);
  if (!e) throw new Error(`Asta inesistente: ${idElemento}.`);
  if (!Number.isFinite(q) || q === 0) throw new Error("Scrivi un carico diverso da zero, in kN/m (positivo verso il basso).");
  m.carichi = m.carichi.filter((c) => c.elemento !== e.id);
  m.carichi.push({ elemento: e.id, q });
}

export function vincola(m, idNodo, tipo) {
  const n = nodoDa(m, idNodo);
  if (!n) throw new Error(`Nodo inesistente: ${idNodo}.`);
  if (!VINCOLI.includes(tipo)) throw new Error(`Vincolo sconosciuto: ${tipo}.`);
  n.vincolo = tipo;
}

/** Nasconde o mostra un layer; restituisce gli elementi da togliere o rimettere nella scena. */
export function impostaLayer(m, nome, campi) {
  const L = layer(m, nome);
  if (!L) throw new Error(`Layer inesistente: ${nome}.`);
  Object.assign(L, campi);
  return m.elementi.filter((e) => e.layer === nome);
}
export function nuovoLayer(m, nome, colore = "#607d8b") {
  nome = String(nome).trim();
  if (!nome) throw new Error("Scrivi il nome del layer.");
  if (layer(m, nome)) throw new Error(`Il layer ${nome} esiste già.`);
  m.layers.push({ nome, colore, visibile: true, bloccato: false });
}

/** Elementi che giacciono nel piano verticale y = costante: il telaio piano da mandare al calcolo. */
export function telaioPiano(m, y, toll = 1e-6) {
  return m.elementi.filter((e) => [nodoDa(m, e.i), nodoDa(m, e.j)].every((n) => Math.abs(n.y - y) <= toll));
}

/** Script Python per il motore 2D: x resta x, z diventa la quota. */
export function scriptTelaio(m, y, titolo = "Telaio dallo spazio 3D") {
  const aste = telaioPiano(m, y);
  if (!aste.length) throw new Error(`Nessuna asta nel piano y = ${y}.`);
  const p = (n) => `(${arrot(n.x)}, ${arrot(n.z)})`;
  const righe = ["from travemaestra import Modello", "", `m = Modello(${JSON.stringify(titolo)})`];
  const nomi = new Map();
  for (const e of aste) {
    righe.push(`${e.id.toLowerCase()} = m.asta(${p(nodoDa(m, e.i))}, ${p(nodoDa(m, e.j))}, ${JSON.stringify(e.sezione)})`);
    nomi.set(e.id, e.id.toLowerCase());
  }
  for (const c of m.carichi) if (nomi.has(c.elemento)) righe.push(`m.carico_distribuito(${nomi.get(c.elemento)}, ${-c.q})`);
  const nodiTelaio = new Set(aste.flatMap((e) => [e.i, e.j]));
  const vincolati = m.nodi.filter((n) => nodiTelaio.has(n.id) && n.vincolo !== "libero");
  if (!vincolati.length) throw new Error("Il telaio non ha vincoli: assegnane almeno uno ai nodi di base.");
  for (const n of vincolati) righe.push(`m.vincolo(${p(n)}, ${JSON.stringify(n.vincolo)})`);
  return righe.join("\n") + "\n";
}

/** Piani verticali y = costante che contengono almeno un'asta. */
export const pianiY = (m) => [...new Set(m.elementi.filter((e) => nodoDa(m, e.i).y === nodoDa(m, e.j).y).map((e) => nodoDa(m, e.i).y))].sort((a, b) => a - b);

/** Edificio a telaio regolare: campate in x e y, piani in z. Utile per partire subito. */
export function griglia(m, { lx = [5, 5], ly = [4], h = [3, 3], sezioneTrave = "IPE 270", sezionePilastro = "HE 200 B" } = {}) {
  const cum = (v) => v.reduce((a, b) => [...a, a.at(-1) + b], [0]);
  const X = cum(lx), Y = cum(ly), Z = cum(h);
  for (const x of X) for (const y of Y) {
    for (let k = 0; k < Z.length - 1; k++) asta(m, { x, y, z: Z[k] }, { x, y, z: Z[k + 1] }, { tipo: "pilastro", sezione: sezionePilastro });
    vincola(m, nodo(m, { x, y, z: 0 }).id, "incastro");
  }
  for (const z of Z.slice(1)) {
    for (const y of Y) for (let a = 0; a < X.length - 1; a++) asta(m, { x: X[a], y, z }, { x: X[a + 1], y, z }, { sezione: sezioneTrave });
    for (const x of X) for (let b = 0; b < Y.length - 1; b++) asta(m, { x, y: Y[b], z }, { x, y: Y[b + 1], z }, { sezione: sezioneTrave });
  }
}

/** Storia per annulla e ripeti: copie complete, piccole per modelli didattici. */
export function storia(m) {
  const indietro = [], avanti = [];
  return {
    get modello() { return m; },
    fai(azione) {
      const prima = structuredClone(m);
      try { const r = azione(m); indietro.push(prima); avanti.length = 0; if (indietro.length > 200) indietro.shift(); return r; } catch (e) { m = prima; throw e; }
    },
    annulla() { if (!indietro.length) return false; avanti.push(m); m = indietro.pop(); return true; },
    ripeti() { if (!avanti.length) return false; indietro.push(m); m = avanti.pop(); return true; },
    carica(nuovo) { indietro.push(m); avanti.length = 0; m = nuovo; },
  };
}

const numero = (s) => Number(String(s).trim().replace(",", "."));
/**
 * Legge un punto scritto a mano. Due modi:
 * "5,0,3" come in AutoCAD (virgola fra le coordinate, decimali con il punto: "2.5,0,3");
 * "2,5 0 3" o "2,5; 0; 3" (spazi o punto e virgola fra le coordinate, decimali con la virgola).
 * Con "@" davanti le coordinate si sommano al punto precedente. Due sole coordinate: z = 0.
 */
export function leggiPunto(testo, precedente) {
  let s = String(testo).trim();
  const rel = s.startsWith("@");
  if (rel) s = s.slice(1);
  const parti = /[;\s]/.test(s) ? s.split(/[;\s]+/).filter(Boolean) : s.split(",");
  if (parti.length < 2 || parti.length > 3) return null;
  const [x, y, z = 0] = parti.map(numero);
  if (![x, y, z].every(Number.isFinite)) return null;
  if (!rel) return { x, y, z };
  return precedente ? { x: precedente.x + x, y: precedente.y + y, z: precedente.z + z } : null;
}
