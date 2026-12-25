"""Metodo degli spostamenti per telai piani.

Schema: A. Carpinteri, Scienza delle costruzioni 2, par. 14.4. Deformabilità a taglio trascurata.
"""
from dataclasses import dataclass

import numpy as np

from .modello import VINCOLI, ErroreModello


@dataclass(frozen=True)
class Punto:
    x: float
    valore: float


def rigidezza_locale(asta):
    """Matrice 6x6 nel riferimento dell'asta: spostamento assiale, trasversale, rotazione ai due estremi."""
    L, EA, EI = asta.L, asta.sezione.E * asta.sezione.A, asta.sezione.E * asta.sezione.I
    a, b, c, d, e = EA / L, 12 * EI / L**3, 6 * EI / L**2, 4 * EI / L, 2 * EI / L
    return np.array([
        [a, 0, 0, -a, 0, 0],
        [0, b, c, 0, -b, c],
        [0, c, d, 0, -c, e],
        [-a, 0, 0, a, 0, 0],
        [0, -b, -c, 0, b, -c],
        [0, c, e, 0, -c, d]], dtype=float)


def rotazione(asta):
    c, s = asta.coseni
    R = np.array([[c, s, 0], [-s, c, 0], [0, 0, 1]], dtype=float)
    T = np.zeros((6, 6))
    T[:3, :3] = T[3:, 3:] = R
    return T


# Tre punti di Gauss integrano senza errore i polinomi fino al quinto grado: qui il carico (1°) per la funzione di forma (3°).
_GAUSS = [(0.5 - 0.15**0.5, 5 / 18), (0.5, 8 / 18), (0.5 + 0.15**0.5, 5 / 18)]


def forze_equivalenti(L, p, q, forze, trapezi=(), rigidezze=(0.0, 0.0), termico=(0.0, 0.0)):
    """Forze ai nodi equivalenti ai carichi lungo l'asta, con gli estremi incastrati.

    Con gli estremi bloccati la temperatura dà N = −EA ε e M = −EI κ costanti (termico = (ε, κ), rigidezze = (EA, EI))."""
    forze = [*forze, *((a + g * (b - a), w * (b - a) * (p1 + g * (p2 - p1)), w * (b - a) * (q1 + g * (q2 - q1)))
                       for a, b, p1, p2, q1, q2 in trapezi for g, w in _GAUSS)]
    f = np.array([p * L / 2, q * L / 2, q * L**2 / 12, p * L / 2, q * L / 2, -q * L**2 / 12], dtype=float)
    for a, P, Q in forze:
        b = L - a
        f += [P * b / L, Q * b**2 * (3 * a + b) / L**3, Q * a * b**2 / L**2,
              P * a / L, Q * a**2 * (a + 3 * b) / L**3, -Q * a**2 * b / L**2]
    N, M = rigidezze[0] * termico[0], rigidezze[1] * termico[1]
    return f + [-N, 0, -M, N, 0, M]


