import { enableCors } from "../lib/cors";
import { decode } from "../lib/encode";
import { redis } from "../lib/redis";

export default async function handler(req, res) {
  // ✅ CORS
  if (enableCors(req, res)) return;

  try {
    const { code } = req.query;

    const decoded = decode(code);

    if (!decoded) {
      return res.status(400).json({ error: "Invalid code" });
    }

    const data = await redis.get(`caseb:${decoded.id}`);

    if (!data) {
      return res.status(404).json({ error: "Not found" });
    }

    const elapsed = Date.now() - data.created_at;

    let progress = Math.min(100, Math.floor(elapsed / 120));
    let step = "Processing";

    if (progress > 80) step = "Finalizing";
    if (progress === 100) step = "Completed";

    return res.status(200).json({
      progress,
      step
    });

  } catch (err) {
    console.error("STATUS ERROR:", err);

    return res.status(500).json({
      error: "Server error"
    });
  }
}
