import crypto from "crypto";

const SECRET = process.env.ENCODE_SECRET;

export function encode(data) {
  const str = JSON.stringify(data);
  return Buffer.from(str).toString("base64url");
}

export function decode(token) {
  try {
    const str = Buffer.from(token, "base64url").toString();
    return JSON.parse(str);
  } catch {
    return null;
  }
}
