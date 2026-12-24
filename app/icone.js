// Icone di TraveMaestra: disegni originali a tratto, 24 × 24, nel colore del testo.
const P = {
  nuovo: "M6 3h8l4 4v14H6z M14 3v4h4 M12 11v6 M9 14h6",
  apri: "M3 7h6l2 2h10v10H3z",
  salva: "M5 4h11l3 3v13H5z M8 4v5h7V4 M8 20v-6h8v6",
  esempio: "M4 20V9l8-5 8 5v11 M9 20v-6h6v6 M4 20h16",
  esporta: "M12 3v12 M7 8l5-5 5 5 M4 15v5h16v-5",
  preferenze: "M5 4v16 M12 4v16 M19 4v16 M3 8h4 M10 15h4 M17 10h4",
  casi: "M4 8l8-4 8 4-8 4z M4 12l8 4 8-4 M4 16l8 4 8-4",
  filo: "M12 2v20 M2 12h20 M12 8a4 4 0 1 0 0.01 0",
  griglia: "M4 4h16v16H4z M4 10h16 M4 15h16 M10 4v16 M15 4v16",
  piano: "M3 9l9-4 9 4-9 4z M3 15l9 4 9-4",
  pilastro: "M9 3h6v18H9z M6 21h12 M6 3h12",
  trave: "M2 9h20 M2 15h20 M5 9v6 M19 9v6 M2 9v6 M22 9v6",
  solaio: "M3 15l5-6h13l-5 6z M7 15l5-6 M11 15l5-6",
  "crea-modello": "M5 18l7-12 7 12z M5 18h14 M12 6v12 M5 18a1.5 1.5 0 1 0 .01 0 M19 18a1.5 1.5 0 1 0 .01 0 M12 6a1.5 1.5 0 1 0 .01 0",
  calcola: "M4 4h16v16H4z M10 8l6 4-6 4z",
  pianta: "M4 4h16v16H4z M4 12h9 M13 4v16",
  vista3d: "M12 3l8 4.5v9L12 21l-8-4.5v-9z M12 12l8-4.5 M12 12v9 M12 12L4 7.5",
  affianca: "M3 5h18v14H3z M12 5v14",
  "copia-piani": "M5 14h10v6H5z M9 4h10v6H9z M12 14v-2 M10 12l2-2 2 2",
  cancella: "M6 6l12 12 M18 6L6 18",
  annulla: "M9 7L4 12l5 5 M4 12h11a5 5 0 0 1 0 10h-3",
  ripeti: "M15 7l5 5-5 5 M20 12H9a5 5 0 0 0 0 10h3",
  seleziona: "M5 3l13 8-6 1.5L9 19z",
  aree: "M4 4h16v16H4z M4 12l8-8 M4 20L20 4 M12 20l8-8",
  telai: "M4 21V5h16v16 M4 12h16 M12 5v16",
  verifica: "M4 12l5 5L20 6",
  materiali: "M4 4h7v7H4z M13 4h7v7h-7z M4 13h7v7H4z M13 13h7v7h-7z",
  legno: "M4 6h16v12H4z M4 10c4-2 8 2 16 0 M4 14c5 2 9-2 16 0",
  sezioni: "M6 4h12 M6 20h12 M12 4v16 M6 4v2 M18 4v2 M6 18v2 M18 18v2",
  relazione: "M6 3h8l4 4v14H6z M9 11h6 M9 14h6 M9 17h4",
  ferri: "M4 8h16 M4 12h16 M4 16h16 M6 6v12 M18 6v12",
  studio: "M3 6c3-2 6-2 9 0v13c-3-2-6-2-9 0z M12 6c3-2 6-2 9 0v13c-3-2-6-2-9 0z",
  aiuto: "M12 21a9 9 0 1 0 0-18 9 9 0 0 0 0 18z M9.5 9a2.5 2.5 0 1 1 3.5 2.3c-.7.4-1 1-1 1.7v.5 M12 17v.5",
  libreria: "M4 4h4v16H4z M10 4h4v16h-4z M16 5l3-1 3 15-3 1z",
  interroga: "M10 17a7 7 0 1 0 0-14 7 7 0 0 0 0 14z M15 15l6 6",
  grafici: "M4 20V4 M4 20h16 M7 16l4-5 3 3 5-7",
  note: "M5 4h14v12l-4 4H5z M15 20v-4h4",
};
const NS = "http://www.w3.org/2000/svg";
/** Elemento svg dell'icona; un nome sconosciuto dà un quadratino vuoto. */
export function icona(nome, misura = 24) {
  const s = document.createElementNS(NS, "svg");
  s.setAttribute("viewBox", "0 0 24 24"); s.setAttribute("width", misura); s.setAttribute("height", misura); s.setAttribute("aria-hidden", "true");
  s.classList.add("icona");
  const p = document.createElementNS(NS, "path");
  p.setAttribute("d", P[nome] ?? "M6 6h12v12H6z");
  s.append(p);
  return s;
}
export const NOMI_ICONE = Object.keys(P);
