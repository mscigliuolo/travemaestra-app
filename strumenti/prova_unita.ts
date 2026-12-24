// deno run strumenti/prova_unita.ts
import { converti, passaggi, scrivi } from "../app/unita.js";
const casi: [string, number, string, string, number][] = [
  ["Momento d'inerzia (I)", 5790, "cm⁴", "m⁴", 5.79e-5], ["Momento d'inerzia (I)", 1, "cm⁴", "mm⁴", 1e4], ["Area", 1, "m²", "cm²", 1e4],
  ["Tensione e pressione", 235, "MPa (N/mm²)", "kN/cm²", 23.5], ["Tensione e pressione", 1, "MPa (N/mm²)", "kgf/cm²", 10.1972], ["Tensione e pressione", 1, "MPa (N/mm²)", "kPa (kN/m²)", 1000],
  ["Forza", 1, "kN", "kgf", 101.972], ["Momento di una forza", 1, "kN·m", "N·mm", 1e6], ["Carico su una trave", 1, "kN/m", "N/mm", 1], ["Angolo", 180, "gradi °", "rad", Math.PI],
];
for (const [g, v, da, a, atteso] of casi) if (Math.abs(converti(g, v, da, a) / atteso - 1) > 1e-5) throw new Error(`${g}: ${converti(g, v, da, a)} invece di ${atteso}`);
for (const [v, t] of [[0.001, "0,001"], [1e6, "1000000"], [5.79e-8, "5,79 × 10⁻⁸"], [1e12, "1 × 10¹²"]] as const) if (scrivi(v) !== t) throw new Error(scrivi(v));
console.log(passaggi("Momento d'inerzia (I)", 5790, "cm⁴", "mm⁴").join("\n")); console.log("unità: tutto a posto");
