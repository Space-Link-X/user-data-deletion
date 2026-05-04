import { enableCors } from "../lib/cors";
import { parseBody } from "../lib/body";
import { redis } from "../lib/redis";

function gen(){
return Math.random().toString(36).substring(2,12);
}

export default async function handler(req,res){
if(enableCors(req,res)) return;
if(req.method !== "POST"){
return res.status(405).json({ logged_in:false });
}

try{
const body=parseBody(req,res);
if(!body) return;

```
const email=(body.email||"").trim().toLowerCase();
const customerId=String(body.customer_id||"");
const signed=!!body.signed_in;

if(!signed || !email || !customerId){
  return res.json({ logged_in:false });
}

const session=gen();

await redis.set(`login_session:${email}`,session,{ex:900});
await redis.set(`customer_owner:${email}`,customerId,{ex:900});

return res.json({
  logged_in:true,
  email,
  customer_id:customerId,
  login_session:session
});
```

}catch(e){
return res.status(500).json({ logged_in:false });
}
}
