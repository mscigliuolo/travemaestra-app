// Pilastri rettangolari in cemento armato allo SLU secondo le NTC 2018 (D.M. 17/01/2018), con i passi di calcolo.
// Pressoflessione retta [4.1.18a] con il modello rettangolo (Fig. 4.1.1(c)) e l'acciaio elastico-perfettamente plastico
// (Fig. 4.1.3(b)); sezioni quasi tutte compresse con εc2 al posto di εcu (§4.1.2.1.2.1); eccentricità minima e pressoflessione
// deviata [4.1.19]-[4.1.21] (§4.1.2.3.4.2); snellezza limite [4.1.41]-[4.1.42]; armature dei pilastri [4.1.46] e §4.1.6.1.2.
// Unità: mm, mm², N/mm²; momenti in kNm, forze in kN, lunghezze libere di inflessione in m. Prove in strumenti/prova_pilastri.ts.
import { calcestruzzo, acciaio, areaBarra } from "./materiali.js";
import { taglioStaffe } from "./verifiche_ca.js";
import { secondoOrdine, viscosita } from "./secondo_ordine.js";

const NTC = "NTC 2018";
const f = (v, d = 2) => Number(v).toLocaleString("it-IT", { maximumFractionDigits: d });
const passo = (cosa, formula, fonte = "") => ({ cosa, formula, fonte });
const positivi = (o) => { for (const [k, v] of Object.entries(o)) if (!(v > 0)) throw new Error(`${k} deve essere un numero positivo.`); };

/**
 * Momento resistente MRd(NEd) di una sezione rettangolare b × h inflessa nel piano di h, attorno al baricentro geometrico.
 * strati: [{ y, As }] con y dal lembo compresso [mm]. NEd positivo = compressione [kN].
 * Deformazioni: se l'asse neutro taglia la sezione (x ≤ h), εcu al lembo compresso; se la sezione è tutta compressa (x > h),
 * la retta delle deformazioni ruota attorno al punto a (1 − εc2/εcu) h dal lembo compresso, dove vale εc2: con x = h le due
 * regole coincidono, con x → ∞ la deformazione è εc2 uniforme come chiede il §4.1.2.1.2.1. La posizione del polo è quella di
 * EN 1992-1-1 §6.1(5), Fig. 6.1, che la norma italiana non scrive. Rettangolo delle tensioni alto 0,8 x, al più h.
 */
