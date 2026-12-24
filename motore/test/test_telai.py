"""Confronto del motore con soluzioni note. Unità: kN, m."""
import json
import math
import unittest

from travemaestra import ErroreModello, Modello, Sezione
from travemaestra.esporta import esegui

E = 210e6
S = Sezione("prova", A=1.0, I=1e-4, E=E)   # area grande: quasi nessun accorciamento
EI = E * 1e-4


def trave(L, sx="cerniera", dx="carrello", sez=S):
    m = Modello()
    t = m.asta((0, 0), (L, 0), sez)
    if sx: m.vincolo((0, 0), sx)
    if dx: m.vincolo((L, 0), dx)
    return m, t


class Base(unittest.TestCase):
    def vicino(self, a, b, rel=1e-6, abs_=1e-9):
        self.assertTrue(math.isclose(a, b, rel_tol=rel, abs_tol=abs_), f"{a} diverso da {b}")


class Travi(Base):
    def test_appoggiata_carico_uniforme(self):
        m, t = trave(6)
        m.carico_distribuito(t, -10)
        r = m.calcola()
        self.vicino(r.massimo(t, "M").valore, 10 * 36 / 8)
        self.vicino(r.massimo(t, "M").x, 3)
        self.vicino(r.spostamento(t, 3)[1], -5 * 10 * 6**4 / 384 / EI)
        self.vicino(r.reazione((0, 0))[1], 30)

    def test_forza_concentrata_fuori_mezzeria(self):
        m, t = trave(5)
        m.forza_su_asta(t, 2, fz=-20)
        r = m.calcola()
        self.vicino(r.massimo(t, "M").valore, 20 * 2 * 3 / 5)
        self.vicino(r.massimo(t, "V").valore, 12)
        self.vicino(r.minimo(t, "V").valore, -8)

    def test_mensola(self):
        m, t = trave(3, "incastro", None)
        m.forza_nodo((3, 0), fz=-10)
        r = m.calcola()
        self.vicino(r.spostamento(t, 3)[1], -10 * 27 / 3 / EI)
        self.vicino(r.sollecitazioni(t, 0)[2], -30)
        self.vicino(r.reazione((0, 0))[2], 30)

    def test_doppio_incastro(self):
        m, t = trave(4, "incastro", "incastro")
        m.carico_distribuito(t, -12)
        r = m.calcola()
        self.vicino(r.sollecitazioni(t, 0)[2], -12 * 16 / 12)
        self.vicino(r.sollecitazioni(t, 2)[2], 12 * 16 / 24)
        self.vicino(r.spostamento(t, 2)[1], -12 * 4**4 / 384 / EI)

    def test_continua_due_campate_massimo_interno(self):
        m = Modello()
        a = m.asta((0, 0), (6, 0), S)
        b = m.asta((6, 0), (12, 0), S)
        m.vincolo((0, 0), "cerniera"); m.vincolo((6, 0), "carrello"); m.vincolo((12, 0), "carrello")
        m.carico_distribuito(a, -10); m.carico_distribuito(b, -10)
        r = m.calcola()
        self.vicino(r.sollecitazioni(a, 6)[2], -10 * 36 / 8)
        self.vicino(r.massimo(a, "M").valore, 9 / 128 * 10 * 36)
        self.vicino(r.massimo(a, "M").x, 3 / 8 * 6)

    def test_cedimento_di_un_incastro(self):
        m, t = trave(5, "incastro", "incastro")
        m.cedimento((5, 0), dz=-0.01)
        r = m.calcola()
        self.vicino(abs(r.sollecitazioni(t, 0)[2]), 6 * EI * 0.01 / 25)

    def test_cerniera_interna(self):
        # incastro in A, cerniera in B, appoggio in C: B porta metà del carico di BC
        m = Modello()
        a = m.asta((0, 0), (2, 0), S)
        b = m.asta((2, 0), (6, 0), S, cerniera_inizio=True)
        m.vincolo((0, 0), "incastro"); m.vincolo((6, 0), "carrello")
        m.carico_distribuito(b, -10)
        r = m.calcola()
        self.vicino(r.sollecitazioni(a, 0)[2], -20 * 2)
        self.vicino(r.sollecitazioni(b, 0)[2], 0, abs_=1e-7)
        self.vicino(r.massimo(b, "M").valore, 20)
        # spostamento di mezzeria di BC: metà freccia di B più trave appoggiata
        vb = -20 * 8 / 3 / EI
        self.vicino(r.spostamento(b, 2)[1], vb / 2 - 5 * 10 * 4**4 / 384 / EI)


