// Registra il service worker e mostra il tasto «Installa» quando il browser lo permette.
if ("serviceWorker" in navigator) navigator.serviceWorker.register("sw.js").catch(() => { /* non disponibile: la pagina funziona lo stesso */ });
let richiesta = null;
addEventListener("beforeinstallprompt", (e) => {
  e.preventDefault(); richiesta = e;
  if (document.getElementById("installa")) return;
  const b = Object.assign(document.createElement("button"), { id: "installa", type: "button", textContent: "Installa", title: "Installa TraveMaestra sul computer: si apre in una finestra sua e funziona anche senza rete." });
  b.onclick = async () => { b.remove(); richiesta.prompt(); await richiesta.userChoice; richiesta = null; };
  (document.querySelector(".testata nav, header nav, nav") ?? document.body).append(b);
});
addEventListener("appinstalled", () => document.getElementById("installa")?.remove());
