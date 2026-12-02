// Liefert alle Anmeldungen an die Auswertungsseite – nur mit Passwort.
// Das Passwort liegt in der Netlify-Umgebungsvariable ZENTRALE_PASSWORT.
import { getStore } from "@netlify/blobs";
import { timingSafeEqual } from "node:crypto";

const json = (status, body) =>
  new Response(JSON.stringify(body), {
    status,
    headers: { "Content-Type": "application/json", "Cache-Control": "no-store" },
  });

const same = (a, b) => {
  const x = Buffer.from(String(a)), y = Buffer.from(String(b));
  return x.length === y.length && timingSafeEqual(x, y);
};

export default async (req) => {
  const secret = Netlify.env.get("ZENTRALE_PASSWORT");
  if (!secret) return json(503, { ok: false, error: "Passwort ist in Netlify noch nicht eingerichtet." });
  if (!same(req.headers.get("x-passwort") || "", secret)) {
    await new Promise((r) => setTimeout(r, 600)); // bremst Rate-Versuche
    return json(401, { ok: false, error: "Falsches Passwort" });
  }

  const store = getStore({ name: "anmeldungen", consistency: "strong" });

  if (req.method === "DELETE") {
    const id = new URL(req.url).searchParams.get("id");
    if (!id) return json(400, { ok: false, error: "id fehlt" });
    await store.delete(id);
    return json(200, { ok: true });
  }
  if (req.method !== "GET") return json(405, { ok: false, error: "Methode nicht erlaubt" });

  const { blobs } = await store.list();
  const items = (
    await Promise.all(blobs.map(async (b) => ({ id: b.key, ...(await store.get(b.key, { type: "json" })) })))
  ).filter((e) => e && e.name);
  items.sort((a, b) => (a.ts < b.ts ? 1 : -1));
  return json(200, { ok: true, items });
};

export const config = { path: "/api/zentrale" };
