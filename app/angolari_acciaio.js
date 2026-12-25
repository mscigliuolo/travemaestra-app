// Angolari in acciaio laminati a caldo (profili a L): proprietà dalla geometria, classe e verifiche delle aste tese e compresse.
// Classe: Tab. 4.2.V delle NTC 2018 (h/t ≤ 15ε e (b + h)/2t ≤ 11,5ε per la classe 3), letta sulla pagina 95 del Suppl. ord. G.U. n. 42/2018.
// Instabilità: curva «b» per le sezioni a L (Tab. 4.2.VIII), attorno all'asse debole v. Angolari tesi collegati su una sola ala:
// Bernuzzi, «Progetto e verifica delle strutture in acciaio», formule (5.5a)-(5.5c) e Tab. 5.2 a pag. 143 (dalla UNI EN 1993-1-8),
// perché le NTC non trattano il caso. Unità: mm, mm², N/mm²; forze in kN. Funzioni pure, provate in strumenti/prova_angolari.ts.
import { acciaioCarpenteria, chi, ALFA_CURVE, GAMMA, E } from "./verifiche_acciaio.js";
import { CATALOGO_ANGOLARI } from "./profili_angolari.js";

const NTC = "NTC 2018";
const f = (v, d = 2) => Number(v).toLocaleString("it-IT", { maximumFractionDigits: d });
const passo = (cosa, formula, fonte = "") => ({ cosa, formula, fonte });

/**
 * Raccordo fra due spigoli («spandrel»): la parte del quadrato r × r con un vertice nello spigolo che resta fuori dal cerchio
 * di raggio r tangente ai due lati. Nello spigolo (X, Y), con i lati diretti come sx, sy (±1). Restituisce area e momenti.
 */
function raccordo(X, Y, sx, sy, r, n = 400) {
  let A = 0, Sx = 0, Sy = 0, Ixx = 0, Iyy = 0, Ixy = 0;
  const h = r / n;
  for (let k = 0; k < n; k++) {
    const u = (k + 0.5) * h, g = r - Math.sqrt(r * r - (r - u) ** 2), x = X + sx * u;
    // integrali in v da 0 a g, con y = Y + sy v
    const i0 = g, i1 = Y * g + sy * g * g / 2, i2 = Y * Y * g + Y * sy * g * g + g ** 3 / 3;
    A += i0 * h; Sx += i1 * h; Sy += x * i0 * h; Ixx += i2 * h; Iyy += x * x * i0 * h; Ixy += x * i1 * h;
  }
  return { A, Sx, Sy, Ixx, Iyy, Ixy };
}
const rett = (x0, x1, y0, y1) => {
  const b = x1 - x0, hh = y1 - y0, A = b * hh, cx = (x0 + x1) / 2, cy = (y0 + y1) / 2;
  return { A, Sx: A * cy, Sy: A * cx, Ixx: b * hh ** 3 / 12 + A * cy * cy, Iyy: hh * b ** 3 / 12 + A * cx * cx, Ixy: A * cx * cy };
};

/**
 * Proprietà di un angolare con ala verticale h, ala orizzontale b, spessore t, raggio di raccordo r1 e raggio delle punte r2 [mm].
 * Origine nello spigolo esterno; y lungo l'ala orizzontale, z lungo quella verticale. Assi principali u (forte) e v (debole).
 */
export function proprietaL({ h, b, t, r1, r2 = 0 }) {
  const parti = [[rett(0, b, 0, t), 1], [rett(0, t, t, h), 1], [raccordo(t, t, 1, 1, r1), 1]];
  if (r2 > 0) parti.push([raccordo(b, t, -1, -1, r2), -1], [raccordo(t, h, -1, -1, r2), -1]);
  const s = { A: 0, Sx: 0, Sy: 0, Ixx: 0, Iyy: 0, Ixy: 0 };
  for (const [q, segno] of parti) for (const k in s) s[k] += segno * q[k];
  const ey = s.Sy / s.A, ez = s.Sx / s.A;            // distanze del baricentro dal dorso dell'ala verticale e di quella orizzontale
  const Iy = s.Ixx - s.A * ez * ez, Iz = s.Iyy - s.A * ey * ey, Iyz = s.Ixy - s.A * ey * ez;
  const m = (Iy + Iz) / 2, R = Math.hypot((Iy - Iz) / 2, Iyz);
  const Iu = m + R, Iv = m - R;
  return { A: s.A, ey, ez, Iy, Iz, Iyz, Iu, Iv, tana: Math.abs(Iyz) / (Iu - Iz), iy: Math.sqrt(Iy / s.A), iz: Math.sqrt(Iz / s.A), iu: Math.sqrt(Iu / s.A), iv: Math.sqrt(Iv / s.A),
    Wely: Iy / (h - ez), Welz: Iz / (b - ey) };
}

