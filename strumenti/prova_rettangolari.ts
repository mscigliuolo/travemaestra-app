// Prove dei tubi rettangolari e quadri (app/tubi_rettangolari.js). Valori attesi da fonti citate o da conti indipendenti.
import { nomeRettangolare, proprietaRettangolare, classificaRettangolare, momentoRidottoRettangolare, astaRettangolare } from "../app/tubi_rettangolari.js";
import { nomeTubo } from "../app/tubi_acciaio.js";
import { datiProfilo } from "../app/progetto.js";

const ok = (v: unknown, m: string) => { if (!v) throw new Error(m); };
const rel = (a: number, b: number, tol = 1e-3) => Math.abs(a / b - 1) <= tol;
const errore = (g: () => unknown) => { try { g(); return ""; } catch (e) { return (e as Error).message; } };

// Nomi
ok(nomeRettangolare("RHS 200x100x8")?.nome === "RHS 200x100x8" && nomeRettangolare("rhs100x200x6.3")?.nome === "RHS 200x100x6,3" && nomeRettangolare("SHS 100x5")?.b === 100, "nomi a caldo");
ok(nomeRettangolare("SHS 100x100x5")?.nome === "SHS 100x5" && nomeRettangolare("RHS 100x100x5")?.nome === "SHS 100x5" && nomeRettangolare("tubo 200x100x8")?.nome === "RHS 200x100x8", "forme equivalenti");
ok(nomeRettangolare("CFRHS 200x100x8")?.freddo && nomeRettangolare("CFSHS 100x5")?.nome === "CFSHS 100x5", "nomi a freddo");
ok(!nomeRettangolare("tubo 168,3x8") && !nomeRettangolare("RHS 200x8") && !nomeRettangolare("SHS 100x50x5") && !nomeRettangolare("SHS 20x8") && !nomeTubo("tubo 200x100x8"), "nomi non validi");

// 1) Proprietà contro il «Blue Book» SCI (steelforlifebluebook.co.uk, tabelle Dimensions and properties, consultate il 25/12/2026). Tutte le 517 righe
// delle quattro tabelle sono state confrontate a parte: scarto massimo 0,52 %, cioè l'arrotondamento a tre cifre. Qui un campione.
// h, b, t, freddo | A cm² | Iy Iz cm⁴ | Wely Welz Wply Wplz cm³ | It cm⁴ | Wt cm³
const BB: [number, number, number, boolean, number[]][] = [
  [50, 30, 3.2, false, [4.60, 14.2, 6.20, 5.68, 4.13, 7.25, 5.00, 14.2, 6.80]],
  [250, 150, 17.5, false, [124, 9450, 4100, 756, 546, 972, 669, 9460, 899]],
  [40, 40, 5, false, [6.73, 13.4, 13.4, 6.68, 6.68, 8.66, 8.66, 22.5, 9.60]],
  [140, 80, 8, true, [30.4, 708, 293, 101, 73.3, 131, 88.4, 731, 129]],
  [50, 25, 2, true, [2.74, 8.38, 2.81, 3.35, 2.25, 4.26, 2.62, 7.06, 3.92]],
];
for (const [h, b, t, freddo, v] of BB) {
  const p = proprietaRettangolare({ h, b, t, freddo }), g = [p.A / 100, p.Iy / 1e4, p.Iz / 1e4, p.Wely / 1e3, p.Welz / 1e3, p.Wply / 1e3, p.Wplz / 1e3, p.It / 1e4, p.Wt / 1e3];
  g.forEach((x, i) => ok(rel(x, v[i], 0.0055), `${h}x${b}x${t} n. ${i}: ${x} Blue Book ${v[i]}`));
}
// Spigoli vivi: 200 × 100 × 10, conto a mano: A = 20000 − 180 × 80 = 5600; Iy = (100 × 200³ − 80 × 180³)/12 = 27 786 667 mm⁴; con i raggi
// 15 e 10 si tolgono (4 − π)(225 − 100) = 107,3 mm² → A = 5492,7.
ok(rel(proprietaRettangolare({ h: 200, b: 100, t: 10 }).A, 5492.7, 1e-5), "area");

// 2) Classe, S355 (ε = 0,8136), compressione: RHS 200x100x8: c/t = (200 − 24)/8 = 22 ≤ 33ε = 26,85 → 1; RHS 200x100x5: 37 > 42ε = 34,17 → 4;
// inflesso (α = 0,5): 37 ≤ 72ε e ala (100 − 15)/5 = 17 → 1.
{
  const p8 = proprietaRettangolare({ h: 200, b: 100, t: 8 }), p5 = proprietaRettangolare({ h: 200, b: 100, t: 5 });
  ok(classificaRettangolare(p8, "S355", { NEd: 10 }).classe === 1 && classificaRettangolare(p5, "S355", { NEd: 10 }).classe === 4 && classificaRettangolare(p5, "S355", { MEd: 10 }).classe === 1, "classi");
  ok(classificaRettangolare(p5, "S355", { MEd: 10, Mz: 1 }).classe === 4, "con Mz i lati lunghi sono compressi");
}

// 3) Momento plastico ridotto da N. Senza N è Wpl fd; a spigoli quasi vivi la formula a rettangoli dà: finché l'asse neutro resta nei lati h,
// M = Wpl fd − N²/(4 · 2t · fd). SHS sottile: 200 × 1, N = 0,3 Npl.
{
  const p = proprietaRettangolare({ h: 200, b: 100, t: 8 }), fd = 275 / 1.05;
  ok(rel(momentoRidottoRettangolare(p, "y", fd, 0), p.Wply * fd, 1e-5) && rel(momentoRidottoRettangolare(p, "z", fd, 0), p.Wplz * fd, 1e-5), "Wpl");
  const N = 0.3 * p.A * fd; ok(rel(momentoRidottoRettangolare(p, "y", fd, N), p.Wply * fd - N * N / (8 * 8 * fd), 1e-4), "N nei lati h");
  ok(momentoRidottoRettangolare(p, "y", fd, p.A * fd * 1.0001) === 0, "N = Npl");
}

