import { enableCors } from "../lib/cors";
import { parseBody } from "../lib/body";
import { redis } from "../lib/redis";

export default async function handler(req,res){
 if(enableCors(req,res)) return;
 if(req.method!=="POST") return res.status(405).json({error:"Method not allowed"});
 try{
  const body=parseBody(req,res); if(!body) return;
  const email=(body?.email||"").trim().toLowerCase();
  const otp=String(body?.otp||"").trim();
  const loginSession=body?.login_session||"";
  if(!email||!otp||!loginSession) return res.status(400).json({error:"Missing fields"});
  const session=await redis.get(`login_session:${email}`);
  if(!session||session!==loginSession) return res.status(403).json({error:"Login required"});
  const stored=await redis.get(`otp:${email}`);
  if(!stored) return res.status(400).json({error:"OTP expired"});
  if(String(stored)!==otp) return res.status(400).json({error:"Invalid OTP"});
  await redis.del(`otp:${email}`);
  const token=Math.random().toString(36).substring(2,12);
  await redis.set(`verify_token:${token}`,email,{ex:600});
  return res.json({success:true,verify_token:token,login_session:session});
 }catch(e){return res.status(500).json({error:"Server error"});}
}