/** Riconosce «L 100x10» (lati uguali) o «L 120x80x10» (lati disuguali), anche «L100x100x10». */
export function nomeAngolare(testo) {
  const m = String(testo ?? "").trim().match(/^L\s*(\d+)\s*[x×]\s*(\d+(?:[.,]\d+)?)(?:\s*[x×]\s*(\d+(?:[.,]\d+)?))?$/i);
  if (!m) return null;
  const [h, b, t] = m[3] ? [+m[1], +m[2].replace(",", "."), +m[3].replace(",", ".")] : [+m[1], +m[1], +m[2].replace(",", ".")];
  const nome = h === b ? `L ${h}x${f(t, 1)}` : `L ${h}x${b}x${f(t, 1)}`;
  return { nome, h, b, t };
}
/**
 * Angolare dall'archivio, con i valori di catalogo usati nelle verifiche (A, I, i in mm). La geometria li conferma entro
 * l'1 % circa (i raggi d'inerzia si ricavano da I e A: alcuni stampati nella fonte sono arrotondati male); dove differiscono, il catalogo dà Iv un po' minore, quindi resta a favore di sicurezza (vedi prova_angolari.ts).
 */
export function angolare(testo) {
  const q = nomeAngolare(testo), p = q && CATALOGO_ANGOLARI[q.nome];
  if (!p) throw new Error(`Angolare ${testo} non in archivio: scrivi come L 100x10 (lati uguali, da 20 a 300 mm) o L 120x80x10 (lati disuguali, ala lunga per prima).`);
  const c = p.cat;
  return { nome: q.nome, ...p, A: c.A * 100, e: (c.e ?? c.ez) * 10, Iy: c.Iy * 1e4, Iz: (c.Iz ?? c.Iy) * 1e4, Iu: c.Iu * 1e4, Iv: c.Iv * 1e4, iy: Math.sqrt(c.Iy / c.A) * 10, iz: Math.sqrt((c.Iz ?? c.Iy) / c.A) * 10, iu: Math.sqrt(c.Iu / c.A) * 10, iv: Math.sqrt(c.Iv / c.A) * 10, Wely: c.Wely * 1e3, Welz: (c.Welz ?? c.Wely) * 1e3 };
}

/** Classe in compressione (Tab. 4.2.V): classe 3 se h/t ≤ 15ε e (b + h)/2t ≤ 11,5ε, altrimenti 4. */
export function classificaAngolare(p, acc) {
  const a = acciaioCarpenteria(acc, p.t), eps = a.eps, r1 = p.h / p.t, r2 = (p.b + p.h) / (2 * p.t);
  const classe = r1 <= 15 * eps + 1e-9 && r2 <= 11.5 * eps + 1e-9 ? 3 : 4;
  return { classe, acciaio: a, passo: passo("Classe della sezione", `h/t = ${f(r1, 2)} ${r1 <= 15 * eps + 1e-9 ? "≤" : ">"} 15ε = ${f(15 * eps, 2)}; (b + h)/2t = ${f(r2, 2)} ${r2 <= 11.5 * eps + 1e-9 ? "≤" : ">"} 11,5ε = ${f(11.5 * eps, 2)} → classe ${classe === 3 ? "3 o migliore (in compressione la resistenza è A fyk per le classi 1, 2 e 3)" : 4}`, `${NTC} Tab. 4.2.V`) };
}

/**
 * Area efficace di un angolare di classe 4 compresso: ogni ala è una parte sporgente (kσ = 0,43), ρ = (λp − 0,188)/λp² se λp > 0,748
 * (Bernuzzi (12.24), dalla UNI EN 1993-1-5); larghezza c = intera ala, a favore di sicurezza.
 */
