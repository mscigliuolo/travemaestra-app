// Verifiche delle membrature in acciaio allo SLU secondo le NTC 2018 §4.2, con i passi di calcolo.
// Classificazione §4.2.3.1 (Tab. 4.2.III, 4.2.IV, 4.2.V), resistenze §4.2.4.1.2, aste compresse §4.2.4.1.3.1 (Tab. 4.2.VIII).
// Le tabelle sono state lette sulle pagine del D.M. 17/01/2018 (Suppl. ord. G.U. n. 42 del 20/02/2018, pp. 94, 95, 97, 102).
// Unità: mm, mm², N/mm²; momenti in kNm, forze in kN. Funzioni pure, provate in strumenti/prova_verifiche.ts.

const NTC = "NTC 2018";
const f = (v, d = 2) => Number(v).toLocaleString("it-IT", { maximumFractionDigits: d });
const passo = (cosa, formula, fonte = "") => ({ cosa, formula, fonte });
export const E = 210000;      // N/mm², §11.3.4.1

/** Coefficienti parziali, Tab. 4.2.VII. γM1 = 1,10 per i ponti stradali e ferroviari. */
export const GAMMA = { M0: 1.05, M1: 1.05, M1ponti: 1.10, M2: 1.25 };

/** Acciai laminati a caldo, Tab. 4.2.I (UNI EN 10025-2): fyk e ftk per t ≤ 40 mm e 40 < t ≤ 80 mm. */
export const ACCIAI_CARPENTERIA = {
  S235: { fyk: [235, 215], ftk: [360, 360] },
  S275: { fyk: [275, 255], ftk: [430, 410] },
  S355: { fyk: [355, 335], ftk: [510, 470] },
};
export function acciaioCarpenteria(nome, t = 0) {
  const a = ACCIAI_CARPENTERIA[nome];
  if (!a) throw new Error(`Acciaio ${nome} sconosciuto: ${Object.keys(ACCIAI_CARPENTERIA).join(", ")}.`);
  if (t > 80) throw new Error("La Tab. 4.2.I arriva a 80 mm di spessore.");
  const i = t > 40 ? 1 : 0, fyk = a.fyk[i];
  return { nome, fyk, ftk: a.ftk[i], eps: Math.sqrt(235 / fyk), fonte: `${NTC} Tab. 4.2.I` };
}

/**
 * Proprietà di un profilo a I o H laminato, dalla geometria (h, b, tw, tf, r in mm), integrando la larghezza strato per strato:
 * ali, raccordi a quarto di cerchio fra anima e ali, anima. Risultati in mm², mm⁴, mm³, mm.
 */
export function proprietaI({ h, b, tw, tf, r }) {
  const N = 4000, h2 = h / 2, yf = h2 - tf;
  const larghezza = (y) => {                                  // larghezza a distanza y dal baricentro (asse forte)
    const a = Math.abs(y);
    if (a >= yf) return b;
    const u = yf - a;                                          // distanza dalla faccia interna dell'ala
    return u < r ? tw + 2 * (r - Math.sqrt(r * r - (r - u) ** 2)) : tw;
  };
  const altezza = (z) => {                                     // altezza a distanza z dal baricentro (asse debole)
    const a = Math.abs(z);
    if (a <= tw / 2) return h;
    const v = a - tw / 2;
    return v < r ? 2 * tf + 2 * (r - Math.sqrt(r * r - (r - v) ** 2)) : 2 * tf;
  };
  // Simpson su [0, L] con i punti di cambio inclusi negli estremi dei tratti
  const integra = (g, tratti) => tratti.reduce((s, [a, c]) => {
    const n = N, k = (c - a) / n; let t = g(a) + g(c);
    for (let i = 1; i < n; i++) t += (i % 2 ? 4 : 2) * g(a + i * k);
    return s + t * k / 3;
  }, 0);
  const ty = [[0, yf - r], [yf - r, yf], [yf, h2]], tz = [[0, tw / 2], [tw / 2, tw / 2 + r], [tw / 2 + r, b / 2]];
  const A = 2 * integra(larghezza, ty);
  const Iy = 2 * integra((y) => larghezza(y) * y * y, ty), Iz = 2 * integra((z) => altezza(z) * z * z, tz);
  const Wply = 2 * integra((y) => larghezza(y) * y, ty), Wplz = 2 * integra((z) => altezza(z) * z, tz);
  const Avz = A - 2 * b * tf + (tw + 2 * r) * tf;              // [4.2.18]
  return { A, Iy, Iz, Wely: Iy / h2, Welz: Iz / (b / 2), Wply, Wplz, Avz, iy: Math.sqrt(Iy / A), iz: Math.sqrt(Iz / A) };
}