class Abaco(Base):
    """Gli schemi notevoli della Libreria (app/teoria.js, schemiNotevoli) ricalcolati dal motore."""

    def test_appoggiata_forza_in_mezzeria(self):
        m, t = trave(6)
        m.forza_su_asta(t, 3, fz=-10)
        r = m.calcola()
        self.vicino(r.massimo(t, "M").valore, 10 * 6 / 4)
        self.vicino(r.spostamento(t, 3)[1], -10 * 6**3 / 48 / EI)

    def test_mensola_carico_uniforme(self):
        m, t = trave(6, "incastro", None)
        m.carico_distribuito(t, -10)
        r = m.calcola()
        self.vicino(r.sollecitazioni(t, 0)[2], -10 * 36 / 2)
        self.vicino(r.spostamento(t, 6)[1], -10 * 6**4 / 8 / EI)

    def test_incastro_appoggio_carico_uniforme(self):
        m, t = trave(6, "incastro", "carrello")
        m.carico_distribuito(t, -10)
        r = m.calcola()
        self.vicino(r.sollecitazioni(t, 0)[2], -10 * 36 / 8)
        self.vicino(r.reazione((6, 0))[1], 3 * 10 * 6 / 8)
        self.vicino(r.massimo(t, "M").valore, 9 * 10 * 36 / 128)
        self.vicino(r.massimo(t, "M").x, 5 * 6 / 8)
        self.vicino(r.spostamento(t, 3)[1], -10 * 6**4 / 192 / EI)


class Libro(Base):
    """C. Bernuzzi, Progetto e verifica delle strutture in acciaio."""

    def test_a81_freccia(self):
        m, t = trave(6, sez="IPE 270")
        m.carico_distribuito(t, -15.36)
        self.vicino(m.calcola().spostamento(t, 3)[1], -0.0213, rel=2e-3)

    def test_a82_tre_forze(self):
        m, t = trave(10, sez="IPE 330")
        m.carico_distribuito(t, -0.49)
        for x in (2.5, 5, 7.5):
            m.forza_su_asta(t, x, fz=-20)
        self.vicino(m.calcola().spostamento(t, 5)[1], -0.04262, rel=1e-3)

    def test_a91_portale(self):
        m = Modello()
        s = "IPE 220"
        c = m.asta((0, 0), (0, 3), s); t = m.asta((0, 3), (5.8, 3), s); m.asta((5.8, 0), (5.8, 3), s)
        m.vincolo((0, 0), "cerniera"); m.vincolo((5.8, 0), "cerniera")
        F = -1.3 * 6 - 1.5 * 7 - 1.5 * 21.2
        m.forza_nodo((0, 3), fz=F); m.forza_nodo((5.8, 3), fz=F); m.forza_su_asta(t, 2.9, fz=F)
        r = m.calcola()
        N, V, M = r.sollecitazioni(c, 3)
        self.vicino(N, -75.15, rel=1e-3)
        self.vicino(abs(V), 9.0, rel=5e-3)
        self.vicino(abs(M), 27.01, rel=5e-3)


