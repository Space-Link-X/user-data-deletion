import { enableCors } from "../lib/cors";
import { parseBody } from "../lib/body";
import { redis } from "../lib/redis";

function generateSession(){
  return Math.random().toString(36).substring(2, 12);
}

export default async function handler(req,res){
  if(enableCors(req,res)) return;

  try{
    const body = parseBody(req,res);
    if(!body) return;

    let { email } = body;

    if(!email){
      return res.status(400).json({ error:"Email required" });
    }

    email = email.trim().toLowerCase();

    const session = generateSession();

    await redis.set(`login_session:${email}`, session, {
      ex: 600
    });

    return res.json({
      login_session: session
    });

  }catch(e){
    return res.status(500).json({ error:"Server error" });
  }
}
