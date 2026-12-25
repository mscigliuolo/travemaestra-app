// deno run strumenti/prova_verifiche.ts — verifiche di travi in c.a. e aste in acciaio, NTC 2018.
// Le soluzioni di confronto sono calcolate a mano qui sotto (conti nei commenti) e, dove serve, in forma chiusa
// con una strada diversa da quella del modulo (equazione di secondo grado invece della bisezione).
import { flessione, limitiTrave, progettaFlessione, taglioSenzaStaffe, taglioStaffe, progettaStaffe, alfaC, traveCA, scegliBarre } from "../app/verifiche_ca.js";
import { proprietaI, PROFILI, classifica, resistenzaSezione, astaCompressa, curvaLaminatoI, profilo, acciaioCarpenteria, limitiInterna, torsionaliI, momentoCritico, traveSvergolamento, astaAcciaio, G, momentoEquivalente, pressoInflessa, trazioneForata, flessioneBiassiale, torsioneUniforme, areaEfficaceCompressa } from "../app/verifiche_acciaio.js";
import { areaBarra } from "../app/materiali.js";
const SOLO_ELENCO = Deno.args.includes("--elenco");
const ok = (v: unknown, m: string) => { if (!v) { if (SOLO_ELENCO) console.log("NO " + m); else throw new Error(m); } };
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
// Tutti i profili dell'archivio (app/profili_catalogo.js più i quattro con più cifre): ogni grandezza ricalcolata dalla geometria
// deve coincidere col catalogo entro lo 0,6 % o entro mezza unità dell'ultima cifra stampata (il catalogo arrotonda a tre cifre).
// Eccezione: dove il catalogo stampa interi (Wel,z), alcuni sono arrotondati per eccesso (IPE 200: 28,47 → 29; HE 120 A: 38,48 → 39),
// quindi lì si ammette un'unità intera.
const passoCifra = (b: number) => { const s = String(b); if (s.includes(".")) return 10 ** -(s.split(".")[1].length); return 10 ** Math.max(0, Math.floor(Math.log10(b)) - 2); };
const scarti: number[] = [];
for (const [nome, p] of Object.entries(PROFILI)) {
  const g = proprietaI(p), c = p.cat as Record<string, number>;
  const calc: Record<string, number> = { A: g.A / 1e2, Iy: g.Iy / 1e4, Iz: g.Iz / 1e4, Wely: g.Wely / 1e3, Wply: g.Wply / 1e3, Welz: g.Welz / 1e3, Wplz: g.Wplz / 1e3, Avz: g.Avz / 1e2, iy: g.iy / 10, iz: g.iz / 10 };
  for (const [k, v] of Object.entries(calc)) {
    if (c[k] === undefined) continue;
    const intero = Number.isInteger(c[k]) && c[k] < 1000;
    const tol = Math.max(0.006 * c[k], (intero ? 1 : 0.5) * passoCifra(c[k]) * 1.001);
    scarti.push(Math.abs(v - c[k]) / c[k]);
    ok(Math.abs(v - c[k]) <= tol, `${nome}: ${k} geometria ${v} catalogo ${c[k]}`);
  }
  // Costanti torsionali: It con la (6.16) di Bernuzzi e Iw = Iz (h − tf)²/4 (8.18) contro il catalogo, che usa formule più fini.
  // Scarti di It: IPE 80 +5,5 %, IPE 100 +4,8 %, IPE 120 +3,7 %; tutti gli altri entro ±3,3 % (HE 320 A −3,3 %).
  if (c.It) {
    const tz = torsionaliI({ ...p, Iz: g.Iz });
    ok(Math.abs(tz.It / 1e4 / c.It - 1) < (["IPE 80", "IPE 100"].includes(nome) ? 0.06 : 0.04), `${nome}: It ${tz.It / 1e4} catalogo ${c.It}`);
    ok(Math.abs(tz.Iw / 1e6 / c.Iw - 1) < 0.02 + 0.5 * passoCifra(c.Iw / 1e6) * 1e6 / c.Iw, `${nome}: Iw ${tz.Iw / 1e6} catalogo ${c.Iw}`);
  }
}
ok(Object.keys(PROFILI).length >= 90, "archivio con almeno 90 profili");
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
// Svergolamento (§4.2.4.1.3.2). Fonte: C. Bernuzzi, «Progetto e verifica delle strutture in acciaio», esempi a pagg. 232-234 e 269-270,
// ricalcolati a parte. G = 210 000/2,6 = 80 769 N/mm².
{
  ok(Math.abs(G - 80769.23) < 0.01, "G");
  // It con la formula (6.16): IPE 330 28,31 cm⁴ e IPE 220 9,13 cm⁴ contro 28,15 e 9,07 delle tabelle del libro (scarto < 1 %).
  const t330 = torsionaliI(profilo("IPE 330")), t220 = torsionaliI(profilo("IPE 220"));
  ok(Math.abs(t330.It / 28.15e4 - 1) < 0.01 && Math.abs(t220.It / 9.07e4 - 1) < 0.01, "It " + t330.It + " " + t220.It);
  // Iw = Iz (h − tf)²/4: IPE 220 → 204,9·10⁴ × 210,8²/4 = 22,76·10⁹ mm⁶ (il libro: 22,77). La geometria dà Iz un po' diverso dal catalogo.
  ok(Math.abs(t220.Iw / 22.763e9 - 1) < 0.005, "Iw " + t220.Iw);
  // IPE 330, L = 2,5 m, C1 = 1,141, It = 28,15 cm⁴ del libro: Mcr = 550,34 kNm (libro 550,4).
  // Il libro usa la curva b (αLT = 0,34) dell'EC3: λLT = √(804,3·10³ × 275/550,34·10⁶) = 0,634; ΦLT = 0,7747; χLT = 0,8197;
  // Mb,Rd = 0,8197 × 804,3·10³ × 275/1,05 = 172,66 kNm (libro 172,5 con χ arrotondato a 0,819).
  // Le tolleranze tengono conto di Iz e Wpl calcolati dalla geometria (scarti dell'ordine dello 0,1 % dal catalogo).
  const lb = traveSvergolamento("IPE 330", "S275", { MEd: 158, L: 2.5, C1: 1.141, alfa: 0.34, It: 28.15e4 });
  ok(Math.abs(lb.Mcr / 550.34 - 1) < 0.003, "Mcr " + lb.Mcr); ok(Math.abs(lb.lam - 0.634) < 0.002, "λLT " + lb.lam);
  ok(Math.abs(lb.chi - 0.8197) < 0.002, "χLT " + lb.chi); ok(Math.abs(lb.Mb / 172.66 - 1) < 0.003, "Mb,Rd " + lb.Mb);
  // IPE 220, L = 3 m, C1 = 1,879: Mcr = 144,70 kNm (libro 144,71).
  ok(Math.abs(momentoCritico("IPE 220", { L: 3, C1: 1.879, It: 9.07e4 }).Mcr / 144.70 - 1) < 0.003, "Mcr IPE 220");
  // Regola NTC, caso generale: IPE 330 h/b = 2,06 > 2 → curva c (0,49), C1 = 1 (momento uniforme), It dalla (6.16):
  // Mcr = 482,67; λLT = 0,6769; ΦLT = 0,8460; χLT = 0,7389; Mb,Rd = 155,65 kNm.
  const ln = traveSvergolamento("IPE 330", "S275", { MEd: 140, L: 2.5 });
  ok(ln.curva === "c" && ln.alfa === 0.49, "curva della Tab. 4.2.IX"); ok(Math.abs(ln.Mb / 155.65 - 1) < 0.004, "Mb,Rd NTC " + ln.Mb);
  ok(traveSvergolamento("HE 200 B", "S275", { MEd: 10, L: 4 }).curva === "b", "HE: curva b");
  // Nell'asta: con Llt lo svergolamento entra nello sfruttamento; senza, no.
  const as = astaAcciaio({ profilo: "IPE 330", acciaio: "S275", MEd: 140, Llt: 2.5 });
  ok(as.svergolamento && Math.abs(as.sfruttamento - 140 / ln.Mb) < 1e-9, "asta con svergolamento");
  ok(!astaAcciaio({ profilo: "IPE 330", acciaio: "S275", MEd: 140 }).svergolamento, "senza Llt niente svergolamento");
}
// Presso-flessione, metodo A della Circolare 617/2009 (Bernuzzi, pagg. 263-264). Esempio A9.1 (pagg. 265-274): IPE 220, S235, h = 3 m,
// NEd = 75,15 kN, momento 27,01 kNm in sommità e nullo al piede. Il libro, con χmin 0,4325, χLT 0,889 e Ncr,y 6997,2 kN, dà 0,521
// (ricalcolato: 0,5212). Con le scelte del programma (L0y = L0z = 3 m, χLT nel caso generale, curva b, C1 = 1,879, It 9,07 cm⁴ come nel libro)
// il ricalcolo a parte dà χz = 0,4321, χLT = 0,7944, Ncr,y = 6383,7 kN, Meq = 0,6 × 27,01 = 16,206 kNm → 0,2328 + 0,3232 = 0,556.
{
  ok(Math.abs(momentoEquivalente({ Ma: 27.01, Mb: 0 }).Meq - 16.206) < 1e-9, "Meq un estremo a zero");
  ok(momentoEquivalente({ Ma: 10, Mb: 10 }).Meq === 10 && momentoEquivalente({ Ma: -10, Mb: 10 }).Meq === 4, "Meq uniforme e doppia curvatura");
  ok(momentoEquivalente({ Mmax: -12 }).Meq === 12, "Meq senza estremi = Mmax");
  const r = pressoInflessa("IPE 220", "S235", { NEd: 75.15, Ma: 27.01, Mb: 0, L0y: 3, Llt: 3, C1: 1.879 });
  ok(Math.abs(r.Ncry / 6383.66 - 1) < 0.003, "Ncr,y " + r.Ncry); ok(Math.abs(r.chiMin - 0.4321) < 0.002, "χmin " + r.chiMin);
  ok(Math.abs(r.t1 - 0.2328) < 0.002, "termine N " + r.t1);
  ok(Math.abs(r.sfruttamento / 0.556 - 1) < 0.01, "presso-flessione " + r.sfruttamento);
  // Senza svergolamento (torsione impedita) χLT = 1 e il secondo termine scende nel rapporto 0,7944: 0,3232 × 0,7944 ≈ 0,2568.
  const s = pressoInflessa("IPE 220", "S235", { NEd: 75.15, Ma: 27.01, Mb: 0, L0y: 3 });
  ok(s.chiLT === 1 && Math.abs(s.t2 / (r.t2 * r.chiLT) - 1) < 1e-9, "torsione impedita");
  const as = astaAcciaio({ profilo: "IPE 220", acciaio: "S235", NEd: 75.15, MEd: 27.01, L0: 3 });
  ok(as.pressoInflessione && as.sfruttamento >= as.pressoInflessione.sfruttamento, "asta presso-inflessa");
}
// Trazione con fori [4.2.6]-[4.2.8], conto a mano: IPE 220 S275, 4 fori d0 = 18 mm nelle ali (tf = 9,2 mm).
// Anet = A − 4 × 18 × 9,2 = A − 662,4; Nu = 0,9 Anet × 430/1,25; Npl = A × 275/1,05. Con A = 3337: Nu = 828,07 kN < Npl = 873,96 kN.
{
  const A = profilo("IPE 220").A, r = trazioneForata("IPE 220", "S275", { NEd: 500, fori: 4, d0: 18 });
  ok(Math.abs(r.Anet - (A - 662.4)) < 1e-9 && Math.abs(r.Nu - 0.9 * (A - 662.4) * 430 / 1.25 / 1000) < 1e-9, "Nu,Rd");
  ok(Math.abs(r.Nu / 828.07 - 1) < 0.002 && r.Nt === r.Nu && !r.gerarchia, "Nt,Rd = Nu,Rd " + r.Nu);
  const s = trazioneForata("IPE 220", "S275", { NEd: 500 });
  ok(s.Nt === s.Npl && s.gerarchia, "senza fori vale la sezione lorda");
}
{
  const as = astaAcciaio({ profilo: "IPE 220", acciaio: "S275", NEd: -500, fori: 4, d0: 18 });
  ok(as.trazione && Math.abs(as.sfruttamento - 500 / as.trazione.Nu) < 1e-9, "asta tesa con fori");
}
// Flessione biassiale [4.2.33]-[4.2.39], conto a mano coi valori di catalogo (A 7808 mm², Wpl,y 642,5·10³, Wpl,z 305,8·10³ mm³):
// HE 200 B S275, NEd 500 kN, My 80, Mz 30 kNm → n 0,2445, a 0,2316, MN,y 143,78, MN,z 80,07 kNm, [4.2.38] = 0,6108.
// Con NEd 200 kN: n 0,0978 < 0,2 → [4.2.39] = 80/168,27 + 30/80,09 = 0,8500. Tolleranza per i valori geometrici del programma.
{
  const r = flessioneBiassiale("HE 200 B", "S275", { NEd: 500, My: 80, Mz: 30 });
  ok(Math.abs(r.MNy / 143.78 - 1) < 0.005 && Math.abs(r.MNz / 80.07 - 1) < 0.005, "MN,y e MN,z " + r.MNy + " " + r.MNz);
  ok(Math.abs(r.sfruttamento / 0.6108 - 1) < 0.01, "biassiale [4.2.38] " + r.sfruttamento);
  const s = flessioneBiassiale("HE 200 B", "S275", { NEd: 200, My: 80, Mz: 30 });
  ok(Math.abs(s.sfruttamento / 0.8500 - 1) < 0.005 && s.MNy === s.MNy && Math.abs(s.MNy / 168.27 - 1) < 0.005, "biassiale [4.2.39] " + s.sfruttamento);
}
// Termine in Mz della (9.41), conto a mano coi valori di catalogo: IPE 220 S235, NEd 75,15 kN, L0 = 3 m, Mz = 3 kNm.
// Ncr,z = π² × 210 000 × 204,9·10⁴ / 3000² = 471,87 kN; Wpl,z = 58,11·10³ mm³;
// Mz/(Wz (1 − N/Ncr,z) fyk/γM1) = 3·10⁶ / (58 110 × 0,84074 × 223,81) = 0,2744. Biassiale [4.2.39] di sezione con n < 0,2.
{
  const r = pressoInflessa("IPE 220", "S235", { NEd: 75.15, Ma: 27.01, Mb: 0, Mz: 3, L0y: 3 });
  ok(Math.abs(r.t3 / 0.2744 - 1) < 0.01, "termine Mz " + r.t3);
  ok(Math.abs(r.sfruttamento - (r.t1 + r.t2 + r.t3)) < 1e-12, "somma dei tre termini");
  const as = astaAcciaio({ profilo: "IPE 220", acciaio: "S235", NEd: 75.15, MEd: 27.01, Mz: 3, L0: 3 });
  ok(as.biassiale && as.pressoInflessione.t3 > 0 && as.passi.some((x) => x.cosa === "Verifica biassiale"), "asta con Mz");
  ok(as.sfruttamento >= as.biassiale.sfruttamento && as.sfruttamento >= as.pressoInflessione.sfruttamento, "sfruttamento massimo");
}
// Torsione uniforme, conto a mano: IPE 330 S275, Tt = 0,5 kNm, It = 28,307 cm⁴ (formula 6.16), t = tf = 11,5 mm.
// τt = 0,5·10⁶ × 11,5 / 283 070 = 20,31 N/mm²; fyk/(√3 γM0) = 151,21 → 0,1343. Vpl,Rd = 3081 × 151,21 = 465,9 kN (Avz di catalogo 30,81 cm²);
// Vpl,T,Rd = 465,9 × √(1 − 20,31/(1,25 × 151,21)) = 465,9 × 0,94474 = 440,2 kN.
{
  const r = torsioneUniforme("IPE 330", "S275", { Tt: 0.5, VEd: 100 });
  ok(Math.abs(r.tau / 20.31 - 1) < 0.002, "τt " + r.tau); ok(Math.abs(r.VplT / 440.2 - 1) < 0.003, "Vpl,T,Rd " + r.VplT);
  ok(Math.abs(r.sfruttamento - 100 / r.VplT) < 1e-12, "sfruttamento a taglio e torsione");
}
{
  const as = astaAcciaio({ profilo: "IPE 330", acciaio: "S275", MEd: 10, VEd: 100, Tt: 0.5 });
  ok(as.torsione && Math.abs(as.sfruttamento - Math.max(as.sezione.sfruttamento, as.torsione.sfruttamento)) < 1e-12, "asta con torsione");
}
// Classe 4 in compressione. Esempio A12.1 di Bernuzzi (pagg. 315-316): IPE 600 S275 (h 600, b 220, tw 12, tf 19, r 24, A 15 600 mm²).
// Ricalcolo: anima c/t = 514/12 = 42,833, ε = 0,92442 → λp = 42,833/(28,4 × 0,92442 × 2) = 0,81577; ρ = (0,81577 − 0,22)/0,81577² = 0,89525;
// area persa (1 − 0,89525) × 514 × 12 = 646,1 mm² (il libro, con ρ arrotondato a 0,895, 647,7); Aeff = 14 953,9; Nc,Rd = 3916,5 kN (libro 3916,1).
{
  const e = areaEfficaceCompressa({ h: 600, b: 220, tw: 12, tf: 19, r: 24, A: 15600 }, Math.sqrt(235 / 275));
  ok(Math.abs(e.lamAnima - 0.81577) < 1e-4 && Math.abs(e.rhoAnima - 0.89525) < 1e-4 && e.rhoAli === 1, "λp e ρ " + e.lamAnima + " " + e.rhoAnima);
  ok(Math.abs(e.Aeff - 14953.9) < 0.2 && Math.abs(e.Aeff * 275 / 1.05 / 1000 - 3916.5) < 0.1, "Aeff " + e.Aeff);
  // IPE 330 S355 compresso: anima c/t = 271/7,5 = 36,13 > 42 ε = 34,17 → classe 4; ε = 0,81362, λp = 0,78187, ρ = 0,91911;
  // area persa 0,08089 × 271 × 7,5 = 164,4 mm²; ali λp = 0,334 → ρ = 1.
  const p330 = profilo("IPE 330"), r = resistenzaSezione("IPE 330", "S355", { NEd: 1000 });
  ok(r.classe === 4 && Math.abs(p330.A - r.Aeff - 164.4) < 0.3, "IPE 330 S355: classe 4, area persa " + (p330.A - r.Aeff));
  const c = astaCompressa("IPE 330", "S355", { NEd: 1000, L0y: 4 });
  ok(c.Aeff === r.Aeff && c.passi.some((x) => x.formula.includes("Aeff")), "instabilità con Aeff [4.2.43], [4.2.46]");
  const lz = Math.sqrt(r.Aeff * 355 / (c.assi[1].Ncr * 1000));
  ok(Math.abs(c.assi[1].lam - lz) < 1e-12, "snellezza con Aeff");
  // con la flessione: verifica tensionale con Aeff e Weff = Wel, (1000/Aeff + 5/Wel) rispetto a fyk/γM0
  const mf = resistenzaSezione("IPE 330", "S355", { NEd: 1000, MEd: 5 });
  ok(mf.classe === 4 && Math.abs(mf.sfruttamento - (1e6 / r.Aeff + 5e6 / p330.Wely) * 1.05 / 355) < 1e-3, "IPE 330 S355 presso-inflesso di classe 4: " + mf.sfruttamento);
}
// Sforzo normale oltre Npl,Rd con Mz: prima l'indice biassiale era NaN. IPE 80 S235: A = 764 mm², Npl = 764 × 235/1,05 = 171 kN; 200 kN → n = 1,17
{
  const r = astaAcciaio({ profilo: "IPE 80", acciaio: "S235", NEd: -200, MEd: 1, Mz: 0.5 });
  ok(r.biassiale!.n > 1.16 && r.biassiale!.n < 1.18 && r.sfruttamento > r.biassiale!.n, "n oltre 1 con Mz: " + r.sfruttamento);
}
console.log("verifiche: tutto a posto");
