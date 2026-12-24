"""Descrizione della struttura: nodi, aste, vincoli e carichi."""
import math
from dataclasses import dataclass, field

from .profili import PROFILI, Sezione

# Per ogni vincolo: spostamento x, spostamento z, rotazione bloccati
VINCOLI = {
    "incastro": (True, True, True),
    "cerniera": (True, True, False),
    "carrello": (False, True, False),
    "carrello verticale": (True, False, False),
    "pattino": (False, True, True),
}
LIBERO = "libero"   # toglie il vincolo


class ErroreModello(ValueError):
    """Un dato del modello non permette il calcolo. Il messaggio è per lo studente."""


@dataclass(eq=False)
class Nodo:
    n: int
    x: float
    z: float
    vincolo: str | None = None
    cedimento: tuple = (0.0, 0.0, 0.0)

    def __str__(self):
        return f"({self.x:g}, {self.z:g})"


@dataclass(eq=False)
class Asta:
    n: int
    i: Nodo
    j: Nodo
    sezione: Sezione
    cerniera_inizio: bool = False
    cerniera_fine: bool = False
    nome: str = ""

    @property
    def L(self):
        return math.hypot(self.j.x - self.i.x, self.j.z - self.i.z)

    @property
    def coseni(self):
        return (self.j.x - self.i.x) / self.L, (self.j.z - self.i.z) / self.L


@dataclass
class Carichi:
    """Carichi di un solo caso. Sulle aste le componenti sono già nel riferimento dell'asta."""
    nodi: list = field(default_factory=list)          # (nodo, fx, fz, m)
    distribuiti: list = field(default_factory=list)   # (asta, p assiale, q trasversale)
    concentrati: list = field(default_factory=list)   # (asta, x, P assiale, Q trasversale)


def _numero(v, che_cosa):
    try:
        v = float(v)
    except (TypeError, ValueError):
        v = math.nan
    if not math.isfinite(v):
        raise ErroreModello(f"{che_cosa}: serve un numero.")
    return v