export function areaEfficaceAngolare(p, eps) {
  const ali = [p.h, p.b].map((c) => { const lp = c / p.t / (28.4 * eps * Math.sqrt(0.43)); const rho = lp <= 0.748 ? 1 : Math.min(1, (lp - 0.188) / (lp * lp)); return { c, lp, rho, persa: (1 - rho) * c * p.t }; });
  const Aeff = p.A - ali[0].persa - ali[1].persa;
  return { Aeff, ali, passo: passo("Area efficace (classe 4)", ali.map((x, i) => `ala ${i ? "b" : "h"}: λp = (c/t)/(28,4 ε √0,43) = ${f(x.lp, 3)} → ρ = ${f(x.rho, 3)}`).join("; ") + `; Aeff = ${f(Aeff, 0)} mm² (c = ala intera, a favore di sicurezza)`, `${NTC} §4.2.3.1, [4.2.10]; UNI EN 1993-1-5 secondo Bernuzzi (12.24)`) };
}

/** Coefficiente β per l'angolare collegato su una sola ala con 2 o più bulloni in fila (Bernuzzi, Tab. 5.2, interpolazione lineare). */
export function betaAngolare(n, p1, d0) {
  const [lo, hi] = n === 2 ? [0.4, 0.7] : [0.5, 0.7], x = (p1 / d0 - 2.5) / 2.5;
  return lo + (hi - lo) * Math.min(1, Math.max(0, x));
}

/**
 * Asta con angolare. NEd > 0 compressione, < 0 trazione. L0 [m] lunghezza d'inflessione attorno all'asse debole v.
 * Collegamento con bulloni su una sola ala: bulloni (numero in fila), d0 [mm] foro, p1 [mm] passo, e2 [mm] distanza dal bordo (1 bullone).
 */
