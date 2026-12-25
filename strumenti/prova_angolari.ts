// Prove degli angolari (app/angolari_acciaio.js, archivio app/profili_angolari.js). Valori attesi da conti a mano o da fonti citate.
import { proprietaL, nomeAngolare, angolare, classificaAngolare, betaAngolare, astaAngolare, assiPrincipali, criticoAngolare, tauAngolare, criticoFlessioneAngolare, areaEfficaceAngolare, efficaceFlessa, moduloEfficaceAngolare } from "../app/angolari_acciaio.js";
import { parteSporgente } from "../app/classe4.js";
import { CATALOGO_ANGOLARI } from "../app/profili_angolari.js";
import { datiProfilo } from "../app/progetto.js";

const ok = (v: unknown, m: string) => { if (!v) throw new Error(m); };
const rel = (a: number, b: number, tol = 1e-4) => Math.abs(a / b - 1) <= tol;

// Nomi
ok(nomeAngolare("L 100x10")?.nome === "L 100x10" && nomeAngolare("L100x100x10")?.nome === "L 100x10" && nomeAngolare("L 45x4,5")?.nome === "L 45x4,5", "nomi");
ok(nomeAngolare("IPE 300") === null, "nome non valido");
ok(nomeAngolare("L 150x100x10")?.nome === "L 150x100x10" && nomeAngolare("L150x100x10")?.b === 100, "nomi a lati disuguali");

// 1) Geometria: integrazione a griglia indipendente (celle quadrate, 3000 sul lato maggiore) della forma con raccordo r1 e punte r2.
function griglia({ h, b, t, r1, r2 }: { h: number; b: number; t: number; r1: number; r2: number }, n = 3000) {
  const nx = Math.round(n * b / Math.max(h, b)), ny = Math.round(n * h / Math.max(h, b)), dx = b / nx, dy = h / ny; let A = 0, Sx = 0, Sy = 0, Ixx = 0, Iyy = 0, Ixy = 0;
  for (let i = 0; i < nx; i++) { const x = (i + 0.5) * dx; for (let j = 0; j < ny; j++) { const y = (j + 0.5) * dy;
    let m = x <= t || y <= t;
    if (!m && x <= t + r1 && y <= t + r1 && (x - t - r1) ** 2 + (y - t - r1) ** 2 >= r1 * r1) m = true;
    if (m && x >= b - r2 && y >= t - r2 && y <= t && x > t && (x - (b - r2)) ** 2 + (y - (t - r2)) ** 2 > r2 * r2) m = false;
    if (m && y >= h - r2 && x >= t - r2 && x <= t && y > t && (y - (h - r2)) ** 2 + (x - (t - r2)) ** 2 > r2 * r2) m = false;
    if (m) { const a = dx * dy; A += a; Sx += a * y; Sy += a * x; Ixx += a * y * y; Iyy += a * x * x; Ixy += a * x * y; } } }
  const ey = Sy / A, ez = Sx / A, Iy = Ixx - A * ez * ez, Iz = Iyy - A * ey * ey, Iyz = Ixy - A * ey * ez;
  return { A, ez, Iy, Iv: (Iy + Iz) / 2 - Math.hypot((Iy - Iz) / 2, Iyz) };
}
for (const k of ["L 100x6", "L 45x3", "L 200x16", "L 150x100x10", "L 250x90x16"]) {
  const p = (CATALOGO_ANGOLARI as Record<string, any>)[k], a = proprietaL(p), g = griglia(p);
  ok(rel(a.A, g.A, 2e-4) && rel(a.ez, g.ez, 2e-4) && rel(a.Iy, g.Iy, 2e-4) && rel(a.Iv, g.Iv, 2e-4), "geometria " + k);
}
// Angolare a spigoli vivi 100 × 10, conto a mano: A = 1900; e = (1000 × 5 + 900 × 55)/1900 = 28,684;
// Iy = 100 × 10³/12 + 1000 × 23,6842² + 10 × 90³/12 + 900 × 26,3158² = 8333 + 560 942 + 607 500 + 623 269 = 1 800 044 mm⁴.
{ const a = proprietaL({ h: 100, b: 100, t: 10, r1: 0, r2: 0 }); ok(a.A === 1900 && rel(a.ez, 28.684, 1e-4) && rel(a.Iy, 1800044, 1e-5), "spigoli vivi " + a.Iy); }

