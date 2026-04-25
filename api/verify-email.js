import { enableCors } from "../lib/cors";
import { parseBody } from "../lib/body";
import { redis } from "../lib/redis";

export default async function handler(req, res) {
  if (enableCors(req, res)) return;

  try {
    const body = parseBody(req, res);
    if (!body) return;

    const { email } = body;

    if (!email) {
      return res.status(400).json({ error: "Email required" });
    }

    // ❌ nếu email đã dùng rồi
    const used = await redis.get(`caseb:used:${email}`);
    if (used) {
      return res.status(400).json({ error: "Email not found on system" });
    }

    // OTP
    const otp = Math.floor(100000 + Math.random() * 900000).toString();

    // store OTP (5 min)
    await redis.set(`caseb:otp:${email}`, otp, { ex: 300 });

    // reset verified
    await redis.del(`caseb:verified:${email}`);

    console.log("OTP:", otp);

    return res.status(200).json({
      success: true,
      message: "OTP sent"
    });

  } catch (err) {
    console.error("VERIFY ERROR:", err);
    return res.status(500).json({ error: "Server error" });
  }
}
