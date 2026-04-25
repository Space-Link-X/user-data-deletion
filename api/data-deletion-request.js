import { redis } from "../lib/redis";

export default async function handler(req, res) {
  try {
    const { email } = req.body || {};

    const used = await redis.get(`used:${email}`);
    if (used) {
      return res.status(400).json({ error: "Email not found on system" });
    }

    const verified = await redis.get(`verified:${email}`);

    if (verified !== "true") {
      return res.status(400).json({ error: "Email not verified" });
    }

    await redis.set(`used:${email}`, "true");

    const code = Buffer.from(JSON.stringify({ email })).toString("base64");

    return res.json({
      status_url: `https://project-opu5s.vercel.app/pages/user-data-deletion?code=${code}`
    });

  } catch (err) {
    console.error(err);
    return res.status(500).json({ error: "Server error" });
  }
}