export function pressoflessione({ b, h, strati, NEd = 0, cls = "C25/30", acc = "B450C", MEd = 0 }) {
  positivi({ b, h });
  if (!strati?.length) throw new Error("Servono le armature (strati con y e As).");
  const c = calcestruzzo(cls), s = acciaio(acc), fcd = c.fcd, fyd = s.fyd;
  const ecu = c.ecu / 1000, ec2 = c.ec2 / 1000, beta = 1 - c.ec4 / c.ecu, yC = (1 - ec2 / ecu) * h;
  const eps = (x, y) => (x <= h ? ecu * (x - y) / x : ec2 * (x - y) / (x - yC));   // positiva = compressione
  const sig = (e) => Math.max(-fyd, Math.min(fyd, s.Es * e));
  const forze = (x) => {
    const a = Math.min(beta * x, h), Cc = a * b * fcd;
    let Ns = 0, Ms = 0;
    for (const st of strati) { const sg = sig(eps(x, st.y)); Ns += st.As * sg; Ms += st.As * sg * (h / 2 - st.y); }
    return { a, Cc, Ns, N: Cc + Ns, M: Cc * (h / 2 - a / 2) + Ms };
  };
  const As = strati.reduce((t, st) => t + st.As, 0), N = NEd * 1000;
  const Nmin = -As * fyd, Nmax = b * h * fcd + As * sig(ec2);
  const base = [
    passo("Materiali", `fcd = ${f(fcd, 3)} N/mm², fyd = ${f(fyd, 2)} N/mm², εcu = ${f(ecu * 1000, 2)} ‰, εc2 = ${f(ec2 * 1000, 2)} ‰`, `${NTC} [4.1.3], [4.1.5], §4.1.2.1.2.1`),
    passo("Limiti dello sforzo normale", `trazione: −As fyd = −${f(As, 0)} × ${f(fyd, 1)} = ${f(Nmin / 1000, 1)} kN; compressione: b h fcd + As σs(εc2) = ${f(Nmax / 1000, 1)} kN`, `${NTC} §4.1.2.3.4.1`),
  ];
  if (N >= Nmax || N <= Nmin) {
    return { x: null, MRd: 0, Nmin: Nmin / 1000, Nmax: Nmax / 1000, fuori: true, sfruttamento: Infinity,
      passi: [...base, passo("Esito", `NEd = ${f(NEd, 1)} kN è fuori dai limiti: la sezione non regge lo sforzo normale da sola`, `${NTC} [4.1.18a]`)] };
  }
  // N(x) cresce con x: bisezione su una scala logaritmica, da una piccola frazione di h a molte volte h
  let lo = 1e-6 * h, hi = 1e4 * h;
  for (let i = 0; i < 300 && hi / lo > 1 + 1e-13; i++) { const x = Math.sqrt(lo * hi); if (forze(x).N < N) lo = x; else hi = x; }
  const x = Math.sqrt(lo * hi), r = forze(x), MRd = r.M / 1e6;
  const tutta = x > h;
  const passi = [...base,
    passo("Asse neutro", `${f(beta, 2)} x b fcd + Σ As σs = NEd → x = ${f(x, 1)} mm (${tutta ? "oltre h: sezione tutta compressa, polo a " + f(yC, 1) + " mm" : "x/h = " + f(x / h, 3)})`, `${NTC} §4.1.2.3.4.1, §4.1.2.1.2.1`),
    passo("Acciaio", strati.map((st) => { const e = eps(x, st.y); return `y = ${f(st.y, 0)} mm: ε = ${f(e * 1000, 3)} ‰, σ = ${f(sig(e), 1)} N/mm²`; }).join("; "), `${NTC} Fig. 4.1.3(b)`),
    passo("Momento resistente", `MRd = Cc (h/2 − a/2) + Σ As σs (h/2 − y) = ${f(r.Cc / 1000, 1)} kN × ${f(h / 2 - r.a / 2, 1)} mm + ${f((r.M - r.Cc * (h / 2 - r.a / 2)) / 1e6, 2)} kNm = ${f(MRd, 2)} kNm`, `${NTC} [4.1.18a]`),
  ];
  if (MEd) passi.push(passo("Verifica", `MRd(NEd) = ${f(MRd, 2)} ${MRd >= Math.abs(MEd) ? "≥" : "<"} MEd = ${f(Math.abs(MEd), 2)} kNm`, `${NTC} [4.1.18a]`));
  return { x, MRd, Nmin: Nmin / 1000, Nmax: Nmax / 1000, fuori: false, tutta, sfruttamento: MEd ? Math.abs(MEd) / MRd : 0, passi };
}

/** Esponente α della pressoflessione deviata per sezioni rettangolari: tabella del §4.1.2.3.4.2, con interpolazione lineare. */
export function alfaDeviata(nu) {
  if (nu <= 0.1) return 1;          // sotto 0,1 la tabella non dice: si tiene 1,0, il valore più a favore di sicurezza
  if (nu <= 0.7) return 1 + (nu - 0.1) / 0.6 * 0.5;
  if (nu <= 1) return 1.5 + (nu - 0.7) / 0.3 * 0.5;
  return 2;
}

/** Strati di armatura per la flessione nel piano della dimensione «alta»: nAlta barre per lato su quella dimensione. */
function stratiDi(alta, nAlta, nLarga, cp, A1) {
  const out = [];
  for (let k = 0; k < nAlta; k++) {
    const y = cp + k * (alta - 2 * cp) / (nAlta - 1), estremo = k === 0 || k === nAlta - 1;
    out.push({ y, As: (estremo ? nLarga : 2) * A1 });
  }
  return out;
}

