import { redis } from "../lib/redis";
import { encode } from "../lib/encode";
import { rateLimit } from "../lib/security";
import crypto from "crypto";

export default async function handler(req, res) {
  if (req.method !== "POST") {
    return res.status(405).json({ error: "Method Not Allowed" });
  }

  const { email } = req.body;

  if (!email) {
    return res.status(400).json({ error: "Email required" });
  }

  const allow = await rateLimit(email);
  if (!allow) {
    return res.status(429).json({ error: "Too many requests" });
  }

  const request_id = crypto.randomUUID();

  const data = {
    status: "processing",
    email,
    created_at: Date.now(),
    step: 1
  };

  await redis.set(`caseb:${request_id}`, data, { ex: 86400 });

  const token = encode({ id: request_id });

  return res.status(200).json({
    code: token,
    status_url: `/pages/data-deletion-status?code=${token}`,
  });
}
