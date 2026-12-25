// Prove dei profili UPN (app/upn_acciaio.js, archivio app/profili_upn.js). Valori attesi da fonti citate o da conti indipendenti.
import { proprietaU, spessoreAla, nomeUPN, profiloUPN, classificaUPN, carichiCritici, astaUPN } from "../app/upn_acciaio.js";
import { CATALOGO_UPN } from "../app/profili_upn.js";
import { datiProfilo } from "../app/progetto.js";

const ok = (v: unknown, m: string) => { if (!v) throw new Error(m); };
const rel = (a: number, b: number, tol = 1e-3) => Math.abs(a / b - 1) <= tol;
const errore = (g: () => unknown) => { try { g(); return ""; } catch (e) { return (e as Error).message; } };

ok(nomeUPN("UPN 200") === "UPN 200" && nomeUPN("upn200") === "UPN 200" && nomeUPN("UPN 210") === null && nomeUPN("IPE 200") === null, "nomi");
ok(Object.keys(CATALOGO_UPN).length === 18, "18 profili");

// 1) Senza inclinazione né raggi la formula coincide con tre rettangoli. Qui: integrazione a griglia indipendente (celle) della forma vera,
// riconoscendo i punti interni da rette e cerchi e non dallo spessore dell'ala.
function griglia(p: any) {
  const { h, b, tw, tf, r1, r2 } = p, s = h <= 300 ? 0.08 : 0.05, xr = h <= 300 ? b / 2 : (b + tw) / 2, k = Math.hypot(1, s);
  const lin = (x: number) => tf + s * (xr - x), X1 = tw + r1, Y1 = lin(X1) + r1 * k, X2 = b - r2, Y2 = lin(X2) - r2 * k;
  const n = 20 * b, dx = b / n, ny = 10 * h, dy = h / 2 / ny; let A = 0, S = 0, J = 0, I = 0, P = 0;
  for (let i = 0; i < n; i++) { const x = (i + 0.5) * dx; for (let j = 0; j < ny; j++) { const y = (j + 0.5) * dy;   // y dalla faccia esterna dell'ala
    let m = x <= tw || y <= lin(x);
    // raccordo: fuori dal cerchio, dalla parte dello spigolo (sotto le perpendicolari per il centro)
    if (!m && x < X1 && y < Y1 && (x - X1) - s * (y - Y1) < 0 && (x - X1) ** 2 + (y - Y1) ** 2 > r1 * r1) m = true;
    if (m && x > X2 && y > Y2 && (x - X2) - s * (y - Y2) > 0 && (x - X2) ** 2 + (y - Y2) ** 2 > r2 * r2) m = false;
    if (m) { const a = 2 * dx * dy, z = h / 2 - y; A += a; S += a * x; J += a * x * x; I += a * z * z; P += a * z; } } }
  return { A, ys: S / A, Iz: J - S * S / A, Iy: I, Wply: P };
}
for (const k of ["UPN 80", "UPN 260", "UPN 350"]) {
  const p = (CATALOGO_UPN as any)[k], q = proprietaU(p), g = griglia(p);
  for (const c of ["A", "ys", "Iy", "Iz", "Wply"] as const) ok(rel(q[c], g[c], 6e-4), `griglia ${k} ${c}: ${q[c]} ${g[c]}`);
}
ok(Math.abs(spessoreAla((CATALOGO_UPN as any)["UPN 200"])(37.5) - 11.5) < 1e-9, "tf si misura a b/2");

