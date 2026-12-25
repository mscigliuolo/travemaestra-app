const inizio = "from travemaestra import Modello\n\n";
export const vuoto = inizio + 'm = Modello("La mia struttura")\n';

/** Oggetti veri e modello corrispondente: sezioni e carichi sono valori indicativi. */
export const casiReali = {
  "Balcone": {
    spiega: [
      "Che cosa vedi: una soletta che esce dal muro e non ha pilastri davanti.",
      "Come ragionare: davanti non c'è nulla che la regga, quindi il muro deve impedirle sia di scendere sia di ruotare. Il vincolo è un incastro e la trave si chiama mensola.",
      "Che cosa succede: si tende la parte superiore, perciò nei balconi l'armatura principale sta in alto.",
      "Prova: scrivi \"cerniera\" al posto di \"incastro\" e premi Calcola. Che cosa accade al balcone?",
    ],
    testo: `from travemaestra import Modello, Sezione

m = Modello("Balcone")

# Striscia di soletta larga 1 m e spessa 20 cm (E indicativo del calcestruzzo)
soletta = Sezione("Soletta 100x20", A=0.20, I=1 * 0.20**3 / 12, E=30e6)

b = m.asta((0, 0), (1.5, 0), soletta)
m.vincolo((0, 0), "incastro")          # il muro

m.carico_distribuito(b, -10)           # soletta, pavimento e persone
m.forza_nodo((1.5, 0), fz=-1)          # ringhiera
`,
  },
  "Architrave di una porta": {
    spiega: [
      "Che cosa vedi: una trave posata sui due lati di un'apertura, che porta il muro sopra.",
      "Come ragionare: il muro la sostiene dal basso, ma la trave è solo appoggiata e alle estremità può ruotare un poco. Si usano due appoggi; uno blocca anche lo spostamento orizzontale.",
      "Che cosa succede: il momento è massimo in mezzo e si tende la parte inferiore, al contrario del balcone.",
      "Prova: metti \"incastro\" ai due estremi. Il momento in mezzo diminuisce, ma ne nasce uno agli estremi.",
    ],
    testo: inizio + `m = Modello("Architrave")

t = m.asta((0, 0), (1.6, 0), "IPE 220")
m.vincolo((0, 0), "cerniera")
m.vincolo((1.6, 0), "carrello")

m.carico_distribuito(t, -15)           # muro sopra la porta
`,
  },
  "Tettoia con tirante": {
    spiega: [
      "Che cosa vedi: una trave che esce dalla parete, sorretta da un cavo inclinato.",
      "Come ragionare: il cavo tira la punta verso l'alto, quindi alla parete basta una cerniera. Senza cavo servirebbe un incastro, come nel balcone.",
      "Che cosa succede: il cavo è teso (N positivo) e spinge la trave contro la parete (N negativo).",
      "Attenzione: un cavo lavora solo se è tirato. Con un vento verso l'alto questo modello non vale più.",
    ],
    testo: `from travemaestra import Modello, Sezione

m = Modello("Tettoia")
tondo = Sezione("Tondo 20 mm", A=3.14e-4, I=7.85e-9)

t = m.asta((0, 0), (3, 0), "IPE 220")
c = m.asta((0, 2), (3, 0), tondo, cerniera_inizio=True, cerniera_fine=True)
m.vincolo((0, 0), "cerniera")
m.vincolo((0, 2), "cerniera")

m.carico_distribuito(t, -5)
`,
  },
};

export const esempi = {
  "Trave appoggiata": inizio + `m = Modello("Trave appoggiata")

# Punti (x, z) in metri, forze in kN
t = m.asta((0, 0), (6, 0), "IPE 270")

m.vincolo((0, 0), "cerniera")
m.vincolo((6, 0), "carrello")

m.carico_distribuito(t, -15)
`,
  "Trave continua": inizio + `m = Modello("Trave continua")

campate = [5, 6, 4]
x = 0
for L in campate:
    t = m.asta((x, 0), (x + L, 0), "IPE 270")
    m.carico_distribuito(t, -20)
    x += L
    m.vincolo((x, 0), "carrello")
m.vincolo((0, 0), "cerniera")
`,
  "Portale con vento": inizio + `m = Modello("Portale")

sx = m.asta((0, 0), (0, 4), "HE 200 B")
tr = m.asta((0, 4), (7, 4), "IPE 330")
dx = m.asta((7, 0), (7, 4), "HE 200 B")
m.vincolo((0, 0), "incastro")
m.vincolo((7, 0), "incastro")

m.carico_distribuito(tr, -12, caso="Permanenti")
m.carico_distribuito(tr, -8, caso="Neve")
m.carico_distribuito(sx, 3, direzione="x", caso="Vento")

# Coefficienti scelti come esempio
r = m.calcola({"Permanenti": 1.3, "Neve": 1.5, "Vento": 0.9})
print("Momento massimo nella trave:", round(r.massimo(tr, "M").valore, 1), "kNm")
`,
  "Trave reticolare": inizio + `m = Modello("Reticolare")

passo, h, campi = 2, 1.5, 4
cerniere = dict(cerniera_inizio=True, cerniera_fine=True)
def asta(a, b):
    m.asta(a, b, "IPE 220", **cerniere)

for i in range(campi):
    x = i * passo
    asta((x, 0), (x + passo, 0))
    asta((x, 0), (x + passo / 2, h))
    asta((x + passo / 2, h), (x + passo, 0))
    if i < campi - 1:
        asta((x + passo / 2, h), (x + passo * 1.5, h))
    if i > 0:
        m.forza_nodo((x, 0), fz=-20)
m.vincolo((0, 0), "cerniera")
m.vincolo((campi * passo, 0), "carrello")
`,
  "Muro e terreno": `from travemaestra import Modello, Sezione

m = Modello("Striscia di muro")

# Striscia di muro larga 1 m e spessa 30 cm; la spinta cresce con la profondità
muro = Sezione("Muro 100x30", A=0.30, I=1 * 0.30**3 / 12, E=30e6)

t = m.asta((0, 0), (0, 3), muro)
m.vincolo((0, 0), "incastro")
m.carico_trapezio(t, 20, 0, direzione="x")   # 20 kN/m al piede, zero in cima
`,
  "Trave scaldata": inizio + `m = Modello("Trave scaldata")

# Due campate: d'estate il lato di sopra è più caldo di quello di sotto
for x in (0, 6):
    t = m.asta((x, 0), (x + 6, 0), "IPE 270")
    m.temperatura(t, 25, farfalla=-20, caso="Temperatura")
m.vincolo((0, 0), "cerniera")
m.vincolo((6, 0), "carrello")
m.vincolo((12, 0), "carrello")

# Prova: sostituisci un carrello con una cerniera. Che cosa succede a N?
`,
  "Trave su appoggio elastico": inizio + `m = Modello("Appoggio elastico")

# L'appoggio in mezzo è una trave secondaria: cede in proporzione alla forza
for x in (0, 4):
    t = m.asta((x, 0), (x + 4, 0), "IPE 220")
    m.carico_distribuito(t, -15)
m.vincolo((0, 0), "cerniera")
m.vincolo((8, 0), "carrello")
m.molla((4, 0), kz=2000)

# Prova: aumenta kz. Il momento in mezzo cambia segno e si avvicina a -30 kNm, quello di un appoggio rigido
`,
};
