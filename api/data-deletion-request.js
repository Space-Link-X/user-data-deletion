import { enableCors } from "../lib/cors";
import { parseBody } from "../lib/body";
import { redis } from "../lib/redis";

export default async function handler(req, res) {
  if (enableCors(req, res)) return;

  try {
    const body = parseBody(req, res);
    if (!body) return;

    let { email } = body;

    if (!email) {
      return res.status(400).json({ error: "Email required" });
    }

    email = email.trim().toLowerCase();

    // ❌ đã submit rồi
    const used = await redis.get(`used:${email}`);
    if (used) {
      return res.status(400).json({
        error: "Email does not exist on system"
      });
    }

    // 🔥 CHECK VERIFIED (FIX BUG CHÍNH)
    const verified = await redis.get(`verified:${email}`);

    console.log("VERIFY CHECK:", email, verified);

    if (String(verified) !== "true") {
      return res.status(400).json({
        error: "Email not verified"
      });
    }

    // 🔥 CONSUME (QUAN TRỌNG)
    await redis.del(`verified:${email}`);
    await redis.set(`used:${email}`, "true");

    // tạo code
    const code = Buffer.from(
      JSON.stringify({ email, ts: Date.now() })
    ).toString("base64");

    return res.json({
      status_url: `${process.env.BASE_URL}/pages/user-data-deletion?code=${code}`
    });

  } catch (err) {
    console.error("SUBMIT ERROR:", err);
    return res.status(500).json({ error: "Server error" });
  }
}
