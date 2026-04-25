import { redis } from "../lib/redis";

export default async function handler(req, res) {
  try {
    const { email, otp } = req.body || {};

    if (!email || !otp) {
      return res.status(400).json({ error: "Missing data" });
    }

    const storedOtp = await redis.get(`otp:${email}`);

    if (!storedOtp) {
      return res.status(400).json({ error: "OTP expired" });
    }

    if (storedOtp !== otp) {
      return res.status(400).json({ error: "Invalid OTP" });
    }

    // ✅ mark verified
    await redis.set(`verified:${email}`, "true", { ex: 300 });

    // ❌ ONE TIME USE: delete OTP immediately
    await redis.del(`otp:${email}`);

    return res.json({ success: true });
  } catch (err) {
    console.error("VERIFY OTP ERROR:", err);
    return res.status(500).json({ error: "Server error" });
  }
}
