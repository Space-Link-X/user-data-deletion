import { enableCors } from "../lib/cors";
import { parseBody } from "../lib/body";
import { redis } from "../lib/redis";

export default async function handler(req, res) {
  if (enableCors(req, res)) return;

  try {
    const body = parseBody(req, res);
    if (!body) return;

    let { email, otp } = body;

    if (!email || !otp) {
      return res.status(400).json({ error: "Missing data" });
    }

    email = email.trim().toLowerCase();
    otp = String(otp).trim();

    const storedOtp = await redis.get(`otp:${email}`);

    if (!storedOtp) {
      return res.status(400).json({ error: "OTP expired" });
    }

    if (String(storedOtp) !== otp) {
      return res.status(400).json({ error: "Invalid OTP" });
    }

    // 🔥 ONE-TIME OTP
    await redis.del(`otp:${email}`);

    // 🔥 VERIFIED chỉ sống 5 phút
    await redis.set(`verified:${email}`, "true", { ex: 300 });

    return res.json({ success: true });

  } catch (err) {
    console.error(err);
    return res.status(500).json({ error: "Server error" });
  }
}
