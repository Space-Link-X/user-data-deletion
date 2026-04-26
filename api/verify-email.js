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

    // ✅ CHỈ check tồn tại Shopify (KHÔNG block nữa)
    const exists = await checkCustomer(email);

    if (!exists) {
      return res.status(404).json({ error: "Email not found" });
    }

    // 🔥 RESET STATE CŨ
    await redis.del(`verified:${email}`);
    await redis.del(`otp:${email}`);

    // 🔥 nếu đang có case active → vẫn cho OTP (cho phép resume)
    // KHÔNG block nữa

    // tạo OTP
    const otp = Math.floor(100000 + Math.random() * 900000);

    // TTL 5 phút
    await redis.set(`otp:${email}`, String(otp), { ex: 300 });

    await sendEmail(email, otp);

    return res.json({ success: true });

  } catch (err) {
    console.error("VERIFY EMAIL ERROR:", err);
    return res.status(500).json({ error: "Server error" });
  }
}
