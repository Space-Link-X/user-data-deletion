import { redis } from "../lib/redis";
import { encode } from "../lib/encode";
import { rateLimit } from "../lib/security";
import crypto from "crypto";

export default async function handler(req, res) {
  const { email, otp } = req.body;

  const savedOtp = await redis.get(`otp:${email}`);

  if (parseInt(otp) !== parseInt(savedOtp)) {
    return res.status(400).json({ error: "Invalid OTP" });
  }

  const allow = await rateLimit(email);
  if (!allow) return res.status(429).json({ error: "Too many requests" });

  const id = crypto.randomUUID();

  await redis.set(`caseb:${id}`, {
    email,
    created_at: Date.now(),
    progress: 0
  }, { ex: 86400 });

  const code = encode({ id });

  return res.json({
    code,
    status_url: `${process.env.BASE_URL}/pages/user-data-deletion?code=${code}`
  });
}
