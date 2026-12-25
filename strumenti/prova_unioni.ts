// deno run strumenti/prova_unioni.ts — unioni bullonate (NTC 2018 §4.2.8.1.1).
// Soluzione nota: esempi A13.1 e A13.2 di C. Bernuzzi, «Progetto e verifica delle strutture in acciaio secondo le NTC 2018 e
// l'Eurocodice 3», pagg. 369-372, ricalcolati a parte. Il libro ha due refusi in A13.1: il rifollamento dei bulloni d'estremità
// è 53,33 kN (scritto 55,3 nel calcolo e 53,3 nel confronto) e 1,4 p2/d0 − 1,7 vale 2,967 (scritto 2,769; il limite 2,5 non cambia).
import { attrito, bulloneTaglio, interazione, rifollamento, taglioBullone, trazioneBullone, CLASSI_BULLONI, ARES, controlloFori, cordoneEffettivo, cordoneSemplificato, cordoneRibaltato } from "../app/unioni_acciaio.js";
const ok = (v: unknown, m: string) => { if (!v) throw new Error(m); };
const vicino = (a: number, b: number, t: number, m: string) => ok(Math.abs(a - b) <= t, `${m}: ${a} invece di ${b}`);

// Tabelle: Tab. 11.3.XIII.b e Tab. 4.2.XVI.
ok(CLASSI_BULLONI["8.8"].ftb === 800 && CLASSI_BULLONI["10.9"].fyb === 900 && CLASSI_BULLONI["4.6"].fyb === 240, "classi dei bulloni");
ok(ARES[16] === 157 && ARES[20] === 245 && ARES[36] === 817, "aree resistenti");

// A13.1: M16 classe 8.8, d0 = 18, piatto t = 5 mm in S235 (ftk 360), e1 = 50, e2 = 45, p1 = 70, p2 = 60.
// Fv,Rd = 0,6 × 800 × 157 / 1,25 = 60,288 kN.
vicino(taglioBullone({ classe: "8.8", d: 16 }).Fv, 60.288, 1e-9, "Fv,Rd M16 8.8");
const g = { classe: "8.8", d: 16, d0: 18, t: 5, ftk: 360, e1: 50, e2: 45, p1: 70, p2: 60 };
// Estremità: α = 50/54 = 0,92593; k = min(2,8 × 45/18 − 1,7 = 5,3; 2,5) = 2,5; Fb = 2,5 × 0,92593 × 360 × 16 × 5 / 1,25 = 53,333 kN.
const est = rifollamento({ ...g, bordo: true, lato: true });
vicino(est.alfa, 50 / 54, 1e-12, "α d'estremità"); vicino(est.k, 2.5, 0, "k d'estremità"); vicino(est.Fb, 53.3333, 1e-3, "Fb d'estremità");
// Interni: α = min(70/54 − 0,25 = 1,0463; 2,222; 1) = 1; k = min(1,4 × 60/18 − 1,7 = 2,967; 2,5) = 2,5; Fb = 57,6 kN.
const int = rifollamento({ ...g, bordo: false, lato: false });
vicino(int.alfa, 1, 0, "α interno"); vicino(int.Fb, 57.6, 1e-9, "Fb interno");
// Bullone d'estremità con 35 kN: Rd = min(60,288; 53,333) = 53,333 → 0,65625.
const b = bulloneTaglio({ FvEd: 35, ...g });
vicino(b.Rd, 53.3333, 1e-3, "resistenza del bullone"); vicino(b.sfruttamento, 35 / 53.33333, 1e-5, "sfruttamento");
// Classi 6.8 e 10.9 col coefficiente 0,5 [4.2.64]; gambo non filettato 0,6 ftb A [4.2.66].
vicino(taglioBullone({ classe: "10.9", d: 20 }).Fv, 0.5 * 1000 * 245 / 1.25 / 1000, 1e-12, "Fv,Rd 10.9");
vicino(taglioBullone({ classe: "10.9", d: 20, filettato: false }).Fv, 0.6 * 1000 * Math.PI * 100 / 1.25 / 1000, 1e-12, "Fv,Rd gambo");

// A13.2: M20 classe 10.9 precaricati, serraggio controllato, superfici sabbiate (μ = 0,5), due superfici d'attrito.
// Fp,C = 0,7 × 1000 × 245 = 171,5 kN; Fs,Rd = 2 × 0,5 × 171,5 / 1,25 = 137,2 kN.
const a = attrito({ classe: "10.9", d: 20, superfici: 2 });
vicino(a.Fp, 171.5, 1e-9, "precarico"); vicino(a.Fs, 137.2, 1e-9, "scorrimento");
vicino(attrito({ classe: "10.9", d: 20, superfici: 2, stato: "SLE" }).Fs, 2 * 0.5 * 171.5 / 1.10, 1e-9, "scorrimento SLE");
vicino(attrito({ classe: "8.8", d: 20, controllato: false }).Fp, 0.7 * 800 * 245 / 1.10 / 1000, 1e-9, "precarico non controllato");
let errore = ""; try { attrito({ classe: "5.6", d: 20 }); } catch (e) { errore = (e as Error).message; }
ok(errore.includes("8.8"), "attrito solo per 8.8 e 10.9");

