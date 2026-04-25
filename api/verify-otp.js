import { enableCors } from "../lib/cors";
import { parseBody } from "../lib/body";
import { redis } from "../lib/redis";

export default async function handler(req, res) {
  if (enableCors(req, res)) return;

  try {
    const body = parseBody(req, res);
    if (!body) return;

    const { email, otp } = body;

    const storedOtp = await redis.get(`otp:${email}`);

    if (!storedOtp) {
      return res.status(400).json({ error: "OTP expired" });
    }

    if (storedOtp !== otp) {
      return res.status(400).json({ error: "Invalid OTP" });
    }

    // ✅ mark verified
    await redis.set(`verified:${email}`, "true");

    // ❌ ONE-TIME USE → delete OTP immediately
    await redis.del(`otp:${email}`);

    return res.json({ success: true });

  } catch (err) {
    return res.status(500).json({ error: "Server error" });
  }
}
