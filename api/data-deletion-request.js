import { enableCors } from "../lib/cors";
import { parseBody } from "../lib/body";
import { redis } from "../lib/redis";

function generateId() {
  return Math.random().toString(36).substring(2, 10);
}

const COOLDOWN_MS = 24 * 60 * 60 * 1000; // 24h

export default async function handler(req, res) {
  if (enableCors(req, res)) return;

  try {
    const body = parseBody(req, res);
    if (!body) return;

    let { email, verify_token } = body;

    if (!email || !verify_token) {
      return res.status(400).json({ error: "Missing data" });
    }

    email = email.trim().toLowerCase();

    // =========================
    // 1. VERIFY TOKEN
    // =========================
    const tokenEmail = await redis.get(`verify_token:${verify_token}`);

    if (!tokenEmail || tokenEmail !== email) {
      return res.status(403).json({
        error: "Invalid or expired verification"
      });
    }

    // consume token ngay
    await redis.del(`verify_token:${verify_token}`);

    // =========================
    // 2. VERIFY PASS
    // =========================
    const verifyPass =
      String(await redis.get(`verify_pass:${email}`)) === "true";

    // =========================
    // 3. ACTIVE CASE
    // =========================
    let activeCaseId = await redis.get(`active_case:${email}`);

    if (activeCaseId) {
      if (verifyPass) {
        // user re-login + verify lại
        // reset case cũ
        await redis.del(`active_case:${email}`);
      } else {
        return res.json({
          status_url: `${process.env.BASE_URL}/pages/user-data-deletion?code=${activeCaseId}`
        });
      }
    }

    // =========================
    // 4. LAST CASE / COOLDOWN
    // =========================
    const lastCaseId = await redis.get(`last_case:${email}`);

    if (lastCaseId && !verifyPass) {
      const raw = await redis.get(`case:${lastCaseId}`);
      const lastCase = typeof raw === "string" ? JSON.parse(raw) : raw;

      const createdAt = Number(lastCase?.created_at || 0);

      if (Date.now() - createdAt < COOLDOWN_MS) {
        return res.status(429).json({
          error: "You already requested recently"
        });
      }
    }

    // =========================
    // 5. CREATE NEW CASE
    // =========================
    const now = Date.now();
    const caseId = generateId();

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

    // =========================
    // 6. CONSUME VERIFY PASS
    // =========================
    await redis.del(`verify_pass:${email}`);

    return res.json({
      status_url:
        `${process.env.BASE_URL}/pages/user-data-deletion?code=${caseId}`
    });

  } catch (err) {
    console.error("SUBMIT ERROR:", err);

    return res.status(500).json({
      error: "Server error"
    });
  }
}
