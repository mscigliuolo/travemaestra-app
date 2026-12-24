// Spazio 3D: disegno con il mouse o con i comandi, layer, proprietà, invio del telaio piano al calcolo.
// La grafica è Three.js; i dati e le regole stanno in spazio_modello.js.
import * as THREE from "three";
import { OrbitControls } from "three/addons/controls/OrbitControls.js";
import * as S from "./spazio_modello.js";

const $ = (id) => document.getElementById(id);
const MEMORIA = "spazio3d";
const numero = (v) => Number(String(v).replace(",", "."));
const fmt = (v) => (Math.round(v * 1000) / 1000).toLocaleString("it-IT");

// --- stato ---
const storia = S.storia(caricaMemoria() ?? S.nuovoModello());
let strumento = "seleziona", selezione = null, catena = null, ultimoPunto = null, puntoMouse = null;
const m = () => storia.modello;

function caricaMemoria() { try { const t = localStorage.getItem(MEMORIA); return t ? JSON.parse(t) : null; } catch { return null; } }
function salvaMemoria() { try { localStorage.setItem(MEMORIA, JSON.stringify(m())); } catch { /* memoria piena o non disponibile */ } }

// --- scena ---
const contenitore = $("vista3d");
const renderer = new THREE.WebGLRenderer({ antialias: true });
renderer.setPixelRatio(Math.min(devicePixelRatio, 2));
contenitore.append(renderer.domElement);
const scena = new THREE.Scene();
const camera = new THREE.PerspectiveCamera(45, 1, 0.05, 2000);
camera.up.set(0, 0, 1);
camera.position.set(14, -18, 12);
const controlli = new OrbitControls(camera, renderer.domElement);
controlli.mouseButtons = { LEFT: THREE.MOUSE.ROTATE, MIDDLE: THREE.MOUSE.DOLLY, RIGHT: THREE.MOUSE.PAN };
controlli.target.set(4, 2, 2);
controlli.addEventListener("change", disegna);
scena.add(new THREE.HemisphereLight(0xffffff, 0x445566, 2.2));
const sole = new THREE.DirectionalLight(0xffffff, 1.6); sole.position.set(20, -30, 40); scena.add(sole);
scena.add(new THREE.AxesHelper(1.5));

const gruppoModello = new THREE.Group(); scena.add(gruppoModello);
const gruppoGuida = new THREE.Group(); scena.add(gruppoGuida);
let griglia = null;
const pianoLavoro = new THREE.Plane(new THREE.Vector3(0, 0, 1), 0);
const cursore = new THREE.Mesh(new THREE.SphereGeometry(0.09, 12, 8), new THREE.MeshBasicMaterial({ color: 0xff2d7a }));
cursore.visible = false; gruppoGuida.add(cursore);
const elastico = new THREE.Line(new THREE.BufferGeometry().setFromPoints([new THREE.Vector3(), new THREE.Vector3()]), new THREE.LineDashedMaterial({ color: 0xff2d7a, dashSize: 0.2, gapSize: 0.12 }));
elastico.visible = false; gruppoGuida.add(elastico);

const colori = () => matchMedia("(prefers-color-scheme: dark)").matches ? { fondo: 0x1c2326, griglia: 0x3a474c, asse: 0x5a6c72 } : { fondo: 0xffffff, griglia: 0xd5dcdd, asse: 0x9aa9ad };
function rifaiGriglia() {
  if (griglia) { gruppoGuida.remove(griglia); griglia.geometry.dispose(); griglia.material.dispose(); }
  const passo = Math.max(0.05, numero($("passo").value) || 1), n = Math.min(400, Math.ceil(60 / passo)), c = colori();
  griglia = new THREE.GridHelper(n * passo, n, c.asse, c.griglia);
  griglia.rotation.x = Math.PI / 2;
  griglia.position.z = quota();
  gruppoGuida.add(griglia);
  pianoLavoro.constant = -quota();
  scena.background = new THREE.Color(c.fondo);
  disegna();
}
const quota = () => numero($("quota").value) || 0;

