// deno run strumenti/prova_esercizio.ts — stati limite di esercizio delle travi in c.a. (NTC 2018 §4.1.2.2).
// Soluzione nota: esempi 3.2 e 3.6 di E. Cosenza, G. Manfredi, M. Pecce, «Strutture in cemento armato. Basi della progettazione»,
// pagg. 75-76 e 95-97, ricalcolati a parte (i numeri qui sotto sono quelli del ricalcolo, non copiati dal libro).
import { verificaFrecce, LIMITI_FRECCE } from "../app/deformabilita.js";
import { aperturaFessure, combinazioniEsercizio, esercizioTrave, limiteFessure, sezioneFessurata } from "../app/esercizio_ca.js";
const ok = (v: unknown, m: string) => { if (!v) throw new Error(m); };
const vicino = (a: number, b: number, t: number, m: string) => ok(Math.abs(a - b) <= t, `${m}: ${a} invece di ${b}`);

// Sezione 1000 × 320, d = 290, d' = 30, As = As' = 2814 mm² (14 φ16), n = 15.
// Asse neutro: 500 x² + 15·2814·(x − 30) − 15·2814·(290 − x) = 0 → x² + 168,84 x − 27 014,4 = 0 → x = 100,353 mm
// (il libro arrotonda a 100). In = 1000·x³/3 + 42 210·(x − 30)² + 42 210·(290 − x)² = 2063,92·10⁶ mm⁴.
const sez = { b: 1000, h: 320, d: 290, dp: 30, As: 2814, Asp: 2814, n: 15 };
const s117 = sezioneFessurata({ ...sez, M: 117 });
vicino(s117.x, 100.3532, 1e-3, "asse neutro");
vicino(s117.In / 1e6, 2063.920, 1e-2, "inerzia fessurata");
// Esempio 3.2, quasi permanente M = 117 kNm: σc = 117·10⁶·100,353/2063,92·10⁶ = 5,689; σs = 15·M·189,647/In = 161,26; σs' = 59,82.
vicino(s117.sc, 5.6888, 1e-3, "σc con 117 kNm");
vicino(s117.ss, 161.261, 1e-2, "σs con 117 kNm");
vicino(s117.ssp, 59.823, 1e-2, "σs' con 117 kNm");

// Esempio 3.6, M = 180 kNm, C20/25: fctm = 0,3·20^(2/3) = 2,2104; Ecm = 22 000·2,8^0,3 = 29 962 (il libro: 29 936).
// σs = 15·180·10⁶·189,647/2063,92·10⁶ = 248,09. hc,eff = min(75; (320 − 100,353)/3 = 73,216; 160) = 73,216 → ρ = 0,038434.
// sr,max = 3,4·30 + 0,8·0,5·0,425·16/0,038434 = 172,77. Con kt = 0,4 (il libro scrive 0,6 nella formula, ma il suo risultato
// 0,00110 torna solo con 0,4: refuso): εsm − εcm = [248,09 − 0,4·2,2104/0,038434·(1 + 6,675·0,038434)]/200 000 = 0,0010959.
// wk = 172,77 × 0,0010959 = 0,18935 mm (il libro: 0,189).
const s180 = sezioneFessurata({ ...sez, M: 180 });
vicino(s180.ss, 248.094, 1e-2, "σs con 180 kNm");
const w = aperturaFessure({ b: 1000, h: 320, d: 290, c: 30, phi: 16, As: 2814, x: s180.x, ss: s180.ss, cls: "C20/25" });
vicino(w.rho, 0.0384344, 1e-6, "ρp,eff");
vicino(w.sr, 172.770, 1e-2, "sr,max");
vicino(w.de, 0.00109594, 1e-7, "εsm − εcm");
vicino(w.wk, 0.189345, 1e-4, "wk");
ok(w.passi.length === 4, "passi della fessura");
// Con σs piccola vale il minimo 0,6 σs/Es: σs = 50 → 0,6·50/200 000 = 0,00015.
vicino(aperturaFessure({ b: 1000, h: 320, d: 290, c: 30, phi: 16, As: 2814, x: s180.x, ss: 50, cls: "C20/25" }).de, 0.00015, 1e-9, "minimo di εsm − εcm");

// Coefficienti (Tab. 2.5.I) e limiti (Tab. 4.1.IV, armature poco sensibili).
const cA = combinazioniEsercizio("A");
ok(cA.rara.Q === 1 && cA.frequente.Q === 0.5 && cA.quasiPermanente.Q === 0.3, "ψ della categoria A");
ok(combinazioniEsercizio("E").quasiPermanente.Q === 0.8, "ψ2 della categoria E");
ok(limiteFessure("ordinarie", "frequente") === 0.4 && limiteFessure("ordinarie", "quasiPermanente") === 0.3, "limiti ordinarie");
ok(limiteFessure("aggressive", "frequente") === 0.3 && limiteFessure("aggressive", "quasiPermanente") === 0.2, "limiti aggressive");
ok(limiteFessure("molto aggressive", "quasiPermanente") === 0.2, "limiti molto aggressive");
let errore = false; try { limiteFessure("lunari", "frequente"); } catch { errore = true; } ok(errore, "ambiente sconosciuto");

