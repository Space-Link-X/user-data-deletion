import { enableCors } from "../lib/cors";
import { parseBody } from "../lib/body";
import { redis } from "../lib/redis";

function generateId() {
  return Math.random().toString(36).substring(2, 10);
}

function getIP(req) {
  return (
    req.headers["x-forwarded-for"]?.split(",")[0] ||
    req.socket?.remoteAddress ||
    "unknown"
  );
}

async function rateLimit(key, limit = 3, window = 60) {
  const count = await redis.incr(key);
  if (count === 1) await redis.expire(key, window);
  return count <= limit;
}

export default async function handler(req, res) {
  if (enableCors(req, res)) return;

  try {
    const body = parseBody(req, res);
    if (!body) return;

    let { email } = body;

    if (!email) {
      return res.status(400).json({ error: "Email required" });
    }

    email = email.trim().toLowerCase();
    const ip = getIP(req);

    // 🔒 Rate limit (chặn spam mạnh)
    if (
      !(await rateLimit(`rate:req:email:${email}`)) ||
      !(await rateLimit(`rate:req:ip:${ip}`))
    ) {
      return res.status(429).json({ error: "Too many requests" });
    }

    // ✅ CHECK VERIFIED
    const verified = await redis.get(`verified:${email}`);
    if (String(verified) !== "true") {
      return res.status(400).json({ error: "Email not verified" });
    }

    // 🔥 ACTIVE CASE
    let caseId = await redis.get(`active_case:${email}`);
    if (caseId) {
      return res.json({
        status_url: `${process.env.BASE_URL}/pages/user-data-deletion?code=${caseId}`
      });
    }

    // =========================
    // 🔥 COOLDOWN (FIX CHUẨN)
    // =========================
    const lastCaseId = await redis.get(`last_case:${email}`);

    if (lastCaseId) {
      const raw = await redis.get(`case:${lastCaseId}`);
      const lastCase = typeof raw === "string" ? JSON.parse(raw) : raw;

      const customerCreated = await redis.get(`customer_created:${email}`);

      const caseCreated = lastCase?.created_at || 0;

      // 👉 nếu KHÔNG có re-register
      if (!customerCreated || Number(customerCreated) <= caseCreated) {
        if (Date.now() - caseCreated < 24 * 60 * 60 * 1000) {
          return res.status(429).json({
            error: "You already requested recently"
          });
        }
      }

      // 👉 nếu customerCreated > caseCreated → bỏ cooldown
    }

    // =========================
    // 🔥 CREATE NEW CASE
    // =========================
    caseId = generateId();
    const now = Date.now();

    await redis.set(`case:${caseId}`, {
      email,
      created_at: now,
      status: "processing",
      progress: 0
    });

    await redis.set(`active_case:${email}`, caseId);

    await redis.set(`last_case:${email}`, caseId, {
      ex: 60 * 60 * 24 * 30
    });

    await redis.del(`verified:${email}`);

    return res.json({
      status_url: `${process.env.BASE_URL}/pages/user-data-deletion?code=${caseId}`
    });

  } catch (err) {
    console.error("SUBMIT ERROR:", err);
    return res.status(500).json({ error: "Server error" });
  }
}
