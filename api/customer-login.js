import { enableCors } from "../lib/cors";
import { parseBody } from "../lib/body";
import { redis } from "../lib/redis";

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

    await redis.set(`login_ok:${email}`, "true", {
      ex: 600
    });

    return res.json({ success:true });

  }catch(e){
    return res.status(500).json({ error:"Server error" });
  }
}
