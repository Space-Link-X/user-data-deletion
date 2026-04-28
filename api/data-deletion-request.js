import { enableCors } from "../lib/cors";
import { parseBody } from "../lib/body";
import { redis } from "../lib/redis";

function generateId() {
  return Math.random().toString(36).substring(2, 10);
}

const COOLDOWN_MS = 24 * 60 * 60 * 1000;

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

    // token check
    const tokenEmail = await redis.get(`verify_token:${verify_token}`);

    if (!tokenEmail || tokenEmail !== email) {
      return res.status(403).json({
        error: "Invalid or expired verification"
      });
    }

    await redis.del(`verify_token:${verify_token}`);

    const verifyTime = Number(
      await redis.get(`verify_pass:${email}`) || 0
    );

    const lastCaseId = await redis.get(`last_case:${email}`);

    let bypass = false;

    if (lastCaseId) {
      const raw = await redis.get(`case:${lastCaseId}`);
      const lastCase =
        typeof raw === "string" ? JSON.parse(raw) : raw;

      const createdAt = Number(lastCase?.created_at || 0);

      // 🔥 chỉ verify mới sau submit cũ mới bypass
      if (verifyTime > createdAt) {
        bypass = true;
      } else {
        if (Date.now() - createdAt < COOLDOWN_MS) {
          return res.status(429).json({
            error: "You already requested recently"
          });
        }
      }
    }

    const activeCase = await redis.get(`active_case:${email}`);

    if (activeCase && !bypass) {
      return res.json({
        status_url:
          `${process.env.BASE_URL}/pages/user-data-deletion?code=${activeCase}`
      });
    }

    const caseId = generateId();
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

    // consume verify pass
    await redis.del(`verify_pass:${email}`);

    return res.json({
      status_url:
        `${process.env.BASE_URL}/pages/user-data-deletion?code=${caseId}`
    });

  } catch (err) {
    console.error(err);
    return res.status(500).json({
      error: "Server error"
    });
  }
}