// --- costruzione degli oggetti: solo i layer visibili entrano in memoria grafica ---
const materiali = new Map();
const materiale = (colore) => { if (!materiali.has(colore)) materiali.set(colore, new THREE.MeshStandardMaterial({ color: colore, roughness: 0.6, metalness: 0.1 })); return materiali.get(colore); };
const evidenza = new THREE.MeshStandardMaterial({ color: 0xff2d7a, emissive: 0x661030, roughness: 0.5 });
const lato = (sezione) => ({ "IPE 220": 0.16, "IPE 270": 0.2, "IPE 330": 0.24, "HE 200 B": 0.22 })[sezione] ?? 0.18;
const vettore = (n) => new THREE.Vector3(n.x, n.y, n.z);

function svuota(gruppo) {
  for (const o of [...gruppo.children]) { gruppo.remove(o); o.traverse((c) => { if (c.geometry) c.geometry.dispose(); }); }
}
function ricostruisci() {
  svuota(gruppoModello);
  const mod = m(), visibili = new Map(mod.layers.filter((l) => l.visibile).map((l) => [l.nome, l]));
  const nodiVisti = new Set();
  for (const e of mod.elementi) {
    const L = visibili.get(e.layer); if (!L) continue;
    const a = vettore(S.nodoDa(mod, e.i)), b = vettore(S.nodoDa(mod, e.j)), lung = a.distanceTo(b), s = lato(e.sezione);
    const mesh = new THREE.Mesh(new THREE.BoxGeometry(s, s * 1.4, lung), selezione?.id === e.id ? evidenza : materiale(L.colore));
    mesh.position.copy(a).add(b).multiplyScalar(0.5);
    mesh.quaternion.setFromUnitVectors(new THREE.Vector3(0, 0, 1), b.clone().sub(a).normalize());
    mesh.userData = { tipo: "elemento", id: e.id };
    gruppoModello.add(mesh);
    nodiVisti.add(e.i); nodiVisti.add(e.j);
  }
  const caricati = visibili.has("Carichi");
  for (const c of caricati ? mod.carichi : []) {
    const e = S.elemento(mod, c.elemento); if (!e || !visibili.has(e.layer)) continue;
    const a = vettore(S.nodoDa(mod, e.i)), b = vettore(S.nodoDa(mod, e.j)), verso = new THREE.Vector3(0, 0, c.q > 0 ? -1 : 1);
    const n = Math.max(2, Math.round(a.distanceTo(b) / 0.8));
    for (let k = 0; k <= n; k++) {
      const p = a.clone().lerp(b, k / n), base = p.clone().addScaledVector(verso, -0.9);
      gruppoModello.add(new THREE.ArrowHelper(verso, base, 0.8, 0xe67e22, 0.22, 0.14));
    }
  }
  for (const n of mod.nodi) {
    if (!nodiVisti.has(n.id) && n.vincolo === "libero") continue;
    const scelto = selezione?.id === n.id;
    const sfera = new THREE.Mesh(new THREE.SphereGeometry(scelto ? 0.17 : 0.12, 14, 10), scelto ? evidenza : materiale("#37474f"));
    sfera.position.copy(vettore(n)); sfera.userData = { tipo: "nodo", id: n.id };
    gruppoModello.add(sfera);
    if (n.vincolo !== "libero") {
      const g = n.vincolo === "incastro" ? new THREE.BoxGeometry(0.6, 0.6, 0.12) : new THREE.ConeGeometry(0.3, 0.4, n.vincolo === "carrello" ? 4 : 16);
      const v = new THREE.Mesh(g, materiale(n.vincolo === "incastro" ? "#546e7a" : "#78909c"));
      if (n.vincolo !== "incastro") v.rotation.x = Math.PI / 2;
      v.position.set(n.x, n.y, n.z - (n.vincolo === "incastro" ? 0.06 : 0.32));
      v.userData = { tipo: "nodo", id: n.id };
      gruppoModello.add(v);
    }
  }
  aggiornaPannelli();
  disegna();
}

