// deno run strumenti/prova_progetto.ts — progetto per piani e modello generato
import { caricoTotale, controlloPiedi, calcoliTelai, combinazioniInviluppo, firmaCalcoli, inviluppo, pesiPilastri, sezioneElemento, periodoRiferimento, aggiungiPiano, copiaPiano, edificioTipo, modelloCalcolo, nuovoProgetto, pilastro, ripartizione, scriptTelaio, solaio, telai, trave, aggiungiFilo } from "../app/progetto.js";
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
// NTC 2018 [2.4.1]: VR = VN · CU
ok(periodoRiferimento({}).VR === 50 && periodoRiferimento({ tipo: 3, classe: "IV" }).VR === 200 && periodoRiferimento({ tipo: 2, classe: "I" }).VR === 35, "VR");
sbaglia(() => periodoRiferimento({ tipo: 2, VN: 30 }), "minore di 50");
// materiali: acciaio IPE 330 (A 62,61 cm², I 11 770 cm⁴), legno GL24h 20×44, edificio misto
const pa = edificioTipo(nuovoProgetto(), { materiale: "acciaio" });
const sa = sezioneElemento(pa, pa.travi[0]);
ok(sa.nome === "IPE 330" && circa(sa.A, 62.61e-4) && circa(sa.I, 11770e-8) && sa.E === 210e6 && circa(sa.peso, 78.5 * 62.61e-4), "acciaio");
const pl = edificioTipo(nuovoProgetto(), { materiale: "legno" });
const sl = sezioneElemento(pl, pl.travi[0]);
ok(sl.nome === "20×44 GL24h" && sl.E === 11500e3 && circa(sl.peso, 6 * 0.2 * 0.44), "legno " + JSON.stringify(sl));
const pm = edificioTipo(nuovoProgetto(), { materiale: "misto" });
const mm = modelloCalcolo(pm);
ok(mm.note.some((n) => n.testo.includes("collegamento")), "nota sui nodi fra materiali");
const sm = scriptTelaio(pm, { direzione: "x", valore: 0 });
ok(sm.includes("s_IPE_330") && sm.includes("s_30_30_c_a"), "script misto\n" + sm.slice(0, 600));
sbaglia(() => trave(pm, "F1", "F3", pm.piani[1].id, { materiale: "acciaio", profilo: "IPE 999" }), "non in archivio");