// 2) Catalogo contro geometria, per tutti i 192 angolari. A, e, i entro l'1,1 %; I e Wel entro il 2,5 %.
// Il catalogo dà Iv un po' minore della geometria (da +0,6 a +1,9 %; fino a +2,4 % negli L 250 e L 300, dove anche A differisce
// fino all'1,1 %): le verifiche usano i valori di catalogo, a favore di sicurezza. Unica eccezione: L 200x16, Iy di catalogo 2430 cm⁴
// contro 2341 della geometria; Iu + Iv di catalogo = 3740 + 960 = 4700 = 2 × 2350, quindi 2430 è un refuso della fonte.
for (const [nome, p] of Object.entries(CATALOGO_ANGOLARI) as [string, any][]) {
  if (p.h !== p.b) continue;
  const g = proprietaL(p), c = p.cat;
  const calc: [string, number, number][] = [["A", g.A / 100, 0.011], ["e", g.ez / 10, 0.011], ["iy", g.iy / 10, 0.011], ["iv", g.iv / 10, 0.011],
    ["Iy", g.Iy / 1e4, 0.025], ["Iu", g.Iu / 1e4, 0.025], ["Iv", g.Iv / 1e4, 0.025], ["Wely", g.Wely / 1e3, 0.025]];
  for (const [k, v, tol] of calc) {
    if (nome === "L 200x16" && k === "Iy") { ok(Math.abs((c.Iu + c.Iv) / 2 / v - 1) < 0.005, "L 200x16: Iy da Iu + Iv"); continue; }
    ok(Math.abs(v / c[k] - 1) <= tol, `${nome}: ${k} geometria ${v} catalogo ${c[k]}`);
  }
}
// Lati disuguali (32 profili): tutte le grandezze, anche tan α, entro lo 0,7 % o mezza unità dell'ultima cifra stampata.
const passoCifra = (b: number) => { const s = String(b); if (s.includes(".")) return 10 ** -(s.split(".")[1].length); return 10 ** Math.max(0, Math.floor(Math.log10(b)) - 2); };
let disuguali = 0;
for (const [nome, p] of Object.entries(CATALOGO_ANGOLARI) as [string, any][]) {
  if (p.h === p.b) continue;
  disuguali++;
  const g = proprietaL(p), c = { ...p.cat };
  const calc: Record<string, number> = { A: g.A / 100, ez: g.ez / 10, ey: g.ey / 10, Iy: g.Iy / 1e4, Iz: g.Iz / 1e4, Iu: g.Iu / 1e4, Iv: g.Iv / 1e4, iy: g.iy / 10, iz: g.iz / 10, iu: g.iu / 10, iv: g.iv / 10, Wely: g.Wely / 1e3, Welz: g.Welz / 1e3, tana: g.tana };
  // Raggi d'inerzia confrontati con √(I/A) del catalogo: alcuni stampati sono sbagliati (L 200x100x14 iz 2,70 contro √(282/40,3) = 2,645).
  for (const k of ["iy", "iz", "iu", "iv"]) c[k] = Math.sqrt(c["I" + k.slice(1)] / c.A);
  for (const [k, v] of Object.entries(calc)) ok(Math.abs(v - c[k]) <= Math.max(0.007 * c[k], 0.5 * passoCifra(c[k]) * 1.001), `${nome}: ${k} geometria ${v} catalogo ${c[k]}`);
}
ok(disuguali === 32 && Object.keys(CATALOGO_ANGOLARI).length === 224, "192 angolari uguali e 32 disuguali");

// 3) Classe (Tab. 4.2.V), S275 ε = 0,92442: L 100x10: h/t = 10 ≤ 13,87 e (b + h)/2t = 10 ≤ 10,63 → classe 3.
// L 100x6: h/t = 16,67 > 13,87 → classe 4.
ok(classificaAngolare(angolare("L 100x10"), "S275").classe === 3 && classificaAngolare(angolare("L 100x6"), "S275").classe === 4, "classi");

// 4) Trazione con 2 bulloni: esempio A5.1 di Bernuzzi (pagg. 144-145), L 120x10 S235, d0 = 17, p1 = 70.
// β2 = 0,4 + 0,3 (70/17 − 2,5)/2,5 = 0,59412 (libro 0,594). Col libro, A = 2318: Nu = 0,59412 × 2148 × 360/1,25 = 367,5 kN (libro 367,5).
// Con l'area di catalogo, A = 2320: Nu = 0,59412 × 2150 × 288 = 367,88 kN; Npl = 2320 × 235/1,05 = 519,24 kN; NEd = 350 → 0,95140.
ok(rel(betaAngolare(2, 70, 17), 0.59412, 1e-4) && rel(betaAngolare(2, 70, 17) * (2318 - 170) * 360 / 1.25 / 1000, 367.5, 2e-4), "esempio A5.1");
{
  const r = astaAngolare({ profilo: "L 120x10", acciaio: "S235", NEd: -350, bulloni: 2, d0: 17, p1: 70 });
  ok(rel(r.trazione!.Nu, 367.88, 1e-4) && rel(r.trazione!.Npl, 519.24, 1e-4) && rel(r.sfruttamento, 350 / 367.88, 1e-4), "trazione 2 bulloni");
}
ok(betaAngolare(2, 30, 17) === 0.4 && betaAngolare(3, 100, 17) === 0.7 && rel(betaAngolare(3, 63.75, 17), 0.6, 1e-9), "β fuori e dentro l'intervallo");
// Un bullone, L 50x5 S275, d0 = 13, e2 = 25: Nu = 2 (25 − 6,5) × 5 × 430/1,25 = 63,64 kN.
ok(rel(astaAngolare({ profilo: "L 50x5", NEd: -50, bulloni: 1, d0: 13, e2: 25 }).trazione!.Nu, 63.64, 1e-4), "trazione 1 bullone");

