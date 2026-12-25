// Profili UPN in acciaio (sezione a U con ali inclinate): proprietà dalla geometria e verifiche SLU secondo le NTC 2018 §4.2.
// Classe: Tab. 4.2.III (anima) e 4.2.IV (piattabande esterne); taglio [4.2.19]; curva «c» delle sezioni a U attorno a ogni asse
// (Tab. 4.2.VIII, letta sulla pagina 102 del Suppl. ord. G.U. n. 42/2018); svergolamento con la curva «d» («altre sezioni», Tab. 4.2.IX(b)).
// La sezione ha un solo asse di simmetria: centro di taglio e baricentro non coincidono e l'asta compressa può sbandare e torcersi insieme.
// Carichi critici torsionale e flesso-torsionale: Bernuzzi, «Progetto e verifica delle strutture in acciaio», (7.31)-(7.32), pag. 189.
// Unità: mm, mm², N/mm²; momenti in kNm, forze in kN. Funzioni pure, provate in strumenti/prova_upn.ts.
import { torsioneMista, puntiU } from "./torsione_mista.js";
import { acciaioCarpenteria, limitiInterna, chi, ALFA_CURVE, GAMMA, E, G } from "./verifiche_acciaio.js";
import { CATALOGO_UPN } from "./profili_upn.js";

const NTC = "NTC 2018";
const f = (v, d = 2) => Number(v).toLocaleString("it-IT", { maximumFractionDigits: d });
const passo = (cosa, formula, fonte = "") => ({ cosa, formula, fonte });

/**
 * Spessore dell'ala alla distanza x dal dorso: faccia interna inclinata (8 % con tf misurato a b/2 dalla punta per h ≤ 300 mm;
 * 5 % con tf a (b − tw)/2 dalla punta oltre), raccordo r1 con l'anima e punta arrotondata r2, tangenti alla faccia inclinata.
 */
export function spessoreAla({ h, b, tw, tf, r1, r2 }) {
  const s = h <= 300 ? 0.08 : 0.05, xr = h <= 300 ? b / 2 : (b + tw) / 2, k = Math.hypot(1, s);
  const linea = (x) => tf + s * (xr - x);
  const x1 = tw + r1, c1 = linea(x1) + r1 * k, t1 = x1 - r1 * s / k;         // raccordo: centro e punto di tangenza
  const x2 = b - r2, c2 = linea(x2) - r2 * k, t2 = x2 + r2 * s / k;          // punta
  const g = (x) => x < t1 ? c1 - Math.sqrt(Math.max(0, r1 * r1 - (x - x1) ** 2)) : x > t2 ? c2 + Math.sqrt(Math.max(0, r2 * r2 - (x - x2) ** 2)) : linea(x);
  return Object.assign(g, { tratti: [tw, t1, t2, b] });
}

/** Proprietà della sezione dalla geometria [mm]: y asse forte (di simmetria), z asse debole; ys = distanza del baricentro dal dorso. */
export function proprietaU(p) {
  const { h, b, tw } = p, g = spessoreAla(p), H = h / 2, [a0, a1, a2, a3] = g.tratti;
  let A = h * tw, S = h * tw * tw / 2, J = h * tw ** 3 / 3, Iy = tw * h ** 3 / 12, Wply = tw * h * h / 4;
  for (const [u, v] of [[a0, a1], [a1, a2], [a2, a3]]) {                       // regola del punto medio; x = u + (v−u)·s² (3 − 2s) addensa agli estremi
    const n = 2000;
    for (let i = 0; i < n; i++) {
      const s = (i + 0.5) / n, x = u + (v - u) * s * s * (3 - 2 * s), dx = (v - u) * 6 * s * (1 - s) / n, t = g(x);
      A += 2 * t * dx; S += 2 * t * x * dx; J += 2 * t * x * x * dx;
      Iy += 2 * (H ** 3 - (H - t) ** 3) / 3 * dx; Wply += (H * H - (H - t) ** 2) * dx;
    }
  }
  const ys = S / A, Iz = J - A * ys * ys;
  return { A, ys, Iy, Iz, iy: Math.sqrt(Iy / A), iz: Math.sqrt(Iz / A), Wely: Iy / H, Welz: Iz / (b - ys), Wply };
}

