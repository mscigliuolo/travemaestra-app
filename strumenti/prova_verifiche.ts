// deno run strumenti/prova_verifiche.ts — verifiche di travi in c.a. e aste in acciaio, NTC 2018.
// Le soluzioni di confronto sono calcolate a mano qui sotto (conti nei commenti) e, dove serve, in forma chiusa
// con una strada diversa da quella del modulo (equazione di secondo grado invece della bisezione).
import { flessione, limitiTrave, progettaFlessione, taglioSenzaStaffe, taglioStaffe, progettaStaffe, alfaC, traveCA, scegliBarre } from "../app/verifiche_ca.js";
import { proprietaI, PROFILI, classifica, resistenzaSezione, astaCompressa, curvaLaminatoI, profilo, acciaioCarpenteria, limitiInterna } from "../app/verifiche_acciaio.js";
import { areaBarra } from "../app/materiali.js";
const ok = (v: unknown, m: string) => { if (!v) throw new Error(m); };
const circa = (a: number, b: number, t: number) => Math.abs(a - b) <= t;
const rel = (a: number, b: number, t: number) => Math.abs(a - b) <= t * Math.abs(b);

// ---------- c.a.: flessione con armatura doppia ----------
// b = 300, h = 500, d = 460, d' = 40 mm; C25/30, B450C; As = 3φ20 = 942,48 mm², As' = 2φ14 = 307,88 mm².
// fcd = 0,85·25/1,5 = 14,1667; fyd = 450/1,15 = 391,30; εyd = 1,9565 ‰; rettangolo 0,8 x (εc4/εcu = 0,07/0,35 = 0,2).
// Ipotesi: acciaio teso snervato, compresso elastico: σs' = 200 000 · 0,0035 (x − 40)/x = 700 (x − 40)/x.
// Equilibrio: 0,8·300·14,1667 x + 307,88·700 (x − 40)/x = 942,48·391,30
//   → 3400 x² − (368 796 − 215 516) x − 8 620 640 = 0 → x = 77,71 mm; σs' = 339,7 N/mm² (< fyd, ipotesi giusta);
//   εs = 3,5 (460 − 77,71)/77,71 = 17,2 ‰ > εyd (snerva).
// MRd = 3400·77,71·(460 − 31,08) + 307,88·339,7·420 = 113,33 + 43,93 = 157,26 kNm.
{
  const As = 3 * areaBarra(20), Asp = 2 * areaBarra(14), fcd = 0.85 * 25 / 1.5, fyd = 450 / 1.15;
  const A = 0.8 * 300 * fcd, B = Asp * 700 - As * fyd, C = -Asp * 700 * 40;
  const x = (-B + Math.sqrt(B * B - 4 * A * C)) / (2 * A), ss = 700 * (x - 40) / x;
  const M = (A * x * (460 - 0.4 * x) + Asp * ss * 420) / 1e6;
  const r = flessione({ b: 300, h: 500, d: 460, dp: 40, As, Asp, MEd: 120 });
  ok(circa(x, 77.71, 0.01) && circa(r.x, x, 1e-6), "x " + r.x);
  ok(circa(r.ss, ss, 1e-6) && circa(r.ss, 339.7, 0.1) && r.snerva, "σs' " + r.ss);
  ok(circa(r.MRd, M, 1e-6) && circa(r.MRd, 157.26, 0.02), "MRd " + r.MRd);
  ok(circa(r.sfruttamento, 120 / r.MRd, 1e-12) && r.passi.some((p) => p.fonte.includes("[4.1.18a]")), "verifica");
}
// Sola armatura tesa, acciaio snervato: x = As fyd / (0,8 b fcd) = 942,48·391,30/3400 = 108,47 mm; MRd = As fyd (d − 0,4 x)
// = 368 796 · (460 − 43,39) = 153,64 kNm.
{
  const r = flessione({ b: 300, h: 500, d: 460, As: 3 * areaBarra(20) });
  ok(circa(r.x, 108.47, 0.01) && circa(r.MRd, 153.64, 0.01), "semplice " + r.MRd);
}
// Troppa armatura: 6φ28 su 300×500 → x/d alto e acciaio non snervato, deve avvisare.
ok(!flessione({ b: 300, h: 500, d: 450, As: 8 * areaBarra(28) }).snerva, "fragile");

