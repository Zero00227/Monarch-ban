import { normalize } from "../lib/store.js";

const CACHE_TTL = 6 * 3600;
const UA = "Mozilla/5.0 (Linux; Android 13) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/120.0 Mobile Safari/537.36";

function cors(res) {
  res.setHeader("Access-Control-Allow-Origin", "*");
  res.setHeader("Access-Control-Allow-Methods", "GET,OPTIONS");
  res.setHeader("Access-Control-Allow-Headers", "Content-Type");
  res.setHeader("Cache-Control", "no-store");
}

export default async function handler(req, res) {
  cors(res);
  if (req.method === "OPTIONS") return res.status(204).end();
  if (req.method !== "GET") return res.status(405).json({ error: "methode_non_supportee" });

  const numero = normalize(req.query.numero);
  if (!numero) return res.status(400).json({ error: "numero_invalide" });

  const t0 = Date.now();
  let registered = null;
  let note = "indetermine";

  try {
    const r = await fetch("https://wa.me/" + numero, {
      redirect: "manual",
      headers: { "User-Agent": UA, "Accept-Language": "fr,en;q=0.8" },
      signal: AbortSignal.timeout(6000)
    });

    if (r.status >= 300 && r.status < 400) {
      registered = true;
      note = "redirection_vers_api";
    } else if (r.status === 200) {
      const html = (await r.text()).toLowerCase();
      if (html.includes("invalid") || html.includes("not on whatsapp")) {
        registered = false;
        note = "numero_invalide";
      } else if (html.includes("continue to chat") || html.includes("chat on whatsapp")) {
        registered = true;
        note = "page_de_contact";
      }
    } else if (r.status === 404) {
      registered = false;
      note = "introuvable";
    }
  } catch (e) {
    note = e?.name === "TimeoutError" ? "delai_depasse" : "erreur_reseau";
  }

  return res.status(200).json({
    numero,
    registered,
    name: "",
    note,
    ms: Date.now() - t0,
    cache: CACHE_TTL
  });
}
