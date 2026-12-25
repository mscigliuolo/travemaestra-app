// deno run --allow-read strumenti/prova_file.ts
// Salvataggio e apertura: ciò che si salva torna identico; i file sbagliati o pericolosi si rifiutano con una spiegazione.
import { componiFile, leggiFile, nomeFile } from "../app/file.js";
import * as P from "../app/progetto.js";
import * as S from "../app/spazio_modello.js";
import { casiReali, esempi } from "../app/esempi.js";
const uguale = (a: unknown, b: unknown, m = "") => { if (JSON.stringify(a) !== JSON.stringify(b)) throw new Error(`${m}\n${JSON.stringify(a)?.slice(0, 300)}\n${JSON.stringify(b)?.slice(0, 300)}`); };
const errore = (f: () => unknown, r: RegExp) => { try { f(); } catch (e) { if (r.test((e as Error).message)) return; throw e; } throw new Error(`manca l'errore ${r}`); };
// deno-lint-ignore no-explicit-any
type Q = any;
const copia = (v: Q): Q => JSON.parse(JSON.stringify(v));

// andata e ritorno
for (const [n, t] of [...Object.entries(esempi), ...Object.entries(casiReali).map(([n, c]) => [n, (c as Q).testo])]) uguale(leggiFile(componiFile("calcolo", { script: t }), "calcolo"), { script: t }, n as string);
const edifici = ["ca", "acciaio", "legno", "misto"].map((materiale) => P.edificioTipo(P.nuovoProgetto({ titolo: `Casa «${materiale}» <prova> "1"` }), { materiale }));
for (const p of edifici) {
  const q = leggiFile(componiFile("lavoro", p), "lavoro");
  uguale(q, p, "lavoro"); uguale(P.firmaCalcoli(q), P.firmaCalcoli(p), "stesso calcolo");
  uguale(leggiFile(JSON.stringify(p, null, 1), "lavoro"), p, "lavoro senza intestazione");
}
uguale(leggiFile(componiFile("lavoro", P.nuovoProgetto()), "lavoro"), P.nuovoProgetto(), "foglio vuoto");
const m = S.nuovoModello(); S.griglia(m, {}); m.elementi[0].info = { nota: 'riga <1>\n"2"' };
uguale(leggiFile(componiFile("spazio", m), "spazio"), m, "spazio 3D"); uguale(leggiFile(JSON.stringify(m), "spazio"), m, "spazio senza intestazione");
const f = JSON.parse(componiFile("calcolo", { script: "x" }, new Date(0)));
uguale([f.programma, f.tipo, f.versione, f.salvato], ["TraveMaestra", "calcolo", 1, "1970-01-01T00:00:00.000Z"]);
uguale(leggiFile("\uFEFFm = 1\r\nn = 2\r\n", "calcolo", "prova.PY"), { script: "m = 1\nn = 2\n" }, "script .py");
uguale([nomeFile("Edificio di via Pò, 3"), nomeFile("../../x"), nomeFile("«»"), nomeFile(undefined)], ["Edificio_di_via_Po_3", "x", "senza_nome", "senza_nome"].map((n) => n + ".travemaestra.json"));

// file sbagliati
errore(() => leggiFile("ciao", "calcolo"), /rovinato/); errore(() => leggiFile("{", "lavoro"), /rovinato/);
errore(() => leggiFile("[]", "lavoro"), /non è di/); errore(() => leggiFile("null", "lavoro"), /non è di/); errore(() => leggiFile('{"a":1}', "lavoro"), /non è di/);
errore(() => leggiFile(componiFile("lavoro", edifici[0]), "calcolo"), /un lavoro: aprilo dalla pagina Lavoro/);
errore(() => leggiFile(JSON.stringify(m), "lavoro"), /pagina Spazio 3D/);
errore(() => leggiFile(JSON.stringify({ ...f, versione: 2 }), "calcolo"), /più recente/); errore(() => leggiFile(JSON.stringify({ ...f, versione: "1" }), "calcolo"), /quale versione/);
errore(() => leggiFile(JSON.stringify({ ...f, tipo: "toString" }), "calcolo"), /non è di/); errore(() => leggiFile(JSON.stringify({ ...f, dati: null }), "calcolo"), /mancano i dati/);
errore(() => leggiFile(componiFile("calcolo", { script: " " }), "calcolo"), /manca lo script/);
errore(() => leggiFile(" ".repeat(20e6 + 1), "calcolo"), /troppo grande/);

