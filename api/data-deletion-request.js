import { enableCors } from "../lib/cors";
import { parseBody } from "../lib/body";
import { redis } from "../lib/redis";
import { encode } from "../lib/encode";
import crypto from "crypto";

export default async function handler(req, res) {
  if (enableCors(req, res)) return;

  const body = parseBody(req, res);
  if (!body) return;

  const { email } = body;

  const id = crypto.randomUUID();

  await redis.set(`caseb:${id}`, {
    email,
    created_at: Date.now()
  }, { ex: 86400 });

  const code = encode({ id });

  return res.json({
    status_url: `${process.env.BASE_URL}/pages/user-data-deletion?code=${code}`
  });
}
