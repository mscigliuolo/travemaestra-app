// deno run strumenti/prova_legno.ts — conti a mano scritti nei commenti.
import { kdef, kmod, progetto, travelegno } from "../app/legno.js";
const ok = (v: unknown, m: string) => { if (!v) throw new Error(m); };
const circa = (a: number, b: number, t: number) => Math.abs(a - b) <= t;
ok(kmod(1, "media") === 0.8 && kmod(3, "permanente") === 0.5 && kmod(2, "istantanea") === 1.1 && kdef(2) === 0.8, "tabelle");
ok(circa(progetto(24, 0.8, 1.5), 12.8, 1e-12), "fm,d C24");                      // 0,8 · 24 / 1,5
let e = ""; try { kmod(3, "media", "xlam"); } catch (x) { e = (x as Error).message; } ok(e.includes("X-LAM"), "X-LAM classe 3");
// C24, 100×200 mm, L = 4 m, gk = 1, qk = 2 kN/m, servizio 1, media durata
// qd = 1,3 + 3 = 4,3; Md = 4,3·16/8 = 8,6 kNm; W = 100·200²/6 = 666 667 mm³; σ = 12,9 N/mm²; fm,d = 12,8 → 1,0078
// J = 66 666 667 mm⁴; EJ = 11 000 · J = 733,33 kNm²; wQ = 5·2·256/(384·733,33)·1000 = 9,091 mm; wG = 4,545 mm
// wfin = 4,545·1,6 + 9,091·(1 + 0,3·0,6) = 7,273 + 10,727 = 18,000 mm
const t = travelegno({ classe: "C24", b: 100, h: 200, L: 4, gk: 1, qk: 2 });
ok(circa(t.Md, 8.6, 1e-9) && circa(t.sm, 12.9, 1e-9) && circa(t.flessione, 1.0078, 1e-4), "flessione " + t.flessione);
ok(circa(t.wQ, 9.091, 1e-3) && circa(t.wFin, 18.0, 1e-3) && circa(t.limiteQ, 13.333, 1e-3) && t.limiteFin === 20, "frecce " + t.wFin);
ok(circa(t.tau, 1.5 * 8.6 * 1e3 / 20000, 1e-9), "taglio");
console.log("legno: tutto a posto");
