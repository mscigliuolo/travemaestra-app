// deno run strumenti/prova_progetto.ts — progetto per piani e modello generato
import { aggiungiPiano, copiaPiano, edificioTipo, modelloCalcolo, nuovoProgetto, pilastro, ripartizione, scriptTelaio, solaio, telai, trave, aggiungiFilo } from "../app/progetto.js";
const ok = (v: unknown, m: string) => { if (!v) throw new Error(m); };
const circa = (a: number, b: number) => Math.abs(a - b) < 1e-9;
const sbaglia = (f: () => unknown, testo: string) => { try { f(); } catch (e) { ok((e as Error).message.includes(testo), (e as Error).message); return; } throw new Error("doveva fallire: " + testo); };

const p = edificioTipo(nuovoProgetto({ titolo: "Prova" }));
ok(p.fili.length === 6 && p.piani.length === 3, "fili e piani");
ok(p.pilastri.length === 12 && p.travi.length === 2 * (4 + 3) && p.solai.length === 4, "elementi");
// solaio ordito in y, luce 4,5 m: le travi lungo x prendono g = 5 · 2,25 = 11,25 e q = 2 · 2,25 = 4,5 kN/m
const r = ripartizione(p), t1 = p.travi[0];
ok(circa(r.carichi.get(t1.id).g, 11.25) && circa(r.carichi.get(t1.id).q, 4.5) && r.note.length === 0, "ripartizione");
const trasv = p.travi.find((t) => t.sez.h === 40); ok(r.carichi.get(trasv.id).g === 0, "le travi parallele all'orditura non prendono carico");
const m = modelloCalcolo(p);
ok(m.nodi.length === 18 && m.aste.length === 26, "modello " + m.nodi.length + " " + m.aste.length);
ok(m.nodi.filter((n) => n.vincolo === "incastro").length === 6, "incastri alla base");
const a1 = m.aste.find((a) => a.elemento === t1.id); ok(circa(a1.g, 3.75 + 11.25), "peso proprio della trave 30×50 = 3,75 kN/m");
ok(Math.abs(a1.sez.E - 31475.8e3) < 1e3 && circa(a1.sez.I, 0.3 * 0.5 ** 3 / 12), "sezione");
ok(telai(p).length === 2 + 3, "telai: 2 in x, 3 in y");
const s = scriptTelaio(p, { direzione: "x", valore: 0 });
ok(s.includes('r = m.calcola({"G": 1.3, "Q": 1.5})') && (s.match(/m\.asta/g) ?? []).length === 6 + 4 && (s.match(/vincolo/g) ?? []).length === 3, "script\n" + s);
// errori
const q = nuovoProgetto(); const f1 = aggiungiFilo(q, 0, 0), f2 = aggiungiFilo(q, 5, 0);
ok(aggiungiFilo(q, 0, 0) === f1, "filo nello stesso punto riusato");
sbaglia(() => pilastro(q, f1.id, "P0"), "sotto la fondazione");
const pi = aggiungiPiano(q, "Primo", 3); sbaglia(() => aggiungiPiano(q, "Doppio", 3), "già un piano");
trave(q, f1.id, f2.id, pi.id); sbaglia(() => trave(q, f2.id, f1.id, pi.id), "già una trave");
sbaglia(() => solaio(q, f1.id, f2.id, pi.id), "angoli opposti");
ok(modelloCalcolo(q).note.some((n) => n.testo.includes("pilastri")), "nota senza pilastri");
sbaglia(() => scriptTelaio(q, { direzione: "x", valore: 0 }), "fondazione");
const pi2 = aggiungiPiano(q, "Secondo", 6); pilastro(q, f1.id, pi.id); ok(copiaPiano(q, pi.id, pi2.id) === 2, "copia a piani");
sbaglia(() => nuovoProgetto({ cls: "C26" }), "Classe");
console.log("progetto per piani: tutto a posto");
