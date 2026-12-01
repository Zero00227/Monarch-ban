import { top } from "../lib/store.js";

function cors(res) {
  res.setHeader("Access-Control-Allow-Origin", "*");
  res.setHeader("Access-Control-Allow-Methods", "GET,OPTIONS");
  res.setHeader("Cache-Control", "no-store");
}

export default async function handler(req, res) {
  cors(res);
  if (req.method === "OPTIONS") return res.status(204).end();
  if (req.method !== "GET") return res.status(405).json({ error: "methode_non_supportee" });

  const limite = Number(req.query.limite) || 20;
  const rows = await top(limite);

  const somme = rows.reduce((a, r) => a + r.total, 0);

  return res.status(200).json({
    top: rows,
    affiches: rows.length,
    cumul: somme,
    horodatage: new Date().toISOString()
  });
}
