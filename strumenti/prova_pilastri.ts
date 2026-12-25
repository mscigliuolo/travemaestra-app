// deno run strumenti/prova_pilastri.ts — pilastri in c.a., NTC 2018. Soluzioni note: conti a mano qui nei commenti.
import { alfaDeviata, dominioMN, pilastroCA, pressoflessione, svgDominio } from "../app/verifiche_pilastri.js";
import { flessione } from "../app/verifiche_ca.js";
import { secondoOrdine, viscosita } from "../app/secondo_ordine.js";
const ok = (v: unknown, m: string) => { if (!v) throw new Error(m); };
const vicino = (a: number, b: number, t: number, m: string) => ok(Math.abs(a - b) <= t, `${m}: ${a} invece di ${b}`);

// Sezione 300 × 300, C25/30 (fcd = 0,85·25/1,5 = 14,1667), B450C (fyd = 450/1,15 = 391,304, Es = 200 000).
// 3 φ16 per lato, sopra e sotto: As = 3·π·16²/4 = 603,186 mm² a y = 50 e 250 mm; As fyd = 236 029,6 N.
const A3 = 3 * Math.PI * 64, sez = { b: 300, h: 300, strati: [{ y: 50, As: A3 }, { y: 250, As: A3 }] };
// NEd = 500 kN. Con entrambe le armature snervate: 0,8·300·14,1667 x = 3400 x = 500 000 → x = 147,059 mm.
// Controllo: ε sopra = 3,5·97,06/147,06 = 2,31 ‰ ≥ 1,957 ‰; ε sotto = −3,5·102,94/147,06 = −2,45 ‰: snervano entrambe.
// MRd = 500 000 × (150 − 0,4·147,059) + 2 × 236 029,6 × 100 = 45,588 + 47,206 = 92,794 kNm.
const r5 = pressoflessione({ ...sez, NEd: 500 });
vicino(r5.x, 147.0588, 1e-3, "asse neutro con NEd = 500");
vicino(r5.MRd, 92.794, 2e-3, "MRd con NEd = 500");
// Con NEd = 0 è una trave a doppia armatura: stesso MRd della funzione flessione delle travi (scritta a parte, momento attorno a d).
const r0 = pressoflessione({ ...sez, NEd: 0 }), fl = flessione({ b: 300, h: 300, d: 250, dp: 50, As: A3, Asp: A3 });
vicino(r0.MRd, fl.MRd, 1e-6, "NEd = 0 come la trave");
// Compressione massima: b h fcd + As σs(εc2): εc2 = 2 ‰ → σ = min(400; 391,3) = 391,3 → 1 275 000 + 472 059 = 1747,06 kN.
vicino(r5.Nmax, 1747.059, 1e-2, "NRd massimo");
vicino(r5.Nmin, -472.059, 1e-2, "trazione massima");
ok(pressoflessione({ ...sez, NEd: 1800 }).fuori && pressoflessione({ ...sez, NEd: -500 }).fuori, "fuori dai limiti");
// Sezione tutta compressa (NEd vicino al massimo): x > h, MRd piccolo e positivo, e continuità attorno a x = h.
const r16 = pressoflessione({ ...sez, NEd: 1600 });
ok(r16.tutta && r16.MRd > 0 && r16.MRd < r5.MRd, "sezione tutta compressa " + r16.MRd);
// Il dominio è continuo: con N appena sotto e sopra quello per x = h i momenti quasi coincidono.
const sopra = pressoflessione({ ...sez, NEd: 1200 }), sotto = pressoflessione({ ...sez, NEd: 1199 });
vicino(sopra.MRd, sotto.MRd, 0.2, "continuità del dominio");

// Esponente α (tabella del §4.1.2.3.4.2): 0,1 → 1; 0,4 → 1,25; 0,7 → 1,5; 0,85 → 1,75; 1 → 2; sotto 0,1 si tiene 1.
vicino(alfaDeviata(0.4), 1.25, 1e-12, "α 0,4"); vicino(alfaDeviata(0.85), 1.75, 1e-12, "α 0,85");
ok(alfaDeviata(0.05) === 1 && alfaDeviata(0.7) === 1.5 && alfaDeviata(1) === 2 && alfaDeviata(1.3) === 2, "α estremi");