// ---------- c.a.: armatura minima e massima [4.1.45] ----------
// C25/30: fctm = 0,30·25^(2/3) = 2,5649; 0,26·2,5649/450·300·460 = 204,51 mm²; 0,0013·300·460 = 179,40 → 204,51.
// As,max = 0,04·300·500 = 6000 mm².
{
  const l = limitiTrave({ b: 300, h: 500, d: 460 });
  ok(circa(l.Asmin, 204.51, 0.02) && l.Asmax === 6000, "minimi " + l.Asmin);
}
// ---------- c.a.: progetto a flessione ----------
// MEd = 150 kNm: μ = 150e6/(300·460²·14,1667) = 0,16680; 0,8 x/d = 1 − √(1 − 0,3336) = 0,18366 → x = 105,60 mm;
// As = 0,8·105,60·300·14,1667/391,30 = 917,6 mm². Barre: 6φ14 = 923,6 mm², la più piccola area sopra 917,6 con
// interferro libero ≥ 25 mm: luce 300 − 2·38 = 224; 6φ14 → (224 − 84)/5 = 28 mm. Altre: 3φ20 = 942,5; 5φ16 = 1005.
{
  const r = progettaFlessione({ b: 300, h: 500, d: 460, MEd: 150 });
  ok(circa(r.mu, 0.16680, 1e-4) && circa(r.x, 105.60, 0.05) && circa(r.Ascalc, 917.6, 0.3), "progetto " + r.Ascalc);
  ok(r.barre.scelta?.n === 6 && r.barre.scelta.phi === 14, "barre " + JSON.stringify(r.barre.scelta));
  let e = ""; try { progettaFlessione({ b: 200, h: 300, d: 260, MEd: 500 }); } catch (x) { e = (x as Error).message; }
  ok(e.includes("μ"), "sezione insufficiente");
  // 1131 mm² = 11φ12 (1131/113,1 appena sopra 10): (224 − 132)/10 = 9,2 mm < 25, non entrano
  ok(!scegliBarre(1131, { b: 300, diametri: [12] }).scelta, "interferro");
}

