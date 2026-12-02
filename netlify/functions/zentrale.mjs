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
  if (req.method === "PUT") {
    const id = new URL(req.url).searchParams.get("id");
    if (!id) return json(400, { ok: false, error: "id fehlt" });
    const old = await store.get(id, { type: "json" });
    if (!old) return json(404, { ok: false, error: "Eintrag nicht gefunden" });
    let d;
    try {
      d = await req.json();
    } catch {
      return json(400, { ok: false, error: "Ungültige Daten" });
    }
    const clip = (v, n) => String(v ?? "").trim().slice(0, n);
    const next = {
      ...old,
      name: clip(d.name ?? old.name, 30),
      rsvp: typeof d.rsvp === "boolean" ? d.rsvp : old.rsvp,
      tel: clip(d.tel ?? old.tel, 40),
      note: clip(d.note ?? old.note, 600),
      edited: new Date().toISOString(),
    };
    if (next.name.length < 2) return json(400, { ok: false, error: "Name fehlt" });
    await store.setJSON(id, next);
    return json(200, { ok: true, item: { id, ...next } });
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