// 5) Compressione: L 100x10 S275, L0 = 2 m, A = 1920 mm², Iv = 73·10⁴ mm⁴ (catalogo).
// Ncr = π² × 210 000 × 730 000/2000² = 378,25 kN; λ̄ = √(1920 × 275/378 253) = 1,18148; curva b:
// Φ = 0,5 [1 + 0,34 (1,18148 − 0,2) + 1,18148²] = 1,36480; χ = 0,48828; Nb,Rd = 0,48828 × 1920 × 275/1,05 = 245,53 kN.
{
  const r = astaAngolare({ profilo: "L 100x10", NEd: 200, L0: 2 });
  ok(rel(r.instabilita!.Ncr, 378.25, 1e-4) && rel(r.instabilita!.chi, 0.48828, 1e-4) && rel(r.instabilita!.Nb, 245.53, 1e-4), "compressione");
}
// Classe 4: L 100x6 S275, λp = 16,667/(28,4 × 0,92442 × √0,43) = 0,96812; ρ = (0,96812 − 0,188)/0,96812² = 0,83235;
// Aeff = 1180 − 2 × 0,16765 × 600 = 978,8 mm²; Nc,Rd = 978,8 × 275/1,05 = 256,36 kN.
// Lo sfruttamento è maggiore di N/Nc,Rd perché si aggiunge N eN (vedi la parte 8).
{ const e = areaEfficaceAngolare(angolare("L 100x6"), Math.sqrt(235 / 275)), r = astaAngolare({ profilo: "L 100x6", NEd: 100 }); ok(rel(e.Aeff * 275 / 1050, 256.36, 2e-4) && r.sfruttamento > 100 / 256.36, "classe 4"); }
// Lati disuguali compresso: L 150x100x10 S275, L0 = 1,5 m, A = 2420 mm², Iv = 114·10⁴ mm⁴ (catalogo).
// Classe: h/t = 15 > 15ε = 13,87 → classe 4. Ala lunga λp = 15/(28,4 × 0,92442 × √0,43) = 0,87131, ρ = (0,87131 − 0,188)/0,87131² = 0,90006;
// ala corta λp = 0,58087 ≤ 0,748 → ρ = 1. Aeff = 2420 − 0,09994 × 1500 = 2270,1 mm².
// Ncr = π² × 210 000 × 1 140 000/1500² = 1050,13 kN; λ̄ = √(2270,1 × 275/1 050 126) = 0,77102; Φ = 0,89431; χ = 0,74215;
// Nb,Rd = 0,74215 × 2270,1 × 275/1,05 = 441,25 kN.
{
  const r = astaAngolare({ profilo: "L 150x100x10", NEd: 300, L0: 1.5 });
  const v = r.instabilita!.modi[0]; ok(r.sezione.classe === 4 && rel(v.Ncr, 1050.13, 1e-5) && rel(v.chi, 0.74215, 1e-4) && rel(v.Nb, 441.25, 1e-4), "lati disuguali compresso " + v.Nb);
}
{ let m = ""; try { angolare("L 999x9"); } catch (e) { m = (e as Error).message; } ok(m.includes("non in archivio"), "angolare sconosciuto"); }
// Nel modello: A e Iy di catalogo.
{ const q = datiProfilo("L 100x10"); ok(q && q.A === 19.2 && q.I === 177 && q.angolare, "angolare nel modello"); }
// Lati disuguali bullonati, 2 bulloni d0 = 17, p1 = 70 (β2 = 0,59412). UNI EN 1993-1-8 §3.10.3: sull'ala minore si usa l'area netta
// dell'angolare equivalente a lati uguali. L 150x100x10 (r1 = 12, r2 = 6): Aeq = 100 × 10 + 90 × 10 + (1 − π/4)(12² − 2 × 6²) = 1915,45 mm²;
// Anet = 1745,45; Nu = 0,59412 × 1745,45 × 430/1,25 = 356,73 kN. Sull'ala maggiore Anet = 2420 − 170 = 2250; Nu = 459,85 kN.
{
  const base = { profilo: "L 150x100x10", NEd: -100, bulloni: 2, d0: 17, p1: 70 }, min = astaAngolare({ ...base, ala: 100 }), mag = astaAngolare({ ...base, ala: 150 });
  ok(rel(min.trazione!.Nu, 356.73, 1e-4) && rel(mag.trazione!.Nu, 459.85, 1e-4), `disuguali bullonati ${min.trazione!.Nu} ${mag.trazione!.Nu}`);
  ok(astaAngolare(base).trazione!.Nu === min.trazione!.Nu, "senza indicazione si prende l'ala minore");
  let m = ""; try { astaAngolare({ ...base, ala: 120 }); } catch (e) { m = (e as Error).message; } ok(m.includes("l'ala collegata"), "ala inesistente");
  // Saldato sull'ala minore, §4.13(3): Nt = 1915,45 × 275/1,05 = 501,67 kN.
  ok(rel(astaAngolare({ profilo: "L 150x100x10", NEd: -100, ala: 100 }).trazione!.Nt, 501.67, 1e-4), "saldato sull'ala minore");
}
// Lati disuguali teso saldato: Npl = 2420 × 275/1,05 = 633,81 kN.
ok(rel(astaAngolare({ profilo: "L 150x100x10", NEd: -300 }).trazione!.Npl, 633.81, 1e-4), "lati disuguali teso");

