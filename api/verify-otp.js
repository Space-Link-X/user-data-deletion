import { enableCors } from "../lib/cors";
import { parseBody } from "../lib/body";
import { redis } from "../lib/redis";

function gen(){
return Math.random().toString(36).substring(2,12);
}

export default async function handler(req,res){
if(enableCors(req,res)) return;

try{
const body=parseBody(req,res);
if(!body) return;

const email=(body.email||"").trim().toLowerCase();
const otp=String(body.otp||"");
const session=body.login_session||"";

const live=await redis.get(`login_session:${email}`);
if(live!==session){
return res.status(403).json({error:"Login required"});
}

const stored=await redis.get(`otp:${email}`);
if(!stored || stored!==otp){
return res.status(400).json({error:"Invalid OTP"});
}

await redis.del(`otp:${email}`);

const token=gen();
await redis.set(`verify_token:${token}`,email,{ex:600});

return res.json({
success:true,
verify_token:token
});

}catch(e){
return res.status(500).json({error:"Server error"});
}
}
