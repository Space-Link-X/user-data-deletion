import { enableCors } from "../lib/cors";
import { parseBody } from "../lib/body";
import { redis } from "../lib/redis";
import { sendEmail } from "../lib/email";

export default async function handler(req,res){
  if(enableCors(req,res)) return;

  try{
    const body=parseBody(req,res);

    const email=(body.email || "").toLowerCase().trim();
    const session=body.login_session || "";

    if(!email || !session){
      return res.status(400).json({ error:"Invalid request" });
    }

    // 🔐 resolve session owner
    const owner = await redis.get(`session_owner:${session}`);

    if(!owner){
      return res.status(403).json({ error:"Login required" });
    }

    const [customerId, ownerEmail] = String(owner).split("|");

    if(ownerEmail !== email){
      return res.status(403).json({ error:"Invalid user" });
    }

    // cooldown theo customer_id
    const ttl = Number(await redis.ttl(`cooldown:${customerId}`) || 0);

    if(ttl > 0){
      return res.status(429).json({
        error:`Please wait ${ttl}s before requesting another code.`,
        cooldown_seconds: ttl
      });
    }

    const otp = String(
      Math.floor(100000 + Math.random()*900000)
    );

    await redis.set(`otp:${customerId}`, otp, { ex:300 });

    await redis.set(`cooldown:${customerId}`, "1", { ex:60 });

    await sendEmail(email, otp);

    return res.json({
      success:true,
      cooldown_seconds:60
    });

  }catch(e){
    return res.status(500).json({ error:"Internal server error" });
  }
}
