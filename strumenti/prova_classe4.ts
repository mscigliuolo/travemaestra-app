// Prove della classe 4 inflessa e presso-inflessa (app/classe4.js, app/tubi_rettangolari.js, app/verifiche_acciaio.js).
import { kInterna, rhoInterna, snellezzaPiatto, sezioneEfficaceInflessa } from "../app/classe4.js";
import { astaRettangolare, moduloEfficaceRettangolare, proprietaRettangolare, areaEfficaceRettangolare, nomeRettangolare } from "../app/tubi_rettangolari.js";
import { PROFILI, profilo, classifica, areaEfficaceCompressa, resistenzaSezione, flessioneBiassiale, astaAcciaio, astaCompressa } from "../app/verifiche_acciaio.js";

const ok = (v: unknown, m: string) => { if (!v) throw new Error(m); };
const rel = (a: number, b: number, tol = 1e-3) => Math.abs(a / b - 1) <= tol;

// 1) Coefficienti, valori ai limiti della Tab. 12.4a di Bernuzzi: 4 (ψ = 1), 7,81 (ψ = 0), 23,9 (ψ = −1)
ok(rel(kInterna(1), 4) && rel(kInterna(0), 7.81, 1e-3) && rel(kInterna(-1), 23.92) && rel(kInterna(-0.9999999), 23.88, 1e-3), "kσ");
ok(rhoInterna(0.6, 1) === 1 && rel(rhoInterna(1.304, 1), 0.637), "ρ della A12.2: λp = 1,304 → 0,637");

// 2) Bernuzzi, applicazione A12.3: tubo 202 × 52 × 1 mm piegato a freddo, S235, a spigoli vivi hp = 199,83, bp = 49,83. Il libro dà, a convergenza
// (Tab. A3.1), ψ = −0,745, Aeff = 390,54 mm², baricentro a 114,52 mm dal lembo compresso, Ieff = 1 903 071 mm⁴, Weff = 16 618 mm³. Ricalcolato qui.
{
  const hp = 199.83, bp = 49.83, t = 1, A = 2 * (hp + bp) * t, I = 2 * hp ** 3 / 12 + 2 * bp * (hp / 2) ** 2;
  ok(rel(A, 499.31) && rel(I, 2324764, 3e-4), "sezione lorda A12.3: " + A + " " + I);
  const e = sezioneEfficaceInflessa({ A, I, h: hp, eps: 1, anime: { c: hp, t, n: 2 }, ala: { cb: bp, t, y: hp / 2 } }), i1 = e.iterazioni[0];
  ok(rel(i1.rhoAla, 0.854) && rel(i1.rhoAnima, 0.642) && rel(i1.Aeff, 420.51) && rel(i1.Wc, 17652) && rel(i1.Wt, 22161), "A12.3, iterazione 1: " + JSON.stringify(i1));
  ok(rel(e.psi, -0.745, 1.5e-3) && rel(e.Aeff, 390.54) && rel(hp / 2 - e.yG, 114.52) && rel(e.Ieff, 1903071) && rel(e.Weff, 16618) && rel(e.Wt, 22308), "A12.3, convergenza: " + JSON.stringify({ ...e, iterazioni: 0 }));
}

