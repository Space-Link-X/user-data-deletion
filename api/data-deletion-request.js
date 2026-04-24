import { enableCors } from "../lib/cors";
import { parseBody } from "../lib/body";
import { encode } from "../lib/encode";
import { redis } from "../lib/redis";
import crypto from "crypto";

export default async function handler(req, res) {
  if (enableCors(req, res)) return;

  try {
    const body = parseBody(req, res);
    if (!body) return;

    const { email } = body;

    if (!email) {
      return res.status(400).json({ error: "Missing email" });
    }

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
    return res.status(500).json({ error: "Server error" });
  }
}
