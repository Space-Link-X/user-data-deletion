import { enableCors } from "../lib/cors";
import { redis } from "../lib/redis";

export default async function handler(req, res) {
  if (enableCors(req, res)) return;

  try {
    const body = req.body;

    const customer = typeof body === "string"
      ? JSON.parse(body)
      : body;

    const email = customer?.email?.toLowerCase();

    if (!email) {
      return res.status(200).end();
    }

    const createdAt = new Date(customer.created_at).getTime();

    // 🔥 LƯU TIMESTAMP RE-REGISTER
    await redis.set(`customer_created:${email}`, createdAt);

    return res.status(200).end();

  } catch (err) {
    console.error("WEBHOOK ERROR:", err);
    return res.status(200).end();
  }
}
