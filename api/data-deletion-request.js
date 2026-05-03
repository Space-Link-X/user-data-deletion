import { enableCors } from "../lib/cors";
import { parseBody } from "../lib/body";
import { redis } from "../lib/redis";

const SUBMIT_RATE_MAX = 3;
const SUBMIT_RATE_WINDOW = 3600;

function generateId() {
  return Math.random().toString(36).substring(2, 10);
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

    let { email, verify_token, login_session } = body;

    if (!email || !login_session) {
      return res.status(400).json({ error: "Missing data" });
    }

    email = email.trim().toLowerCase();

    const session = await redis.get(`login_session:${email}`);
    if (!session || session !== login_session) {
      return res.status(403).json({ error: "Login required" });
    }

    const allowedSubmit = await checkRateLimit(`rate:submit:${email}`, SUBMIT_RATE_MAX, SUBMIT_RATE_WINDOW);
    if (!allowedSubmit) {
      return res.status(429).json({ error: "Too many requests" });
    }

    const verifyPass = await redis.get(`verify_pass:${email}`);
    const verifiedFlag = await redis.get(`verified:${email}`);
    const hasLegacyVerification = Boolean(
      (verifyPass && verifyPass !== "false") ||
      (verifiedFlag && verifiedFlag !== "false")
    );

    if (verify_token) {
      const tokenEmail = await redis.get(`verify_token:${verify_token}`);
      if (!tokenEmail || tokenEmail !== email) {
        return res.status(403).json({ error: "Invalid or expired verification" });
      }
      await redis.del(`verify_token:${verify_token}`);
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

    // consume verification + force re-login for future requests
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
