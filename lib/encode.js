export function encode(obj) {
  return Buffer.from(JSON.stringify(obj)).toString("base64url");
}

export function decode(str) {
  try {
    return JSON.parse(Buffer.from(str, "base64url").toString());
  } catch {
    return null;
  }
}
