// deno run strumenti/prova_progetto.ts — progetto per piani e modello generato
import { caricoTotale, coefficientiEsercizio, esercizioDi, coefficientiInviluppo, controlloPiedi, calcoliTelai, firmaCalcoli, inviluppo, leggiInviluppo, pesiPilastri, sezioneElemento, periodoRiferimento, aggiungiPiano, copiaPiano, edificioTipo, modelloCalcolo, nuovoProgetto, pilastro, ripartizione, scriptTelaio, solaio, telai, trave, aggiungiFilo } from "../app/progetto.js";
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

// --- inviluppo per sovrapposizione: script, firma, combinazione delle sezioni, controllo globale ---
// NTC 2018 Tab. 2.6.I colonna A1: G sfavorevole 1,3, favorevole 1,0; Q sfavorevole 1,5, favorevole 0.
const ci = coefficientiInviluppo(p);
ok(ci.G[0] === 1.3 && ci.G[1] === 1 && ci.Q === 1.5, "coefficienti");
const calc = calcoliTelai(p), sc = calc[0].script;
ok(calc.length === 5 && sc.includes('caso="Q_T') && !sc.includes('caso="Q")') && sc.includes('casi = ["G","Q_T') && sc.includes('print("INVILUPPO "'), "script dell'inviluppo\n" + sc.slice(-900));
ok(/r = m\.calcola\(\{"G": 1\.3, "Q_T\d+": 1\.5/.test(sc) && sc.includes("for k in range(51)"), "combinazione per il disegno\n" + sc.slice(-200));
ok(s.includes('r = m.calcola({"G": 1.3, "Q": 1.5})') && s.includes('caso="Q")'), "lo script per la pagina Calcolo resta con un solo caso Q");
// la firma cambia con i carichi e con i coefficienti, non con le sollecitazioni scritte a mano
const f0 = firmaCalcoli(p), pq = structuredClone(p); pq.solai[0].q = 3;
const ps = structuredClone(p); ps.travi[0].soll = { MEd: 10 };
const pc = structuredClone(p); pc.combinazione.G = 1.35;
ok(f0 !== firmaCalcoli(pq) && f0 !== firmaCalcoli(pc) && f0 === firmaCalcoli(ps) && /^[0-9a-f]{8}$/.test(f0), "firma");
ok(leggiInviluppo('prova\nINVILUPPO {"casi": {"G": {}}}\n').casi.G !== undefined, "lettura della riga dell'inviluppo");
sbaglia(() => leggiInviluppo("niente"), "non ha restituito");
// Dati finti, 3 sezioni della trave T1 (x = 0; 2,5; 5 m) e 2 del pilastro C1 (piede, testa); punti [x, N, V, M].
const pts = (xs: number[], N: number[], V: number[], M: number[]) => xs.map((x, i) => [x, N[i], V[i], M[i]]);
const X = [0, 2.5, 5], zero = [0, 0, 0];
const A = { telaio: "A", valori: { casi: {
  G: { T1: pts(X, zero, [50, 0, -50], [-40, 30, -40]), C1: pts([0, 3], [-100, -90], [0, 0], [5, -5]) },
  Q_T1: { T1: pts(X, zero, [12, 0, -12], [-10, 12, -10]), C1: pts([0, 3], [-20, -20], [0, 0], [0, 0]) },
  Q_T2: { T1: pts(X, zero, [-1, -1, -1], [3, -2, -6]), C1: pts([0, 3], [2, 2], [0, 0], [0, 0]) } } } };
const B = { telaio: "B", valori: { casi: { G: { C1: pts([0, 3], [-80, -72], [0, 0], [0, 0]) }, Q_T3: { C1: pts([0, 3], [-15, -15], [0, 0], [0, 0]) } } } };
const inv = inviluppo([A, B], { coeff: ci, pesi: { C1: { piede: 10, testa: 3 } } });
// Mpos: x = 2,5, 1,3·30 + 1,5·12 = 57 (T2 darebbe −2: scaricata). Mneg_i: x = 0, 1,3·40 + 1,5·10 = 67 (T2 darebbe +3: scaricata).
// Mneg_j: x = 5, 1,3·40 + 1,5·(10 + 6) = 76, con T1 e T2 caricate. VEd: x = 5, 1,3·50 + 1,5·(12 + 1) = 84,5.
const t = inv.T1;
ok(circa(t.Mpos, 57) && t.x.Mpos === 2.5 && t.da.Mpos.endsWith("γG = 1,3, variabili su T1"), "M+ " + JSON.stringify(t));
ok(circa(t.Mneg_i, 67) && t.da.Mneg_i.endsWith("variabili su T1") && circa(t.Mneg_j, 76) && t.da.Mneg_j.endsWith("variabili su T1, T2") && circa(t.Mneg, 76), "M− " + JSON.stringify(t.da));
ok(circa(t.VEd, 84.5) && t.x.VEd === 5, "taglio " + t.VEd);
// Esercizio, categoria A (Tab. 2.5.I: ψ1 = 0,5, ψ2 = 0,3), G con coefficiente 1. Rara Mpos = 30 + 12 = 42; quasi permanente
// Mpos = 30 + 0,3·12 = 33,6 e Mneg_j = 40 + 0,3·(10 + 6) = 44,8; frequente Mneg_i = 40 + 0,5·10 = 45.
const ce = coefficientiEsercizio(p);
ok(ce.rara.Q === 1 && ce.frequente.Q === 0.5 && ce.quasiPermanente.Q === 0.3 && ce.rara.G.length === 1 && ce.rara.G[0] === 1, "coefficienti di esercizio");
const rara = inviluppo([A, B], { coeff: ce.rara }).T1, qp = inviluppo([A, B], { coeff: ce.quasiPermanente }).T1, fr = inviluppo([A, B], { coeff: ce.frequente }).T1;
ok(circa(rara.Mpos, 42) && circa(qp.Mpos, 33.6) && circa(qp.Mneg_j, 44.8) && circa(fr.Mneg_i, 45), "inviluppi di esercizio");
// Frecce: trave T8 con abbassamenti [x, N, V, M, w] in m. G: w = −1, −11, −3 mm; la corda a metà è −2, quindi δ1 = 9 mm.
// Q_T8 abbassa di 4 mm a metà, Q_T9 alza di 1 mm e si scarta: δ2 = 4, δtot = 13 mm a x = 2,5 con il variabile su T8.
const pw = (w: number[]) => X.map((x, i) => [x, 0, 0, 0, w[i]]);
const frc = inviluppo([{ telaio: "F", valori: { casi: { G: { T8: pw([-0.001, -0.011, -0.003]) }, Q_T8: { T8: pw([0, -0.004, 0]) }, Q_T9: { T8: pw([0, 0.001, 0]) } } } }], { coeff: ci }).T8.freccia;
ok(circa(frc.d1, 9) && circa(frc.d2, 4) && circa(frc.tot, 13) && frc.x === 2.5 && frc.L === 5 && frc.su.join() === "T8", "frecce " + JSON.stringify(frc));
ok(inv.T1.freccia === undefined, "senza abbassamenti niente frecce");
const pe = structuredClone(p); pe.esercizio = { categoria: "E", ambiente: "ordinarie" };
ok(firmaCalcoli(pe) !== firmaCalcoli(p) && esercizioDi({}).categoria === "A" && coefficientiEsercizio(pe).quasiPermanente.Q === 0.8, "categoria nella firma");
// C1 in due telai. γG = 1,3: A 1,3·100 + 1,5·20 = 160 (T2 tira: scaricata); B 1,3·80 + 1,5·15 = 126,5; somma 286,5 − 1,3·10 = 273,5.
// γG = 1,0: 130 + 102,5 − 10 = 222,5. In testa: 1,0·(−90) + 1,5·2 − 72 + 3 = −156 < 0: mai in trazione.
ok(circa(inv.C1.NEd, 273.5) && inv.C1.da.NEd === "A + B: γG = 1,3, variabili su T1, T3" && inv.C1.Nt === 0, "N del pilastro " + JSON.stringify(inv.C1));
// Compressione minima: γG = 1,0 e carico solo su T2 (che tira): A −(−100 + 1,5·2) = 97; B 80 → 177 − 1,0·10 = 167.
// Con γG = 1,3: 130 − 3 + 104 − 13 = 218 > 167. Nmin = 167.
ok(circa(inv.C1.Nmin, 167) && inv.C1.da.Nmin === "A + B: γG = 1, variabili su T2", "N minimo " + inv.C1.Nmin + " " + inv.C1.da.Nmin);
ok(circa(inv.C1.piani.A.M, 6.5) && inv.C1.piani.B.M === 0 && inv.C1.telai.join() === "A,B", "momenti del pilastro per piano");
// Pesi dei pilastri dell'edificio tipo, 30×30: piano terra h = 3,2 m → 25·0,09·3,2 = 7,2 kN; sopra h = 3 m → 6,75 kN.
// Pilastro del piano terra: al piede 7,2 + 6,75 = 13,95, in testa 6,75. Pilastro di sopra: al piede 6,75, in testa 0.
const pp = pesiPilastri(p), c1 = p.pilastri.find((c) => c.piano === p.piani[1].id)!;
const c2 = p.pilastri.find((c) => c.piano === p.piani[2].id && c.filo === c1.filo)!;
ok(circa(pp[c1.id].piede, 13.95) && circa(pp[c1.id].testa, 6.75) && circa(pp[c2.id].piede, 6.75) && pp[c2.id].testa === 0, "pesi dei pilastri " + JSON.stringify(pp[c1.id]));
// Portale: 2 pilastri 30×30 alti 3 m e una trave 30×50 lunga 5 m, senza solai.
// G = 2·25·0,09·3 + 25·0,15·5 = 13,5 + 18,75 = 32,25 kN → 1,3·32,25 = 41,925 kN; Q = 0.
const port = nuovoProgetto(); aggiungiPiano(port, "P1", 3); aggiungiFilo(port, 0, 0); aggiungiFilo(port, 5, 0);
pilastro(port, port.fili[0].id, port.piani[1].id); pilastro(port, port.fili[1].id, port.piani[1].id);
trave(port, port.fili[0].id, port.fili[1].id, port.piani[1].id);
ok(circa(caricoTotale(port), 41.925) && circa(caricoTotale(port, { G: 1, Q: 0 }), 32.25), "carico totale " + caricoTotale(port));
// Controllo globale con dati finti (caso G da solo): 16 + 16,25 = 32,25 al piede → torna; 16 + 16 no.
const idc = port.pilastri.map((c) => c.id);
const finti = (n1: number, n2: number) => [{ telaio: "y = 0", valori: { casi: { G: { [idc[0]]: pts([0, 3], [-n1, -n1 + 6.75], [0, 0], [0, 0]), [idc[1]]: pts([0, 3], [-n2, -n2 + 6.75], [0, 0], [0, 0]) } } } }];
ok(controlloPiedi(port, finti(16, 16.25)).ok && !controlloPiedi(port, finti(16, 16)).ok, "controllo globale");
// Lo stesso portale visto da due telai (come un pilastro d'angolo, in x e in y): il peso proprio 6,75 kN di ogni pilastro
// compare in entrambi. Telaio 1: 16 + 16,25; telaio 2 (solo pesi propri): 6,75 + 6,75. Somma 45,75 − 2·6,75 = 32,25 → torna.
const doppio = [...finti(16, 16.25), { telaio: "x", valori: { casi: { G: { [idc[0]]: pts([0, 3], [-6.75, 0], [0, 0], [0, 0]), [idc[1]]: pts([0, 3], [-6.75, 0], [0, 0], [0, 0]) } } } }];
ok(controlloPiedi(port, doppio).ok && circa(controlloPiedi(port, doppio).somma.G, 32.25), "controllo globale con due telai " + JSON.stringify(controlloPiedi(port, doppio).somma));
// Vertice della parabola, caso G da solo con tre sezioni x = 0; 1,5; 3 m e M = 0; 33,75; 30 kNm.
// La parabola per i tre punti è M = 35x − 8,3333x² (da 2,25α + 1,5β = 33,75 e 9α + 3β = 30): vertice x = 35/16,667 = 2,1 m,
// M = 35·2,1 − 8,3333·4,41 = 36,75 kNm (il punto più alto della griglia dà solo 33,75). Con γG = 1,3: 47,775 kNm.
const par = inviluppo([{ telaio: "P", valori: { casi: { G: { T7: pts([0, 1.5, 3], [0, 0, 0], [0, 0, 0], [0, 33.75, 30]) } } } }], { coeff: ci });
ok(circa(par.T7.Mpos, 47.775) && circa(par.T7.x.Mpos, 2.1) && par.T7.da.Mpos === "P, x = 2,10 m: γG = 1,3, variabili assenti", "vertice " + JSON.stringify(par.T7));
console.log("progetto per piani: tutto a posto");
