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

    // 🔥 NORMALIZE (QUAN TRỌNG)
    email = email.trim().toLowerCase();
    otp = String(otp).trim();

    const storedOtp = await redis.get(`otp:${email}`);

    console.log("STORED OTP:", storedOtp);
    console.log("INPUT OTP:", otp);

    if (!storedOtp) {
      return res.status(400).json({ error: "OTP expired" });
    }

    // 🔥 FORCE STRING COMPARE
    if (String(storedOtp) !== String(otp)) {
      return res.status(400).json({ error: "Invalid OTP" });
    }

    // mark verified
    await redis.set(`verified:${email}`, "true");

    // one-time use
    await redis.del(`otp:${email}`);

    return res.json({ success: true });

  } catch (err) {
    console.error("VERIFY OTP ERROR:", err);
    return res.status(500).json({ error: "Server error" });
  }
}
