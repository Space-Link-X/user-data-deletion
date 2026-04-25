import { enableCors } from "../lib/cors";
import { parseBody } from "../lib/body";
import { redis } from "../lib/redis";

export default async function handler(req, res) {
  if (enableCors(req, res)) return;

  try {
    const body = parseBody(req, res);
    if (!body) return;

    const { email, otp } = body;

    const storedOtp = await redis.get(`caseb:otp:${email}`);

    if (!storedOtp) {
      return res.status(400).json({ error: "OTP expired" });
    }

    if (storedOtp !== otp) {
      return res.status(400).json({ error: "Invalid OTP" });
    }

    // mark verified
    await redis.set(`caseb:verified:${email}`, true);

    // ❌ delete OTP → ONE TIME ONLY
    await redis.del(`caseb:otp:${email}`);

    return res.status(200).json({
      success: true
    });

  } catch (err) {
    console.error("OTP VERIFY ERROR:", err);
    return res.status(500).json({ error: "Server error" });
  }
}