/**
 * Profili laminati: geometria [mm] e valori di catalogo [cm², cm⁴, cm³, cm] per il confronto.
 * Fonte: ArcelorMittal, «Sales programme – Sections and merchant bars», tabelle IPE e HE (dimensioni secondo EN 10365);
 * ogni valore di catalogo è ricontrollato con la geometria in strumenti/prova_verifiche.ts.
 */
export const PROFILI = {
  "IPE 220": { tipo: "I", h: 220, b: 110, tw: 5.9, tf: 9.2, r: 12, cat: { A: 33.37, Iy: 2772, Iz: 204.9, Wely: 252.0, Wply: 285.4, Welz: 37.25, Wplz: 58.11, Avz: 15.88, iy: 9.11, iz: 2.48 } },
  "IPE 270": { tipo: "I", h: 270, b: 135, tw: 6.6, tf: 10.2, r: 15, cat: { A: 45.94, Iy: 5790, Iz: 419.9, Wely: 428.9, Wply: 484.0, Welz: 62.20, Wplz: 96.95, Avz: 22.14, iy: 11.23, iz: 3.02 } },
  "IPE 330": { tipo: "I", h: 330, b: 160, tw: 7.5, tf: 11.5, r: 18, cat: { A: 62.61, Iy: 11770, Iz: 788.1, Wely: 713.1, Wply: 804.3, Welz: 98.52, Wplz: 153.7, Avz: 30.81, iy: 13.71, iz: 3.55 } },
  "HE 200 B": { tipo: "I", h: 200, b: 200, tw: 9, tf: 15, r: 18, cat: { A: 78.08, Iy: 5696, Iz: 2003, Wely: 569.6, Wply: 642.5, Welz: 200.3, Wplz: 305.8, Avz: 24.83, iy: 8.54, iz: 5.07 } },
};
export function profilo(nome) {
  const p = PROFILI[nome];
  if (!p) throw new Error(`Profilo ${nome} non in archivio: ${Object.keys(PROFILI).join(", ")}.`);
  return { nome, ...p, ...proprietaI(p) };
}

/** Limiti c/t di una parte interna compressa (Tab. 4.2.III); alfa e psi descrivono la distribuzione delle tensioni. */
export function limitiInterna({ eps, alfa = 1, psi = 1 }) {
  const l1 = alfa > 0.5 ? 396 * eps / (13 * alfa - 1) : 36 * eps / alfa;
  const l2 = alfa > 0.5 ? 456 * eps / (13 * alfa - 1) : 41.5 * eps / alfa;
  const l3 = psi > -1 ? 42 * eps / (0.67 + 0.33 * psi) : 62 * eps * (1 - psi) * Math.sqrt(-psi);
  return [l1, l2, l3];
}
const classeDa = (ct, lim) => (lim.findIndex((l) => ct <= l + 1e-9) + 1) || 4;

/**
 * Classe di un profilo a I o H (§4.2.3.1). Sollecitazione: NEd [kN] (compressione positiva) e MEd [kNm] attorno all'asse forte.
 * Anima: parte interna (Tab. 4.2.III); ali: piattabande esterne compresse (Tab. 4.2.IV). La classe è la peggiore delle due.
 */
