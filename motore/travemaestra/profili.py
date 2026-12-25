"""Sezioni delle aste. Area in m², momento d'inerzia in m⁴, modulo elastico in kN/m²."""
from dataclasses import dataclass

E_ACCIAIO = 210e6
ALFA_ACCIAIO = 12e-6   # dilatazione termica [1/°C], NTC 2018 Tab. 3.5.III (calcestruzzo: 10e-6)


@dataclass(frozen=True)
class Sezione:
    nome: str
    A: float
    I: float
    E: float = E_ACCIAIO
    h: float | None = None      # altezza [m]: serve solo per la temperatura diversa fra i due lembi
    alfa: float | None = None   # dilatazione termica [1/°C]: per l'acciaio vale 12e-6, altrimenti va indicata


def _profilo(nome, area_cm2, inerzia_cm4, h_mm):
    return Sezione(nome, area_cm2 * 1e-4, inerzia_cm4 * 1e-8, h=h_mm / 1000)


# Flessione attorno all'asse forte. Fonte: dati riportati negli esempi A7.1, A8.1, A8.2 e A9.1
# di C. Bernuzzi, "Progetto e verifica delle strutture in acciaio". L'archivio completo è l'attività 2.1.
PROFILI = {p.nome: p for p in (
    _profilo("IPE 220", 33.37, 2772, 220),
    _profilo("IPE 270", 45.94, 5790, 270),
    _profilo("IPE 330", 62.61, 11770, 330),
    _profilo("HE 200 B", 78.1, 5696, 200),
)}
