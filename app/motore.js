// Worker: carica Python ed esegue gli script fuori dalla pagina, così si possono fermare.
import { loadPyodide } from "https://cdn.jsdelivr.net/pyodide/v314.0.8/full/pyodide.mjs";
let esegui;
try {
  const py = await loadPyodide();
  await py.loadPackage("numpy");
  py.FS.mkdirTree("/motore/travemaestra");
  await Promise.all(["__init__", "profili", "modello", "analisi", "esporta"].map(async (f) => {
    const r = await fetch(new URL(`../motore/travemaestra/${f}.py`, import.meta.url));
    if (!r.ok) throw new Error(`File del motore non trovato: ${f}.py`);
    py.FS.writeFile(`/motore/travemaestra/${f}.py`, await r.text());
  }));
  esegui = py.runPython(`
import sys, json
sys.path.insert(0, "/motore")
from travemaestra.esporta import esegui
lambda testo: json.dumps(esegui(testo))`);
  postMessage({ tipo: "pronto" });
} catch (e) {
  postMessage({ tipo: "avvio-fallito", errore: String(e.message ?? e) });
}
onmessage = (e) => {
  const t = performance.now();
  try {
    const esito = JSON.parse(esegui(e.data));
    postMessage({ tipo: "esito", esito, ms: performance.now() - t });
  } catch (err) {
    postMessage({ tipo: "esito", esito: { ok: false, errore: String(err.message ?? err), riga: null, testo: "" }, ms: 0 });
  }
};
