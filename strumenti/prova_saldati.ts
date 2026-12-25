// Prove dei profili a I saldati su misura (app/saldati.js e app/verifiche_acciaio.js).
import { animaTaglio, curvaSaldato, curvaSaldatoLT, nomeSaldato, proprietaSaldato } from "../app/saldati.js";
import { astaAcciaio, astaCompressa, classifica, flessioneBiassiale, profilo, proprietaI, resistenzaSezione, torsionaliI, traveSvergolamento } from "../app/verifiche_acciaio.js";
import { datiProfilo, sezioneElemento } from "../app/progetto.js";

const ok = (v: unknown, m: string) => { if (!v) throw new Error(m); };
const rel = (a: number, b: number, tol = 1e-3) => Math.abs(a / b - 1) <= tol;
const errore = (g: () => unknown) => { try { g(); return ""; } catch (e) { return (e as Error).message; } };
const eps355 = Math.sqrt(235 / 355), fd = 355 / 1.05;

// 1) Nomi
ok(nomeSaldato("is 600 x 250 x 8,5 x 15")?.nome === "IS 600x250x8,5x15" && nomeSaldato("IS 1200x300x8x20")?.nome === "IS 1200x300x8x20", "nome");
for (const n of ["IPE 300", "IS 600x250x8", "IS 30x250x8x15", "IS 600x8x250x15", "IS 600x250x8x90", "30x50", "", undefined]) ok(nomeSaldato(n) === null, "non è un saldato: " + n);
ok(/IS 600x250x8x15/.test(errore(() => profilo("IS 600"))), "messaggio");

// 2) Proprietà. Bernuzzi, applicazione A5.2 (pag. 146): ali 340×16, anima 260×12 → A = 14 000 mm². Le altre contro l'integrazione numerica dei laminati con r = 0
// (entro il 3 per mille: senza raccordo il salto di larghezza fra anima e ali cade sul bordo di un tratto di integrazione); valori esatti a mano al punto 3
ok(proprietaSaldato(nomeSaldato("IS 292x340x12x16")!).A === 14000, "area A5.2");
for (const n of ["IS 600x250x8x15", "IS 292x340x12x16", "IS 1200x300x8x20"]) {
  const q = nomeSaldato(n)!, a = proprietaSaldato(q) as Record<string, number>, b = proprietaI(q) as Record<string, number>;
  for (const k of ["A", "Iy", "Iz", "Wely", "Welz", "Wply", "Wplz", "iy", "iz"]) ok(rel(a[k], b[k], 3e-3), `${n} ${k}: ${a[k]} ${b[k]}`);
}

