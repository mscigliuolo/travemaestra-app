# TraveMaestra

Programma didattico di calcolo strutturale: non mostra solo il risultato, ma come ci si arriva.

**Provalo online:** <https://mscigliuolo.github.io/travemaestra-app/>. Funziona nel browser: il motore di calcolo è in Python e gira dentro la pagina.

**Installalo:** con Chrome o Edge apri il sito e premi «Installa» (in alto, o nella barra degli indirizzi). TraveMaestra si apre in una finestra sua, con la sua icona, e dopo il primo avvio funziona anche senza rete.

> **Stato:** versione di prova, pubblicata per raccogliere commenti. Le verifiche secondo norma sono ancora in costruzione.

## Che cosa c'è

- **Lavoro:** interfaccia a nastro con layer, pianta e 3D affiancati, proprietà e riga di comando. Discipline Calcestruzzo, Acciaio, Legno e Misto; norme di più paesi con confronto e aggiornamento. Il modello di calcolo nasce dal disegno e ogni telaio si calcola con un clic.
- **Calcolo:** travi e telai piani disegnati con il mouse o scritti in Python, diagrammi di N, V e M, grafici, calcolo passo passo con le matrici.
- **Spazio 3D:** modellazione come in un CAD, con layer e informazioni dentro ogni elemento.
- **Libreria:** cerchio di Mohr animato, tre e quattro momenti, metodo grafico, schemi notevoli, geometria delle masse, materiali per il cemento armato, trave in legno.
- **Unità di misura** e conversioni.

## Avvertenza

TraveMaestra è uno strumento di studio. Non sostituisce i software professionali né il giudizio di un tecnico abilitato, e i suoi risultati non vanno usati per progettare o verificare opere reali.

## Privacy

Nessun cookie e nessuna statistica di visita: i lavori restano nel browser. Dettagli in [Privacy e cookie](https://mscigliuolo.github.io/travemaestra-app/app/privacy.html).

## Commenti

Segnala errori e idee nella sezione Issues di questo repository.

## Provarlo sul computer

Serve [Deno](https://deno.com) e, al primo avvio, la connessione a internet. Dalla cartella del progetto:

```
deno run --allow-net=127.0.0.1:8123 --allow-read=. strumenti/server.ts
```

Poi apri <http://localhost:8123/>. I test del motore sono in <http://localhost:8123/strumenti/prova.html>.
