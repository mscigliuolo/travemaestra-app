# TraveMaestra

Programma didattico di calcolo strutturale: non mostra solo il risultato, ma come ci si arriva.

**Provalo online:** apri la pagina del sito di questo repository (GitHub Pages). Funziona nel browser, senza installare niente: il motore di calcolo è in Python e gira dentro la pagina.

> **Stato:** versione di prova, pubblicata per raccogliere commenti. Le verifiche secondo norma sono ancora in costruzione.

## Che cosa c'è

- **Lavoro:** si disegna l'edificio per piani (fili fissi, pilastri, travi, solai), con una procedura guidata; il modello di calcolo nasce dal disegno e ogni telaio si calcola con un clic.
- **Calcolo:** travi e telai piani disegnati con il mouse o scritti in Python, diagrammi di N, V e M, grafici, calcolo passo passo con le matrici.
- **Spazio 3D:** modellazione come in un CAD, con layer e informazioni dentro ogni elemento.
- **Libreria:** cerchio di Mohr animato, tre e quattro momenti, metodo grafico, schemi notevoli, geometria delle masse, materiali per il cemento armato, trave in legno.
- **Unità di misura** e conversioni.

## Avvertenza

TraveMaestra è uno strumento di studio. Non sostituisce i software professionali né il giudizio di un tecnico abilitato, e i suoi risultati non vanno usati per progettare o verificare opere reali.

## Commenti

Segnala errori e idee nella sezione Issues di questo repository.

## Provarlo sul computer

Serve [Deno](https://deno.com) e, al primo avvio, la connessione a internet. Dalla cartella del progetto:

```
deno run --allow-net=127.0.0.1:8123 --allow-read=. strumenti/server.ts
```

Poi apri <http://localhost:8123/>. I test del motore sono in <http://localhost:8123/strumenti/prova.html>.