// 3) IS 600x250x8x15 S355, conto a mano: hw = 570, A = 7500 + 4560 = 12 060 mm²; Iy = (250·600³ − 242·570³)/12 = 765 274 500 mm⁴; Wel = 2 550 915 mm³;
// Wpl = 3750·585 + 8·570²/4 = 2 193 750 + 649 800 = 2 843 550 mm³. ε = 0,8136: anima 71,25 fra 83 ε = 67,5 e 124 ε = 100,9 → classe 3; ali 121/15 = 8,07 fra 9 ε e 10 ε → 2.
// Taglio: hw/tw = 71,25 > 72 ε = 58,6; σE = 189 800 (8/570)² = 37,39; τcr = 5,34 × 37,39 = 199,6; λw = √(204,96/199,6) = 1,013; χw = 0,83/1,013 = 0,819;
// Vpl = 4560 × 355/(√3 × 1,05) = 890,1 kN; Vb = 0,819 × 890,1 = 729,1 kN. Mc = 2 550 915 × 338,1 = 862,5 kNm
{
  const n = "IS 600x250x8x15", p = profilo(n), c = classifica(n, "S355", { MEd: 1 });
  ok(p.A === 12060 && rel(p.Iy, 765274500, 1e-9) && rel(p.Wply, 2843550, 1e-9), "proprietà a mano");
  ok(c.anima.classe === 3 && c.ali.classe === 2 && c.classe === 3 && c.anima.c === 570 && c.ali.c === 121, "classi " + c.anima.classe + c.ali.classe);
  const r = resistenzaSezione(n, "S355", { MEd: 500, VEd: 300 });
  ok(rel(r.Vc, 729.1) && rel(r.Mc, 862.5) && rel(r.sfruttamento, 500 / 862.5), `V, M: ${r.Vc} ${r.Mc} ${r.sfruttamento}`);
  // taglio alto: ρ = (2·600/729,1 − 1)² = 0,4172; σ = 500·10⁶/2 550 915 = 196,0; 196,0/(0,5828 × 338,1) = 0,995
  const v = resistenzaSezione(n, "S355", { MEd: 500, VEd: 600 });
  ok(rel(v.rho, 0.4172, 2e-3) && rel(v.sfruttamento, 0.995, 2e-3), "M e V: " + v.rho + " " + v.sfruttamento);
  ok(v.avvisi.some((x: string) => x.startsWith("Anima snella")), "avviso irrigidimenti");
  // anima non snella: nessuna riduzione. IS 292x340x12x16 S235: 260/12 = 21,7 < 72; Vpl = 3120 × 235/(√3·1,05) = 403,2 kN
  ok(rel(resistenzaSezione("IS 292x340x12x16", "S235", { VEd: 10 }).Vc, 403.2), "anima tozza");
  ok(resistenzaSezione(n, "S355", { MEd: 1, VEd: 800 }).sfruttamento > 1, "oltre Vb non è verificata");
}
// Instabilità a taglio: λw = hw/(86,4 tw ε) con kτ = 5,34 (EN 1993-1-5, (5.5)), χw ≤ 1 e mai crescente con la snellezza, raccordo a 72 ε
for (const [hw, tw, fyk] of [[1300, 12, 275], [1160, 8, 355], [900, 10, 235]]) ok(rel(animaTaglio({ hw, tw, fyk }).lam, hw / (86.4 * tw * Math.sqrt(235 / fyk)), 2e-3), "λw");
{ let u = 1; for (let hw = 500; hw < 3000; hw += 10) { const x = animaTaglio({ hw, tw: 10, fyk: 235 }).chi; ok(x <= u && u - x < 0.02, "χw continuo a hw = " + hw); u = x; } }