// Pilastro 30 × 30, NEd = 500 kN, Mx = 20, My = 15 kNm, l0 = 3 m.
// As,min = max(0,1·500 000/391,304 = 127,8; 0,003·90 000 = 270) = 270 mm² → 4 φ12 = 452,4 mm² agli spigoli.
// c' = 30 + 8 + 6 = 44 mm; interasse 300 − 88 = 212 mm ≤ 300. e = max(3000/200 = 15; 20) = 20 mm → e NEd = 10 kNm < 20 e < 15.
// Per direzione 2 φ12 = 226,195 mm² a 44 e 256 mm, As fyd = 88 510,6 N. Entrambe snervate: x = 147,059;
// ε sopra 3,5·103,06/147,06 = 2,45 ‰, sotto −3,5·108,94/147,06 = −2,59 ‰. MRd = 45,588 + 2·88 510,6·106 = 45,588 + 18,764 = 64,353.
// ν = 500 000/(90 000·14,1667) = 0,39216 → α = 1 + 0,29216/0,6·0,5 = 1,24346.
// (20/64,353)^1,24346 + (15/64,353)^1,24346 = 0,23384 + 0,16351 = 0,3974.
const p = pilastroCA({ bx: 300, by: 300, NEd: 500, Mx: 20, My: 15, L0x: 3 });
ok(p.barre.n === 4 && p.barre.phi === 12, "barre " + JSON.stringify(p.barre));
vicino(p.Asmin, 270, 1e-9, "As,min");
vicino(p.verifiche[0].rx.MRd, 64.353, 2e-3, "MRd del pilastro");
vicino(p.verifiche[0].alfa, 1.24346, 1e-4, "α del pilastro");
vicino(p.indice, 0.3974, 1e-3, "indice di pressoflessione deviata");
// Snellezza: i = 300/√12 = 86,603 → λ = 3000/86,603 = 34,64; λlim = 25/√0,39216 = 39,92: niente secondo ordine.
vicino(p.lamX, 34.641, 1e-3, "snellezza"); vicino(p.lim, 39.922, 1e-3, "snellezza limite");
ok(!p.avvisi.some((a) => a.includes("Snellezza")), "nessun avviso di snellezza");
// Staffe: φ ≥ max(6; 12/4) → φ6; passo ≤ min(12·12 = 144; 250) → 140 mm.
ok(p.staffe.phi === 6 && p.staffe.s === 140, "staffe " + JSON.stringify(p.staffe));
// Eccentricità minima: pilastro poco compresso, NEd = 100 kN, l0 = 5 m → e = 25 mm → MEd = 2,5 kNm in ogni direzione.
// ν = 100/1275 = 0,0784 → λlim = 89,3 > λ = 57,7: niente secondo ordine.
const pc = pilastroCA({ bx: 300, by: 300, NEd: 100, L0x: 5 });
vicino(pc.verifiche[0].Mx, 2.5, 1e-9, "eccentricità minima"); vicino(pc.ex, 25, 1e-9, "e = l0/200"); ok(!pc.secondo.get(100).sx, "non snello");

