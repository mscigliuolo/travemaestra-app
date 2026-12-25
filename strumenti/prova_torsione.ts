// Prove della torsione con ingobbamento impedito (app/torsione_mista.js) e del suo uso per profili a I e UPN.
import { SCHEMI_TORSIONE, ripartizioneTorsione, puntiI, puntiU } from "../app/torsione_mista.js";
import { astaAcciaio, profilo, torsionaliI, torsioneUniforme, E, G } from "../app/verifiche_acciaio.js";
import { astaUPN, profiloUPN, spessoreAla } from "../app/upn_acciaio.js";
import { CATALOGO_UPN } from "../app/profili_upn.js";

const ok = (v: unknown, m: string) => { if (!v) throw new Error(m); };
const rel = (a: number, b: number, tol = 1e-3) => Math.abs(a / b - 1) <= tol;
const schemi = Object.keys(SCHEMI_TORSIONE);

// 1) Soluzioni chiuse contro differenze finite: con θ = φ' l'equazione è E Iw θ'' − G It θ = −T(x); θ = 0 dove l'ingobbamento è impedito
// (incastro, mezzeria per simmetria), θ' = 0 dove è libero. IPE 330, T0 = 1 kNm, tre luci (λT L da circa 1 a 16).
function numerica(schema: string, T0: number, L: number, It: number, Iw: number, n = 4000) {
  const ell = schema === "mensola" ? L : L / 2, h = ell / n, a = E * Iw / (h * h), g = G * It;
  const T = (x: number) => schema.endsWith("uniforme") ? T0 * (1 - x / ell) : T0;
  const fisso0 = !schema.startsWith("appoggi"), fissoL = schema !== "mensola";
  const c = new Float64Array(n + 1), d = new Float64Array(n + 1), th = new Float64Array(n + 1);
  for (let i = 0; i <= n; i++) {                                                        // −a θ(i−1) + (2a + g) θ(i) − a θ(i+1) = T, bordi con punto fittizio
    let lo = -a, di = 2 * a + g, up = -a, b = T(i * h);
    if (i === 0) { lo = 0; if (fisso0) { di = 1; up = 0; b = 0; } else up = -2 * a; }
    if (i === n) { up = 0; if (fissoL) { di = 1; lo = 0; b = 0; } else lo = -2 * a; }
    const m = di - (i ? lo * c[i - 1] : 0); c[i] = up / m; d[i] = (b - (i ? lo * d[i - 1] : 0)) / m;
  }
  th[n] = d[n]; for (let i = n - 1; i >= 0; i--) th[i] = d[i] - c[i] * th[i + 1];
  let phi = 0; for (let i = 0; i < n; i++) phi += (th[i] + th[i + 1]) / 2 * h;
  const B = (i: number) => -E * Iw * (i === 0 ? (-3 * th[0] + 4 * th[1] - th[2]) / (2 * h) : i === n ? (3 * th[n] - 4 * th[n - 1] + th[n - 2]) / (2 * h) : (th[i + 1] - th[i - 1]) / (2 * h));
  return { ell, phi, B, Tt: (i: number) => g * th[i], n };
}
const ipe = profilo("IPE 330"), tor = torsionaliI(ipe);
for (const schema of schemi) for (const L of [1000, 4000, 15000]) {
  const r = ripartizioneTorsione(schema, { T0: 1e6, L, ...tor, E, G }), q = numerica(schema, 1e6, L, tor.It, tor.Iw), s = `${schema}, L = ${L}: `;
  const Bmax = Math.max(...[0, 0.25, 0.5, 0.75, 1].map((u) => Math.abs(q.B(u * q.n))));
  for (const u of [0, 0.25, 0.5, 0.75, 1]) {
    const x = u * r.ell, i = u * q.n;
    ok(Math.abs(r.B(x) - q.B(i)) < 2e-4 * Bmax, s + `B(${u}) = ${r.B(x)} contro ${q.B(i)}`);
    ok(Math.abs(r.Tt(x) - q.Tt(i)) < 2e-4 * 1e6, s + `Tt(${u}) = ${r.Tt(x)} contro ${q.Tt(i)}`);
    ok(Math.abs(r.Tt(x) + r.Tw(x) - r.T(x)) < 1e-6, s + "Tt + Tw = T");
  }
  ok(rel(r.phiMax, q.phi, 2e-4), s + `rotazione ${r.phiMax} contro ${q.phi}`);
}
// Limiti: λT L → 0 solo ingobbamento, cioè le ali come travi inflesse: B = T0 L (mensola, (6.20b)), T0 L/2 (mezzeria), m L²/8, T0 L/4 e m L²/12
{
  const g = { T0: 1e6, L: 1000, It: 1e-3, Iw: tor.Iw, E, G }, m = 2e6 / 1000, B0 = (s: string, x: number) => Math.abs(ripartizioneTorsione(s, g).B(x));
  ok(rel(B0("mensola", 0), 1e9) && rel(B0("appoggi-centro", 500), 5e8) && rel(B0("appoggi-uniforme", 500), m * 1e6 / 8, 1e-2) && rel(B0("incastri-centro", 0), 2.5e8) && rel(B0("incastri-uniforme", 0), m * 1e6 / 12, 1e-2), "limite di solo ingobbamento");
  const lunga = ripartizioneTorsione("mensola", { ...g, L: 1e6, It: tor.It }); ok(Number.isFinite(lunga.B(0)) && rel(lunga.Tt(5e5), 1e6), "asta lunghissima: nessun numero infinito, torsione uniforme");
}

