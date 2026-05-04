import { enableCors } from "../lib/cors";
import { parseBody } from "../lib/body";
import { redis } from "../lib/redis";

function gen(){
return Math.random().toString(36).substring(2,10);
}

export default async function handler(req,res){
if(enableCors(req,res)) return;

try{
const body=parseBody(req,res);
if(!body) return;

const email=(body.email||"").trim().toLowerCase();
const session=body.login_session||"";
const token=body.verify_token||"";

const live=await redis.get(`login_session:${email}`);
if(live!==session){
return res.status(403).json({error:"Login required"});
}

const owner=await redis.get(`verify_token:${token}`);
if(owner!==email){
return res.status(403).json({error:"Verification required"});
}

await redis.del(`verify_token:${token}`);

const caseId=gen();

await redis.set(`case:${caseId}`,{
email,
status:"processing",
progress:0,
created_at:Date.now()
});

await redis.set(`cooldown:${email}`,"1",{ex:60});

await redis.del(`login_session:${email}`);
await redis.del(`otp:${email}`);

return res.json({
force_logout:true,
logout_url:"/account/logout",
status_url:`${process.env.BASE_URL}/pages/user-data-deletion?code=${caseId}`
});

}catch(e){
return res.status(500).json({error:"Server error"});
}
}
