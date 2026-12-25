// Tubi rettangolari e quadri in acciaio (sezioni cave), formati a caldo (RHS, SHS) o a freddo (CFRHS, CFSHS): verifiche SLU, NTC 2018 §4.2.
// Raggi degli spigoli: a caldo UNI EN 10210-2, esterno 1,5 t e interno t; a freddo UNI EN 10219-2, esterno 2t, 2,5t, 3t e interno t, 1,5t, 2t
// per t ≤ 6, t ≤ 10, t > 10 mm, come riportati nelle note del «Blue Book» SCI (steelforlifebluebook.co.uk, consultato il 25/12/2026).
// Classe: Tab. 4.2.III con c = h − 3t (la stessa larghezza usata dal Blue Book per i due tipi); taglio [4.2.22], con la torsione [4.2.25];
// curva «a» a caldo e «c» a freddo (Tab. 4.2.VIII); svergolamento con la curva «d» («altre sezioni», Tab. 4.2.IX(b)).
// Unità: mm, mm², N/mm²; momenti in kNm, forze in kN. Funzioni pure, provate in strumenti/prova_rettangolari.ts.
import { sezioneEfficaceInflessa } from "./classe4.js";
import { acciaioCarpenteria, limitiInterna, chi, ALFA_CURVE, GAMMA, E, G } from "./verifiche_acciaio.js";

const NTC = "NTC 2018";
const f = (v, d = 2) => Number(v).toLocaleString("it-IT", { maximumFractionDigits: d });
const passo = (cosa, formula, fonte = "") => ({ cosa, formula, fonte });

/** Raggi esterno e interno degli spigoli [mm]. */
export function raggi(t, freddo = false) {
  if (!freddo) return { ro: 1.5 * t, ri: t };
  const k = t <= 6 ? 2 : t <= 10 ? 2.5 : 3;
  return { ro: k * t, ri: (k - 1) * t };
}

/**
 * Riconosce «RHS 200x100x8», «SHS 100x5» (o «SHS 100x100x5») formati a caldo, «CFRHS 200x100x8» e «CFSHS 100x5» a freddo; anche HFRHS, HFSHS
 * e «tubo 200x100x8». Il lato maggiore è l'altezza. Restituisce null se non è un tubo rettangolare.
 */
export function nomeRettangolare(testo) {
  const m = String(testo ?? "").trim().match(/^(hf|cf)?(rhs|shs|tubo)\s*(\d+(?:[.,]\d+)?)\s*[x×*]\s*(\d+(?:[.,]\d+)?)(?:\s*[x×*]\s*(\d+(?:[.,]\d+)?))?$/i);
  if (!m) return null;
  const v = [m[3], m[4], m[5]].filter((x) => x !== undefined).map((x) => Number(x.replace(",", "."))), tipo = m[2].toLowerCase();
  if (v.length === 2 && tipo !== "shs") return null;                          // «tubo 168x8» è un tubo tondo
  if (tipo === "tubo" && m[1]) return null;
  const [p, q, t] = v.length === 2 ? [v[0], v[0], v[1]] : v, h = Math.max(p, q), b = Math.min(p, q), freddo = m[1]?.toLowerCase() === "cf";
  if (tipo === "shs" && h !== b) return null;
  if (!(t > 0 && b > 2 * raggi(t, freddo).ro)) return null;
  return { h, b, t, freddo, nome: `${freddo ? "CF" : ""}${h === b ? `SHS ${f(h, 1)}` : `RHS ${f(h, 1)}x${f(b, 1)}`}x${f(t, 2)}` };
}

