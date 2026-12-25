// Prove dei tubi tondi in acciaio (app/tubi_acciaio.js). Ogni valore atteso è un conto a mano indipendente dal modulo.
import { nomeTubo, proprietaTubo, classificaTubo, momentoPlasticoRidotto, astaTubo } from "../app/tubi_acciaio.js";
import { datiProfilo } from "../app/progetto.js";

const ok = (v: unknown, m: string) => { if (!v) throw new Error(m); };
const rel = (a: number, b: number, tol = 1e-4) => Math.abs(a / b - 1) <= tol;

// Nomi
ok(nomeTubo("CHS 168,3x8")?.D === 168.3 && nomeTubo("tubo 168.3 x 8")?.t === 8 && nomeTubo("Ø60,3x4")?.nome === "CHS 60,3x4", "nomi dei tubi");
ok(nomeTubo("IPE 300") === null && nomeTubo("CHS 10x5") === null, "nomi non validi");

// Conto a mano, CHS 168,3x8 S275 (d = 152,3 mm):
// A = π/4 (168,3² − 152,3²) = 4028,78 mm²; I = π/64 (168,3⁴ − 152,3⁴) = 12 972 712 mm⁴; Wel = 2I/D = 154 162 mm³;
// Wpl = (168,3³ − 152,3³)/6 = 205 739 mm³. Npl,Rd = 4028,78 × 275/1,05 = 1055,16 kN; Mc,Rd = 205 739 × 275/1,05 = 53,884 kNm;
// Av = 2A/π [4.2.23] = 2564,8 mm²; Vc,Rd = Av × 275/(√3 × 1,05) = 387,83 kN.
const p = proprietaTubo(168.3, 8);
ok(rel(p.A, 4028.78) && rel(p.I, 12972712) && rel(p.Wel, 154162) && rel(p.Wpl, 205739), "proprietà della corona");
// Classe (Tab. 4.2.V): S275 ε² = 0,85455; d/t = 21,04 ≤ 50ε² = 42,7 → classe 1.
// CHS 219,1x4 S355: d/t = 54,78; ε² = 0,66197 → 50ε² = 33,1, 70ε² = 46,3, 90ε² = 59,6 → classe 3. CHS 323,9x5 S355: 64,78 → classe 4.
ok(classificaTubo(168.3, 8, "S275").classe === 1 && classificaTubo(219.1, 4, "S355").classe === 3 && classificaTubo(323.9, 5, "S355").classe === 4, "classi");

// Momento plastico ridotto: con N = 0 è Wpl fyd; confronto con un'integrazione a strisce indipendente (40 000 strisce).
const fyd = 275 / 1.05;
ok(rel(momentoPlasticoRidotto(168.3, 8, fyd, 0), 205739.387 * fyd, 1e-6), "MN con N = 0");
const strisce = (D: number, t: number, N: number) => {
  const R = D / 2, r = R - t, n = 40000, h = D / n, w = (y: number) => 2 * (Math.sqrt(Math.max(0, R * R - y * y)) - Math.sqrt(Math.max(0, r * r - y * y)));
  const ys = Array.from({ length: n }, (_, k) => -R + (k + 0.5) * h);
  let lo = -R, hi = R;   // asse neutro: sopra trazione, sotto compressione
  for (let it = 0; it < 100; it++) { const e = (lo + hi) / 2; const Nc = ys.reduce((s, y) => s + (y < e ? 1 : -1) * w(y) * h, 0) * fyd; if (Nc < N) lo = e; else hi = e; }
  const e = (lo + hi) / 2;
  return ys.reduce((s, y) => s + (y < e ? 1 : -1) * w(y) * h * -y, 0) * fyd;
};
for (const N of [300e3, 600e3, 900e3]) ok(rel(momentoPlasticoRidotto(168.3, 8, fyd, N), strisce(168.3, 8, N), 2e-3), "MN con N = " + N);
// Anello sottile: M/Mpl → cos(nπ/2).
{
  const D = 1000, t = 1, Npl = proprietaTubo(D, t).A * fyd, Mp = proprietaTubo(D, t).Wpl * fyd;
  ok(Math.abs(momentoPlasticoRidotto(D, t, fyd, 0.5 * Npl) / Mp - Math.cos(Math.PI / 4)) < 2e-3, "anello sottile");
}

