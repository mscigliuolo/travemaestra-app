"""Esegue uno script dell'utente e descrive modello e risultati in forma semplice, per la pagina."""
import contextlib
import io
import traceback

from .analisi import Risultati
from .modello import ErroreModello, Modello
from .profili import PROFILI

MAX_NODI_PASSI = 12   # oltre, le matrici non si leggono più


def descrivi_modello(m, combinazione):
    """Geometria, vincoli e carichi: si possono disegnare anche se la struttura non è calcolabile."""
    carichi = dict(nodi=[], distribuiti=[], concentrati=[], trapezi=[], termici=[])
    for caso, k in combinazione.items():
        c = m.casi[caso]
        carichi["nodi"] += [[n.n, k * fx, k * fz, k * mm] for n, fx, fz, mm in c.nodi]
        carichi["distribuiti"] += [[a.n, *_generale(a, k * p, k * q)] for a, p, q in c.distribuiti]
        carichi["concentrati"] += [[a.n, x, *_generale(a, k * p, k * q)] for a, x, p, q in c.concentrati]
        carichi["trapezi"] += [[a.n, da, fine, *_generale(a, k * p1, k * q1), *_generale(a, k * p2, k * q2)]
                               for a, da, fine, p1, p2, q1, q2 in c.trapezi]
        carichi["termici"] += [[a.n, k * e, k * cu] for a, e, cu in c.termici]
    return dict(
        nome=m.nome, combinazione=combinazione, casi=list(m.casi), carichi=carichi, calcolato=False,
        avvisi=m.avvisi(combinazione), profili=list(PROFILI),
        nodi=[dict(n=n.n, x=n.x, z=n.z, vincolo=n.vincolo, molla=list(n.molla) if any(n.molla) else None) for n in m.nodi],
        aste=[dict(nome=a.nome, i=a.i.n, j=a.j.n, sezione=a.sezione.nome, L=a.L,
                   cerniere=[a.cerniera_inizio, a.cerniera_fine]) for a in m.aste])


def descrivi(risultati):
    r, m = risultati, risultati.modello
    dati = descrivi_modello(m, r.combinazione)
    for a, d in zip(m.aste, dati["aste"]):
        punti = r.diagramma(a)
        d.update(
            punti=punti,
            estremi={q: [[p.x, p.valore] for p in (r.minimo(a, q), r.massimo(a, q))] for q in "NVM"},
            spostamento=max((dx * dx + dz * dz) ** 0.5 for *_, dx, dz in punti))
    dati.update(
        calcolato=True,
        reazioni=[[n.n, *r.reazione((n.x, n.z))] for n in m.nodi if n.vincolo or any(n.molla)],
        equilibrio=r.errore_equilibrio,
        passi=r.passi() if len(m.nodi) <= MAX_NODI_PASSI else None)
    return dati


def esegui(script):
    """Risultato: {"ok": True, "dati", "testo"} oppure {"ok": False, "errore", "riga", "testo"}.

    Se il modello c'è ma non si può calcolare, "dati" contiene comunque ciò che serve per disegnarlo.
    """
    uscita, spazio, dati = io.StringIO(), {"__name__": "__main__"}, None
    try:
        with contextlib.redirect_stdout(uscita):
            exec(compile(script, "script.py", "exec"), spazio)
            modelli = [(nome, v) for nome, v in spazio.items() if isinstance(v, Modello)]
            if not modelli:
                raise ErroreModello("Lo script non crea nessun Modello. Comincia con: m = Modello()")
            variabile, modello = modelli[-1]
            scelti = [v for v in spazio.values() if isinstance(v, Risultati) and v.modello is modello]
            # Si ricalcola: il modello può essere cambiato dopo il calcolo scritto nello script.
            combinazione = {c: k for c, k in scelti[-1].combinazione.items() if c in modello.casi} if scelti else {c: 1.0 for c in modello.casi}
            dati = descrivi_modello(modello, combinazione) | dict(variabile=variabile)
            dati |= descrivi(modello.calcola(combinazione))
        return dict(ok=True, dati=dati, testo=uscita.getvalue())
    except SyntaxError as e:
        return dict(ok=False, errore=f"Python non capisce questa riga: {e.msg}", riga=e.lineno, testo=uscita.getvalue())
    except Exception as e:
        righe = [f.lineno for f in traceback.extract_tb(e.__traceback__) if f.filename == "script.py"]
        testo = str(e) if isinstance(e, ErroreModello) else f"{type(e).__name__}: {e}"
        return dict(ok=False, errore=testo, riga=righe[-1] if righe else None, testo=uscita.getvalue(), dati=dati)


def _generale(asta, p, q):
    c, s = asta.coseni
    return c * p - s * q, s * p + c * q