// --- pannelli ---
function aggiornaPannelli() {
  const mod = m(), conta = (nome) => mod.elementi.filter((e) => e.layer === nome).length;
  $("layers").replaceChildren(...mod.layers.map((l) => {
    const li = document.createElement("li");
    const vis = Object.assign(document.createElement("input"), { type: "checkbox", checked: l.visibile, title: "Visibile: se lo spegni, il layer esce dalla memoria grafica" });
    vis.setAttribute("aria-label", `Mostra il layer ${l.nome}`);
    vis.onchange = () => fai(() => S.impostaLayer(m(), l.nome, { visibile: vis.checked }), `${l.nome}: ${vis.checked ? "visibile" : "nascosto"}.`);
    const campione = Object.assign(document.createElement("span"), { className: "campione" }); campione.style.background = l.colore;
    const nome = Object.assign(document.createElement("span"), { textContent: l.nome });
    const n = Object.assign(document.createElement("span"), { className: "conta", textContent: conta(l.nome) });
    const blocco = Object.assign(document.createElement("button"), { type: "button", textContent: l.bloccato ? "Bloccato" : "Libero", title: "Un layer bloccato non si modifica" });
    blocco.setAttribute("aria-pressed", String(l.bloccato));
    blocco.onclick = () => fai(() => S.impostaLayer(m(), l.nome, { bloccato: !l.bloccato }), `${l.nome}: ${l.bloccato ? "sbloccato" : "bloccato"}.`);
    li.append(vis, campione, nome, n, blocco);
    return li;
  }));
  const piani = S.pianiY(mod), sel = $("piano"), prima = sel.value;
  sel.replaceChildren(...piani.map((y) => new Option(`Telaio y = ${fmt(y)} m`, y)));
  if (piani.map(String).includes(prima)) sel.value = prima;
  $("calcola3d").disabled = !piani.length;
  mostraProprieta();
  $("annulla3d").disabled = false; $("ripeti3d").disabled = false;
}

function mostraProprieta() {
  const box = $("proprieta"), mod = m();
  if (!selezione) { box.innerHTML = '<p class="nota">Seleziona un\'asta o un nodo per vederne e cambiarne i dati.</p>'; return; }
  const dl = document.createElement("dl");
  const riga = (t, el) => { dl.append(Object.assign(document.createElement("dt"), { textContent: t })); const dd = document.createElement("dd"); dd.append(el); dl.append(dd); };
  const testo = (t) => Object.assign(document.createElement("span"), { textContent: t });
  const scelta = (valori, val, cambia, etichetta) => { const s = document.createElement("select"); s.setAttribute("aria-label", etichetta); for (const v of valori) s.add(new Option(v, v)); s.value = val; s.onchange = () => cambia(s.value); return s; };
  if (selezione.tipo === "nodo") {
    const n = S.nodoDa(mod, selezione.id); if (!n) { selezione = null; return mostraProprieta(); }
    riga("Nodo", testo(n.id)); riga("Posizione", testo(`${fmt(n.x)} · ${fmt(n.y)} · ${fmt(n.z)} m`));
    riga("Vincolo", scelta(S.VINCOLI, n.vincolo, (v) => fai(() => S.vincola(m(), n.id, v), `${n.id}: ${v}.`), "Vincolo del nodo"));
  } else {
    const e = S.elemento(mod, selezione.id); if (!e) { selezione = null; return mostraProprieta(); }
    const imposta = (campo) => (v) => fai(() => { const x = S.elemento(m(), e.id); if (mod.layers.find((l) => l.nome === x.layer)?.bloccato) throw new Error(`Il layer ${x.layer} è bloccato.`); x[campo] = v; }, `${e.id}: ${campo} ${v}.`);
    riga("Asta", testo(`${e.id} (${e.i} → ${e.j})`)); riga("Lunghezza", testo(`${fmt(S.lunghezza(mod, e))} m`));
    riga("Tipo", scelta(Object.keys(S.TIPI), e.tipo, imposta("tipo"), "Tipo di asta"));
    riga("Layer", scelta(mod.layers.map((l) => l.nome), e.layer, imposta("layer"), "Layer dell'asta"));
    riga("Sezione", scelta(S.SEZIONI, e.sezione, imposta("sezione"), "Sezione"));
    riga("Materiale", scelta(["S235", "S275", "S355", "C25/30", "C30/37", "GL24h"], e.materiale, imposta("materiale"), "Materiale"));
    const c = mod.carichi.find((x) => x.elemento === e.id);
    riga("Carico", testo(c ? `${fmt(c.q)} kN/m verso il basso` : "nessuno"));
    const note = Object.assign(document.createElement("textarea"), { rows: 3, value: Object.entries(e.info).map(([k, v]) => `${k}: ${v}`).join("\n"), placeholder: "Una informazione per riga, es.\nfase: esistente\nprotezione: R60" });
    note.setAttribute("aria-label", "Informazioni dell'asta");
    note.onchange = () => fai(() => { S.elemento(m(), e.id).info = Object.fromEntries(note.value.split("\n").map((r) => r.split(":")).filter((p) => p[0].trim()).map(([k, ...v]) => [k.trim(), v.join(":").trim()])); }, `${e.id}: informazioni salvate.`);
    riga("Informazioni", note);
  }
  box.replaceChildren(dl);
}

