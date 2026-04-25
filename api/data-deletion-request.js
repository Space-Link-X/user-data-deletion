import { redis } from "../lib/redis";

export default async function handler(req, res) {
  try {
    const { email } = req.body || {};

    if (!email) {
      return res.status(400).json({ error: "Email required" });
    }

    // 🔒 BLOCK: already used
    const used = await redis.get(`used:${email}`);
    if (used) {
      return res.status(400).json({ error: "Email not found on system" });
    }

    // 🔒 MUST BE VERIFIED
    const verified = await redis.get(`verified:${email}`);
    if (verified !== "true") {
      return res.status(400).json({ error: "Email not verified" });
    }

    // 🔐 mark as consumed (ONE TIME SYSTEM)
    await redis.set(`used:${email}`, "true");

    // optional secure code
    const code = Buffer.from(
      JSON.stringify({ email, ts: Date.now() })
    ).toString("base64");

    return res.json({
      status_url: `https://project-opu5s.vercel.app/pages/user-data-deletion?code=${code}`
    });

  } catch (err) {
    console.error("DATA DELETION ERROR:", err);
    return res.status(500).json({ error: "Server error" });
  }
}
