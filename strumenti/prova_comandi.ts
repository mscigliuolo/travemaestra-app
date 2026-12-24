// deno run strumenti/prova_comandi.ts
import * as c from "../app/comandi.js";
const uguale = (a: unknown, b: unknown) => { if (JSON.stringify(a) !== JSON.stringify(b)) throw new Error(`\n${JSON.stringify(a)}\n${JSON.stringify(b)}`); };
const errore = (f: () => unknown, r: RegExp) => { try { f(); } catch (e) { if (r.test((e as Error).message)) return; throw e; } throw new Error(`manca l'errore ${r}`); };
const dati = { nodi: [{ n: 1, x: 0, z: 0 }, { n: 2, x: 0, z: 4 }, { n: 3, x: 6, z: 4 }, { n: 4, x: 6, z: 0 }], aste: [{ nome: "A1", i: 1, j: 2, L: 4 }, { nome: "A2", i: 2, j: 3, L: 6 }] };
const s = { sezione: "IPE 270" }, p = (x: number, z: number) => ({ x, z });
uguale(c.asta(dati, "m", p(6, 0), p(6, 4), s), ['m.asta((6, 0), (6, 4), "IPE 270")']);
uguale(c.asta(dati, "m", p(3, 4), p(3, 6), { ...s, cernieraInizio: true }), ['m.dividi_asta("A2", (3, 4))', 'm.asta((3, 4), (3, 6), "IPE 270", cerniera_inizio=True)']);
uguale(c.asta(dati, "m", p(6, 6), p(6, -2), { ...s, cernieraFine: true }), ['m.asta((6, 6), (6, 4), "IPE 270")', 'm.asta((6, 4), (6, 0), "IPE 270")', 'm.asta((6, 0), (6, -2), "IPE 270", cerniera_fine=True)']);
uguale(c.asta(dati, "m", p(-1, 2), p(2, 2), s).length, 1);              // incrocio senza nodo: non si collega
errore(() => c.asta(dati, "m", p(1, 4), p(8, 4), s), /già l'asta A2/);
errore(() => c.asta(dati, "m", p(1, 4), p(1, 4), s), /coincidono/);
uguale(c.vincolo(dati, "m", { nodo: null, punto: p(3, 4) }, { tipo: "carrello" }), ['m.dividi_asta("A2", (3, 4))', 'm.vincolo((3, 4), "carrello")']);
errore(() => c.vincolo(dati, "m", { nodo: null, punto: p(9, 9) }, { tipo: "carrello" }), /nodo/);
uguale(c.forza(dati, "m", { nodo: null, asta: dati.aste[1], x: 2.5 }, { fx: 0, fz: -20, m: 0, caso: "Neve" }), ['m.forza_su_asta("A2", 2.5, fz=-20, caso="Neve")']);
errore(() => c.forza(dati, "m", { nodo: null, asta: dati.aste[1], x: 2 }, { fx: 0, fz: 0, m: 3 }), /nodo/);
uguale(c.bersaglio(dati, p(2.93, 4.05), 50, 0.5), { nodo: null, asta: dati.aste[1], x: 3, punto: p(3, 4) });
uguale(c.inserisci("m = Modello()\n\n# coeff\nr = m.calcola()\nprint(r)\n", "m", ["X"]), "m = Modello()\nX\n\n# coeff\nr = m.calcola()\nprint(r)\n");
uguale(c.inserisci("m = Modello()\nr = m.calcola()\nm.asta()\n", "m", ["X"]), "m = Modello()\nr = m.calcola()\nm.asta()\nX\n");
console.log("comandi: tutto a posto");