// 2) Esempi di F.M. Mazzolani (op. cit., pagg. 27-31), E = 2,1·10⁶ e G = 8·10⁵ kg/cm². Il libro legge B dai diagrammi: qui la formula, entro il 3 %.
// Unità del libro: kg, cm. Con λT dato si passa It = λT² E Iw/G.
const esempio = (schema: string, T0: number, L: number, lam: number, Iw: number) => ripartizioneTorsione(schema, { T0, L, Iw, It: lam * lam * 2.1e6 * Iw / 8e5, E: 2.1e6, G: 8e5 });
{
  // n. 1: UPN 200, L = 200, coppia 8496 kg cm in mezzeria (T0 = 4248). A mano: 4248/0,0206 × tanh 2,06 = 199 6xx; libro 204 000
  const a = esempio("appoggi-centro", 4248, 200, 0.0206, 10436); ok(rel(a.B(100), 4248 / 0.0206 * Math.tanh(2.06), 1e-9) && rel(a.B(100), 204000, 0.03), "Mazzolani 1: B = " + a.B(100));
  // n. 2: IPE 450, L = 250, T0 = 22 500; libro 2 400 000
  const b = esempio("appoggi-centro", 22500, 250, 0.0053, 794311); ok(rel(b.B(125), 2.4e6, 0.03), "Mazzolani 2: B = " + b.B(125));
  // n. 3: HE 200 B, L = 400, coppia uniforme 156 kg cm/cm (T0 = 31 200); libro 1 048 000
  const c = esempio("appoggi-uniforme", 31200, 400, 0.0108, 171381); ok(rel(c.B(200), 1.048e6, 0.03), "Mazzolani 3: B = " + c.B(200));
}
// Aree settoriali degli stessi esempi: IPE 450 ω = 206,815 cm², Sω = 1434 cm⁴; HE 200 B ω = 92,5 cm², Sω = 693,75 cm⁴
for (const [n, w, S] of [["IPE 450", 206.815, 1434], ["HE 200 B", 92.5, 693.75]] as const) { const q = puntiI(profilo(n)); ok(rel(q[0].w / 100, w, 2e-3) && rel(q[1].Sw / 1e4, S, 2e-3), n + ": " + q[0].w + " " + q[1].Sw); }
{ // UPN 200 a spessore costante con e = 2,663 cm: ω = 41,579 e 25,102 cm², Sω = 105,475, 67,033 e 33,516 cm⁴
  const q = puntiU({ ...profiloUPN("UPN 200"), e0: 26.63 });
  ok(rel(q[0].w, 4157.9) && rel(q[2].w, 2510.2) && rel(q[1].Sw, 1054750) && rel(q[2].Sw, 670330) && rel(q[3].Sw, 335160, 3e-3), "UPN 200: " + JSON.stringify(q.map((x: { w: number; Sw: number }) => [x.w, x.Sw])));
}
// UPN con la geometria vera: linea media dell'ala inclinata, spessore variabile, centro di taglio del catalogo. Iw = ∫ω² t ds torna con il catalogo
// entro l'8 % da UPN 100 in su (parete sottile, i raccordi contano poco) e fino al 20 % in meno per UPN 50-80. Il rapporto ω/Iw usato per la punta
// dell'ala (ω con ali orizzontali, (6.29a)) è sempre maggiore di quello così trovato: tensione da ingobbamento a favore di sicurezza.
for (const n of Object.keys(CATALOGO_UPN)) {
  const p = profiloUPN(n), g = spessoreAla(p), N = 4000, x0 = p.tw / 2, dx = (p.b - x0) / N, y = (x: number) => p.h / 2 - g(Math.max(p.tw, x)) / 2;
  let w = p.e0 * y(x0), Iw = 2 * p.e0 ** 2 * p.tw * y(x0) ** 3 / 3;
  for (let i = 0; i < N; i++) {                                                          // polo nel centro di taglio, x − x0 + e0 = distanza da esso
    const a = x0 + i * dx, m = a + dx / 2, d = -(y(m) * dx - (m - x0 + p.e0) * (y(a + dx) - y(a)));
    Iw += 2 * (w + d / 2) ** 2 * g(Math.max(p.tw, m)) * dx; w += d;
  }
  ok(rel(Iw, p.Iw, Number(n.slice(4)) >= 100 ? 0.08 : 0.21), `${n}: Iw ${Iw} contro ${p.Iw}`);
  ok(Math.abs(w) / Iw < puntiU(p)[0].w / p.Iw, `${n}: ω/Iw alla punta non a favore di sicurezza`);
}

