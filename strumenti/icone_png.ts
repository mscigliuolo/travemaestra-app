// Disegna il logo (stesse forme di app/logo.svg, su 64 × 64) in PNG 192 e 512 per l'installazione.
// deno run --allow-write=app strumenti/icone_png.ts
const crc = (b: Uint8Array) => { let c = ~0; for (const x of b) { c ^= x; for (let k = 0; k < 8; k++) c = (c >>> 1) ^ (0xedb88320 & -(c & 1)); } return ~c >>> 0; };
const be = (n: number) => new Uint8Array([n >>> 24, (n >>> 16) & 255, (n >>> 8) & 255, n & 255]);
const pezzo = (tipo: string, dati: Uint8Array) => { const t = new TextEncoder().encode(tipo), td = new Uint8Array([...t, ...dati]); return new Uint8Array([...be(dati.length), ...td, ...be(crc(td))]); };
async function png(n: number, colore: (x: number, y: number) => number[]) {
  const righe = new Uint8Array(n * (n * 4 + 1));
  const S = 4; // campioni per lato, per bordi morbidi
  for (let y = 0; y < n; y++) for (let x = 0; x < n; x++) {
    const acc = [0, 0, 0, 0];
    for (let i = 0; i < S; i++) for (let j = 0; j < S; j++) { const c = colore(((x + (i + 0.5) / S) / n) * 64, ((y + (j + 0.5) / S) / n) * 64); for (let k = 0; k < 4; k++) acc[k] += c[k]; }
    const o = y * (n * 4 + 1) + 1 + x * 4; for (let k = 0; k < 4; k++) righe[o + k] = Math.round(acc[k] / (S * S));
  }
  const z = new Uint8Array(await new Response(new Blob([righe]).stream().pipeThrough(new CompressionStream("deflate"))).arrayBuffer());
  const ihdr = new Uint8Array([...be(n), ...be(n), 8, 6, 0, 0, 0]);
  return new Uint8Array([137, 80, 78, 71, 13, 10, 26, 10, ...pezzo("IHDR", ihdr), ...pezzo("IDAT", z), ...pezzo("IEND", new Uint8Array())]);
}
const hex = (h: string, a = 255) => [parseInt(h.slice(1, 3), 16), parseInt(h.slice(3, 5), 16), parseInt(h.slice(5, 7), 16), a];
const segmento = (x: number, y: number, ax: number, ay: number, bx: number, by: number) => { const dx = bx - ax, dy = by - ay, t = Math.max(0, Math.min(1, ((x - ax) * dx + (y - ay) * dy) / (dx * dx + dy * dy))); return Math.hypot(x - ax - t * dx, y - ay - t * dy); };
const triangolo = (x: number, y: number, cx: number) => y >= 26 && y <= 33 && Math.abs(x - cx) <= ((y - 26) / 7) * 4;
const freccia = (x: number, y: number, cx: number) => y >= 15 && y <= 18.5 && Math.abs(x - cx) <= ((18.5 - y) / 3.5) * 2.5;
const mista = (a: number[], b: number[], k: number) => a.map((v, n) => Math.round(v * (1 - k) + b[n] * k));
function logo(x: number, y: number) {
  const qx = Math.max(Math.abs(x - 32) - 18, 0), qy = Math.max(Math.abs(y - 32) - 18, 0);
  if (Math.hypot(qx, qy) > 14) return [0, 0, 0, 0];
  const fondo = hex("#1f2a30"), chiaro = hex("#e8eef0"), corallo = hex("#ff7a59");
  // carico distribuito
  if (x >= 12 && x <= 52 && Math.abs(y - 9) <= 0.8) return chiaro;
  for (const c of [16, 24, 32, 40, 48]) if ((Math.abs(x - c) <= 0.8 && y >= 9 && y <= 17) || freccia(x, y, c)) return chiaro;
  // trave e appoggi
  if (x >= 6 && x <= 58 && Math.abs(y - 23) <= 2.5) return hex("#f2b544");
  if (triangolo(x, y, 9) || triangolo(x, y, 55)) return hex("#94a3a9");
  // diagramma del momento sotto la trave: M13 26 q19 34 38 0
  const prof = (px: number) => { const s = (px - 13) / 38; return s >= 0 && s <= 1 ? 34 * s * (1 - s) : -1; };
  let d = Infinity; for (let k = 0; k <= 80; k++) { const s = k / 80; d = Math.min(d, Math.hypot(x - 13 - 38 * s, y - 26 - 34 * s * (1 - s))); }
  if (d <= 1.25) return corallo;
  const dentro = y >= 26 && y <= 26 + prof(x);
  if (dentro && [20, 26, 32, 38, 44].some((c) => Math.abs(x - c) <= 0.6)) return corallo;
  if (dentro) return mista(fondo, corallo, 0.25);
  return fondo;
}
for (const n of [192, 512]) Deno.writeFileSync(`app/icona-${n}.png`, await png(n, logo));
console.log("icone scritte");
