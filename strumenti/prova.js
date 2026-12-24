// Esegue i test del motore e misura i tempi, in un worker come farà l'app.
import { loadPyodide } from "https://cdn.jsdelivr.net/pyodide/v314.0.8/full/pyodide.mjs";
const t0 = performance.now();
const py = await loadPyodide();
await py.loadPackage("numpy");
const avvio = performance.now() - t0;
py.FS.mkdirTree("/motore/travemaestra");
for (const f of ["travemaestra/__init__.py", "travemaestra/profili.py", "travemaestra/modello.py", "travemaestra/analisi.py", "travemaestra/esporta.py", "test_telai.py"]) {
  const url = f.startsWith("test") ? "../motore/test/" + f : "../motore/" + f;
  const r = await fetch(new URL(url, import.meta.url));
  if (!r.ok) throw new Error(f);
  py.FS.writeFile("/motore/" + f, await r.text());
}
const esito = py.runPython(`
import sys, io, time, unittest, json
sys.path.insert(0, "/motore")
import test_telai
out = io.StringIO()
r = unittest.TextTestRunner(stream=out, verbosity=2).run(unittest.defaultTestLoader.loadTestsFromModule(test_telai))
from travemaestra import Modello
def telaio(campate, piani):
    m = Modello()
    for p in range(piani):
        for i in range(campate + 1):
            m.asta((6*i, 3*p), (6*i, 3*p+3), "HE 200 B")
        for i in range(campate):
            t = m.asta((6*i, 3*p+3), (6*i+6, 3*p+3), "IPE 330")
            m.carico_distribuito(t, -20)
    for i in range(campate + 1):
        m.vincolo((6*i, 0), "incastro")
    return m
tempi = []
for c, p in ((3, 3), (7, 10), (12, 20)):
    t = time.perf_counter(); m = telaio(c, p); s = m.calcola(); calc = time.perf_counter() - t
    t = time.perf_counter(); [s.diagramma(a) for a in m.aste]; dia = time.perf_counter() - t
    tempi.append(dict(aste=len(m.aste), calcolo_s=round(calc, 3), diagrammi_s=round(dia, 3), equilibrio=s.errore_equilibrio))
json.dumps(dict(ok=r.wasSuccessful(), test=r.testsRun, tempi=tempi, log=out.getvalue()))
`);
postMessage({ avvio_s: +(avvio / 1000).toFixed(2), ...JSON.parse(esito) });
