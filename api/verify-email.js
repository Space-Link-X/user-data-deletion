import { enableCors } from "../lib/cors";
import { parseBody } from "../lib/body";
import { redis } from "../lib/redis";
import { sendEmail } from "../lib/email";

export default async function handler(req,res){
if(enableCors(req,res)) return;

const body=parseBody(req,res);
const email=(body.email||"").trim().toLowerCase();
const session=body.login_session||"";

const live=await redis.get(`login_session:${email}`);

if(!live || live!==session){
return res.status(403).json({error:"Login required"});
}

const otp=Math.floor(100000+Math.random()*900000).toString();

await redis.set(`otp:${email}`,otp,{ex:300});
await sendEmail(email,otp);

return res.json({success:true});
}