// Verifica completa con i carichi dell'esempio (G 20, Q 20 kN/m, L = 6 m, categoria A):
// rara 40·36/8 = 180; frequente (20 + 0,5·20)·4,5 = 135; quasi permanente (20 + 0,3·20)·4,5 = 117 kNm.
// σc rara = 180·10⁶·100,353/2063,92·10⁶ = 8,752 ≤ 0,6·20 = 12; σs = 248,09 ≤ 360; σc q.p. = 5,689 ≤ 9.
// Mcr = 2,2104·1000·320²/6 = 37,72 kNm, minore dei momenti: si fessura. Fessure q.p. con σs = 161,26:
// εsm − εcm = [161,26 − 0,4·2,2104/0,038434·1,2566]/200 000 = 0,00066179 (≥ 0,6·161,26/200 000 = 0,00048378), wk = 0,11434.
const v = esercizioTrave({ ...sez, phi: 16, c: 30, cls: "C20/25", momenti: { rara: 180, frequente: 135, quasiPermanente: 117 } });
vicino(v.Mcr, 37.724, 1e-2, "Mcr");
vicino(v.tensioni.rara.sc, 8.7521, 1e-3, "σc rara");
vicino(v.fessure.quasiPermanente.wk, 0.11434, 2e-4, "wk quasi permanente");
ok(v.fessure.quasiPermanente.wlim === 0.3 && v.fessure.frequente.wlim === 0.4, "limiti presi dalla tabella");
// Sfruttamento massimo: σs rara 248,09/360 = 0,6891; σc rara 8,752/12 = 0,7293; σc q.p. 5,689/9 = 0,632; fessure < 0,5 → 0,7293.
vicino(v.sfruttamento, 0.72934, 1e-3, "sfruttamento");
ok(v.passi.some((p) => p.fonte.includes("[4.1.15]")) && v.passi.some((p) => p.fonte.includes("Tab. 4.1.IV")), "fonti nei passi");
// Momento sotto Mcr: niente fessure.
ok(esercizioTrave({ ...sez, phi: 16, c: 30, cls: "C20/25", momenti: { rara: 30, frequente: 30, quasiPermanente: 30 } }).fessure.frequente.wk === 0, "non fessurata");
// Interasse: limite 5·(30 + 8) = 190 mm. 200 → avviso; 150 → nessuno.
ok(aperturaFessure({ b: 1000, h: 320, d: 290, c: 30, phi: 16, As: 2814, x: s180.x, ss: s180.ss, cls: "C20/25", interasse: 200 }).fuori, "interasse troppo grande");
ok(esercizioTrave({ ...sez, phi: 16, c: 30, cls: "C20/25", interasse: 150, momenti: { rara: 180, frequente: 135, quasiPermanente: 117 } }).avvisi.length === 0, "interasse corretto");
ok(esercizioTrave({ ...sez, phi: 16, c: 30, cls: "C20/25", interasse: 200, momenti: { rara: 180, frequente: 135, quasiPermanente: 117 } }).avvisi.length === 1, "un solo avviso");
// Frecce, Tab. 4.2.XII. Solaio in generale, L = 5 m: δmax ≤ 5000/250 = 20 mm, δ2 ≤ 5000/300 = 16,667 mm.
// δ1 = 8, δ2 = 10: δmax = 18 → 18/20 = 0,9; 10/16,667 = 0,6 → sfruttamento 0,9. Con monta 6 mm: δmax = 12 → max(0,6; 0,6).
const fs = verificaFrecce({ d1: 8, d2: 10, L: 5 });
vicino(fs.limMax, 20, 1e-9, "L/250"); vicino(fs.lim2!, 16.6667, 1e-3, "L/300"); vicino(fs.sfruttamento, 0.9, 1e-9, "frecce");
vicino(verificaFrecce({ d1: 8, d2: 10, L: 5, monta: 6 }).sfruttamento, 0.6, 1e-9, "monta");
// Mensola di 2 m: L = 4 m → 16 mm. Tramezzi: δ2 ≤ L/350. Aspetto: nessun limite su δ2.
vicino(verificaFrecce({ d1: 8, d2: 0, L: 2, mensola: true }).limMax, 16, 1e-9, "mensola");
vicino(verificaFrecce({ d1: 0, d2: 10, L: 7, tipo: "fragile" }).lim2!, 20, 1e-9, "tramezzi");
ok(verificaFrecce({ d1: 1, d2: 1, L: 5, tipo: "aspetto" }).lim2 === null && Object.keys(LIMITI_FRECCE).length === 6, "righe della tabella");
console.log("esercizio: tutto a posto");
