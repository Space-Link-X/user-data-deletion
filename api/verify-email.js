import { redis } from "../lib/redis";
import nodemailer from "nodemailer";

export default async function handler(req, res) {
  try {
    const { email } = req.body || {};

    if (!email) {
      return res.status(400).json({ error: "Email required" });
    }

    const used = await redis.get(`used:${email}`);
    if (used) {
      return res.status(400).json({ error: "Email not found on system" });
    }

    const otp = Math.floor(100000 + Math.random() * 900000).toString();

    await redis.set(`otp:${email}`, otp, { ex: 300 });
    await redis.set(`verified:${email}`, "false", { ex: 300 });

    // 🔥 REAL EMAIL SEND
    const transporter = nodemailer.createTransport({
      host: "smtp.zoho.com",
      port: 465,
      secure: true,
      auth: {
        user: process.env.ZOHO_SMTP_USER,
        pass: process.env.ZOHO_SMTP_PASS,
      },
    });

    await transporter.sendMail({
      from: `"Glimmoro" <${process.env.ZOHO_SMTP_USER}>`,
      to: email,
      subject: "Your verification code",
      text: `Your OTP code is: ${otp} (valid 5 minutes)`,
    });

    console.log("OTP SENT TO EMAIL:", email);

    return res.json({ success: true });

  } catch (err) {
    console.error("VERIFY EMAIL ERROR:", err);
    return res.status(500).json({ error: "Server error" });
  }
}
