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

    const { email } = body;

    if (!email) return res.status(400).json({ error: "Email required" });

    const exists = await checkCustomer(email);
    if (!exists)
      return res.status(404).json({ error: "Email not found" });

    const otp = Math.floor(100000 + Math.random() * 900000);

    await redis.set(`otp:${email}`, otp, { ex: 300 });

    await sendEmail(email, otp);

    return res.json({ success: true });

  } catch (e) {
    return res.status(500).json({ error: "Server error" });
  }
}