// --- combinazioni dell'inviluppo, firma e inviluppo delle sollecitazioni ---
// NTC 2018 Tab. 2.6.I colonna A1: G sfavorevole 1,3, favorevole 1,0; Q sfavorevole 1,5, favorevole 0.
const ci = combinazioniInviluppo(p);
ok(ci.length === 3 && ci[1].combinazione.Q === 0 && ci[2].combinazione.G === 1 && ci[0].combinazione.G === 1.3, "combinazioni");
const calc = calcoliTelai(p);
ok(calc.length === 5 * 3 && calc[1].script.includes('r = m.calcola({"G": 1.3})') && calc[2].script.includes('{"G": 1, "Q": 1.5}'), "script delle combinazioni\n" + calc[1].script.slice(-120));
ok(scriptTelaio(p, telai(p)[0]) === scriptTelaio(p, telai(p)[0], { combinazione: p.combinazione }) && s.includes('"G": 1.3, "Q": 1.5'), "combinazione del progetto come prima");
// la firma cambia con i carichi e non con le sollecitazioni scritte a mano
const f0 = firmaCalcoli(p), pq = structuredClone(p); pq.solai[0].q = 3;
const ps = structuredClone(p); ps.travi[0].soll = { MEd: 10 };
ok(f0 !== firmaCalcoli(pq) && f0 === firmaCalcoli(ps) && /^[0-9a-f]{8}$/.test(f0), "firma");
// inviluppo su dati finti nel formato di esporta.py: estremi = { N|V|M: [[x, minimo], [x, massimo]] }
const asta = (nome: string, N: number[], V: number[], M: number[]) => ({ nome, estremi: { N: [[0, N[0]], [1, N[1]]], V: [[0, V[0]], [1, V[1]]], M: [[0, M[0]], [1, M[1]]] } });
const G13 = { G: 1.3, Q: 1.5 }, G13s = { G: 1.3, Q: 0 };
const inv = inviluppo([
  { telaio: "Telaio y = 0", combinazione: "SLU 1", coeff: G13, dati: { calcolato: true, aste: [asta("T1", [-2, 1], [-80, 75], [-90, 60]), asta("C1", [-300, -250], [-10, 12], [-20, 25])] } },
  { telaio: "Telaio y = 0", combinazione: "SLU 2", coeff: G13s, dati: { calcolato: true, aste: [asta("T1", [-1, 3], [-50, 40], [-55, 70]), asta("C1", [-200, -150], [-5, 6], [-30, 8])] } },
  { telaio: "Telaio x = 0", combinazione: "SLU 1", coeff: G13, dati: { calcolato: true, aste: [asta("C1", [-320, -260], [-3, 2], [-4, 5])] } },
], { pesi: { C1: { piede: 10, testa: 4 } } });
// T1: M+ = max(60, 70) = 70 (SLU 2); M− = max(90, 55) = 90 (SLU 1); V = max(80, 75, 50, 40) = 80; N compr. 2, traz. 3
ok(inv.T1.Mpos === 70 && inv.T1.da.Mpos.endsWith("SLU 2") && inv.T1.Mneg === 90 && inv.T1.VEd === 80 && inv.T1.NEd === 2 && inv.T1.Nt === 3, "inviluppo trave " + JSON.stringify(inv.T1));
// C1 in due telai. SLU 1: N al piede = −300 − 320 = −620, peso proprio 10 kN contato due volte → + 1,3·10 = −607 → NEd = 607.
// SLU 2 (solo nel telaio y = 0 in questi dati finti): 200. In testa −250 − 260 + 1,3·4 = −504,8 < 0: mai in trazione.
// Momenti per piano: y = 0 → max(20, 25, 30, 8) = 30; x = 0 → 5. Mneg = 30 (y = 0, SLU 2).
ok(circa(inv.C1.NEd, 607) && inv.C1.da.NEd === "Telaio y = 0 + Telaio x = 0 · SLU 1" && inv.C1.Nt === 0, "N del pilastro " + JSON.stringify(inv.C1));
ok(inv.C1.Mneg === 30 && inv.C1.piani["Telaio y = 0"].M === 30 && inv.C1.piani["Telaio x = 0"].M === 5 && inv.C1.telai.length === 2, "momenti del pilastro");
// Pesi dei pilastri dell'edificio tipo, 30×30: piano terra h = 3,2 m → 25·0,09·3,2 = 7,2 kN; sopra h = 3 m → 6,75 kN.
// Pilastro del piano terra: al piede 7,2 + 6,75 = 13,95, in testa 6,75. Pilastro di sopra: al piede 6,75, in testa 0.
const pp = pesiPilastri(p), c1 = p.pilastri.find((c) => c.piano === p.piani[1].id)!;
const c2 = p.pilastri.find((c) => c.piano === p.piani[2].id && c.filo === c1.filo)!;
ok(circa(pp[c1.id].piede, 13.95) && circa(pp[c1.id].testa, 6.75) && circa(pp[c2.id].piede, 6.75) && pp[c2.id].testa === 0, "pesi dei pilastri " + JSON.stringify(pp[c1.id]));
// Trazione con correzione in testa: N max −1 e +2 in due telai, peso sopra 5 kN, γG 1 → −1 + 2 + 5 = 6 kN di trazione
const nt = inviluppo([{ telaio: "A", combinazione: "SLU 3", coeff: { G: 1, Q: 1.5 }, dati: { calcolato: true, aste: [asta("C9", [-8, -1], [0, 0], [0, 0])] } },
  { telaio: "B", combinazione: "SLU 3", coeff: { G: 1, Q: 1.5 }, dati: { calcolato: true, aste: [asta("C9", [-3, 2], [0, 0], [0, 0])] } }], { pesi: { C9: { piede: 7, testa: 5 } } });
ok(circa(nt.C9.Nt, 6) && circa(nt.C9.NEd, 4), "trazione " + JSON.stringify(nt.C9));   // al piede: −8 − 3 + 7 = −4
sbaglia(() => inviluppo([{ telaio: "T", combinazione: "SLU 1", dati: { calcolato: false, aste: [] } }]), "non ha calcolato");
// Carico totale di un portale: 2 pilastri 30×30 alti 3 m e una trave 30×50 lunga 5 m, senza solai.
// G = 2·25·0,09·3 + 25·0,15·5 = 13,5 + 18,75 = 32,25 kN → 1,3·32,25 = 41,925 kN.
const port = nuovoProgetto(); aggiungiPiano(port, "P1", 3); aggiungiFilo(port, 0, 0); aggiungiFilo(port, 5, 0);
pilastro(port, port.fili[0].id, port.piani[1].id); pilastro(port, port.fili[1].id, port.piani[1].id);
trave(port, port.fili[0].id, port.fili[1].id, port.piani[1].id);
ok(circa(caricoTotale(port), 41.925) && circa(caricoTotale(port, { G: 1, Q: 0 }), 32.25), "carico totale " + caricoTotale(port));
// Controllo globale con dati finti: i due pilastri portano 20 e 21,925 kN al piede → torna; con 20 e 20 no.
const idc = port.pilastri.map((c) => c.id), finti = (n1: number, n2: number) => [{ telaio: "y = 0", combinazione: "SLU 1", coeff: port.combinazione, dati: { calcolato: true, aste: [asta(idc[0], [-n1, -n1 + 4], [0, 0], [0, 0]), asta(idc[1], [-n2, -n2 + 4], [0, 0], [0, 0])] } }];
ok(controlloPiedi(port, finti(20, 21.925), port.combinazione).ok && !controlloPiedi(port, finti(20, 20), port.combinazione).ok, "controllo globale");
console.log("progetto per piani: tutto a posto");
