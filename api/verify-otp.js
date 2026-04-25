import { redis } from "../lib/redis";
import { cors } from "../lib/cors";

export default async function handler(req, res) {
  if (cors(req, res)) return;

  try {
    const { email, otp } = req.body || {};

    const stored = await redis.get(`otp:${email}`);

    if (!stored) {
      return res.status(400).json({ error: "OTP expired" });
    }

    if (stored !== otp) {
      return res.status(400).json({ error: "Invalid OTP" });
    }

    await redis.set(`verified:${email}`, "true", { ex: 300 });
    await redis.del(`otp:${email}`);

    return res.json({ success: true });

  } catch (err) {
    console.error(err);
    return res.status(500).json({ error: "Server error" });
  }
}
