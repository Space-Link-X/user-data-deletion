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

    // ✅ CHECK VERIFIED
    const verified = await redis.get(`verified:${email}`);

    if (String(verified) !== "true") {
      return res.status(400).json({
        error: "Email not verified"
      });
    }

    // 🔥 CHECK CASE ĐANG TỒN TẠI
    let caseId = await redis.get(`active_case:${email}`);

    if (caseId) {
      return res.json({
        status_url: `${process.env.BASE_URL}/pages/user-data-deletion?code=${caseId}`
      });
    }

    // 🔥 TẠO CASE MỚI
    caseId = generateId();
    const now = Date.now();

    await redis.set(`case:${caseId}`, {
      email,
      created_at: now,
      status: "processing",
      progress: 0
    });

    // 🔥 mapping real-time
    await redis.set(`active_case:${email}`, caseId);

    // 🔥 mapping lâu dài (QUAN TRỌNG FIX BUG)
    await redis.set(`last_case:${email}`, caseId);

    // consume verified
    await redis.del(`verified:${email}`);

    return res.json({
      status_url: `${process.env.BASE_URL}/pages/user-data-deletion?code=${caseId}`
    });

  } catch (err) {
    console.error("SUBMIT ERROR:", err);
    return res.status(500).json({ error: "Server error" });
  }
}