// 2) Catalogo contro geometria, tutti i profili: entro l'1,1 % o mezza unità dell'ultima cifra stampata.
// Wpl,y entro il 2,1 %: nei profili 65, 80 e 350 lo stampato supera la geometria (confermata dalla griglia); non entra nelle verifiche.
// I raggi d'inerzia si confrontano con √(I/A) del catalogo: l'iy stampato per l'UPN 320 (12,1 cm) non torna con √(10900/75,8) = 11,99.
const cifra = (v: number) => { const s = String(v); return s.includes(".") ? 10 ** -(s.split(".")[1].length) : 10 ** Math.max(0, Math.floor(Math.log10(v)) - 2); };
const scarti: string[] = [];
for (const [nome, p] of Object.entries(CATALOGO_UPN) as [string, any][]) {
  const q = proprietaU(p), c = { ...p.cat, iy: Math.sqrt(p.cat.Iy / p.cat.A), iz: Math.sqrt(p.cat.Iz / p.cat.A) };
  const g: Record<string, number> = { A: q.A / 100, Iy: q.Iy / 1e4, Iz: q.Iz / 1e4, iy: q.iy / 10, iz: q.iz / 10, Wely: q.Wely / 1e3, Wply: q.Wply / 1e3, ys: q.ys / 10 };
  for (const [k, v] of Object.entries(g)) if (Math.abs(v - c[k]) > Math.max((k === "Wply" ? 0.021 : 0.011) * c[k], 0.501 * cifra(c[k]))) scarti.push(`${nome} ${k}: geometria ${v.toFixed(3)} catalogo ${c[k]}`);
  // Il centro di taglio dalla linea media dell'anima è e0 = ym − ys + tw/2 (coerenza fra le due fonti di catalogo).
  if (Math.abs(c.ym - c.ys + p.tw / 20 - c.e0) > 0.0151) scarti.push(`${nome} e0: ${(c.ym - c.ys + p.tw / 20).toFixed(3)} catalogo ${c.e0}`);
  // Centro di taglio in parete sottile con lo spessore vero dell'ala: il flusso di taglio nell'ala dà e0 = h'²/(2 Iy) ∫ x t dx,
  // x dalla linea media dell'anima, h' = h − tf. Con t costante e Iy in parete sottile è la (6.28) di Bernuzzi.
  const g2 = spessoreAla(p), n = 4000, dx = (p.b - p.tw / 2) / n; let m1 = 0;
  for (let i = 0; i < n; i++) { const x = (i + 0.5) * dx; m1 += x * g2(Math.max(p.tw + 1e-9, x + p.tw / 2)) * dx; }
  const e = (p.h - p.tf) ** 2 / (2 * q.Iy) * m1;
  if (!rel(e, c.e0 * 10, 0.06)) scarti.push(`${nome} e0 in parete sottile: ${e} catalogo ${c.e0 * 10}`);
  const B = p.b - p.tw / 2, H = p.h - p.tf, Iw = B ** 3 * H * H * p.tf / 12 * (2 * H * p.tw + 3 * B * p.tf) / (H * p.tw + 6 * B * p.tf);
  if (!rel(Iw / 1e9, c.Iw, 0.25)) scarti.push(`${nome} Iw (6.31), ali costanti: ${Iw / 1e9} catalogo ${c.Iw}`);
}
ok(!scarti.length, "\n" + scarti.join("\n"));

// 3) UPN 260 S355, Bernuzzi pagg. 507-514: rapporti 4,71 e 20,4 (il libro toglie i raccordi dall'altezza: 204; qui d = 200 di catalogo), Av = 2646 mm².
{
  const p = profiloUPN("UPN 260"), cl = classificaUPN(p, "S355", { NEd: 100 });
  ok(rel(cl.ali, 4.714, 1e-3) && rel(cl.anima, 20, 1e-9) && cl.classe === 1, "classe UPN 260");
  ok(rel(p.Avz, 2646, 2e-3), "Av " + p.Avz);
  for (const k of Object.keys(CATALOGO_UPN)) for (const s of ["S235", "S275", "S355"]) ok(classificaUPN(profiloUPN(k), s, { NEd: 1 }).classe === 1, "tutti gli UPN sono di classe 1 anche in compressione pura: " + k + s);
}

// 4) Instabilità: Orange Book, «Channels UPN - S355 - 3. Axial compression» (γM1 = 1, curva c, G di EN 1993): Nb,y, Nb,z e Nb,T
// (torsionale o flesso-torsionale) per L = 1 … 14 m. Con γM1 = 1,05 si moltiplica per 1,05. UPN 260 e 200 (tf ≤ 16: fy = 355 anche là).
const Ls = [1, 1.5, 2, 2.5, 3, 3.5, 4, 5, 6, 7, 8, 9, 10, 11, 12, 13, 14];
const OB: Record<string, number[][]> = {
  "UPN 260": [[1720, 1720, 1660, 1600, 1540, 1480, 1420, 1290, 1150, 1010, 880, 762, 660, 574, 502, 441, 390], [1440, 1170, 904, 683, 521, 406, 324, 218, 156, 118, 91.5, 73.2, 59.9, 49.9, 42.2, 36.2, 31.3], [1450, 1280, 1170, 1090, 1030, 987, 954, 901, 850, 793, 727, 656, 586, 521, 463, 413, 369]],
  "UPN 200": [[1140, 1110, 1060, 1010, 957, 901, 843, 721, 604, 501, 417, 349, 295, 251, 217, 189, 165], [890, 673, 483, 349, 260, 199, 157, 105, 74.8, 55.9, 43.4, 34.7, 28.3, 23.6, 19.9, 17.0, 14.8], [918, 814, 748, 704, 673, 647, 622, 568, 505, 438, 376, 322, 276, 238, 207, 182, 160]],
};
for (const [nome, t] of Object.entries(OB)) Ls.forEach((L, i) => {
  const m = astaUPN({ profilo: nome, acciaio: "S355", NEd: 1e6, L0: L }).instabilita!.modi;
  t.forEach((r, j) => ok(rel(m[j].Nb * 1.05, r[i], 0.012), `${nome} L ${L} modo ${m[j].modo}: ${m[j].Nb * 1.05} Orange Book ${r[i]}`));
});