/** Riconosce «UPN 200» (anche «UPN200», «U 200»). */
export function nomeUPN(testo) {
  const m = String(testo ?? "").trim().match(/^UP?N?\s*(\d+)$/i);
  return m && CATALOGO_UPN[`UPN ${m[1]}`] ? `UPN ${m[1]}` : null;
}
/** Profilo dall'archivio: A, I, W dalla geometria; It, Iw e posizione del centro di taglio dal catalogo (mm). */
export function profiloUPN(testo) {
  const nome = nomeUPN(testo), p = nome && CATALOGO_UPN[nome];
  if (!p) throw new Error(`Profilo ${testo} non in archivio: gli UPN vanno da 50 a 400 (${Object.keys(CATALOGO_UPN).map((k) => k.slice(4)).join(", ")}).`);
  const q = proprietaU(p), c = p.cat;
  return { nome, ...p, ...q, It: c.It * 1e4, Iw: c.Iw * 1e9, ym: c.ym * 10, e0: c.e0 * 10, Avz: q.A - 2 * p.b * p.tf + (p.tw + p.r1) * p.tf };
}

/** Classe (§4.2.3.1): anima parte interna, ali piattabande esterne con c = b − tw − r1. NEd > 0 compressione [kN], MEd [kNm] attorno a y. */
export function classificaUPN(p, acc, { NEd = 0, MEd = 0 } = {}) {
  const a = acciaioCarpenteria(acc, p.tf), eps = a.eps, N = Math.max(0, NEd) * 1000, M = Math.abs(MEd) * 1e6;
  let alfa = 1, psi = 1;
  if (M > 0 || !N) {
    alfa = Math.min(1, 0.5 * (1 + N / (p.d * p.tw * a.fyk)));
    const s1 = N / p.A + M / p.Iy * p.d / 2, s2 = N / p.A - M / p.Iy * p.d / 2; psi = s1 > 0 ? s2 / s1 : -1;
  }
  const da = (r, l) => (l.findIndex((x) => r <= x + 1e-9) + 1) || 4;
  const cw = p.d / p.tw, cf = (p.b - p.tw - p.r1) / p.tf, lw = limitiInterna({ eps, alfa, psi }), lf = [9 * eps, 10 * eps, 14 * eps];
  const kw = da(cw, lw), kf = da(cf, lf), classe = Math.max(kw, kf);
  return { classe, acciaio: a, anima: cw, ali: cf, passi: [
    passo("Anima", `c/t = d/tw = ${f(p.d, 1)}/${f(p.tw, 1)} = ${f(cw)}; α = ${f(alfa, 3)}, ψ = ${f(psi, 3)}; limiti classi 1-2-3: ${lw.map((l) => f(l)).join(" · ")} → classe ${kw}`, `${NTC} Tab. 4.2.III`),
    passo("Ali", `c/t = (b − tw − r1)/tf = ${f(cf)}; limiti 9ε · 10ε · 14ε = ${lf.map((l) => f(l)).join(" · ")} → classe ${kf}`, `${NTC} Tab. 4.2.IV`),
    passo("Classe della sezione", `la peggiore fra anima e ali: classe ${classe}`, `${NTC} §4.2.3.1`)] };
}

/** Carichi critici [N] di una sezione con y asse di simmetria, L in mm: flessionali y e z, torsionale, flesso-torsionale. */
export function carichiCritici(p, L) {
  const k = Math.PI ** 2 * E / (L * L), Ny = k * p.Iy, Nz = k * p.Iz, i02 = p.iy ** 2 + p.iz ** 2 + p.ym ** 2;
  const NT = (G * p.It + k * p.Iw) / i02, q = p.ym ** 2 / i02, beta = 1 - q, r = NT / Ny;
  return { Ny, Nz, NT, NTF: Ny / (2 * beta) * (1 + r - Math.sqrt((1 - r) ** 2 + 4 * q * r)), i0: Math.sqrt(i02), beta };
}

