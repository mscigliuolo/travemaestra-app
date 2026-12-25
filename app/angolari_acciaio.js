// Angolari in acciaio laminati a caldo (profili a L): proprietà dalla geometria, classe e verifiche delle aste tese e compresse.
// Classe: Tab. 4.2.V delle NTC 2018 (h/t ≤ 15ε e (b + h)/2t ≤ 11,5ε per la classe 3), letta sulla pagina 95 del Suppl. ord. G.U. n. 42/2018.
// Instabilità: curva «b» per le sezioni a L (Tab. 4.2.VIII), attorno all'asse debole v. Angolari tesi collegati su una sola ala:
// Bernuzzi, «Progetto e verifica delle strutture in acciaio», formule (5.5a)-(5.5c) e Tab. 5.2 a pag. 143 (dalla UNI EN 1993-1-8),
// perché le NTC non trattano il caso; lati disuguali: UNI EN 1993-1-8 §3.10.3 (bulloni) e §4.13(3) (saldature).
// Flessione: verifica elastica sugli assi principali, in classe 4 con la sezione efficace (Bernuzzi, Tab. 12.4b); svergolamento con la formula generale di Bernuzzi (8.12)-(8.13) e Iw = 0.
// Unità: mm, mm², N/mm²; forze in kN. Funzioni pure, provate in strumenti/prova_angolari.ts.
import { acciaioCarpenteria, chi, ALFA_CURVE, GAMMA, E, G } from "./verifiche_acciaio.js";
import { parteSporgente } from "./classe4.js";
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

/**
 * Dati per flessione e torsione, dalla geometria: assi principali u (forte) e v (debole), centro di taglio (incontro delle linee medie delle ali,
 * Bernuzzi, §6: lati concorrenti in un punto, Iw = 0), It dal catalogo, zj della sezione (Bernuzzi (8.13)), moduli Wu e Wv ai vertici.
 * Coordinate dal baricentro: y lungo l'ala b, z lungo l'ala h; u e v lungo gli assi principali. Ogni punto è {y, z, u, v}.
 */
