import { enableCors } from "../lib/cors";
import { parseBody } from "../lib/body";
import { redis } from "../lib/redis";

function generateToken(){
  return Math.random().toString(36).substring(2, 12);
}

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

    await redis.del(`otp:${email}`);

    const token = generateToken();

    await redis.set(`verify_token:${token}`, email, {
      ex: 300
    });

    // 🔥 KEY MỚI (QUAN TRỌNG)
    await redis.set(`verify_pass:${email}`, "true", {
      ex: 900
    });

    // Compatibility flag for legacy/slow frontend submit flows
    await redis.set(`verified:${email}`, "true", {
      ex: 900
    });

    return res.json({
      success: true,
      verify_token: token
    });

  } catch (err) {
    console.error(err);
    return res.status(500).json({ error: "Server error" });
  }
}
