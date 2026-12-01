import {
  normalize, hashIp, clientIp,
  getTotal, incrTotal, seenRecently, rateLimit
} from "../lib/store.js";

const MOTIFS = new Set([
  "S1", "S2", "S3", "FAU", "PHISH", "CHI", "MUSK", "OFF", "U1", "U2", "inconnu"
]);

function cors(res) {
  res.setHeader("Access-Control-Allow-Origin", "*");
  res.setHeader("Access-Control-Allow-Methods", "GET,POST,OPTIONS");
  res.setHeader("Access-Control-Allow-Headers", "Content-Type");
  res.setHeader("Cache-Control", "no-store");
}

export default async function handler(req, res) {
  cors(res);

  if (req.method === "OPTIONS") return res.status(204).end();

  if (req.method === "GET") {
    const numero = normalize(req.query.numero);
    if (!numero) return res.status(400).json({ error: "numero_invalide" });
    const total = await getTotal(numero);
    return res.status(200).json({ numero, total });
  }

  if (req.method === "POST") {
    const ip = clientIp(req);

    const allowed = await rateLimit(ip, 80);
    if (!allowed) {
      return res.status(429).json({ error: "trop_de_requetes" });
    }

    const body = typeof req.body === "string" ? JSON.parse(req.body || "{}") : (req.body || {});
    const numero = normalize(body.numero);
    if (!numero) return res.status(400).json({ error: "numero_invalide" });

    const motif = MOTIFS.has(body.motif) ? body.motif : "inconnu";
    const niveau = [1, 2, 3].includes(Number(body.niveau)) ? Number(body.niveau) : 1;

    const force = req.query.force === "1";
    const iph = hashIp(ip);

    let counted = true;
    if (!force) {
      const already = await seenRecently(numero, iph);
      if (already) counted = false;
    }

    const total = counted ? await incrTotal(numero) : await getTotal(numero);

    return res.status(200).json({ numero, total, counted, motif, niveau });
  }

  res.setHeader("Allow", "GET,POST,OPTIONS");
  return res.status(405).json({ error: "methode_non_supportee" });
  }