// Trazione e punzonamento, conto a mano: M20 8.8 → Ft,Rd = 0,9 × 800 × 245 / 1,25 = 141,12 kN;
// piastra 10 mm S275 (ftk 430), dm = 30 → Bp,Rd = 0,6 π × 30 × 10 × 430 / 1,25 = 194,52 kN.
const t = trazioneBullone({ classe: "8.8", d: 20, tp: 10, ftk: 430, dm: 30 });
vicino(t.Ft, 141.12, 1e-9, "Ft,Rd"); vicino(t.Bp, 0.6 * Math.PI * 30 * 10 * 430 / 1.25 / 1000, 1e-9, "Bp,Rd"); vicino(t.Bp, 194.52, 0.01, "Bp,Rd in cifre");
ok(t.Rd === t.Ft, "resistenza a trazione = min(Bp, Ft)");
// Interazione [4.2.71]: 30 kN di taglio su Fv,Rd 60,288 e 50 kN di trazione su Ft,Rd 141,12 → 0,4976 + 0,2531 = 0,7507.
vicino(interazione({ FvEd: 30, FvRd: 60.288, FtEd: 50, FtRd: 141.12 }).u, 30 / 60.288 + 50 / (1.4 * 141.12), 1e-12, "interazione");
ok(interazione({ FvEd: 0, FvRd: 60, FtEd: 150, FtRd: 141.12 }).sfruttamento > 1, "limite Ft,Ed/Ft,Rd ≤ 1");

// Posizione dei fori (Tab. 4.2.XVIII) sulla geometria di A13.1, conto a mano: t = 5 mm, d0 = 18 mm, unione esposta.
// Massimi: e1, e2 ≤ 4 × 5 + 40 = 60; p1, p2 ≤ min(70; 200) = 70. Minimi: e 21,6; p1 39,6; p2 43,2. Tutte rispettate.
// Ma per M16 il foro può essere al più 17 mm (gioco 1 mm): il libro, con l'EC3, usa 18 mm. E p1/t = 14 ≥ 9: instabilità locale da considerare.
{
  const r = controlloFori({ d: 16, d0: 18, t: 5, e1: 50, e2: 45, p1: 70, p2: 60 });
  ok(r.errori.length === 1 && r.errori[0].includes("gioco"), "solo il gioco del foro fuori norma: " + r.errori.join(" | "));
  ok(r.instabile && r.avvisi[0].includes("42"), "instabilità locale con 0,6 p1 = 42 mm");
  ok(controlloFori({ d: 16, d0: 17, t: 5, e1: 50, e2: 45, p1: 70, p2: 60 }).regge, "con d0 = 17 tutto in regola");
  const s = controlloFori({ d: 16, d0: 17, t: 5, e1: 61, p1: 71, p2: 40 });
  ok(s.errori.length === 3, "e1 oltre 60, p1 oltre 70, p2 sotto 40,8: " + s.errori.join(" | "));
  ok(controlloFori({ d: 16, d0: 17, t: 5, e1: 100, ambiente: "protetta" }).regge, "unione protetta: e1 senza massimo");
  ok(!controlloFori({ d: 24, d0: 26, t: 10, p1: 100 }).regge && controlloFori({ d: 24, d0: 25.5, t: 10, p1: 100 }).regge, "gioco 1,5 mm oltre M20");
}
// Saldature a cordone d'angolo. Esempio A14.2 di Bernuzzi (pagg. 396-397): due cordoni frontali a = 5 mm, L = 200 mm, S275 (ftk 430).
// Semplificato: Fw,Rd = 5 × 430/(√3 × 0,85 × 1,25) = 1168,3 N/mm, capacità 2 × 1168,3 × 200 = 467,3 kN.
// Gola effettiva: σ⊥ = τ⊥ = Fw/(2 L a √2); la prima delle [4.2.81] dà Fw = 430 × 2 × 200 × 5/(√2 × 0,85 × 1,25) = 572,3 kN,
// la seconda Fw = 0,9 × 430 × 4 × 200 × 5/(1,25 √2) = 875,7 kN. (Le formule stampate nel libro omettono √2 e 0,9, i numeri no.)
{
  const s = cordoneSemplificato({ acciaio: "S275", a: 5, FwEd: 1000 });
  vicino(s.FwRd, 1168.3, 0.05, "Fw,Rd"); vicino(2 * s.FwRd * 200 / 1000, 467.3, 0.05, "capacità semplificata");
  const sig = (Fw: number) => Fw * 1000 / (2 * 200 * 5 * Math.SQRT2);
  const e = cordoneEffettivo({ acciaio: "S275", sigmaPerp: sig(572.3), tauPerp: sig(572.3) });
  vicino(e.u1, 1, 2e-4, "gola effettiva al limite con 572,3 kN");
  vicino(cordoneEffettivo({ acciaio: "S275", sigmaPerp: sig(875.7) }).u2, 1, 2e-4, "σ⊥ al limite con 875,7 kN");
  // Conto a mano, S235: σ⊥ = 100, τ⊥ = 100, τ∥ = 150 → √107 500 = 327,87 su 360/(0,8 × 1,25) = 360 → 0,9108; σ⊥ su 259,2 → 0,3858.
  const h = cordoneEffettivo({ acciaio: "S235", sigmaPerp: 100, tauPerp: 100, tauPar: 150 });
  vicino(h.u1, Math.sqrt(107500) / 360, 1e-12, "[4.2.81] prima"); vicino(h.u2, 100 / 259.2, 1e-12, "[4.2.81] seconda");
  // Ribaltata, S355: n⊥ = 150, t⊥ = 100, τ∥ = 120 → √46 900 = 216,56 su 0,70 × 355 = 248,5 → 0,8715; 250 su 0,85 × 355 = 301,75 → 0,8285.
  const r = cordoneRibaltato({ acciaio: "S355", nPerp: 150, tPerp: 100, tauPar: 120 });
  vicino(r.u1, Math.sqrt(46900) / 248.5, 1e-12, "[4.2.84]"); vicino(r.u2, 250 / 301.75, 1e-12, "[4.2.85]");
  vicino(cordoneRibaltato({ acciaio: "S235", nPerp: 100 }).u2, 100 / 235, 1e-12, "β2 = 1 per S235");
}
console.log("unioni: tutto a posto");