export function assiPrincipali(p) {
  const { h, b, t, r1, r2 = 0 } = p, q = proprietaL(p);
  const ang = 0.5 * Math.atan2(2 * q.Iyz, q.Iz - q.Iy), dv = [Math.cos(ang), Math.sin(ang)], du = [-dv[1], dv[0]];   // dv: direzione di massima dispersione, distanze dall'asse u
  const punto = (Y, Z) => { const y = Y - q.ey, z = Z - q.ez; return { y, z, u: y * du[0] + z * du[1], v: y * dv[0] + z * dv[1] }; };
  const vertici = [[0, 0], [b, 0], [b, t], [t, t], [t, h], [0, h]].map(([y, z]) => punto(y, z));       // spigoli vivi, a favore di sicurezza
  const S = punto(t / 2, t / 2), It = p.cat.It * 1e4;
  // ∫ v (u² + v²) dA: due punti di Gauss per direzione nei rettangoli (esatti per i polinomi cubici), strisce nei raccordi.
  let K = 0;
  const somma = (Y, Z, a) => { const w = punto(Y, Z); K += w.v * (w.u ** 2 + w.v ** 2) * a; }, g = [0.5 - 0.5 / Math.sqrt(3), 0.5 + 0.5 / Math.sqrt(3)];
  for (const [y0, y1, z0, z1] of [[0, b, 0, t], [0, t, t, h]]) for (const i of g) for (const j of g) somma(y0 + i * (y1 - y0), z0 + j * (z1 - z0), (y1 - y0) * (z1 - z0) / 4);
  const curvo = (Y, Z, sg, rr, segno) => { for (let k = 0; k < 200; k++) { const x = (k + 0.5) * rr / 200, alt = rr - Math.sqrt(rr * rr - (rr - x) ** 2); for (const j of g) somma(Y + sg * x, Z + sg * j * alt, segno * alt / 2 * rr / 200); } };
  curvo(t, t, 1, r1, 1); if (r2 > 0) { curvo(b, t, -1, r2, -1); curvo(t, h, -1, r2, -1); }
  const zj = S.v - 0.5 * K / q.Iu, max = (k) => Math.max(...vertici.map((w) => Math.abs(w[k])));
  return { ...q, du, dv, vertici, S, It, zj, Wu: q.Iu / max("v"), Wv: q.Iv / max("u"), i02: (q.Iu + q.Iv) / q.A + S.u ** 2 + S.v ** 2 };
}
/** Tratto [da, a] di un'ala lunga l: rettangolo pieno e, dove la punta è arrotondata (raggio r2), strisce con lo spessore che c'è davvero. */
function tratti(da, a, l, t, r2, n = 200) {
  const m = Math.min(a, Math.max(da, l - r2)), out = [[da, m, t]], h = (a - m) / n;
  if (h > 0) for (let i = 0; i < n; i++) { const w = r2 - (l - m - (i + 0.5) * h); out.push([m + i * h, m + (i + 1) * h, t - (r2 - Math.sqrt(Math.max(0, r2 * r2 - w * w)))]); }
  return out;
}
/** Proprietà dell'angolare tolte le parti inattive: lh e lb = [da, a] sulle ali h e b, dallo spigolo esterno. Assi y e z baricentrici. */
export function angolareRidotto(p, lh, lb) {
  const q = proprietaL(p), s = { A: q.A, Sx: q.A * q.ez, Sy: q.A * q.ey, Ixx: q.Iy + q.A * q.ez ** 2, Iyy: q.Iz + q.A * q.ey ** 2, Ixy: q.Iyz + q.A * q.ey * q.ez };
  const { t, r2 = 0 } = p, via = [...tratti(...lh, p.h, t, r2).map(([i, j, w]) => rett(0, w, i, j)), ...tratti(...lb, p.b, t, r2).map(([i, j, w]) => rett(i, j, 0, w))];
  for (const x of via) for (const k in s) s[k] -= x[k];
  const ey = s.Sy / s.A, ez = s.Sx / s.A;
  return { A: s.A, ey, ez, Iy: s.Ixx - s.A * ez * ez, Iz: s.Iyy - s.A * ey * ey, Iyz: s.Ixy - s.A * ey * ez };
}
/**
 * Sezione efficace di un angolare inflesso di classe 4 per My e Mz (compressione positiva: My = ∫σ z, Mz = ∫σ y). Ogni ala con c/t > 14ε è una parte
 * con un bordo libero, c = ala − t − r1; ψ dalle tensioni nella sezione ridotta, ripetendo finché le parti inattive non cambiano (Bernuzzi, pagg. 309-314).
 * La tensione si calcola nei vertici della sezione lorda, anche dove la punta è inattiva: a favore di sicurezza.
 */