class _DatiAsta:
    """Grandezze di calcolo di un'asta; le rotazioni con cerniera sono eliminate in anticipo."""

    def __init__(self, asta, p, q, forze, trapezi=(), termico=(0.0, 0.0)):
        self.asta, self.p, self.q, self.forze = asta, p, q, sorted(forze)
        self.trapezi, self.termico = list(trapezi), termico
        # Un trapezio è la differenza di due carichi che non finiscono: uno parte da «a», l'altro da «b» e lo annulla.
        self.rampe = [r for a, b, p1, p2, q1, q2 in self.trapezi for kp, kq in [((p2 - p1) / (b - a), (q2 - q1) / (b - a))]
                      for r in ((a, p1, kp, q1, kq), (b, -p2, -kp, -q2, -kq))]
        self.k = rigidezza_locale(asta)
        self.f = forze_equivalenti(asta.L, p, q, self.forze, self.trapezi, (asta.sezione.E * asta.sezione.A, asta.sezione.E * asta.sezione.I), termico)
        self.T = rotazione(asta)
        self.gdl = np.array([3 * (n.n - 1) + g for n in (asta.i, asta.j) for g in range(3)])
        self.libere = [g for g, c in ((2, asta.cerniera_inizio), (5, asta.cerniera_fine)) if c]
        self.kr, self.fr = self.k, self.f
        if self.libere:
            r = self.libere
            G = np.linalg.solve(self.k[np.ix_(r, r)], np.column_stack([self.k[r], self.f[r]]))
            self.kr = self.k - self.k[:, r] @ G[:, :6]
            self.fr = self.f - self.k[:, r] @ G[:, 6]
            self.kr[r, :] = 0
            self.kr[:, r] = 0
            self.fr[r] = 0

    def chiudi(self, U):
        """Dagli spostamenti dei nodi ricava spostamenti e forze agli estremi dell'asta."""
        u = self.T @ U[self.gdl]
        r = self.libere
        if r:
            altri = [g for g in range(6) if g not in r]
            u[r] = np.linalg.solve(self.k[np.ix_(r, r)], self.f[r] - self.k[np.ix_(r, altri)] @ u[altri])
        self.u = u
        self.s = self.k @ u - self.f
        self.s[r] = 0

    def sollecitazioni(self, x, prima=False):
        """N (trazione +), V, M (fibre inferiori tese +). Con prima=True esclude la forza nel punto x."""
        N, V, M = -self.s[0] - self.p * x, self.s[1] + self.q * x, -self.s[2] + self.s[1] * x + self.q * x**2 / 2
        for a, P, Q in self.forze:
            if a < x or (a == x and not prima):
                N, V, M = N - P, V + Q, M + Q * (x - a)
        for a, p, kp, q, kq in self.rampe:
            if a < x:
                t = x - a
                N, V, M = N - p * t - kp * t**2 / 2, V + q * t + kq * t**2 / 2, M + q * t**2 / 2 + kq * t**3 / 6
        return float(N), float(V), float(M)

    def spostamento_locale(self, x):
        EA, EI = self.asta.sezione.E * self.asta.sezione.A, self.asta.sezione.E * self.asta.sezione.I
        s, u = self.s, self.u
        assiale = -s[0] * x - self.p * x**2 / 2
        flessione = -s[2] * x**2 / 2 + s[1] * x**3 / 6 + self.q * x**4 / 24
        for a, P, Q in self.forze:
            if a < x:
                assiale -= P * (x - a)
                flessione += Q * (x - a)**3 / 6
        for a, p, kp, q, kq in self.rampe:
            if a < x:
                t = x - a
                assiale -= p * t**2 / 2 + kp * t**3 / 6
                flessione += q * t**4 / 24 + kq * t**5 / 120
        e, c = self.termico
        return u[0] + assiale / EA + e * x, u[1] + u[2] * x + flessione / EI + c * x**2 / 2

    def _carico(self, x):
        """Carico distribuito subito dopo x: assiale e trasversale, con le loro pendenze."""
        v = [self.p, 0.0, self.q, 0.0]
        for a, b, p1, p2, q1, q2 in self.trapezi:
            if a <= x < b:
                kp, kq = (p2 - p1) / (b - a), (q2 - q1) / (b - a)
                v = [v[0] + p1 + kp * (x - a), v[1] + kp, v[2] + q1 + kq * (x - a), v[3] + kq]
        return v

    def punti_critici(self):
        """Estremi, inizio e fine dei carichi, sezioni in cui si annullano il taglio (M massimo) o il carico (V o N massimo)."""
        tagli = sorted({0.0, self.asta.L, *(a for a, _, _ in self.forze), *(x for t in self.trapezi for x in t[:2])})
        punti = set(tagli)
        for a, b in zip(tagli, tagli[1:]):
            p, kp, q, kq = self._carico(a)
            zeri = [-p / kp if kp else -1, -q / kq if kq else -1, *_radici(kq / 2, q, self.sollecitazioni(a)[1])]
            punti.update(a + t for t in zeri if 0 < t < b - a)
        return sorted(punti)


