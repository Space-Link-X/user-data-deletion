import { enableCors } from "../lib/cors";
import { parseBody } from "../lib/body";
import { redis } from "../lib/redis";

function clean(v){
return String(v||"").replace(/\s+/g,"").trim();
}

function token(){
return Math.random().toString(36).slice(2,12);
}

export default async function handler(req,res){
if(enableCors(req,res)) return;
if(req.method!=="POST"){
return res.status(405).json({error:"Method not allowed"});
}

try{
const body=parseBody(req,res);

```
const email=clean(body.email).toLowerCase();
const otp=clean(body.otp);
const session=clean(body.login_session);

const live=await redis.get(`login_session:${email}`);

if(!live || clean(live)!==session){
  return res.status(403).json({error:"Login required"});
}

const saved=await redis.get(`otp:${email}`);

if(!saved){
  return res.status(400).json({error:"Code expired"});
}

if(clean(saved)!==otp){
  return res.status(400).json({error:"Invalid code"});
}

await redis.del(`otp:${email}`);

const verifyToken=token();

await redis.set(`verify_token:${verifyToken}`,email,{ex:600});

return res.json({
  success:true,
  verify_token:verifyToken
});
```

}catch(e){
return res.status(500).json({error:"Server error"});
}
}
