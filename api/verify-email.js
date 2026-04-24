import { enableCors } from "../lib/cors";
import { parseBody } from "../lib/body";
import { redis } from "../lib/redis";
import { checkCustomer } from "../lib/shopify";
import { sendEmail } from "../lib/email";

export default async function handler(req, res) {
  // ✅ CORS
  if (enableCors(req, res)) return;

  try {
    // 🔥 DEBUG GỐC (xem raw request)
    console.log("RAW BODY:", req.body);

    // ✅ Parse body an toàn
    const body = parseBody(req, res);
    if (!body) return;

    // 🔥 DEBUG SAU PARSE
    console.log("PARSED BODY:", body);

    const { email } = body;

    // 🔥 DEBUG EMAIL
    console.log("EMAIL:", email);

    if (!email) {
      return res.status(400).json({ error: "Email required" });
    }

    // ✅ Check tồn tại trong Shopify
    const exists = await checkCustomer(email);

    console.log("EXISTS:", exists);

    if (!exists) {
      return res.status(404).json({ error: "Email not found" });
    }

    // ✅ Tạo OTP
    const otp = Math.floor(100000 + Math.random() * 900000);

    // lưu Redis
    await redis.set(`otp:${email}`, otp, { ex: 300 });

    // gửi email
    await sendEmail(email, otp);

    return res.status(200).json({
      success: true
    });

  } catch (err) {
    console.error("VERIFY EMAIL ERROR:", err);

    return res.status(500).json({
      error: "Server error"
    });
  }
}