// Rettangolo pieno B × H con spigoli di raggio r: area, momento d'inerzia e modulo plastico attorno all'asse parallelo a B.
function pieno(B, H, r) {
  const As = (1 - Math.PI / 4) * r * r, d = r * (10 - 3 * Math.PI) / (12 - 3 * Math.PI);   // parte mancante a ogni spigolo e suo baricentro dal bordo
  const Is = r ** 4 * (1 / 3 - Math.PI / 16 - 1 / (9 * (4 - Math.PI)));
  return { A: B * H - 4 * As, I: B * H ** 3 / 12 - 4 * (Is + As * (H / 2 - d) ** 2), W: B * H * H / 4 - 4 * As * (H / 2 - d) };
}
/** Proprietà della sezione cava, differenza di due rettangoli arrotondati; It e Wt con la linea media (formule del Blue Book). */
export function proprietaRettangolare({ h, b, t, freddo = false }) {
  const { ro, ri } = raggi(t, freddo), y = [pieno(b, h, ro), pieno(b - 2 * t, h - 2 * t, ri)], z = [pieno(h, b, ro), pieno(h - 2 * t, b - 2 * t, ri)];
  const A = y[0].A - y[1].A, Iy = y[0].I - y[1].I, Iz = z[0].I - z[1].I;
  const rm = (ro + ri) / 2, u = 2 * (b + h - 2 * t) - 2 * rm * (4 - Math.PI), Am = (b - t) * (h - t) - rm * rm * (4 - Math.PI);
  const It = u * t ** 3 / 3 + 4 * Am * Am * t / u, Wt = It / (t + 2 * Am / u);
  return { h, b, t, freddo, ro, ri, A, Iy, Iz, iy: Math.sqrt(Iy / A), iz: Math.sqrt(Iz / A), Wely: 2 * Iy / h, Welz: 2 * Iz / b, Wply: y[0].W - y[1].W, Wplz: z[0].W - z[1].W,
    It, Wt, Am, u, Avz: A * h / (b + h), Avy: A * b / (b + h) };
}

/** Classe (Tab. 4.2.III): lati verticali parti interne compresse e inflesse, lati orizzontali parti interne compresse. Con Mz tutti i lati si considerano compressi. */
export function classificaRettangolare(p, acc, { NEd = 0, MEd = 0, Mz = 0 } = {}) {
  const a = acciaioCarpenteria(acc, p.t), eps = a.eps, N = Math.max(0, NEd) * 1000, M = Math.abs(MEd) * 1e6;
  const ch = p.h - 3 * p.t, cb = p.b - 3 * p.t;
  let alfa = 1, psi = 1;
  if (M > 0 && !Mz) {
    alfa = Math.min(1, 0.5 * (1 + N / (2 * ch * p.t * a.fyk)));
    const s1 = N / p.A + M / p.Iy * ch / 2, s2 = N / p.A - M / p.Iy * ch / 2; psi = s2 / s1;
  }
  const da = (r, l) => (l.findIndex((x) => r <= x + 1e-9) + 1) || 4;
  const lh = limitiInterna({ eps, alfa, psi }), lb = limitiInterna({ eps }), kh = da(ch / p.t, lh), kb = da(cb / p.t, lb), classe = Math.max(kh, kb);
  return { classe, acciaio: a, ch, cb, passo: passo("Classe della sezione", `lati h: c/t = (h − 3t)/t = ${f(ch / p.t)}, α = ${f(alfa, 3)}, ψ = ${f(psi, 3)}, limiti ${lh.map((l) => f(l)).join(" · ")} → ${kh}; lati b: c/t = ${f(cb / p.t)}, limiti 33ε · 38ε · 42ε = ${lb.map((l) => f(l)).join(" · ")} → ${kb}; ε = ${f(eps, 3)} → classe ${classe}`, `${NTC} Tab. 4.2.III`) };
}

/** Area efficace in compressione (classe 4): i quattro lati sono parti interne, kσ = 4, ρ = (λp − 0,22)/λp² se λp > 0,673. */
export function areaEfficaceRettangolare(p, eps) {
  const lati = [p.h - 3 * p.t, p.b - 3 * p.t].map((c) => { const lp = c / p.t / (56.8 * eps), rho = lp <= 0.673 ? 1 : Math.min(1, (lp - 0.22) / (lp * lp)); return { c, lp, rho, persa: 2 * (1 - rho) * c * p.t }; });
  const Aeff = p.A - lati[0].persa - lati[1].persa;
  return { Aeff, lati, passo: passo("Area efficace (classe 4)", lati.map((x, i) => `lati ${i ? "b" : "h"}: λp = (c/t)/(28,4 ε √4) = ${f(x.lp, 3)} → ρ = ${f(x.rho, 3)}`).join("; ") + `; Aeff = ${f(Aeff, 0)} mm²`, `${NTC} §4.2.3.1, [4.2.10]; UNI EN 1993-1-5 secondo Bernuzzi (12.22)-(12.23)`) };
}

/**
 * Modulo efficace per la flessione attorno a "y" (piano di h) o "z" (piano di b), classe 4. Se con la sola flessione la classe è 3 o migliore
 * resta il modulo elastico. Le larghezze c = h − 3t e b − 3t sono quelle della classificazione.
 */
