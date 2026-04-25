import { enableCors } from "../lib/cors";
import { parseBody } from "../lib/body";
import { redis } from "../lib/redis";
import { checkCustomer } from "../lib/shopify";
import { sendEmail } from "../lib/email";

export default async function handler(req, res) {
  if (enableCors(req, res)) return;

  try {
    const body = parseBody(req, res);
    if (!body) return;

    let { email } = body;

    if (!email) {
      return res.status(400).json({ error: "Email required" });
    }

    email = email.trim().toLowerCase();

    // ❌ nếu đã dùng rồi → chặn luôn
    const used = await redis.get(`used:${email}`);
    if (used) {
      return res.status(400).json({
        error: "Email does not exist on system"
      });
    }

    // ✅ check Shopify
    const exists = await checkCustomer(email);

    if (!exists) {
      return res.status(404).json({ error: "Email not found" });
    }

    // 🔥 RESET STATE (QUAN TRỌNG)
    await redis.del(`verified:${email}`);
    await redis.del(`otp:${email}`);

    // tạo OTP
    const otp = Math.floor(100000 + Math.random() * 900000);

    // 🔥 TTL = 5 phút
    await redis.set(`otp:${email}`, String(otp), { ex: 300 });

    await sendEmail(email, otp);

    return res.json({ success: true });

  } catch (err) {
    console.error(err);
    return res.status(500).json({ error: "Server error" });
  }
}
