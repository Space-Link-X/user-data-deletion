import { enableCors } from "../lib/cors";
import { parseBody } from "../lib/body";
import { redis } from "../lib/redis";

const gen = () => Math.random().toString(36).slice(2,10);

export default async function handler(req,res){
if(enableCors(req,res)) return;

const body=parseBody(req,res);
const email=(body.email||"").toLowerCase().trim();
const session=body.login_session||"";
const token=body.verify_token||"";

const live=await redis.get(`login_session:${email}`);

if(!live || live!==session){
return res.status(403).json({error:"Login required"});
}

const owner=await redis.get(`verify_token:${token}`);

if(!owner || owner!==email){
return res.status(403).json({error:"Verification required"});
}

const id=gen();

await redis.set(`case:${id}`,{
email,
status:"processing",
progress:0
});

await redis.del(`login_session:${email}`);
await redis.del(`otp:${email}`);

return res.json({
force_logout:true,
logout_url:"/account/logout",
status_url:`/pages/user-data-deletion-status?code=${id}`
});
}
