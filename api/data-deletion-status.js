import { enableCors } from "../lib/cors";
import { redis } from "../lib/redis";

export default async function handler(req, res) {
  if (enableCors(req, res)) return;

  try {
    const { code } = req.query;

    if (!code) {
      return res.status(400).json({ error: "Invalid code" });
    }

    const data = await redis.get(`case:${code}`);

    if (!data) {
      return res.status(404).json({ error: "Not found" });
    }

    const now = Date.now();
    const elapsed = now - data.created_at;

    // 🔥 auto complete sau 20s
    let progress = Math.min(100, Math.floor(elapsed / 200));

    let step = "Processing";

    if (progress > 70) step = "Finalizing";
    if (progress >= 100) {
      step = "Completed";

      // 🔥 mark done
      await redis.set(`case:${code}`, {
        ...data,
        status: "done"
      });

      // 🔥 clear active case (cho phép submit lại sau)
      await redis.del(`active_case:${data.email}`);
    }

    return res.status(200).json({
      progress,
      step,
      locked: true
    });

  } catch (err) {
    console.error("STATUS ERROR:", err);
    return res.status(500).json({ error: "Server error" });
  }
}
