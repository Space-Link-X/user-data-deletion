import { redis } from "../lib/redis";
import crypto from "crypto";
import { checkCustomer } from "../lib/shopify";

export default async function handler(req, res) {
  const { email } = req.body;

  if (!email) return res.status(400).json({ error: "Email required" });

  const exists = await checkCustomer(email);

  if (!exists) {
    return res.status(404).json({
      error: "Email not found in our system"
    });
  }

  const otp = Math.floor(100000 + Math.random() * 900000);

  await redis.set(`otp:${email}`, otp, { ex: 300 });

  // 🚨 DEMO: trả OTP ra luôn (production thì gửi email)
  return res.json({
    success: true,
    otp
  });
}
