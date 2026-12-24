// deno run strumenti/prova_grafici.ts
import { divisioni, estremi, serieAsta, serieConfronto, serieFila } from "../app/grafici.js";
const ok = (v: unknown, m: string) => { if (!v) throw new Error(m); };
// asta finta: trave appoggiata di 4 m, q = 10: M(x) = 20x − 5x²
const asta = (nome: string, L: number) => ({ nome, L, punti: [0, 1, 2, 3, 4].map((x) => [x * L / 4, 0, 20 - 10 * x * L / 4, 20 * x * L / 4 - 5 * (x * L / 4) ** 2, 0, -0.001 * x * (4 - x)]) });
const a = asta("A1", 4), b = asta("A2", 4);
const s = serieAsta(a, "M");
ok(s.length === 5 && s[2].y === 20, "momento in mezzeria");
ok(serieAsta(a, "dz")[2].y === -4, "spostamento in mm");
const e = estremi(s); ok(e.max.y === 20 && e.max.x === 2, "massimo e posizione");
const f = serieFila([a, b], "M");
ok(f.punti.length === 10 && f.punti[8].x === 7 && f.confini.join() === "0,4,8" && f.punti[8].asta === "A2", "fila di aste");
const c = serieConfronto([a, b], "V"); ok(c[0].max === 20 && c[0].min === -20, "confronto");
let d = divisioni(-63.6, 34.7); ok(d.passo === 20 && d.valori[0] === -60 && d.valori.at(-1) === 20, "divisioni tonde: " + JSON.stringify(d));
d = divisioni(0, 0); ok(d.valori.includes(0), "asse con un solo valore");
let errore = ""; try { serieAsta({ nome: "x" }, "M"); } catch (x) { errore = (x as Error).message; } ok(errore.includes("calcola prima"), "asta senza risultati");
console.log("grafici: tutto a posto");
