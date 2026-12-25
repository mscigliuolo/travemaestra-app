// Limiti di deformabilità degli elementi di impalcato, NTC 2018 §4.2.4.2.1, Tab. 4.2.XII (letta sulla pagina della Gazzetta).
// δmax = δtot − δC (monta iniziale), δtot = δ1 + δ2 [4.2.60]; limiti riferiti alla combinazione caratteristica; L = luce,
// per le mensole il doppio dello sbalzo. La norma li dà per le costruzioni di acciaio; per il c.a. il §4.1.2.2.2 chiede limiti
// «di comprovata validità»: qui si usano gli stessi valori come riferimento, e la freccia del c.a. va calcolata a parte.
const f = (v, d = 1) => Number(v).toLocaleString("it-IT", { maximumFractionDigits: d });

/** Righe della Tab. 4.2.XII: denominatori di δmax/L e δ2/L (null = nessun limite). */
export const LIMITI_FRECCE = {
  copertura: { nome: "Coperture in generale", max: 200, d2: 250 },
  coperturaPraticabile: { nome: "Coperture praticabili", max: 250, d2: 300 },
  solaio: { nome: "Solai in generale", max: 250, d2: 300 },
  fragile: { nome: "Solai o coperture con intonaco, finiture fragili o tramezzi non flessibili", max: 250, d2: 350 },
  colonne: { nome: "Solai che supportano colonne", max: 400, d2: 500 },
  aspetto: { nome: "Spostamento che può compromettere l'aspetto dell'edificio", max: 250, d2: null },
};

/**
 * Verifica delle frecce. d1, d2 in mm (abbassamenti positivi), L in m, monta in mm, mensola: L è lo sbalzo.
 * Restituisce sfruttamento e passi.
 */
export function verificaFrecce({ d1, d2, L, monta = 0, tipo = "solaio", mensola = false }) {
  const t = LIMITI_FRECCE[tipo] ?? (() => { throw new Error(`Tipo di elemento «${tipo}» sconosciuto (Tab. 4.2.XII).`); })();
  const Lc = (mensola ? 2 * L : L) * 1000, tot = d1 + d2, dmax = tot - monta;
  const limMax = Lc / t.max, lim2 = t.d2 ? Lc / t.d2 : null;
  const uso = [dmax / limMax, ...(lim2 ? [d2 / lim2] : [])];
  return {
    tot, dmax, limMax, lim2, sfruttamento: Math.max(...uso),
    passi: [
      { cosa: "Freccia totale", formula: `δtot = δ1 + δ2 = ${f(d1, 2)} + ${f(d2, 2)} = ${f(tot, 2)} mm; δmax = δtot − δC = ${f(dmax, 2)} mm`, fonte: "NTC 2018 [4.2.60]" },
      { cosa: "Limite di δmax", formula: `${t.nome}: δmax ≤ L/${t.max} = ${f(Lc, 0)}/${t.max} = ${f(limMax, 2)} mm${mensola ? " (L = doppio dello sbalzo)" : ""} → ${f(dmax, 2)} ${dmax <= limMax ? "≤" : ">"} ${f(limMax, 2)}`, fonte: "NTC 2018 Tab. 4.2.XII" },
      ...(lim2 ? [{ cosa: "Limite di δ2", formula: `δ2 ≤ L/${t.d2} = ${f(lim2, 2)} mm → ${f(d2, 2)} ${d2 <= lim2 ? "≤" : ">"} ${f(lim2, 2)}`, fonte: "NTC 2018 Tab. 4.2.XII" }] : []),
    ],
  };
}

/** Righe della Tab. 4.2.XIII (letta sulla pagina della Gazzetta): denominatori di δ/h (interpiano) e Δ/H (sommità). */
export const LIMITI_LATERALI = {
  industriale: { nome: "Edifici industriali monopiano senza carroponte", d: 150, D: null },
  monopiano: { nome: "Altri edifici monopiano", d: 300, D: null },
  multipiano: { nome: "Edifici multipiano", d: 300, D: 500 },
};
/** Spostamenti laterali, NTC 2018 §4.2.4.2.2. d relativo di piano e D in sommità in mm, h e H in m (H e D facoltativi). */
export function verificaLaterale({ d, h, D = null, H = null, tipo = "multipiano" }) {
  const t = LIMITI_LATERALI[tipo] ?? (() => { throw new Error(`Tipologia «${tipo}» sconosciuta (Tab. 4.2.XIII).`); })();
  const limd = h * 1000 / t.d, limD = t.D && D != null ? H * 1000 / t.D : null, fonte = "NTC 2018 §4.2.4.2.2, Tab. 4.2.XIII";
  return {
    limd, limD, sfruttamento: Math.max(d / limd, limD ? D / limD : 0),
    passi: [
      { cosa: "Spostamento relativo di piano", formula: `${t.nome}: δ ≤ h/${t.d} = ${f(h * 1000, 0)}/${t.d} = ${f(limd, 2)} mm → ${f(d, 2)} ${d <= limd ? "≤" : ">"} ${f(limd, 2)}`, fonte },
      ...(limD ? [{ cosa: "Spostamento in sommità", formula: `Δ ≤ H/${t.D} = ${f(H * 1000, 0)}/${t.D} = ${f(limD, 2)} mm → ${f(D, 2)} ${D <= limD ? "≤" : ">"} ${f(limD, 2)}`, fonte }] : []),
    ],
  };
}
