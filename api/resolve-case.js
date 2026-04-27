import { enableCors } from "../lib/cors";
import { parseBody } from "../lib/body";
import { redis } from "../lib/redis";
import { checkCustomer, getCustomer } from "../lib/shopify";

// =========================
// 🔥 CONFIG
// =========================
const RATE_LIMIT_MAX = 5;        // max request
const RATE_LIMIT_WINDOW = 60;    // seconds

// =========================
// 🔥 HELPERS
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

// 🔥 Rate limit (email hoặc IP)
async function checkRateLimit(key) {
  const count = await redis.incr(key);

  if (count === 1) {
    await redis.expire(key, RATE_LIMIT_WINDOW);
  }

  if (count > RATE_LIMIT_MAX) {
    return false;
  }

  return true;
}

// =========================
// 🔥 MAIN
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
    // 🔥 CASE 1: EMAIL
    // =========================
    if (isEmail(input)) {
      const email = input.toLowerCase();

      // 🔒 Rate limit email + IP
      const okEmail = await checkRateLimit(`rate:email:${email}`);
      const okIP = await checkRateLimit(`rate:ip:${ip}`);

      if (!okEmail || !okIP) {
        return res.status(429).json({
          error: "Too many requests, please try again later"
        });
      }

      // 🔍 Check customer tồn tại
      const exists = await checkCustomer(email);

      if (!exists) {
        return res.status(404).json({ error: "Email not found" });
      }

      // =========================
      // 🔥 1. CHECK ACTIVE CASE
      // =========================
      let caseId = await redis.get(`active_case:${email}`);

      // =========================
      // 🔥 2. FALLBACK → LAST CASE
      // =========================
      if (!caseId) {
        caseId = await redis.get(`last_case:${email}`);
      }

      if (!caseId) {
        return res.status(404).json({
          error: "No request found for this email"
        });
      }

      // =========================
      // 🔥 3. LOAD CASE DATA
      // =========================
      const caseData = await redis.get(`case:${caseId}`);

      if (!caseData) {
        return res.status(404).json({
          error: "Case not found"
        });
      }

      // =========================
      // 🔥 4. TIMESTAMP VALIDATION (FIX RE-REGISTER)
      // =========================
      const customer = await getCustomer(email);

      if (customer && customer.created_at) {
        const customerCreated = new Date(customer.created_at).getTime();
        const caseCreated = caseData.created_at;

        if (customerCreated > caseCreated) {
          // ❌ case cũ → invalidate
          return res.status(404).json({
            error: "No active deletion request found"
          });
        }
      }

      // =========================
      // ✅ VALID CASE
      // =========================
      return res.json({ code: caseId });
    }

    // =========================
    // 🔥 CASE 2: CODE
    // =========================
    const code = input;

    // 🔒 Rate limit theo IP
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