// Instabilità: L0 = 4 m. Ncr = π² × 210 000 × 12 972 712 / 4000² = 1680,47 kN; λ̄ = √(4028,78 × 275 / 1 680 466) = 0,81197;
// curva a: Φ = 0,5 [1 + 0,21 (0,81197 − 0,2) + 0,81197²] = 0,89389; χ = 0,78879; Nb,Rd = 0,78879 × 1055,16 = 832,30 kN.
// Presso-flessione NEd = 500 kN, MEd = 20 kNm: 500/832,30 = 0,60074; 20/(53,884 × (1 − 500/1680,47)) = 0,52838; totale 1,1291.
{
  const r = astaTubo({ profilo: "CHS 168,3x8", acciaio: "S275", NEd: 500, MEd: 20, L0: 4 });
  ok(r.sezione.classe === 1 && rel(r.sezione.Npl, 1055.16, 1e-5) && rel(r.sezione.Mc, 53.884, 1e-4), "resistenze");
  ok(rel(r.instabilita!.Ncr, 1680.47, 1e-5) && rel(r.instabilita!.chi, 0.78879, 1e-4) && rel(r.instabilita!.Nb, 832.30, 1e-5), "instabilità");
  ok(rel(r.pressoInflessione!.sfruttamento, 1.1291, 1e-4) && r.sfruttamento === r.pressoInflessione!.sfruttamento, "presso-flessione");
}
// Taglio e torsione: VEd = 100 kN, Tt = 2 kNm. τt = 2·10⁶ × 84,15 / (2 × 12 972 712) = 6,4867 N/mm²;
// fyk/(√3 γM0) = 151,21; Vc,Rd,red = 387,83 × (1 − 6,4867/151,21) = 371,19 kN [4.2.25]; 100/371,19 = 0,26941.
{
  const r = astaTubo({ profilo: "CHS 168,3x8", acciaio: "S275", VEd: 100, Tt: 2 });
  ok(rel(r.sezione.Vc, 387.83, 1e-4) && rel(r.sezione.tauT, 6.4867, 1e-4) && rel(r.sezione.Vred, 371.19, 1e-4), "torsione");
  ok(rel(r.sezione.sfruttamento, 100 / 371.19, 1e-4), "sfruttamento a taglio");
}
// Momento risultante: My = 30, Mz = 40 → M = 50 kNm; 50/53,884 = 0,92792.
ok(rel(astaTubo({ profilo: "CHS 168,3x8", MEd: 30, Mz: 40 }).sfruttamento, 50 / 53.884, 1e-4), "momento risultante");
// Taglio forte: VEd = 300 kN > 0,5 Vc,Rd → ρ = (600/387,83 − 1)² = 0,29931; MRd = (1 − ρ) × 53,884 = 37,756 kNm; 20/37,756 = 0,52972.
{
  const r = astaTubo({ profilo: "CHS 168,3x8", MEd: 20, VEd: 300 });
  ok(rel(r.sezione.rho, 0.29931, 1e-4) && rel(r.sezione.sfruttamento, Math.max(300 / 387.83, 20 / 37.756), 1e-4), "flessione e taglio");
}
// Classe 3: CHS 219,1x4 S355, NEd = 200 kN, MEd = 30 kNm. A = π/4 (219,1² − 211,1²) = 2703,03 mm²; Wel = π (219,1⁴ − 211,1⁴)/(32 × 219,1) = 142 751 mm³;
// MRd = (355/1,05 − 200 000/2703,03) × 142 751 = 37,701 kNm; 30/37,701 = 0,79574.
{
  const r = astaTubo({ profilo: "CHS 219,1x4", acciaio: "S355", NEd: 200, MEd: 30 });
  const pp = proprietaTubo(219.1, 4);
  ok(rel(pp.A, 2703.03, 1e-5) && rel(pp.Wel, 142751, 1e-5), "proprietà classe 3 " + pp.Wel);
  ok(r.sezione.classe === 3 && rel(r.sfruttamento, 30 / ((355 / 1.05 - 200000 / pp.A) * pp.Wel / 1e6), 1e-9), "classe 3 elastica");
}
// Classe 4: errore chiaro.
{ let m = ""; try { astaTubo({ profilo: "CHS 323,9x5", acciaio: "S355", NEd: 100 }); } catch (e) { m = (e as Error).message; } ok(m.includes("classe 4"), "classe 4"); }
// Svergolamento, L = 10 m, CHS 168,3x8 S275: Mcr = (π/10 000) √(210 000 × I × 80 769 × 2I) = π I √(2 × 210 000 × 80 769)/10 000
// = π × 12 972 712 × 184 182,2/10 000 = 750,63 kNm; λLT = √(205 739 × 275/750,63·10⁶) = 0,27454; curva d:
// ΦLT = 0,5 [1 + 0,76 × 0,07454 + 0,27454²] = 0,56601; χLT = 1/(0,56601 + √(0,56601² − 0,27454²)) = 0,94252.
{
  const r = astaTubo({ profilo: "CHS 168,3x8", MEd: 40, Llt: 10 });
  ok(rel(r.svergolamento!.Mcr, 750.63, 1e-4) && rel(r.svergolamento!.chi, 0.94252, 1e-4), "svergolamento " + r.svergolamento!.Mcr + " " + r.svergolamento!.chi);
}
// Nel modello: A = 40,29 cm², I = 1297,27 cm⁴ (dai valori sopra), h = b = D.
{ const q = datiProfilo("CHS 168,3x8"); ok(q && q.A === 40.29 && q.I === 1297.27 && q.h === 168.3 && q.tubo, "dati del tubo nel modello"); ok(datiProfilo("IPE 999") === null, "profilo sconosciuto"); }
// Torsione oltre il limite senza taglio: l'indice resta un numero, e non è verificato
{ const u = astaTubo({ profilo: "CHS 60,3x4", acciaio: "S235", Tt: 50 }).sfruttamento; ok(Number.isFinite(u) && u > 1, "torsione oltre il limite: " + u); }
console.log("tubi: tutto a posto");
