"""TraveMaestra: motore di calcolo didattico per telai piani.

Unità: kN, m, rad. Asse x verso destra, z verso l'alto, rotazioni antiorarie positive.
"""
from .modello import ErroreModello, Modello
from .profili import PROFILI, Sezione

__all__ = ["ErroreModello", "Modello", "PROFILI", "Sezione"]
