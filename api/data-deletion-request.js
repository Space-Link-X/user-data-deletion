import { enableCors } from "../lib/cors";
import { parseBody } from "../lib/body";
import { redis } from "../lib/redis";

function generateId(){
  return Math.random().toString(36).substring(2,10);
}

const COOLDOWN_MS = 24 * 60 * 60 * 1000;

export default async function handler(req,res){
  if(enableCors(req,res)) return;

  try{
    const body = parseBody(req,res);
    if(!body) return;

    let { email, verify_token, login_session } = body;

    if(!email || !verify_token || !login_session){
      return res.status(400).json({
        error:"Missing authentication"
      });
    }

    email = email.trim().toLowerCase();

    // =========================
    // VERIFY TOKEN
    // =========================
    const tokenEmail = await redis.get(`verify_token:${verify_token}`);

    if(!tokenEmail || tokenEmail !== email){
      return res.status(403).json({
        error:"Invalid verification"
      });
    }

    await redis.del(`verify_token:${verify_token}`);

    // =========================
    // LOGIN SESSION CHECK (REAL LOGIN)
    // =========================
    const serverSession = await redis.get(`login_session:${email}`);

    if(!serverSession || serverSession !== login_session){
      return res.status(403).json({
        error:"Please re-sign in again before new request"
      });
    }

    // consume session (1-time)
    await redis.del(`login_session:${email}`);

    // =========================
    // ACTIVE CASE
    // =========================
    let caseId = await redis.get(`active_case:${email}`);

    if(caseId){
      return res.json({
        status_url:
        `${process.env.BASE_URL}/pages/user-data-deletion?code=${caseId}`
      });
    }

    // =========================
    // COOLDOWN
    // =========================
    const lastCaseId = await redis.get(`last_case:${email}`);

    if(lastCaseId){
      const raw = await redis.get(`case:${lastCaseId}`);
      const lastCase = typeof raw === "string" ? JSON.parse(raw) : raw;

      const createdAt = lastCase?.created_at || 0;

      if(Date.now() - createdAt < COOLDOWN_MS){
        return res.status(429).json({
          error:"You already requested recently"
        });
      }
    }

    // =========================
    // CREATE CASE
    // =========================
    const now = Date.now();
    caseId = generateId();

    await redis.set(`case:${caseId}`,{
      email,
      created_at: now,
      status:"processing",
      progress:0
    });

    await redis.set(`active_case:${email}`,caseId);

    await redis.set(`last_case:${email}`,caseId,{
      ex: 60 * 60 * 24 * 30
    });

    return res.json({
      status_url:
      `${process.env.BASE_URL}/pages/user-data-deletion?code=${caseId}`
    });

  }catch(err){
    console.error(err);
    return res.status(500).json({
      error:"Server error"
    });
  }
}
