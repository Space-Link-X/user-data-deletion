import { enableCors } from "../lib/cors";
import { parseBody } from "../lib/body";
import { redis } from "../lib/redis";

const gen = () => Math.random().toString(36).slice(2,10);

export default async function handler(req,res){
  if(enableCors(req,res)) return;

  try{
    const body = parseBody(req,res);

    const email = (body.email || "").toLowerCase().trim();
    const session = body.login_session || "";
    const token = body.verify_token || "";

    // =========================
    // 🔐 VALIDATE LOGIN SESSION
    // =========================
    const live = await redis.get(`login_session:${email}`);

    if(!live || live !== session){
      return res.status(403).json({ error:"Login required" });
    }

    // =========================
    // 🔐 VALIDATE VERIFY TOKEN
    // =========================
    const owner = await redis.get(`verify_token:${token}`);

    if(!owner || owner !== email){
      return res.status(403).json({ error:"Verification required" });
    }

    // =========================
    // 📦 CREATE CASE
    // =========================
    const id = gen();

    await redis.set(`case:${id}`, {
      email,
      status: "processing",
      progress: 0,
      created_at: Date.now()
    });

    // =========================
    // 🧹 CLEAN SESSION
    // =========================
    await redis.del(`login_session:${email}`);
    await redis.del(`otp:${email}`);
    await redis.del(`verify_token:${token}`);

    // =========================
    // 🔥 CRITICAL FIX (REDIRECT)
    // =========================

    const statusUrl = `/pages/user-data-deletion-status?code=${id}`;

    const logoutUrl = `/account/logout?return_url=${encodeURIComponent(statusUrl)}`;

    return res.json({
      force_logout: true,
      logout_url: logoutUrl,
      status_url: statusUrl
    });

  }catch(e){
    return res.status(500).json({
      error: "Internal server error"
    });
  }
}
