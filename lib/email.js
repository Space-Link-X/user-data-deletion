import nodemailer from "nodemailer";

export async function sendEmail(to, otp) {
  const transporter = nodemailer.createTransport({
    host: process.env.SMTP_HOST,
    port: parseInt(process.env.SMTP_PORT),
    secure: true, // 465 = true
    auth: {
      user: process.env.SMTP_USER,
      pass: process.env.SMTP_PASS,
    },
  });

  await transporter.sendMail({
    from: `"Glimmoro" <${process.env.EMAIL_FROM}>`,
    to: to,
    subject: "Your OTP Code",
    html: `
      <div style="font-family:Arial">
        <h2>Your verification code</h2>
        <p style="font-size:24px;font-weight:bold">${otp}</p>
        <p>This code will expire in 5 minutes.</p>
      </div>
    `,
  });
}
