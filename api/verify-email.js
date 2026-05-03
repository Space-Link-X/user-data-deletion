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

async function checkRateLimit(key, max, windowSec) {
  const count = await redis.incr(key);
  if (count === 1) await redis.expire(key, windowSec);
  return count <= max;
}

export default async function handler(req, res) {
  if (enableCors(req, res)) return;

  try {
    const body = parseBody(req, res);
    if (!body) return;

    let { email, login_session } = body;

    if (!email || !login_session) {
      return res.status(400).json({ error: "Missing data" });
    }

    email = email.trim().toLowerCase();

    // Backward compatible session flow:
    // - if frontend sends login_session -> validate it
    // - if not sent -> bootstrap a session for next steps
    const existingSession = await redis.get(`login_session:${email}`);
    if (login_session && existingSession && existingSession !== login_session) {
      return res.status(403).json({ error: "Login required" });
    }

    if (!existingSession || !login_session) {
      login_session = generateSession();
      await redis.set(`login_session:${email}`, login_session, { ex: 900 });
    } else {
      login_session = existingSession;
    }

    const allowed = await checkRateLimit(`rate:otp_send:${email}`, OTP_RATE_MAX, OTP_RATE_WINDOW);
    if (!allowed) {
      return res.status(429).json({ error: "Too many OTP requests" });
    }

    const exists = await checkCustomer(email);
    if (!exists) {
      return res.status(404).json({ error: "Email not found" });
    }

    await redis.del(`verified:${email}`);
    await redis.del(`otp:${email}`);

    const otp = Math.floor(100000 + Math.random() * 900000);
    await redis.set(`otp:${email}`, String(otp), { ex: 300 });

    await sendEmail(email, otp);

    return res.json({ success: true, login_session: login_session });
  } catch (err) {
    console.error("VERIFY EMAIL ERROR:", err);
    return res.status(500).json({ error: "Server error" });
  }
}
