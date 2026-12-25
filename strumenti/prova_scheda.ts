// deno run strumenti/prova_scheda.ts — scheda di verifica: pagine delle fonti, giudizio d'insieme, HTML con ogni passo.
// Pagine lette a mano: Gazzetta (S.O. n. 8, 20/02/2018) pag. 99 taglio [4.2.15]-[4.2.26]; pag. 109 Tab. 4.2.XVI;
// Cosenza-Manfredi-Pecce pag. 70 (3.18)-(3.19), pag. 108 (3.81)-(3.82), pag. 110 (3.89), pag. 111 (3.91), pag. 292 (8.41b).
import { pagineFonte, riferimenti, testoPagine } from "../app/pagine.js";
import { riepilogo, schedaHtml, soddisfatta } from "../app/scheda.js";
import { traveCA } from "../app/verifiche_ca.js";
import { pilastroCA } from "../app/verifiche_pilastri.js";
import { astaAcciaio } from "../app/verifiche_acciaio.js";
import { astaTubo } from "../app/tubi_acciaio.js";
import { astaRettangolare } from "../app/tubi_rettangolari.js";
import { astaUPN } from "../app/upn_acciaio.js";
import { astaAngolare } from "../app/angolari_acciaio.js";
import { esercizioTrave } from "../app/esercizio_ca.js";
import { frecciaCA } from "../app/freccia_ca.js";
import { verificaFrecce, verificaLaterale } from "../app/deformabilita.js";
import { combinazioniProgetto, edificioTipo, neveProgetto, nuovoProgetto, ventoProgetto } from "../app/progetto.js";
// deno-lint-ignore no-explicit-any
type Dati = any;
const uguale = (a: unknown, b: unknown, m: string) => { if (JSON.stringify(a) !== JSON.stringify(b)) throw new Error(`${m}: ${JSON.stringify(a)} invece di ${JSON.stringify(b)}`); };
const ok = (v: unknown, m: string) => { if (!v) throw new Error(m); };

// --- riferimenti: intervalli di formule, tabelle in elenco e a intervallo
uguale(riferimenti("NTC 2018 [4.2.48]-[4.2.51], Tab. 4.2.IX(b)"), ["[4.2.48]", "[4.2.49]", "[4.2.50]", "[4.2.51]", "Tab. 4.2.IX"], "intervallo");
uguale(riferimenti("Tab. 4.2.IV, 4.2.V e Tab. 11.2.VI-VII, Tab. 11.2.Va-Vb"), ["Tab. 4.2.IV", "Tab. 4.2.V", "Tab. 11.2.VI", "Tab. 11.2.VII", "Tab. 11.2.Va", "Tab. 11.2.Vb"], "tabelle");
// --- pagine
uguale(pagineFonte("NTC 2018 [4.2.17], [4.2.22]").norma, [99], "taglio");
uguale(pagineFonte("NTC 2018 Tab. 4.2.XVI").norma, [109], "bulloni");
uguale(pagineFonte("Cosenza, Manfredi, Pecce, (3.81)-(3.82)").citate, [{ libro: "Cosenza, Manfredi, Pecce", pagine: [108] }], "freccia");
uguale(pagineFonte("Cosenza, Manfredi, Pecce, (8.41b)").citate[0].pagine, [292], "secondo ordine");
uguale(pagineFonte("NTC 2018 Tab. 11.2.VI-VII; Cosenza, Manfredi, Pecce, (3.91)"), { norma: [314], citate: [{ libro: "Cosenza, Manfredi, Pecce", pagine: [111] }], argomenti: [], mancanti: [] }, "norma e libro");
uguale(testoPagine("NTC 2018 [4.2.16]"), "G.U. pag. 99 · vedi Bernuzzi, §8.3, pag. 220", "argomento nel manuale");
uguale(testoPagine("Bernuzzi, pagg. 312-313"), "Bernuzzi, pagg. 312, 313", "pagine scritte nella fonte");
// il numero di un Eurocodice non diventa una pagina delle NTC; un riferimento sconosciuto si dichiara, non si inventa
uguale(pagineFonte("NTC 2018 [4.1.14]; EN 1992-1-1 [7.8]").norma, [77], "Eurocodice escluso");
uguale(testoPagine("EN 1992-1-1 §7.3.4(1)"), "", "solo Eurocodice"); uguale(testoPagine(undefined), "", "senza fonte");
uguale(pagineFonte("NTC 2018 [4.2.999]").mancanti, ["[4.2.999]"], "formula inesistente");

