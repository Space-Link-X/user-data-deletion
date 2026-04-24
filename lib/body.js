export function parseBody(req, res) {
  let body = req.body;

  if (typeof body === "string") {
    try {
      body = JSON.parse(body);
    } catch {
      res.status(400).json({ error: "Invalid JSON" });
      return null;
    }
  }

  if (!body) body = {};

  return body;
}
