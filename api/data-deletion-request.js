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

    // 🔥 CRITICAL: normalize SAME AS VERIFY
    email = email.trim().toLowerCase();

    // ❌ already used
    const used = await redis.get(`used:${email}`);
    if (used) {
      return res.status(400).json({
        error: "Email does not exist on system"
      });
    }

    // 🔥 FIX HERE (MAIN ISSUE)
    const verified = await redis.get(`verified:${email}`);

    console.log("CHECK VERIFIED:", email, verified);

    if (verified !== "true") {
      return res.status(400).json({
        error: "Email not verified"
      });
    }

    // mark used
    await redis.set(`used:${email}`, "true");

    const code = Buffer.from(
      JSON.stringify({ email, ts: Date.now() })
    ).toString("base64");

    return res.json({
      status_url: `/pages/user-data-deletion?code=${code}`
    });

  } catch (err) {
    console.error("SUBMIT ERROR:", err);
    return res.status(500).json({ error: "Server error" });
  }
}
