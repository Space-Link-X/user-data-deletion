export async function sendEmail(to, otp) {
  await fetch("https://api.resend.com/emails", {
    method: "POST",
    headers: {
      "Authorization": `Bearer ${process.env.EMAIL_API_KEY}`,
      "Content-Type": "application/json"
    },
    body: JSON.stringify({
      from: process.env.EMAIL_FROM,
      to,
      subject: "Your OTP Code",
      html: `<h2>Your OTP: ${otp}</h2>`
    })
  });
}
