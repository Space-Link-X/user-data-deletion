import crypto from "crypto";

const SECRET = process.env.ENCODE_SECRET;

export function encode(data) {
  const json = JSON.stringify(data);
  const cipher = crypto.createCipheriv(
    "aes-256-cbc",
    crypto.createHash("sha256").update(SECRET).digest(),
    Buffer.alloc(16, 0)
  );

  let encrypted = cipher.update(json, "utf8", "base64");
  encrypted += cipher.final("base64");

  return encrypted.replace(/\+/g, "-").replace(/\//g, "_");
}

export function decode(token) {
  try {
    const clean = token.replace(/-/g, "+").replace(/_/g, "/");

    const decipher = crypto.createDecipheriv(
      "aes-256-cbc",
      crypto.createHash("sha256").update(SECRET).digest(),
      Buffer.alloc(16, 0)
    );

    let decrypted = decipher.update(clean, "base64", "utf8");
    decrypted += decipher.final("utf8");

    return JSON.parse(decrypted);
  } catch {
    return null;
  }
}