export function classifica(nome, acc, { NEd = 0, MEd = 0 } = {}) {
  const p = profilo(nome), a = acciaioCarpenteria(acc, p.tf), eps = a.eps;
  const cw = p.h - 2 * p.tf - 2 * p.r, ctw = cw / p.tw, cf = (p.b - p.tw - 2 * p.r) / 2, ctf = cf / p.tf;
  const N = Math.max(0, NEd) * 1000, M = Math.abs(MEd) * 1e6;
  let alfa, psi;
  if (M === 0 && N > 0) { alfa = 1; psi = 1; }
  else {
    alfa = Math.min(1, 0.5 * (1 + N / (cw * p.tw * a.fyk)));    // asse neutro plastico nell'anima
    const s1 = N / p.A + M / p.Iy * cw / 2, s2 = N / p.A - M / p.Iy * cw / 2;
    psi = s1 > 0 ? s2 / s1 : -1;
  }
  const limW = limitiInterna({ eps, alfa, psi }), limF = [9 * eps, 10 * eps, 14 * eps];  // ali compresse, prudente anche in flessione
  const kw = classeDa(ctw, limW), kf = classeDa(ctf, limF), classe = Math.max(kw, kf);
  const passi = [
    passo("Acciaio", `${acc}: fyk = ${a.fyk} N/mm² (tf = ${f(p.tf)} mm); ε = √(235/fyk) = ${f(eps, 3)}`, `${NTC} Tab. 4.2.I, Tab. 4.2.III`),
    passo("Anima", `c = h − 2tf − 2r = ${f(cw, 1)} mm; c/t = ${f(ctw, 2)}; α = ${f(alfa, 3)}, ψ = ${f(psi, 3)}; limiti classi 1-2-3: ${limW.map((l) => f(l, 2)).join(" · ")} → classe ${kw}`, `${NTC} Tab. 4.2.III`),
    passo("Ali", `c = (b − tw − 2r)/2 = ${f(cf, 1)} mm; c/t = ${f(ctf, 2)}; limiti 9ε · 10ε · 14ε = ${limF.map((l) => f(l, 2)).join(" · ")} → classe ${kf}`, `${NTC} Tab. 4.2.IV`),
    passo("Classe della sezione", `la peggiore fra anima e ali: classe ${classe}`, `${NTC} §4.2.3.1`),
  ];
  return { classe, anima: { c: cw, ct: ctw, limiti: limW, classe: kw }, ali: { c: cf, ct: ctf, limiti: limF, classe: kf }, alfa, psi, eps, passi };
}

/**
 * Resistenza della sezione a sforzo normale, flessione retta nel piano dell'anima e taglio, con le interazioni del §4.2.4.1.2.
 * NEd positivo = compressione, negativo = trazione [kN]; MEd [kNm]; VEd [kN]. Sezioni di classe 1, 2 e 3 (la 4 non è trattata).
 */
export function resistenzaSezione(nome, acc, { NEd = 0, MEd = 0, VEd = 0 } = {}) {
  const p = profilo(nome), a = acciaioCarpenteria(acc, p.tf), fy = a.fyk, g0 = GAMMA.M0;
  const cl = classifica(nome, acc, { NEd, MEd });
  if (cl.classe === 4) throw new Error(`${nome} in ${acc} è di classe 4: serve la sezione efficace (UNI EN 1993-1-5), non ancora disponibile.`);
  const N = Math.abs(NEd), M = Math.abs(MEd), V = Math.abs(VEd);
  const Npl = p.A * fy / g0 / 1000;                                   // [4.2.6] e [4.2.10]
  const plastica = cl.classe <= 2, W = plastica ? p.Wply : p.Wely;
  const Mc = W * fy / g0 / 1e6;                                       // [4.2.12] o [4.2.13]
  const Vc = p.Avz * fy / (Math.sqrt(3) * g0) / 1000;                // [4.2.17]
  const hw = p.h - 2 * p.tf, Aw = hw * p.tw;
  const avvisi = [];
  if (hw / p.tw > 72 * a.eps) avvisi.push(`hw/tw = ${f(hw / p.tw)} > 72 ε: serve la verifica di instabilità dell'anima a taglio (§4.2.4.1.3.4) [4.2.27].`);
  const passi = [
    ...cl.passi,
    passo("Sforzo normale", `N${NEd < 0 ? "pl" : "c"},Rd = A fyk / γM0 = ${f(p.A, 0)} × ${fy} / 1,05 = ${f(Npl, 1)} kN`, `${NTC} ${NEd < 0 ? "[4.2.6]" : "[4.2.10]"}, Tab. 4.2.VII`),
    passo("Flessione", `Mc,Rd = W${plastica ? "pl" : "el"} fyk / γM0 = ${f(W / 1000, 1)}·10³ × ${fy} / 1,05 = ${f(Mc, 2)} kNm`, `${NTC} ${plastica ? "[4.2.12]" : "[4.2.13]"}`),
    passo("Taglio", `Av = A − 2 b tf + (tw + 2r) tf = ${f(p.Avz, 0)} mm²; Vc,Rd = Av fyk / (√3 γM0) = ${f(Vc, 1)} kN`, `${NTC} [4.2.17], [4.2.18]`),
  ];
  // flessione e taglio [4.2.30]-[4.2.32]
  let Mrid = Mc, rho = 0;
  if (V > 0.5 * Vc) {
    rho = (2 * V / Vc - 1) ** 2;
    Mrid = plastica ? Math.min(Mc, (p.Wply - rho * Aw * Aw / (4 * p.tw)) * fy / g0 / 1e6) : Mc;
    passi.push(passo("Flessione e taglio", `VEd > 0,5 Vc,Rd: ρ = (2VEd/Vc,Rd − 1)² = ${f(rho, 4)}; My,V,Rd = (Wpl − ρ Aw²/(4 tw)) fyk / γM0 = ${f(Mrid, 2)} kNm`, `${NTC} [4.2.31], [4.2.32]`));
    if (!plastica) avvisi.push("Classe 3 con taglio alto: la riduzione del momento è una stima; la norma chiede la verifica tensionale [4.2.4].");
  } else passi.push(passo("Flessione e taglio", `VEd = ${f(V, 1)} ≤ 0,5 Vc,Rd = ${f(0.5 * Vc, 1)} kN: il taglio non riduce il momento`, `${NTC} [4.2.30]`));
  // presso o tenso-flessione [4.2.33]-[4.2.37]
  let MN = Mrid, uso;
  const n = N / Npl;
  if (plastica) {
    const aa = Math.min(0.5, (p.A - 2 * p.b * p.tf) / p.A);
    MN = Math.min(Mrid, Mrid * (1 - n) / (1 - 0.5 * aa));
    if (N > 0) passi.push(passo("Sforzo normale e flessione", `n = NEd/Npl,Rd = ${f(n, 4)}; a = (A − 2 b tf)/A = ${f(aa, 4)} ≤ 0,5; MN,y,Rd = M (1 − n)/(1 − 0,5 a) = ${f(MN, 2)} kNm`, `${NTC} [4.2.33], [4.2.36], [4.2.37]${V > 0.5 * Vc ? ", con M ridotto per il taglio [4.2.40]" : ""}`));
    uso = Math.max(n, M / MN, V / Vc);
  } else {
    const s = N * 1000 / p.A + M * 1e6 / p.Wely, fd = fy / g0;
    passi.push(passo("Verifica tensionale (classe 3)", `σ = N/A + M/Wel = ${f(s, 1)} N/mm² rispetto a fyk/γM0 = ${f(fd, 1)} N/mm²`, `${NTC} §4.2.4.1.2.8, [4.2.4]`));
    uso = Math.max(s / fd, V / Vc);
  }
  passi.push(passo("Sfruttamento della sezione", `${f(100 * uso, 1)} % (${uso <= 1 ? "verificata" : "NON verificata"})`, `${NTC} [4.2.5], [4.2.9], [4.2.11], [4.2.16]`));
  return { profilo: p, acciaio: a, classe: cl.classe, Npl, Mc, Vc, rho, Mrid, MN, n, sfruttamento: uso, passi, avvisi };
}

