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

    let { email } = body;

    if (!email) {
      return res.status(400).json({ error: "Email required" });
    }

    email = email.trim().toLowerCase();

    // =========================
    // ✅ VERIFIED CHECK
    // =========================
    const verified = await redis.get(`verified:${email}`);

    if (String(verified) !== "true") {
      return res.status(400).json({
        error: "Email not verified"
      });
    }

    // =========================
    // 🔥 ACTIVE CASE
    // =========================
    let caseId = await redis.get(`active_case:${email}`);

    if (caseId) {
      return res.json({
        status_url: `${process.env.BASE_URL}/pages/user-data-deletion?code=${caseId}`
      });
    }

    // =========================
    // 🔥 LOAD LAST CASE
    // =========================
    const lastCaseId = await redis.get(`last_case:${email}`);

    let allowNew = true;

    if (lastCaseId) {
      const raw = await redis.get(`case:${lastCaseId}`);
      const lastCase = typeof raw === "string" ? JSON.parse(raw) : raw;

      const caseCreated = lastCase?.created_at || 0;

      const customerCreated = Number(await redis.get(`customer_created:${email}`)) || 0;

      // =========================
      // 🔥 CORE LOGIC
      // =========================

      if (customerCreated > caseCreated) {
        // ✅ user re-register → allow
        allowNew = true;
      } else {
        // ❌ user cũ → check cooldown
        if (Date.now() - caseCreated < 24 * 60 * 60 * 1000) {
          allowNew = false;
        }
      }
    }

    if (!allowNew) {
      return res.status(429).json({
        error: "You already requested recently"
      });
    }

    // =========================
    // 🔥 CREATE NEW CASE
    // =========================
    caseId = generateId();
    const now = Date.now();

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

    // 🔥 fallback: coi verify như re-register signal
    await redis.set(`customer_created:${email}`, now);

    await redis.del(`verified:${email}`);

    return res.json({
      status_url: `${process.env.BASE_URL}/pages/user-data-deletion?code=${caseId}`
    });

  } catch (err) {
    console.error("SUBMIT ERROR:", err);
    return res.status(500).json({ error: "Server error" });
  }
}
