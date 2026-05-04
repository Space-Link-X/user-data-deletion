import { enableCors } from "../lib/cors";
import { parseBody } from "../lib/body";
import { redis } from "../lib/redis";
import { checkCustomer } from "../lib/shopify";
import { sendEmail } from "../lib/email";

const OTP_RATE_MAX = 3;
const OTP_RATE_WINDOW = 300;

function generateSession() {
  return Math.random().toString(36).substring(2, 12);
}

function normalizeEmail(value) {
  if (!value || typeof value !== "string") return "";
  return value.trim().toLowerCase();
}

function extractEmail(body) {
  return normalizeEmail(body?.email || body?.input || body?.user?.email);
}

function extractSession(body) {
  return body?.login_session || body?.loginSession || body?.session || "";
}

async function checkRateLimit(key, max, windowSec) {
  const count = await redis.incr(key);
  if (count === 1) await redis.expire(key, windowSec);
  return count <= max;
}

export default async function handler(req, res) {
  if (enableCors(req, res)) return;
  if (req.method !== "POST") {
    return res.status(405).json({ error: "Method not allowed" });
  }

  try {
    const body = parseBody(req, res);
    if (!body) return;

    const email = extractEmail(body) || normalizeEmail(req.query?.email);
    let loginSession = extractSession(body);

    if (!email) {
  return res.status(400).json({ error: "Email required" });
}

if (!loginSession) {
  return res.status(401).json({ error: "Please login first" });
}

    let exists = false;
    try {
      exists = await checkCustomer(email);
    } catch (shopifyErr) {
      console.error("SHOPIFY CHECK ERROR:", shopifyErr);
      return res.status(503).json({ error: "Verification service temporarily unavailable" });
    }

    if (!exists) {
      return res.status(404).json({ error: "Email not found" });
    }

    const existingSession = await redis.get(`login_session:${email}`);

    if (loginSession && existingSession && loginSession !== existingSession) {
      return res.status(403).json({ error: "Session mismatch. Please sign in again." });
    }

    if (!existingSession) {
      loginSession = generateSession();
      await redis.set(`login_session:${email}`, loginSession, { ex: 900 });
    } else {
      loginSession = existingSession;
    }

    const allowed = await checkRateLimit(`rate:otp_send:${email}`, OTP_RATE_MAX, OTP_RATE_WINDOW);
    if (!allowed) {
      return res.status(429).json({ error: "Too many OTP requests" });
    }

    await redis.del(`verified:${email}`);
    await redis.del(`verify_pass:${email}`);
    await redis.del(`otp:${email}`);

    const otp = Math.floor(100000 + Math.random() * 900000);
    await redis.set(`otp:${email}`, String(otp), { ex: 300 });

    try {
      await sendEmail(email, otp);
    } catch (mailErr) {
      console.error("SEND OTP ERROR:", mailErr);
      return res.status(502).json({ error: "Unable to send verification code" });
    }

    return res.json({ success: true, login_session: loginSession });
  } catch (err) {
    console.error("VERIFY EMAIL ERROR:", err);
    return res.status(500).json({ error: "Server error" });
  }
}
