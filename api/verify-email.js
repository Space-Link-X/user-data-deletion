import { redis } from "../lib/redis";
import { cors } from "../lib/cors";

export default async function handler(req, res) {
  if (cors(req, res)) return;

  try {
    const { email } = req.body || {};

    if (!email) {
      return res.status(400).json({ error: "Email required" });
    }

    const used = await redis.get(`used:${email}`);
    if (used) {
      return res.status(400).json({ error: "Email not found on system" });
    }

    const otp = Math.floor(100000 + Math.random() * 900000).toString();

    await redis.set(`otp:${email}`, otp, { ex: 300 });
    await redis.set(`verified:${email}`, "false", { ex: 300 });

    console.log("OTP:", otp);

    return res.json({ success: true });

  } catch (err) {
    console.error(err);
    return res.status(500).json({ error: "Server error" });
  }
}
