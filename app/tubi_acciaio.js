// Tubi tondi in acciaio formati a caldo (sezioni circolari cave), verifiche SLU secondo le NTC 2018 §4.2, con i passi di calcolo.
// Classificazione Tab. 4.2.V (d/t ≤ 50ε², 70ε², 90ε²), area a taglio [4.2.23], taglio ridotto dalla torsione [4.2.25],
// instabilità con la curva «a» della Tab. 4.2.VIII (sezioni cave formate a caldo), svergolamento con la curva «d» della
// Tab. 4.2.IX(b) («altre sezioni»). Tabelle lette sulle pagine del D.M. 17/01/2018 (Suppl. ord. G.U. n. 42, pp. 95, 102, 103).
// Le proprietà della sezione sono quelle esatte della corona circolare: nessun valore di catalogo.
// Unità: mm, mm², N/mm²; momenti in kNm, forze in kN. Funzioni pure, provate in strumenti/prova_tubi.ts.
import { acciaioCarpenteria, chi, ALFA_CURVE, GAMMA, E, G } from "./verifiche_acciaio.js";

const NTC = "NTC 2018";
const f = (v, d = 2) => Number(v).toLocaleString("it-IT", { maximumFractionDigits: d });
const passo = (cosa, formula, fonte = "") => ({ cosa, formula, fonte });

/** Riconosce un tubo tondo scritto come «CHS 168,3x8», «tubo 168.3 x 8» o «Ø168,3x8»; restituisce null se non lo è. */
export function nomeTubo(testo) {
  const m = String(testo ?? "").trim().match(/^(?:chs|tubo|ø|⌀)\s*(\d+(?:[.,]\d+)?)\s*[x×*]\s*(\d+(?:[.,]\d+)?)$/i);
  if (!m) return null;
  const D = Number(m[1].replace(",", ".")), t = Number(m[2].replace(",", "."));
  if (!(D > 0 && t > 0 && 2 * t < D)) return null;
  return { D, t, nome: `CHS ${f(D, 1)}x${f(t, 2)}` };
}

/** Proprietà esatte della corona circolare di diametro esterno D e spessore t [mm]. */
export function proprietaTubo(D, t) {
  const d = D - 2 * t, A = Math.PI / 4 * (D * D - d * d), I = Math.PI / 64 * (D ** 4 - d ** 4);
  return { D, t, d, A, I, Wel: 2 * I / D, Wpl: (D ** 3 - d ** 3) / 6, i: Math.sqrt(I / A), It: 2 * I, Av: 2 * A / Math.PI };
}

/** Classe della sezione circolare cava (Tab. 4.2.V), la stessa in flessione e in compressione. */
export function classificaTubo(D, t, acc) {
  const a = acciaioCarpenteria(acc, t), e2 = 235 / a.fyk, r = D / t, lim = [50, 70, 90].map((k) => k * e2);
  const classe = (lim.findIndex((l) => r <= l + 1e-9) + 1) || 4;
  return { classe, acciaio: a, rapporto: r, limiti: lim,
    passo: passo("Classe della sezione", `d/t = ${f(D, 1)}/${f(t, 2)} = ${f(r, 2)}; ε² = 235/${a.fyk} = ${f(e2, 3)}; limiti 50ε² = ${f(lim[0], 1)}, 70ε² = ${f(lim[1], 1)}, 90ε² = ${f(lim[2], 1)} → classe ${classe}`, `${NTC} Tab. 4.2.V`) };
}

// Corona circolare: area e momento statico (rispetto al diametro baricentrico) della parte oltre la retta y = e.
const areaSegm = (R, e) => (e >= R ? 0 : e <= -R ? Math.PI * R * R : R * R * Math.acos(e / R) - e * Math.sqrt(R * R - e * e));
const momSegm = (R, e) => (Math.abs(e) >= R ? 0 : (2 / 3) * (R * R - e * e) ** 1.5);

/**
 * Momento plastico della corona ridotto dallo sforzo normale (§4.2.4.1.2.7, sezioni generiche di classe 1 e 2):
 * distribuzione plastica esatta, con l'asse neutro a distanza e dal centro tale che fyd (A − 2 Aoltre) = |N|; M = 2 fyd Soltre.
 * fyd in N/mm², N in N; restituisce N·mm.
 */
