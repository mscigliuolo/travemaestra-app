// Scheda di verifica: raccoglie in un documento solo i risultati già calcolati, con formula, numeri, articolo e pagina.
// Non calcola niente: riceve i dati e scrive l'HTML. Si prova con strumenti/prova_scheda.ts.
import { testoPagine } from "./pagine.js";

const esc = (s) => String(s ?? "").replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[c]);
const perc = (u) => Number.isFinite(u) ? `${new Intl.NumberFormat("it-IT", { maximumFractionDigits: 1 }).format(100 * u)} %` : "oltre ogni limite";
export const soddisfatta = (u) => u <= 1; // NaN e infinito non passano
const classe = (u) => !soddisfatta(u) ? "sfr-ko" : u > 0.8 ? "sfr-medio" : "sfr-ok";
const esito = (u) => `<span class="${classe(u)}">${soddisfatta(u) ? "verificato" : "NON verificato"}</span>`;

/** Giudizio sull'insieme: le voci non verificabili contano come lavoro da fare, mai come verifiche riuscite. */
export function riepilogo(voci) {
  const fatte = voci.filter((v) => !v.errore), senza = voci.filter((v) => v.errore), ko = fatte.filter((v) => !soddisfatta(v.sfruttamento));
  const peggiore = fatte.reduce((a, v) => (!a || !(v.sfruttamento <= a.sfruttamento) ? v : a), null);
  const testo = !fatte.length ? "Nessuna verifica eseguita."
    : ko.length ? `${ko.length === 1 ? "Una verifica non è soddisfatta" : `${ko.length} verifiche non sono soddisfatte`}: ${ko.map((v) => v.nome).join(", ")}.`
    : `Le ${fatte.length} verifiche eseguite sono soddisfatte.`;
  return { fatte: fatte.length, ko: ko.map((v) => v.nome), senza: senza.map((v) => v.nome), peggiore, stato: ko.length ? "ko" : senza.length || !fatte.length ? "incompleta" : "ok",
    testo: testo + (senza.length ? ` ${senza.length === 1 ? "Una voce resta" : `${senza.length} voci restano`} senza verifica: ${senza.map((v) => v.nome).join(", ")}.` : "") };
}

/** Tabella dei passi: cosa, formula con i numeri, articolo, pagina. */
export function tabellaPassi(titolo, passi) {
  return `<table class="scheda-passi"><caption>${esc(titolo)}</caption><thead><tr><th>Passo</th><th>Formula e numeri</th><th>Articolo o fonte</th><th>Pagina</th></tr></thead><tbody>${passi.map((q) =>
    `<tr><td>${esc(q.cosa)}</td><td>${esc(q.formula)}</td><td>${esc(q.fonte) || "—"}</td><td>${esc(testoPagine(q.fonte)) || "—"}</td></tr>`).join("")}</tbody></table>`;
}

const avvisi = (a) => a?.length ? `<ul class="avvisi">${a.map((x) => `<li>${esc(x)}</li>`).join("")}</ul>` : "";

/**
 * d: { titolo, data, dati: [[nome, valore]], avvisi: [testo], voci: [{ nome, gruppo, sezione, riassunto, sfruttamento, fonte, dettaglio, gruppi: [[titolo, passi]], avvisi, figura, errore }],
 *      allegati: [{ titolo, testo, gruppi, avvisi }], limiti: [testo] }
 * figura è HTML scritto dal programma (disegni SVG); tutto il resto è testo e viene protetto.
 */
export function schedaHtml(d) {
  const r = riepilogo(d.voci), gruppi = [...new Set(d.voci.map((v) => v.gruppo))];
  const righe = d.voci.map((v) => `<tr><td>${esc(v.nome)}</td><td>${esc(v.gruppo)}</td><td>${esc(v.sezione)}</td><td>${v.errore ? esc(v.errore) : esc(v.riassunto)}</td>${v.errore ? `<td>—</td><td class="sfr-medio">da verificare</td>` : `<td>${perc(v.sfruttamento)}</td><td>${esito(v.sfruttamento)}</td>`}</tr>`).join("");
  const voce = (v) => `<details class="scheda-voce"><summary>${esc(v.nome)}${v.sezione ? ` · ${esc(v.sezione)}` : ""} · ${perc(v.sfruttamento)} · ${esito(v.sfruttamento)}</summary>${v.fonte ? `<p>Sollecitazioni: ${esc(v.fonte)}.</p>` : ""}${v.dettaglio ? `<p>${esc(v.dettaglio)}</p>` : ""}${v.gruppi.map(([t, p]) => tabellaPassi(t, p)).join("")}${v.figura ?? ""}${avvisi(v.avvisi)}</details>`;
  return `<h2>Scheda di verifica</h2><p class="scheda-titolo">${esc(d.titolo)} · ${esc(d.data)}</p>
<table class="scheda-dati"><tbody>${d.dati.map(([k, v]) => `<tr><th>${esc(k)}</th><td>${esc(v)}</td></tr>`).join("")}</tbody></table>
${avvisi(d.avvisi)}<p class="scheda-esito ${r.stato === "ok" ? "sfr-ok" : r.stato === "ko" ? "sfr-ko" : "sfr-medio"}">${esc(r.testo)}${r.peggiore ? ` Sfruttamento massimo: ${perc(r.peggiore.sfruttamento)} (${esc(r.peggiore.nome)}).` : ""}</p>
${d.voci.length ? `<table class="scheda-riepilogo"><caption>Riepilogo</caption><thead><tr><th>Voce</th><th>Tipo</th><th>Sezione</th><th>Risultato</th><th>Sfruttamento</th><th>Esito</th></tr></thead><tbody>${righe}</tbody></table>` : ""}
${gruppi.map((g) => { const v = d.voci.filter((x) => x.gruppo === g && !x.errore); return v.length ? `<h3>${esc(g)}</h3>${v.map(voce).join("")}` : ""; }).join("")}
${d.allegati?.length ? `<h3>Azioni e combinazioni</h3>${d.allegati.map((a) => `<details class="scheda-voce"><summary>${esc(a.titolo)}</summary>${a.testo ? `<p>${esc(a.testo)}</p>` : ""}${a.gruppi.map(([t, p]) => tabellaPassi(t, p)).join("")}${avvisi(a.avvisi)}</details>`).join("")}` : ""}
<h3>Che cosa non c'è in questa scheda</h3><ul>${d.limiti.map((x) => `<li>${esc(x)}</li>`).join("")}</ul>
<p class="nota">G.U.: pagina del Supplemento ordinario n. 8 alla Gazzetta Ufficiale n. 42 del 20/02/2018 (NTC 2018). Manuali: C. Bernuzzi, «Progetto e verifica delle strutture in acciaio», 2ª ed.; E. Cosenza, G. Manfredi, M. Pecce, «Strutture in cemento armato. Basi della progettazione». «Vedi» indica dove il manuale tratta l'argomento, non la fonte della formula; il libro sul cemento armato segue le NTC 2008. Il trattino indica un passo senza articolo o una fonte di cui la pagina non è registrata.</p>
<p class="nota">Strumento didattico in costruzione: non usare i risultati per strutture reali.</p>`;
}