// dati incoerenti o pericolosi
const L = (g: (p: Q) => void) => () => { const p = copia(edifici[0]); g(p); return leggiFile(componiFile("lavoro", p), "lavoro"); };
errore(L((p) => p.travi[0].a = "F99"), /F99, che nel file non c'è/); errore(L((p) => p.pilastri[0].piano = "P77"), /P77/);
errore(L((p) => p.pilastri[1].id = p.pilastri[0].id), /due volte/); errore(L((p) => p.fili[0].x = "3"), /«x» deve essere un numero/);
errore(L((p) => p.combinazione = "x"), /combinazione/); errore(L((p) => p.combinazione.G = 0), /coefficiente di combinazione G/); errore(L((p) => p.uso = []), /uso/);
errore(L((p) => p.piani = []), /nessun piano/); errore(L((p) => p.travi = {}), /«travi» non è valido/); errore(L((p) => p.solai[0].q = null), /«q»/);
errore(L((p) => p.travi[0].id = "T1); import os #"), /nome non valido/);
errore(L((p) => p.titolo = "Casa\nimport os"), /Testo non valido/);           // il titolo finisce in un commento dello script
errore(L((p) => p.cls = "<img src=x onerror=alert(1)>"), /Testo non valido/); errore(L((p) => p.pilastri[0].soll = { N: '1"><script>' }), /Testo non valido/);
errore(L((p) => p.travi[0]['a"><b'] = 1), /nome di campo/);
errore(() => leggiFile(componiFile("lavoro", edifici[0]).replace('"titolo"', '"__proto__": {"x": 1}, "titolo"'), "lavoro"), /nome di campo/);
uguale((L((p) => p.contatore = 1)() as Q).contatore, edifici[0].contatore, "i nomi nuovi non ripetono quelli del file");
const M = (g: (p: Q) => void) => () => { const p = copia(m); g(p); return leggiFile(componiFile("spazio", p), "spazio"); };
errore(M((p) => p.elementi[0].i = "N99"), /N99/); errore(M((p) => p.carichi = [{ elemento: "E999", q: 1 }]), /E999/); errore(M((p) => p.nodi[0].z = null), /«z»/); errore(M((p) => p.elementi[0].layer = "Boh"), /Boh/);
uguale((M((p) => delete p.contatore)() as Q).contatore, m.contatore, "contatore ricostruito");
// le pagine si caricano: nessun nome dichiarato due volte e ogni nome importato esiste (il browser si ferma, le altre prove no)
for (const n of ["app", "lavoro", "spazio", "libreria", "unita"]) {
  const testo = await Deno.readTextFile(new URL(`../app/${n}.js`, import.meta.url)), nomi: string[] = [];
  for (const [, elenco, da] of testo.matchAll(/^import \{([^}]*)\} from "(\.\/[^"]+)";/gm)) {
    const modulo = await Deno.readTextFile(new URL("../app/" + da.slice(2), import.meta.url));
    for (const v of elenco.split(",").map((x) => x.trim()).filter(Boolean)) {
      const [fuori, dentro = fuori] = v.split(" as ");
      if (!new RegExp(`^export (async )?(function|const|let|class) ${fuori}\\b`, "m").test(modulo)) throw new Error(`${n}.js importa ${fuori} da ${da}, che non lo esporta`);
      nomi.push(dentro);
    }
  }
  const corpo = testo.replace(/^import .*?;$/gm, "").replace(/^export /gm, "").replaceAll("import.meta", "({})");
  try { new Function(`"use strict"; return async () => { ${nomi.length ? `let ${nomi.join(", ")};` : ""}\n${corpo}\n}`); } catch (e) { throw new Error(`${n}.js: ${(e as Error).message}`); }
}
console.log("salvataggio e apertura: tutto a posto");