export function moduloEfficaceRettangolare(p, acc, asse) {
  const y = asse === "y", [h, b, I, W] = y ? [p.h, p.b, p.Iy, p.Wely] : [p.b, p.h, p.Iz, p.Welz], a = acciaioCarpenteria(acc, p.t);
  // per l'asse z si classifica il tubo ruotato, con i lati scambiati
  const cl = classificaRettangolare(y ? p : { ...p, h: p.b, b: p.h, Iy: p.Iz, Iz: p.Iy }, acc, { MEd: 1 });
  if (cl.classe < 4) return { Weff: W, elastico: true, passo: passo(`Modulo di resistenza attorno a ${asse}`, `con la sola flessione la sezione è di classe ${cl.classe}: Weff,${asse} = Wel,${asse} = ${f(W / 1e3, 1)}·10³ mm³`, `${NTC} [4.2.13], [4.2.14]`) };
  const e = sezioneEfficaceInflessa({ A: p.A, I, h, eps: a.eps, anime: { c: h - 3 * p.t, t: p.t, n: 2 }, ala: { cb: b - 3 * p.t, t: p.t, y: (h - p.t) / 2 } });
  return { ...e, elastico: false, passo: passo(`Modulo efficace attorno a ${asse} (classe 4)`, `lato compresso: λp = ${f(e.lamAla, 3)}, ρ = ${f(e.rhoAla, 3)}; lati inflessi (dopo ${e.iterazioni.length} iterazioni): ψ = ${f(e.psi, 3)}, kσ = ${f(e.k, 2)}, λp = ${f(e.lamAnima, 3)}, ρ = ${f(e.rhoAnima, 3)}; asse neutro spostato di ${f(-e.yG, 2)} mm verso il lembo teso; Weff,${asse} = ${f(e.Weff / 1e3, 1)}·10³ mm³ (Wel = ${f(W / 1e3, 1)}·10³)`, `${NTC} §4.2.3.1, [4.2.14]; UNI EN 1993-1-5 secondo Bernuzzi, §12.4 (12.21)-(12.23), Tab. 12.4`) };
}

/**
 * Momento plastico ridotto da N, distribuzione plastica esatta: la fascia centrale |y| ≤ e porta N, il resto porta M.
 * asse "y" (flessione nel piano di h) o "z". fd in N/mm², N in N; restituisce N·mm.
 */
export function momentoRidottoRettangolare(p, asse, fd, N, n = 4000) {
  const [H, B] = asse === "y" ? [p.h, p.b] : [p.b, p.h], t = p.t;
  const larg = (y, h, b, r) => { if (y >= h / 2) return 0; const u = y - (h / 2 - r); return u <= 0 ? b : b - 2 * (r - Math.sqrt(Math.max(0, r * r - u * u))); };
  const dy = H / 2 / n; let resto = Math.abs(N) / fd / 2, M = 0;
  for (let i = 0; i < n; i++) {
    const y = (i + 0.5) * dy, a = (larg(y, H, B, p.ro) - larg(y, H - 2 * t, B - 2 * t, p.ri)) * dy;
    const presa = Math.min(a, resto); resto -= presa; M += (a - presa) * y;
  }
  return resto > 1e-6 * p.A ? 0 : 2 * fd * M;
}

/**
 * Asta con tubo rettangolare o quadro. NEd > 0 compressione; MEd nel piano dell'altezza h, Mz nel piano di b, VEd parallelo ad h;
 * L0 [m] lunghezza d'inflessione nei due piani; Llt [m] distanza fra i ritegni torsionali.
 */