// Secondo ordine (NTC [4.1.44], amplificazione (8.41b) di Cosenza-Manfredi-Pecce). 300 × 300, C25/30, NEd = 800 kN, l0 = 5 m, φ = 2.
// Ecm = 22 000·3,3^0,3 = 31 475,8; Ecd = Ecm/1,2 = 26 229,8; Ic = 300⁴/12 = 675·10⁶; EI = 0,3·26 229,8·675·10⁶/(1 + 1) = 2655,77 kNm².
// NB = π²·2655,77/25 = 1048,46 kN. M1 = 0,025·800 + 800·5/300 = 20 + 13,333 = 33,333; M = 33,333/(1 − 800/1048,46) = 140,66 kNm.
const so = secondoOrdine({ b: 300, h: 300, NEd: 800, M1: 20, l0: 5, cls: "C25/30", phi: 2 });
vicino(so.EI / 1e9, 2655.77, 1e-2, "EI nominale"); vicino(so.NB, 1048.46, 1e-2, "carico critico"); vicino(so.M, 140.663, 1e-2, "momento amplificato");
ok(secondoOrdine({ b: 300, h: 300, NEd: 1100, M1: 20, l0: 5, phi: 2 }).instabile, "oltre il carico critico");
// Nel pilastro: λ = 57,7 > λlim = 25/√(800/1275) = 31,56 → stesso momento con φ = 2; troppo grande per la sezione.
const ps = pilastroCA({ bx: 300, by: 300, NEd: 800, L0x: 5, phi: 2 });
vicino(ps.verifiche[0].Mx, 140.663, 1e-2, "momento del secondo ordine nel pilastro"); ok(!ps.regge && ps.avvisi.some((a) => a.includes("snello")), "pilastro snello");
// Viscosità, Tab. 11.2.VII (55 %): h0 = 2·90 000/1200 = 150 mm, t0 = 30 giorni → 2,6.
// Tab. 11.2.VI (75 %), h0 = 225, t0 = 10: a 7 giorni (2,7 + 2,5)/2 = 2,6; a 15 giorni (2,4 + 2,2)/2 = 2,3; 2,6 − 0,3·3/8 = 2,4875.
vicino(viscosita({ h0: 150, t0: 30, umidita: 55 }), 2.6, 1e-12, "φ dalla tabella"); vicino(viscosita({ h0: 225, t0: 10, umidita: 75 }), 2.4875, 1e-12, "φ interpolato");
vicino(viscosita({ h0: 50, t0: 100, umidita: 55 }), 2.5, 1e-12, "bordo della tabella"); vicino(ps.phi, 2, 0, "φ dato");
vicino(pilastroCA({ bx: 300, by: 300, NEd: 800, L0x: 5 }).phi, 2.6, 1e-12, "φ predefinito");
// Momento grande: le barre crescono finché l'indice scende sotto 1.
const pg = pilastroCA({ bx: 300, by: 300, NEd: 500, Mx: 80, My: 60, L0x: 3 });
ok(pg.regge && pg.indice <= 1 && pg.barre.As > p.barre.As, "progetto con momento grande " + JSON.stringify(pg.barre) + " " + pg.indice);
// Compressione minima con trazione: verificata anche lei.
const pt = pilastroCA({ bx: 300, by: 300, NEd: 500, Nmin: -50, Mx: 20, L0x: 3 });
ok(pt.verifiche.length === 2 && pt.verifiche[1].N === -50, "due sforzi normali");
// Taglio con le staffe dei pilastri: VEd = 60 kN in x → verifica presente e sotto 1.
const pv = pilastroCA({ bx: 300, by: 300, NEd: 500, Mx: 20, Vx: 60, L0x: 3 });
ok(pv.taglioX && pv.taglioX.sfruttamento < 1 && !pv.taglioY, "taglio");
// Dominio M-N: estremi −472,06 e 1747,06 kN con M = 0; il massimo sta fra i due; i punti coincidono con pressoflessione.
const dom = dominioMN({ ...sez, punti: 20 });
vicino(dom[0][0], -472.059, 1e-2, "inizio del dominio"); vicino(dom.at(-1)[0], 1747.059, 1e-2, "fine del dominio");
ok(dom[0][1] === 0 && dom.at(-1)[1] === 0 && dom.length === 21, "estremi del dominio a M = 0");
const k = 5, Nk = dom[k][0]; vicino(dom[k][1], pressoflessione({ ...sez, NEd: Nk }).MRd, 1e-9, "punto del dominio");
const mMax = Math.max(...dom.map((p) => p[1])); ok(mMax >= r5.MRd - 1e-9 && mMax > r0.MRd, "il massimo è con compressione");
ok(svgDominio(dom, [{ N: 500, M: 50, dentro: true }]).startsWith("<svg") && svgDominio(dom, [{ N: 500, M: 50, dentro: true }]).includes("<circle"), "disegno del dominio");
console.log("pilastri: tutto a posto");