// 4) Classe 4 inflessa: Weff contro un calcolo a strisce che non usa le formule del programma per baricentro e inerzia
function strisce(n: string, eps: number) {
  const { h, b, tw, tf } = nomeSaldato(n)!, hw = h - 2 * tf, c = (b - tw) / 2, la = c / tf / (28.4 * eps * Math.sqrt(0.43)), ra = la <= 0.748 ? 1 : (la - 0.188) / la ** 2, N = 40000, dy = h / N;
  let g = 0, W = 0;
  for (let k = 0; k < 50; k++) {
    const s1 = hw / 2 - g, s2 = -hw / 2 - g, psi = s2 / s1, ks = psi > -1 ? 7.81 - 6.29 * psi + 9.78 * psi * psi : 5.98 * (1 - psi) ** 2, l = hw / tw / (28.4 * eps * Math.sqrt(ks));
    const rho = l <= 0.673 ? 1 : Math.min(1, (l - 0.055 * (3 + psi)) / l ** 2), sup = hw / 2 - 0.4 * rho * s1, inf = g + 0.6 * rho * s1;
    let A = 0, S = 0, J = 0;
    for (let i = 0; i < N; i++) {
      const y = -h / 2 + (i + 0.5) * dy, x = y > hw / 2 ? tw + 2 * ra * c : y < -hw / 2 ? b : y > inf && y < sup ? 0 : tw;
      A += x * dy; S += x * y * dy; J += x * y * y * dy;
    }
    g = S / A; W = (J - A * g * g) / (h / 2 - g);
  }
  return W;
}
for (const n of ["IS 1200x300x8x20", "IS 500x400x10x10", "IS 1000x500x6x12"]) {
  const r = resistenzaSezione(n, "S355", { MEd: 100 }), W = strisce(n, eps355), p = profilo(n);
  ok(r.classe === 4 && rel(r.Weff!, W, 1e-3) && r.Weff! < p.Wely, `${n}: Weff ${r.Weff} contro ${W}`);
  ok(rel(r.sfruttamento, 100e6 / W / fd), n + " flessione");
}
// IS 1200x300x8x20 S355: prima iterazione a mano. Anima ψ = −1, kσ = 23,88 (23,9), λp = 145/(28,4 × 0,8136 × 4,887) = 1,284; ρ = (1,284 − 0,11)/1,284² = 0,712
{
  const r = resistenzaSezione("IS 1200x300x8x20", "S355", { NEd: 1000, MEd: 800, VEd: 100 }), p = profilo("IS 1200x300x8x20");
  // compressione: λp = 145/(56,8 × 0,8136) = 3,1377; ρ = (3,1377 − 0,22)/9,845 = 0,2964; Aeff = 21 280 − 0,7036 × 9280 = 14 750 mm²
  ok(rel(r.Aeff!, 14750) && rel(r.sfruttamento, (1000e3 / 14750 + 800e6 / r.Weff!) / fd), "N e M " + r.Aeff);
  // trazione con flessione: area lorda
  const t = resistenzaSezione("IS 1200x300x8x20", "S355", { NEd: -1000, MEd: 800 });
  ok(t.classe === 4 && t.Aeff === undefined && rel(t.sfruttamento, (1000e3 / p.A + 800e6 / t.Weff!) / fd), "trazione e M");
  // asse debole con ali di classe 4: IS 500x400x10x10 S355, c/t = 19,5: λp = 19,5/(28,4 × 0,8136 × 0,6557) = 1,2870; ρ = 1,0990/1,6564 = 0,6635; bef = 2 × 0,6635 × 195 + 10 = 268,8 mm;
  // Weff,z = 2 × 10 × 268,8³/12/200 = 161 800 mm³
  const z = flessioneBiassiale("IS 500x400x10x10", "S355", { Mz: 20 });
  ok(rel(z.sfruttamento, 20e6 / 161800 / fd, 3e-3), "Mz classe 4: " + z.sfruttamento);
}