// 5) Ncr,TF annulla il determinante del problema accoppiato i0² (N − Ny)(N − NT) − N² y0² = 0, ed è la radice minore.
{
  const p = profiloUPN("UPN 160"), c = carichiCritici(p, 4000), F = (N: number) => c.i0 ** 2 * (N - c.Ny) * (N - c.NT) - N * N * p.ym ** 2;
  ok(Math.abs(F(c.NTF)) < 1e-6 * c.i0 ** 2 * c.Ny * c.NT && c.NTF < Math.min(c.Ny, c.NT), "determinante flesso-torsionale");
  // Mcr con momento uniforme: Mcr² = Ncr,z · Ncr,T · i0².
  const lt = astaUPN({ profilo: "UPN 160", MEd: 5, Llt: 4 }).svergolamento!;
  ok(rel(lt.Mcr, Math.sqrt(c.Nz * c.NT) * c.i0 / 1e6, 1e-9), "Mcr");
}

// 6) Conto a mano, UPN 200 S275, N = 100 kN, My = 20 kNm, Mz = 2 kNm, V = 80 kN con i valori di catalogo (A 32,2 cm², Wy 191, Wz 27,0 cm³):
// σ = 31,06 + 104,71 + 74,07 = 209,84 N/mm²; fd = 261,90 → 0,801. Av = 3220 − 1725 + 20 × 11,5 = 1725 mm² → Vc = 260,8 kN; 0,5 Vc > V.
{
  const r = astaUPN({ profilo: "UPN 200", NEd: 100, MEd: 20, Mz: 2, VEd: 80 });
  ok(rel(r.sfruttamento, 0.801, 6e-3) && rel(r.sezione.Vc, 260.8, 3e-3) && r.sezione.rho === 0, `sezione ${r.sfruttamento} ${r.sezione.Vc}`);
  ok(r.avvisi.some((x: string) => x.includes("centro di taglio")), "avviso del centro di taglio");
  // V = 200 kN: ρ = (400/260,8 − 1)² = 0,285.
  ok(rel(astaUPN({ profilo: "UPN 200", MEd: 20, VEd: 200 }).sezione.rho, 0.285, 0.02), "ρ");
  // Torsione 0,3 kNm: τ = 0,3e6 × 11,5/11,9e4 = 28,99; τRd = 151,21; Vpl,T = 260,8 √(1 − 28,99/189,0) = 240,0 kN.
  const t = astaUPN({ profilo: "UPN 200", VEd: 80, Tt: 0.3 }).torsione!;
  ok(rel(t.tau, 28.99, 1e-3) && rel(t.VplT, 240.0, 3e-3), `torsione ${t.tau} ${t.VplT}`);
  // Trazione con 2 fori da 22: Anet = 3220 − 2 × 22 × 11,5 = 2714; Nu = 0,9 × 2714 × 430/1250 = 840,3; Npl = 843,3.
  const z = astaUPN({ profilo: "UPN 200", NEd: -400, fori: 2, d0: 22 }).trazione!;
  ok(rel(z.Nu, 840.3, 4e-3) && rel(z.Nt, 840.3, 4e-3), "trazione " + z.Nu);
  // Presso-flessione: somma dei tre termini rifatta dai valori intermedi.
  const s = astaUPN({ profilo: "UPN 200", NEd: 100, MEd: 10, Mz: 1, L0: 3, Llt: 3 }), [y, zz] = s.instabilita!.modi, q = s.sezione;
  const atteso = 100 / s.instabilita!.Nb + 10 / (s.svergolamento!.chi * q.Mc * (1 - 100 / y.Ncr)) + 1 / (q.Mcz * (1 - 100 / zz.Ncr));
  ok(rel(s.pressoInflessione!.sfruttamento, atteso, 1e-9) && s.sfruttamento >= atteso, "presso-flessione");
}
ok(errore(() => astaUPN({ profilo: "UPN 210" })).includes("non in archivio"), "fuori archivio");
{ const d = datiProfilo("UPN 200")!; ok(d.A === 32.2 && d.I === 1910 && d.h === 200 && d.b === 75, "dati per il modello"); }
console.log("Prove degli UPN superate.");
