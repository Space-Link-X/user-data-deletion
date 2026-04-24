export const encode = (o) =>
  Buffer.from(JSON.stringify(o)).toString("base64url");

export const decode = (s) => {
  try {
    return JSON.parse(Buffer.from(s, "base64url").toString());
  } catch {
    return null;
  }
};
