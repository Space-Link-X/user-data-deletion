import crypto from "crypto";
import { redis } from "../lib/redis";

export const config = {
  api: {
    bodyParser: false, // 🔥 bắt buộc
  },
};

function verifyShopifyWebhook(rawBody, hmacHeader) {
  const digest = crypto
    .createHmac("sha256", process.env.SHOPIFY_WEBHOOK_SECRET)
    .update(rawBody, "utf8")
    .digest("base64");

  return crypto.timingSafeEqual(
    Buffer.from(digest),
    Buffer.from(hmacHeader)
  );
}

export default async function handler(req, res) {
  try {
    const hmac = req.headers["x-shopify-hmac-sha256"];

    if (!hmac) {
      return res.status(401).end("Missing HMAC");
    }

    let raw = "";

    await new Promise((resolve) => {
      req.on("data", (chunk) => {
        raw += chunk;
      });
      req.on("end", resolve);
    });

    // 🔒 VERIFY SIGNATURE
    const isValid = verifyShopifyWebhook(raw, hmac);

    if (!isValid) {
      return res.status(401).end("Invalid signature");
    }

    const data = JSON.parse(raw);

    const email = data?.email?.toLowerCase();

    if (!email) {
      return res.status(200).end();
    }

    const createdAt = new Date(data.created_at).getTime();

    // 🔥 SAVE RE-REGISTER TIMESTAMP
    await redis.set(`customer_created:${email}`, createdAt);

    console.log("✅ Webhook OK:", email);

    return res.status(200).end();

  } catch (err) {
    console.error("WEBHOOK ERROR:", err);
    return res.status(200).end();
  }
}