export function efficaceFlessa(p, eps, My, Mz) {
  const { h, b, t } = p, c0 = t + p.r1, snella = (l) => (l - c0) / t > 14 * eps + 1e-9;
  let lh = [h, h], lb = [b, b], q, ah = null, ab = null, giri = 0;
  const sigma = (Y, Z) => ((My * q.Iz - Mz * q.Iyz) * (Z - q.ez) + (Mz * q.Iy - My * q.Iyz) * (Y - q.ey)) / (q.Iy * q.Iz - q.Iyz ** 2);
  for (; giri < 200; giri++) {
    q = angolareRidotto(p, lh, lb);
    ah = snella(h) ? parteSporgente({ c: h - c0, t, eps, sa: sigma(t / 2, c0), sb: sigma(t / 2, h) }) : null;
    ab = snella(b) ? parteSporgente({ c: b - c0, t, eps, sa: sigma(c0, t / 2), sb: sigma(b, t / 2) }) : null;
    const nh = ah ? [c0 + ah.da, c0 + ah.a] : [h, h], nb = ab ? [c0 + ab.da, c0 + ab.a] : [b, b];
    const d = Math.max(...[0, 1].flatMap((i) => [Math.abs(nh[i] - lh[i]), Math.abs(nb[i] - lb[i])]));
    if (d < 1e-7) break;
    lh = nh; lb = nb;
  }
  if (giri === 200) throw new Error(`${p.nome}: la sezione efficace non converge.`);
  const max = Math.max(...[[0, 0], [b, 0], [b, t], [t, t], [t, h], [0, h]].map(([y, z]) => Math.abs(sigma(y, z))));
  return { ...q, sigma: max, ah, ab, persaH: lh[1] - lh[0], persaB: lb[1] - lb[0], giri };
}
/** Modulo efficace attorno all'asse principale u o v (assi della sezione lorda): il minore fra i due versi del momento. */
export function moduloEfficaceAngolare(p, eps, asse) {
  const w = assiPrincipali(p), d = asse === "u" ? w.dv : w.du;
  return Math.min(...[1, -1].map((g) => 1 / efficaceFlessa(p, eps, g * d[1], g * d[0]).sigma));
}
/**
 * Carico critico flesso-torsionale [N] di un angolare lungo L [mm]: la radice minore di
 * i0² (N − Nu)(N − Nv)(N − NT) − N² us² (N − Nv) − N² vs² (N − Nu) = 0, con (us, vs) centro di taglio e NT = G It/i0²
 * (AISC Engineering Journal, «Flexural-Torsional Buckling and Its Implications for Steel Compression Member Design»); per i lati uguali
 * vs = 0 e si ritrova la (7.32) di Bernuzzi. Nu, Nv: carichi di Eulero attorno agli assi u e v.
 */
export function criticoAngolare(p, L) {
  const w = assiPrincipali(p), k = Math.PI ** 2 * E / (L * L), Nu = k * p.Iu, Nv = k * p.Iv, NT = G * w.It / w.i02;
  const F = (N) => w.i02 * (N - Nu) * (N - Nv) * (N - NT) - N * N * (w.S.u ** 2 * (N - Nv) + w.S.v ** 2 * (N - Nu));
  // F(0) < 0 e F ≥ 0 nel più piccolo dei tre carichi disaccoppiati: in mezzo c'è una sola radice, si trova per bisezione.
  let lo = 0, hi = Math.min(Nu, Nv, NT);
  for (let i = 0; i < 100; i++) { const m = (lo + hi) / 2; if (F(m) >= 0) hi = m; else lo = m; }
  return { Nu, Nv, NT, NTF: hi };
}
/** Tensione tangenziale massima [N/mm²] per un taglio V [N] parallelo all'ala h, nel centro di taglio: flusso q = ∫σ' t ds dalle due punte. */
export function tauAngolare(p, V, n = 1000) {
  const w = assiPrincipali(p), Vv = V * w.dv[1], Vu = V * w.du[1];
  const lungo = (l, coord) => {
    let q = 0, max = 0, F = 0; const ds = (l - p.t / 2) / n;
    for (let i = 0; i < n; i++) { const s = l - (i + 0.5) * ds, [Y, Z] = coord(s), y = Y - w.ey, z = Z - w.ez;
      const d = (Vv * (y * w.dv[0] + z * w.dv[1]) / w.Iu + Vu * (y * w.du[0] + z * w.du[1]) / w.Iv) * p.t * ds;
      F += (q + d / 2) * ds; q += d; max = Math.max(max, Math.abs(q)); }
    return { max, F };
  };
  const ah = lungo(p.h, (s) => [p.t / 2, s]), ab = lungo(p.b, (s) => [s, p.t / 2]);
  return { tau: Math.max(ah.max, ab.max) / p.t, Fh: Math.abs(ah.F), Fb: Math.abs(ab.F) };
}
/** Momento critico [N·mm] per flessione attorno all'asse forte u, L in mm: Bernuzzi (8.12) con C1 = C3 = 1, Iw = 0, carico nel centro di taglio, zj col segno sfavorevole. */
export function criticoFlessioneAngolare(p, L) {
  const w = assiPrincipali(p), Nv = Math.PI ** 2 * E * p.Iv / (L * L), z = Math.abs(w.zj);
  return { Mcr: Nv * (Math.sqrt(z * z + G * w.It / Nv) - z), zj: z };
}

