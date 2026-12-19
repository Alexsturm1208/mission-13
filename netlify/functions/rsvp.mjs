// Speichert eine Anmeldung aus dem Spiel im Netlify-Speicher (Blobs).
import { getStore } from "@netlify/blobs";

const CORS = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Methods": "POST, OPTIONS",
  "Access-Control-Allow-Headers": "Content-Type",
};
const json = (status, body) =>
  new Response(JSON.stringify(body), { status, headers: { ...CORS, "Content-Type": "application/json" } });
const clip = (v, n) => String(v ?? "").trim().slice(0, n);
const int = (v, max) => Math.max(0, Math.min(max, Math.round(Number(v) || 0)));

export default async (req, context) => {
  if (req.method === "OPTIONS") return new Response(null, { status: 204, headers: CORS });
  if (req.method !== "POST") return json(405, { ok: false, error: "Nur POST erlaubt" });

  let d;
  try {
    d = await req.json();
  } catch {
    return json(400, { ok: false, error: "Ungültige Daten" });
  }
  if (clip(d.website, 100)) return json(200, { ok: true }); // Spam-Falle: echte Spieler füllen das nie aus

  const entry = {
    name: clip(d.name, 30),
    rsvp: d.rsvp === true || d.rsvp === "Ja",
    tel: clip(d.tel, 40),
    note: clip(d.note, 600),
    seconds: int(d.seconds, 24 * 3600),
    fails: int(d.fails, 999),
    hints: int(d.hints, 99),
    ts: new Date().toISOString(),
    // Zur Absicherung gegen gefälschte Anmeldungen: IP und ungefährer Ort (aus der IP, kein GPS)
    ip: clip(context?.ip, 64),
    ort: clip(
      [context?.geo?.city, context?.geo?.subdivision?.name, context?.geo?.country?.code].filter(Boolean).join(", "),
      120
    ),
  };
  if (entry.name.length < 2) return json(400, { ok: false, error: "Name fehlt" });

  const id = `${Date.now()}-${Math.random().toString(36).slice(2, 8)}`;
  await getStore({ name: "anmeldungen", consistency: "strong" }).setJSON(id, entry);
  // Rückmeldung nur mit den eigenen Daten des Absenders (zur Kontrolle)
  return json(200, { ok: true, erfasst: { ip: entry.ip ? "ja" : "nein", ort: entry.ort || "" } });
};

export const config = { path: "/api/rsvp" };