/**
 * Pilastro rettangolare completo: barre lungo il perimetro, staffe, verifiche.
 * bx, by: dimensioni lungo x e lungo y [mm]. Mx: momento nel piano x-z (telai in direzione x, flessione con altezza bx);
 * My: nel piano y-z (altezza by). NEd: compressione massima, Nmin: compressione minima (o trazione, negativa) [kN].
 * Vx, Vy: tagli nei due piani [kN]. L0x, L0y: lunghezze libere di inflessione [m].
 */
export function pilastroCA({ bx, by, NEd, Nmin = NEd, Mx = 0, My = 0, Vx = 0, Vy = 0, L0x, L0y = L0x, cls = "C25/30", acc = "B450C", c = 30, staffa = 8, dg = 20,
  altezza = Math.max(L0x, L0y), phi, t0 = 30, umidita = 55,
  diametri = [12, 14, 16, 18, 20, 22, 24, 26, 28], maxBarreLato = 8 }) {
  positivi({ bx, by, L0x, L0y });
  const cl = calcestruzzo(cls), s = acciaio(acc), fcd = cl.fcd, fyd = s.fyd, Ac = bx * by, NRcd = Ac * fcd / 1000;
  const NEdc = Math.max(0, NEd);
  const Asmin = Math.max(0.10 * NEdc * 1000 / fyd, 0.003 * Ac), Asmax = 0.04 * Ac;
  // eccentricità minima: e ≥ l0/200 e ≥ 20 mm, per ogni direzione con la sua l0
  const ex = Math.max(L0x * 1000 / 200, 20), ey = Math.max(L0y * 1000 / 200, 20);
  const casiN = [...new Set([NEd, Nmin])];
  // snellezza [4.1.41]-[4.1.42]; oltre il limite (con il ν di ogni NEd) il momento si amplifica col secondo ordine (§4.1.2.3.9)
  const lamX = L0x * 1000 / (bx / Math.sqrt(12)), lamY = L0y * 1000 / (by / Math.sqrt(12));
  const h0 = 2 * Ac / (2 * (bx + by)), fi = phi ?? viscosita({ h0, t0, umidita });
  const secondo = new Map();
  for (const N of casiN) {
    const nu = Math.max(0, N) / NRcd, limN = nu > 0 ? 25 / Math.sqrt(nu) : Infinity;
    const M1x = Math.max(Math.abs(Mx), N > 0 ? ex * N / 1000 : 0), M1y = Math.max(Math.abs(My), N > 0 ? ey * N / 1000 : 0);
    const sx = N > 0 && lamX > limN ? secondoOrdine({ b: by, h: bx, NEd: N, M1: M1x, l0: L0x, altezza, cls, phi: fi }) : null;
    const sy = N > 0 && lamY > limN ? secondoOrdine({ b: bx, h: by, NEd: N, M1: M1y, l0: L0y, altezza, cls, phi: fi }) : null;
    secondo.set(N, { limN, sx, sy, Mx: sx ? sx.M : M1x, My: sy ? sy.M : M1y });
  }
  const momenti = (N) => ({ Mx: secondo.get(N).Mx, My: secondo.get(N).My });
  const interferro = (phi) => Math.max(phi, dg + 5, 20);
  const prova = (phi, nx, ny) => {
    const cp = c + staffa + phi / 2, A1 = areaBarra(phi), n = 2 * nx + 2 * ny - 4, As = n * A1;
    const passoX = (bx - 2 * cp) / (nx - 1), passoY = (by - 2 * cp) / (ny - 1);
    if (passoX > 300 || passoY > 300 || passoX - phi < interferro(phi) || passoY - phi < interferro(phi)) return null;
    if (As < Asmin || As > Asmax) return null;
    const sx = stratiDi(bx, nx, ny, cp, A1), sy = stratiDi(by, ny, nx, cp, A1);
    const verifiche = casiN.map((N) => {
      const m = momenti(N), rx = pressoflessione({ b: by, h: bx, strati: sx, NEd: N, cls, acc, MEd: m.Mx });
      const ry = pressoflessione({ b: bx, h: by, strati: sy, NEd: N, cls, acc, MEd: m.My });
      const nu = Math.max(0, N) / NRcd, alfa = alfaDeviata(nu);
      const indice = rx.fuori || ry.fuori || !isFinite(m.Mx) || !isFinite(m.My) ? Infinity : (m.Mx / rx.MRd) ** alfa + (m.My / ry.MRd) ** alfa;
      return { N, ...m, rx, ry, nu, alfa, indice };
    });
    return { phi, nx, ny, n, As, cp, passoX, passoY, sx, sy, verifiche, indice: Math.max(...verifiche.map((v) => v.indice)) };
  };
  const candidati = [];
  for (const phi of diametri) for (let nx = 2; nx <= maxBarreLato; nx++) for (let ny = 2; ny <= maxBarreLato; ny++) {
    const As = (2 * nx + 2 * ny - 4) * areaBarra(phi);
    if (As >= Asmin && As <= Asmax) candidati.push({ phi, nx, ny, As });
  }
  candidati.sort((a, b) => a.As - b.As || (2 * a.nx + 2 * a.ny) - (2 * b.nx + 2 * b.ny) || b.phi - a.phi);
  let scelta = null, ultima = null;
  for (const k of candidati) { const r = prova(k.phi, k.nx, k.ny); if (!r) continue; ultima = r; if (r.indice <= 1) { scelta = r; break; } }
  const avvisi = [...cl.avvisi];
  const armatura = scelta ?? ultima;
  if (!armatura) throw new Error("Nessuna disposizione di barre rispetta minimi, massimi e interassi: controlla le dimensioni del pilastro.");
  if (!scelta) avvisi.push("Nemmeno con l'armatura massima ammessa la sezione regge: va ingrandita. I passi mostrano l'ultima prova.");
  // staffe: φ ≥ 6 e ≥ φmax/4; passo ≤ 12 φmin e ≤ 250 mm
  const phiSt = [6, 8, 10, 12].find((d) => d >= Math.max(6, armatura.phi / 4)), sSt = Math.floor(Math.min(12 * armatura.phi, 250) / 10) * 10;
  const taglio = (V, bw, alta) => {
    if (!(Math.abs(V) > 0)) return null;
    let migliore = null;
    for (let ctg = 1; ctg <= 2.5 + 1e-9; ctg += 0.01) {
      const r = taglioStaffe({ bw, d: alta - armatura.cp, h: alta, phi: phiSt, s: sSt, ctg: Math.min(ctg, 2.5), cls, acc, NEd: NEdc, VEd: Math.abs(V) });
      if (!migliore || r.VRd > migliore.VRd + 1e-9) migliore = r;
    }
    return migliore;
  };
  const tx = taglio(Vx, by, bx), ty = taglio(Vy, bx, by);
  // snellezza di ogni direzione [4.1.41]-[4.1.42], con la compressione massima
  const nuMax = NEdc / NRcd, lim = nuMax > 0 ? 25 / Math.sqrt(nuMax) : Infinity;
  const so = [...secondo.values()].flatMap((v) => [v.sx, v.sy]).filter(Boolean);
  if (so.length) avvisi.push(`Pilastro snello: momenti amplificati con il secondo ordine (analisi pseudolineare, [4.1.44]), viscosità φ = ${f(fi, 2)}${phi == null ? ` dalla Tab. 11.2.VII (umidità ${umidita} %, carico a ${t0} giorni, h0 = ${f(h0, 0)} mm)` : ""}. Nei telai a nodi spostabili l0 può superare l'altezza: va scelta a mano.`);
  if (so.some((x) => x.instabile)) avvisi.push("Sforzo normale oltre il carico critico NB: il pilastro va irrigidito (sezione più grande o l0 minore).");
  if (Math.abs(bx - by) > 1e-9) avvisi.push("Il modello dei telai usa per il pilastro la stessa inerzia in x e in y: per sezioni non quadrate le sollecitazioni sono approssimate.");
  const sfrTaglio = Math.max(tx?.sfruttamento ?? 0, ty?.sfruttamento ?? 0);
  const passi = [
    passo("Armatura minima e massima", `As,min = max(0,10 NEd/fyd; 0,003 Ac) = max(${f(0.1 * NEdc * 1000 / fyd, 1)}; ${f(0.003 * Ac, 1)}) = ${f(Asmin, 1)} mm²; As,max = 0,04 Ac = ${f(Asmax, 0)} mm²`, `${NTC} [4.1.46], §4.1.6.1.2`),
    passo("Barre proposte", `${armatura.n} φ${armatura.phi} = ${f(armatura.As, 1)} mm² (${armatura.nx} per lato lungo x, ${armatura.ny} lungo y); interassi ${f(armatura.passoX, 0)} e ${f(armatura.passoY, 0)} mm ≤ 300 mm; φ ≥ 12 mm`, `${NTC} §4.1.6.1.2`),
    passo("Interferro", `luce fra le barre ≥ max(φ, dg + 5 mm, 20 mm) = ${f(interferro(armatura.phi))} mm (regola di EN 1992-1-1 §8.2(2), da verificare)`, "EN 1992-1-1 §8.2(2)"),
    passo("Eccentricità minima", `e ≥ l0/200 e ≥ 20 mm: ex = ${f(ex, 1)} mm, ey = ${f(ey, 1)} mm; MEd ≥ e NEd in ogni direzione (scelta a favore di sicurezza)`, `${NTC} §4.1.2.3.4.2`),
    ...armatura.verifiche.flatMap((v) => [
      passo(`NEd = ${f(v.N, 1)} kN: momenti di calcolo`, `MEx = ${f(v.Mx, 2)} kNm, MEy = ${f(v.My, 2)} kNm; MRx = ${f(v.rx.MRd, 2)} kNm, MRy = ${f(v.ry.MRd, 2)} kNm`, `${NTC} [4.1.18a]`),
      passo(`NEd = ${f(v.N, 1)} kN: pressoflessione deviata`, `ν = NEd/(Ac fcd) = ${f(v.nu, 3)} → α = ${f(v.alfa, 3)}; (${f(v.Mx, 2)}/${f(v.rx.MRd, 2)})^α + (${f(v.My, 2)}/${f(v.ry.MRd, 2)})^α = ${f(v.indice, 3)} ${v.indice <= 1 ? "≤" : ">"} 1`, `${NTC} [4.1.19]-[4.1.21]`),
    ]),
    passo("Snellezza", `λx = l0/i = ${f(lamX, 1)}, λy = ${f(lamY, 1)}; λlim = 25/√ν = ${f(lim, 1)} con NEd massimo → ${lamX > lim || lamY > lim ? "oltre il limite: secondo ordine (vedi sotto)" : "effetti del secondo ordine trascurabili"}`, `${NTC} [4.1.41], [4.1.42]`),
    passo("Staffe", `φ ≥ max(6; φmax/4) → φ${phiSt}; passo ≤ min(12 φmin; 250 mm) → ${sSt} mm`, `${NTC} §4.1.6.1.2`),
  ];
  return {
    barre: { n: armatura.n, phi: armatura.phi, nx: armatura.nx, ny: armatura.ny, As: armatura.As }, staffe: { phi: phiSt, s: sSt },
    strati: { x: armatura.sx, y: armatura.sy },
    Asmin, Asmax, ex, ey, verifiche: armatura.verifiche, indice: armatura.indice, lamX, lamY, lim, phi: fi, secondo, taglioX: tx, taglioY: ty,
    sfruttamento: Math.max(armatura.indice, sfrTaglio), regge: !!scelta, passi, avvisi,
    gruppi: [["Armature e pressoflessione deviata", passi],
      ...armatura.verifiche.map((v) => [`Pressoflessione retta in x, NEd = ${f(v.N, 1)} kN`, v.rx.passi]),
      ...armatura.verifiche.map((v) => [`Pressoflessione retta in y, NEd = ${f(v.N, 1)} kN`, v.ry.passi]),
      ...[...secondo.entries()].flatMap(([N, v]) => [...(v.sx ? [[`Secondo ordine in x, NEd = ${f(N, 1)} kN`, v.sx.passi]] : []), ...(v.sy ? [[`Secondo ordine in y, NEd = ${f(N, 1)} kN`, v.sy.passi]] : [])]),
      ...(tx ? [["Taglio nel piano x", tx.passi]] : []), ...(ty ? [["Taglio nel piano y", ty.passi]] : [])],
  };
}