def _radici(a, b, c):
    """Soluzioni reali di a t² + b t + c = 0, nella forma che non perde cifre quando a è piccolo."""
    if a == 0:
        return [-c / b] if b else []
    d = b * b - 4 * a * c
    if d < 0:
        return []
    s = -(b + (d**0.5 if b >= 0 else -d**0.5)) / 2
    return [s / a, c / s] if s else [0.0]


def risolvi(modello, combinazione):
    if not modello.aste:
        raise ErroreModello("Il modello non contiene aste.")
    n = 3 * len(modello.nodi)
    distribuiti = {a: [0.0, 0.0] for a in modello.aste}
    concentrati = {a: [] for a in modello.aste}
    trapezi, termici = {a: [] for a in modello.aste}, {a: (0.0, 0.0) for a in modello.aste}
    P = np.zeros(n)
    for caso, c in combinazione.items():
        carichi = modello.casi[caso]
        for nodo, *f in carichi.nodi:
            P[3 * (nodo.n - 1):3 * nodo.n] += c * np.array(f)
        for asta, p, q in carichi.distribuiti:
            distribuiti[asta][0] += c * p
            distribuiti[asta][1] += c * q
        for asta, x, p, q in carichi.concentrati:
            concentrati[asta].append((x, c * p, c * q))
        for asta, da, a, *v in carichi.trapezi:
            trapezi[asta].append((da, a, *(c * u for u in v)))
        for asta, e, k in carichi.termici:
            termici[asta] = (termici[asta][0] + c * e, termici[asta][1] + c * k)

    dati = [_DatiAsta(a, *distribuiti[a], concentrati[a], trapezi[a], termici[a]) for a in modello.aste]
    K, F = np.zeros((n, n)), P.copy()
    for d in dati:
        K[np.ix_(d.gdl, d.gdl)] += d.T.T @ d.kr @ d.T
        F[d.gdl] += d.T.T @ d.fr

    molle = np.array([k for nodo in modello.nodi for k in nodo.molla])
    K[np.diag_indices(n)] += molle

    bloccati, U = np.zeros(n, bool), np.zeros(n)
    for nodo in modello.nodi:
        if nodo.vincolo:
            i = 3 * (nodo.n - 1)
            bloccati[i:i + 3] = VINCOLI[nodo.vincolo]
            U[i:i + 3] = nodo.cedimento
    # Dove arrivano solo cerniere la rotazione del nodo non ha significato: si esclude.
    inerti = np.zeros(n, bool)
    for nodo in modello.nodi:
        g = 3 * nodo.n - 1
        if K[g, g] == 0 and not bloccati[g]:
            if P[g]:
                raise ErroreModello(f"Nel nodo {nodo} arrivano solo cerniere: non può ricevere un momento.")
            inerti[g] = True
    liberi = ~bloccati & ~inerti

    if liberi.any():
        Kll = K[np.ix_(liberi, liberi)]
        _controlla_labilita(modello, Kll, np.flatnonzero(liberi))
        U[liberi] = np.linalg.solve(Kll, F[liberi] - K[np.ix_(liberi, bloccati)] @ U[bloccati])
    R = np.where(bloccati, K @ U - F, -molle * U)   # la molla spinge contro lo spostamento
    for d in dati:
        d.chiudi(U)
    return Risultati(modello, dict(combinazione), dati, K, F, P, U, R, liberi, bloccati)


