import { enableCors } from "../lib/cors";
import { parseBody } from "../lib/body";
import { redis } from "../lib/redis";
import { sendEmail } from "../lib/email";

function makeOTP(){
return String(Math.floor(100000 + Math.random()*900000));
}

export default async function handler(req,res){
if(enableCors(req,res)) return;
if(req.method!=="POST"){
return res.status(405).json({error:"Method not allowed"});
}

try{
const body=parseBody(req,res);
const email=(body.email||"").trim().toLowerCase();
const session=String(body.login_session||"").trim();

```
const live=await redis.get(`login_session:${email}`);

if(!live || String(live).trim()!==session){
  return res.status(403).json({error:"Login required"});
}

const otp=makeOTP();

await redis.set(`otp:${email}`, otp, {ex:300});

await sendEmail(email, otp);

return res.json({success:true});
```

}catch(e){
return res.status(500).json({error:"Server error"});
}
}