// ---------- c.a.: taglio senza armatura [4.1.23] ----------
// bw = 300, d = 460, Asl = 942,48, C25/30, NEd = 0: k = 1 + √(200/460) = 1,65938; ρ1 = 942,48/138 000 = 0,0068296;
// (100·0,0068296·25)^(1/3) = 17,074^(1/3) = 2,5750; 0,18·1,65938·2,5750/1,5 = 0,51276 N/mm²;
// vmin = 0,035·1,65938^1,5·5 = 0,37407; VRd = 0,51276·138 000 = 70,76 kN.
{
  const r = taglioSenzaStaffe({ bw: 300, d: 460, Asl: 3 * areaBarra(20), VEd: 60 });
  ok(circa(r.k, 1.65938, 1e-5) && circa(r.vmin, 0.37407, 1e-5) && circa(r.VRd, 70.76, 0.01), "VRd senza staffe " + r.VRd);
  // σcp limitato a 0,2 fcd = 2,8333: NEd = 1000 kN su 300×500 → σcp = 6,667 → 2,8333; termine 0,15·2,8333 = 0,425
  const n = taglioSenzaStaffe({ bw: 300, d: 460, h: 500, Asl: 3 * areaBarra(20), NEd: 1000 });
  ok(circa(n.scp, 2.8333, 1e-4) && circa(n.VRd, (0.51276 + 0.425) * 138, 0.05), "σcp " + n.VRd);
}
// ---------- c.a.: taglio con staffe [4.1.27]-[4.1.29] ----------
// φ8 a 2 bracci (Asw = 100,53 mm²), s = 200, ctgθ = 2,5, α = 90°:
// VRsd = 0,9·460·100,53/200·391,30·2,5 = 203,57 kN; VRcd = 0,9·460·300·0,5·14,1667·2,5/7,25 = 303,36 kN → VRd = 203,57.
{
  const r = taglioStaffe({ bw: 300, d: 460, phi: 8, s: 200, ctg: 2.5, VEd: 150 });
  ok(circa(r.VRsd, 203.57, 0.02) && circa(r.VRcd, 303.36, 0.02) && r.VRd === r.VRsd, "staffe " + r.VRsd + " " + r.VRcd);
  // staffe a 45°: (ctgα + ctgθ) sinα = (1 + 2,5)·0,70711 = 2,4749 → VRsd = 203,57·2,4749/2,5 = 201,53
  ok(circa(taglioStaffe({ bw: 300, d: 460, phi: 8, s: 200, ctg: 2.5, alfa: 45 }).VRsd, 201.53, 0.02), "staffe a 45°");
  // αc del §4.1.2.3.5.2 con fcd = 14,1667: σcp = 2 → 1,1412; 5 → 1,25; 10 → 2,5·(1 − 0,70588) = 0,7353
  ok(alfaC(0, 14.1667) === 1 && circa(alfaC(2, 14.1667), 1.14118, 1e-4) && alfaC(5, 14.1667) === 1.25 && circa(alfaC(10, 14.1667), 0.73529, 1e-4), "αc");
  let e = ""; try { taglioStaffe({ bw: 300, d: 460, s: 200, ctg: 3 }); } catch (x) { e = (x as Error).message; } ok(e.includes("[4.1.25]"), "ctg fuori campo");
}
// ---------- c.a.: progetto delle staffe ----------
// VEd = 150 kN: K = 0,9·460·300·0,5·14,1667 = 879,75 kN; ctgθ dalla K c/(1 + c²) = 150 → 150 c² − 879,75 c + 150 = 0
//   → c = (879,75 + √(879,75² − 4·150²))/300 = 5,6852 → limitato a 2,5.
// Asw/s = 150 000/(0,9·460·391,30·2,5) = 0,37038 mm²/mm = 370 mm²/m. Minimo 1,5·300 = 450 mm²/m governa.
// φ6 a 2 bracci: 56,55 mm² → s = min(56,55/0,37038; 56,55/0,45; 368; 333,3) = 125,7 → 120 mm ≥ 100: scelto φ6/120.
{
  const r = progettaStaffe({ bw: 300, d: 460, VEd: 150 });
  ok(r.ctg === 2.5 && circa(r.aswS, 0.37038, 1e-5) && r.scelta?.phi === 6 && r.scelta.s === 120, "progetto staffe " + JSON.stringify(r.scelta));
  // VEd = 400 kN: 400 c² − 879,75 c + 400 = 0 → c = (879,75 + √(773 960 − 640 000))/800 = (879,75 + 366,0)/800 = 1,5572
  ok(circa(progettaStaffe({ bw: 300, d: 460, VEd: 400 }).ctg, 1.5572, 1e-3), "ctg ottimo");
  let e = ""; try { progettaStaffe({ bw: 300, d: 460, VEd: 500 }); } catch (x) { e = (x as Error).message; } ok(e.includes("VRcd"), "anima schiacciata");
}
// ---------- c.a.: trave completa ----------
{
  const t = traveCA({ b: 300, h: 500, MEd: 150, VEd: 150 });
  ok(t.flessione.MRd >= 150 && t.staffe!.VRd >= 150 && t.sfruttamento <= 1 && t.sfruttamento > 0.5, "trave completa " + t.sfruttamento);
}

