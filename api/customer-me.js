import { enableCors } from "../lib/cors";
import { parseBody } from "../lib/body";
import { redis } from "../lib/redis";

const gen = () => Math.random().toString(36).slice(2,12);

export default async function handler(req,res){

  if(enableCors(req,res)) return;

  if(req.method!=="POST"){
    return res.status(405).json({logged_in:false});
  }

  const body=parseBody(req,res);

  const signedIn=!!body.signed_in;

  let email=(body.email || "").toLowerCase().trim();
  let customerId=String(body.customer_id || "");

  if(!signedIn){
    return res.json({logged_in:false});
  }

  // fallback mode
  if(!email){
    email="session-user";
  }

  if(!customerId){
    customerId="session";
  }

  const session=gen();

  await redis.set(`login_session:${email}`,session,{ex:900});

  return res.json({
    logged_in:true,
    email,
    customer_id:customerId,
    login_session:session
  });
}
