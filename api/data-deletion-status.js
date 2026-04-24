import { redis } from "../lib/redis";
import { decode } from "../lib/encode";

export default async function handler(req, res) {
  const { code } = req.query;

  const decoded = decode(code);
  if (!decoded) {
    return res.status(400).json({ error: "Invalid code" });
  }

  const key = `caseb:${decoded.id}`;
  let data = await redis.get(key);

  if (!data) {
    return res.status(404).json({ error: "Not found" });
  }

  const elapsed = Date.now() - data.created_at;

  let progress = 0;
  let step = "Initializing";

  if (elapsed > 2000) {
    progress = 20;
    step = "Verifying request";
  }
  if (elapsed > 5000) {
    progress = 50;
    step = "Processing data";
  }
  if (elapsed > 8000) {
    progress = 80;
    step = "Finalizing";
  }
  if (elapsed > 12000) {
    progress = 100;
    step = "Completed";
  }

  const updated = { ...data, progress, step };

  await redis.set(key, updated, { ex: 86400 });

  return res.status(200).json(updated);
}
