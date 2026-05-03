import { enableCors } from "../lib/cors";
import { parseBody } from "../lib/body";
import { redis } from "../lib/redis";

const SUBMIT_RATE_MAX = 3;
const SUBMIT_RATE_WINDOW = 3600;

function generateId() {
  return Math.random().toString(36).substring(2, 10);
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
    const verifyToken = body?.verify_token || body?.verifyToken || "";
    const loginSession = extractSession(body);

    if (!email) {
      return res.status(400).json({ error: "Email required" });
    }

    const session = await redis.get(`login_session:${email}`);

    const verifyPass = await redis.get(`verify_pass:${email}`);
    const verifiedFlag = await redis.get(`verified:${email}`);
    const hasLegacyVerification = Boolean(
      (verifyPass && verifyPass !== "false") ||
      (verifiedFlag && verifiedFlag !== "false")
    );

    // Strict when session token is provided by client
    if (loginSession && session !== loginSession) {
      return res.status(403).json({ error: "Session mismatch. Please sign in again." });
    }

    // If storefront session is missing, still allow one verified submit for legacy compatibility
    if (!session && !hasLegacyVerification && !verifyToken) {
      return res.status(403).json({ error: "Login required" });
    }

    const allowedSubmit = await checkRateLimit(`rate:submit:${email}`, SUBMIT_RATE_MAX, SUBMIT_RATE_WINDOW);
    if (!allowedSubmit) {
      return res.status(429).json({ error: "Too many requests" });
    }

    if (verifyToken) {
      const tokenEmail = await redis.get(`verify_token:${verifyToken}`);
      if (!tokenEmail || tokenEmail !== email) {
        return res.status(403).json({ error: "Invalid or expired verification" });
      }
      await redis.del(`verify_token:${verifyToken}`);
    } else if (!hasLegacyVerification) {
      return res.status(403).json({ error: "Verification required" });
    }

    let caseId = await redis.get(`active_case:${email}`);
    if (caseId) {
      await redis.del(`verify_pass:${email}`);
      await redis.del(`verified:${email}`);
      await redis.del(`login_session:${email}`);

      return res.json({
        status_url: `${process.env.BASE_URL}/pages/user-data-deletion?code=${caseId}`,
        force_logout: true,
        logout_url: "/account/logout?reason=data_deletion_request"
      });
    }

    const lastCaseId = await redis.get(`last_case:${email}`);
    let allow = true;

    if (lastCaseId) {
      const raw = await redis.get(`case:${lastCaseId}`);
      const lastCase = typeof raw === "string" ? JSON.parse(raw) : raw;
      const caseCreated = lastCase?.created_at || 0;

      if (!hasLegacyVerification && Date.now() - caseCreated < 24 * 60 * 60 * 1000) {
        allow = false;
      }
    }

    if (!allow) {
      return res.status(429).json({ error: "You already requested recently" });
    }

    const now = Date.now();
    caseId = generateId();

    await redis.set(`case:${caseId}`, {
      email,
      created_at: now,
      status: "processing",
      progress: 0
    });

    await redis.set(`active_case:${email}`, caseId);
    await redis.set(`last_case:${email}`, caseId, { ex: 60 * 60 * 24 * 30 });

    await redis.del(`verify_pass:${email}`);
    await redis.del(`verified:${email}`);
    await redis.del(`login_session:${email}`);

    return res.json({
      status_url: `${process.env.BASE_URL}/pages/user-data-deletion?code=${caseId}`,
      force_logout: true,
      logout_url: "/account/logout?reason=data_deletion_request"
    });
  } catch (err) {
    console.error("SUBMIT ERROR:", err);
    return res.status(500).json({ error: "Server error" });
  }
}
