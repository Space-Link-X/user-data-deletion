import { enableCors } from "../lib/cors";
import { parseBody } from "../lib/body";
import { redis } from "../lib/redis";
import { checkCustomer } from "../lib/shopify";

export default async function handler(req, res) {
  if (enableCors(req, res)) return;

  try {
    const body = parseBody(req, res);
    if (!body) return;

    let { input } = body;

    if (!input) {
      return res.status(400).json({ error: "Input required" });
    }

    input = input.trim().toLowerCase();

    // 🔥 CASE 1: input là code
    const caseData = await redis.get(`case:${input}`);

    if (caseData) {
      return res.json({ code: input });
    }

    // 🔥 CASE 2: input là email
    const exists = await checkCustomer(input);

    if (!exists) {
      return res.status(404).json({ error: "Email not found" });
    }

    const caseId = await redis.get(`active_case:${input}`);

    if (!caseId) {
      return res.status(404).json({ error: "No request found for this email" });
    }

    return res.json({ code: caseId });

  } catch (err) {
    console.error("RESOLVE ERROR:", err);
    return res.status(500).json({ error: "Server error" });
  }
}
