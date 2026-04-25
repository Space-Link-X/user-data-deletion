import { redis } from "../lib/redis";
import crypto from "crypto";

// optional: nếu bạn có Shopify check
import { checkCustomer } from "../lib/shopify"; 

export default async function handler(req, res) {
  try {
    const { email } = req.body || {};

    if (!email) {
      return res.status(400).json({ error: "Email required" });
    }

    // 🔒 CHECK: email already used (ONE-TIME SYSTEM)
    const used = await redis.get(`used:${email}`);
    if (used) {
      return res.status(400).json({ error: "Email not found on system" });
    }

    // 🔒 OPTIONAL: Shopify validation (giữ nếu bạn đang dùng)
    if (checkCustomer) {
      const exists = await checkCustomer(email);
      if (!exists) {
        return res.status(400).json({ error: "Email not found on system" });
      }
    }

    // 🔐 generate OTP
    const otp = Math.floor(100000 + Math.random() * 900000).toString();

    // store OTP (5 minutes TTL)
    await redis.set(`otp:${email}`, otp, { ex: 300 });

    // reset verified state
    await redis.set(`verified:${email}`, "false", { ex: 300 });

    console.log("OTP SENT:", otp);

    // TODO: send real email (Zoho SMTP / API)
    // sendEmail(email, otp)

    return res.json({ success: true });
  } catch (err) {
    console.error("VERIFY EMAIL ERROR:", err);
    return res.status(500).json({ error: "Server error" });
  }
}
