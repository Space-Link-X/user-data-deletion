import { enableCors } from "../lib/cors";
import { parseBody } from "../lib/body";
import { redis } from "../lib/redis";

const gen = () => Math.random().toString(36).slice(2,12);

export default async function handler(req,res){
  if(enableCors(req,res)) return;

  const body=parseBody(req,res);

  const email=(body.email||"").toLowerCase().trim();
  const otp=String(body.otp||"");
  const session=body.login_session||"";

  if(!email || !session){
    return res.status(400).json({error:"Invalid request"});
  }

  const owner = await redis.get(`session_owner:${session}`);

  if(!owner){
    return res.status(403).json({error:"Login required"});
  }

  const [customerId, ownerEmail] = String(owner).split("|");

  if(ownerEmail !== email){
    return res.status(403).json({error:"Invalid user"});
  }

  const saved=await redis.get(`otp:${customerId}`);

  if(!saved || String(saved)!==otp){
    return res.status(400).json({error:"Invalid code"});
  }

  await redis.del(`otp:${customerId}`);

  const token=gen();

  // 🔐 bind token -> customer_id
  await redis.set(`verify_token:${token}`,customerId,{ex:600});

  return res.json({
    success:true,
    verify_token:token
  });
}