// 3) Tubi: confronto con un calcolo a fibre che non usa le formule del programma per area, baricentro e inerzia (strisce da 0,01 mm con i raggi veri)
function fibre(nome: string, asse: "y" | "z", eps: number) {
  const q = nomeRettangolare(nome)!, p = proprietaRettangolare(q), [h, b] = asse === "y" ? [q.h, q.b] : [q.b, q.h], t = q.t, dy = 0.01, n = Math.round(h / dy);
  const w = (y: number, H: number, B: number, r: number) => { const a = Math.abs(y); if (a >= H / 2) return 0; const u = a - (H / 2 - r); return u <= 0 ? B : B - 2 * (r - Math.sqrt(r * r - u * u)); };
  const c = h - 3 * t, cb = b - 3 * t, la = cb / t / (28.4 * eps * 2), ra = la <= 0.673 ? 1 : (la - 0.22) / la ** 2;
  let g = 0, W = 0;
  for (let k = 0; k < 60; k++) {
    const psi = (-c / 2 - g) / (c / 2 - g), ks = 7.81 - 6.29 * psi + 9.78 * psi * psi, l = c / t / (28.4 * eps * Math.sqrt(ks)), rho = l <= 0.673 ? 1 : Math.min(1, (l - 0.055 * (3 + psi)) / l ** 2);
    const bc = c / 2 - g, da = c / 2 - 0.4 * rho * bc, a = g + 0.6 * rho * bc;                 // fascia inattiva a < y < da
    let A = 0, S = 0, J = 0;
    for (let i = 0; i < n; i++) {
      const y = -h / 2 + (i + 0.5) * dy; let x = w(y, h, b, p.ro) - w(y, h - 2 * t, b - 2 * t, p.ri);
      if (y > h / 2 - t) x -= (1 - ra) * cb; else if (rho < 1 && y > a && y < da) x -= 2 * t;
      A += x * dy; S += x * y * dy; J += x * y * y * dy;
    }
    g = S / A; W = (J - A * g * g) / (h / 2 - g);
  }
  return W;
}
for (const [nome, acc, eps, asse] of [["SHS 200x4", "S355", Math.sqrt(235 / 355), "y"], ["RHS 300x200x5", "S355", Math.sqrt(235 / 355), "y"], ["CFRHS 200x100x3", "S275", Math.sqrt(235 / 275), "z"]] as const) {
  const m = moduloEfficaceRettangolare(proprietaRettangolare(nomeRettangolare(nome)!), acc, asse), atteso = fibre(nome, asse, eps);
  ok(!m.elastico && rel(m.Weff, atteso, 1e-3), `${nome} ${acc} asse ${asse}: ${m.Weff} contro ${atteso}`);
}

// 4) Asta con tubo: SHS 200x4 S355, NEd = 200 kN, MEd = 15 kNm, Mz = 4 kNm. (9.20b): somma dei tre rapporti
{
  const p = proprietaRettangolare(nomeRettangolare("SHS 200x4")!), eps = Math.sqrt(235 / 355), W = fibre("SHS 200x4", "y", eps), fd = 355 / 1.05;
  const lp = (200 - 12) / 4 / (56.8 * eps), Aeff = p.A - 4 * (1 - (lp - 0.22) / lp ** 2) * 188 * 4;                                   // quattro lati uguali
  ok(rel(areaEfficaceRettangolare(p, eps).Aeff, Aeff, 1e-9), "Aeff");
  const r = astaRettangolare({ profilo: "SHS 200x4", acciaio: "S355", NEd: 200, MEd: 15, Mz: 4 }), atteso = (200e3 / Aeff + 19e6 / W) / fd;
  ok(r.sezione.classe === 4 && rel(r.sfruttamento, atteso, 1e-3), `SHS 200x4: ${r.sfruttamento} contro ${atteso}`);
  // stabilità, metodo A con Aeff e Weff: L0 = Llt = 4 m, conto a parte
  const s = astaRettangolare({ profilo: "SHS 200x4", acciaio: "S355", NEd: 200, MEd: 15, Mz: 4, L0: 4, Llt: 4 }), Ncr = Math.PI ** 2 * 210000 * p.Iy / 16e6;
  const rid = (l: number, a: number) => { const F = 0.5 * (1 + a * (l - 0.2) + l * l); return l <= 0.2 ? 1 : 1 / (F + Math.sqrt(F * F - l * l)); };
  const x = rid(Math.sqrt(Aeff * 355 / Ncr), 0.21), Mcr = Math.PI / 4000 * Math.sqrt(210000 * p.Iz * 210000 / 2.6 * p.It), xl = rid(Math.sqrt(W * 355 / Mcr), 0.76), am = 1 - 200e3 / Ncr;
  const t = 200e3 / (x * Aeff * fd) + 15e6 / (xl * W * am * fd) + 4e6 / (W * am * fd);
  ok(rel(s.pressoInflessione!.sfruttamento, t, 1e-3), `stabilità: ${s.pressoInflessione!.sfruttamento} contro ${t}`);
  ok(rel(astaRettangolare({ profilo: "SHS 200x4", acciaio: "S355", MEd: 15 }).sfruttamento, 15e6 / (W * fd), 1e-3), "sola flessione");
  const tr = astaRettangolare({ profilo: "SHS 200x4", acciaio: "S355", NEd: -200, MEd: 15 }); ok(rel(tr.sfruttamento, (200e3 / p.A + 15e6 / W) / fd, 1e-3), "trazione con flessione: area lorda");
}
// Con la sola flessione di classe ≤ 3 resta Wel (RHS 200x100x5 S355: anima di classe 4 solo se compressa)
{
  const p = proprietaRettangolare(nomeRettangolare("RHS 200x100x5")!), m = moduloEfficaceRettangolare(p, "S355", "y");
  ok(m.elastico && m.Weff === p.Wely, "Wel per RHS 200x100x5");
  const r = astaRettangolare({ profilo: "RHS 200x100x5", acciaio: "S355", NEd: 900, MEd: 2 }), Ae = areaEfficaceRettangolare(p, Math.sqrt(235 / 355)).Aeff;
  ok(r.sezione.classe === 4 && rel(r.sfruttamento, (900e3 / Ae + 2e6 / p.Wely) * 1.05 / 355), "RHS 200x100x5 presso-inflesso");
}

