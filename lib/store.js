import { Redis } from "@upstash/redis";
import { createHash } from "node:crypto";

const URL = process.env.UPSTASH_REDIS_REST_URL;
const TOKEN = process.env.UPSTASH_REDIS_REST_TOKEN;

const redis = URL && TOKEN ? new Redis({ url: URL, token: TOKEN }) : null;

const memTotal = new Map();
const memSeen = new Map();
const memZ = new Map();
const memRl = new Map();

const ZKEY = "mb:z";
const SEEN_TTL = 6 * 3600;
const RL_TTL = 3600;

const totalKey = (n) => "mb:total:" + n;
const seenKey = (n, ip) => "mb:seen:" + n + ":" + ip;
const rlKey = (ip) => "mb:rl:" + ip;

export function normalize(raw) {
  const d = String(raw || "").replace(/\D/g, "");
  if (d.length < 6 || d.length > 15) return null;
  return d;
}

export function hashIp(ip) {
  const salt = process.env.IP_SALT || "monarque";
  return createHash("sha256").update(salt + "|" + (ip || "0")).digest("hex").slice(0, 16);
}

export async function getTotal(numero) {
  if (redis) {
    const v = await redis.get(totalKey(numero));
    return Number(v) || 0;
  }
  return memTotal.get(numero) || 0;
}

export async function incrTotal(numero) {
  if (redis) {
    const n = await redis.incr(totalKey(numero));
    await redis.zincrby(ZKEY, 1, numero);
    return Number(n);
  }
  const n = (memTotal.get(numero) || 0) + 1;
  memTotal.set(numero, n);
  memZ.set(numero, (memZ.get(numero) || 0) + 1);
  return n;
}

export async function seenRecently(numero, ip) {
  const k = seenKey(numero, ip);
  if (redis) {
    const res = await redis.set(k, "1", { nx: true, ex: SEEN_TTL });
    return res === null;
  }
  const until = memSeen.get(k);
  const now = Date.now();
  if (until && until > now) return true;
  memSeen.set(k, now + SEEN_TTL * 1000);
  return false;
}

export async function rateLimit(ip, max = 80) {
  if (!ip) return true;
  const k = rlKey(ip);
  if (redis) {
    const n = await redis.incr(k);
    if (n === 1) await redis.expire(k, RL_TTL);
    return n <= max;
  }
  const now = Date.now();
  const cell = memRl.get(k);
  if (!cell || cell.exp < now) {
    memRl.set(k, { n: 1, exp: now + RL_TTL * 1000 });
    return true;
  }
  cell.n += 1;
  return cell.n <= max;
}

export async function top(limit = 20) {
  const cap = Math.min(Math.max(limit, 1), 100);
  if (redis) {
    const rows = await redis.zrange(ZKEY, 0, cap - 1, { rev: true, withScores: true });
    const out = [];
    for (let i = 0; i < rows.length; i += 2) {
      out.push({ numero: rows[i], total: Number(rows[i + 1]) });
    }
    return out;
  }
  return [...memZ.entries()]
    .sort((a, b) => b[1] - a[1])
    .slice(0, cap)
    .map(([numero, total]) => ({ numero, total }));
}

export function clientIp(req) {
  const fwd = req.headers["x-forwarded-for"];
  if (typeof fwd === "string" && fwd.length) return fwd.split(",")[0].trim();
  if (Array.isArray(fwd) && fwd.length) return fwd[0];
  return req.socket?.remoteAddress || "";
                                }
