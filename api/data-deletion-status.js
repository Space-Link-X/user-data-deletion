import { redis } from "../lib/redis";
import { decode } from "../lib/encode";

export default async function handler(req, res) {
  const { code } = req.query;

  const decoded = decode(code);
  if (!decoded) return res.status(400).json({ error: "Invalid code" });

  const data = await redis.get(`caseb:${decoded.id}`);
  if (!data) return res.status(404).json({ error: "Not found" });

  const elapsed = Date.now() - data.created_at;

  let progress = Math.min(100, Math.floor(elapsed / 120));
  let step = "Processing";

  if (progress > 80) step = "Finalizing";
  if (progress === 100) step = "Completed";

  return res.json({ progress, step });
}