class Modello:
    def __init__(self, nome="Struttura"):
        self.nome = nome
        self.nodi = []
        self.aste = []
        self.casi = {}
        self._per_posizione = {}
        self._contatore = 0

    # --- geometria ---
    def nodo(self, punto):
        """Nodo nel punto (x, z); lo crea se non c'è."""
        x, z = self._punto(punto)
        chiave = (round(x, 6), round(z, 6))
        if chiave not in self._per_posizione:
            n = Nodo(len(self.nodi) + 1, x, z)
            self.nodi.append(n)
            self._per_posizione[chiave] = n
        return self._per_posizione[chiave]

    def asta(self, inizio, fine, sezione, cerniera_inizio=False, cerniera_fine=False, nome=""):
        if isinstance(sezione, str):
            if sezione not in PROFILI:
                raise ErroreModello(f"Profilo «{sezione}» non trovato. Disponibili: {', '.join(PROFILI)}.")
            sezione = PROFILI[sezione]
        if not isinstance(sezione, Sezione):
            raise ErroreModello("La sezione deve essere il nome di un profilo o una Sezione.")
        for che, v in (("Area", sezione.A), ("Inerzia", sezione.I), ("Modulo elastico", sezione.E)):
            if _numero(v, che) <= 0:
                raise ErroreModello(f"{che} della sezione «{sezione.nome}»: serve un valore positivo.")
        a, b = self._punto(inizio), self._punto(fine)
        if math.dist(a, b) < 1e-5:
            raise ErroreModello(f"L'asta in ({a[0]:g}, {a[1]:g}) ha lunghezza nulla.")
        nome = nome or self._nome_nuovo()
        if any(x.nome == nome for x in self.aste):
            raise ErroreModello(f"Esiste già un'asta di nome «{nome}».")
        nuova = Asta(len(self.aste) + 1, self.nodo(a), self.nodo(b), sezione, cerniera_inizio, cerniera_fine, nome)
        self.aste.append(nuova)
        return nuova

    def dividi_asta(self, asta, punto):
        """Crea un nodo sull'asta e la divide in due. La prima parte conserva il nome; restituisce la seconda."""
        asta = self._asta(asta)
        x, z = self._punto(punto)
        c, s = asta.coseni
        dx, dz = x - asta.i.x, z - asta.i.z
        a = c * dx + s * dz
        if abs(-s * dx + c * dz) > 1e-4 or not 1e-4 < a < asta.L - 1e-4:
            raise ErroreModello(f"Il punto ({x:g}, {z:g}) non è all'interno dell'asta {asta.nome}.")
        nodo = self.nodo((x, z))
        seconda = Asta(len(self.aste) + 1, nodo, asta.j, asta.sezione, False, asta.cerniera_fine, self._nome_nuovo())
        asta.j, asta.cerniera_fine = nodo, False
        self.aste.append(seconda)
        for carichi in self.casi.values():
            carichi.distribuiti += [(seconda, p, q) for d, p, q in carichi.distribuiti if d is asta]
            carichi.concentrati = [(seconda, min(d - a, seconda.L), p, q) if b is asta and d > a else (b, d, p, q)
                                   for b, d, p, q in carichi.concentrati]
        return seconda

    def rimuovi_asta(self, asta):
        """Toglie l'asta con i suoi carichi, e i nodi che restano senza aste."""
        asta = self._asta(asta)
        self.togli_carichi(asta)
        self.aste = [a for a in self.aste if a is not asta]
        for nodo in (asta.i, asta.j):
            if not any(nodo in (a.i, a.j) for a in self.aste):
                for c in self.casi.values():
                    c.nodi = [f for f in c.nodi if f[0] is not nodo]
                self.nodi.remove(nodo)
                self._per_posizione = {k: n for k, n in self._per_posizione.items() if n is not nodo}
        for gruppo in (self.nodi, self.aste):
            for n, x in enumerate(gruppo, 1):
                x.n = n

    def vincolo(self, punto, tipo):
        if tipo not in VINCOLI and tipo != LIBERO:
            raise ErroreModello(f"Vincolo «{tipo}» sconosciuto. Disponibili: {', '.join([*VINCOLI, LIBERO])}.")
        nodo = self._nodo_esistente(punto)
        nodo.vincolo = None if tipo == LIBERO else tipo
        nodo.cedimento = (0.0, 0.0, 0.0)

    def cedimento(self, punto, dx=0.0, dz=0.0, r=0.0):
        """Spostamento imposto a un vincolo (m, rad)."""
        n = self._nodo_esistente(punto)
        ced = tuple(_numero(v, "Cedimento") for v in (dx, dz, r))
        bloccati = VINCOLI.get(n.vincolo, (False,) * 3)
        if any(v and not b for v, b in zip(ced, bloccati)):
            raise ErroreModello(f"Nel nodo {n} il cedimento agisce in una direzione non vincolata.")
        n.cedimento = ced

    # --- carichi ---
    def forza_nodo(self, punto, fx=0.0, fz=0.0, m=0.0, caso="Carichi"):
        """Forza (kN) e momento (kNm) su un nodo. Verso il basso fz è negativa."""
        n = self._nodo_esistente(punto)
        self._caso(caso).nodi.append((n, *(_numero(v, "Forza") for v in (fx, fz, m))))

    def carico_distribuito(self, asta, q, direzione="z", caso="Carichi"):
        """Carico uniforme q (kN per metro di asta). Direzione: "z", "x" o "asta" (perpendicolare)."""
        asta = self._asta(asta)
        q = _numero(q, "Carico distribuito")
        if direzione == "asta":
            p, t = 0.0, q
        elif direzione in ("x", "z"):
            p, t = self._nel_riferimento(asta, *((q, 0.0) if direzione == "x" else (0.0, q)))
        else:
            raise ErroreModello('La direzione del carico può essere "z", "x" o "asta".')
        self._caso(caso).distribuiti.append((asta, p, t))

    def forza_su_asta(self, asta, x, fx=0.0, fz=0.0, caso="Carichi"):
        """Forza concentrata (kN) a distanza x (m) dall'inizio dell'asta."""
        asta = self._asta(asta)
        x = _numero(x, "Posizione")
        if not 0 <= x <= asta.L:
            raise ErroreModello(f"La forza a {x:g} m è fuori dall'asta {asta.nome}, lunga {asta.L:g} m.")
        p, t = self._nel_riferimento(asta, _numero(fx, "Forza"), _numero(fz, "Forza"))
        self._caso(caso).concentrati.append((asta, x, p, t))

    def togli_carichi(self, dove):
        """Toglie tutti i carichi da un'asta oppure da un nodo, indicato con (x, z)."""
        if isinstance(dove, (str, Asta)):
            dove = self._asta(dove)
        else:
            dove = self._nodo_esistente(dove)
        for c in self.casi.values():
            for gruppo in ("nodi", "distribuiti", "concentrati"):
                setattr(c, gruppo, [f for f in getattr(c, gruppo) if f[0] is not dove])

    def avvisi(self, combinazione):
        """Situazioni lecite ma sospette, da segnalare allo studente."""
        testi = [f"Il caso di carico «{c}» non è nella combinazione: non è stato considerato."
                 for c, v in self.casi.items() if c not in combinazione and (v.nodi or v.distribuiti or v.concentrati)]
        for a in self.aste:
            c, s = a.coseni
            for n in self.nodi:
                dx, dz = n.x - a.i.x, n.z - a.i.z
                if n not in (a.i, a.j) and abs(-s * dx + c * dz) < 1e-4 and 0 < c * dx + s * dz < a.L:
                    testi.append(f"Il nodo {n} si trova sull'asta {a.nome} ma non è collegato. "
                                 f"Per collegarlo: dividi_asta(\"{a.nome}\", {n}).")
        return testi

    # --- calcolo ---
    def calcola(self, combinazione=None):
        """Calcolo elastico lineare. La combinazione è {caso: coefficiente}; senza, somma tutti i casi."""
        from .analisi import risolvi
        if combinazione is None:
            combinazione = {c: 1.0 for c in self.casi}
        for c, k in combinazione.items():
            if c not in self.casi:
                raise ErroreModello(f"Il caso di carico «{c}» non esiste. Presenti: {', '.join(self.casi) or 'nessuno'}.")
            _numero(k, f"Coefficiente di «{c}»")
        return risolvi(self, combinazione)

    # --- servizio ---
    @staticmethod
    def _punto(p):
        try:
            x, z = p
        except (TypeError, ValueError):
            raise ErroreModello("Un punto si scrive (x, z).") from None
        return _numero(x, "Coordinata x"), _numero(z, "Coordinata z")

    def _nodo_esistente(self, punto):
        x, z = self._punto(punto)
        n = self._per_posizione.get((round(x, 6), round(z, 6)))
        if n is None:
            raise ErroreModello(f"Non c'è nessun nodo in ({x:g}, {z:g}).")
        return n

    def _asta(self, asta):
        """L'asta indicata, come oggetto o per nome."""
        for a in self.aste:
            if a is asta or (isinstance(asta, str) and a.nome == asta):
                return a
        if isinstance(asta, str):
            raise ErroreModello(f"Non c'è nessun'asta di nome «{asta}».")
        raise ErroreModello("L'asta indicata non fa parte di questo modello.")

    def _nome_nuovo(self):
        while True:
            self._contatore += 1
            nome = f"A{self._contatore}"
            if not any(a.nome == nome for a in self.aste):
                return nome

    def _caso(self, nome):
        return self.casi.setdefault(nome, Carichi())

    @staticmethod
    def _nel_riferimento(asta, fx, fz):
        c, s = asta.coseni
        return c * fx + s * fz, -s * fx + c * fz