// 3) Mensola a mano. IPE 330 S275, L = 2 m, Tt = 1 kNm all'estremo. It = 28,307 cm⁴, Iw = Iz (h − tf)²/4 = 788,1·10⁴ × 318,5²/4 = 199,87·10⁹ mm⁶;
// λT = √(80 769 × 283 070/(210 000 × 199,87·10⁹)) = 0,7381·10⁻³ 1/mm, λT L = 1,4761, tanh = 0,9007; B = 10⁶/λT × 0,9007 = 1,2204·10⁹ N mm²
// ω = 160 × 318,5/4 = 12 740 mm²; σw = 1,2204·10⁹ × 12 740/199,87·10⁹ = 77,8 N/mm²
{
  const r = astaAcciaio({ profilo: "IPE 330", acciaio: "S275", MEd: 20, VEd: 10, Tt: 1, schemaT: "mensola", Lt: 2 }), m = r.torsione!.mista!;
  ok(rel(m.Bmax, 1.2204e9, 2e-3) && rel(m.k, 1.4761, 2e-3), "B a mano: " + m.Bmax + " " + m.k);
  // punta dell'ala all'incastro: σ = 20·10⁶/713,1·10³ + 77,8 = 28,0 + 77,8 = 105,8, Tt = 0 → 105,8/261,9 = 0,404
  ok(m.punto === "punta dell'ala" && m.x === 0 && rel(m.sw, 77.8, 3e-3) && rel(m.sfruttamento, 0.404, 4e-3) && r.sfruttamento >= m.sfruttamento, "verifica a mano: " + JSON.stringify({ ...m, passi: 0, avvisi: 0 }));
  // la quota uniforme massima sta all'estremo libero: 1 − 1/cosh 1,4761 = 0,5656 kNm
  ok(rel(m.Ttmax, 0.5656, 3e-3) && rel(r.torsione!.tau, torsioneUniforme("IPE 330", "S275", { Tt: m.Ttmax }).tau, 1e-9), "Tt,Ed: " + m.Ttmax);
  const L = astaAcciaio({ profilo: "IPE 330", acciaio: "S275", MEd: 20, VEd: 10, Tt: 1 }); ok(!L.torsione!.mista && rel(L.torsione!.tau, 1e6 * 11.5 / tor.It), "senza schema resta la torsione uniforme");
}
// 4) UPN: rapporto delle tensioni con la formula, e il taglio ridotto della (8.34b) più piccolo di quello con la sola torsione uniforme
{
  const c = { profilo: "UPN 200", acciaio: "S275", MEd: 5, VEd: 20, Tt: 0.4 }, r = astaUPN({ ...c, schemaT: "appoggi-centro", Lt: 2 }), m = r.torsione!.mista!, p = profiloUPN("UPN 200");
  const l = Math.sqrt(G * p.It / (E * p.Iw)), B = 0.4e6 / l * Math.tanh(l * 1000);
  ok(rel(m.Bmax, B, 1e-9) && m.sfruttamento > 0.2 && r.sfruttamento >= m.sfruttamento, "UPN 200: " + m.Bmax + " " + B);
  const taud = 275 / 1.05 / Math.sqrt(3), att = r.sezione.Vc * (Math.sqrt(1 - r.torsione!.tau / 1.25 / taud) - r.torsione!.tauW / taud);
  ok(r.torsione!.tauW > 0 && rel(r.torsione!.VplT, att, 1e-9), "(8.34b)");
  ok(!astaUPN(c).torsione!.mista, "UPN senza schema");
}
let msg = ""; try { astaAcciaio({ profilo: "IPE 330", Tt: 1, schemaT: "mensola" }); } catch (e) { msg = (e as Error).message; } ok(msg.includes("luce"), "luce mancante segnalata");
console.log("torsione: tutto a posto");