// --- ogni articolo citato dai moduli di verifica ha la sua pagina
const p: Dati = edificioTipo(nuovoProgetto({ titolo: "Prova" })); p.clima = { neve: { zona: "II", quota: 100 }, vento: { zona: 3, categoria: "III" } };
const prove: Record<string, () => Dati> = {
  traveCA: () => traveCA({ b: 300, h: 500, MEd: 180, VEd: 150, cls: "C25/30", acc: "B450C" }),
  pilastroCA: () => pilastroCA({ bx: 300, by: 300, NEd: 800, Nmin: 500, Mx: 40, My: 20, Vx: 30, Vy: 20, L0x: 5, altezza: 5, cls: "C25/30", acc: "B450C" }),
  esercizio: () => esercizioTrave({ b: 300, h: 500, d: 452, dp: 48, As: 1257, Asp: 402, phi: 20, c: 38, interasse: 68, momenti: { rara: 120, frequente: 100, quasiPermanente: 90 }, cls: "C25/30", acc: "B450C", ambiente: "ordinarie" }),
  freccia: () => frecciaCA({ b: 300, h: 500, d: 452, dp: 48, As: 1257, Asp: 402, L: 6, fel: 5, M: 90, Mrara: 120, cls: "C25/30", acc: "B450C" }),
  acciaio: () => astaAcciaio({ profilo: "IPE 300", acciaio: "S275", NEd: 100, MEd: 60, Mz: 3, VEd: 50, L0: 4, Llt: 4, Tt: 0.3, schemaT: "appoggi-uniforme", Lt: 4 }),
  classe4: () => astaAcciaio({ profilo: "IS 1000x300x6x12", acciaio: "S355", NEd: 200, MEd: 400, VEd: 300, L0: 4, Llt: 4 }),
  tubo: () => astaTubo({ profilo: "CHS 168.3x6", acciaio: "S275", NEd: 100, MEd: 10, VEd: 10, L0: 4, Tt: 1 }),
  rettangolare: () => astaRettangolare({ profilo: "RHS 200x100x6", acciaio: "S275", NEd: 100, MEd: 20, VEd: 20, L0: 4, Llt: 4, Tt: 1 }),
  upn: () => astaUPN({ profilo: "UPN 200", acciaio: "S275", NEd: 100, MEd: 20, VEd: 20, L0: 3, Llt: 3 }),
  angolare: () => astaAngolare({ profilo: "L 100x10", acciaio: "S275", NEd: 50, MEd: 3, L0: 2, Llt: 2 }),
  frecce: () => verificaFrecce({ d1: 5, d2: 5, L: 6 }), laterali: () => verificaLaterale({ d: 4, h: 3, D: 9, H: 6 }),
  neve: () => neveProgetto(p), vento: () => ventoProgetto(p).x,
  combinazioni: () => ({ passi: combinazioniProgetto(p).map((c: Dati) => ({ cosa: c.nome, formula: c.testo, fonte: c.rif })) }),
};
const passiDi = (x: Dati, a: Dati[] = [], visti = new Set()): Dati[] => { if (x && typeof x === "object" && !visti.has(x)) { visti.add(x); if (typeof x.cosa === "string" && "formula" in x) a.push(x); for (const y of Object.values(x)) passiDi(y, a, visti); } return a; };
let contati = 0; const mancanti = new Set<string>(), senza = new Set<string>();
for (const [nome, f] of Object.entries(prove)) {
  let r; try { r = f(); } catch (e) { throw new Error(`${nome}: ${(e as Error).message}`); }
  const passi = passiDi(r); ok(passi.length, `${nome}: nessun passo`);
  for (const q of passi) { contati++; for (const m of pagineFonte(q.fonte).mancanti) mancanti.add(`${nome}: ${m}`); if (q.fonte?.includes("NTC") && !testoPagine(q.fonte)) senza.add(`${nome}: ${q.fonte}`); }
}
uguale([...mancanti], [], "articoli senza pagina"); uguale([...senza], [], "fonti di norma senza pagina");

// --- giudizio d'insieme: una voce senza verifica non vale come riuscita; NaN e infinito non passano
const V = (nome: string, sfruttamento: number, altro = {}) => ({ nome, gruppo: "Travi", sezione: "30×50", riassunto: "4 φ16", sfruttamento, gruppi: [], avvisi: [], ...altro });
ok(soddisfatta(1) && !soddisfatta(1.0001) && !soddisfatta(NaN) && !soddisfatta(Infinity), "soglia");
uguale(riepilogo([V("T1", 0.5), V("T2", 0.9)]).stato, "ok", "tutte"); uguale(riepilogo([V("T1", 0.5), V("T2", 0.9)]).peggiore!.nome, "T2", "peggiore");
const inc = riepilogo([V("T1", 0.5), { nome: "P1", gruppo: "Pilastri", errore: "manca" }]); uguale([inc.stato, inc.senza], ["incompleta", ["P1"]], "incompleta");
uguale(riepilogo([V("T1", 0.5), V("T2", NaN)]).ko, ["T2"], "NaN non verificato"); uguale(riepilogo([V("T1", 0.5), V("T2", NaN)]).peggiore!.nome, "T2", "NaN è il peggiore");
uguale(riepilogo([]).stato, "incompleta", "vuota");

// --- HTML: ogni passo compare una volta con formula, articolo e pagina; il testo è protetto
const trave: Dati = traveCA({ b: 300, h: 500, MEd: 180, VEd: 150, cls: "C25/30", acc: "B450C" }), gruppi = [["Verifica a flessione", trave.flessione.passi], ["Taglio", trave.senzaStaffe.passi]];
const html = schedaHtml({ titolo: "Casa <b>", data: "1/1/2027", dati: [["Norma", "NTC 2018"]], avvisi: [], voci: [V("T1", trave.sfruttamento, { gruppi }), { nome: "T9", gruppo: "Travi", errore: "mancano le sollecitazioni" }], allegati: [], limiti: ["Sisma"] });
uguale(html.split("<tr><td>").length - 1, 2 + trave.flessione.passi.length + trave.senzaStaffe.passi.length, "righe della scheda");
ok(html.includes("Casa &lt;b&gt;") && !html.includes("Casa <b>"), "testo protetto");
ok(html.includes("da verificare") && html.includes("mancano le sollecitazioni"), "voce non verificata dichiarata");
ok(html.includes("G.U. pag. 79"), "pagina del taglio senza staffe [4.1.23]");
console.log(`Scheda di verifica: prove superate (${contati} passi con le loro fonti).`);