class Telai(Base):
    def test_reticolare(self):
        m = Modello()
        k = dict(cerniera_inizio=True, cerniera_fine=True)
        a = m.asta((0, 0), (4, 3), S, **k); m.asta((4, 3), (8, 0), S, **k); b = m.asta((0, 0), (8, 0), S, **k)
        m.vincolo((0, 0), "cerniera"); m.vincolo((8, 0), "carrello")
        m.forza_nodo((4, 3), fz=-30)
        r = m.calcola()
        self.vicino(r.sollecitazioni(a, 1)[0], -25)
        self.vicino(r.sollecitazioni(b, 1)[0], 20)

    def test_asta_inclinata_carico_verticale(self):
        m = Modello()
        t = m.asta((0, 0), (4, 3), S)
        m.vincolo((0, 0), "cerniera"); m.vincolo((4, 3), "carrello")
        m.carico_distribuito(t, -10)      # per metro di asta, verticale
        r = m.calcola()
        self.vicino(r.massimo(t, "M").valore, 10 * 5 * 4 / 8)
        self.vicino(r.sollecitazioni(t, 0)[0], -25 * 0.6)

    def test_combinazione(self):
        m, t = trave(6)
        m.carico_distribuito(t, -10, caso="G"); m.carico_distribuito(t, -6, caso="Q")
        self.vicino(m.calcola({"G": 1.3, "Q": 1.5}).massimo(t, "M").valore, 22 * 36 / 8)

    def test_equilibrio_telaio(self):
        m = Modello()
        c = m.asta((0, 0), (0, 4), "HE 200 B"); t = m.asta((0, 4), (6, 5), "IPE 270"); m.asta((6, 0), (6, 5), "HE 200 B", cerniera_fine=True)
        m.vincolo((0, 0), "incastro"); m.vincolo((6, 0), "cerniera")
        m.carico_distribuito(t, -20); m.carico_distribuito(c, 3, direzione="x"); m.forza_nodo((6, 5), fx=7, m=4)
        r = m.calcola()
        self.assertLess(r.errore_equilibrio, 1e-9)
        self.vicino(r.reazione((0, 0))[0] + r.reazione((6, 0))[0], -19)

    def test_passi(self):
        m, t = trave(6)
        m.carico_distribuito(t, -10)
        p = m.calcola().passi()
        self.assertEqual(len(p), 8)
        self.vicino(p[1]["matrici"][0]["valori"][2][2], 4 * EI / 6)


class DatiSbagliati(Base):
    def test_labile(self):
        m, t = trave(6, "carrello", "carrello")
        m.carico_distribuito(t, -10)
        with self.assertRaisesRegex(ErroreModello, "labile"):
            m.calcola()

    def test_meccanismo_con_cerniere(self):
        m = Modello()
        m.asta((0, 0), (3, 0), S); m.asta((3, 0), (6, 0), S, cerniera_inizio=True)
        m.vincolo((0, 0), "cerniera"); m.vincolo((6, 0), "carrello")
        m.forza_nodo((3, 0), fz=-1)
        with self.assertRaisesRegex(ErroreModello, "labile.*nodo"):
            m.calcola()

    def test_dati(self):
        m, t = trave(6)
        for f in (lambda: m.asta((1, 1), (1, 1), S), lambda: m.forza_su_asta(t, 7, fz=-1),
                  lambda: m.asta((0, 0), (1, 0), "IPE 9999"), lambda: m.vincolo((9, 9), "incastro"),
                  lambda: m.vincolo((0, 0), "colla"), lambda: m.carico_distribuito(t, float("nan"))):
            with self.assertRaises(ErroreModello):
                f()
        with self.assertRaisesRegex(ErroreModello, "caso"):
            m.calcola({"Neve": 1.5})

    def test_momento_su_nodo_di_sole_cerniere(self):
        m, t = trave(6)
        m.asta((6, 0), (6, 2), S)
        m2 = Modello()
        m2.asta((0, 0), (2, 0), S, cerniera_fine=True)
        m2.vincolo((0, 0), "incastro"); m2.forza_nodo((2, 0), m=5)
        with self.assertRaises(ErroreModello):
            m2.calcola()


class Script(Base):
    T = "from travemaestra import Modello\nm = Modello()\nt = m.asta((0, 0), (6, 0), 'IPE 270')\n"
    V = "m.vincolo((0, 0), 'cerniera')\nm.vincolo((6, 0), 'carrello')\nm.carico_distribuito(t, -10)\n"

    def test_risultato(self):
        e = esegui(self.T + self.V + "print('ciao')")
        self.assertTrue(e["ok"])
        self.assertEqual(e["testo"], "ciao\n")
        self.vicino(e["dati"]["aste"][0]["estremi"]["M"][1][1], 45)
        json.dumps(e, allow_nan=False)

    def test_modello_cambiato_dopo_il_calcolo(self):
        e = esegui(self.T + self.V + "r = m.calcola({'Carichi': 2})\nm.carico_distribuito(t, -5)")
        self.vicino(e["dati"]["aste"][0]["estremi"]["M"][1][1], 2 * 15 * 36 / 8)

    def test_errori_con_riga(self):
        self.assertEqual(esegui(self.T + "m.vincolo((1, 0), 'incastro')")["riga"], 4)
        self.assertEqual(esegui("a = (\n")["ok"], False)
        self.assertIn("labile", esegui(self.T)["errore"])
        self.assertIn("Modello", esegui("x = 1")["errore"])