/**
 * Asta con profilo UPN. NEd > 0 compressione; MEd attorno all'asse forte y (di simmetria), Mz attorno a z; L0 [m] lunghezza d'inflessione,
 * la stessa per i due assi e per la torsione; Llt [m] distanza fra i ritegni torsionali; Tt [kNm] momento torcente;
 * schemaT e Lt [m]: schema e luce per la torsione con ingobbamento impedito (torsione_mista.js); senza schema l'ingobbamento è libero.
 * Resistenza a flessione in campo elastico: i cataloghi danno Wpl,y valido solo se la torsione è impedita (profili accoppiati).
 */
export function astaUPN({ profilo: nome, acciaio: acc = "S275", NEd = 0, MEd = 0, Mz = 0, VEd = 0, Tt = 0, L0 = 0, Llt = 0, fori = 0, d0 = 0, schemaT = "", Lt = 0 }) {
  const p = profiloUPN(nome), cl = classificaUPN(p, acc, { NEd, MEd }), a = cl.acciaio, fy = a.fyk, g0 = GAMMA.M0, g1 = GAMMA.M1;
  if (cl.classe === 4) throw new Error(`${p.nome} in ${acc} è di classe 4: serve la sezione efficace, non disponibile.`);
  const N = Math.abs(NEd), M = Math.abs(MEd), mz = Math.abs(Mz), V = Math.abs(VEd), T = Math.abs(Tt), fd = fy / g0, taud = fd / Math.sqrt(3);
  const Npl = p.A * fd / 1000, Mc = p.Wely * fd / 1e6, Mcz = p.Welz * fd / 1e6, Vc = p.Avz * taud / 1000, avvisi = [];
  const passi = [
    passo("Acciaio", `${acc}: fyk = ${fy} N/mm², ftk = ${a.ftk} N/mm² (tf = ${f(p.tf, 1)} mm); ε = √(235/fyk) = ${f(a.eps, 3)}`, `${NTC} Tab. 4.2.I`),
    passo("Sezione", `${p.nome}: A = ${f(p.A, 0)} mm², Iy = ${f(p.Iy / 1e4, 1)}·10⁴, Iz = ${f(p.Iz / 1e4, 1)}·10⁴ mm⁴, Wel,y = ${f(p.Wely / 1e3, 1)}·10³, Wel,z = ${f(p.Welz / 1e3, 1)}·10³ mm³ (punte delle ali); baricentro a ${f(p.ys, 1)} mm dal dorso, centro di taglio dalla parte opposta, a ${f(p.ym, 1)} mm dal baricentro`, "geometria con ali inclinate; It, Iw e centro di taglio dal catalogo ArcelorMittal (app/profili_upn.js)"),
    ...cl.passi,
    passo("Sforzo normale", `Npl,Rd = A fyk / γM0 = ${f(p.A, 0)} × ${fy} / 1,05 = ${f(Npl, 1)} kN → ${f(N / Npl, 3)}`, `${NTC} [4.2.6], [4.2.10]`),
  ];
  const uso = [N / Npl];
  let torsione = null, Vr = Vc;
  if (T) {
    const punti = puntiU(p), mista = schemaT ? torsioneMista({ p, punti, fyk: fy, gM0: g0, E, G, schema: schemaT, Tt, Lt, N: NEd, My: MEd, Mz, V: VEd }) : null;
    const Tu = mista ? mista.Ttmax : T, tau = Tu * 1e6 * Math.max(p.tf, p.tw) / p.It, rid = 1 - tau / (1.25 * taud);
    const tauW = mista ? mista.Twmax * 1e6 * Math.max(...punti.map((q) => q.Sw / q.t)) / p.Iw : 0;                       // τw massima della sezione
    Vr = rid > 0 ? Vc * Math.max(0, Math.sqrt(rid) - tauW / taud) : 0;
    torsione = { tau, tauW, mista, It: p.It, Vpl: Vc, VplT: Vr, sfruttamento: Math.max(tau / taud, mista?.sfruttamento ?? 0), passi: [...(mista?.passi ?? []),
      passo("Tensione da torsione uniforme", `τt = Tt t/It = ${f(Tu, 3)}·10⁶ × ${f(p.tf, 1)} / ${f(p.It / 1e4)}·10⁴ = ${f(tau, 1)} N/mm² ≤ fyk/(√3 γM0) = ${f(taud, 1)} → ${f(tau / taud, 3)}`, `Bernuzzi, (6.4c); ${NTC} [4.2.4], [4.2.28]`),
      passo("Taglio ridotto dalla torsione", `Vpl,T,Rd = Vpl,Rd [√(1 − τt/(1,25 fyk/(√3 γM0))) − τw/(fyk/(√3 γM0))] = ${f(Vr, 1)} kN (${mista ? `τw = ${f(tauW, 1)} N/mm², la massima della sezione` : "ingobbamento libero, τw = 0"})`, "Bernuzzi, (8.34b)")] };
    uso.push(tau / taud);
    if (mista) avvisi.push(...mista.avvisi); else avvisi.push("Torsione: solo la parte uniforme (ingobbamento libero in tutta l'asta); se un vincolo o il carico impedisce l'ingobbamento scegli lo schema di torsione e si calcola anche Tw,Ed [4.2.29].");
  }
  if (V) {
    uso.push(Vr > 0 ? V / Vr : Infinity);
    passi.push(passo("Taglio", `Av = A − 2 b tf + (tw + r) tf = ${f(p.Avz, 0)} mm²; Vc,Rd = Av fyk / (√3 γM0) = ${f(Vc, 1)} kN${T ? `; con la torsione ${f(Vr, 1)} kN` : ""} → ${f(V / Vr, 3)}`, `${NTC} [4.2.17], [4.2.19]`));
    avvisi.push(`Un carico nel piano dell'anima non passa per il centro di taglio: nasce una torsione T = V e0, con e0 = ${f(p.e0, 1)} mm (qui fino a ${f(V * p.e0 / 1000, 2)} kNm). Se il carico è lì e nulla impedisce la rotazione, scrivila in Tt.`);
  }
  const rho = V > 0.5 * Vr ? (2 * V / Vr - 1) ** 2 : 0;
  if (M || mz) {
    const s = N * 1000 / p.A + M * 1e6 / p.Wely + mz * 1e6 / p.Welz, fr = Math.max(0, 1 - rho) * fd;
    passi.push(passo("Flessione, verifica elastica", `Mc,y,Rd = Wel,y fyk/γM0 = ${f(Mc)} kNm${mz ? `, Mc,z,Rd = ${f(Mcz)} kNm` : ""}; σ = N/A + My/Wel,y${mz ? " + Mz/Wel,z" : ""} = ${f(s, 1)} N/mm² rispetto a ${rho ? `(1 − ρ) fyk/γM0, ρ = (2VEd/Vc,Rd − 1)² = ${f(rho, 3)} su tutta la sezione, a favore di sicurezza` : "fyk/γM0"} = ${f(fr, 1)} N/mm² → ${f(s / fr, 3)}`, `${NTC} §4.2.3.2, [4.2.4]${rho ? ", [4.2.31]" : ""}`));
    uso.push(fr > 0 ? s / fr : Infinity);
    if (M) avvisi.push("Flessione con il modulo elastico: quello plastico vale solo se la torsione è impedita (nota dei cataloghi ArcelorMittal).");
  }
  const sezione = { classe: cl.classe, proprieta: p, Npl, Mc, Mcz, Vc, Vred: Vr, rho, sfruttamento: Math.max(...uso), passi, avvisi: [] };

  let trazione = null;
  if (NEd < 0 && fori > 0) {
    const Anet = p.A - fori * d0 * p.tf;
    if (!(Anet > 0)) throw new Error("I fori tolgono tutta la sezione: controlla numero e diametro.");
    const Nu = 0.9 * Anet * a.ftk / GAMMA.M2 / 1000, Nt = Math.min(Npl, Nu);
    trazione = { Anet, Npl, Nu, Nt, sfruttamento: N / Nt, passi: [
      passo("Sezione netta", `Anet = A − n d0 tf = ${f(p.A, 0)} − ${fori} × ${f(d0)} × ${f(p.tf, 1)} = ${f(Anet, 0)} mm² (spessore dell'ala, il maggiore)`, `${NTC} §4.2.4.1.2.1`),
      passo("Verifica a trazione", `Nu,Rd = 0,9 Anet ftk/γM2 = ${f(Nu, 1)} kN; Nt,Rd = min(Npl,Rd; Nu,Rd) = ${f(Nt, 1)} kN → ${f(N / Nt, 3)}`, `${NTC} [4.2.5]-[4.2.7]`)] };
    avvisi.push("Se l'UPN è collegato solo sull'anima o su un'ala, lo sforzo è eccentrico rispetto al baricentro: aggiungi il momento che ne nasce.");
  }
  let instabilita = null, svergolamento = null, pressoInflessione = null;
  if (NEd > 0 && L0 > 0) {
    const L = L0 * 1000, cr = carichiCritici(p, L);
    const modi = [["y", cr.Ny], ["z", cr.Nz], ["flesso-torsionale", cr.NTF]].map(([modo, Ncr]) => {
      const lam = Math.sqrt(p.A * fy / Ncr), c = chi(lam, ALFA_CURVE.c), trascura = lam < 0.2 || NEd * 1000 < 0.04 * Ncr, x = trascura ? 1 : c.chi;
      return { modo, Ncr: Ncr / 1000, lam, Phi: c.Phi, chi: x, trascura, Nb: x * p.A * fy / g1 / 1000 };
    });
    const w = modi.reduce((m, x) => (x.Nb < m.Nb ? x : m)), sn = L / p.iz;
    if (sn > 200) avvisi.push(`Snellezza λz = ${f(sn, 0)} oltre 200 (§4.2.4.1.3.1).`);
    const nomi = { y: "attorno a y", z: "attorno a z", "flesso-torsionale": "flesso-torsionale" };
    const ps = [
      passo("Carichi critici flessionali", `Ncr = π² E I / L0², L0 = ${f(L0)} m: Ncr,y = ${f(cr.Ny / 1000, 1)} kN, Ncr,z = ${f(cr.Nz / 1000, 1)} kN; λz = L0/iz = ${f(sn, 1)}`, `${NTC} §4.2.4.1.3.1, [4.2.47]`),
      passo("Carico critico torsionale", `i0² = iy² + iz² + y0² = ${f(cr.i0 ** 2, 0)} mm² (y0 = ${f(p.ym, 1)} mm); Ncr,T = (G It + π² E Iw / L²)/i0² = ${f(cr.NT / 1000, 1)} kN, It = ${f(p.It / 1e4)}·10⁴ mm⁴, Iw = ${f(p.Iw / 1e9)}·10⁹ mm⁶`, "Bernuzzi, (7.31)"),
      passo("Carico critico flesso-torsionale", `β = 1 − (y0/i0)² = ${f(cr.beta, 4)}; Ncr,TF = Ncr,y/(2β) [1 + Ncr,T/Ncr,y − √((1 − Ncr,T/Ncr,y)² + 4 (y0/i0)² Ncr,T/Ncr,y)] = ${f(cr.NTF / 1000, 1)} kN`, "Bernuzzi, (7.32); la norma chiede Ncr per la modalità di collasso appropriata, Tab. 4.2.VIII"),
      ...modi.map((m) => passo(`Instabilità ${nomi[m.modo]}`, `λ̄ = √(A fyk / Ncr) = ${f(m.lam, 4)}; curva c, α = 0,49; ${m.trascura ? "instabilità trascurabile, χ = 1" : `Φ = ${f(m.Phi, 4)}, χ = ${f(m.chi, 4)}`}; Nb,Rd = χ A fyk / γM1 = ${f(m.Nb, 1)} kN`, `${NTC} [4.2.42], [4.2.44], [4.2.45], Tab. 4.2.VIII`)),
      passo("Verifica di instabilità", `NEd / Nb,Rd = ${f(NEd, 1)} / ${f(w.Nb, 1)} = ${f(NEd / w.Nb, 3)} (decide il modo ${w.modo})`, `${NTC} [4.2.41]`),
    ];
    instabilita = { modi, Ncr: w.Ncr, lam: w.lam, chi: w.chi, Nb: w.Nb, sfruttamento: NEd / w.Nb, passi: ps, passiAsta: ps };
  }
  if (M && Llt > 0) {
    const L = Llt * 1000, k = Math.PI ** 2 * E * p.Iz / (L * L), Mcr = k * Math.sqrt(p.Iw / p.Iz + G * p.It / k) / 1e6;
    const lam = Math.sqrt(p.Wely * fy / (Mcr * 1e6)), c = chi(lam, ALFA_CURVE.d), x = lam <= 0.2 ? 1 : c.chi, Mb = x * p.Wely * fy / g1 / 1e6;
    svergolamento = { Mcr, lam, chi: x, Mb, sfruttamento: M / Mb, passi: [
      passo("Momento critico", `Mcr = (π² E Iz/L²) √(Iw/Iz + L² G It/(π² E Iz)) = ${f(Mcr, 1)} kNm (L = ${f(Llt)} m, momento uniforme, carico nel centro di taglio)`, "Bernuzzi, (8.20) con C1 = 1: si flette attorno all'asse di simmetria, zj = 0"),
      passo("Snellezza e χLT", `λLT = √(Wel,y fyk / Mcr) = ${f(lam, 3)}; curva d, αLT = 0,76, λLT,0 = 0,2, β = 1 → ΦLT = ${f(c.Phi, 4)}, χLT = ${f(x, 4)}`, `${NTC} [4.2.50]-[4.2.51], Tab. 4.2.IX`),
      passo("Resistenza allo svergolamento", `Mb,Rd = χLT Wel,y fyk / γM1 = ${f(Mb, 1)} kNm → ${f(M / Mb, 3)}`, `${NTC} [4.2.48]-[4.2.49]`)] };
  }
  if (instabilita && (M || mz)) {
    const ny = instabilita.modi[0].Ncr, nz = instabilita.modi[1].Ncr, ay = 1 - NEd / ny, az = 1 - NEd / nz, cLT = svergolamento?.chi ?? 1;
    if ((M && ay <= 0) || (mz && az <= 0)) throw new Error(`NEd = ${f(NEd, 1)} kN supera il carico critico (Ncr,y = ${f(ny, 1)} kN, Ncr,z = ${f(nz, 1)} kN).`);
    const t1 = NEd / instabilita.Nb, t2 = M ? M * 1e6 / (cLT * p.Wely * ay * fy / g1) : 0, t3 = mz ? mz * 1e6 / (p.Welz * az * fy / g1) : 0, s = t1 + t2 + t3;
    pressoInflessione = { t1, t2, t3, sfruttamento: s, passi: [passo("Verifica di stabilità a presso-flessione", `NEd/(χmin A fyk/γM1) + My/(χLT Wel,y (1 − NEd/Ncr,y) fyk/γM1) + Mz/(Wel,z (1 − NEd/Ncr,z) fyk/γM1) = ${f(t1, 3)} + ${f(t2, 3)} + ${f(t3, 3)} = ${f(s, 3)} ${s <= 1 ? "≤" : ">"} 1 (Meq = Mmax, χLT = ${f(cLT, 3)})`, "Bernuzzi, (9.41); NTC 2018 §4.2.4.1.3.3")] };
    avvisi.push(`Compressione con flessione: metodo A della Circolare 617/2009, Meq = Mmax a favore di sicurezza${svergolamento ? "" : ", torsione considerata impedita (χLT = 1)"}.`);
  }
  const parti = [instabilita, svergolamento, pressoInflessione, trazione, torsione].filter(Boolean);
  return { nome: p.nome, sezione, instabilita, svergolamento, pressoInflessione, trazione, torsione, avvisi,
    sfruttamento: Math.max(sezione.sfruttamento, ...parti.map((x) => x.sfruttamento)), passi: [...passi, ...parti.flatMap((x) => x.passi)] };
}