// 6) Instabilità torsionale: Orange Book, «Equal / Unequal leg angles - L - S355 - Axial compression», righe T (γM1 = 1, curva b, NT = G It/i0²),
// profili di classe 3 o migliore in S355; oltre 16 mm di spessore là si usa fy = 345.
for (const [nome, T, fy] of [["L 100x18", 1090, 345], ["L 100x15", 920, 355], ["L 100x12", 715, 355], ["L 100x11", 643, 355], ["L 150x100x14", 1000, 355]] as [string, number, number][]) {
  const p = angolare(nome), lam = Math.sqrt(p.A * fy / criticoAngolare(p, 1000).NT), Phi = 0.5 * (1 + 0.34 * (lam - 0.2) + lam * lam), Nb = p.A * fy / 1000 / (Phi + Math.sqrt(Phi * Phi - lam * lam));
  ok(rel(Nb, T, 0.006), `torsionale ${nome}: ${Nb} Orange Book ${T}`);
}
// Lati uguali: l'equazione cubica ridà la formula chiusa (7.32) di Bernuzzi, con y0 = distanza spigolo medio - baricentro; il modo v resta separato.
for (const [nome, L] of [["L 100x12", 500], ["L 100x12", 3000], ["L 200x20", 800]] as [string, number][]) {
  const p = angolare(nome), w = assiPrincipali(p), c = criticoAngolare(p, L), q = w.S.u ** 2 / w.i02, r = c.NT / c.Nu, be = 1 - q;
  const NTF = c.Nu / (2 * be) * (1 + r - Math.sqrt((1 - r) ** 2 + 4 * q * r));
  ok(Math.abs(w.S.v) < 1e-3 && rel(Math.abs(w.S.u), Math.SQRT2 * (w.ey - p.t / 2), 1e-6), "centro di taglio " + nome);
  ok(rel(c.NTF, Math.min(NTF, c.Nv), 1e-6), `cubica ${nome} L ${L}: ${c.NTF} ${NTF} ${c.Nv}`);
}
// In un'asta corta e sottile decide il modo flesso-torsionale; in una lunga quello attorno a v.
ok(astaAngolare({ profilo: "L 100x10", NEd: 200, L0: 0.4 }).instabilita!.modo === "flesso-torsionale" && astaAngolare({ profilo: "L 100x10", NEd: 200, L0: 2 }).instabilita!.modo === "v", "modo che decide");

