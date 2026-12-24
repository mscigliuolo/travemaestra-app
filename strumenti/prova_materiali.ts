// deno run strumenti/prova_materiali.ts — confronto con i valori della Tab. 3.1 dell'EN 1992-1-1 (arrotondati) e conti a mano.
import { acciaio, ACCIAI, areaBarra, calcestruzzo, CLASSI_CLS } from "../app/materiali.js";
const ok = (v: unknown, m: string) => { if (!v) throw new Error(m); };
const circa = (a: number, b: number, t: number) => Math.abs(a - b) <= t;
let c = calcestruzzo("C25/30");
ok(c.fcm === 33 && circa(c.fctm, 2.565, 0.001) && circa(c.Ecm, 31476, 2) && circa(c.fcd, 14.167, 0.001), "C25/30: " + JSON.stringify([c.fctm, c.Ecm, c.fcd]));
ok(circa(c.fctk, 1.795, 0.001) && c.ecu === 3.5 && c.ec2 === 2, "C25/30 fctk e deformazioni");
c = calcestruzzo("C60/75");   // EN 1992-1-1 Tab. 3.1: fctm 4,4; εcu2 2,9‰; εc2 2,3‰
ok(circa(c.fctm, 4.355, 0.001) && circa(c.ecu, 2.88, 0.01) && circa(c.ec2, 2.29, 0.01), "C60/75: " + JSON.stringify([c.fctm, c.ecu, c.ec2]));
c = calcestruzzo("C90/105"); ok(circa(c.ecu, 2.6, 1e-9) && c.avvisi.length === 2, "C90/105");
ok(CLASSI_CLS.length === 17 && CLASSI_CLS.every((k) => calcestruzzo(k).fcd > 0), "tutte le classi");
const b = acciaio("B450C"); ok(circa(b.fyd, 391.3, 0.1) && circa(b.eyd, 1.957, 0.001) && circa(b.eud, 67.5, 1e-9), "B450C");
ok(ACCIAI.filter((a) => a.verificato).every((a) => a.norma === "NTC 2018"), "solo i valori NTC sono verificati");
ok(circa(areaBarra(16), 201.06, 0.01), "area Ø16");
let e = ""; try { calcestruzzo("25"); } catch (x) { e = (x as Error).message; } ok(e.includes("C25/30"), "classe sbagliata");
console.log("materiali: tutto a posto");
