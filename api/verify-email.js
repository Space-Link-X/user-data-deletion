import { enableCors } from "../lib/cors";
import { parseBody } from "../lib/body";
import { redis } from "../lib/redis";
import { sendEmail } from "../lib/email";

export default async function handler(req,res){
if(enableCors(req,res)) return;
if(req.method!=="POST") return res.status(405).json({error:"Method not allowed"});

try{
const body=parseBody(req,res);
if(!body) return;

const email=(body.email||"").trim().toLowerCase();
const session=body.login_session||"";

const live=await redis.get(`login_session:${email}`);
if(!email || !session || live!==session){
return res.status(403).json({error:"Login required"});
}

const ttl=await redis.ttl(`cooldown:${email}`);
if(ttl>0){
return res.status(403).json({error:"Please wait before new request."});
}

const otp=Math.floor(100000+Math.random()*900000);
await redis.set(`otp:${email}`,String(otp),{ex:300});

await sendEmail(email,otp);

return res.json({success:true});

}catch(e){
return res.status(500).json({error:"Server error"});
}
}
