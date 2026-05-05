```javascript id="2g1k7m"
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

    if(!email){
      return res.status(400).json({
        error:"Email required"
      });
    }

    // login session check
    const live=await redis.get(`login_session:${email}`);

    if(!live || live!==session){
      return res.status(403).json({
        error:"Login required"
      });
    }

    // ====================================
    // FIX BUG:
    // stale cooldown key from old format /
    // wrong ttl / persistent bad key
    // ====================================

    const ttlRaw = await redis.ttl(`cooldown:${email}`);
    const ttl = Number(ttlRaw || 0);

    // invalid ttl values:
    // -1 = exists no expiry
    // -2 = not exists
    // huge / corrupted ttl
    if(ttl === -1 || ttl > 120){
      await redis.del(`cooldown:${email}`);
    }

    const ttl2Raw = await redis.ttl(`cooldown:${email}`);
    const ttl2 = Number(ttl2Raw || 0);

    if(ttl2 > 0){
      return res.status(429).json({
        error:`Please wait ${ttl2}s before requesting another code.`,
        cooldown_seconds: ttl2
      });
    }

    // generate OTP
    const otp = String(
      Math.floor(100000 + Math.random()*900000)
    );

    await redis.set(`otp:${email}`, otp, { ex:300 });

    // always hard reset cooldown = 60s
    await redis.del(`cooldown:${email}`);
    await redis.set(`cooldown:${email}`, "1", { ex:60 });

    await sendEmail(email, otp);

    return res.json({
      success:true,
      message:"Verification code sent",
      cooldown_seconds:60
    });

  }catch(e){

    return res.status(500).json({
      error:"Internal server error"
    });

  }
}
```
