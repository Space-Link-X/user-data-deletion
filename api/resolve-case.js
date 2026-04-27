import { enableCors } from "../lib/cors";
import { parseBody } from "../lib/body";
import { redis } from "../lib/redis";
import { checkCustomer } from "../lib/shopify";

function tryDecodeBase64(str) {
  try {
    const decoded = JSON.parse(Buffer.from(str, "base64").toString());
    if (decoded.email) return decoded.email.toLowerCase();
    return null;
  } catch {
    return null;
  }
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

    // 🔥 1. CHECK TRỰC TIẾP CASE ID
    let caseData = await redis.get(`case:${input}`);
    if (caseData) {
      return res.json({ code: input });
    }

    // 🔥 2. THỬ DECODE BASE64 (OLD CODE SUPPORT)
    const emailFromCode = tryDecodeBase64(input);

    if (emailFromCode) {
      const caseId = await redis.get(`active_case:${emailFromCode}`);

      if (caseId) {
        return res.json({ code: caseId });
      }
    }

    // 🔥 3. COI NHƯ EMAIL
    const email = input.toLowerCase();

    const exists = await checkCustomer(email);

    if (!exists) {
      return res.status(404).json({ error: "Email not found" });
    }

    const caseId = await redis.get(`active_case:${email}`);

    if (!caseId) {
      return res.status(404).json({ error: "No request found for this email" });
    }

    return res.json({ code: caseId });

  } catch (err) {
    console.error("RESOLVE ERROR:", err);
    return res.status(500).json({ error: "Server error" });
  }
}
