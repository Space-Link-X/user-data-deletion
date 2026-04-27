import { enableCors } from "../lib/cors";
import { parseBody } from "../lib/body";
import { redis } from "../lib/redis";
import { checkCustomer } from "../lib/shopify";

function isEmail(str) {
  return /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(str);
}

export default async function handler(req, res) {
  if (enableCors(req, res)) return;

  try {
    const body = parseBody(req, res);
    if (!body) return;

    let { input } = body;

    if (!input) {
      return res.status(400).json({ error: "Input required" });
    }

    input = input.trim();

    // =========================
    // 🔥 CASE 1: EMAIL
    // =========================
    if (isEmail(input)) {
      const email = input.toLowerCase();

      const exists = await checkCustomer(email);

      if (!exists) {
        return res.status(404).json({ error: "Email not found" });
      }

      // 🔥 1. CHECK ACTIVE
      let caseId = await redis.get(`active_case:${email}`);

      // 🔥 2. FALLBACK → LAST CASE (FIX CHÍNH)
      if (!caseId) {
        caseId = await redis.get(`last_case:${email}`);
      }

      if (!caseId) {
        return res.status(404).json({
          error: "No request found for this email"
        });
      }

      return res.json({ code: caseId });
    }

    // =========================
    // 🔥 CASE 2: CODE
    // =========================
    const caseData = await redis.get(`case:${input}`);

    if (!caseData) {
      return res.status(404).json({ error: "Invalid reference code" });
    }

    return res.json({ code: input });

  } catch (err) {
    console.error("RESOLVE ERROR:", err);
    return res.status(500).json({ error: "Server error" });
  }
}
