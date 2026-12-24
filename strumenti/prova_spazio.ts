// deno run strumenti/prova_spazio.ts
import * as S from "../app/spazio_modello.js";
const ok = (v: unknown, msg: string) => { if (!v) throw new Error(msg); };
const uguale = (a: unknown, b: unknown, msg = "") => { if (JSON.stringify(a) !== JSON.stringify(b)) throw new Error(`${msg}: ${JSON.stringify(a)} invece di ${JSON.stringify(b)}`); };
const errore = (f: () => unknown, testo: string) => { try { f(); } catch (e) { ok(String((e as Error).message).includes(testo), `messaggio sbagliato: ${(e as Error).message}`); return; } throw new Error("doveva fallire: " + testo); };

// punti scritti a mano
uguale(S.leggiPunto("5,0,3"), { x: 5, y: 0, z: 3 }, "stile AutoCAD");
uguale(S.leggiPunto("2,5 0 3"), { x: 2.5, y: 0, z: 3 }, "virgola decimale");
uguale(S.leggiPunto("2,5; -1; 0,5"), { x: 2.5, y: -1, z: 0.5 }, "punto e virgola");
uguale(S.leggiPunto("@1,0,0", { x: 2, y: 2, z: 2 }), { x: 3, y: 2, z: 2 }, "relativo");
uguale(S.leggiPunto("4,2"), { x: 4, y: 2, z: 0 }, "due coordinate");
ok(S.leggiPunto("ciao") === null && S.leggiPunto("@1,0,0") === null && S.leggiPunto("1,2,3,4") === null, "testo non valido");

// aste, nodi condivisi, tipi e layer
const m = S.nuovoModello();
const p = S.asta(m, { x: 0, y: 0, z: 0 }, { x: 0, y: 0, z: 3 });
const t = S.asta(m, { x: 0, y: 0, z: 3 }, { x: 5, y: 0, z: 3 });
uguale([p.tipo, p.layer, t.tipo, t.layer], ["pilastro", "Pilastri", "trave", "Travi"], "tipo dal verso");
uguale(m.nodi.length, 3, "il nodo in comune non si duplica");
errore(() => S.asta(m, { x: 5, y: 0, z: 3 }, { x: 0, y: 0, z: 3 }), "Esiste già");
errore(() => S.asta(m, { x: 1, y: 1, z: 1 }, { x: 1, y: 1, z: 1 }), "lunghezza nulla");
errore(() => S.asta(m, { x: 0, y: 0, z: 0 }, { x: 1, y: 0, z: 0 }, { layer: "Architettonico" }), "bloccato");
ok(Math.abs(S.lunghezza(m, t) - 5) < 1e-12, "lunghezza");

// carichi, vincoli e script per il motore
S.caricoDistribuito(m, t.id, 20);
errore(() => S.caricoDistribuito(m, t.id, 0), "diverso da zero");
errore(() => S.scriptTelaio(m, 0), "non ha vincoli");
S.vincola(m, S.trovaNodo(m, { x: 0, y: 0, z: 0 })!.id, "incastro");
S.asta(m, { x: 5, y: 0, z: 0 }, { x: 5, y: 0, z: 3 });
S.vincola(m, S.trovaNodo(m, { x: 5, y: 0, z: 0 })!.id, "cerniera");
const s = S.scriptTelaio(m, 0, "Portale");
for (const r of ['m = Modello("Portale")', 'e2 = m.asta((0, 3), (5, 3), "IPE 270")', "m.carico_distribuito(e2, -20)", 'm.vincolo((0, 0), "incastro")', 'm.vincolo((5, 0), "cerniera")']) ok(s.includes(r), "nello script manca: " + r);
errore(() => S.scriptTelaio(m, 4), "Nessuna asta");

// eliminazione: via l'asta e il suo carico, restano i nodi vincolati
S.elimina(m, [t.id]);
ok(!S.elemento(m, t.id) && m.carichi.length === 0, "asta e carico tolti");
uguale(m.nodi.length, 4, "i nodi in testa ai pilastri restano");

// annulla e ripeti
const st = S.storia(S.nuovoModello());
st.fai((mm) => S.asta(mm, { x: 0, y: 0, z: 0 }, { x: 4, y: 0, z: 0 }));
st.fai((mm) => S.asta(mm, { x: 4, y: 0, z: 0 }, { x: 8, y: 0, z: 0 }));
errore(() => st.fai((mm) => { S.asta(mm, { x: 8, y: 0, z: 0 }, { x: 9, y: 0, z: 0 }); throw new Error("a metà"); }), "a metà");
uguale(st.modello.elementi.length, 2, "un errore a metà non lascia tracce");
st.annulla(); uguale(st.modello.elementi.length, 1, "annulla");
st.ripeti(); uguale(st.modello.elementi.length, 2, "ripeti");

// edificio di partenza: 3x2 fili, 2 piani
const g = S.nuovoModello();
S.griglia(g, { lx: [5, 5], ly: [4], h: [3, 3] });
uguale(g.elementi.filter((e) => e.tipo === "pilastro").length, 12, "pilastri");
uguale(g.elementi.filter((e) => e.tipo === "trave").length, 2 * (2 * 2 + 3 * 1), "travi");
uguale(S.pianiY(g), [0, 4], "telai piani");
ok(S.scriptTelaio(g, 4).includes('m.vincolo((10, 0), "incastro")'), "telaio estratto");

// layer
S.nuovoLayer(g, "Impianti");
errore(() => S.nuovoLayer(g, "Impianti"), "esiste già");
uguale(S.impostaLayer(g, "Pilastri", { visibile: false }).length, 12, "elementi del layer");
console.log("spazio 3D: tutto a posto");
