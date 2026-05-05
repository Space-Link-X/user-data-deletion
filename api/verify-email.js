import { enableCors } from "../lib/cors";
import { parseBody } from "../lib/body";
import { redis } from "../lib/redis";
import { sendEmail } from "../lib/email";

export default async function handler(req,res){
if(enableCors(req,res)) return;
const body=parseBody(req,res);
const email=(body.email||"").toLowerCase().trim();
const session=body.login_session||"";
if(!email) return res.status(400).json({error:"Email required"});
const live=await redis.get(`login_session:${email}`);
if(!live || live!==session) return res.status(403).json({error:"Login required"});
const ttl=await redis.ttl(`cooldown:${email}`);
if(ttl && ttl>0){return res.status(429).json({error:`Please wait ${ttl}s before requesting another code.`});}
const otp=String(Math.floor(100000+Math.random()*900000));
await redis.set(`otp:${email}`,otp,{ex:300});
await redis.set(`cooldown:${email}`,"1",{ex:60});
await sendEmail(email,otp);
return res.json({success:true,message:"Verification code sent",cooldown_seconds:60});
}