/** Coefficiente β per l'angolare collegato su una sola ala con 2 o più bulloni in fila (Bernuzzi, Tab. 5.2, interpolazione lineare). */
export function betaAngolare(n, p1, d0) {
  const [lo, hi] = n === 2 ? [0.4, 0.7] : [0.5, 0.7], x = (p1 / d0 - 2.5) / 2.5;
  return lo + (hi - lo) * Math.min(1, Math.max(0, x));
}

/**
 * Asta con angolare. NEd > 0 compressione, < 0 trazione. L0 [m] lunghezza d'inflessione attorno all'asse debole v.
 * Collegamento con bulloni su una sola ala: bulloni (numero in fila), d0 [mm] foro, p1 [mm] passo, e2 [mm] distanza dal bordo (1 bullone);
 * ala [mm]: larghezza dell'ala collegata, per i lati disuguali (se manca si prende la minore, a favore di sicurezza).
 * MEd [kNm] e VEd [kN] nel piano dell'ala h, Mz nel piano dell'ala b; Llt [m] distanza fra i ritegni torsionali.
 */
export function astaAngolare({ profilo: nome, acciaio: acc = "S275", NEd = 0, MEd = 0, Mz = 0, VEd = 0, Tt = 0, L0 = 0, Llt = 0, bulloni = 0, d0 = 0, p1 = 0, e2 = 0, ala = 0 }) {
  const p = angolare(nome), cl = classificaAngolare(p, acc), a = cl.acciaio, fy = a.fyk, g0 = GAMMA.M0, g1 = GAMMA.M1, g2 = GAMMA.M2;
  const N = Math.abs(NEd), passi = [
    passo("Acciaio", `${acc}: fyk = ${fy} N/mm², ftk = ${a.ftk} N/mm² (t = ${f(p.t, 1)} mm)`, `${NTC} Tab. 4.2.I`),
    passo("Sezione", `${p.nome}: A = ${f(p.A, 0)} mm², iv = ${f(p.iv, 2)} mm (asse debole), Iv = ${f(p.Iv / 1e4, 2)}·10⁴ mm⁴`, "catalogo ArcelorMittal (app/profili_angolari.js)"),
    cl.passo,
  ];
  const avvisi = [], disuguali = p.h !== p.b;
  if (ala && ala !== p.h && ala !== p.b) throw new Error(`${p.nome}: l'ala collegata misura ${f(p.h)} o ${f(p.b)} mm, non ${f(ala)}.`);
  const minore = disuguali && ala !== p.h, Aeq = minore ? proprietaL({ h: p.b, b: p.b, t: p.t, r1: p.r1, r2: p.r2 }).A : p.A;
  let sfr = 0, Nrd = 0, instabilita = null, trazione = null;
  if (NEd < 0) {
    const Npl = p.A * fy / g0 / 1000;
    passi.push(passo("Trazione, sezione lorda", `Npl,Rd = A fyk / γM0 = ${f(p.A, 0)} × ${fy} / 1,05 = ${f(Npl, 1)} kN`, `${NTC} [4.2.6]`));
    let Nu = Infinity;
    if (bulloni > 0) {
      if (!(d0 > 0)) throw new Error("Collegamento bullonato: scrivi il diametro del foro d0 [mm].");
      if (bulloni === 1) {
        if (!(e2 > 0)) throw new Error("Un solo bullone: scrivi e2, distanza dell'asse del foro dal bordo dell'ala [mm].");
        Nu = 2 * (e2 - 0.5 * d0) * p.t * a.ftk / g2 / 1000;
        passi.push(passo("Sezione d'attacco, 1 bullone", `Nu,Rd = 2,0 (e2 − 0,5 d0) t ftk / γM2 = 2 × (${f(e2, 1)} − 0,5 × ${f(d0, 1)}) × ${f(p.t, 1)} × ${a.ftk} / 1,25 = ${f(Nu, 1)} kN`, "Bernuzzi, (5.5a) (UNI EN 1993-1-8)"));
      } else {
        if (!(p1 > 0)) throw new Error("Più bulloni in fila: scrivi il passo p1 [mm].");
        const beta = betaAngolare(bulloni, p1, d0), Anet = Aeq - d0 * p.t;
        if (disuguali) {
          passi.push(passo("Ala collegata", minore ? `collegato sull'ala minore (${f(p.b)} mm${ala ? "" : ", assunta perché non indicata: a favore di sicurezza"}): si usa l'angolare equivalente a lati uguali L ${f(p.b)}x${f(p.b)}x${f(p.t, 1)}, Aeq = ${f(Aeq, 0)} mm² invece di ${f(p.A, 0)}` : `collegato sull'ala maggiore (${f(p.h)} mm): si usa l'area vera, A = ${f(p.A, 0)} mm²`, "UNI EN 1993-1-8 §3.10.3"));
        }
        Nu = beta * Anet * a.ftk / g2 / 1000;
        passi.push(passo(`Sezione d'attacco, ${bulloni} bulloni`, `β${bulloni === 2 ? 2 : 3} = ${f(beta, 3)} (p1/d0 = ${f(p1 / d0, 2)}, Tab. 5.2); Anet = ${minore ? "Aeq" : "A"} − d0 t = ${f(Anet, 0)} mm²; Nu,Rd = β Anet ftk / γM2 = ${f(Nu, 1)} kN`, `Bernuzzi, (5.5${bulloni === 2 ? "b" : "c"}), Tab. 5.2 (UNI EN 1993-1-8)`));
      }
    } else if (minore && ala) {
      Nu = Aeq * fy / g0 / 1000;
      passi.push(passo("Collegamento saldato sull'ala minore", `area efficace = area dell'angolare equivalente a lati uguali di ${f(p.b)} mm: ${f(Aeq, 0)} mm² → ${f(Nu, 1)} kN`, "UNI EN 1993-1-8 §4.13(3)"));
    } else avvisi.push(`Trazione: senza bulloni (collegamento saldato) si verifica la sola sezione lorda${disuguali && !ala ? "; se la saldatura è sull'ala minore scrivi la sua larghezza in «ala»: l'area si riduce" : ""}.`);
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
      const tf = criticoAngolare(p, L), lT = Math.sqrt(Ac * fy / tf.NTF), cT = chi(lT, ALFA_CURVE.b), xT = lT < 0.2 || N * 1000 < 0.04 * tf.NTF ? 1 : cT.chi, NbT = xT * Ac * fy / g1 / 1000;
      passi.push(passo("Instabilità flesso-torsionale", `Ncr,T = G It/i0² = ${f(tf.NT / 1000, 1)} kN; accoppiata alla flessione (il centro di taglio è allo spigolo) Ncr,TF = ${f(tf.NTF / 1000, 1)} kN; λ̄ = ${f(lT, 4)}, curva b, χ = ${f(xT, 4)}; Nb,TF,Rd = ${f(NbT, 1)} kN → ${f(N / NbT, 3)}`, `${NTC} [4.2.42]-[4.2.46], Tab. 4.2.VIII; Ncr,TF: Bernuzzi, (7.31)-(7.32), estesa ai lati disuguali con l'equazione generale (AISC Engineering Journal)`));
      const modi = [{ modo: "v", Ncr, lam, chi: cx, Nb }, { modo: "flesso-torsionale", Ncr: tf.NTF / 1000, lam: lT, chi: xT, Nb: NbT }], w = NbT < Nb * (1 - 1e-6) ? modi[1] : modi[0];
      instabilita = { ...w, modi, Nu: tf.Nu / 1000, sfruttamento: N / w.Nb };
      sfr = Math.max(sfr, N / w.Nb);
      avvisi.push("Angolare compresso: instabilità attorno all'asse debole v e flesso-torsionale; l'eccentricità del collegamento su una sola ala non è considerata.");
    }
  }
  let flessione = null, svergolamento = null, pressoInflessione = null;
  const M = Math.abs(MEd), mz = Math.abs(Mz), V = Math.abs(VEd), fd = fy / g0, taud = fd / Math.sqrt(3);
  if (Tt) avvisi.push("Torsione degli angolari non verificata: Tt non è considerato.");
  let ftau = 1;
  if (V) {
    const { tau } = tauAngolare(p, V * 1000);
    ftau = Math.sqrt(Math.max(0, 1 - (tau / taud) ** 2)); sfr = Math.max(sfr, tau / taud);
    passi.push(passo("Taglio, verifica elastica", `flusso di taglio nelle due ali per V = ${f(V, 1)} kN nel piano dell'ala h: τmax = ${f(tau, 1)} N/mm² ≤ fyk/(√3 γM0) = ${f(taud, 1)} → ${f(tau / taud, 3)}`, `${NTC} [4.2.26]`));
    avvisi.push("Taglio dell'angolare: si assume il carico nel centro di taglio (allo spigolo, sulle linee medie delle ali); se passa altrove nasce una torsione, non verificata.");
  }
  // In classe 4 anche la sola compressione dà flessione: le punte inattive spostano il baricentro e nasce N eN (Bernuzzi, pagg. 312-313).
  const Aef = NEd > 0 && cl.classe === 4 ? areaEfficaceAngolare(p, a.eps) : null, ef = Aef && Aef.ali.some((x) => x.rho < 1) ? Aef : null;
  if (M || mz || ef) {
    const w = assiPrincipali(p), rad = [p.h, p.b].map((c) => (c - p.t - p.r1) / p.t), lim = 14 * a.eps, snella = Math.max(...rad) > lim + 1e-9, ridotta = snella || !!ef;
    passi.push(passo("Classe in flessione", `ali come piattabande esterne, c/t = (h − t − r1)/t = ${f(rad[0])} e ${f(rad[1])}, limite di classe 3 in compressione uniforme 14ε = ${f(lim)}${snella ? " → classe 4" : ""}`, `${NTC} Tab. 4.2.IV, 4.2.V`));
    // Componenti sugli assi principali: My = ∫σ z, Mz = ∫σ y. Il segno relativo di My e Mz non è noto: si prende il caso peggiore.
    // Nella classe 4 conta anche il verso del momento (quale lembo è compresso): si provano tutti i versi.
    // Presso-flessione di classe 4: Aeff dalla sola compressione, Weff dalla sola flessione, e il momento N eN per lo spostamento del baricentro.
    const W = snella ? "Weff," : "Wel,";
    let ecc = { My: 0, Mz: 0 }, Wu = w.Wu, Wv = w.Wv, efficace = null;
    if (ef) {
      const q = angolareRidotto(p, [ef.ali[0].rho * p.h, p.h], [ef.ali[1].rho * p.b, p.b]);
      ecc = { My: N * (w.ez - q.ez) / 1000, Mz: N * (w.ey - q.ey) / 1000 };
      passi.push(passo("Spostamento del baricentro", `togliendo le punte inattive in compressione il baricentro si sposta di ${f(w.ez - q.ez, 2)} mm lungo l'ala h e ${f(w.ey - q.ey, 2)} mm lungo l'ala b; N eN = ${f(ecc.My, 3)} e ${f(ecc.Mz, 3)} kNm${M || mz ? ", sommati a My e Mz" : ": l'angolare solo compresso è anche inflesso"}`, "Bernuzzi, pagg. 312-313"));
    }
    if (snella) { Wu = moduloEfficaceAngolare(p, a.eps, "u"); Wv = moduloEfficaceAngolare(p, a.eps, "v"); }
    const versi = ridotta ? [[1, 1], [1, -1], [-1, 1], [-1, -1]] : [[1, 1], [1, -1]];
    const comp = versi.map(([g, k]) => { const My = g * M + ecc.My, Mzz = k * mz + ecc.Mz; return { My, Mz: Mzz, Mu: Mzz * w.dv[0] + My * w.dv[1], Mv: Mzz * w.du[0] + My * w.du[1] }; });
    const lorda = (c) => Math.max(...w.vertici.map((q) => Math.abs(c.Mu * q.v / w.Iu + c.Mv * q.u / w.Iv))) * 1e6;
    let sm = 0;
    for (const c of comp) { const e = snella ? efficaceFlessa(p, a.eps, c.My * 1e6, c.Mz * 1e6) : null, x = e ? e.sigma : lorda(c); if (x > sm) { sm = x; efficace = e; } }
    const sn = N * 1000 / (ef ? ef.Aeff : p.A), fr = ftau * fd, u = fr > 0 ? (sn + sm) / fr : Infinity;
    const Mu = Math.max(...comp.map((x) => Math.abs(x.Mu))), Mv = Math.max(...comp.map((x) => Math.abs(x.Mv)));
    flessione = { Mu, Mv, sigma: sn + sm, sigmaM: sm, sfruttamento: u, proprieta: w, classe: snella ? 4 : 3, efficace, Wu, Wv, ecc };
    sfr = Math.max(sfr, u);
    passi.push(
      passo("Assi principali", `Iu = ${f(w.Iu / 1e4, 1)}·10⁴, Iv = ${f(w.Iv / 1e4, 1)}·10⁴ mm⁴, tan α = ${f(w.tana, 3)}: il momento${M || mz ? " nel piano dell'ala" : " N eN"} si scompone in Mu = ${f(Mu, 3)} kNm e Mv = ${f(Mv, 3)} kNm`, "geometria, raccordi compresi"),
      ...(efficace ? [passo("Sezione efficace in flessione (classe 4)", [["h", efficace.ah, efficace.persaH], ["b", efficace.ab, efficace.persaB]].filter((x) => x[1]).map(([n, x, l]) => x.k === null ? `ala ${n}: tutta tesa` : `ala ${n}: compressione massima ${x.punta ? "alla punta" : "alla radice"}, ψ = ${f(x.psi, 3)}, kσ = ${f(x.k, 3)}, λp = (c/t)/(28,4 ε √kσ) = ${f(x.lp, 3)} → ρ = ${f(x.rho, 3)}, ${f(l, 1)} mm inattivi`).join("; ") + `; Aeff = ${f(efficace.A, 0)} mm², Iy,eff = ${f(efficace.Iy / 1e4, 1)}·10⁴, Iz,eff = ${f(efficace.Iz / 1e4, 1)}·10⁴ mm⁴; Weff,u = ${f(Wu / 1e3, 1)}·10³ (lordo ${f(w.Wu / 1e3, 1)}), Weff,v = ${f(Wv / 1e3, 1)}·10³ mm³ (lordo ${f(w.Wv / 1e3, 1)})`, `${NTC} §4.2.3.1, [4.2.14]; Bernuzzi, (12.21), (12.24), Tab. 12.4b`)] : []),
      passo("Flessione, verifica elastica", `σ = ${N ? (ef ? "N/Aeff + " : "N/A + ") : ""}${snella ? "tensione da My e Mz nella sezione efficace" : "Mu v/Iu + Mv u/Iv"}, nel vertice più sollecitato = ${f(sn + sm, 1)} N/mm² rispetto a ${ftau < 1 ? "fyk/γM0 √(1 − (τ/τRd)²) = " : "fyk/γM0 = "}${f(fr, 1)} N/mm² → ${f(u, 3)}`, `${NTC} §4.2.3.2, [4.2.4]`));
    if (M || mz) avvisi.push("Flessione dell'angolare: libero di spostarsi di lato (flessione deviata sugli assi principali). Se un impalcato lo trattiene, le tensioni sono minori.");
    if (Llt > 0) {
      const k = criticoFlessioneAngolare(p, Llt * 1000), lam = Math.sqrt(Wu * fy / k.Mcr), cc = chi(lam, ALFA_CURVE.d), x = lam <= 0.2 ? 1 : cc.chi, Mb = x * Wu * fy / g1 / 1e6, Mvr = Wv * fy / g1 / 1e6;
      svergolamento = { Mcr: k.Mcr / 1e6, zj: k.zj, lam, chi: x, Mb, sfruttamento: Mu / Mb + Mv / Mvr };
      sfr = Math.max(sfr, svergolamento.sfruttamento);
      passi.push(
        passo("Momento critico attorno a u", `Mcr = Ncr,v [√(zj² + G It/Ncr,v) − |zj|] = ${f(k.Mcr / 1e6, 1)} kNm (L = ${f(Llt)} m, Iw = 0, |zj| = ${f(k.zj, 1)} mm col segno sfavorevole)`, "Bernuzzi, (8.12)-(8.13) con C1 = C3 = 1, zg = 0"),
        passo("Svergolamento", `λLT = √(${W}u fyk/Mcr) = ${f(lam, 3)}; curva d → χLT = ${f(x, 4)}; Mu/(χLT ${W}u fyk/γM1) + Mv/(${W}v fyk/γM1) = ${f(Mu / Mb, 3)} + ${f(Mv / Mvr, 3)} = ${f(svergolamento.sfruttamento, 3)}`, `${NTC} [4.2.48]-[4.2.51], Tab. 4.2.IX(b)`));
    } else if (M || mz) avvisi.push("Svergolamento dell'angolare non verificato: scrivi in L0 la distanza fra i ritegni.");
    if (instabilita) {
      const au = 1 - N / instabilita.Nu, av = 1 - N / instabilita.modi[0].Ncr;
      if (au <= 0 || av <= 0) throw new Error(`NEd = ${f(N, 1)} kN supera il carico critico dell'angolare.`);
      const t1 = N / instabilita.Nb, t2 = Mu * 1e6 / ((svergolamento?.chi ?? 1) * Wu * au * fy / g1), t3 = Mv * 1e6 / (Wv * av * fy / g1);
      pressoInflessione = { t1, t2, t3, sfruttamento: t1 + t2 + t3 };
      sfr = Math.max(sfr, t1 + t2 + t3);
      passi.push(passo("Verifica di stabilità a presso-flessione", `NEd/Nb,Rd + Mu/(χLT ${W}u (1 − NEd/Ncr,u) fyk/γM1) + Mv/(${W}v (1 − NEd/Ncr,v) fyk/γM1) = ${f(t1, 3)} + ${f(t2, 3)} + ${f(t3, 3)} = ${f(t1 + t2 + t3, 3)} (sugli assi principali, Meq = Mmax)`, "Bernuzzi, (9.41); NTC 2018 §4.2.4.1.3.3"));
    }
  }
  return { nome: p.nome, profilo: p, sezione: { classe: cl.classe, sfruttamento: sfr, passi }, instabilita, trazione, flessione, svergolamento, pressoInflessione, sfruttamento: sfr, passi, avvisi };
}
