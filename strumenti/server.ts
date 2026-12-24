// Server locale per sviluppo: serve solo i file del repository, solo su questo computer.
const radice = new URL("../", import.meta.url);
const tipi: Record<string, string> = {
  html: "text/html; charset=utf-8", js: "text/javascript; charset=utf-8", css: "text/css; charset=utf-8",
  py: "text/plain; charset=utf-8", json: "application/json", svg: "image/svg+xml", png: "image/png", webmanifest: "application/manifest+json",
};
const porta = Number(Deno.args[0] ?? 8123);   // per un secondo server: deno run ... strumenti/server.ts 8124
Deno.serve({ hostname: "127.0.0.1", port: porta }, async (r) => {
  let p = decodeURIComponent(new URL(r.url).pathname);
  if (p.endsWith("/")) p += "index.html";
  const file = new URL("." + p, radice);
  const tipo = tipi[p.split(".").pop() ?? ""];
  if (!tipo || !file.href.startsWith(radice.href) || p.includes("/.")) return new Response("Non trovato", { status: 404 });
  try {
    return new Response(await Deno.readFile(file), { headers: { "content-type": tipo, "cache-control": "no-store" } });
  } catch {
    return new Response("Non trovato", { status: 404 });
  }
});