/**
 * Dominio di resistenza M-N della sezione (pressoflessione retta): punti [N, MRd] da −As fyd a NRd,max, con MRd ≥ 0 nel verso
 * delle fibre compresse in alto (y piccoli). Per armature simmetriche il dominio è simmetrico rispetto all'asse N.
 */
export function dominioMN({ b, h, strati, cls = "C25/30", acc = "B450C", punti = 40 }) {
  const lim = pressoflessione({ b, h, strati, NEd: 0, cls, acc });
  const out = [[lim.Nmin, 0]];
  for (let k = 1; k < punti; k++) {
    const N = lim.Nmin + (lim.Nmax - lim.Nmin) * k / punti;
    out.push([N, pressoflessione({ b, h, strati, NEd: N, cls, acc }).MRd]);
  }
  out.push([lim.Nmax, 0]);
  return out;
}

/** Disegno SVG del dominio con i punti di verifica [{ N, M }]: N in orizzontale (compressione a destra), M in verticale. */
export function svgDominio(dominio, verifiche = [], { larghezza = 360, altezza = 220 } = {}) {
  const Ns = dominio.map((p) => p[0]), Ms = dominio.map((p) => p[1]).concat(verifiche.map((v) => Math.abs(v.M)));
  const n0 = Math.min(...Ns), n1 = Math.max(...Ns, ...verifiche.map((v) => v.N)), m1 = Math.max(...Ms) * 1.1 || 1;
  const m = 34, X = (N) => m + (N - n0) / (n1 - n0) * (larghezza - 2 * m), Y = (M) => altezza - m - M / m1 * (altezza - 2 * m);
  const linea = dominio.map((p, i) => `${i ? "L" : "M"}${X(p[0]).toFixed(1)},${Y(p[1]).toFixed(1)}`).join(" ");
  const fmt = (v) => Math.round(v).toLocaleString("it-IT");
  return `<svg class="dominio" viewBox="0 0 ${larghezza} ${altezza}" role="img" aria-label="Dominio M-N">
<line x1="${m}" y1="${Y(0)}" x2="${larghezza - m}" y2="${Y(0)}" stroke="currentColor" stroke-opacity=".4"/>
<line x1="${X(0)}" y1="${m / 2}" x2="${X(0)}" y2="${altezza - m}" stroke="currentColor" stroke-opacity=".4"/>
<path d="${linea}" fill="currentColor" fill-opacity=".08" stroke="currentColor" stroke-width="1.5"/>
${verifiche.map((v) => `<circle cx="${X(v.N).toFixed(1)}" cy="${Y(Math.abs(v.M)).toFixed(1)}" r="4" fill="${v.dentro ? "#2a8a4a" : "#c0392b"}"><title>NEd ${fmt(v.N)} kN, MEd ${Math.abs(v.M).toFixed(1)} kNm</title></circle>`).join("")}
<text x="${larghezza / 2}" y="${Y(0) + 28}" text-anchor="middle" font-size="11" fill="currentColor">N [kN], compressione verso destra</text>
<text x="${X(0) + 4}" y="${m / 2 + 8}" font-size="11" fill="currentColor">MRd [kNm]</text>
<text x="${X(n0)}" y="${Y(0) + 14}" font-size="10" fill="currentColor">${fmt(n0)}</text>
<text x="${X(n1)}" y="${Y(0) + 14}" text-anchor="end" font-size="10" fill="currentColor">${fmt(n1)}</text>
</svg>`;
}
