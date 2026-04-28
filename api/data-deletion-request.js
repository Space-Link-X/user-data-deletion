import { enableCors } from "../lib/cors";
import { parseBody } from "../lib/body";
import { redis } from "../lib/redis";

function generateId(){
  return Math.random().toString(36).substring(2,10);
}

export default async function handler(req,res){
  if(enableCors(req,res)) return;

  try{
    const body = parseBody(req,res);
    if(!body) return;

    let { email, verify_token } = body;

    if(!email || !verify_token){
      return res.status(400).json({ error:"Missing data" });
    }

    email = email.trim().toLowerCase();

    // token
    const tokenEmail = await redis.get(`verify_token:${verify_token}`);

    if(!tokenEmail || tokenEmail !== email){
      return res.status(403).json({
        error:"Invalid verification"
      });
    }

    await redis.del(`verify_token:${verify_token}`);

    // 🔥 login marker
    const loginOk = await redis.get(`login_ok:${email}`);

    // nếu đã từng submit trước đó -> bắt buộc login lại
    const lastCase = await redis.get(`last_case:${email}`);

    if(lastCase && loginOk !== "true"){
      return res.status(429).json({
        error:"Please login again before new request"
      });
    }

    const caseId = generateId();

    await redis.set(`case:${caseId}`,{
      email,
      created_at: Date.now(),
      status:"processing",
      progress:0
    });

    await redis.set(`active_case:${email}`,caseId);
    await redis.set(`last_case:${email}`,caseId,{
      ex:2592000
    });

    // consume login marker
    await redis.del(`login_ok:${email}`);

    return res.json({
      status_url:
      `${process.env.BASE_URL}/pages/user-data-deletion?code=${caseId}`
    });

  }catch(err){
    return res.status(500).json({
      error:"Server error"
    });
  }
}
