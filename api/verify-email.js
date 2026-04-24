import { enableCors } from "../lib/cors";

export default async function handler(req, res) {
  // ✅ 1. BẮT BUỘC: CORS
  if (enableCors(req, res)) return;

  try {
    // ✅ 2. FIX BODY (tránh crash)
    let body = req.body;
    if (typeof body === "string") {
      body = JSON.parse(body);
    }

    const { email } = body;

    if (!email) {
      return res.status(400).json({ error: "Email required" });
    }

    // ✅ 3. TEST OTP (tạm thời)
    const otp = Math.floor(100000 + Math.random() * 900000);

    return res.status(200).json({
      success: true,
      otp
    });

  } catch (err) {
    console.error("VERIFY EMAIL ERROR:", err);

    return res.status(500).json({
      error: "Server error"
    });
  }
}