class Modifiche(Base):
    def portale(self):
        m = Modello()
        m.asta((0, 0), (0, 4), S); m.asta((0, 4), (6, 4), S, cerniera_fine=True); m.asta((6, 0), (6, 4), S)
        m.vincolo((0, 0), "incastro"); m.vincolo((6, 0), "incastro")
        m.carico_distribuito("A2", -10); m.forza_su_asta("A2", 4.5, fz=-20); m.forza_su_asta("A2", 1, fx=5)
        return m

    def test_dividere_non_cambia_il_risultato(self):
        prima, m = self.portale().calcola(), self.portale()
        b = m.dividi_asta("A2", (2, 4))
        dopo = m.calcola()
        self.assertEqual((b.nome, len(m.nodi), b.cerniera_fine, m.aste[1].cerniera_fine), ("A4", 5, True, False))
        self.vicino(dopo.sollecitazioni("A4", 2.5)[2], prima.sollecitazioni("A2", 4.5)[2])
        self.vicino(dopo.sollecitazioni("A2", 0.5)[2], prima.sollecitazioni("A2", 0.5)[2])
        self.vicino(dopo.spostamento("A4", 1)[1], prima.spostamento("A2", 3)[1])

    def test_dividere_fuori_asta(self):
        for p in ((2, 3), (0, 4), (7, 4)):
            with self.assertRaises(ErroreModello):
                self.portale().dividi_asta("A2", p)

    def test_rimuovere_e_ricostruire(self):
        rif, m = self.portale().calcola(), self.portale()
        m.asta((6, 4), (9, 4), S); m.forza_nodo((9, 4), fz=-3); m.carico_distribuito("A4", -1)
        m.rimuovi_asta("A4")
        self.assertEqual(([a.nome for a in m.aste], len(m.nodi)), (["A1", "A2", "A3"], 4))
        self.vicino(m.calcola().massimo("A2", "M").valore, rif.massimo("A2", "M").valore)
        m.rimuovi_asta("A1")
        self.assertEqual([n.n for n in m.nodi], [1, 2, 3])
        self.assertEqual([a.n for a in m.aste], [1, 2])
        self.assertEqual(m.asta((0, 0), (0, 4), S).nome, "A5")
        m.vincolo((0, 0), "incastro")
        self.vicino(m.calcola().massimo("A2", "M").valore, rif.massimo("A2", "M").valore)

    def test_togliere_carichi_e_vincoli(self):
        m = self.portale()
        m.forza_nodo((0, 4), fx=9)
        m.togli_carichi("A2"); m.togli_carichi((0, 4))
        self.vicino(m.calcola().massimo("A1", "M").valore, 0)
        m.vincolo((0, 0), "libero"); m.vincolo((6, 0), "libero")
        with self.assertRaisesRegex(ErroreModello, "labile"):
            m.calcola()

    def test_nomi(self):
        m = self.portale()
        with self.assertRaisesRegex(ErroreModello, "A9"):
            m.carico_distribuito("A9", -1)
        with self.assertRaisesRegex(ErroreModello, "già"):
            m.asta((0, 0), (1, 1), S, nome="A1")

    def test_avvisi(self):
        m = self.portale()
        self.assertEqual(m.avvisi({"Carichi": 1}), [])
        m.asta((3, 4), (3, 6), S)
        self.assertIn('dividi_asta("A2", (3, 4))', m.avvisi({"Carichi": 1})[0])
        self.assertIn("«Carichi»", m.avvisi({})[0])

    def test_disegno_senza_calcolo(self):
        e = esegui("from travemaestra import Modello\nmio = Modello()\nmio.asta((0, 0), (6, 0), 'IPE 270')")
        self.assertFalse(e["ok"])
        self.assertEqual((len(e["dati"]["aste"]), e["dati"]["calcolato"], e["dati"]["variabile"]), (1, False, "mio"))
        self.assertEqual(esegui("from travemaestra import Modello\nm = Modello()")["dati"]["nodi"], [])


if __name__ == "__main__":
    unittest.main()
