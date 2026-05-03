import { enableCors } from "../lib/cors";
import { parseBody } from "../lib/body";
import { redis } from "../lib/redis";

const VERIFY_RATE_MAX = 5;
const VERIFY_RATE_WINDOW = 300;

function generateToken() {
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

    const email = extractEmail(body);
    const otp = String(body?.otp || body?.code || "").trim();
    const loginSession = extractSession(body);

    if (!email || !otp || !login_session) {
      return res.status(400).json({ error: "Missing data" });
    }

    const session = await redis.get(`login_session:${email}`);
    if (!session) {
      return res.status(403).json({ error: "Login required" });
    }

    if (loginSession && loginSession !== session) {
      return res.status(403).json({ error: "Session mismatch. Please sign in again." });
    }

    const allowed = await checkRateLimit(`rate:otp_verify:${email}`, VERIFY_RATE_MAX, VERIFY_RATE_WINDOW);
    if (!allowed) {
      return res.status(429).json({ error: "Too many verification attempts" });
    }

    const session = await redis.get(`login_session:${email}`);
    if (login_session && session && session !== login_session) {
      return res.status(403).json({ error: "Login required" });
    }

    const allowed = await checkRateLimit(`rate:otp_verify:${email}`, VERIFY_RATE_MAX, VERIFY_RATE_WINDOW);
    if (!allowed) {
      return res.status(429).json({ error: "Too many verification attempts" });
    }

    const storedOtp = await redis.get(`otp:${email}`);

    if (!storedOtp) {
      return res.status(400).json({ error: "OTP expired" });
    }

    if (String(storedOtp) !== otp) {
      return res.status(400).json({ error: "Invalid OTP" });
    }

    await redis.del(`otp:${email}`);

    const token = generateToken();

    await redis.set(`verify_token:${token}`, email, { ex: 300 });
    await redis.set(`verify_pass:${email}`, "true", { ex: 900 });
    await redis.set(`verified:${email}`, "true", { ex: 900 });

    return res.json({ success: true, verify_token: token, login_session: session });
  } catch (err) {
    console.error(err);
    return res.status(500).json({ error: "Server error" });
  }
}
