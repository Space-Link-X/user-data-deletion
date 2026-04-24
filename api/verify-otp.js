import { enableCors } from "../lib/cors";
import { parseBody } from "../lib/body";
import { redis } from "../lib/redis";

export default async function handler(req, res) {
  if (enableCors(req, res)) return;

  const body = parseBody(req, res);
  if (!body) return;

  const { email, otp } = body;

  const saved = await redis.get(`otp:${email}`);

  if (parseInt(saved) !== parseInt(otp)) {
    return res.status(400).json({ error: "Invalid OTP" });
  }

  return res.json({ success: true });
}
