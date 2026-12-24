// Archivio delle norme di calcolo nel mondo. Ogni norma dà la combinazione allo stato limite ultimo per permanenti (G)
// e variabili (Q) e i coefficienti dei materiali. «verificata: true» solo se ogni numero è stato ricontrollato sul testo
// ufficiale, con il paragrafo accanto; gli altri valori sono quelli raccomandati più noti e restano da verificare.

export const NORME = [
  {
    id: "NTC 2018", paese: "Italia", famiglia: "NTC", verificata: true,
    combinazione: { G: 1.3, Q: 1.5 }, formula: "1,3 G₁ + 1,5 G₂ + 1,5 Q (qui G unico con 1,3)", rifComb: "NTC 2018 [2.5.1], Tab. 2.6.I",
    cls: { gc: 1.5, acc: 0.85, rif: "§4.1.2.1.1.1" }, armatura: { gs: 1.15, rif: "§4.1.2.1.1.3" },
    fonte: "https://www.gazzettaufficiale.it/eli/id/2018/2/20/18A00716/sg",
  },
  {
    id: "EN 1990 / EN 1992 (valori raccomandati)", paese: "Europa", famiglia: "Eurocodici", verificata: false,
    combinazione: { G: 1.35, Q: 1.5 }, formula: "1,35 G + 1,5 Q", rifComb: "EN 1990 eq. (6.10), Tab. A1.2(B)",
    cls: { gc: 1.5, acc: 1.0, rif: "EN 1992-1-1 §2.4.2.4 e §3.1.6 (αcc raccomandato 1,0)" }, armatura: { gs: 1.15, rif: "EN 1992-1-1 Tab. 2.1N" },
    fonte: "https://eurocodes.jrc.ec.europa.eu/",
  },
  {
    id: "EN con appendice nazionale UK", paese: "Regno Unito", famiglia: "Eurocodici", verificata: false,
    combinazione: { G: 1.35, Q: 1.5 }, formula: "1,35 G + 1,5 Q (eq. 6.10)", rifComb: "BS EN 1990 NA",
    cls: { gc: 1.5, acc: 0.85, rif: "BS EN 1992-1-1 NA" }, armatura: { gs: 1.15, rif: "BS EN 1992-1-1 NA" },
    fonte: "https://www.thenbs.com/",
  },
  {
    id: "ACI 318-19 / ASCE 7-22", paese: "Stati Uniti", famiglia: "ACI", verificata: false,
    combinazione: { G: 1.2, Q: 1.6 }, formula: "1,2 D + 1,6 L", rifComb: "ASCE 7-22 §2.3.1",
    cls: { phi: 0.9, acc: 0.85, rif: "ACI 318-19 Tab. 21.2.2 (φ = 0,90 flessione con sezione tesa); 0,85 f'c nel blocco delle tensioni §22.2.2.4.1" },
    armatura: { phi: 0.9, rif: "ACI 318-19 Tab. 21.2.2" }, metodo: "coefficienti φ sulla resistenza, non γ sui materiali",
    fonte: "https://www.concrete.org/",
  },
  {
    id: "CSA A23.3 / NBC Canada", paese: "Canada", famiglia: "CSA", verificata: false,
    combinazione: { G: 1.25, Q: 1.5 }, formula: "1,25 D + 1,5 L", rifComb: "NBC 2020 Tab. 4.1.3.2.-A",
    cls: { phi: 0.65, acc: 0.85, rif: "CSA A23.3 §8.4.2 (φc = 0,65)" }, armatura: { phi: 0.85, rif: "CSA A23.3 §8.4.3 (φs = 0,85)" },
    metodo: "coefficienti φ sui materiali", fonte: "https://www.csagroup.org/",
  },
  {
    id: "AS/NZS 1170.0 / AS 3600", paese: "Australia e Nuova Zelanda", famiglia: "AS/NZS", verificata: false,
    combinazione: { G: 1.2, Q: 1.5 }, formula: "1,2 G + 1,5 Q", rifComb: "AS/NZS 1170.0 §4.2.2",
    cls: { phi: 0.85, acc: 0.85, rif: "AS 3600 Tab. 2.2.2 (flessione)" }, armatura: { phi: 0.85, rif: "AS 3600 Tab. 2.2.2" },
    metodo: "coefficiente φ sulla resistenza", fonte: "https://www.standards.org.au/",
  },
  {
    id: "GB 50068-2018 / GB 50010", paese: "Cina", famiglia: "GB", verificata: false,
    combinazione: { G: 1.3, Q: 1.5 }, formula: "1,3 G + 1,5 Q", rifComb: "GB 50068-2018 §8.2.9",
    cls: { gc: 1.4, acc: 1.0, rif: "GB 50010 §4.1.4" }, armatura: { gs: 1.1, rif: "GB 50010 §4.2.3" },
    fonte: "https://www.mohurd.gov.cn/",
  },
  {
    id: "IS 456:2000 / IS 875", paese: "India", famiglia: "IS", verificata: false,
    combinazione: { G: 1.5, Q: 1.5 }, formula: "1,5 (DL + LL)", rifComb: "IS 456 Tab. 18",
    cls: { gc: 1.5, acc: 0.67, rif: "IS 456 §36.4.2 e §38.1 (0,67 fck/γm)" }, armatura: { gs: 1.15, rif: "IS 456 §36.4.2" },
    fonte: "https://www.bis.gov.in/",
  },
  {
    id: "AIJ / Building Standard Law", paese: "Giappone", famiglia: "AIJ", verificata: false,
    combinazione: { G: 1.0, Q: 1.0 }, formula: "tensioni ammissibili: G + Q", rifComb: "Building Standard Law Enforcement Order art. 82",
    cls: { gc: 3.0, acc: 1.0, rif: "tensione ammissibile a lungo termine ≈ Fc/3" }, armatura: { gs: 1.5, rif: "ammissibile a lungo termine ≈ F/1,5" },
    metodo: "tensioni ammissibili", fonte: "https://www.aij.or.jp/",
  },
];

export const norma = (id) => NORME.find((n) => n.id === id) ?? NORME[0];

/**
 * Resistenze di progetto per una norma. Con i coefficienti parziali: fcd = acc fck / gc, fyd = fyk / gs;
 * con i coefficienti φ: fcd = φc acc fck, fyd = φs fyk (approccio sui materiali, per confronto).
 */
export function resistenzeProgetto(idNorma, fck, fyk) {
  const n = norma(idNorma), c = n.cls, a = n.armatura;
  const fcd = c.gc ? c.acc * fck / c.gc : c.phi * c.acc * fck;
  const fyd = a.gs ? fyk / a.gs : a.phi * fyk;
  return { fcd, fyd, norma: n.id, verificata: n.verificata, nota: n.metodo ?? "coefficienti parziali sui materiali" };
}

/** Confronto fra norme di un carico di progetto qd = kG g + kQ q. */
export const confrontaCombinazioni = (g, q) => NORME.map((n) => ({ norma: n.id, paese: n.paese, qd: n.combinazione.G * g + n.combinazione.Q * q, formula: n.formula, verificata: n.verificata }));
