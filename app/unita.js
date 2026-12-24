// Ogni unità è definita dal suo valore nell'unità di base del Sistema Internazionale.
const g = 9.80665;   // N per 1 kgf, valore esatto per definizione
const potenze = (p, s) => ({ ["mm" + s]: 10 ** (-3 * p), ["cm" + s]: 10 ** (-2 * p), ["m" + s]: 1 });
export const grandezze = {
  "Lunghezza": { base: "m", potenza: 1, unita: potenze(1, "") },
  "Area": { base: "m²", potenza: 2, unita: potenze(2, "²") },
  "Modulo di resistenza (W)": { base: "m³", potenza: 3, unita: potenze(3, "³") },
  "Momento d'inerzia (I)": { base: "m⁴", potenza: 4, unita: potenze(4, "⁴") },
  "Forza": { base: "N", unita: { "N": 1, "kN": 1e3, "MN": 1e6, "kgf": g, "tf (tonnellata-forza)": 1e3 * g } },
  "Momento di una forza": { base: "N·m", unita: { "N·mm": 1e-3, "N·m": 1, "kN·cm": 10, "kN·m": 1e3, "kgf·m": g, "kgf·cm": g / 100 } },
  "Tensione e pressione": { base: "Pa", unita: { "Pa (N/m²)": 1, "kPa (kN/m²)": 1e3, "MPa (N/mm²)": 1e6, "GPa": 1e9, "kN/cm²": 1e7, "kgf/cm²": g * 1e4, "kgf/m²": g, "bar": 1e5 } },
  "Carico su una trave": { base: "N/m", unita: { "N/m": 1, "kN/m": 1e3, "N/mm": 1e3, "kgf/m": g } },
  "Peso per volume": { base: "N/m³", unita: { "N/m³": 1, "kN/m³": 1e3, "kgf/m³": g } },
  "Angolo": { base: "rad", unita: { "rad": 1, "mrad": 1e-3, "gradi °": Math.PI / 180 } },
};
export const converti = (grandezza, valore, da, a) => valore * grandezze[grandezza].unita[da] / grandezze[grandezza].unita[a];

export function scrivi(v) {
  if (v === 0) return "0";
  const e = Math.floor(Math.log10(Math.abs(v)) + 1e-12);
  if (e >= 9 || e < -5) return `${(v / 10 ** e).toLocaleString("it-IT", { maximumSignificantDigits: 6 })} × 10${[...String(e)].map((c) => "⁰¹²³⁴⁵⁶⁷⁸⁹"[c] ?? "⁻").join("")}`;
  return v.toLocaleString("it-IT", { maximumSignificantDigits: 7, useGrouping: false });
}
/** Spiegazione della conversione, passo per passo. */
export function passaggi(nome, valore, da, a) {
  const { base, unita, potenza } = grandezze[nome], f = unita[da] / unita[a], righe = [];
  if (da === a) return ["Le due unità coincidono."];
  if (potenza > 1) {
    const su = ["", "", "²", "³", "⁴"][potenza], lin = (u) => u.replace(su, "");
    const r = unita[da] ** (1 / potenza) / unita[a] ** (1 / potenza);
    righe.push(`Parti dalla lunghezza: 1 ${lin(da)} = ${scrivi(r)} ${lin(a)}.`);
    righe.push(`Eleva tutto alla ${potenza}: 1 ${da} = (${scrivi(r)})${su} ${a} = ${scrivi(f)} ${a}.`);
  } else {
    if (unita[da] !== 1) righe.push(`1 ${da} = ${scrivi(unita[da])} ${base}.`);
    if (unita[a] !== 1) righe.push(`1 ${a} = ${scrivi(unita[a])} ${base}.`);
    righe.push(`Quindi 1 ${da} = ${scrivi(unita[da])} / ${scrivi(unita[a])} = ${scrivi(f)} ${a}.`);
  }
  righe.push(`Moltiplica: ${scrivi(valore)} × ${scrivi(f)} = ${scrivi(valore * f)} ${a}.`);
  return righe;
}