export function astaAngolare({ profilo: nome, acciaio: acc = "S275", NEd = 0, MEd = 0, L0 = 0, bulloni = 0, d0 = 0, p1 = 0, e2 = 0 }) {
  const p = angolare(nome), cl = classificaAngolare(p, acc), a = cl.acciaio, fy = a.fyk, g0 = GAMMA.M0, g1 = GAMMA.M1, g2 = GAMMA.M2;
  const N = Math.abs(NEd), passi = [
    passo("Acciaio", `${acc}: fyk = ${fy} N/mm², ftk = ${a.ftk} N/mm² (t = ${f(p.t, 1)} mm)`, `${NTC} Tab. 4.2.I`),
    passo("Sezione", `${p.nome}: A = ${f(p.A, 0)} mm², iv = ${f(p.iv, 2)} mm (asse debole), Iv = ${f(p.Iv / 1e4, 2)}·10⁴ mm⁴`, "catalogo ArcelorMittal (app/profili_angolari.js)"),
    cl.passo,
  ];
  const avvisi = [];
  let sfr = 0, Nrd = 0, instabilita = null, trazione = null;
  if (NEd < 0) {
    const Npl = p.A * fy / g0 / 1000;
    passi.push(passo("Trazione, sezione lorda", `Npl,Rd = A fyk / γM0 = ${f(p.A, 0)} × ${fy} / 1,05 = ${f(Npl, 1)} kN`, `${NTC} [4.2.6]`));
    let Nu = Infinity;
    if (bulloni > 0) {
      if (p.h !== p.b) throw new Error(`${p.nome}: per gli angolari a lati disuguali bullonati su un'ala la riduzione dell'area non è nelle fonti disponibili (Bernuzzi, pag. 143, tratta l'angolare senza distinguere le ali): verifica non eseguita.`);
      if (!(d0 > 0)) throw new Error("Collegamento bullonato: scrivi il diametro del foro d0 [mm].");
      if (bulloni === 1) {
        if (!(e2 > 0)) throw new Error("Un solo bullone: scrivi e2, distanza dell'asse del foro dal bordo dell'ala [mm].");
        Nu = 2 * (e2 - 0.5 * d0) * p.t * a.ftk / g2 / 1000;
        passi.push(passo("Sezione d'attacco, 1 bullone", `Nu,Rd = 2,0 (e2 − 0,5 d0) t ftk / γM2 = 2 × (${f(e2, 1)} − 0,5 × ${f(d0, 1)}) × ${f(p.t, 1)} × ${a.ftk} / 1,25 = ${f(Nu, 1)} kN`, "Bernuzzi, (5.5a) (UNI EN 1993-1-8)"));
      } else {
        if (!(p1 > 0)) throw new Error("Più bulloni in fila: scrivi il passo p1 [mm].");
        const beta = betaAngolare(bulloni, p1, d0), Anet = p.A - d0 * p.t;
        Nu = beta * Anet * a.ftk / g2 / 1000;
        passi.push(passo(`Sezione d'attacco, ${bulloni} bulloni`, `β${bulloni === 2 ? 2 : 3} = ${f(beta, 3)} (p1/d0 = ${f(p1 / d0, 2)}, Tab. 5.2); Anet = A − d0 t = ${f(Anet, 0)} mm²; Nu,Rd = β Anet ftk / γM2 = ${f(Nu, 1)} kN`, `Bernuzzi, (5.5${bulloni === 2 ? "b" : "c"}), Tab. 5.2 (UNI EN 1993-1-8)`));
      }
    } else avvisi.push("Trazione: senza bulloni (collegamento saldato) si verifica la sola sezione lorda.");
    Nrd = Math.min(Npl, Nu);
    trazione = { Npl, Nu, Nt: Nrd };
    passi.push(passo("Verifica a trazione", `NEd / Nt,Rd = ${f(N, 1)} / ${f(Nrd, 1)} = ${f(N / Nrd, 3)}`, `${NTC} [4.2.5]`));
    sfr = N / Nrd;
  } else if (NEd > 0) {
    const ef = cl.classe === 4 ? areaEfficaceAngolare(p, a.eps) : null, Ac = ef ? ef.Aeff : p.A;
    if (ef) passi.push(ef.passo);
    const Nc = Ac * fy / g0 / 1000;
    passi.push(passo("Compressione", `Nc,Rd = ${ef ? "Aeff" : "A"} fyk / γM0 = ${f(Nc, 1)} kN → ${f(N / Nc, 3)}`, `${NTC} [4.2.10]`));
    sfr = N / Nc;
    if (L0 > 0) {
      const L = L0 * 1000, Ncr = Math.PI ** 2 * E * p.Iv / (L * L) / 1000, lam = Math.sqrt(Ac * fy / (Ncr * 1000));
      const { Phi, chi: x } = chi(lam, ALFA_CURVE.b), trascura = lam < 0.2 || N < 0.04 * Ncr, cx = trascura ? 1 : x, Nb = cx * Ac * fy / g1 / 1000, sn = L / p.iv;
      if (sn > 200) avvisi.push(`Snellezza λv = ${f(sn, 0)} oltre 200 (§4.2.4.1.3.1).`);
      passi.push(
        passo("Carico critico attorno a v", `Ncr = π² E Iv / L0² = ${f(Ncr, 1)} kN; λ = L0/iv = ${f(sn, 1)}`, `${NTC} §4.2.4.1.3.1, [4.2.47]`),
        passo("Snellezza normalizzata e χ", `λ̄ = √(${ef ? "Aeff" : "A"} fyk / Ncr) = ${f(lam, 4)}; curva b (sezioni a L), α = 0,34; ${trascura ? "instabilità trascurabile, χ = 1" : `Φ = ${f(Phi, 4)}, χ = ${f(x, 4)}`}`, `${NTC} ${ef ? "[4.2.46]" : "[4.2.45]"}, [4.2.44], Tab. 4.2.VIII`),
        passo("Resistenza all'instabilità", `Nb,Rd = χ ${ef ? "Aeff" : "A"} fyk / γM1 = ${f(Nb, 1)} kN → ${f(N / Nb, 3)}`, `${NTC} [4.2.41]-[4.2.43]`),
      );
      instabilita = { Ncr, lam, chi: cx, Nb, sfruttamento: N / Nb };
      sfr = Math.max(sfr, N / Nb);
      avvisi.push("Angolare compresso: instabilità attorno all'asse debole v; l'eccentricità del collegamento su una sola ala non è considerata.");
    }
  }
  if (MEd) avvisi.push("Flessione degli angolari non ancora verificata: il programma controlla solo lo sforzo normale.");
  return { nome: p.nome, profilo: p, sezione: { classe: cl.classe, sfruttamento: sfr, passi }, instabilita, trazione, sfruttamento: sfr, passi, avvisi };
}
