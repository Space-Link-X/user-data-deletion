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

async function checkRateLimit(key) {
  const count = await redis.incr(key);

  if (count === 1) {
    await redis.expire(key, 60);
  }

  if (count > 5) return false;

  return true;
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

    // 🔒 Rate limit
    const okEmail = await checkRateLimit(`rate:req:email:${email}`);
    const okIP = await checkRateLimit(`rate:req:ip:${ip}`);

    if (!okEmail || !okIP) {
      return res.status(429).json({
        error: "Too many requests"
      });
    }

    // ✅ CHECK VERIFIED
    const verified = await redis.get(`verified:${email}`);

    if (String(verified) !== "true") {
      return res.status(400).json({
        error: "Email not verified"
      });
    }

    // 🔥 CHECK ACTIVE CASE
    let caseId = await redis.get(`active_case:${email}`);

    if (caseId) {
      return res.json({
        status_url: `${process.env.BASE_URL}/pages/user-data-deletion?code=${caseId}`
      });
    }

    // 🔥 COOLDOWN (24h)
    const lastCaseId = await redis.get(`last_case:${email}`);

    if (lastCaseId) {
      const lastCase = await redis.get(`case:${lastCaseId}`);

      if (lastCase && Date.now() - lastCase.created_at < 24 * 60 * 60 * 1000) {
        return res.status(429).json({
          error: "You already requested recently"
        });
      }
    }

    // 🔥 CREATE NEW CASE
    caseId = generateId();
    const now = Date.now();

    await redis.set(`case:${caseId}`, {
      email,
      created_at: now,
      status: "processing",
      progress: 0
    });

    // real-time mapping
    await redis.set(`active_case:${email}`, caseId);

    // 🔥 persistent mapping (TTL 30 days)
    await redis.set(`last_case:${email}`, caseId, {
      ex: 60 * 60 * 24 * 30
    });

    // consume verified
    await redis.del(`verified:${email}`);

    return res.json({
      status_url: `${process.env.BASE_URL}/pages/user-data-deletion?code=${caseId}`
    });

  } catch (err) {
    console.error("SUBMIT ERROR:", err);
    return res.status(500).json({ error: "Server error" });
  }
}