// 4) Asta completa, RHS 200x100x8 a caldo S275, conto a mano con A = 4475 mm², Iz = 7 390 000 mm⁴ circa (valori della geometria).
{
  const p = proprietaRettangolare({ h: 200, b: 100, t: 8 }), r = astaRettangolare({ profilo: "RHS 200x100x8", NEd: 400, L0: 3 }), i = r.instabilita!;
  const Ncr = Math.PI ** 2 * 210000 * p.Iz / 9e6, lam = Math.sqrt(p.A * 275 / Ncr), F = 0.5 * (1 + 0.21 * (lam - 0.2) + lam * lam), c = 1 / (F + Math.sqrt(F * F - lam * lam));
  ok(rel(i.Nb, c * p.A * 275 / 1050, 1e-9) && i.lam === lam, "curva a: " + i.Nb);
  // Blue Book, «Dimensions and properties»: A = 44,8 cm², iz = 4,06 cm: λ = 3000/40,6 = 73,9; λ̄ = 73,9/(93,9 · √(235/275)) = 0,851; χa = 0,765.
  ok(rel(i.lam, 0.851, 5e-3) && rel(i.chi, 0.765, 1e-2), `λ̄ ${i.lam} χ ${i.chi}`);
  const f = astaRettangolare({ profilo: "CFRHS 200x100x8", NEd: 400, L0: 3 }).instabilita!, Ff = 0.5 * (1 + 0.49 * (f.lam - 0.2) + f.lam ** 2);
  ok(rel(f.chi, 1 / (Ff + Math.sqrt(Ff ** 2 - f.lam ** 2)), 1e-9) && f.Nb < i.Nb, "curva c a freddo");
}
// Taglio [4.2.22] e torsione [4.2.25], SHS 100x5 S275: A = 1870 mm² circa, Av = A/2; τ = Tt/Wt; Vred = (1 − τ/τRd) Vc.
// Rispetto a Bredt, τ = Tt/(2 Am t), il Wt del Blue Book aggiunge la torsione della parete: τ maggiore di circa t u/(2 Am).
{
  const p = proprietaRettangolare({ h: 100, b: 100, t: 5 }), r = astaRettangolare({ profilo: "SHS 100x5", VEd: 50, Tt: 5 }), td = 275 / (1.05 * Math.sqrt(3)), tau = 5e6 / p.Wt, bredt = 5e6 / (2 * p.Am * 5);
  ok(rel(r.sezione.Vc, p.A / 2 * td / 1000, 1e-9) && rel(r.sezione.Vred, (1 - tau / td) * r.sezione.Vc, 1e-9) && rel(tau, bredt * (1 + 5 * p.u / (2 * p.Am)), 0.01), "taglio e torsione");
}
// Classe 4 compressa: RHS 200x100x5 S355: λp = 37/(56,8 × 0,81361) = 0,80064; ρ = (0,80064 − 0,22)/0,80064² = 0,90581; persa = 2 × 0,09419 × 185 × 5 = 174,3 mm².
{
  const r = astaRettangolare({ profilo: "RHS 200x100x5", acciaio: "S355", NEd: 100 });
  ok(r.sezione.classe === 4 && rel(r.sezione.proprieta.A - r.sezione.Aeff!, 174.3, 1e-3), "area efficace " + (r.sezione.proprieta.A - r.sezione.Aeff!));
  ok(astaRettangolare({ profilo: "RHS 200x100x5", acciaio: "S355", NEd: 1500, MEd: 5 }).sezione.classe === 4, "classe 4 con flessione (valori in prova_classe4.ts)");
}
// Svergolamento e presso-flessione rifatti dai valori intermedi; flessione biassiale con somma lineare [4.2.39].
{
  const r = astaRettangolare({ profilo: "RHS 200x100x8", NEd: 200, MEd: 30, Mz: 5, L0: 4, Llt: 4 }), p = r.sezione.proprieta, i = r.instabilita!, fd = 275 / 1.05;
  ok(rel(r.svergolamento!.Mcr, Math.PI / 4000 * Math.sqrt(210000 * p.Iz * 210000 / 2.6 * p.It) / 1e6, 1e-9), "Mcr");
  const atteso = 200 / i.Nb + 30e6 / (r.svergolamento!.chi * p.Wply * (1 - 200 / i.assi[0].Ncr) * fd) + 5e6 / (p.Wplz * (1 - 200 / i.assi[1].Ncr) * fd);
  ok(rel(r.pressoInflessione!.sfruttamento, atteso, 1e-9), "presso-flessione");
  ok(rel(r.biassiale!.sfruttamento, 30 / r.biassiale!.MNy + 5 / r.biassiale!.MNz, 1e-9) && r.sfruttamento >= atteso, "biassiale");
}
ok(errore(() => astaRettangolare({ profilo: "RHS 200x100x60" })).includes("scrivi il tubo"), "spessore impossibile");
{ const d = datiProfilo("RHS 200x100x8")!; ok(d.h === 200 && d.b === 100 && rel(d.A, 44.8, 2e-3), "dati per il modello " + d.A); }
console.log("Prove dei tubi rettangolari superate.");