def _controlla_labilita(modello, K, gdl):
    scala = np.sqrt(np.diag(K))
    if (scala > 0).all():
        Ks = K / np.outer(scala, scala)
        try:
            if np.diag(np.linalg.cholesky(Ks)).min() > 1e-6:
                return
        except np.linalg.LinAlgError:
            pass
        moto = np.linalg.eigh(Ks)[1][:, 0] / scala
    else:
        moto = (scala == 0).astype(float)
    nodo = modello.nodi[gdl[np.argmax(np.abs(moto))] // 3]
    raise ErroreModello(f"La struttura è labile: può muoversi senza deformarsi. Controlla vincoli e cerniere vicino al nodo {nodo}.")


class Risultati:
    def __init__(self, modello, combinazione, dati, K, F, P, U, R, liberi, bloccati):
        self.modello, self.combinazione, self.dati = modello, combinazione, dati
        self.K, self.F, self.P, self.U, self.R = K, F, P, U, R
        self.liberi, self.bloccati = liberi, bloccati
        self._per_asta = {d.asta: d for d in dati}
        self.errore_equilibrio = self._equilibrio()

    def _di(self, asta, x=None):
        if isinstance(asta, str):
            asta = self.modello._asta(asta)
        d = self._per_asta.get(asta)
        if d is None:
            raise ErroreModello("L'asta indicata non fa parte di questi risultati.")
        if x is not None and not 0 <= x <= d.asta.L:
            raise ErroreModello(f"La sezione a {x:g} m è fuori dall'asta {d.asta.nome}.")
        return d

    def sollecitazioni(self, asta, x):
        """(N, V, M) alla distanza x dall'inizio. All'estremo finale esclude la forza applicata lì."""
        d = self._di(asta, x)
        return d.sollecitazioni(x, prima=x == d.asta.L)

    def _estremo(self, asta, quale, scelta):
        d, i = self._di(asta), "NVM".index(quale)
        valori = [Punto(x, d.sollecitazioni(x, prima)[i]) for x in d.punti_critici() for prima in (True, False)
                  if not (x == 0 and prima) and not (x == d.asta.L and not prima)]
        return scelta(valori, key=lambda p: p.valore)

    def massimo(self, asta, quale):
        """Massimo esatto di "N", "V" o "M" lungo l'asta."""
        return self._estremo(asta, quale, max)

    def minimo(self, asta, quale):
        return self._estremo(asta, quale, min)

    def spostamento(self, asta, x):
        """Spostamento (orizzontale, verticale) in metri alla distanza x dall'inizio."""
        d = self._di(asta, x)
        u, w = d.spostamento_locale(x)
        c, s = d.asta.coseni
        return float(c * u - s * w), float(s * u + c * w)

    def reazione(self, punto):
        """Reazioni (orizzontale, verticale, momento) del vincolo o della molla nel punto dato."""
        n = self.modello._nodo_esistente(punto)
        return tuple(float(v) for v in self.R[3 * n.n - 3:3 * n.n])

    def diagramma(self, asta, parti=24):
        """Punti (x, N, V, M, dx, dz) per disegnare; comprende sempre le sezioni critiche."""
        d = self._di(asta)
        critici = d.punti_critici()
        righe = []
        for x in sorted({*critici, *(float(v) for v in np.linspace(0, d.asta.L, parti + 1))}):
            for prima in ((True, False) if any(x == a for a, _, _ in d.forze) else (x == d.asta.L,)):
                righe.append((x, *d.sollecitazioni(x, prima), *self.spostamento(asta, x)))
        return righe

    def _equilibrio(self):
        """Somma di carichi e reazioni, forze e momenti, rapportata alla loro grandezza."""
        somma, scala = np.zeros(3), 0.0

        def aggiungi(x, z, fx, fz, m=0.0):
            nonlocal scala
            termini = np.array([fx, fz, m + x * fz - z * fx])
            somma[:] += termini
            scala += abs(termini).sum()
        for nodo in self.modello.nodi:
            i = 3 * (nodo.n - 1)
            for f in (self.P, self.R):
                aggiungi(nodo.x, nodo.z, *f[i:i + 3])
        for d in self.dati:
            c, s = d.asta.coseni
            risultanti = [(a + g * (b - a), w * (b - a) * (p1 + g * (p2 - p1)), w * (b - a) * (q1 + g * (q2 - q1)))
                          for a, b, p1, p2, q1, q2 in d.trapezi for g, w in _GAUSS]
            for x, p, q in [(d.asta.L / 2, d.p * d.asta.L, d.q * d.asta.L), *d.forze, *risultanti]:
                aggiungi(d.asta.i.x + c * x, d.asta.i.z + s * x, c * p - s * q, s * p + c * q)
        return float(abs(somma).max() / scala) if scala else 0.0

    def passi(self):
        """Gli otto passaggi del metodo, con testo e matrici, per la spiegazione."""
        nomi = [f"{t}{n.n}" for n in self.modello.nodi for t in ("u", "w", "φ")]
        loc = ["u i", "w i", "φ i", "u j", "w j", "φ j"]

        def mat(titolo, A, righe, colonne):
            A = np.asarray(A, float)
            return dict(titolo=titolo, valori=(A if A.ndim == 2 else A[:, None]).tolist(), righe=righe, colonne=colonne)
        lib, vin = np.flatnonzero(self.liberi), np.flatnonzero(self.bloccati)
        nl, nv = [nomi[i] for i in lib], [nomi[i] for i in vin]
        return [
            dict(titolo="Numera gli spostamenti", testo=f"Ogni nodo può traslare in orizzontale (u), in verticale (w) e ruotare (φ). "
                 f"Le incognite sono {len(nl)}: {', '.join(nl) or 'nessuna'}.", matrici=[]),
            dict(titolo="Rigidezza di ogni asta", testo="Ogni colonna contiene le forze agli estremi quando un solo spostamento vale 1 e gli altri sono bloccati.",
                 matrici=[mat(f"Asta {d.asta.nome}, L = {d.asta.L:.4g} m", d.k, loc, loc) for d in self.dati]),
            dict(titolo="Porta i carichi nei nodi", testo="I carichi lungo l'asta, e le variazioni di temperatura, diventano forze equivalenti, opposte alle reazioni di un'asta incastrata.",
                 matrici=[mat(f"Asta {d.asta.nome}", d.f, loc, ["f"]) for d in self.dati]),
            dict(titolo="Ruota nel riferimento generale", testo="Le cerniere sono già state eliminate; poi la matrice di ogni asta si riferisce agli assi x e z.",
                 matrici=[mat(f"Asta {d.asta.nome}", d.T.T @ d.kr @ d.T, [nomi[i] for i in d.gdl], [nomi[i] for i in d.gdl]) for d in self.dati]),
            dict(titolo="Assembla", testo="I contributi delle aste si sommano nelle righe e colonne dei propri spostamenti."
                 + (" Le rigidezze delle molle si aggiungono sulla diagonale." if any(any(n.molla) for n in self.modello.nodi) else ""),
                 matrici=[mat("Matrice K", self.K, nomi, nomi), mat("Forze F", self.F, nomi, ["F"])]),
            dict(titolo="Risolvi per gli spostamenti liberi", testo="Si tengono solo le righe e colonne non vincolate. Spostamenti in metri e radianti.",
                 matrici=[mat("Matrice ridotta", self.K[np.ix_(lib, lib)], nl, nl), mat("Spostamenti", self.U[lib], nl, ["U"])] if len(lib) else []),
            dict(titolo="Ricava le reazioni", testo="Le righe dei vincoli, escluse prima, danno ora le reazioni in kN e kNm.",
                 matrici=[mat("Reazioni", self.R[vin], nv, ["R"])]),
            dict(titolo="Torna alle aste", testo="Dagli spostamenti dei nodi si ottengono le forze agli estremi; da queste, i diagrammi.",
                 matrici=[mat(f"Asta {d.asta.nome}", d.s, loc, ["s"]) for d in self.dati]),
        ]
