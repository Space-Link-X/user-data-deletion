import { enableCors } from "../lib/cors";
import { parseBody } from "../lib/body";
import { redis } from "../lib/redis"; // ✅ ADD

export default async function handler(req, res) {
  if (enableCors(req, res)) return;

  try {
    console.log("=== NEW REQUEST ===");
    console.log("RAW BODY:", req.body);

    const body = parseBody(req, res);
    if (!body) return;

    const email = body.email;

    if (!email) {
      return res.status(400).json({ error: "Email required" });
    }

    // ❌ BLOCK nếu email đã used
    const used = await redis.get(`used:${email}`);
    if (used) {
      return res.status(400).json({
        error: "Email does not exist on system"
      });
    }

    // 🔢 generate OTP
    const otp = Math.floor(100000 + Math.random() * 900000).toString();

    // 💾 store OTP (5 phút)
    await redis.set(`otp:${email}`, otp, { ex: 300 });

    // reset verified state
    await redis.set(`verified:${email}`, "false", { ex: 300 });

    console.log("OTP GENERATED:", otp);

    return res.status(200).json({
      success: true
    });

  } catch (err) {
    console.error("🔥 ERROR:", err);
    return res.status(500).json({
      error: "Server error"
    });
  }
}