// 5) Profili a I: nessuno in archivio è di classe 4 con la sola flessione, in S235, S275 e S355
for (const n of Object.keys(PROFILI)) for (const a of ["S235", "S275", "S355"]) ok(classifica(n, a, { MEd: 1 }).classe < 4, `${n} ${a} inflesso`);
// IPE 600 S275 (Bernuzzi A12.1: ρ = 0,895, area persa 647,7 mm²): NEd = 3000 kN, MEd = 20 kNm. Con i valori del catalogo A = 15 598, Wel = 3069·10³:
// σ = 3 000 000/(15 598 − 647,7) + 20·10⁶/3 069 000 = 200,7 + 6,5 = 207,2 N/mm² → 207,2/261,9 = 0,791
{
  const r = resistenzaSezione("IPE 600", "S275", { NEd: 3000, MEd: 20 });
  ok(r.classe === 4 && rel(r.sfruttamento, 0.791, 3e-3), "IPE 600: " + r.sfruttamento);
  const p = profilo("IPE 600"), ef = areaEfficaceCompressa(p, Math.sqrt(235 / 275)).Aeff, b = flessioneBiassiale("IPE 600", "S275", { NEd: 3000, My: 20, Mz: 5 });
  ok(b.classe === 4 && rel(b.sfruttamento, (3e6 / ef + 20e6 / p.Wely + 5e6 / p.Welz) * 1.05 / 275), "IPE 600 biassiale");
  // taglio oltre metà: fyk ridotta [4.2.40]
  const v = resistenzaSezione("IPE 600", "S275", { NEd: 2500, MEd: 20, VEd: 900 }), rho = (2 * 900 / v.Vc - 1) ** 2;
  ok(v.classe === 4 && rel(v.sfruttamento, (2.5e6 / ef + 20e6 / p.Wely) * 1.05 / 275 / (1 - rho)), "IPE 600 con taglio");
  const c = astaCompressa("IPE 600", "S275", { NEd: 1500, L0y: 4 }), s = astaAcciaio({ profilo: "IPE 600", acciaio: "S275", NEd: 1500, MEd: 5, Mz: 2, L0: 4, Llt: 4 }), q = s.pressoInflessione!;
  ok(rel(q.t1, 1500 / c.Nb, 1e-9) && s.sfruttamento >= q.sfruttamento && q.t2 > 0 && q.t3 > 0, "IPE 600 presso-inflesso");
}
ok(snellezzaPiatto(28.4, 1, 1) === 1, "λp");
console.log("classe 4: tutto a posto");