// 7) Flessione. Formula generale con Iy, Iz, Iyz (senza passare dagli assi principali): σ = [(My Iz − Mz Iyz) z + (Mz Iy − My Iyz) y]/(Iy Iz − Iyz²).
for (const nome of ["L 100x12", "L 150x100x14", "L 200x100x16"]) for (const [My, Mz] of [[5, 0], [0, 3], [5, 3]]) {
  const p = angolare(nome), q = proprietaL(p), D = q.Iy * q.Iz - q.Iyz ** 2, V = [[0, 0], [p.b, 0], [p.b, p.t], [p.t, p.t], [p.t, p.h], [0, p.h]];
  const s = Math.max(...[1, -1].flatMap((g) => V.map(([y, z]) => Math.abs((My * q.Iz - g * Mz * q.Iyz) * (z - q.ez) + (g * Mz * q.Iy - My * q.Iyz) * (y - q.ey)) * 1e6 / D)));
  const r = astaAngolare({ profilo: nome, MEd: My, Mz });
  ok(rel(r.flessione!.sigmaM, s, 1e-9) && rel(r.sfruttamento, s / (275 / 1.05), 1e-9), `flessione ${nome} ${My} ${Mz}: ${r.flessione!.sigmaM} ${s}`);
}
// Conto a mano, angolare 100 × 10 a spigoli vivi (raggi nulli): e = 28,684, Iy = Iz = 1 800 044, Iyz = 1000 × (50 − e)(5 − e) + 900 × (5 − e)(55 − e)
// = −504 848 − 560 942 = −1 065 790 mm⁴. My = 1 kNm: D = Iy² − Iyz² = 2,10425·10¹²; alla punta dell'ala verticale (0; 100): σ = 10⁶ [Iy × 71,316 − Iyz × (−28,684)]/D
// = (128 372 000 − 30 571 100)·10⁶/2,10425·10¹² = 46,48 N/mm²; in (10; 100) = (128 372 000 − 19 913 200)·10⁶/D = 51,54 N/mm², il massimo.
{
  const w = assiPrincipali({ h: 100, b: 100, t: 10, r1: 1e-9, r2: 0, cat: { It: 6.67 } }), s = w.vertici.map((q: any) => Math.abs(w.dv[1] * q.v / w.Iu + w.du[1] * q.u / w.Iv) * 1e6);
  ok(rel(w.Iyz, -1065790, 1e-4) && rel(Math.max(...s), 51.54, 3e-4), "spigoli vivi in flessione " + Math.max(...s));
}
// zj della (8.13) di Bernuzzi rifatto con una griglia di celle da 0,2 mm (raccordo e punte compresi): entro lo 0,1 %.
for (const nome of ["L 250x90x16", "L 150x100x10"]) {
  const p = angolare(nome), w = assiPrincipali(p), { h, b, t, r1, r2 } = p, d = 0.2; let K = 0;
  for (let i = 0; i < b / d; i++) for (let j = 0; j < h / d; j++) {
    const x = (i + 0.5) * d, y = (j + 0.5) * d; let m = x < t || y < t;
    if (!m && x < t + r1 && y < t + r1 && (x - t - r1) ** 2 + (y - t - r1) ** 2 > r1 * r1) m = true;
    if (m && ((x > b - r2 && y > t - r2 && (x - b + r2) ** 2 + (y - t + r2) ** 2 > r2 * r2) || (y > h - r2 && x > t - r2 && (y - h + r2) ** 2 + (x - t + r2) ** 2 > r2 * r2))) m = false;
    if (m) { const Y = x - w.ey, Z = y - w.ez, u = Y * w.du[0] + Z * w.du[1], v = Y * w.dv[0] + Z * w.dv[1]; K += v * (u * u + v * v) * d * d; }
  }
  const zj = w.S.v - K / (2 * w.Iu); ok(rel(w.zj, zj, 1e-3), `zj ${nome}: ${w.zj} griglia ${zj}`);
}
// L'indice di monosimmetria dell'Orange Book ha la stessa definizione, ψa = 2 zj/t, ma i valori stampati sono dal 2 al 9 % minori dei nostri
// (di più nelle ali spesse; causa non trovata). Il nostro |zj| è maggiore, quindi Mcr è minore: a favore di sicurezza.
for (const [nome, psi] of [["L 250x90x16", 11.2], ["L 200x100x16", 8.05], ["L 200x100x10", 13.5], ["L 150x100x14", 5.34], ["L 150x100x10", 7.71], ["L 150x90x12", 7.16], ["L 140x90x10", 7.52]] as [string, number][]) {
  const p = angolare(nome), v = 2 * Math.abs(assiPrincipali(p).zj) / p.t; ok(v >= psi && v < 1.09 * psi, `ψa ${nome}: ${v} Orange Book ${psi}`);
}
ok(Math.abs(assiPrincipali(angolare("L 100x10")).zj) < 1e-3, "zj nullo per i lati uguali");
// Mcr dei lati uguali: (π/L) √(E Iv G It). L 100x12, L = 3 m: Iv = 85,7·10⁴, It = 11,8·10⁴ mm⁴ → √(1,7997·10¹¹ × 9,5307·10⁹) × π/3000 = 43,37 kNm.
ok(rel(criticoFlessioneAngolare(angolare("L 100x12"), 3000).Mcr / 1e6, 43.37, 1e-3), "Mcr");
// Taglio: il flusso nell'ala h riequilibra V (entro il 5 %: linea media con le inerzie vere), quello nell'ala b ha risultante nulla (centro di taglio allo spigolo).
for (const nome of ["L 100x10", "L 150x100x10"]) { const q = tauAngolare(angolare(nome), 1e4); ok(rel(q.Fh, 1e4, 0.05) && q.Fb < 300 && q.tau > 1e4 / (angolare(nome).h * 10), `taglio ${nome} ${JSON.stringify(q)}`); }
// Presso-flessione: i tre termini rifatti dai valori intermedi.
{
  const r = astaAngolare({ profilo: "L 100x12", NEd: 50, MEd: 2, L0: 2, Llt: 2 }), i = r.instabilita!, w = r.flessione!.proprieta, fd = 275 / 1.05 / 1e6;
  const atteso = 50 / i.Nb + r.flessione!.Mu / (r.svergolamento!.chi * w.Wu * (1 - 50 / i.Nu) * fd) + r.flessione!.Mv / (w.Wv * (1 - 50 / i.modi[0].Ncr) * fd);
  ok(rel(r.pressoInflessione!.sfruttamento, atteso, 1e-9) && r.sfruttamento >= atteso - 1e-12, "presso-flessione");
}