// --- azioni con annulla ---
function fai(azione, messaggio) {
  try { const r = storia.fai(azione); salvaMemoria(); ricostruisci(); if (messaggio) avvisa(messaggio); return r; } catch (e) { avvisa(e.message, true); ricostruisci(); return null; }
}
function avvisa(t, errore = false) { const p = $("messaggio"); p.textContent = t; p.classList.toggle("errore", errore); }

// --- mouse ---
const raggio = new THREE.Raycaster(), ndc = new THREE.Vector2();
function versoMouse(ev) {
  const r = renderer.domElement.getBoundingClientRect();
  ndc.set(((ev.clientX - r.left) / r.width) * 2 - 1, -((ev.clientY - r.top) / r.height) * 2 + 1);
  raggio.setFromCamera(ndc, camera);
}
function nodoVicino(ev, pixel = 12) {
  const r = renderer.domElement.getBoundingClientRect(); let meglio = null, dmin = pixel;
  for (const n of m().nodi) {
    const p = vettore(n).project(camera); if (p.z > 1) continue;
    const d = Math.hypot((p.x + 1) / 2 * r.width + r.left - ev.clientX, (1 - p.y) / 2 * r.height + r.top - ev.clientY);
    if (d < dmin) { dmin = d; meglio = n; }
  }
  return meglio;
}
function puntoAgganciato(ev) {
  versoMouse(ev);
  const n = nodoVicino(ev);
  if (n) return { x: n.x, y: n.y, z: n.z, nodo: n.id };
  const p = new THREE.Vector3();
  if (!raggio.ray.intersectPlane(pianoLavoro, p)) return null;
  const passo = Math.max(0.05, numero($("passo").value) || 1), g = (v) => Math.round(v / passo) * passo;
  return { x: +g(p.x).toFixed(6), y: +g(p.y).toFixed(6), z: quota() };
}
function oggettoSotto(ev) {
  versoMouse(ev);
  const hit = raggio.intersectObjects(gruppoModello.children, false).find((h) => h.object.userData.tipo);
  return hit?.object.userData ?? null;
}

let premuto = null;
renderer.domElement.addEventListener("pointerdown", (ev) => { premuto = { x: ev.clientX, y: ev.clientY, tasto: ev.button }; });
renderer.domElement.addEventListener("pointerup", (ev) => {
  if (!premuto || premuto.tasto !== 0 || Math.hypot(ev.clientX - premuto.x, ev.clientY - premuto.y) > 5) { premuto = null; return; }
  premuto = null; clic(ev);
});
renderer.domElement.addEventListener("pointermove", (ev) => {
  const p = puntoAgganciato(ev);
  puntoMouse = p;
  if (p) { $("coordinate").textContent = `x ${fmt(p.x)} · y ${fmt(p.y)} · z ${fmt(p.z)} m${p.nodo ? " · nodo " + p.nodo : ""}`; cursore.position.set(p.x, p.y, p.z); }
  cursore.visible = !!p && ["trave", "pilastro", "controvento"].includes(strumento);
  aggiornaElastico();
  disegna();
});
renderer.domElement.addEventListener("pointerleave", () => { cursore.visible = false; elastico.visible = false; disegna(); });
renderer.domElement.addEventListener("contextmenu", (ev) => ev.preventDefault());

function aggiornaElastico() {
  const fine = strumento === "pilastro" && puntoMouse ? { ...puntoMouse, z: puntoMouse.z + altezza() } : puntoMouse;
  const inizio = strumento === "pilastro" ? puntoMouse : catena;
  elastico.visible = !!(inizio && fine && (strumento === "pilastro" || catena));
  if (elastico.visible) { elastico.geometry.setFromPoints([vettore(inizio), vettore(fine)]); elastico.computeLineDistances(); }
}
const altezza = () => Math.max(0.1, numero($("altezza").value) || 3);