export function momentoPlasticoRidotto(D, t, fyd, N) {
  const R = D / 2, r = R - t, A = Math.PI * (R * R - r * r), n = Math.abs(N) / (fyd * A);
  if (n >= 1) return 0;
  const Aol = (e) => areaSegm(R, e) - areaSegm(r, e);
  let lo = 0, hi = R;
  for (let k = 0; k < 200; k++) { const m = (lo + hi) / 2; if (A - 2 * Aol(m) < n * A) lo = m; else hi = m; }
  const e = (lo + hi) / 2;
  return 2 * fyd * (momSegm(R, e) - momSegm(r, e));
}

/**
 * Asta con tubo tondo formato a caldo. My e Mz si compongono nel momento risultante (sezione con simmetria polare).
 * NEd > 0 compressione. L0 [m] lunghezza d'inflessione (aste compresse); Llt [m] distanza fra i ritegni torsionali (travi).
 */
export function astaTubo({ profilo: nome, acciaio: acc = "S275", NEd = 0, MEd = 0, Mz = 0, VEd = 0, Tt = 0, L0 = 0, Llt = 0 }) {
  const tb = nomeTubo(nome);
  if (!tb) throw new Error(`${nome}: scrivi il tubo come CHS 168,3x8 (diametro esterno x spessore, in mm).`);
  const { D, t } = tb, p = proprietaTubo(D, t), cl = classificaTubo(D, t, acc), a = cl.acciaio, fy = a.fyk, g0 = GAMMA.M0, g1 = GAMMA.M1;
  if (cl.classe === 4) throw new Error(`${tb.nome} in ${acc}: d/t = ${f(cl.rapporto, 1)} > 90ε², classe 4; la norma rimanda all'EN 1993-1-6, non disponibile.`);
  const plastica = cl.classe <= 2, W = plastica ? p.Wpl : p.Wel, N = Math.abs(NEd), M = Math.hypot(MEd, Mz), V = Math.abs(VEd), T = Math.abs(Tt);
  const taud = fy / (Math.sqrt(3) * g0), Npl = p.A * fy / g0 / 1000, Mc = W * fy / g0 / 1e6, Vc = p.Av * taud / 1000;
  const tauT = T * 1e6 * (D / 2) / p.It, Vred = Vc * Math.max(0, 1 - tauT / taud);
  const rho = V > 0.5 * Vred ? (2 * V / Vred - 1) ** 2 : 0;
  const passi = [
    passo("Acciaio", `${acc}: fyk = ${fy} N/mm², ftk = ${a.ftk} N/mm² (t = ${f(t, 2)} mm)`, `${NTC} Tab. 4.2.I`),
    passo("Sezione", `D = ${f(D, 1)} mm, t = ${f(t, 2)} mm: A = π(D² − d²)/4 = ${f(p.A, 0)} mm², I = π(D⁴ − d⁴)/64 = ${f(p.I / 1e4, 1)}·10⁴ mm⁴, Wel = ${f(p.Wel / 1e3, 1)}·10³, Wpl = (D³ − d³)/6 = ${f(p.Wpl / 1e3, 1)}·10³ mm³, i = ${f(p.i, 1)} mm, It = 2I`, "geometria della corona circolare"),
    cl.passo,
    passo("Sforzo normale", `Npl,Rd = A fyk / γM0 = ${f(p.A, 0)} × ${fy} / 1,05 = ${f(Npl, 1)} kN → ${f(N / Npl, 3)}`, `${NTC} [4.2.6], [4.2.10]`),
  ];
  const uso = [N / Npl];
  if (V || T) {
    passi.push(passo("Taglio", `Av = 2A/π = ${f(p.Av, 0)} mm²; Vc,Rd = Av fyk / (√3 γM0) = ${f(Vc, 1)} kN`, `${NTC} [4.2.17], [4.2.23]`));
    if (T) {
      passi.push(passo("Torsione uniforme", `τt = Tt (D/2) / It = ${f(T, 2)}·10⁶ × ${f(D / 2, 2)} / ${f(p.It / 1e4, 1)}·10⁴ = ${f(tauT, 1)} N/mm² ≤ fyk/(√3 γM0) = ${f(taud, 1)} → ${f(tauT / taud, 3)}`, `${NTC} [4.2.26], [4.2.28]`));
      passi.push(passo("Taglio ridotto dalla torsione", `Vc,Rd,red = [1 − τt/(fyk/(√3 γM0))] Vc,Rd = ${f(Vred, 1)} kN`, `${NTC} [4.2.25]`));
      uso.push(tauT / taud);
    }
    uso.push(V ? V / Vred : 0);
    passi.push(passo("Verifica a taglio", `VEd / Vc,Rd${T ? ",red" : ""} = ${f(V, 1)} / ${f(Vred, 1)} = ${f(V ? V / Vred : 0, 3)}`, `${NTC} [4.2.17]`));
  }
  if (M) {
    let MRd, regola, fonte;
    const fyr = (1 - rho) * fy;
    if (plastica) {
      MRd = momentoPlasticoRidotto(D, t, fyr / g0, N * 1000) / 1e6;
      regola = N ? `asse neutro plastico spostato da N: MN,Rd = ${f(MRd)} kNm (corona circolare, distribuzione plastica esatta)` : `Mc,Rd = Wpl fyk/γM0 = ${f(MRd)} kNm`;
      fonte = N ? `${NTC} §4.2.4.1.2.7, sezioni generiche di classe 1 e 2` : `${NTC} [4.2.12]`;
    } else {
      MRd = Math.max(0, (fyr / g0 - N * 1000 / p.A) * p.Wel / 1e6);
      regola = `classe 3, verifica elastica: MRd = (fyd − NEd/A) Wel = ${f(MRd)} kNm`; fonte = `${NTC} [4.2.13], §4.2.4.1.2.8`;
    }
    if (rho) regola += `; taglio oltre 0,5 Vc,Rd: ρ = (2VEd/Vc,Rd − 1)² = ${f(rho, 3)}, fyk ridotta a (1 − ρ) fyk = ${f(fyr, 1)} su tutta la sezione (a favore di sicurezza)`;
    passi.push(passo("Flessione", `M = √(My² + Mz²) = ${f(M)} kNm; ${regola} → ${f(M / MRd, 3)}`, fonte + (rho ? `, [4.2.30]-[4.2.31]` : "")));
    uso.push(MRd > 0 ? M / MRd : Infinity);
  }
  const sezione = { classe: cl.classe, proprieta: p, Npl, Mc, Vc, Vred, tauT, rho, sfruttamento: Math.max(...uso), passi, avvisi: [] };

  // Instabilità dell'asta compressa, [4.2.41]-[4.2.47], curva a.
  let instabilita = null, pressoInflessione = null, svergolamento = null;
  const avvisi = ["Tubo formato a caldo: curva d'instabilità «a» (Tab. 4.2.VIII); per i tubi formati a freddo la curva è «c»."];
  if (NEd > 0 && L0 > 0) {
    const L = L0 * 1000, Ncr = Math.PI ** 2 * E * p.I / (L * L) / 1000, lam = Math.sqrt(p.A * fy / (Ncr * 1000)), al = ALFA_CURVE.a;
    const { Phi, chi: x } = chi(lam, al), trascura = lam < 0.2 || NEd < 0.04 * Ncr, cx = trascura ? 1 : x, Nb = cx * p.A * fy / g1 / 1000, sn = L / p.i;
    if (sn > 200) avvisi.push(`Snellezza λ = ${f(sn, 0)} oltre 200 (§4.2.4.1.3.1).`);
    const ps = [
      passo("Carico critico", `Ncr = π² E I / L0² = π² × 210 000 × ${f(p.I / 1e4, 1)}·10⁴ / ${f(L, 0)}² = ${f(Ncr, 1)} kN; λ = L0/i = ${f(sn, 1)}`, `${NTC} §4.2.4.1.3.1, [4.2.47]`),
      passo("Snellezza normalizzata", `λ̄ = √(A fyk / Ncr) = ${f(lam, 4)}; curva a (sezione cava formata a caldo), α = 0,21`, `${NTC} [4.2.45], Tab. 4.2.VIII`),
      passo("Coefficiente χ", trascura ? "λ̄ < 0,2 o NEd < 0,04 Ncr: instabilità trascurabile, χ = 1" : `Φ = 0,5 [1 + α (λ̄ − 0,2) + λ̄²] = ${f(Phi, 4)}; χ = 1 / (Φ + √(Φ² − λ̄²)) = ${f(x, 4)}`, `${NTC} [4.2.44]`),
      passo("Resistenza all'instabilità", `Nb,Rd = χ A fyk / γM1 = ${f(cx, 4)} × ${f(p.A, 0)} × ${fy} / 1,05 = ${f(Nb, 1)} kN → ${f(NEd / Nb, 3)}`, `${NTC} [4.2.41], [4.2.42]`),
    ];
    instabilita = { Ncr, lam, chi: cx, Nb, sfruttamento: NEd / Nb, passi: ps, passiAsta: ps };
  }
  // Svergolamento, [4.2.48]-[4.2.51], caso generale: f = 1, β = 1, λLT,0 = 0,2, curva d; Mcr con Iw = 0 e C1 = 1.
  if (M && Llt > 0) {
    const L = Llt * 1000, Mcr = Math.PI / L * Math.sqrt(E * p.I * G * p.It) / 1e6, lamLT = Math.sqrt(W * fy / (Mcr * 1e6));
    const aLT = ALFA_CURVE.d, PhiLT = 0.5 * (1 + aLT * (lamLT - 0.2) + lamLT * lamLT);
    const chiLT = lamLT <= 0.2 ? 1 : Math.min(1, 1 / (PhiLT + Math.sqrt(PhiLT * PhiLT - lamLT * lamLT)));
    const Mb = chiLT * W * fy / g1 / 1e6;
    svergolamento = { Mcr, lam: lamLT, chi: chiLT, Mb, sfruttamento: M / Mb, passi: [
      passo("Momento critico", `Mcr = (π/L) √(E I G It), con Iw = 0 per la corona circolare = ${f(Mcr, 1)} kNm (L = ${f(Llt)} m)`, "Bernuzzi, (8.20) con C1 = 1"),
      passo("Snellezza e χLT", `λLT = √(W fyk / Mcr) = ${f(lamLT, 3)}; curva d, αLT = 0,76, λLT,0 = 0,2, β = 1 → ΦLT = ${f(PhiLT, 4)}, χLT = ${f(chiLT, 4)}`, `${NTC} [4.2.50]-[4.2.51], Tab. 4.2.IX`),
      passo("Resistenza allo svergolamento", `Mb,Rd = χLT W fyk / γM1 = ${f(Mb, 1)} kNm → ${f(M / Mb, 3)}`, `${NTC} [4.2.48]-[4.2.49]`),
    ] };
  }
  // Compressione e flessione: metodo A della Circolare 617/2009 (Bernuzzi (9.41)) con il momento risultante e Meq = Mmax.
  if (instabilita && M) {
    const amp = 1 - NEd / instabilita.Ncr;
    if (amp <= 0) throw new Error(`NEd = ${f(NEd, 1)} kN supera il carico critico Ncr = ${f(instabilita.Ncr, 1)} kN.`);
    const cLT = svergolamento?.chi ?? 1, t1 = NEd * 1000 / (instabilita.chi * p.A * fy / g1), t2 = M * 1e6 / (cLT * W * amp * fy / g1);
    pressoInflessione = { t1, t2, sfruttamento: t1 + t2, passi: [passo("Verifica di stabilità a presso-flessione",
      `NEd/(χ A fyk/γM1) + Meq/(χLT W (1 − NEd/Ncr) fyk/γM1) = ${f(t1, 3)} + ${f(t2, 3)} = ${f(t1 + t2, 3)} ${t1 + t2 <= 1 ? "≤" : ">"} 1 (Meq = M risultante, χLT = ${f(cLT, 3)})`,
      "Bernuzzi, (9.41); NTC 2018 §4.2.4.1.3.3")] };
    avvisi.push("Compressione con flessione: metodo A della Circolare 617/2009, Meq = Mmax a favore di sicurezza.");
  }
  if (T) avvisi.push("Torsione: la sezione chiusa non ingobba, la torsione è tutta uniforme.");
  const sfr = Math.max(sezione.sfruttamento, instabilita?.sfruttamento ?? 0, svergolamento?.sfruttamento ?? 0, pressoInflessione?.sfruttamento ?? 0);
  return { nome: tb.nome, sezione, instabilita, svergolamento, pressoInflessione, sfruttamento: sfr, avvisi,
    passi: [...passi, ...(instabilita?.passi ?? []), ...(svergolamento?.passi ?? []), ...(pressoInflessione?.passi ?? [])] };
}