export function astaRettangolare({ profilo: nome, acciaio: acc = "S275", NEd = 0, MEd = 0, Mz = 0, VEd = 0, Tt = 0, L0 = 0, Llt = 0 }) {
  const q = nomeRettangolare(nome);
  if (!q) throw new Error(`${nome}: scrivi il tubo come RHS 200x100x8 o SHS 100x5 (a caldo), CFRHS 200x100x8 o CFSHS 100x5 (a freddo); lati e spessore in mm, con b maggiore di due raggi esterni.`);
  if (q.t > 40) throw new Error(`${q.nome}: spessore oltre 40 mm, fuori dalle dimensioni previste.`);
  const p = proprietaRettangolare(q), cl = classificaRettangolare(p, acc, { NEd, MEd, Mz }), a = cl.acciaio, fy = a.fyk, g0 = GAMMA.M0, g1 = GAMMA.M1;
  const N = Math.abs(NEd), M = Math.abs(MEd), mz = Math.abs(Mz), V = Math.abs(VEd), T = Math.abs(Tt), fd = fy / g0, taud = fd / Math.sqrt(3);
  const ef = cl.classe === 4 && NEd > 0 ? areaEfficaceRettangolare(p, a.eps) : null, Ac = ef ? ef.Aeff : p.A, Asim = ef ? "Aeff" : "A";
  const wy = cl.classe === 4 && M ? moduloEfficaceRettangolare(p, acc, "y") : null, wz = cl.classe === 4 && mz ? moduloEfficaceRettangolare(p, acc, "z") : null;
  const plastica = cl.classe <= 2, Wy = plastica ? p.Wply : wy?.Weff ?? p.Wely, Wz = plastica ? p.Wplz : wz?.Weff ?? p.Welz, W_ = plastica ? "Wpl" : cl.classe === 4 ? "Weff" : "Wel";
  const Npl = Ac * fd / 1000, Mc = Wy * fd / 1e6, Mcz = Wz * fd / 1e6, Vc = p.Avz * taud / 1000, tau = T * 1e6 / p.Wt, Vred = Vc * Math.max(0, 1 - tau / taud);
  const curva = q.freddo ? "c" : "a", tipo = q.freddo ? "formato a freddo" : "formato a caldo", avvisi = [`Tubo ${tipo}: curva d'instabilità «${curva}» (Tab. 4.2.VIII)${q.freddo ? "" : "; per i tubi formati a freddo (CFRHS, CFSHS) la curva è «c»"}.`];
  const passi = [
    passo("Acciaio", `${acc}: fyk = ${fy} N/mm², ftk = ${a.ftk} N/mm² (t = ${f(p.t)} mm)`, `${NTC} Tab. 4.2.II`),
    passo("Sezione", `${q.nome}, ${tipo}, raggi ${f(p.ro, 1)} e ${f(p.ri, 1)} mm: A = ${f(p.A, 0)} mm², Iy = ${f(p.Iy / 1e4, 1)}·10⁴, Iz = ${f(p.Iz / 1e4, 1)}·10⁴ mm⁴, Wel,y = ${f(p.Wely / 1e3, 1)}·10³, Wpl,y = ${f(p.Wply / 1e3, 1)}·10³ mm³, It = ${f(p.It / 1e4, 1)}·10⁴ mm⁴`, `geometria con i raggi della UNI EN ${q.freddo ? "10219-2" : "10210-2"}`),
    cl.passo, ...[ef, wy, wz].filter(Boolean).map((x) => x.passo),
    passo("Sforzo normale", `${NEd > 0 ? "Nc,Rd" : "Npl,Rd"} = ${Asim} fyk / γM0 = ${f(Ac, 0)} × ${fy} / 1,05 = ${f(Npl, 1)} kN → ${f(N / Npl, 3)}`, `${NTC} [4.2.6], [4.2.10]`),
  ];
  const uso = [N / Npl];
  if (T) {
    uso.push(tau / taud);
    passi.push(passo("Torsione uniforme", `τt = Tt/Wt = ${f(T)}·10⁶ / ${f(p.Wt / 1e3, 1)}·10³ = ${f(tau, 1)} N/mm² ≤ fyk/(√3 γM0) = ${f(taud, 1)} → ${f(tau / taud, 3)}`, `${NTC} [4.2.26], [4.2.28]; Wt = It/(t + 2Am/u)`));
    avvisi.push("Torsione: nella sezione chiusa l'ingobbamento è trascurato e la torsione è presa tutta uniforme.");
  }
  if (V) {
    uso.push(Vred > 0 ? V / Vred : Infinity);
    passi.push(passo("Taglio", `Av = A h/(b + h) = ${f(p.Avz, 0)} mm²; Vc,Rd = Av fyk / (√3 γM0) = ${f(Vc, 1)} kN${T ? `; con la torsione [1 − τt/(fyk/(√3 γM0))] Vc,Rd = ${f(Vred, 1)} kN` : ""} → ${f(V / Vred, 3)}`, `${NTC} [4.2.17], [4.2.22]${T ? ", [4.2.25]" : ""}`));
    if ((p.h - 2 * p.t) / p.t > 72 * a.eps) avvisi.push(`hw/t = ${f((p.h - 2 * p.t) / p.t)} > 72 ε: serve la verifica di instabilità dell'anima a taglio (§4.2.4.1.3.4) [4.2.27].`);
  }
  const rho = V > 0.5 * Vred ? (2 * V / Vred - 1) ** 2 : 0;
  let biassiale = null;
  if (M || mz) {
    const fr = Math.max(0, 1 - rho) * fd, nota = rho ? `; taglio oltre 0,5 Vc,Rd: ρ = (2VEd/Vc,Rd − 1)² = ${f(rho, 3)}, fyk ridotta a (1 − ρ) fyk su tutta la sezione, a favore di sicurezza` : "";
    let u;
    if (plastica) {
      const MNy = momentoRidottoRettangolare(p, "y", fr, N * 1000) / 1e6, MNz = momentoRidottoRettangolare(p, "z", fr, N * 1000) / 1e6;
      u = (M ? M / MNy : 0) + (mz ? mz / MNz : 0);
      passi.push(passo("Flessione", `${N ? "MN,y,Rd" : "Mc,y,Rd"} = ${f(MNy)} kNm${mz ? `, ${N ? "MN,z,Rd" : "Mc,z,Rd"} = ${f(MNz)} kNm` : ""}${N ? " (distribuzione plastica esatta, la fascia centrale porta N)" : " (Wpl fyk/γM0)"}${nota}; ${mz ? "My/MN,y + Mz/MN,z" : "MEd/MRd"} = ${f(u, 3)}`, `${NTC} [4.2.12]${N ? ", §4.2.4.1.2.7 (sezioni generiche di classe 1 e 2)" : ""}${mz ? ", [4.2.39]" : ""}${rho ? ", [4.2.31]" : ""}`));
      if (mz) biassiale = { MNy, MNz, sfruttamento: u, passi: [] };
    } else {
      const s = N * 1000 / Ac + M * 1e6 / Wy + mz * 1e6 / Wz; u = s / fr;
      passi.push(passo(`Flessione, verifica elastica (classe ${cl.classe})`, `σ = N/${Asim} + My/${W_},y${mz ? ` + Mz/${W_},z` : ""} = ${f(s, 1)} N/mm² rispetto a ${f(fr, 1)} N/mm² → ${f(u, 3)}${nota}`, `${NTC} §4.2.4.1.2.8, [4.2.4]${cl.classe === 4 ? "; Bernuzzi, (9.20b)" : ""}${rho ? ", [4.2.31]" : ""}`));
    }
    uso.push(Number.isFinite(u) ? u : Infinity);
  }
  const sezione = { classe: cl.classe, proprieta: p, Aeff: ef?.Aeff, Weffy: wy?.Weff, Weffz: wz?.Weff, Npl, Mc, Mcz, Vc, Vred, tauT: tau, rho, sfruttamento: Math.max(...uso), passi, avvisi: [] };

  let instabilita = null, svergolamento = null, pressoInflessione = null;
  if (NEd > 0 && L0 > 0) {
    const L = L0 * 1000;
    const assi = [["y", p.Iy, p.iy], ["z", p.Iz, p.iz]].map(([asse, I, i]) => {
      const Ncr = Math.PI ** 2 * E * I / (L * L) / 1000, lam = Math.sqrt(Ac * fy / (Ncr * 1000)), c = chi(lam, ALFA_CURVE[curva]), trascura = lam < 0.2 || NEd < 0.04 * Ncr, x = trascura ? 1 : c.chi;
      return { asse, Ncr, lam, Phi: c.Phi, chi: x, trascura, sn: L / i, Nb: x * Ac * fy / g1 / 1000 };
    });
    const w = assi[1].Nb <= assi[0].Nb ? assi[1] : assi[0];
    if (assi[1].sn > 200) avvisi.push(`Snellezza λz = ${f(assi[1].sn, 0)} oltre 200 (§4.2.4.1.3.1).`);
    const ps = [...assi.map((x) => passo(`Instabilità attorno a ${x.asse}`, `Ncr = π² E I${x.asse} / L0² = ${f(x.Ncr, 1)} kN, λ = L0/i = ${f(x.sn, 1)}; λ̄ = √(${Asim} fyk / Ncr) = ${f(x.lam, 4)}; curva ${curva}, α = ${f(ALFA_CURVE[curva])}; ${x.trascura ? "instabilità trascurabile, χ = 1" : `Φ = ${f(x.Phi, 4)}, χ = ${f(x.chi, 4)}`}; Nb,Rd = χ ${Asim} fyk / γM1 = ${f(x.Nb, 1)} kN`, `${NTC} ${ef ? "[4.2.43], [4.2.46]" : "[4.2.42], [4.2.45]"}, [4.2.44], Tab. 4.2.VIII`)),
      passo("Verifica di instabilità", `NEd / Nb,Rd = ${f(NEd, 1)} / ${f(w.Nb, 1)} = ${f(NEd / w.Nb, 3)} (asse ${w.asse})`, `${NTC} [4.2.41]`)];
    instabilita = { assi, Ncr: w.Ncr, lam: w.lam, chi: w.chi, Nb: w.Nb, sfruttamento: NEd / w.Nb, passi: ps, passiAsta: ps };
  }
  if (M && Llt > 0) {
    const Mcr = Math.PI / (Llt * 1000) * Math.sqrt(E * p.Iz * G * p.It) / 1e6, lam = Math.sqrt(Wy * fy / (Mcr * 1e6)), c = chi(lam, ALFA_CURVE.d), x = lam <= 0.2 ? 1 : c.chi, Mb = x * Wy * fy / g1 / 1e6;
    svergolamento = { Mcr, lam, chi: x, Mb, sfruttamento: M / Mb, passi: [
      passo("Momento critico", `Mcr = (π/L) √(E Iz G It), ingobbamento trascurato (Iw = 0), = ${f(Mcr, 1)} kNm (L = ${f(Llt)} m)`, "Bernuzzi, (8.20) con C1 = 1"),
      passo("Snellezza e χLT", `λLT = √(${W_},y fyk / Mcr) = ${f(lam, 3)}; curva d, αLT = 0,76, λLT,0 = 0,2, β = 1 → ΦLT = ${f(c.Phi, 4)}, χLT = ${f(x, 4)}`, `${NTC} [4.2.50]-[4.2.51], Tab. 4.2.IX`),
      passo("Resistenza allo svergolamento", `Mb,Rd = χLT ${W_},y fyk / γM1 = ${f(Mb, 1)} kNm → ${f(M / Mb, 3)}`, `${NTC} [4.2.48]-[4.2.49]`)] };
  }
  if (instabilita && (M || mz)) {
    const [y, z] = instabilita.assi, ay = 1 - NEd / y.Ncr, az = 1 - NEd / z.Ncr, cLT = svergolamento?.chi ?? 1;
    if ((M && ay <= 0) || (mz && az <= 0)) throw new Error(`NEd = ${f(NEd, 1)} kN supera il carico critico (Ncr,y = ${f(y.Ncr, 1)} kN, Ncr,z = ${f(z.Ncr, 1)} kN).`);
    const t1 = NEd / instabilita.Nb, t2 = M * 1e6 / (cLT * Wy * ay * fy / g1), t3 = mz ? mz * 1e6 / (Wz * az * fy / g1) : 0, s = t1 + t2 + t3;
    pressoInflessione = { t1, t2, t3, sfruttamento: s, passi: [passo("Verifica di stabilità a presso-flessione", `NEd/(χmin ${Asim} fyk/γM1) + My/(χLT ${W_},y (1 − NEd/Ncr,y) fyk/γM1) + Mz/(${W_},z (1 − NEd/Ncr,z) fyk/γM1) = ${f(t1, 3)} + ${f(t2, 3)} + ${f(t3, 3)} = ${f(s, 3)} ${s <= 1 ? "≤" : ">"} 1 (Meq = Mmax, χLT = ${f(cLT, 3)})`, "Bernuzzi, (9.41); NTC 2018 §4.2.4.1.3.3")] };
    avvisi.push("Compressione con flessione: metodo A della Circolare 617/2009, Meq = Mmax a favore di sicurezza.");
  }
  const parti = [instabilita, svergolamento, pressoInflessione].filter(Boolean);
  return { nome: q.nome, sezione, instabilita, svergolamento, pressoInflessione, biassiale, avvisi,
    sfruttamento: Math.max(sezione.sfruttamento, ...parti.map((x) => x.sfruttamento)), passi: [...passi, ...parti.flatMap((x) => x.passi)] };
}
