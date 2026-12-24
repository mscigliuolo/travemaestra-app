// deno run strumenti/prova_teoria.ts
import { funicolare, mohr, treMomenti } from "../app/teoria.js";
const vicino = (a: number, b: number, t = 1e-6) => { if (Math.abs(a - b) > t * Math.max(1, Math.abs(b))) throw new Error(`${a} invece di ${b}`); };
// Mohr: taglio puro → principali ±τ a 45°; invarianti conservati
let r = mohr(0, 0, 50);
vicino(r.s1, 50); vicino(r.s2, -50); vicino(r.thetaP, Math.PI / 4);
r = mohr(80, -20, 30, 0.7);
vicino(r.sigma + r.sigmaPerp, 60);
vicino((r.sigma - r.C) ** 2 + r.tau ** 2, r.R ** 2);
vicino(mohr(80, -20, 30, mohr(80, -20, 30).thetaP).tau, 0, 1e-9);
// Tre momenti: due campate uguali → -qL²/8; tre campate 5-6-4 con 20 kN/m → valori del motore (-63,61; -50,9)
vicino(treMomenti([6, 6], [10, 10]).M[1], -45);
const t = treMomenti([5, 6, 4], [20, 20, 20]);
vicino(t.M[1], -63.6139, 1e-5); vicino(t.M[2], -50.9158, 1e-5);
vicino(t.reazioni.reduce((a, b) => a + b), 20 * 15);
vicino(treMomenti([6, 6], [10, 10]).campi[0].Mmax, 9 / 128 * 10 * 36);
// Funicolare: il momento non dipende dalla posizione del polo
for (const [H, h] of [[20, 5], [50, 30], [8, -10]]) {
  const g = funicolare(6, [{ x: 2, P: 30 }, { x: 4.5, P: 12 }], H, h);
  vicino(g.RA, (30 * 4 + 12 * 1.5) / 6); vicino(g.momenti[1].M, g.RA * 2); vicino(g.momenti[2].M, g.RA * 4.5 - 30 * 2.5); vicino(g.momenti.at(-1).M, 0, 1e-9);
}
console.log("teoria: tutto a posto");
// Quattro momenti: incastro-incastro → rotazioni nulle; incastro-appoggio → M = qL²/8; trave appoggiata → qL³/24EJ
import { incastroPerfetto, quattroMomenti } from "../app/teoria.js";
const q = 10, Lq = 6, mu = incastroPerfetto.uniforme(q, Lq);
const r0 = quattroMomenti({ L: Lq, EJ: 2, MA: mu.muA, MB: mu.muB, ...mu });
vicino(r0.phiA, 0); vicino(r0.phiB, 0);
vicino(quattroMomenti({ L: Lq, EJ: 2, ...mu }).phiA, q * Lq ** 3 / 24 / 2);   // estremo sinistro: rotazione oraria
const MA = mu.muA - mu.muB / 2;                       // da φA = 0 con MB = 0
vicino(MA, -q * Lq * Lq / 8); vicino(quattroMomenti({ L: Lq, MA, ...mu }).phiA, 0);
const f = incastroPerfetto.forza(12, 3, 6); vicino(f.muA, -9); vicino(f.muB, 9);
vicino(quattroMomenti({ L: 4, EJ: 1, psi: 0.01 }).phiB, 0.01);
console.log("quattro momenti: tutto a posto");
// Geometria delle masse
import { formeSezione, geometriaSezione, schemiNotevoli, scriptSchema } from "../app/teoria.js";
let gs = geometriaSezione(formeSezione.rettangolo({ b: 300, h: 500 }));
vicino(gs.A, 150000); vicino(gs.yG, 250); vicino(gs.Jx, 300 * 500 ** 3 / 12); vicino(gs.Wsup, 300 * 500 ** 2 / 6); vicino(gs.Jxy, 0, 1e-9);
// doppio T senza raccordi: J = [b h³ − (b − tw)(h − 2tf)³] / 12
gs = geometriaSezione(formeSezione.doppioT({ b: 135, h: 270, tw: 6.6, tf: 10.2 }));
vicino(gs.Jx, (135 * 270 ** 3 - (135 - 6.6) * (270 - 20.4) ** 3) / 12); vicino(gs.yG, 135);
// T: baricentro calcolato a mano. Anima 250×380 (yg 190), ala 600×120 (yg 440)
gs = geometriaSezione(formeSezione.T({}));
vicino(gs.yG, (250 * 380 * 190 + 600 * 120 * 440) / (250 * 380 + 600 * 120));
// scatolare = pieno − vuoto
gs = geometriaSezione(formeSezione.scatolare({ b: 200, h: 300, t: 10 }));
vicino(gs.Jx, (200 * 300 ** 3 - 180 * 280 ** 3) / 12);
// angolare a lati uguali: assi principali a 45°, Jxy diverso da zero
gs = geometriaSezione(formeSezione.L({ b: 100, h: 100, t: 10 }));
vicino(Math.abs(gs.alfa), Math.PI / 4); vicino(gs.Jx, gs.Jy); vicino(gs.J1 + gs.J2, gs.Jx + gs.Jy);
// Abaco: le reazioni equilibrano il carico
for (const s of schemiNotevoli) { const v = s.valori(6, 10, 1000); vicino(v.RA + v.RB, s.carico === "q" ? 60 : 10); }
const sc = scriptSchema(schemiNotevoli[4], 6, 10);
if (!sc.includes('m.vincolo((0, 0), "incastro")') || !sc.includes("m.carico_distribuito(t, -10)")) throw new Error("script dello schema");
console.log("geometria e abaco: tutto a posto");