function clic(ev) {
  if (["trave", "controvento", "pilastro"].includes(strumento)) { const p = puntoAgganciato(ev); if (p) punto(p); return; }
  const o = oggettoSotto(ev);
  if (strumento === "seleziona") { selezione = o; ricostruisci(); avvisa(o ? `Selezionato ${o.id}.` : "Nessuna selezione."); return; }
  if (strumento === "cancella") { if (o?.tipo === "elemento") fai(() => S.elimina(m(), [o.id]), `Tolta l'asta ${o.id}.`); else avvisa("Fai clic su un'asta da togliere."); return; }
  if (strumento === "carico") { if (o?.tipo === "elemento") fai(() => S.caricoDistribuito(m(), o.id, numero($("q").value)), `Carico di ${$("q").value} kN/m su ${o.id}.`); else avvisa("Fai clic sull'asta da caricare."); return; }
  if (strumento === "vincolo") { const n = o?.tipo === "nodo" ? o : nodoVicino(ev) && { id: nodoVicino(ev).id }; if (n) fai(() => S.vincola(m(), n.id, $("tipoVincolo").value), `${n.id}: ${$("tipoVincolo").value}.`); else avvisa("Fai clic su un nodo."); }
}

/** Un punto dato col mouse o scritto: trave e controvento lavorano a coppie in catena, il pilastro sale dal punto. */
function punto(p) {
  ultimoPunto = p;
  const opzioni = { tipo: strumento === "trave" ? undefined : strumento, sezione: $("sezione").value };
  if (strumento === "pilastro") { fai(() => S.asta(m(), p, { ...p, z: p.z + altezza() }, { tipo: "pilastro", sezione: $("sezione").value }), `Pilastro da z ${fmt(p.z)} a ${fmt(p.z + altezza())} m.`); return; }
  if (!catena) { catena = p; avvisa(`Primo punto ${fmt(p.x)}, ${fmt(p.y)}, ${fmt(p.z)}. Il prossimo chiude l'asta; Invio o Esc per finire.`); aggiornaElastico(); disegna(); return; }
  const inizio = catena;
  if (fai(() => S.asta(m(), inizio, p, opzioni)) !== null) { avvisa(`Asta fino a ${fmt(p.x)}, ${fmt(p.y)}, ${fmt(p.z)}. Continua, oppure Invio o Esc per finire.`); }
  catena = strumento === "controvento" ? null : p;   // anche se l'asta è rifiutata si riparte dal punto dato
  aggiornaElastico(); disegna();
}

function scegli(nome) {
  strumento = nome; catena = null; elastico.visible = false;
  for (const b of document.querySelectorAll("[data-strumento]")) b.setAttribute("aria-pressed", String(b.dataset.strumento === nome));
  for (const el of document.querySelectorAll("[data-per]")) el.hidden = el.dataset.per !== nome;
  const aiuti = { seleziona: "Clic su un'asta o un nodo per vederne le proprietà. Trascina per ruotare, tasto destro per spostare, rotellina per ingrandire.", trave: "Clic sui punti, oppure scrivi le coordinate (es. 0,0,3). Le aste si agganciano ai nodi e alla griglia sul piano di quota scelta.", pilastro: "Clic su un punto del piano: il pilastro sale dell'altezza indicata.", controvento: "Clic su due punti: per esempio la base di un pilastro e la testa del successivo.", vincolo: "Scegli il vincolo e fai clic sul nodo.", carico: "Scrivi q e fai clic sull'asta. Positivo verso il basso.", cancella: "Clic sull'asta da togliere." };
  avvisa(aiuti[nome]); disegna();
}
for (const b of document.querySelectorAll("[data-strumento]")) b.onclick = () => scegli(b.dataset.strumento);

