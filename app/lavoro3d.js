// Vista 3D del progetto per piani: pilastri, travi e solai come solidi, colorati per tipo; clic per selezionare.
import * as THREE from "three";
import { OrbitControls } from "three/addons/controls/OrbitControls.js";
import * as P from "./progetto.js";

export const COLORI = { pilastro: 0xe0a43a, trave: 0x2aa198, solaio: 0x8e7cc3, scelto: 0xff5c39, filo: 0x9aa9ad };

/** Crea una vista 3D dentro il contenitore. Restituisce { aggiorna(progetto, layer, scelto), adatta(), distruggi() }. */
export function creaVista3D(contenitore, { seleziona, sfondo = 0x151b1f } = {}) {
  const renderer = new THREE.WebGLRenderer({ antialias: true });
  renderer.setPixelRatio(Math.min(devicePixelRatio, 2));
  renderer.setClearColor(sfondo);
  contenitore.append(renderer.domElement);
  const scena = new THREE.Scene(), camera = new THREE.PerspectiveCamera(40, 1, 0.1, 2000);
  camera.up.set(0, 0, 1);
  const controlli = new OrbitControls(camera, renderer.domElement);
  controlli.addEventListener("change", disegna);
  scena.add(new THREE.HemisphereLight(0xffffff, 0x404850, 2.2));
  const sole = new THREE.DirectionalLight(0xffffff, 1.4); sole.position.set(30, -40, 60); scena.add(sole);
  const gruppo = new THREE.Group(); scena.add(gruppo);
  let griglia = null, prima = true, attesa = false;

  function disegna() { if (attesa) return; attesa = true; requestAnimationFrame(() => { attesa = false; renderer.render(scena, camera); }); }
  function adatta() { const w = contenitore.clientWidth || 600, h = contenitore.clientHeight || 400; renderer.setSize(w, h); camera.aspect = w / h; camera.updateProjectionMatrix(); disegna(); }
  const materiale = (colore, trasparente, attenuato) => new THREE.MeshStandardMaterial({ color: colore, roughness: 0.65, metalness: 0.05, transparent: !!(trasparente || attenuato), opacity: attenuato ? 0.18 : trasparente ? 0.45 : 1 });
  const bordo = (mesh) => { const l = new THREE.LineSegments(new THREE.EdgesGeometry(mesh.geometry), new THREE.LineBasicMaterial({ color: 0x0d1114, transparent: true, opacity: 0.55 })); mesh.add(l); };

  function aggiorna(p, layer = {}, scelto = null, disciplina = "misto") {
    const fuori = (e) => disciplina !== "misto" && (e.materiale ?? "ca") !== disciplina;
    gruppo.clear();
    const vede = (k) => layer[k] !== false;
    const box = new THREE.Box3();
    if (vede("pilastri")) for (const c of p.pilastri) {
      const f = P.filo(p, c.filo), z0 = P.pianoSotto(p, c.piano).quota, z1 = P.piano(p, c.piano).quota;
      const s = P.sezioneElemento(p, c);
      const m = new THREE.Mesh(new THREE.BoxGeometry(s.b / 100, s.h / 100, z1 - z0), materiale(c.id === scelto ? COLORI.scelto : COLORI.pilastro, false, fuori(c)));
      m.position.set(f.x, f.y, (z0 + z1) / 2); m.userData.id = c.id; bordo(m); gruppo.add(m);
    }
    if (vede("travi")) for (const t of p.travi) {
      const A = P.filo(p, t.a), B = P.filo(p, t.b), z = P.piano(p, t.piano).quota, L = Math.hypot(B.x - A.x, B.y - A.y);
      const s = P.sezioneElemento(p, t);
      const m = new THREE.Mesh(new THREE.BoxGeometry(L, s.b / 100, s.h / 100), materiale(t.id === scelto ? COLORI.scelto : COLORI.trave, false, fuori(t)));
      m.position.set((A.x + B.x) / 2, (A.y + B.y) / 2, z - s.h / 200); m.rotation.z = Math.atan2(B.y - A.y, B.x - A.x); m.userData.id = t.id; bordo(m); gruppo.add(m);
    }
    if (vede("solai")) for (const s of p.solai) {
      const z = P.piano(p, s.piano).quota, sp = 0.24;
      const m = new THREE.Mesh(new THREE.BoxGeometry(s.x1 - s.x0, s.y1 - s.y0, sp), materiale(s.id === scelto ? COLORI.scelto : COLORI.solaio, true));
      m.position.set((s.x0 + s.x1) / 2, (s.y0 + s.y1) / 2, z - sp / 2); m.userData.id = s.id; gruppo.add(m);
    }
    if (vede("fili")) {
      const zMax = Math.max(...p.piani.map((x) => x.quota), 3);
      const pos = p.fili.flatMap((f) => [f.x, f.y, -0.5, f.x, f.y, zMax + 0.8]);
      const g = new THREE.BufferGeometry(); g.setAttribute("position", new THREE.Float32BufferAttribute(pos, 3));
      gruppo.add(new THREE.LineSegments(g, new THREE.LineDashedMaterial({ color: COLORI.filo, dashSize: 0.3, gapSize: 0.2, transparent: true, opacity: 0.5 })).computeLineDistances());
    }
    box.setFromObject(gruppo);
    if (box.isEmpty()) box.set(new THREE.Vector3(0, 0, 0), new THREE.Vector3(10, 8, 3));
    if (griglia) scena.remove(griglia);
    const c = box.getCenter(new THREE.Vector3()), d = box.getSize(new THREE.Vector3()), r = Math.max(d.x, d.y, d.z, 5);
    griglia = new THREE.GridHelper(Math.ceil(r * 2.5), Math.ceil(r * 2.5), 0x3a464c, 0x252e33);
    griglia.rotation.x = Math.PI / 2; griglia.position.set(Math.round(c.x), Math.round(c.y), 0); scena.add(griglia);
    if (prima) { prima = false; controlli.target.copy(c); camera.position.set(c.x + r * 1.4, c.y - r * 1.9, c.z + r * 1.2); controlli.update(); }
    disegna();
  }
  // clic senza trascinare: selezione
  const raggio = new THREE.Raycaster(), ndc = new THREE.Vector2();
  let giu = null;
  renderer.domElement.addEventListener("pointerdown", (e) => { giu = [e.clientX, e.clientY]; });
  renderer.domElement.addEventListener("pointerup", (e) => {
    if (!giu || Math.hypot(e.clientX - giu[0], e.clientY - giu[1]) > 4) return;
    const r = renderer.domElement.getBoundingClientRect();
    ndc.set(((e.clientX - r.left) / r.width) * 2 - 1, -((e.clientY - r.top) / r.height) * 2 + 1);
    raggio.setFromCamera(ndc, camera);
    const colpo = raggio.intersectObjects(gruppo.children, false).find((h) => h.object.userData.id);
    seleziona?.(colpo?.object.userData.id ?? null);
  });
  const osserva = new ResizeObserver(adatta); osserva.observe(contenitore);
  adatta();
  return { aggiorna, adatta, distruggi: () => { osserva.disconnect(); controlli.dispose(); renderer.dispose(); renderer.domElement.remove(); } };
}
