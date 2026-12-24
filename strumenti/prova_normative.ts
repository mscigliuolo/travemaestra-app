// deno run strumenti/prova_normative.ts
import { confrontaCombinazioni, norma, NORME, resistenzeProgetto } from "../app/normative.js";
const ok = (v: unknown, m: string) => { if (!v) throw new Error(m); };
const circa = (a: number, b: number) => Math.abs(a - b) < 1e-9;
// NTC 2018: fcd = 0,85 · 25 / 1,5 = 14,1667; fyd = 450 / 1,15 = 391,30
let r = resistenzeProgetto("NTC 2018", 25, 450); ok(circa(r.fcd, 0.85 * 25 / 1.5) && circa(r.fyd, 450 / 1.15) && r.verificata, "NTC");
r = resistenzeProgetto("EN 1990 / EN 1992 (valori raccomandati)", 25, 500); ok(circa(r.fcd, 25 / 1.5) && !r.verificata, "EC");
r = resistenzeProgetto("CSA A23.3 / NBC Canada", 30, 400); ok(circa(r.fcd, 0.65 * 0.85 * 30) && circa(r.fyd, 340), "CSA");
const c = confrontaCombinazioni(10, 5); ok(c.length === NORME.length && circa(c[0].qd, 20.5) && circa(c.find((x) => x.paese === "Stati Uniti").qd, 20), "confronto");
ok(NORME.filter((n) => n.verificata).length === 1 && norma("sconosciuta").id === "NTC 2018", "solo le NTC verificate; norma di riserva");
ok(NORME.every((n) => n.fonte.startsWith("https://") && n.rifComb && n.combinazione.G > 0), "ogni norma ha fonte e riferimento");
console.log("normative: tutto a posto");
