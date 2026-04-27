import { enableCors } from "../lib/cors";
import { parseBody } from "../lib/body";
import { redis } from "../lib/redis";
import { checkCustomer, getCustomer } from "../lib/shopify";

// =========================
// CONFIG
// =========================
const RATE_LIMIT_MAX = 5;
const RATE_LIMIT_WINDOW = 60;

// =========================
// HELPERS
// =========================
function isEmail(str) {
  return /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(str);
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
    await redis.expire(key, RATE_LIMIT_WINDOW);
  }

  return count <= RATE_LIMIT_MAX;
}

// =========================
// MAIN
// =========================
export default async function handler(req, res) {
  if (enableCors(req, res)) return;

  try {
    const body = parseBody(req, res);
    if (!body) return;

    let { input } = body;

    if (!input) {
      return res.status(400).json({ error: "Input required" });
    }

    input = input.trim();
    const ip = getIP(req);

    // =========================
    // EMAIL CASE
    // =========================
    if (isEmail(input)) {
      const email = input.toLowerCase();

      // 🔒 Rate limit
      const okEmail = await checkRateLimit(`rate:email:${email}`);
      const okIP = await checkRateLimit(`rate:ip:${ip}`);

      if (!okEmail || !okIP) {
        return res.status(429).json({
          error: "Too many requests"
        });
      }

      // 🔍 Check customer exists
      const exists = await checkCustomer(email);

      if (!exists) {
        return res.status(404).json({ error: "Email not found" });
      }

      // 🔥 ACTIVE CASE
      let caseId = await redis.get(`active_case:${email}`);

      // 🔥 FALLBACK
      if (!caseId) {
        caseId = await redis.get(`last_case:${email}`);
      }

      if (!caseId) {
        return res.status(404).json({
          error: "No request found for this email"
        });
      }

      // 🔥 LOAD CASE
      const caseData = await redis.get(`case:${caseId}`);

      if (!caseData || !caseData.created_at) {
        return res.status(404).json({
          error: "Case not found"
        });
      }

      // =========================
      // 🔥 SAFE CUSTOMER FETCH (FIX CRASH)
      // =========================
      let customer = null;

      try {
        customer = await getCustomer(email);
      } catch (e) {
        console.error("getCustomer error:", e);
        customer = null; // fallback
      }

      // =========================
      // 🔥 TIMESTAMP CHECK
      // =========================
      if (
        customer &&
        customer.created_at &&
        caseData.created_at
      ) {
        const customerCreated = new Date(customer.created_at).getTime();
        const caseCreated = caseData.created_at;

        // ❌ user đã đăng ký lại → invalidate case cũ
        if (customerCreated > caseCreated) {
          return res.status(404).json({
            error: "No active deletion request found"
          });
        }
      }

      // ✅ OK
      return res.json({ code: caseId });
    }

    // =========================
    // CODE CASE
    // =========================
    const code = input;

    const okIP = await checkRateLimit(`rate:ip:${ip}`);

    if (!okIP) {
      return res.status(429).json({
        error: "Too many requests"
      });
    }

    const caseData = await redis.get(`case:${code}`);

    if (!caseData) {
      return res.status(404).json({
        error: "Invalid reference code"
      });
    }

    return res.json({ code });

  } catch (err) {
    console.error("RESOLVE ERROR:", err);
    return res.status(500).json({ error: "Server error" });
  }
}