// 5) Curve, Tab. 4.2.VIII e 4.2.IX(b), e aste compresse
ok(curvaSaldato(40, "y") + curvaSaldato(40, "z") + curvaSaldato(41, "y") + curvaSaldato(41, "z") === "bccd" && curvaSaldatoLT(500, 250) + curvaSaldatoLT(501, 250) === "cd", "curve");
const rid = (l: number, a: number) => { const F = 0.5 * (1 + a * (l - 0.2) + l * l); return 1 / (F + Math.sqrt(F * F - l * l)); };
{
  // IS 292x340x12x16 S235, L0 = 5 m: Iz = (32·340³ + 260·12³)/12 = 104 848 107 mm⁴; Ncr,z = π² 210 000 Iz/5000² = 8692 kN; λ̄ = √(14 000 × 235/8 692 000) = 0,615; curva c: χ = 0,776;
  // Nb = 0,776 × 14 000 × 223,8 = 2431 kN
  const a = astaCompressa("IS 292x340x12x16", "S235", { NEd: 1000, L0y: 5 }), z = a.assi[1], t = a.assi[2];
  ok(z.curva === "c" && a.assi[0].curva === "b" && rel(z.Ncr, 8692) && rel(z.chi, rid(0.6152, 0.49)) && rel(z.Nb, 2431, 2e-3), `asse z: ${z.Ncr} ${z.chi} ${z.Nb}`);
  // modo torsionale: It = (2·340·16³ + 260·12³)/3 = 1 078 187 mm⁴; Iw = Iz·276²/4 = 1,9967·10¹² mm⁶; i0² = (Iy + Iz)/A
  const p = profilo("IS 292x340x12x16"), It = 1078187, Iw = 104848107 * 276 ** 2 / 4, N = (210000 / 2.6 * It + Math.PI ** 2 * 210000 * Iw / 25e6) / ((p.Iy + p.Iz) / 14000) / 1000;
  ok(rel(torsionaliI(p).It, It, 1e-6) && rel(t.Ncr, N, 1e-6) && t.asse === "torsionale", "modo torsionale");
  // ali larghe e sottili, asta corta: governa il modo torsionale
  const s = astaCompressa("IS 200x400x10x12", "S235", { NEd: 1000, L0y: 5 });
  ok(s.Nb === s.assi[2].Nb && s.passi.at(-1)!.formula.includes("modo torsionale"), "governa la torsione");
  ok(astaCompressa("IPE 300", "S235", { NEd: 100, L0y: 5 }).assi.length === 2, "laminati come prima");
}
// Svergolamento con Weff (classe 4) e curva d: IS 1200x300x8x20 S355, L = 6 m
{
  const n = "IS 1200x300x8x20", p = profilo(n), W = strisce(n, eps355), It = (2 * 300 * 20 ** 3 + 1160 * 8 ** 3) / 3, Iw = p.Iz * 1180 ** 2 / 4, k = Math.PI ** 2 * 210000 * p.Iz / 36e6;
  const Mcr = k * Math.sqrt(Iw / p.Iz + 210000 / 2.6 * It / k), x = rid(Math.sqrt(W * 355 / Mcr), 0.76), r = traveSvergolamento(n, "S355", { MEd: 800, L: 6 });
  ok(r.curva === "d" && rel(r.Mb, x * W * fd / 1e6), `Mb ${r.Mb} contro ${x * W * fd / 1e6}`);
  // presso-flessione: i tre termini con Aeff, Weff,y e Weff,z
  const q = astaAcciaio({ profilo: n, acciaio: "S355", NEd: 500, MEd: 400, Mz: 10, VEd: 100, L0: 6, Llt: 6 }), pf = q.pressoInflessione!, Ny = Math.PI ** 2 * 210000 * p.Iy / 36e6, Nz = k;
  ok(rel(pf.t2, 400e6 / (x * W * (1 - 500e3 / Ny) * fd)) && rel(pf.t3, 10e6 / (p.Welz * (1 - 500e3 / Nz) * fd)) && rel(pf.t1, 500 / q.instabilita!.Nb) && q.sfruttamento >= pf.sfruttamento, "presso-flessione");
  const T = astaAcciaio({ profilo: n, acciaio: "S355", MEd: 100, VEd: 50, Tt: 0.5 });
  ok(rel(T.torsione!.tau, 0.5e6 * 20 / It), "τt");
}

// 6) Ogni combinazione dà un numero finito e lo sfruttamento cresce con le azioni
let casi = 0;
for (const n of ["IS 300x150x6x10", "IS 600x250x8x15", "IS 1200x300x8x20", "IS 500x400x10x10", "IS 900x300x15x45", "IS 200x400x10x12"]) for (const acciaio of ["S235", "S275", "S355"]) for (const NEd of [-300, 0, 300]) for (const MEd of [0, 60]) for (const Mz of [0, 5]) for (const VEd of [0, 150]) {
  const az = { profilo: n, acciaio, L0: 4, Llt: 4 }, a = astaAcciaio({ ...az, NEd, MEd, Mz, VEd }).sfruttamento, b = astaAcciaio({ ...az, NEd: 1.2 * NEd, MEd: 1.2 * MEd, Mz: 1.2 * Mz, VEd: 1.2 * VEd }).sfruttamento;
  ok(Number.isFinite(a) && a >= 0 && (b > a || (a === 0 && b === 0)), `${n} ${acciaio} ${NEd} ${MEd} ${Mz} ${VEd}: ${a} ${b}`); casi++;
}

// 7) Nel modello: area, inerzia e peso. 78,5 × 120,6·10⁻⁴ = 0,9467 kN/m
{
  const d = datiProfilo("IS 600x250x8x15")!, s = sezioneElemento({}, { id: "T1", materiale: "acciaio", profilo: "IS 600x250x8x15" });
  ok(d.A === 120.6 && rel(d.I, 76527.45, 1e-6) && d.h === 600 && d.b === 250 && rel(s.peso, 0.94671, 1e-6), "modello");
}
console.log(`profili saldati: tutto a posto (${casi} combinazioni)`);