/** Fattore di imperfezione α delle curve d'instabilità, Tab. 4.2.VIII. */
export const ALFA_CURVE = { a0: 0.13, a: 0.21, b: 0.34, c: 0.49, d: 0.76 };
/** Curva di un profilo laminato a I o H per l'asse y o z, Tab. 4.2.VIII (colonna S235-S420). */
export function curvaLaminatoI(p, asse) {
  const i = asse === "y" ? 0 : 1;
  if (p.h / p.b > 1.2) return (p.tf <= 40 ? ["a", "b"] : ["b", "c"])[i];
  return (p.tf <= 100 ? ["b", "c"] : ["d", "d"])[i];
}
/** χ dalla snellezza normalizzata [4.2.44]. */
export function chi(lam, alfa) {
  const Phi = 0.5 * (1 + alfa * (lam - 0.2) + lam * lam);
  return { Phi, chi: Math.min(1, 1 / (Phi + Math.sqrt(Phi * Phi - lam * lam))) };
}

/**
 * Asta compressa (§4.2.4.1.3.1): instabilità flessionale attorno ai due assi. L0y e L0z lunghezze d'inflessione in m.
 * secondaria = true per le membrature secondarie (limite di snellezza 250 invece di 200).
 */
export function astaCompressa(nome, acc, { NEd, L0y, L0z = L0y, secondaria = false }) {
  if (!(NEd > 0 && L0y > 0 && L0z > 0)) throw new Error("NEd (compressione) e lunghezze d'inflessione devono essere positivi.");
  const p = profilo(nome), a = acciaioCarpenteria(acc, p.tf), fy = a.fyk, g1 = GAMMA.M1;
  const cl = classifica(nome, acc, { NEd });
  if (cl.classe === 4) throw new Error(`${nome} in ${acc} compresso è di classe 4: serve l'area efficace (UNI EN 1993-1-5).`);
  const limite = secondaria ? 250 : 200, avvisi = [];
  const assi = ["y", "z"].map((asse) => {
    const I = asse === "y" ? p.Iy : p.Iz, i = asse === "y" ? p.iy : p.iz, L0 = (asse === "y" ? L0y : L0z) * 1000;
    const Ncr = Math.PI ** 2 * E * I / (L0 * L0), lam = Math.sqrt(p.A * fy / Ncr), sn = L0 / i;
    const curva = curvaLaminatoI(p, asse), al = ALFA_CURVE[curva], { Phi, chi: x } = chi(lam, al);
    const trascura = lam < 0.2 || NEd * 1000 < 0.04 * Ncr;
    const Nb = (trascura ? 1 : x) * p.A * fy / g1 / 1000;
    if (sn > limite) avvisi.push(`Snellezza λ${asse} = ${f(sn, 0)} oltre ${limite} (§4.2.4.1.3.1).`);
    return { asse, L0, Ncr: Ncr / 1000, lam, snellezza: sn, curva, alfa: al, Phi, chi: trascura ? 1 : x, trascura, Nb };
  });
  const peggiore = assi.reduce((m, x) => (x.Nb < m.Nb ? x : m));
  const passi = [...cl.passi, ...assi.flatMap((x) => [
    passo(`Carico critico attorno a ${x.asse}`, `Ncr = π² E I${x.asse} / L0² = π² × 210 000 × ${f((x.asse === "y" ? p.Iy : p.Iz) / 1e4, 1)}·10⁴ / ${f(x.L0, 0)}² = ${f(x.Ncr, 1)} kN; λ = L0/i = ${f(x.snellezza, 1)}`, `${NTC} §4.2.4.1.3.1, [4.2.47]`),
    passo(`Snellezza normalizzata ${x.asse}`, `λ̄ = √(A fyk / Ncr) = ${f(x.lam, 4)}; curva ${x.curva} (h/b = ${f(p.h / p.b, 2)}, tf = ${f(p.tf)} mm), α = ${f(x.alfa)}`, `${NTC} [4.2.45], Tab. 4.2.VIII`),
    passo(`Coefficiente χ${x.asse}`, x.trascura ? `λ̄ < 0,2 o NEd < 0,04 Ncr: instabilità trascurabile, χ = 1` : `Φ = 0,5 [1 + α (λ̄ − 0,2) + λ̄²] = ${f(x.Phi, 4)}; χ = 1 / (Φ + √(Φ² − λ̄²)) = ${f(x.chi, 4)}`, `${NTC} [4.2.44]`),
    passo(`Resistenza all'instabilità ${x.asse}`, `Nb,Rd = χ A fyk / γM1 = ${f(x.chi, 4)} × ${f(p.A, 0)} × ${fy} / 1,05 = ${f(x.Nb, 1)} kN`, `${NTC} [4.2.42], Tab. 4.2.VII`),
  ]), passo("Verifica", `NEd / Nb,Rd = ${f(NEd, 1)} / ${f(peggiore.Nb, 1)} = ${f(NEd / peggiore.Nb, 3)} (asse ${peggiore.asse}) ${NEd <= peggiore.Nb ? "≤ 1" : "> 1: NON verificata"}`, `${NTC} [4.2.41]`)];
  return { profilo: p, classe: cl.classe, assi, Nb: peggiore.Nb, sfruttamento: NEd / peggiore.Nb, passi, avvisi };
}

/** Asta in acciaio completa: resistenza della sezione e, se compressa con L0 dato, instabilità. Sfruttamento = il maggiore. */
export function astaAcciaio({ profilo: nome, acciaio: acc = "S275", NEd = 0, MEd = 0, VEd = 0, L0 = 0 }) {
  const sez = resistenzaSezione(nome, acc, { NEd, MEd, VEd });
  const inst = NEd > 0 && L0 > 0 ? astaCompressa(nome, acc, { NEd, L0y: L0 }) : null;
  const avvisi = [...sez.avvisi, ...(inst?.avvisi ?? [])];
  if (inst && MEd) avvisi.push("Compressione con flessione: la verifica di stabilità combinata (§4.2.4.1.3.3) non è ancora disponibile; qui le due verifiche sono separate.");
  return { sezione: sez, instabilita: inst, sfruttamento: Math.max(sez.sfruttamento, inst?.sfruttamento ?? 0), passi: [...sez.passi, ...(inst ? inst.passi.slice(4) : [])], avvisi };
}
