export function enableCors(req, res) {
  res.setHeader("Access-Control-Allow-Origin", "https://glimmoro.com");
  res.setHeader("Access-Control-Allow-Methods", "GET,POST,OPTIONS");
  res.setHeader("Access-Control-Allow-Headers", "Content-Type");

  if (req.method === "OPTIONS") {
    res.status(200).end();
    return true;
  }

  return false;
}