// 8) Classe 4 inflessa e presso-inflessa, Bernuzzi Tab. 12.4b e pagg. 309-314.
// Tabella: kσ nei punti stampati (compressione massima alla punta: 0,43 · 0,57 · 0,85; alla radice: 0,43 · 1,7 · 23,8).
const kp = (sa: number, sb: number) => parteSporgente({ c: 100, t: 5, eps: 1, sa, sb }).k!;
ok(rel(kp(1, 1), 0.43, 1e-9) && rel(kp(0, 1), 0.57, 1e-9) && rel(kp(-1, 1), 0.85, 1e-9) && rel(kp(1, 0.999999), 0.43, 4e-3) && rel(kp(1, 0), 1.7, 1e-9) && rel(kp(1, -0.9999), 23.8, 1e-3), "kσ della Tab. 12.4b");
{ const x = parteSporgente({ c: 100, t: 5, eps: 1, sa: -1, sb: -2 }); ok(x.rho === 1 && x.da === x.a, "parte tutta tesa: niente di inattivo"); }
// A mano, L 200x100x10 S355 (ε = 0,81362, r1 = 15): c = 200 − 10 − 15 = 175 mm, c/t = 17,5 > 14ε = 11,39. Con ψ = −0,49595 a fine iterazione:
// kσ = 0,57 + 0,10415 + 0,01722 = 0,69137; λp = 17,5/(28,4 × 0,81362 × 0,83148) = 0,91085; ρ = 0,72285/0,82964 = 0,8713;
// bc = 175/1,49595 = 116,98 mm; inattivi (1 − 0,87128) × 116,98 = 15,06 mm alla punta.
{
  const r = astaAngolare({ profilo: "L 200x100x10", acciaio: "S355", MEd: 10 }), e = r.flessione!.efficace!;
  ok(r.flessione!.classe === 4 && rel(e.ah.psi, -0.49595, 1e-4) && rel(e.ah.lp, 0.91085, 1e-4) && rel(e.ah.rho, 0.8713, 1e-4) && rel(e.persaH, 15.06, 1e-3) && e.ab === null, "conto a mano della parte inattiva");
}
// Algoritmo indipendente: celle da 0,25 mm (raccordo e punte compresi), inerzie sommate, ψ e parti inattive rifatti da zero, partendo dalla sezione lorda.
function aCelle(nome: string, eps: number, My: number, Mz: number) {
  const { h, b, t, r1, r2 } = angolare(nome), d = 0.25, celle: number[][] = [];
  for (let i = 0; i < b / d; i++) for (let j = 0; j < h / d; j++) {
    const x = (i + 0.5) * d, y = (j + 0.5) * d; let m = x < t || y < t;
    if (!m && x < t + r1 && y < t + r1 && (x - t - r1) ** 2 + (y - t - r1) ** 2 > r1 * r1) m = true;
    if (m && ((x > b - r2 && y > t - r2 && (x - b + r2) ** 2 + (y - t + r2) ** 2 > r2 * r2) || (y > h - r2 && x > t - r2 && (y - h + r2) ** 2 + (x - t + r2) ** 2 > r2 * r2))) m = false;
    if (m) celle.push([x, y]);
  }
  const c0 = t + r1; let via = [[h, h], [b, b]], sig = (_y: number, _z: number) => 0, ris = [0, 0, 0];
  for (let giro = 0; giro < 40; giro++) {
    let A = 0, Sy = 0, Sz = 0, yy = 0, zz = 0, yz = 0;
    for (const [y, z] of celle) { if ((y < t && z > via[0][0] && z < via[0][1]) || (z < t && y > via[1][0] && y < via[1][1])) continue; A++; Sy += y; Sz += z; yy += y * y; zz += z * z; yz += y * z; }
    const gy = Sy / A, gz = Sz / A, a = d * d, Iyy = (zz - A * gz * gz) * a, Izz = (yy - A * gy * gy) * a, Iyz = (yz - A * gy * gz) * a, D = Iyy * Izz - Iyz * Iyz;
    const ky = (My * Izz - Mz * Iyz) / D, kz = (Mz * Iyy - My * Iyz) / D; sig = (y, z) => ky * (z - gz) + kz * (y - gy);
    // equilibrio della sezione ridotta: risultante nulla e momenti My, Mz
    ris = [0, 0, 0]; for (const [y, z] of celle) { if ((y < t && z > via[0][0] && z < via[0][1]) || (z < t && y > via[1][0] && y < via[1][1])) continue; const q = sig(y, z) * a; ris[0] += q; ris[1] += q * (z - gz); ris[2] += q * (y - gy); }
    via = [[h, (l: number) => sig(t / 2, l)], [b, (l: number) => sig(l, t / 2)]].map(([l, g]: any) => {
      const c = l - c0, s0 = g(c0), s1 = g(l); if (c / t <= 14 * eps || Math.max(s0, s1) <= 0) return [l, l];
      const su = s1 >= s0, psi = su ? s0 / s1 : s1 / s0, k = su ? 0.57 - 0.21 * psi + 0.07 * psi ** 2 : psi >= 0 ? 0.578 / (psi + 0.34) : psi > -1 ? 1.7 - 5 * psi + 17.1 * psi ** 2 : 23.8;
      const lp = c / t / 28.4 / eps / Math.sqrt(k), rho = lp > 0.748 ? (lp - 0.188) / lp ** 2 : 1, bc = psi < 0 ? c / (1 - psi) : c;
      return su ? [l - (1 - rho) * bc, l] : [c0 + rho * bc, c0 + bc];
    });
  }
  return { max: Math.max(...[[0, 0], [b, 0], [b, t], [t, t], [t, h], [0, h]].map(([y, z]) => Math.abs(sig(y, z)))), via, ris };
}
for (const [nome, acc, fy] of [["L 200x12", "S355", 355], ["L 250x90x12", "S355", 355], ["L 200x100x10", "S275", 275]] as [string, string, number][]) for (const [My, Mz] of [[1, 0], [-1, 0], [0.7, 0.7], [-0.7, -0.7]]) {
  const eps = Math.sqrt(235 / fy), g = aCelle(nome, eps, My * 1e6, Mz * 1e6), e = efficaceFlessa(angolare(nome), eps, My * 1e6, Mz * 1e6), dove = `${nome} ${acc} ${My} ${Mz}: `;
  ok(rel(e.sigma, g.max, 0.01), dove + `σ ${e.sigma} celle ${g.max}`);
  ok(Math.abs(e.persaH - (g.via[0][1] - g.via[0][0])) < 0.6 && Math.abs(e.persaB - (g.via[1][1] - g.via[1][0])) < 0.6, dove + `inattivi ${e.persaH} ${e.persaB} celle ${g.via}`);
  ok(Math.abs(g.ris[0]) < 1 && Math.abs(g.ris[1] - My * 1e6) < 10 && Math.abs(g.ris[2] - Mz * 1e6) < 10, dove + "equilibrio " + g.ris);
}
// Senza parti inattive si ritrova la sezione lorda; con ε enorme nessuna ala è snella. Weff ≤ Wel, e uguale per le ali non snelle.
for (const nome of ["L 200x12", "L 200x100x10"]) {
  const p = angolare(nome), w = assiPrincipali(p), eps = Math.sqrt(235 / 355);
  ok(rel(moduloEfficaceAngolare(p, 10, "u"), w.Wu, 1e-9) && rel(moduloEfficaceAngolare(p, 10, "v"), w.Wv, 1e-9), "sezione lorda " + nome);
  ok(moduloEfficaceAngolare(p, eps, "u") < w.Wu && moduloEfficaceAngolare(p, eps, "v") <= w.Wv * (1 + 1e-9), "Weff ≤ Wel " + nome);
}
// Presso-flessione di classe 4: L 200x16 S355, ali non snelle in flessione ma classe 4 in compressione. λp = 12,5/(28,4 × 0,81362 × √0,43) = 0,82497,
// ρ = 0,63697/0,68058 = 0,93593: inattivi 12,81 mm per punta, cioè 205,1 mm² per ala. L'angolo della punta arrotondata (r2 = 9) già non c'è:
// (1 − π/4) r2² = 17,4 mm², col baricentro a 0,2234 r2 = 2,0 mm dai due lati. Il baricentro (e = 55,2 mm) va verso lo spigolo di
// [205,1 × (193,59 + 8 − 2 e) − 17,4 × (198,0 + 14,0 − 2 e)]/(A − 2 × 187,7) = 2,92 mm; con NEd = 100 kN nasce N eN = 0,292 kNm nei due piani,
// e σ = N/Aeff + σ(M + N eN), con Aeff = A − 2 × 205,1 come in compressione semplice (a favore di sicurezza).
{
  const nome = "L 200x16", p = angolare(nome), q = proprietaL(p), r = astaAngolare({ profilo: nome, acciaio: "S355", NEd: 100, MEd: 5 }), x = r.flessione!;
  const persa = (1 - 0.63697 / 0.68058) * 200 * 16, ang = (1 - Math.PI / 4) * p.r2 ** 2, g2 = 0.2234 * p.r2;
  const eN = (persa * (200 - persa / 32 + 8 - 2 * q.ey) - ang * (200 - g2 + 16 - g2 - 2 * q.ey)) / (q.A - 2 * (persa - ang));
  ok(rel(eN, 2.92, 2e-3), `eN a mano ${eN}`);
  ok(x.classe === 3 && x.efficace === null && rel(x.ecc.My, 0.1 * eN, 2e-3) && rel(x.ecc.Mz, x.ecc.My, 1e-5), `N eN: ${x.ecc.My} a mano ${0.1 * eN}`);
  const D = q.Iy * q.Iz - q.Iyz ** 2, V = [[0, 0], [200, 0], [200, 16], [16, 16], [16, 200], [0, 200]];
  const s = Math.max(...[1, -1].flatMap((g) => V.map(([y, z]) => { const My = g * 5 + 0.1 * eN, Mz = 0.1 * eN; return Math.abs((My * q.Iz - Mz * q.Iyz) * (z - q.ez) + (Mz * q.Iy - My * q.Iyz) * (y - q.ey)) * 1e6 / D; })));
  ok(rel(x.sigma, 1e5 / (p.A - 2 * persa) + s, 1e-3), `presso-flessione ${x.sigma} a mano ${1e5 / (p.A - 2 * persa) + s}`);
}
// Solo compressione in classe 4: resta N eN. L 200x16 S355, NEd = 100 kN: eN = 2,917 mm nei due piani, quindi attorno a v Mv = √2 × 100 × 2,917/1000
// = 0,4125 kNm e Mu = 0. Iv = 960,0·10⁴ mm⁴; il punto più lontano da v è lo spigolo, a √2 × 55,2 = 78,07 mm: σM = 0,4125·10⁶ × 78,07/960,0·10⁴ = 3,35;
// σN = 100 000/(6180 − 410,1) = 17,33; σ = 20,68 N/mm² → 20,68/338,1 = 0,0612.
{
  const c = { profilo: "L 200x16", acciaio: "S355", NEd: 100 }, r = astaAngolare(c), x = r.flessione!;
  ok(Math.abs(x.Mu) < 1e-4 && rel(x.Mv, 0.4125, 2e-3) && rel(x.sigma, 20.68, 2e-3) && rel(r.sfruttamento, 0.0612, 2e-3), `sola compressione: ${x.Mu} ${x.Mv} ${x.sigma} ${r.sfruttamento}`);
  for (const nome of ["L 200x16", "L 200x12", "L 150x100x10", "L 250x90x12"]) {   // nessun salto fra MEd = 0 e MEd piccolissimo
    const a = astaAngolare({ ...c, profilo: nome, L0: 1.5 }), b = astaAngolare({ ...c, profilo: nome, L0: 1.5, MEd: 1e-7 });
    ok(rel(a.sfruttamento, b.sfruttamento, 1e-5) && a.pressoInflessione!.sfruttamento > a.instabilita!.sfruttamento, "continuità " + nome);
  }
  // niente N eN: classe 3; classe 4 per il solo (b + h)/2t, con ρ = 1 (L 100x9 S275: 11,1 > 10,63 ma λp = 0,645); trazione
  for (const q of [{ profilo: "L 100x10", NEd: 100 }, { profilo: "L 100x9", NEd: 100 }, { profilo: "L 100x6", NEd: -100 }]) ok(astaAngolare(q).flessione === null, "niente N eN: " + q.profilo);
  ok(astaAngolare({ profilo: "L 100x9", NEd: 100 }).sezione.classe === 4, "L 100x9 di classe 4");
  ok(!astaAngolare(c).avvisi.some((v: string) => v.startsWith("Svergolamento") || v.startsWith("Flessione")), "avvisi della flessione solo con un momento scritto");
}
// Stabilità con ali snelle: i termini usano Aeff (in Nb,Rd) e Weff,u, Weff,v.
{
  const r = astaAngolare({ profilo: "L 200x12", acciaio: "S355", NEd: 80, MEd: 5, L0: 2, Llt: 2 }), i = r.instabilita!, x = r.flessione!, fd = 355 / 1.05 / 1e6;
  const atteso = 80 / i.Nb + x.Mu / (r.svergolamento!.chi * x.Wu * (1 - 80 / i.Nu) * fd) + x.Mv / (x.Wv * (1 - 80 / i.modi[0].Ncr) * fd);
  ok(x.classe === 4 && x.Wu < x.proprieta.Wu && rel(r.pressoInflessione!.sfruttamento, atteso, 1e-9), "stabilità di classe 4");
  ok(rel(r.svergolamento!.lam, Math.sqrt(x.Wu * 355 / (r.svergolamento!.Mcr * 1e6)), 1e-9), "λLT con Weff,u");
}
console.log("angolari: tutto a posto");