// --- viste ---
function adatta() {
  const box = new THREE.Box3().setFromObject(gruppoModello);
  if (box.isEmpty()) box.set(new THREE.Vector3(-1, -1, 0), new THREE.Vector3(10, 6, 4));
  const c = box.getCenter(new THREE.Vector3()), r = Math.max(2, box.getSize(new THREE.Vector3()).length() / 2);
  const dir = camera.position.clone().sub(controlli.target).normalize();
  controlli.target.copy(c); camera.position.copy(c).addScaledVector(dir, r / Math.sin(THREE.MathUtils.degToRad(camera.fov / 2)) * 1.05);
  controlli.update();
}
function vista(nome) {
  const dirs = { alto: [0, -0.0001, 1], fronte: [0, -1, 0.0001], lato: [1, 0, 0.0001], "3d": [0.6, -0.8, 0.55] };
  const d = dirs[nome]; if (!d) return false;
  camera.position.copy(controlli.target).add(new THREE.Vector3(...d).normalize().multiplyScalar(20));
  adatta(); return true;
}
for (const b of document.querySelectorAll("[data-vista]")) b.onclick = () => vista(b.dataset.vista);
$("adatta").onclick = adatta;

// --- riga di comando ---
const AIUTO = "Comandi: trave · pilastro · controvento · vincolo · carico · cancella · seleziona · un punto (0,0,3 oppure @5,0,0 relativo) · quota 3 · altezza 3,2 · passo 0,5 · vista alto|fronte|lato|3d · adatta · layer Nome (nuovo) · nascondi Nome · mostra Nome · edificio 5;5 4 3;3 (campate x, campate y, piani) · calcola 0 (telaio y = 0) · annulla · ripeti · nuovo.";
function comando(testo) {
  const t = testo.trim(); if (!t) { fine(); return; }
  const [parola, ...resto] = t.split(/\s+/), arg = resto.join(" "), cmd = parola.toLowerCase();
  const p = S.leggiPunto(t, ultimoPunto);
  if (p) { if (!["trave", "pilastro", "controvento"].includes(strumento)) scegli("trave"); punto(p); return; }
  const strumenti = ["seleziona", "trave", "pilastro", "controvento", "vincolo", "carico", "cancella"];
  if (strumenti.includes(cmd)) return scegli(cmd);
  if (["quota", "altezza", "passo"].includes(cmd)) { const v = numero(arg); if (!Number.isFinite(v)) return avvisa(`Scrivi un numero dopo «${cmd}».`, true); $(cmd).value = v; $(cmd).dispatchEvent(new Event("change")); return avvisa(`${cmd} = ${fmt(v)} m.`); }
  if (cmd === "vista") return vista(arg.toLowerCase()) ? avvisa(`Vista ${arg}.`) : avvisa("Viste: alto, fronte, lato, 3d.", true);
  if (cmd === "adatta") return adatta();
  if (cmd === "layer") return fai(() => S.nuovoLayer(m(), arg), `Nuovo layer ${arg}.`);
  if (cmd === "nascondi" || cmd === "mostra") return fai(() => S.impostaLayer(m(), arg, { visibile: cmd === "mostra" }), `${arg}: ${cmd === "mostra" ? "visibile" : "nascosto"}.`);
  if (cmd === "edificio") { const [x = "5;5", y = "4", h = "3;3"] = resto; const lista = (s) => s.split(";").map(numero); return fai(() => S.griglia(m(), { lx: lista(x), ly: lista(y), h: lista(h) }), "Telaio di partenza creato: pilastri incastrati alla base."), adatta(); }
  if (cmd === "calcola") { if (arg) $("piano").value = String(numero(arg)); return calcola(); }
  if (cmd === "annulla") return annulla();
  if (cmd === "ripeti") return ripeti();
  if (cmd === "nuovo") return nuovo();
  if (cmd === "aiuto" || cmd === "?") return avvisa(AIUTO);
  avvisa(`Comando sconosciuto: «${parola}». Scrivi «aiuto».`, true);
}
$("riga3d").onsubmit = (ev) => { ev.preventDefault(); const c = $("comando"); comando(c.value); c.value = ""; };
function fine() { if (catena) { catena = null; elastico.visible = false; avvisa("Fine della sequenza."); disegna(); } }

