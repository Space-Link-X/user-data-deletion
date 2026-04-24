import { enableCors } from "../lib/cors";
import { encode } from "../lib/encode";
import { redis } from "../lib/redis";
import crypto from "crypto";

export default async function handler(req, res) {
  // ✅ CORS
  if (enableCors(req, res)) return;

  try {
    // ✅ FIX BODY
    let body = req.body;
    if (typeof body === "string") {
      body = JSON.parse(body);
    }

    const { email, otp } = body;

    if (!email || !otp) {
      return res.status(400).json({ error: "Missing data" });
    }

    // (tạm bỏ verify OTP để test trước)

    const id = crypto.randomUUID();

    await redis.set(`caseb:${id}`, {
      email,
      created_at: Date.now()
    }, { ex: 86400 });

    const code = encode({ id });

    return res.status(200).json({
      code,
      status_url: `https://glimmoro.com/pages/user-data-deletion?code=${code}`
    });

  } catch (err) {
    console.error("REQUEST ERROR:", err);

    return res.status(500).json({
      error: "Server error"
    });
  }
}
