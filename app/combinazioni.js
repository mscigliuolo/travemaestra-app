// Combinazioni delle azioni, NTC 2018 §2.5.3 [2.5.1]-[2.5.7], con i ψ della Tab. 2.5.I e i γF della Tab. 2.6.I.
// Ogni azione variabile è a turno quella di base (dominante), le altre l'accompagnano con ψ0 (fondamentale e rara) o ψ2 (frequente).
// I carichi d'uso di categorie diverse fanno un'azione sola: insieme dominanti o insieme d'accompagnamento, ognuno con il suo ψ.
// La norma parla di «azioni variabili di diversa natura» (§2.5.2): fra categorie d'uso il ψ0 non si applica, a favore di sicurezza.
// Funzioni pure, provate in strumenti/prova_combinazioni.ts.
import { CATEGORIE } from "./esercizio_ca.js";

const NTC = "NTC 2018";
const f = (v, d = 3) => Number(v).toLocaleString("it-IT", { maximumFractionDigits: d });

/** Azioni variabili della Tab. 2.5.I: ψ0, ψ1, ψ2 e gruppo (le azioni dello stesso gruppo agiscono insieme). */
export const AZIONI = {
  ...Object.fromEntries(Object.entries(CATEGORIE).map(([k, c]) => [k, { ...c, breve: `cat. ${k}`, gruppo: "carichi d'uso" }])),
  neve: { nome: "Neve (quota ≤ 1000 m s.l.m.)", breve: "neve", gruppo: "neve", psi: [0.5, 0.2, 0] },
  neveAlta: { nome: "Neve (quota > 1000 m s.l.m.)", breve: "neve", gruppo: "neve", psi: [0.7, 0.5, 0.2] },
  vento: { nome: "Vento", breve: "vento", gruppo: "vento", psi: [0.6, 0.2, 0] },
  termica: { nome: "Variazioni termiche", breve: "temperatura", gruppo: "temperatura", psi: [0.6, 0.5, 0] },
};
/** Coefficienti parziali γF della Tab. 2.6.I: [sfavorevole, favorevole]. */
export const GAMMA = {
  EQU: { G1: [1.1, 0.9], G2: [1.5, 0.8], Q: [1.5, 0] },
  A1: { G1: [1.3, 1], G2: [1.5, 0.8], Q: [1.5, 0] },
  A2: { G1: [1, 1], G2: [1.3, 0.8], Q: [1.3, 0] },
};
/** Le combinazioni della norma: moltiplicatore dell'azione dominante e delle altre (indice di ψ; null = 1). */
export const TIPI = {
  fondamentale: { nome: "Fondamentale (SLU)", base: null, altre: 0, rif: `${NTC} [2.5.1]` },
  rara: { nome: "Caratteristica o rara (SLE)", base: null, altre: 0, rif: `${NTC} [2.5.2]` },
  frequente: { nome: "Frequente (SLE)", base: 1, altre: 2, rif: `${NTC} [2.5.3]` },
  quasiPermanente: { nome: "Quasi permanente (SLE)", base: 2, altre: 2, rif: `${NTC} [2.5.4]` },
  sismica: { nome: "Sismica", base: 2, altre: 2, rif: `${NTC} [2.5.5]` },
  eccezionale: { nome: "Eccezionale", base: 2, altre: 2, rif: `${NTC} [2.5.6]` },
};
const azione = (tipo) => AZIONI[tipo] ?? (() => { throw new Error(`Azione variabile «${tipo}» sconosciuta (Tab. 2.5.I).`); })();

/**
 * Coefficienti delle azioni variabili in una combinazione, una voce per ogni azione dominante.
 * azioni: [{ id, tipo, gruppo? }] con tipo di AZIONI. γQ conta solo nella fondamentale.
 * Restituisce [{ dominante, k: { id: coefficiente } }]; quando il dominante non cambia i coefficienti resta una voce sola.
 */
export function combinazioniVariabili(tipo, azioni, gQ = GAMMA.A1.Q[0]) {
  const t = TIPI[tipo] ?? (() => { throw new Error(`Combinazione «${tipo}» sconosciuta (§2.5.3).`); })();
  const gruppo = (a) => a.gruppo ?? azione(a.tipo).gruppo, g = tipo === "fondamentale" ? gQ : 1;
  const psi = (a, i) => (i == null ? 1 : azione(a.tipo).psi[i]);
  const gruppi = [...new Set(azioni.map(gruppo))];
  if (!gruppi.length) return [{ dominante: null, k: {} }];
  const tutte = gruppi.map((d) => ({ dominante: d, k: Object.fromEntries(azioni.map((a) => [a.id, Math.round(1e6 * g * psi(a, gruppo(a) === d ? t.base : t.altre)) / 1e6])) }));
  return t.base === t.altre ? [{ dominante: null, k: tutte[0].k }] : tutte;
}

/**
 * Elenco delle combinazioni [2.5.1]-[2.5.7] per le azioni presenti, con i termini scritti per esteso.
 * gamma: { G1: [sfavorevole, favorevole], G2: [...], Q } per la fondamentale; g2: true se ci sono permanenti non strutturali.
 */
export function elencoCombinazioni({ g2 = true, azioni = [], gamma = { G1: GAMMA.A1.G1, G2: GAMMA.A1.G2, Q: GAMMA.A1.Q[0] } } = {}) {
  const out = [], perm = (a, b) => [a, ...(g2 ? [b] : [])];
  const variabili = (k) => azioni.filter((a) => k[a.id] > 0).map((a) => `${k[a.id] === 1 ? "" : f(k[a.id]) + " "}Q(${azione(a.tipo).breve})`);
  for (const [tipo, t] of Object.entries(TIPI)) for (const c of combinazioniVariabili(tipo, azioni, gamma.Q)) {
    const slu = tipo === "fondamentale", oppure = (v) => (v[0] === v[1] ? f(v[0]) : `(${f(v[0])} o ${f(v[1])})`);
    const termini = [...(tipo === "sismica" ? ["E"] : []), ...(slu ? perm(`${oppure(gamma.G1)} G1`, `${oppure(gamma.G2)} G2`) : perm("G1", "G2")),
      ...(tipo === "eccezionale" ? ["Ad"] : []), ...variabili(c.k)];
    out.push({ tipo, nome: t.nome, dominante: c.dominante, k: c.k, testo: termini.join(" + "), rif: t.rif + (slu ? ", Tab. 2.6.I" : "") });
  }
  const m = combinazioniVariabili("sismica", azioni)[0].k;
  out.push({ tipo: "masse", nome: "Masse per il sisma", dominante: null, k: m, testo: [...perm("G1", "G2"), ...variabili(m)].join(" + "), rif: `${NTC} [2.5.7]` });
  return out;
}