// --- pulsanti e tastiera ---
function annulla() { if (storia.annulla()) { salvaMemoria(); selezione = null; ricostruisci(); avvisa("Annullato."); } else avvisa("Niente da annullare."); }
function ripeti() { if (storia.ripeti()) { salvaMemoria(); ricostruisci(); avvisa("Ripetuto."); } else avvisa("Niente da ripetere."); }
function nuovo() { storia.carica(S.nuovoModello()); selezione = null; catena = null; salvaMemoria(); ricostruisci(); avvisa("Foglio nuovo. Puoi annullare per tornare indietro."); }
$("annulla3d").onclick = annulla; $("ripeti3d").onclick = ripeti; $("nuovo3d").onclick = nuovo;
$("esempio3d").onclick = () => { storia.carica(S.nuovoModello()); fai(() => S.griglia(m(), {}), "Edificio di esempio: due campate per una, due piani. Prova a mandare al calcolo un telaio."); vista("3d"); };
$("esporta3d").onclick = () => {
  const url = URL.createObjectURL(new Blob([JSON.stringify(m(), null, 1)], { type: "application/json" }));
  Object.assign(document.createElement("a"), { href: url, download: "modello-3d.json" }).click();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
};
$("importa3d").onchange = async (ev) => {
  const f = ev.target.files[0]; if (!f) return;
  try { const d = JSON.parse(await f.text()); if (!Array.isArray(d.nodi) || !Array.isArray(d.elementi) || !Array.isArray(d.layers)) throw new Error(); d.carichi ??= []; d.contatore ??= { N: d.nodi.length, E: d.elementi.length }; storia.carica(d); selezione = null; salvaMemoria(); ricostruisci(); adatta(); avvisa(`Caricato ${f.name}.`); }
  catch { avvisa("Il file non è un modello 3D di TraveMaestra.", true); }
  ev.target.value = "";
};
$("nuovoLayer").onsubmit = (ev) => { ev.preventDefault(); const i = ev.target.elements.nome; fai(() => S.nuovoLayer(m(), i.value), `Nuovo layer ${i.value}.`); i.value = ""; };
function calcola() {
  const y = numero($("piano").value);
  try { const script = S.scriptTelaio(m(), y, `Telaio y = ${fmt(y)} m dallo spazio 3D`); localStorage.setItem("script", script); location.href = "./"; }
  catch (e) { avvisa(e.message, true); }
}
$("calcola3d").onclick = calcola;
for (const id of ["quota", "passo"]) $(id).addEventListener("change", rifaiGriglia);
$("sezione").replaceChildren(...S.SEZIONI.map((s) => new Option(s, s))); $("sezione").value = "IPE 270";

addEventListener("keydown", (ev) => {
  const scrive = ev.target.matches("input, textarea, select");
  if ((ev.ctrlKey || ev.metaKey) && ev.key.toLowerCase() === "z" && !scrive) { ev.preventDefault(); return annulla(); }
  if ((ev.ctrlKey || ev.metaKey) && ev.key.toLowerCase() === "y" && !scrive) { ev.preventDefault(); return ripeti(); }
  if (ev.key === "Escape") { fine(); if (scrive) ev.target.blur(); return; }
  if (scrive) return;
  if (ev.key === "Enter") return fine();
  if (ev.key === "Delete" && selezione?.tipo === "elemento") { const id = selezione.id; selezione = null; return fai(() => S.elimina(m(), [id]), `Tolta l'asta ${id}.`); }
  const scorciatoie = { s: "seleziona", t: "trave", p: "pilastro", d: "controvento", v: "vincolo", c: "carico" };
  if (scorciatoie[ev.key.toLowerCase()] && !ev.ctrlKey && !ev.metaKey && !ev.altKey) return scegli(scorciatoie[ev.key.toLowerCase()]);
  if (ev.key.toLowerCase() === "f") return adatta();
  if (ev.key.length === 1 && /[\d@\-a-z]/i.test(ev.key) && !ev.ctrlKey && !ev.metaKey && !ev.altKey) $("comando").focus();   // come in AutoCAD: si scrive subito nella riga di comando
});

// --- disegno ---
let attesa = false;
function disegna() { if (attesa) return; attesa = true; requestAnimationFrame(() => { attesa = false; renderer.render(scena, camera); }); }
new ResizeObserver(() => {
  const w = contenitore.clientWidth, h = contenitore.clientHeight; if (!w || !h) return;
  renderer.setSize(w, h); camera.aspect = w / h; camera.updateProjectionMatrix(); disegna();
}).observe(contenitore);
matchMedia("(prefers-color-scheme: dark)").addEventListener("change", rifaiGriglia);

rifaiGriglia(); ricostruisci(); if (m().elementi.length) adatta(); scegli("seleziona");
globalThis.spazio = { modello: m, comando };   // per le prove automatiche
