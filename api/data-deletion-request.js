import { enableCors } from "../lib/cors";
import { parseBody } from "../lib/body";
import { redis } from "../lib/redis";

function generateId() {
  return Math.random().toString(36).substring(2, 10);
}

export default async function handler(req, res) {
  if (enableCors(req, res)) return;

  try {
    const body = parseBody(req, res);
    if (!body) return;

    let { email, verify_token } = body;

    if (!email) {
      return res.status(400).json({ error: "Missing data" });
    }

    email = email.trim().toLowerCase();

    // =========================
    // 🔥 VERIFICATION CHECK
    // =========================
    // Support both old/new frontend flows:
    // - New flow sends verify_token
    // - Legacy flow relies on verify_pass set by /api/verify-otp
    const verifyPass = await redis.get(`verify_pass:${email}`);
    const verifiedFlag = await redis.get(`verified:${email}`);
    const hasLegacyVerification = Boolean(
      (verifyPass && verifyPass !== "false") ||
      (verifiedFlag && verifiedFlag !== "false")
    );

    if (verify_token) {
      const tokenEmail = await redis.get(`verify_token:${verify_token}`);

      if (!tokenEmail || tokenEmail !== email) {
        return res.status(403).json({
          error: "Invalid or expired verification"
        });
      }

      // consume token after successful validation
      await redis.del(`verify_token:${verify_token}`);
    } else if (!hasLegacyVerification) {
      return res.status(403).json({
        error: "Verification required"
      });
    }

    // =========================
    // 🔥 ACTIVE CASE
    // =========================
    let caseId = await redis.get(`active_case:${email}`);

    if (caseId) {
      await redis.del(`verify_pass:${email}`);
      await redis.del(`verified:${email}`);
      return res.json({
        status_url: `${process.env.BASE_URL}/pages/user-data-deletion?code=${caseId}`
      });
    }

    // =========================
    // 🔥 COOLDOWN CHECK
    // =========================
    const lastCaseId = await redis.get(`last_case:${email}`);

    let allow = true;

    if (lastCaseId) {
      const raw = await redis.get(`case:${lastCaseId}`);
      const lastCase = typeof raw === "string" ? JSON.parse(raw) : raw;

      const caseCreated = lastCase?.created_at || 0;

      if (hasLegacyVerification) {
        // ✅ bypass cooldown
        allow = true;
      } else {
        // ❌ apply cooldown
        if (Date.now() - caseCreated < 24 * 60 * 60 * 1000) {
          allow = false;
        }
      }
    }

    if (!allow) {
      return res.status(429).json({
        error: "You already requested recently"
      });
    }

    // =========================
    // 🔥 CREATE CASE
    // =========================
    const now = Date.now();
    caseId = generateId();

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

    // 🔥 consume verify_pass (QUAN TRỌNG)
    await redis.del(`verify_pass:${email}`);
    await redis.del(`verified:${email}`);

    return res.json({
      status_url: `${process.env.BASE_URL}/pages/user-data-deletion?code=${caseId}`
    });

  } catch (err) {
    console.error("SUBMIT ERROR:", err);
    return res.status(500).json({ error: "Server error" });
  }
}
