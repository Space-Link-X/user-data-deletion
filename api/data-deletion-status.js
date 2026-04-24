import { enableCors } from "../lib/cors";
import { decode } from "../lib/encode";
import { redis } from "../lib/redis";

export default async function handler(req, res) {
  if (enableCors(req, res)) return;

  const { code } = req.query;

  const d = decode(code);
  const data = await redis.get(`caseb:${d.id}`);

  const elapsed = Date.now() - data.created_at;
  const progress = Math.min(100, Math.floor(elapsed / 120));

  return res.json({
    progress,
    step: progress < 100 ? "Processing..." : "Completed"
  });
}