// ---------- acciaio: proprietà dei profili dalla geometria, confrontate col catalogo ----------
// Controllo a mano dell'area dell'IPE 270: 2·135·10,2 + (270 − 20,4)·6,6 + (4 − π)·15² = 2754 + 1647,36 + 193,14 = 4594,5 mm².
ok(circa(proprietaI(PROFILI["IPE 270"]).A, 4594.5, 0.5), "area IPE 270");   // tolleranza: errore dell'integrazione nel raccordo (~0,25 mm²)
for (const [nome, p] of Object.entries(PROFILI)) {
  const g = proprietaI(p), c = p.cat;
  const confronta: [number, number][] = [[g.A / 1e2, c.A], [g.Iy / 1e4, c.Iy], [g.Iz / 1e4, c.Iz], [g.Wely / 1e3, c.Wely], [g.Wply / 1e3, c.Wply],
    [g.Welz / 1e3, c.Welz], [g.Wplz / 1e3, c.Wplz], [g.Avz / 1e2, c.Avz], [g.iy / 10, c.iy], [g.iz / 10, c.iz]];
  confronta.forEach(([a, b], i) => ok(rel(a, b, 0.006), `${nome}: grandezza ${i} geometria ${a} catalogo ${b}`));
}
// ---------- acciaio: Tab. 4.2.I e classificazione ----------
// S275: ε = √(235/275) = 0,92442. IPE 270: anima c = 270 − 20,4 − 30 = 219,6; c/t = 33,27; ali c = (135 − 6,6 − 30)/2 = 49,2; c/t = 4,82.
// Flessione: 33,27 ≤ 72ε = 66,56 → anima classe 1; ali 4,82 ≤ 9ε = 8,32 → classe 1.
// Compressione: 33ε = 30,51 < 33,27 ≤ 38ε = 35,13 → anima classe 2.
{
  ok(acciaioCarpenteria("S355", 50).fyk === 335 && acciaioCarpenteria("S235").ftk === 360, "Tab. 4.2.I");
  const f = classifica("IPE 270", "S275", { MEd: 100 }), c = classifica("IPE 270", "S275", { NEd: 300 });
  ok(circa(f.anima.ct, 33.273, 1e-3) && circa(f.ali.ct, 4.8235, 1e-3) && f.classe === 1, "classe in flessione " + f.classe);
  ok(c.classe === 2 && c.anima.classe === 2, "classe in compressione " + c.classe);
  // Tab. 4.2.III con α = 0,5 (flessione pura, ramo α ≤ 0,5): 36ε/0,5 = 72ε; 41,5ε/0,5 = 83ε; ψ = −1 → 62ε·2·1 = 124ε,
  // gli stessi della colonna «flessione» della tabella
  const l = limitiInterna({ eps: 1, alfa: 0.5, psi: -1 });
  ok(circa(l[0], 72, 1e-9) && circa(l[1], 83, 1e-9) && circa(l[2], 124, 1e-9), "Tab. 4.2.III " + l);
}
// ---------- acciaio: resistenze della sezione ----------
// IPE 270 S275, classe 1: Mpl,Rd = 484,0·10³ ·275/1,05 = 126,76 kNm (con Wpl di catalogo);
// Av = 4594,5 − 2754 + 36,6·10,2 = 2213,8 mm² (catalogo 22,14 cm²) → Vc,Rd = 2213,8·275/(√3·1,05) = 334,75 kN; Npl,Rd = 4594·275/1,05 = 1203,2 kN.
{
  const r = resistenzaSezione("IPE 270", "S275", { MEd: 100, VEd: 100 });
  ok(rel(r.Mc, 126.76, 0.004) && rel(r.Vc, 334.75, 0.001) && rel(r.Npl, 1203.2, 0.002), `resistenze ${r.Mc} ${r.Vc} ${r.Npl}`);
  ok(circa(r.sfruttamento, 100 / r.Mc, 1e-9), "sfruttamento a flessione");
  // Taglio alto: VEd = 250 kN > 0,5 Vc: ρ = (2·250/334,75 − 1)² = 0,49365² = 0,24369;
  // Aw = (270 − 20,4)·6,6 = 1647,36; ρ Aw²/(4 tw) = 0,24369·1647,36²/26,4 = 25 050 mm³ → My,V,Rd = (Wpl − 24 844)·275/1,05
  const v = resistenzaSezione("IPE 270", "S275", { MEd: 50, VEd: 250 }), p = profilo("IPE 270");
  const rho = (2 * 250 / v.Vc - 1) ** 2;
  ok(circa(v.rho, rho, 1e-12) && circa(rho, 0.24369, 3e-4) && circa(v.Mrid, (p.Wply - rho * 1647.36 ** 2 / 26.4) * 275 / 1.05 / 1e6, 1e-6), "flessione e taglio");
  // Sforzo normale: NEd = 300 kN → n = 300/Npl; a = (4594 − 2754)/4594 = 0,4005; MN = Mpl (1 − n)/(1 − 0,20026)
  const n = resistenzaSezione("IPE 270", "S275", { NEd: 300, MEd: 50 }), nn = 300 / n.Npl, a = (p.A - 2 * 135 * 10.2) / p.A;
  ok(circa(a, 0.4005, 1e-3) && circa(n.MN, Math.min(n.Mc, n.Mc * (1 - nn) / (1 - 0.5 * a)), 1e-9), "presso-flessione");
}
// ---------- acciaio: asta compressa ----------
// Curve Tab. 4.2.VIII: IPE (h/b = 2 > 1,2, tf ≤ 40) → y: a, z: b; HE 200 B (h/b = 1 ≤ 1,2) → y: b, z: c.
ok(curvaLaminatoI(PROFILI["IPE 270"], "y") === "a" && curvaLaminatoI(PROFILI["IPE 270"], "z") === "b" && curvaLaminatoI(PROFILI["HE 200 B"], "z") === "c", "curve");
// IPE 270 S275, L0 = 3 m, asse z con Iz = 419,9 cm⁴ (catalogo): Ncr = π²·210 000·4,199·10⁶/3000² = 967,0 kN;
// λ̄ = √(4594·275/967 000) = 1,1430; α = 0,34; Φ = 0,5 [1 + 0,34·0,9430 + 1,3065] = 1,3136; χ = 1/(1,3136 + √(1,7255 − 1,3065)) = 0,5100;
// Nb,Rd = 0,5100·4594·275/1,05 = 613,6 kN.
{
  const r = astaCompressa("IPE 270", "S275", { NEd: 400, L0y: 3 }), z = r.assi[1];
  ok(rel(z.Ncr, 967.0, 0.006) && rel(z.lam, 1.1430, 0.004) && rel(z.chi, 0.5100, 0.004) && rel(r.Nb, 613.6, 0.006), `instabilità ${z.Ncr} ${z.lam} ${z.chi} ${r.Nb}`);
  ok(r.assi[0].curva === "a" && z.curva === "b" && circa(r.sfruttamento, 400 / r.Nb, 1e-12), "asse peggiore z");
  // Asta tozza: L0 = 0,3 m → λ̄z = 0,1143 < 0,2: instabilità trascurata, Nb = A fyk / γM1
  const t = astaCompressa("IPE 270", "S275", { NEd: 400, L0y: 0.3 });
  ok(t.assi.every((x) => x.trascura) && circa(t.Nb, profilo("IPE 270").A * 275 / 1.05 / 1000, 1e-9), "asta tozza");
  ok(astaCompressa("IPE 220", "S235", { NEd: 10, L0y: 6 }).avvisi.some((x) => x.includes("200")), "snellezza oltre 200");
}
console.log("verifiche: tutto a posto");
